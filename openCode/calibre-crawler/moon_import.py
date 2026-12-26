#!/usr/bin/env python3
"""
Bring Moon+ Reader highlights and bookmarks into this reader.

Moon+ Reader Pro keeps a book's marks in a small file in
``Dropbox/Apps/Books/.Moon+/Cache``: the book file name with ``.an`` after
it. The file is zlib-compressed text. A record gives ten fields on their own
lines, then the words of the mark, then three zeros, and a ``#`` ends it.
A highlight has a positive ``length`` and the quoted words as text. A
bookmark has a negative ``length`` and the words of its page as text.

``--all`` reads every ``.an`` file in that folder, finds the book with the
same file name in the libraries of config.json, and brings in its marks.
A plain-text export (``myfile.txt``, from Share, Export notes, Plain text)
is matched by the book title in its first line, and adds notes too.

The reader finds the exact place on the page the first time the chapter is
shown, and paints the mark from then on.

Usage:
    python moon_import.py --all --moon-dir "C:\\\\Users\\\\me\\\\Dropbox\\\\Apps\\\\Books\\\\.Moon+"
    python moon_import.py --all --dropbox --dry-run
    python moon_import.py --file myfile.txt --key b0c11b:1360
    python moon_import.py --annotations book.epub.an --key b0c11b:1360

Standard library only.
"""

from __future__ import annotations

import argparse
import hashlib
import html as html_lib
import json
import os
import re
import sqlite3
import subprocess
import sys
import time
import zlib
from pathlib import Path

import reader

HERE = Path(__file__).resolve().parent
CONFIG = HERE / "config.json"
MOON_DEFAULT = Path.home() / "Dropbox" / "Apps" / "Books" / ".Moon+"
# A fold entry in the panel shows about this many words of its page.
FOLD_PREVIEW_WORDS = 12


def _norm(value: str) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


# -- the export file --------------------------------------------------------

def parse_export(text: str) -> list[dict]:
    """Chapters and highlights from a Moon+ plain-text export.

    ``[{title, items: [{quote, note}]}]``. A line with a diamond starts a
    chapter, a line with a small square starts a highlight, and the lines
    under a highlight are its note.
    """
    out: list[dict] = []
    chapter = None
    item = None
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            item = None
            continue
        if set(line) <= set("─-=_—· "):
            item = None
            continue
        if line.startswith("◆"):
            chapter = {"title": line.lstrip("◆ ").strip(), "items": []}
            out.append(chapter)
            item = None
            continue
        if line.startswith("▪"):
            if chapter is None:
                chapter = {"title": "", "items": []}
                out.append(chapter)
            item = {"quote": line.lstrip("▪ ").strip(), "note": ""}
            chapter["items"].append(item)
            continue
        if item is not None:
            item["note"] = (item["note"] + " " + line).strip()
        # Any other line is the book header and is not a highlight.
    return out


def export_title(text: str) -> str:
    """The book title in the first line of an export, lower case.

    The line looks like "Three Blind Mice - Agatha Christie (Highlight: 3;
    Note: 0)".
    """
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith("◆"):
            break
        head = re.sub(r"\s*\([^()]*\)\s*$", "", line)
        return head.rsplit(" - ", 1)[0].strip().lower()
    return ""


# -- the annotations file ---------------------------------------------------

def _open_words(value: str) -> str:
    """The first few words of a preview, to tell whether two name one place."""
    return " ".join(_norm(value).lower().split()[:6])


def _bookmark_words(text: str) -> str:
    """The words a bookmark names: its page snippet without the page number.

    Moon+ writes the page as "(73/243)" on some devices and as "(30.5%)" on
    others. Both must go, or the words cannot be found in the book.
    """
    value = _norm(text or "")
    value = re.sub(r"^\(\s*\d+(?:\.\d+)?\s*(?:/\s*\d+|%)\s*\)\s*", "", value)
    return re.sub(r"[\s.…·]+$", "", value)


def parse_annotations(path, marks: set[str] | None = None) -> list[dict]:
    """The highlights and bookmarks of a Moon+ ``.an`` file.

    ``marks`` picks "highlight" and/or "bookmark"; both by default. Records
    Moon+ marked ``*DELETED*`` and records with id 0 are skipped.
    """
    kinds = marks or {"highlight", "bookmark"}
    raw = zlib.decompress(Path(path).read_bytes())
    text = raw.decode("utf-8", "replace").replace("\r\n", "\n")
    out: list[dict] = []
    for block in text.split("\n#\n")[1:]:
        lines = block.split("\n")
        if len(lines) < 11:
            continue
        try:
            aid = int(lines[0])
            length = int(lines[7])
            created = int(lines[9])
        except ValueError:
            continue
        if aid <= 0 or length == 0:
            continue
        words = ""
        for line in lines[10:]:
            line = line.strip()
            if line and line not in ("0", "*DELETED*"):
                words = line
                break
        try:
            chapter = int(lines[4])
            gen = int(lines[5])
            offset = int(lines[6])
        except ValueError:
            chapter, gen, offset = 0, 0, 0
        if length < 0:
            if "bookmark" not in kinds:
                continue
            words = _bookmark_words(words)
            if len(words) < 6:
                continue
            out.append({"kind": "bookmark", "id": aid,
                        "created": created, "chapter": chapter,
                        "gen": gen, "offset": offset, "words": words})
        else:
            if "highlight" not in kinds:
                continue
            quote = _norm(words)
            if len(quote) < 3:
                continue
            out.append({"kind": "highlight", "id": aid,
                        "created": created, "chapter": chapter,
                        "gen": gen, "offset": offset, "quote": quote})
    return out


PO_LINE_RE = re.compile(r"(\d+)\*(\d+)@(\d+)#(\d+):([\d.]+)%")


def _po_parts(line: str):
    """The two places match when the base stamp differs only."""
    m = PO_LINE_RE.search(line or "")
    if not m:
        return None
    try:
        pct = float(m.group(5))
    except ValueError:
        pct = 0.0
    return (int(m.group(2)), int(m.group(3)), int(m.group(4)), pct)


def _po_same(a: str, b: str) -> bool:
    pa, pb = _po_parts(a), _po_parts(b)
    if pa is not None and pb is not None:
        return pa == pb
    return _norm(a) == _norm(b)


def _flat_toc(toc) -> list[dict]:
    """Every contents entry, in reading order, with its chapter number."""
    out: list[dict] = []
    for node in toc or []:
        if not isinstance(node, dict):
            continue
        out.append(node)
        out.extend(_flat_toc(node.get("children") or []))
    return out


def _moon_to_chapter_n(toc, moon_ch, chapters: list[dict]):
    """Our chapter number for a Moon+ chapter number.

    Moon+ numbers its chapters by their place in the book's contents list
    (0-based), not by the spine file number. A book with cover or title pages
    missing from its contents therefore has numbers that differ from ours.
    Falls back to the old ``moon_ch + 1`` when the contents list cannot help.
    """
    try:
        mc = int(moon_ch)
    except (TypeError, ValueError):
        return None
    known = {c["n"] for c in chapters}
    flat = _flat_toc(toc)
    if 0 <= mc < len(flat):
        n = flat[mc].get("n")
        if n in known:
            return n
    n = mc + 1
    if n in known:
        return n
    return None


