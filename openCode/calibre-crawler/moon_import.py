#!/usr/bin/env python3
"""
Bring Moon+ Reader highlights into this reader.

Moon+ Reader Pro can export its notes as plain text: open the book, tap the
middle, the three dots, Share, Export notes, Plain text. The file (usually
"myfile.txt") lists the book title, then each chapter marked with a diamond,
then each highlight marked with a small square, and a note line under it when
there is one.

The export holds no page numbers, only words. So each highlight is matched to
the chapter whose text holds those words, and it is saved with the quote and
the chapter. The reader finds the exact place on the page the first time the
chapter is shown, and paints the mark from then on.

Usage:
    python moon_import.py --file "C:\\Users\\me\\Dropbox\\Apps\\Books\\.Moon+\\myfile.txt" \
        --key b0c11b:1360
    python moon_import.py --file myfile.txt --library "D:\\myEbooks\\Fiction" \
        --book-id 1360 --dry-run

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
# A fold entry in the panel shows about this many words of its page.
FOLD_PREVIEW_WORDS = 12


# -- the export file --------------------------------------------------------

def _norm(value: str) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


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


def parse_annotations(path) -> list[dict]:
    """The bookmarks of a Moon+ ``.an`` file.

    The file is zlib-compressed text. A record gives ten fields on their own
    lines, then the words of the mark, then three zeros, and a ``#`` ends it.
    A bookmark has a negative ``length``; a highlight holds the length of its
    words. Records Moon+ marked ``*DELETED*`` are skipped.
    """
    raw = zlib.decompress(Path(path).read_bytes())
    text = raw.decode("utf-8", "replace").replace("\r\n", "\n")
    out: list[dict] = []
    for block in text.split("\n#\n")[1:]:
        lines = block.split("\n")
        if len(lines) < 11:
            continue
        try:
            aid = int(lines[0])
            ncx = int(lines[4])
            offset = int(lines[6])
            length = int(lines[7])
            created = int(lines[9])
        except ValueError:
            continue
        if aid <= 0 or length >= 0:
            continue  # a removed record, or a highlight
        snippet = ""
        for line in lines[10:]:
            line = line.strip()
            if line and line not in ("0", "*DELETED*"):
                snippet = line
                break
        words = _bookmark_words(snippet)
        if len(words) < 6:
            continue
        out.append({"id": aid, "ncx": ncx, "offset": offset,
                    "created": created, "words": words})
    return out


def find_words(chapters: list[dict], words: str):
    """The chapter and the place that holds these words, or (None, -1).

    A snippet can stop in the middle of its last word, so the search drops
    that word and tries again.
    """
    probe = words
    while len(probe.split()) >= 4 and len(probe) >= 12:
        low = probe.lower()
        for chapter in chapters:
            at = chapter["text"].lower().find(low)
            if at >= 0:
                return chapter, at
        probe = " ".join(probe.split()[:-1])
    return None, -1


# -- Dropbox ----------------------------------------------------------------

def _dropbox_exe() -> Path | None:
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
        print("Dropbox desktop app not found; Moon+ files are used as they are.")
        return False
    before = _moon_stamp(moon_dir)
    print("Restarting Dropbox to check for new Moon+ marks...")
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


def library_from_key(key: str) -> str | None:
    """The library folder whose short hash is the part before the colon."""
    head = key.split(":", 1)[0]
    paths = []
    try:
        cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
        paths = [str(item.get("path") or "") for item in (cfg.get("libraries") or [])]
    except Exception:
        pass
    for path in paths:
        if path and lib_key(path) == head:
            return path
    return None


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


# -- the work ---------------------------------------------------------------

def main() -> int:
    ap = argparse.ArgumentParser(description="Add Moon+ highlights to a book.")
    ap.add_argument("--file", default="", help="the Moon+ notes export")
    ap.add_argument("--annotations", action="append", default=[],
                    help="a Moon+ .an file, for its bookmarks (can repeat)")
    ap.add_argument("--key", default="", help="book key, like b0c11b:1360")
    ap.add_argument("--library", default="", help="library folder instead of --key")
    ap.add_argument("--book-id", type=int, default=0, help="Calibre book id")
    ap.add_argument("--dropbox", action="store_true",
                    help="restart Dropbox first, to fetch new Moon+ files")
    ap.add_argument("--moon-dir", default="", help="the Moon+ folder, for --dropbox")
    ap.add_argument("--dry-run", action="store_true", help="show, do not save")
    args = ap.parse_args()

    if not args.file and not args.annotations:
        raise SystemExit("give --file, --annotations, or both")
    if args.dropbox:
        moon = Path(args.moon_dir) if args.moon_dir else \
            Path(args.annotations[0]).parent.parent if args.annotations else \
            Path(args.file).parent
        force_dropbox_sync(moon)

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

    wanted: list[dict] = []
    if args.file:
        export = Path(args.file)
        if not export.is_file():
            raise SystemExit(f"no such file: {export}")
        wanted = parse_export(export.read_text(encoding="utf-8", errors="replace"))
        if not any(ch["items"] for ch in wanted):
            raise SystemExit("no highlights found in that file")
    marks: list[dict] = []
    for name in args.annotations:
        file = Path(name)
        if not file.is_file():
            raise SystemExit(f"no such file: {file}")
        marks.extend(parse_annotations(file))
    if args.annotations and not marks:
        raise SystemExit("no bookmarks found in that file")

    book = reader.EpubBook(epub_for(library, book_id))
    try:
        chapters = [{"n": c["n"], "title": c["title"],
                     "text": plain(book.chapter_html(c["n"]))}
                    for c in book.chapters]
    finally:
        book.close()

    have = {(a.get("chapter"), _norm(a.get("quote") or "").lower())
            for a in reader.book_state(key)["annotations"]}
    added = skipped = missing = 0
    for section in wanted:
        stem = title_stem(section["title"])
        order = chapters
        if stem:
            named = [c for c in chapters if title_stem(c["title"]) == stem
                     or stem in title_stem(c["title"])]
            if named:
                order = named + [c for c in chapters if c not in named]
        for item in section["items"]:
            quote = _norm(item["quote"])
            if len(quote) < 3:
                continue
            at = next((c for c in order if quote.lower() in c["text"].lower()), None)
            if at is None:
                print(f"not found in the book: {quote[:70]}")
                missing += 1
                continue
            if (at["n"], quote.lower()) in have:
                skipped += 1
                continue
            print(f"chapter {at['n']} ({at['title']}): {quote[:70]}")
            if args.dry_run:
                added += 1
                continue
            reader.add_annotation(key, {
                "kind": "highlight", "color": "yellow", "chapter": at["n"],
                "chapter_title": at["title"], "quote": quote,
                "note": item["note"],
            })
            have.add((at["n"], quote.lower()))
            added += 1

    verb = "would add" if args.dry_run else "added"
    if args.file:
        print(f"{verb} {added}, already there {skipped}, not found {missing} "
              f"in {key}")

    # A bookmark becomes a fold. It carries the words of its page, not a place
    # in the markup, because that place only exists in a browser; the reader
    # finds the words on the page once and then keeps the corner there.
    folds_added = folds_skipped = folds_missing = 0
    have_folds = reader.book_state(key)["folds"] if marks else []
    for mark in marks:
        chapter, at = find_words(chapters, mark["words"])
        if chapter is None:
            print(f"bookmark not found in the book: {mark['words'][:70]}")
            folds_missing += 1
            continue
        preview = " ".join(mark["words"].split()[:FOLD_PREVIEW_WORDS])
        open_words = _open_words(mark["words"])
        same = [f for f in have_folds if f.get("c") == chapter["n"]
                and _open_words(f.get("preview") or "") == open_words]
        keep = [f for f in same if f.get("id") == mark["id"]
                and _norm(f.get("preview") or "") == preview]
        drop = [f["id"] for f in same if f not in keep]
        if keep and not drop:
            folds_skipped += 1
            continue
        print(f"fold at chapter {chapter['n']} ({chapter['title']}): "
              f"{preview}")
        fold = {"id": mark["id"], "c": chapter["n"],
                "r": round(at / max(1, len(chapter["text"])), 4),
                "p": 0, "sl": 0, "color": "red",
                "created": mark["created"], "preview": preview}
        if not args.dry_run:
            have_folds = reader.save_folds(key, [fold], drop)
        folds_added += 1
    if marks:
        print(f"{verb} {folds_added} fold(s), already there {folds_skipped}, "
              f"not found {folds_missing} in {key}")
    return 0 if not missing and not folds_missing else 1


if __name__ == "__main__":
    sys.exit(main())
