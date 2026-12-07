#!/usr/bin/env python3
"""Move reader.html's main inline script into js/reader-main.js.

The reader was one 10k-line file: markup, CSS and three inline scripts in one
place, which made every edit a search and kept the service worker from caching
the code separately from the page. This script lifts the big script (the one
that starts the reader IIFE) into a served file and leaves a src= tag behind.

It is idempotent: run it again after the split and it says so and writes
nothing. Run from the app folder:

    py -3 tools/split_reader.py
"""

from __future__ import annotations

import re
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
PAGE = HERE / "reader.html"
JS_DIR = HERE / "js"
OUT = JS_DIR / "reader-main.js"

OPEN = re.compile(r"<script>\s*\(function \(\) \{\s*\"use strict\";")
CLOSE = re.compile(r"\r?\n</script>")


def main() -> int:
    text = PAGE.read_text(encoding="utf-8", newline="")
    if 'src="/js/reader-main.js"' in text:
        print("reader.html already points at /js/reader-main.js; nothing to do.")
        return 0
    m = OPEN.search(text)
    if not m:
        print("could not find the reader's main inline script")
        return 1
    end = CLOSE.search(text, m.end())
    if not end:
        print("could not find the end of that script")
        return 1
    # Keep the IIFE itself: only the <script> tag moves, not its contents.
    body = text[m.start() + len("<script>"):end.start()]
    if "</script" in body.lower():
        print("the script contains </script; refusing to split")
        return 1

    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False,
                                     encoding="utf-8") as tmp:
        tmp.write(body)
        tmp_path = Path(tmp.name)
    try:
        check = subprocess.run(["node", "--check", str(tmp_path)],
                               capture_output=True, text=True)
    except FileNotFoundError:
        check = None
    if check is not None and check.returncode != 0:
        print("the extracted script does not parse; nothing written")
        print(check.stderr.strip()[:2000])
        return 1
    tmp_path.unlink(missing_ok=True)

    JS_DIR.mkdir(exist_ok=True)
    OUT.write_text(body, encoding="utf-8", newline="")
    replacement = '<script src="/js/reader-main.js"></script>'
    page = text[:m.start()] + replacement + text[end.end():]
    PAGE.write_text(page, encoding="utf-8", newline="")
    print(f"wrote {OUT.relative_to(HERE)} ({len(body):,} bytes)")
    print(f"reader.html is now {len(page):,} bytes (was {len(text):,})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
