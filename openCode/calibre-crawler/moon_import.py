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
import re
import sqlite3
import sys
from pathlib import Path

import reader

HERE = Path(__file__).resolve().parent
CONFIG = HERE / "config.json"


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
    ap.add_argument("--file", required=True, help="the Moon+ notes export")
    ap.add_argument("--key", default="", help="book key, like b0c11b:1360")
    ap.add_argument("--library", default="", help="library folder instead of --key")
    ap.add_argument("--book-id", type=int, default=0, help="Calibre book id")
    ap.add_argument("--dry-run", action="store_true", help="show, do not save")
    args = ap.parse_args()

    export = Path(args.file)
    if not export.is_file():
        raise SystemExit(f"no such file: {export}")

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

    wanted = parse_export(export.read_text(encoding="utf-8", errors="replace"))
    if not any(ch["items"] for ch in wanted):
        raise SystemExit("no highlights found in that file")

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
    print(f"{verb} {added}, already there {skipped}, not found {missing} "
          f"in {key}")
    return 0 if not missing else 1


if __name__ == "__main__":
    sys.exit(main())