def _chapter_n_to_moon(toc, chapter_n: int) -> int:
    """The Moon+ chapter number for one of our chapters (the reverse map)."""
    for i, node in enumerate(_flat_toc(toc)):
        if node.get("n") == chapter_n:
            return i
    return max(0, int(chapter_n) - 1)


def _po_line(path) -> str:
    try:
        lines = [x.strip() for x in
                 Path(path).read_text(encoding="utf-8", errors="replace")
                 .splitlines() if x.strip()]
    except OSError:
        return ""
    return lines[-1] if lines else ""


def _stat_stamp(path: Path) -> str:
    st = path.stat()
    return f"{st.st_mtime_ns}:{st.st_size}"


def parse_position(path) -> dict | None:
    """The last place Moon+ saved in its ``.po`` file.

    The file holds a line like ``1748191498052*4@1#17267:30.5%``: the Moon+
    chapter number, the offset in the chapter, and the percentage of the
    book. The offset is in the same count as the ``.an`` marks, so a mark at
    that offset gives the words of the place.
    """
    try:
        file = Path(path)
        stat = file.stat()
        lines = [line.strip() for line in
                 file.read_text(encoding="utf-8", errors="replace").splitlines()
                 if line.strip()]
    except OSError:
        return None
    if not lines:
        return None
    m = re.search(r"(\d+)\*(\d+)@(\d+)#(\d+):([\d.]+)%", lines[-1])
    if not m:
        return None
    try:
        percent = float(m.group(5)) / 100.0
    except ValueError:
        percent = 0.0
    return {"base": int(m.group(1)), "chapter": int(m.group(2)),
            "gen": int(m.group(3)), "offset": int(m.group(4)),
            "percent": min(1.0, max(0.0, percent)),
            "line": lines[-1],
            "stamp": f"{stat.st_mtime_ns}:{stat.st_size}"}


def _squeeze(text: str):
    """Lowercase letters and digits only, with each one's place in the text."""
    chars: list[str] = []
    places: list[int] = []
    for i, ch in enumerate(text):
        low = ch.lower()
        if low.isalnum():
            chars.append(low)
            places.append(i)
    return "".join(chars), places


def _squeezed_chapter(chapter: dict):
    cached = chapter.get("_squeezed")
    if not cached:
        cached = _squeeze(chapter.get("text") or "")
        chapter["_squeezed"] = cached
    return cached


def find_words(chapters: list[dict], words: str):
    """The chapter and the place that holds these words, or (None, -1).

    A snippet can stop in the middle of its last word, so the search drops
    that word and tries again. Moon+ removes some spaces the book has, such as
    a drop cap and spaced small caps, so a second search ignores spaces and
    punctuation. Its byte place is then turned back into the chapter text.
    """
    probe = words
    while len(probe.split()) >= 4 and len(probe) >= 12:
        low = probe.lower()
        for chapter in chapters:
            at = chapter["text"].lower().find(low)
            if at >= 0:
                return chapter, at
        squeezed = _squeeze(probe)[0]
        if len(squeezed) >= 8:
            for chapter in chapters:
                text_sq, places = _squeezed_chapter(chapter)
                hit = text_sq.find(squeezed)
                if hit >= 0:
                    return chapter, places[hit]
        probe = " ".join(probe.split()[:-1])
    return None, -1


# -- Dropbox ----------------------------------------------------------------

def _dropbox_exe() -> Path | None:
    if sys.platform == "darwin":
        for app in (Path("/Applications/Dropbox.app"),
                    Path.home() / "Applications" / "Dropbox.app"):
            if app.exists():
                return app
        return None
    for base in (os.environ.get("ProgramFiles(x86)"),
                 os.environ.get("ProgramFiles"),
                 os.environ.get("LOCALAPPDATA")):
        if base:
            exe = Path(base) / "Dropbox" / "Client" / "Dropbox.exe"
            if exe.is_file():
                return exe
    return None


def _moon_stamp(moon_dir: Path) -> dict:
    """The time and size of each Moon+ sync file, to see when one changes."""
    files = [moon_dir / "myfile.txt"]
    cache = moon_dir / "Cache"
    if cache.is_dir():
        files += list(cache.glob("*.an"))
    return {str(p): (p.stat().st_mtime_ns, p.stat().st_size)
            for p in files if p.is_file()}


