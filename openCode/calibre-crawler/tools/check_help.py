#!/usr/bin/env python3
"""Keep the Help panels honest.

Checks, in this order:

1. The app answers on the usual URLs (/, /reader, /sw.js, /js/reader-main.js)
   and the service worker's shell lists the split script and a fresh cache.
2. Every key printed in the reader's Help overlay has something in the code
   that handles that key (or a rebindable default for it).
3. Every key printed in the library's Help menu has a handler in index.html.
4. The reader's rebindable actions all have a label and a default.

It is deliberately shallow: it proves a listed key has *a* handler, not that
the handler does what the row says. That is still the check that would have
caught "Shift + -" being dead and `Ctrl + F` doing two things.

    py -3 tools/check_help.py            # read files only
    py -3 tools/check_help.py --http     # also probe a running server
"""

from __future__ import annotations

import argparse
import re
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
READER = HERE / "reader.html"
READER_JS = HERE / "js" / "reader-main.js"
INDEX = (HERE / "index.html")
SW = HERE / "sw.js"

# A kbd label -> the literals that count as "the code handles this key".
# Each entry lists alternatives; any one of them is enough.
KEYS = {
    "←": ['"ArrowLeft"'],
    "→": ['"ArrowRight"'],
    "↑": ['"ArrowUp"'],
    "↓": ['"ArrowDown"'],
    "Page Up": ['"PageUp"'],
    "Page Down": ['"PageDown"'],
    "Home": ['"Home"'],
    "End": ['"End"'],
    "Enter": ['"Enter"'],
    "Space": ['e.key === " "', '"Space"'],
    "Esc": ['"Escape"'],
    "?": ['"?"', '"Shift+?"'],
    "A": ['"A"', '"a"'],
    "L": ['"L"', '"l"'],
    "S": ['"S"', '"s"'],
    "F": ['"F"', '"f"'],
    "B": ['"B"', '"b"'],
    "U": ['"U"', '"u"'],
    "N": ['"N"', '"n"'],
    "P": ['"P"', '"p"'],
    "H": ['"H"', '"h"'],
    "C": ['"C"', '"c"'],
    "D": ['"D"', '"d"'],
    "1": ['"1"'],
    "2": ['"2"'],
    "3": ['"3"'],
    "[": ['"["'],
    "]": ['"]"'],
    "Shift + =": ['"Shift+="'],
    "Shift + -": ['"Shift+-"'],
    "Shift + D": ['"Shift+D"'],
    "Shift + N": ['"Shift+N"'],
    "Ctrl + ↑": ['"ArrowUp"'],
    "Shift + Space": ['e.key === " "'],
    "Shift + Enter": ['"Enter"'],
    "G": ['"G"', '"g"'],
    "Ctrl + ↓": ['"ArrowDown"'],
    "Ctrl +": ['"+"'],
    "Ctrl -": ['"-"'],
    "Ctrl 0": ['"0"'],
    "Shift + ↑": ['"ArrowUp"'],
    "Shift + ↓": ['"ArrowDown"'],
    # Documented on purpose as the browser's own: no handler expected.
    "Ctrl/Cmd + F": None,
    "Ctrl/Cmd + K": ['"k"'],
}

# Rows that are a phrase, not a key: skip them (they describe mouse use).
PHRASE_SKIP = ("Select text", "in the page box")


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


def help_rows(page: str, block: str) -> list[str]:
    start = page.find(block)
    if start < 0:
        return []
    end = page.find("</div>\n</div>", start)
    chunk = page[start:end if end > 0 else len(page)]
    return re.findall(r"<kbd>(.*?)</kbd>", chunk, re.S)


def check_keys(labels: list[str], haystack: str, where: str) -> list[str]:
    problems = []
    for raw in labels:
        label = re.sub(r"<[^>]+>", "", raw).strip()
        if not label or any(p in label for p in PHRASE_SKIP):
            continue
        # A row can print several keys ("Press X / Y"), but a label like
        # "Ctrl/Cmd + F" is one key with two names, so it wins as a whole.
        if label in KEYS:
            parts = [label]
        else:
            parts = [p.strip() for p in label.split("/") if p.strip()]
        for part in parts:
            wanted = KEYS.get(part)
            if wanted is None:
                if part in KEYS:
                    continue
                problems.append(f"{where}: no mapping for key {part!r}")
                continue
            if not any(w in haystack for w in wanted):
                problems.append(
                    f"{where}: {part!r} is listed but no handler literal "
                    f"({' / '.join(wanted)}) was found")
    return problems


def check_defaults(js: str) -> list[str]:
    problems = []
    for action in ("up", "down", "theme", "auto", "listen", "side", "focus",
                   "fold", "unit", "nextUnit", "prevUnit", "slow", "fast",
                   "help", "hl", "note", "card", "define"):
        if f"{action}:" not in js:
            problems.append(f"reader: DEFAULT_KEYS has no {action!r} entry")
        if f"{action}:" not in js.split("function keyLabel", 1)[-1][:1200]:
            problems.append(f"reader: keyLabel has no {action!r} label")
    return problems


def probe(url: str) -> tuple[int, bytes]:
    with urllib.request.urlopen(url, timeout=5) as res:  # noqa: S310 (loopback)
        return res.status, res.read()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--http", action="store_true",
                    help="also check a server already running on 127.0.0.1:8765")
    args = ap.parse_args()

    problems: list[str] = []
    if not READER_JS.is_file():
        problems.append("js/reader-main.js is missing; run tools/split_reader.py")
    reader_js = read(READER_JS) if READER_JS.is_file() else ""
    reader_html = read(READER)
    index_html = read(INDEX)
    sw = read(SW)

    problems += check_keys(help_rows(reader_html, 'id="helpmodal"'),
                           reader_js + reader_html, "reader Help")
    problems += check_keys(help_rows(index_html, 'id="helpMenu"'),
                           index_html, "library Help")
    problems += check_defaults(reader_js + reader_html)

    if "/js/reader-main.js" not in sw:
        problems.append("sw.js shell does not list /js/reader-main.js")

    if args.http:
        base = "http://127.0.0.1:8765"
        for path in ("/", "/reader", "/sw.js", "/js/reader-main.js"):
            try:
                status, body = probe(base + path)
            except Exception as exc:  # noqa: BLE001 - report, do not trace
                problems.append(f"{path}: {exc}")
                continue
            if status != 200:
                problems.append(f"{path}: HTTP {status}")
            if path == "/sw.js":
                m = re.search(rb'cc-shell-v(\d+)', body)
                if not m:
                    problems.append("sw.js: no cache version")

    if problems:
        print("Help and code disagree:")
        for p in problems:
            print("  -", p)
        return 1
    print("Help, code and shell agree.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