def force_dropbox_sync(moon_dir: Path, wait: int = 20) -> bool:
    """Restart the Dropbox desktop app, so it checks the server for new files.

    Windows has no Dropbox command that forces a sync. A restart makes the
    app check at once. This waits until a Moon+ file changes, or until the
    time runs out. True means a file changed.
    """
    exe = _dropbox_exe()
    if not exe:
        print("No drop box installed, Install to sync with Moon Reader")
        return False
    before = _moon_stamp(moon_dir)
    print("Restarting Dropbox to check for new Moon+ marks...")
    if sys.platform == "darwin":
        subprocess.run(["osascript", "-e", 'tell application "Dropbox" to quit'],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(2)
        subprocess.Popen(["open", "-a", str(exe)], stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL)
    else:
        subprocess.run(["taskkill", "/IM", "Dropbox.exe", "/F"],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(2)
        subprocess.Popen([str(exe)], stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL)
    end = time.time() + wait
    while time.time() < end:
        time.sleep(1)
        if _moon_stamp(moon_dir) != before:
            print("Moon+ files changed.")
            return True
    print(f"No Moon+ file changed in {wait} seconds.")
    return False


# -- the book ---------------------------------------------------------------

def lib_key(path: str) -> str:
    return hashlib.sha1(str(Path(path)).lower().encode("utf-8")).hexdigest()[:6]


def _libraries() -> list[str]:
    try:
        cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
        return [str(item.get("path") or "") for item in (cfg.get("libraries") or [])]
    except Exception:
        return []


def library_from_key(key: str) -> str | None:
    """The library folder whose short hash is the part before the colon."""
    head = key.split(":", 1)[0]
    for path in _libraries():
        if path and lib_key(path) == head:
            return path
    return None


def library_index() -> dict:
    """Map each book's file name and title to ``(library, book id)``.

    Moon+ names an .an file after the book file, and Calibre keeps the name
    a file had when it was added, so the two names usually match.
    """
    names: dict[str, tuple[str, int]] = {}
    titles: dict[str, tuple[str, int]] = {}
    for lib in _libraries():
        db = Path(lib) / "metadata.db"
        if not lib or not db.is_file():
            continue
        conn = sqlite3.connect(f"file:{db}?mode=ro&immutable=1", uri=True)
        try:
            for bid, title in conn.execute("select id, title from books"):
                if title:
                    titles.setdefault(title.strip().lower(), (lib, bid))
            for bid, name in conn.execute(
                    "select book, name from data "
                    "where format in ('EPUB', 'AZW3', 'MOBI')"):
                if name:
                    names.setdefault(name.strip().lower(), (lib, bid))
        finally:
            conn.close()
    return {"names": names, "titles": titles}


def book_for_an(path: Path, index: dict):
    """The ``(library, book id)`` of the book an .an file belongs to."""
    stem = path.name
    for suffix in (".an", ".po", ".epub"):
        if stem.lower().endswith(suffix):
            stem = stem[: -len(suffix)]
    hit = index["names"].get(stem.strip().lower())
    if hit:
        return hit
    title = stem.rsplit(" - ", 1)[0].strip().lower()
    return index["titles"].get(title)


def epub_for(library: str, book_id: int) -> Path:
    db = Path(library) / "metadata.db"
    if not db.is_file():
        raise SystemExit(f"no library database at {db}")
    conn = sqlite3.connect(f"file:{db}?mode=ro&immutable=1", uri=True)
    try:
        row = conn.execute("select path from books where id=?", (book_id,)).fetchone()
        # Calibre keeps each format beside the book's folder, under the name
        # the file had when it was added.
        formats = {r[0]: r[1] for r in conn.execute(
            "select format, name from data where book=?", (book_id,))}
    finally:
        conn.close()
    if not row:
        raise SystemExit(f"book {book_id} is not in {library}")
    for fmt in ("EPUB", "AZW3", "MOBI"):
        name = formats.get(fmt)
        if not name:
            continue
        path = Path(library) / row[0] / f"{name}.{fmt.lower()}"
        if not path.is_file():
            path = Path(library) / f"{row[0]}.{fmt.lower()}"
        if path.is_file():
            return path
    raise SystemExit(f"book {book_id} has no EPUB, AZW3 or MOBI file")


def plain(html_text: str) -> str:
    """The words of a chapter, with the markup and the runs of spaces gone."""
    text = re.sub(r"(?is)<(script|style)\b.*?</\1>", " ", html_text)
    text = re.sub(r"(?s)<[^>]+>", " ", text)
    return _norm(html_lib.unescape(text))


def title_stem(value: str) -> str:
    """A chapter heading without its number, so "1 Three Blind Mice" matches."""
    return _norm(re.sub(r"^[\s\d.ivxlcVXLC:–—-]+", "", value or "")).lower()


# -- writing our place back to Moon+ ----------------------------------------

MOON_BACKUP_DIR = HERE / "backups" / "moon-plus"
KEEP_MOON_BACKUPS = 20


def _find_in(text_low: str, words: str) -> int:
    """Where these words start in a chapter text, or -1."""
    probe = _norm(words)
    while len(probe.split()) >= 4 and len(probe) >= 12:
        at = text_low.find(probe.lower())
        if at >= 0:
            return at
        probe = " ".join(probe.split()[:-1])
    return -1


def _refine_place(text: str, base: int, hint: str) -> int:
    """Move the character place to the saved words, near the fraction."""
    probe = " ".join(_norm(hint).split()[:8])
    if len(probe) < 6:
        return base
    low = text.lower()
    start = max(0, base - 5000)
    end = min(len(text), base + 5000)
    at = low.find(probe.lower(), start, end + len(probe))
    return at if at >= 0 else base


def _backup_file(path: Path) -> Path:
    """Copy a Moon+ file to the backup folder before it is changed."""
    MOON_BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S")
    dest = MOON_BACKUP_DIR / f"{path.name}.{stamp}.bak"
    n = 1
    while dest.exists():
        n += 1
        dest = MOON_BACKUP_DIR / f"{path.name}.{stamp}-{n}.bak"
    dest.write_bytes(path.read_bytes())
    olds = sorted(MOON_BACKUP_DIR.glob(path.name + ".*.bak"))
    for old in olds[:-KEEP_MOON_BACKUPS]:
        try:
            old.unlink()
        except OSError:
            pass
    return dest


def _measure_delta(texts: dict, marks: list[dict], gen, moon_chapter: int,
                   ours: int):
    """Learn the Moon+ offset count for one generation from the .an marks.

    Returns ``(delta, from_chapter)``, or ``(None, None)`` when no mark of
    that generation can measure it. First try the same chapter and use the
    mark nearest to our place. Then try another chapter, because the offset
    difference is fixed for each generation.
    """
    delta = None
    nearest = None
    delta_from = None
    for same_chapter in (True, False):
        if delta is not None:
            break
        for mark in marks:
            if mark.get("gen") != gen:
                continue
            mark_chapter = mark.get("chapter")
            if same_chapter and mark_chapter != moon_chapter:
                continue
            if not same_chapter and mark_chapter == moon_chapter:
                continue
            mark_text = texts.get(mark_chapter + 1)
            if mark_text is None:
                continue
            words = mark.get("quote") or mark.get("words") or ""
            at = _find_in(mark_text.lower(), words)
            if at < 0:
                continue
            d = at - int(mark.get("offset") or 0)
            if same_chapter:
                gap = abs(at - ours)
                if nearest is None or gap < nearest:
                    nearest, delta, delta_from = gap, d, mark_chapter
            else:
                delta, delta_from = d, mark_chapter
                break
    return delta, delta_from


def write_place(key: str, moon: Path | None = None) -> dict:
    """Write our reader's saved place into the book's Moon+ ``.po`` file.

    Moon+ keeps the place in one line:
        <book stamp>*<chapter>@<generation>#<offset>:<percent>%
    Only the chapter, the offset and the percent change. The book stamp and
    the generation stay as they were. The offset count differs from our
    chapter text by a fixed amount for each generation, so the amount is
    learned from the .an marks of the same book and generation. The file is
    backed up first. If the file or a mark to measure the offset is missing,
    nothing is written.
    """
    moon = Path(moon) if moon else MOON_DEFAULT
    head, sep, tail = key.partition(":")
    if not sep or not tail.isdigit():
        return {"ok": False, "why": "not a library book"}
    state = reader.book_state(key)
    last = state.get("last") or {}
    try:
        chapter_n = max(1, int(last.get("chapter") or 0))
        ratio = min(1.0, max(0.0, float(last.get("offset") or 0)))
    except (TypeError, ValueError):
        return {"ok": False, "why": "no saved place"}
    if ratio <= 0:
        return {"ok": False, "why": "no saved place"}
    library = library_from_key(key)
    if not library:
        return {"ok": False, "why": "no library for this key"}
    cache = moon / "Cache"
    if not cache.is_dir():
        return {"ok": False, "why": "no Moon+ folder"}
    index = library_index()
    target = (library, int(tail))
    po = None
    for file in sorted(cache.glob("*.po")):
        if book_for_an(file, index) == target:
            po = file
            break
    if po is None:
        return {"ok": False, "why": "no Moon+ .po file for this book"}
    pos = parse_position(po)
    if not pos:
        return {"ok": False, "why": "unknown .po format"}

    book = reader.EpubBook(epub_for(library, int(tail)))
    try:
        toc = getattr(book, "toc", []) or []
        texts = {c["n"]: plain(book.chapter_html(c["n"]))
                 for c in book.chapters}
        sizes = [max(0, int(c.get("chars") or 0)) for c in book.chapters]
    finally:
        book.close()
    if chapter_n not in texts:
        return {"ok": False, "why": "chapter is not in the book"}
    text = texts[chapter_n]
    base = int(round(ratio * len(text)))
    hint = last.get("words") or (last.get("anchor") or {}).get("text") or ""
    ours = _refine_place(text, base, hint)

    # Learn the offset count from the .an marks of the same generation. First
    # try the same chapter and use the mark nearest to our place. The offset
    # difference is fixed for each generation, so a mark in another chapter of
    # the same generation is a safe fallback when this chapter has no mark.
    moon_chapter = _chapter_n_to_moon(toc, chapter_n)
    gen = pos.get("gen")
    an = po.with_suffix(".an")
    marks = []
    if an.is_file():
        try:
            marks = parse_annotations(an)
        except Exception:
            marks = []
    delta, delta_from = _measure_delta(texts, marks, gen, moon_chapter, ours)
    if delta is None:
        why = (f"no .an mark in generation {gen} to measure the "
               f"Moon+ offset; Moon+ file not changed")
        print(f"{key}: {why}")
        return {"ok": False, "why": why, "file": po.name}
    if delta_from is not None and delta_from != moon_chapter:
        print(f"{key}: used .an mark from chapter {delta_from + 1} "
              f"to measure the Moon+ offset")
    moon_offset = max(0, int(round(ours - delta)))

    # The percent moves with our whole-book share of the same place.
    total_chars = sum(sizes)
    before = sum(sizes[:chapter_n - 1])
    here = sizes[chapter_n - 1] if chapter_n - 1 < len(sizes) else 0
    our_frac = ((before + here * (ours / max(1, len(text)))) / total_chars
                if total_chars else ratio)
    pct = pos["percent"] * 100.0
    if pos.get("chapter") == moon_chapter and here:
        old_ours = min(1.0, max(0.0, (pos["offset"] + delta) / max(1, len(text))))
        old_frac = ((before + here * old_ours) / total_chars
                    if total_chars else old_ours)
        pct += (our_frac - old_frac) * 100.0
    else:
        prog = state.get("progress") or {}
        try:
            pct = float(prog.get("percent") or our_frac) * 100.0
        except (TypeError, ValueError):
            pct = our_frac * 100.0
    pct = min(100.0, max(0.0, pct))
    new_line = (f"{pos['base']}*{moon_chapter}@{pos['gen']}"
                f"#{moon_offset}:{pct:.1f}%")
    raw = po.read_text(encoding="utf-8", errors="replace")
    before_line = raw.strip()
    if new_line == before_line:
        return {"ok": True, "unchanged": True, "file": po.name,
                "offset": moon_offset, "percent": round(pct, 1)}
    backup = _backup_file(po)
    out = new_line + ("\n" if raw.endswith("\n") else "")
    tmp = po.with_name(po.name + ".tmp")
    tmp.write_text(out, encoding="utf-8", newline="")
    os.replace(tmp, po)
    stamp = _stat_stamp(po)
    reader.set_moon_seen(key, moon_offset, stamp, moon_line=new_line)
    # Keep our written line and the old place(s) it replaced. When the phone
    # sends one of those old places later, reconcile_book() puts ours back.
    prev_pos = state.get("moon_pos") if isinstance(state.get("moon_pos"), dict) else {}
    known = []
    for line in ([before_line, prev_pos.get("line", "")]
                 + list(prev_pos.get("lines") or [])):
        line = str(line or "").strip()
        if not line or _po_same(line, new_line):
            continue
        if not any(_po_same(line, old) for old in known):
            known.append(line)

    def keep_place(outp: dict) -> None:
        old = outp.get("place") if isinstance(outp.get("place"), dict) else {}
        for line in old.get("known_lines") or []:
            line = str(line or "").strip()
            if not line or _po_same(line, new_line):
                continue
            if not any(_po_same(line, x) for x in known):
                known.append(line)
        outp["place"] = {"line": new_line, "known_lines": known[-20:],
                         "stamp": stamp, "at": time.strftime("%Y-%m-%dT%H:%M:%S"),
                         "chapter": chapter_n, "moon_offset": moon_offset,
                         "last": dict(state.get("last") or {}),
                         "progress": dict(state.get("progress") or {})}
    reader.mutate_moon_out(key, keep_place)
    result = {"ok": True, "file": po.name, "chapter": chapter_n,
              "offset": moon_offset, "percent": round(pct, 1),
              "backup": str(backup)}
    if delta_from is not None and delta_from != moon_chapter:
        result["measured_from_chapter"] = delta_from + 1
    return result


def _append_records(raw: str, records: list[str]) -> str:
    """Add Moon+ records to the text of an .an file, keeping its separators."""
    raw = raw.replace("\r\n", "\n")
    if not raw.endswith("\n"):
        raw += "\n"
    body = "\n#\n".join(r.rstrip("\n") for r in records)
    return raw + "#\n" + body + "\n"


def write_folds(key: str, moon: Path | None = None) -> dict:
    """Add our reader's folds to the book's Moon+ ``.an`` file as bookmarks.

    Moon+ keeps bookmarks as records in the compressed ``.an`` file, with a
    negative ``length`` and the page words with the book percent in front.
    A fold is added only when its id and its first words are not there yet.
    The offset count is measured from the .an marks of the same generation,
    as in ``write_place()``. The file is backed up first. If no mark can
    measure the offset, nothing is written.
    """
    moon = Path(moon) if moon else MOON_DEFAULT
    head, sep, tail = key.partition(":")
    if not sep or not tail.isdigit():
        return {"ok": False, "why": "not a library book"}
    state = reader.book_state(key)
    folds = [f for f in (state.get("folds") or [])
             if isinstance(f, dict) and int(f.get("id") or 0) > 0]
    if not folds:
        return {"ok": True, "unchanged": True, "added": 0}
    library = library_from_key(key)
    if not library:
        return {"ok": False, "why": "no library for this key"}
    cache = moon / "Cache"
    if not cache.is_dir():
        return {"ok": False, "why": "no Moon+ folder"}
    index = library_index()
    target = (library, int(tail))
    an = po = None
    for file in sorted(cache.glob("*.an")):
        if book_for_an(file, index) == target:
            an = file
            break
    for file in sorted(cache.glob("*.po")):
        if book_for_an(file, index) == target:
            po = file
            break
    if an is None:
        return {"ok": False, "why": "no Moon+ .an file for this book"}
    if po is None:
        po = an.with_suffix(".po")
    pos = parse_position(po) if po.is_file() else None
    if not pos:
        return {"ok": False, "why": "unknown .po format; .an not changed",
                "file": an.name}
    gen = pos.get("gen")
    try:
        marks = parse_annotations(an)
    except Exception as exc:
        return {"ok": False, "why": f"cannot read .an: {exc}",
                "file": an.name}
    have_ids = {m["id"] for m in marks if m["kind"] == "bookmark"}
    have_places = {(m["chapter"], _open_words(m["words"]))
                   for m in marks if m["kind"] == "bookmark"}
    todo = []
    for fold in folds:
        try:
            fid = int(fold.get("id") or 0)
            chapter_n = max(1, int(fold.get("c") or 1))
            ratio = min(1.0, max(0.0, float(fold.get("r") or 0)))
        except (TypeError, ValueError):
            continue
        preview = _norm(fold.get("preview")
                        or (fold.get("anchor") or {}).get("text") or "")
        if fid in have_ids:
            continue
        if (chapter_n - 1, _open_words(preview)) in have_places:
            continue
        todo.append((fold, fid, chapter_n, ratio, preview))
    if not todo:
        return {"ok": True, "unchanged": True, "added": 0, "file": an.name}

    book = reader.EpubBook(epub_for(library, int(tail)))
    try:
        texts = {c["n"]: plain(book.chapter_html(c["n"]))
                 for c in book.chapters}
        sizes = [max(0, int(c.get("chars") or 0)) for c in book.chapters]
    finally:
        book.close()
    total_chars = sum(sizes)
    try:
        raw = zlib.decompress(an.read_bytes()).decode("utf-8")
    except Exception as exc:
        return {"ok": False, "why": f"cannot read .an: {exc}",
                "file": an.name}
    raw = raw.replace("\r\n", "\n")
    parts = raw.split("\n#\n")
    template = None
    for block in reversed(parts[1:]):
        lines = block.split("\n")
        if len(lines) >= 10:
            template = lines
            break
    if template is None:
        return {"ok": False,
                "why": "no record in .an to copy the book paths from",
                "file": an.name}
    title, path1, path2 = template[1], template[2], template[3]
    color = template[8] if len(template) > 8 else "1996532479"

    added = []
    records = []
    saved_records = []
    missed = 0
    for fold, fid, chapter_n, ratio, preview in todo:
        text = texts.get(chapter_n)
        if text is None:
            missed += 1
            continue
        ours = int(round(ratio * len(text)))
        if preview:
            ours = _refine_place(text, ours, preview)
        moon_chapter = chapter_n - 1
        delta, delta_from = _measure_delta(texts, marks, gen,
                                           moon_chapter, ours)
        if delta is None:
            missed += 1
            continue
        moon_offset = max(0, int(round(ours - delta)))
        before = sum(sizes[:chapter_n - 1])
        here = sizes[chapter_n - 1] if chapter_n - 1 < len(sizes) else 0
        pct = (((before + here * (ours / max(1, len(text)))) / total_chars
                * 100.0) if total_chars else ratio * 100.0)
        pct = min(100.0, max(0.0, pct))
        snippet = (" ".join(text[ours:ours + 240].split()[:12]) or preview)
        snippet = snippet.rstrip(".… ")
        created = int(fold.get("created") or fid)
        lines = [str(fid), title, path1, path2, str(moon_chapter), str(gen),
                 str(moon_offset), "-65536", str(color), str(created),
                 f"({pct:.1f}%) {snippet}...", "", "", "0", "0", "0"]
        record_text = "\n".join(lines) + "\n"
        records.append(record_text)
        saved_records.append((fid, record_text, preview, chapter_n, moon_offset))
        added.append({"id": fid, "chapter": chapter_n,
                      "offset": moon_offset, "percent": round(pct, 1),
                      "measured_from_chapter": delta_from + 1})
    if not records:
        why = (f"no .an mark in generation {gen} to measure the "
               f"Moon+ offset; .an file not changed")
        print(f"{key}: {why}")
        return {"ok": False, "why": why, "file": an.name}
    new_raw = _append_records(raw, records)
    backup = _backup_file(an)
    tmp = an.with_name(an.name + ".tmp")
    tmp.write_bytes(zlib.compress(new_raw.encode("utf-8")))
    os.replace(tmp, an)
    an_stamp = _stat_stamp(an)
    # Keep each record we wrote. If a later phone sync replaces the .an file
    # without our bookmark, reconcile_book() appends it again.
    def keep_folds(outp: dict) -> None:
        saved = outp.get("folds") if isinstance(outp.get("folds"), dict) else {}
        for fid, record_text, preview, chapter_n, moon_offset in saved_records:
            saved[str(fid)] = {"record": record_text, "preview": preview,
                               "chapter": chapter_n, "offset": moon_offset,
                               "stamp": an_stamp,
                               "at": time.strftime("%Y-%m-%dT%H:%M:%S")}
        outp["folds"] = saved
    reader.mutate_moon_out(key, keep_folds)
    result = {"ok": True, "file": an.name, "added": len(added),
              "folds": added, "backup": str(backup)}
    if missed:
        result["skipped"] = missed
    return result


def remove_folds(key: str, fold_ids, moon: Path | None = None) -> dict:
    """Remove our reader's folds from the book's Moon+ ``.an`` file.

    A fold removed in the reader must not come back on the next phone sync.
    Each fold is a bookmark record whose first line is the fold id. Records
    with an id in ``fold_ids`` are dropped. The file is backed up first.
    """
    moon = Path(moon) if moon else MOON_DEFAULT
    head, sep, tail = key.partition(":")
    if not sep or not tail.isdigit():
        return {"ok": False, "why": "not a library book"}
    wanted = {str(x) for x in (fold_ids or []) if str(x).strip()}
    if not wanted:
        return {"ok": True, "unchanged": True, "removed": 0}
    library = library_from_key(key)
    if not library:
        return {"ok": False, "why": "no library for this key"}
    cache = moon / "Cache"
    if not cache.is_dir():
        return {"ok": False, "why": "no Moon+ folder"}
    index = library_index()
    target = (library, int(tail))
    an = None
    for file in sorted(cache.glob("*.an")):
        if book_for_an(file, index) == target:
            an = file
            break
    if an is None:
        return {"ok": False, "why": "no Moon+ .an file for this book"}
    try:
        raw = zlib.decompressobj().decompress(an.read_bytes()).decode("utf-8")
    except Exception as exc:
        return {"ok": False, "why": f"cannot read .an: {exc}", "file": an.name}
    parts = raw.replace("\r\n", "\n").split("\n#\n")
    if len(parts) < 2:
        return {"ok": True, "unchanged": True, "removed": 0, "file": an.name}
    header, blocks = parts[0], parts[1:]
    kept: list[str] = []
    removed = 0
    for block in blocks:
        lines = block.split("\n")
        record_id = (lines[0] or "").strip() if lines else ""
        if record_id in wanted:
            removed += 1
            continue
        kept.append(block)
    if not removed:
        return {"ok": True, "unchanged": True, "removed": 0, "file": an.name}
    new_raw = "\n#\n".join([header] + kept)
    if not new_raw.endswith("\n"):
        new_raw += "\n"
    backup = _backup_file(an)
    tmp = an.with_name(an.name + ".tmp")
    tmp.write_bytes(zlib.compress(new_raw.encode("utf-8")))
    os.replace(tmp, an)

    def forget(outp: dict) -> None:
        saved = outp.get("folds")
        if isinstance(saved, dict):
            for fid in list(saved.keys()):
                if str(fid) in wanted:
                    saved.pop(fid, None)
            if not saved:
                outp.pop("folds", None)
    reader.mutate_moon_out(key, forget)
    return {"ok": True, "file": an.name, "removed": removed,
            "backup": str(backup)}


def reconcile_book(key: str, moon: Path | None = None) -> dict:
    """Put back our Moon+ writes if the phone replaced them with old data.

    Dropbox does not merge these files. Moon+ uploads the whole file, so a
    phone sync that still holds an older .po or .an can replace our write.
    This looks at the record of our own writes:

    * Place: if the .po line equals an old place we already replaced, write
      our line back and restore our saved place. If the phone moved to a new
      place, accept it and drop our old write.
    * Folds: if one of our bookmark records is gone from the .an file, append
      it again beside the phone's records. If the phone kept it, mark it done.
    """
    moon = Path(moon) if moon else MOON_DEFAULT
    head, sep, tail = key.partition(":")
    if not sep or not tail.isdigit():
        return {"ok": False, "why": "not a library book"}
    state = reader.book_state(key)
    out = state.get("moon_out")
    if not isinstance(out, dict) or not out:
        return {"ok": True, "unchanged": True}
    out = json.loads(json.dumps(out))
    library = library_from_key(key)
    if not library:
        return {"ok": False, "why": "no library for this key"}
    cache = moon / "Cache"
    if not cache.is_dir():
        return {"ok": False, "why": "no Moon+ folder"}
    index = library_index()
    target = (library, int(tail))
    an = po = None
    for file in sorted(cache.glob("*.an")):
        if book_for_an(file, index) == target:
            an = file
            break
    for file in sorted(cache.glob("*.po")):
        if book_for_an(file, index) == target:
            po = file
            break
    if po is None and an is not None:
        po = an.with_suffix(".po")

    result: dict = {"ok": True, "file": an.name if an else None,
                    "backup": [], "restored_place": False,
                    "restored_folds": 0, "accepted_place": False}
    changed = False

    # -- the saved place (.po) -------------------------------------------
    place = out.get("place")
    if isinstance(place, dict) and place.get("line") and po and po.is_file():
        raw = po.read_text(encoding="utf-8", errors="replace")
        cur_line = _po_line(po)
        stamp = _stat_stamp(po)
        if cur_line and _po_same(cur_line, place["line"]):
            if place.get("stamp") and stamp != place.get("stamp"):
                # The phone kept our place. It is now shared with the phone.
                reader.set_moon_seen(key, place.get("moon_offset") or 0,
                                     stamp, moon_line=cur_line)
                out.pop("place", None)
                changed = True
                result["place"] = "kept"
        elif cur_line:
            known = place.get("known_lines") or []
            if any(_po_same(cur_line, old) for old in known):
                backup = _backup_file(po)
                result["backup"].append(str(backup))
                newline = "\n" if raw.endswith("\n") else ""
                tmp = po.with_name(po.name + ".tmp")
                tmp.write_text(place["line"] + newline, encoding="utf-8",
                               newline="")
                os.replace(tmp, po)
                new_stamp = _stat_stamp(po)
                reader.restore_moon_place(key, place.get("last") or {},
                                          place.get("progress") or {},
                                          place.get("moon_offset") or 0,
                                          new_stamp, place["line"])
                place["stamp"] = new_stamp
                place["restored_at"] = time.strftime("%Y-%m-%dT%H:%M:%S")
                out["place"] = place
                changed = True
                result["restored_place"] = True
                result["file"] = po.name
            else:
                # A different, newer place from the phone: accept it.
                out.pop("place", None)
                changed = True
                result["accepted_place"] = True
                result["file"] = po.name

    # -- our folds (.an) -------------------------------------------------
    folds = out.get("folds")
    if isinstance(folds, dict) and folds and an and an.is_file():
        try:
            marks = parse_annotations(an)
            have_ids = {m["id"] for m in marks if m["kind"] == "bookmark"}
            have_places = {(m["chapter"], _open_words(m["words"]))
                           for m in marks if m["kind"] == "bookmark"}
        except Exception:
            marks, have_ids, have_places = None, set(), set()
        if marks is not None:
            an_stamp = _stat_stamp(an)
            missing = []
            for fid_text, info in list(folds.items()):
                try:
                    fid = int(fid_text)
                except (TypeError, ValueError):
                    out_folds = folds
                    out_folds.pop(fid_text, None)
                    changed = True
                    continue
                if not isinstance(info, dict) or not info.get("record"):
                    folds.pop(fid_text, None)
                    changed = True
                    continue
                preview = info.get("preview") or ""
                chapter = int(info.get("chapter") or 1)
                present = (fid in have_ids or
                           (chapter - 1, _open_words(preview)) in have_places)
                if present:
                    if info.get("stamp") and an_stamp != info.get("stamp"):
                        folds.pop(fid_text, None)
                        changed = True
                    continue
                missing.append((fid_text, fid, info))
            if not folds:
                out.pop("folds", None)
            if missing:
                try:
                    raw = zlib.decompressobj().decompress(
                        an.read_bytes()).decode("utf-8")
                except Exception as exc:
                    result["ok"] = False
                    result["why"] = f"cannot read .an: {exc}"
                    raw = None
                if raw is not None:
                    records = [info["record"] for _, _, info in missing]
                    new_raw = _append_records(raw, records)
                    backup = _backup_file(an)
                    result["backup"].append(str(backup))
                    tmp = an.with_name(an.name + ".tmp")
                    tmp.write_bytes(zlib.compress(new_raw.encode("utf-8")))
                    os.replace(tmp, an)
                    new_stamp = _stat_stamp(an)
                    for fid_text, _, info in missing:
                        info["stamp"] = new_stamp
                        info["restored_at"] = time.strftime("%Y-%m-%dT%H:%M:%S")
                    out["folds"] = folds
                    changed = True
                    result["restored_folds"] = len(missing)
                    result["file"] = an.name

    if changed:
        def replace(fresh: dict) -> None:
            fresh.clear()
            fresh.update(out)
        reader.mutate_moon_out(key, replace)
    if not result["backup"]:
        result.pop("backup")
    return result


# -- the work ---------------------------------------------------------------

def sync_book(library: str, book_id: int, marks: list[dict],
              wanted: list[dict], dry_run: bool,
              position: dict | None = None) -> int:
    """Bring one book's marks and saved place in. Returns the miss count."""
    key = f"{lib_key(library)}:{book_id}"
    state = reader.book_state(key)
    have = {(a.get("chapter"), _norm(a.get("quote") or "").lower())
            for a in state["annotations"]}
    have_quotes = {q.lower() for _, q in have}
    have_fold_ids = {f.get("id") for f in state["folds"]}
    marks_done = all(
        (m["id"] in have_fold_ids if m["kind"] == "bookmark"
         else m["quote"].lower() in have_quotes) for m in marks)
    wanted_done = all(_norm(item["quote"]).lower() in have_quotes
                      for section in wanted for item in section["items"])
    seen = state.get("moon_pos") or {}
    same_place = (position is not None
                  and seen.get("offset") == position["offset"]
                  and seen.get("stamp") == position["stamp"])
    # "v" is the chapter map version. An older map may have put the place in
    # the wrong chapter, so the same .po line is read once more.
    pos_done = position is None or (same_place and seen.get("v") == 2)
    if marks_done and wanted_done and pos_done:
        print(f"{key}: already up to date")
        return 0

    book = reader.EpubBook(epub_for(library, book_id))
    try:
        toc = getattr(book, "toc", []) or []
        chapters = [{"n": c["n"], "title": c["title"],
                     "chars": c.get("chars") or 0,
                     "text": plain(book.chapter_html(c["n"]))}
                    for c in book.chapters]
    finally:
        book.close()

    # Every highlight, from the export (with its note) and from the .an file,
    # becomes a quote to find in the chapter text. The export names its
    # chapter, so those chapters are tried first.
    quotes: list[tuple[str, str, list[dict]]] = []
    for section in wanted:
        stem = title_stem(section["title"])
        order = chapters
        if stem:
            named = [c for c in chapters if title_stem(c["title"]) == stem
                     or stem in title_stem(c["title"])]
            if named:
                order = named + [c for c in chapters if c not in named]
        for item in section["items"]:
            quotes.append((_norm(item["quote"]), item["note"], order))
    for mark in marks:
        if mark["kind"] == "highlight":
            quotes.append((mark["quote"], "", chapters))

    verb = "would add" if dry_run else "added"
    added = skipped = missing = 0
    for quote, note, order in quotes:
        if len(quote) < 3:
            continue
        at = next((c for c in order if quote.lower() in c["text"].lower()), None)
        if at is None:
            print(f"{key}: highlight not found: {quote[:70]}")
            missing += 1
            continue
        if (at["n"], quote.lower()) in have:
            skipped += 1
            continue
        print(f"{key}: chapter {at['n']} ({at['title']}): {quote[:70]}")
        if dry_run:
            added += 1
            continue
        reader.add_annotation(key, {
            "kind": "highlight", "color": "yellow", "chapter": at["n"],
            "chapter_title": at["title"], "quote": quote, "note": note,
        })
        have.add((at["n"], quote.lower()))
        added += 1
    if quotes:
        print(f"{verb} {added}, already there {skipped}, not found {missing} "
              f"in {key}")

    # A bookmark becomes a fold. It carries the words of its page, not a place
    # in the markup, because that place only exists in a browser; the reader
    # finds the words on the page once and then keeps the corner there.
    bookmarks = [m for m in marks if m["kind"] == "bookmark"]
    f_added = f_skipped = f_missing = 0
    have_folds = state["folds"]
    for mark in bookmarks:
        chapter, at = find_words(chapters, mark["words"])
        if chapter is None:
            print(f"{key}: bookmark not found in the book: {mark['words'][:70]}")
            f_missing += 1
            continue
        preview = " ".join(mark["words"].split()[:FOLD_PREVIEW_WORDS])
        open_words = _open_words(mark["words"])
        same = [f for f in have_folds if f.get("c") == chapter["n"]
                and _open_words(f.get("preview") or "") == open_words]
        keep = [f for f in same if f.get("id") == mark["id"]
                and _norm(f.get("preview") or "") == preview]
        drop = [f["id"] for f in same if f not in keep]
        if keep and not drop:
            f_skipped += 1
            continue
        print(f"{key}: fold at chapter {chapter['n']} ({chapter['title']}): "
              f"{preview}")
        fold = {"id": mark["id"], "c": chapter["n"],
                "r": round(at / max(1, len(chapter["text"])), 4),
                "p": 0, "sl": 0, "color": "red",
                "created": mark["created"], "preview": preview}
        if not dry_run:
            have_folds = reader.save_folds(key, [fold], drop)
        f_added += 1
    if bookmarks:
        print(f"{verb} {f_added} fold(s), already there {f_skipped}, "
              f"not found {f_missing} in {key}")
    # The saved place: Moon+ writes the offset in its .po file. A mark at
    # the same offset in the .an file gives its words. A book started on the
    # phone may have no mark there, or no .an file at all, so fall back to
    # the Moon+ chapter and its offset or whole-book percent.
    if position and not pos_done:
        moon_ch = int(position.get("chapter") or 0)
        pos_gen = position.get("gen")
        target = next((m for m in marks
                       if m.get("offset") == position["offset"]
                       and m.get("chapter") == moon_ch
                       and (pos_gen is None or m.get("gen") in (None, pos_gen))
                       and m.get("words")), None)
        chapter = None
        at = 0
        if target is not None:
            chapter, at = find_words(chapters, target["words"])
        if chapter is None:
            ch_n = _moon_to_chapter_n(toc, moon_ch, chapters)
            chapter = next((c for c in chapters if c["n"] == ch_n), None)
            if chapter is not None:
                text = chapter["text"]
                length = max(1, len(text))
                pos_off = int(position.get("offset") or 0)
                nearest = []
                for m in marks:
                    if m.get("chapter") != moon_ch:
                        continue
                    m_words = m.get("words") or m.get("quote") or ""
                    if not m_words:
                        continue
                    if (pos_gen is not None and m.get("gen") is not None
                            and m.get("gen") != pos_gen):
                        continue
                    nearest.append((abs(int(m.get("offset") or 0) - pos_off),
                                    m, m_words))
                found_at = None
                for _, m, m_words in sorted(nearest, key=lambda x: x[0]):
                    here_at = _find_in(text.lower(), m_words)
                    if here_at < 0:
                        continue
                    found_at = here_at + (pos_off -
                                          int(m.get("offset") or 0))
                    found_at = max(0, min(length - 1, found_at))
                    break
                if found_at is None:
                    sizes = [max(0, int(c.get("chars") or 0))
                             for c in chapters]
                    total = sum(sizes)
                    ratio = None
                    pct_val = float(position.get("percent") or 0)
                    if total and pct_val > 0:
                        before = sum(sizes[:ch_n - 1])
                        here = sizes[ch_n - 1] if ch_n - 1 < len(sizes) else 0
                        if here:
                            ratio = (pct_val * total - before) / here
                    if ratio is None:
                        ratio = pos_off / length
                    ratio = min(1.0, max(0.0, ratio))
                    found_at = min(length - 1,
                                   max(0, int(round(ratio * length))))
                at = found_at
        if chapter is None:
            print(f"{key}: saved place is in Moon+ chapter "
                  f"{int(position.get('chapter') or 0) + 1}, which is not in "
                  f"this book")
        else:
            text = chapter["text"]
            ratio = at / max(1, len(text))
            words = " ".join(text[at:at + 160].split()
                             [:FOLD_PREVIEW_WORDS])
            sizes = [max(0, int(c.get("chars") or 0)) for c in chapters]
            total_chars = sum(sizes)
            if total_chars:
                before = sum(sizes[:chapter["n"] - 1])
                here = sizes[chapter["n"] - 1]
                pct = min(1.0, (before + here * ratio) / total_chars)
            else:
                pct = min(1.0, ((chapter["n"] - 1) + ratio)
                          / max(1, len(chapters)))
            print(f"{key}: saved place chapter {chapter['n']} "
                  f"({chapter['title']}) at {round(ratio * 100, 1)}%, "
                  f"{round(pct * 100)}% of the book: {words}")
            if not dry_run:
                reader.set_moon_position(key, chapter["n"], ratio,
                                         words, pct, position["offset"],
                                         position["stamp"],
                                         position.get("line", ""))
                # Open this book in our app on the next launch, only when
                # Moon+ sent a new place.
                if not same_place:
                    reader.set_moon_open(key, position.get("stamp", ""))
    # The reader says what a sync brought in, once, then forgets it.
    if not dry_run and (added or f_added):
        reader.set_moon_note(key, f_added, added)
    return missing + f_missing


def sync_for_key(key: str, moon: Path, dry_run: bool = False) -> int:
    """Bring in Moon+ marks for one book whose key we already know."""
    library = library_from_key(key)
    if not library:
        return 1
    try:
        book_id = int(key.split(":", 1)[1])
    except ValueError:
        return 1
    index = library_index()
    hit = (library, book_id)
    cache = moon / "Cache"
    marks: list[dict] = []
    place = None
    best_activity = -1
    if cache.is_dir():
        for file in sorted(cache.glob("*.an")):
            if book_for_an(file, index) != hit:
                continue
            here = parse_annotations(file)
            marks.extend(here)
            activity = 0
            for m in here:
                try:
                    activity = max(activity, int(m.get("created") or 0))
                except (TypeError, ValueError):
                    pass
            po = file.with_suffix(".po")
            if po.is_file():
                p = parse_position(po)
                if p is not None and activity >= best_activity:
                    best_activity = activity
                    place = p
        for file in sorted(cache.glob("*.po")):
            if book_for_an(file, index) != hit:
                continue
            if place is None:
                place = parse_position(file)
    if not dry_run:
        try:
            reconcile_book(key, moon)
        except Exception:
            pass
    try:
        return 1 if sync_book(library, book_id, marks, [], dry_run, place) else 0
    except Exception:
        return 1


def sync_all(moon: Path, dry_run: bool) -> int:
    """Bring in every book whose Moon+ file matches a book in the library."""
    index = library_index()
    exports: dict[tuple[str, int], list[dict]] = {}
    export = moon / "myfile.txt"
    if export.is_file():
        text = export.read_text(encoding="utf-8", errors="replace")
        hit = index["titles"].get(export_title(text))
        if hit:
            exports[hit] = parse_export(text)
        else:
            print(f"no book in the library for {export.name}")
    books: dict[tuple[str, int], list[dict]] = {}
    places: dict[tuple[str, int], dict] = {}
    # One book can match more than one Moon+ cache entry (an old copy and a
    # new copy). Each entry is kept apart, so the place comes from the entry
    # the phone really reads.
    entries: dict[tuple[str, int], dict[str, dict]] = {}
    cache = moon / "Cache"
    checked: set[tuple[str, int]] = set()

    def check_writes(hit: tuple[str, int]) -> None:
        if hit in checked or dry_run:
            return
        checked.add(hit)
        key = f"{lib_key(hit[0])}:{hit[1]}"
        try:
            fixed = reconcile_book(key, moon)
            if fixed.get("restored_place"):
                print(f"{key}: put our saved place back in Moon+ .po "
                      f"after the phone sent an old place")
            if fixed.get("restored_folds"):
                print(f"{key}: put {fixed['restored_folds']} fold(s) "
                      f"back in Moon+ .an after the phone replaced it")
        except Exception as exc:
            print(f"{key}: could not check our Moon+ writes: {exc}")

    def entry_for(hit: tuple[str, int], path: Path) -> dict:
        name = path.name
        if name.endswith((".an", ".po")):
            name = name[:-3]
        return entries.setdefault(hit, {}).setdefault(
            name, {"name": name, "marks": 0, "activity": 0, "place": None})

    def mark_activity(marks: list[dict]) -> int:
        newest = 0
        for mark in marks:
            try:
                newest = max(newest, int(mark.get("created") or 0))
            except (TypeError, ValueError):
                pass
        return newest

    for file in sorted(cache.glob("*.an")) if cache.is_dir() else []:
        hit = book_for_an(file, index)
        if not hit:
            print(f"no book in the library for {file.name}")
            continue
        check_writes(hit)
        marks_here = parse_annotations(file)
        books.setdefault(hit, []).extend(marks_here)
        info = entry_for(hit, file)
        info["marks"] = len(marks_here)
        info["activity"] = mark_activity(marks_here)
        po = file.with_suffix(".po")
        if po.is_file():
            info["place"] = parse_position(po)
    # A book started on the phone can have a .po place before it has any
    # .an file. Look at every .po as well, so it still joins Currently reading.
    for file in sorted(cache.glob("*.po")) if cache.is_dir() else []:
        hit = book_for_an(file, index)
        if not hit:
            print(f"no book in the library for {file.name}")
            continue
        check_writes(hit)
        books.setdefault(hit, [])
        info = entry_for(hit, file)
        if info.get("place") is None:
            info["place"] = parse_position(file)

    # Which entry wins for the saved place? The one with the newest bookmark
    # or highlight first. A tie goes to the entry whose name is the current
    # library file name, and then to the newest file time.
    for hit, found in entries.items():
        try:
            library_name = Path(epub_for(hit[0], int(hit[1]))).name
        except Exception:
            library_name = ""

        def score(info: dict) -> tuple[int, int, int]:
            place = info.get("place") or {}
            try:
                file_ns = int(str(place.get("stamp") or "0:0").split(":")[0])
            except ValueError:
                file_ns = 0
            return (int(info.get("activity") or 0),
                    1 if info.get("name") == library_name else 0,
                    file_ns)

        best = max((info for info in found.values() if info.get("place")),
                   key=score, default=None)
        if best is not None:
            places[hit] = best["place"]
    for hit in exports:
        books.setdefault(hit, [])
    if not books:
        print("no Moon+ files match a book in the library")
        return 0
    bad = 0
    for (library, book_id), marks in sorted(books.items()):
        bad += sync_book(library, book_id, marks,
                         exports.get((library, book_id), []), dry_run,
                         places.get((library, book_id)))
    return 1 if bad else 0


def main() -> int:
    ap = argparse.ArgumentParser(description="Add Moon+ marks to the reader.")
    ap.add_argument("--file", default="", help="the Moon+ notes export")
    ap.add_argument("--annotations", action="append", default=[],
                    help="a Moon+ .an file (can repeat)")
    ap.add_argument("--key", default="", help="book key, like b0c11b:1360")
    ap.add_argument("--library", default="", help="library folder instead of --key")
    ap.add_argument("--book-id", type=int, default=0, help="Calibre book id")
    ap.add_argument("--all", action="store_true",
                    help="sync every book found in the Moon+ folder")
    ap.add_argument("--dropbox", action="store_true",
                    help="restart Dropbox first, to fetch new Moon+ files")
    ap.add_argument("--moon-dir", default="", help="the Moon+ folder")
    ap.add_argument("--dry-run", action="store_true", help="show, do not save")
    args = ap.parse_args()

    moon = Path(args.moon_dir) if args.moon_dir else \
        Path(args.annotations[0]).parent.parent if args.annotations else \
        Path(args.file).parent if args.file else MOON_DEFAULT
    if args.dropbox:
        force_dropbox_sync(moon)

    if args.all:
        if not moon.is_dir():
            raise SystemExit(f"no such folder: {moon}")
        return sync_all(moon, args.dry_run)

    if not args.file and not args.annotations:
        raise SystemExit("give --all, --file, or --annotations")

    key = args.key.strip()
    library, book_id = args.library.strip(), args.book_id
    if not key:
        if not library or not book_id:
            raise SystemExit("give --key, or both --library and --book-id")
        key = f"{lib_key(library)}:{book_id}"
    elif ":" not in key:
        raise SystemExit("a key looks like b0c11b:1360")
    else:
        library, book_id = library or (library_from_key(key) or ""), \
            book_id or int(key.split(":", 1)[1])
    if not library:
        raise SystemExit("that key does not match a library in config.json")

    if not args.dry_run:
        try:
            fixed = reconcile_book(key, moon)
            if fixed.get("restored_place"):
                print(f"{key}: put our saved place back in Moon+ .po "
                      f"after the phone sent an old place")
            if fixed.get("restored_folds"):
                print(f"{key}: put {fixed['restored_folds']} fold(s) "
                      f"back in Moon+ .an after the phone replaced it")
        except Exception as exc:
            print(f"{key}: could not check our Moon+ writes: {exc}")

    wanted: list[dict] = []
    if args.file:
        export = Path(args.file)
        if not export.is_file():
            raise SystemExit(f"no such file: {export}")
        wanted = parse_export(export.read_text(encoding="utf-8", errors="replace"))
        if not any(ch["items"] for ch in wanted):
            raise SystemExit("no highlights found in that file")
    marks: list[dict] = []
    place = None
    for name in args.annotations:
        file = Path(name)
        if not file.is_file():
            raise SystemExit(f"no such file: {file}")
        marks.extend(parse_annotations(file))
        po = file.with_suffix(".po")
        if place is None and po.is_file():
            place = parse_position(po)
    if args.annotations and not marks:
        raise SystemExit("no marks found in that file")
    return 1 if sync_book(library, book_id, marks, wanted, args.dry_run,
                          place) else 0


if __name__ == "__main__":
    sys.exit(main())
