#!/usr/bin/env python3
"""Pack Calibre Crawler for shipping to someone else.

Runs from the calibre-crawler folder and writes a zip beside it (in the parent
directory) holding only what the application needs to run: the Python modules
(server, reader, Moon+ import and Read aloud), the three pages (library,
reader and summary notebook), the header wordmark, the icons, the launchers
and the vendor front-end code (PDF reader, reader fonts, the quote-card maker
and its fonts).

Everything else stays behind - documentation, config.json, saved searches,
unread marks, reader state, the converted-book cache, __pycache__, the personal
myResources folder, the packer itself. This is an allowlist rather than a list
of exclusions, so a new notes file or build script cannot slip into a shipment
by being forgotten.

The same files are packed three ways in releases/: the Windows zip, a macOS
tar.gz and a Linux tar.gz. run.sh and "Calibre Crawler.command" carry LF
endings and mode 755 in all three, and .bat files carry CRLF.

A clean config.example.json is added so the recipient can rename it to
config.json and fill in their own library paths.
"""

from __future__ import annotations

import io
import json
import os
import sys
import tarfile
import time
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
VERSION = "v1.1.5"
OUT = HERE / "releases" / ("calibre-crawler-" + VERSION + ".zip")
OUT_MAC = HERE / "releases" / ("calibre-crawler-" + VERSION + "-macos.tar.gz")
OUT_LINUX = HERE / "releases" / ("calibre-crawler-" + VERSION + "-linux.tar.gz")

# The whole application: these files at the top level...
INCLUDE_FILES = {
    "server.py",
    "reader.py",
    "reader.html",
    "index.html",
    "guide.html",
    "notebook.html",
    "header-text.svg",
    "favicon.svg",
    "cc.ico",
    "CC.bat",
    "Moon-Sync.bat",
    "open-browser.bat",
    "choose-browser.bat",
    "install.bat",
    "install.py",
    "install-tts.bat",
    "run.sh",
    "Calibre Crawler.command",
    "manifest.webmanifest",
    "sw.js",
    "offline.html",
    "favicon.png",
    "LICENSE",
}
# The Python modules server.py imports at start (moon_import is used for the
# Moon+ sync, tts_reader for Read aloud).
INCLUDE_FILES |= {"moon_import.py", "tts_reader.py"}
# ...and these folders, whole. vendor/ is the quote-card maker plus the fonts its
# cards are drawn in, so every file under it is needed.
INCLUDE_DIRS = {"vendor", "js", "thesaurus"}
# Build tools that ship too: the Feature Guide builder and its style. Only
# these two files go, not the whole tools folder.
EXTRA_FILES = {"tools/build_guide.py", "tools/guide_style.html"}
# Never worth shipping even inside an included folder.
SKIP_DIRS = {"__pycache__", ".freebuff", ".reader-cache"}
SKIP_SUFFIXES = (".pyc", ".log", ".lnk")

# If one of these goes missing the zip would start and then fail for the
# recipient, so say so now rather than finding out from them.
REQUIRED = (
    "server.py",
    "reader.py",
    "reader.html",
    "index.html",
    "guide.html",
    "notebook.html",
    "header-text.svg",
    "favicon.svg",
    "cc.ico",
    "tools/build_guide.py",
    "tools/guide_style.html",
    "moon_import.py",
    "tts_reader.py",
    "CC.bat",
    "Moon-Sync.bat",
    "open-browser.bat",
    "choose-browser.bat",
    "install.bat",
    "install.py",
    "install-tts.bat",
    "run.sh",
    "Calibre Crawler.command",
    "manifest.webmanifest",
    "sw.js",
    "offline.html",
    "favicon.png",
    "js/reader-main.js",
    "js/user-fonts.js",
    "js/cefr-words.json",
    "thesaurus/index.json",
    "thesaurus/chunks/a.json",
    "thesaurus/irregular-forms.json",
    "thesaurus/LICENSE.md",
    "thesaurus/WNDB_License.txt",
    "thesaurus/CREDITS.md",
    "vendor/quotecard/cardmaker.css",
    "vendor/quotecard/cardmaker.js",
    "vendor/quotecard/cardengine.js",
    "vendor/quotecard/cardfonts.js",
    "vendor/quotecard/fonts/card/inter-400.woff2",
    "vendor/quotecard/fonts/card/oswald-400.woff2",
    "vendor/quotecard/fonts/card/montserrat-400.woff2",
    "vendor/quotecard/fonts/card/ebgaramond-400.woff2",
    "vendor/quotecard/fonts/card/jetbrainsmono-400.woff2",
    "vendor/reader-fonts/roboto-condensed-400.woff2",
    "vendor/reader-fonts/cinzel-400.woff2",
    "vendor/reader-fonts/barlow-condensed-400.woff2",
    "vendor/reader-fonts/open-sans-400.woff2",
    "vendor/reader-fonts/source-sans-3-400.woff2",
    "vendor/reader-fonts/lato-400.woff2",
    "vendor/reader-fonts/bebas-neue-400.woff2",
)

DEFAULT_CONFIG = {
    "roots": [],
    "libraries": [],
    "active": "*",
    "viewer": "",
    "editor": "",
    "pdf_viewer": "calibre",
    "comic_viewer": "calibre",
    "epub_reader": "calibre",
    "epub_editor": "calibre",
    "viewer_paths": {},
    "sigil_path": "",
    "port": 8765,
}

SHIP_README = """Calibre Crawler - setup
=======================

1. Install Python 3 once (https://www.python.org/downloads/), ticking
   "Add python.exe to PATH" in its installer.

2. Double-click  install.bat  and wait. There is nothing to answer - it

   - copies the app to %LOCALAPPDATA%\\Calibre Crawler,
   - finds the Calibre libraries and writes config.json,
   - adds a desktop and a Start-menu shortcut,
   - checks the files it copied,
   - starts Calibre Crawler.

   No administrator rights, and nothing is written outside its own folder
   and those two shortcuts.

3. From then on, open it from the "Calibre Crawler" shortcut.

Nothing to configure
--------------------
Calibre's own library list is read first, so every library Calibre already
knows about appears on its own. A library Calibre has never been told about
can be added in the app, or by putting its folder in config.json under
"roots".

What it does
------------
Library page:
- Search one or all your Calibre libraries at once: title, author, series,
  tag, publisher, language, format, dates, saved searches and recent queries.
- List, Covers, Mosaic and Spines book views; a book details panel with
  full metadata, a formatted description, formats and actions.
- Spines view: books on a shelf with cover-derived colours, wood shelves,
  a face-out newest book, hover covers, genre-based spine fonts and
  superscript trademark symbols.
- Continue reading, Favorites, To be read and Read shelves; read and unread
  marks. A book on the Read shelf can have Started and Finished dates.
- Pulsing heart button in the library and reader toolbars: the author's short
  kindness letter and links to his pages.
- Review view (metadata gaps, missing files, possible duplicates) and a
  Statistics view (totals, formats, ratings, decades, per library).
- 67 app themes checked for readable contrast, a theme maker, and a reading
  record of minutes read and pages turned.
- Import your own fonts (TTF, OTF, WOFF, WOFF2) in the Theme maker and the
  reader. All shipped and imported fonts work offline.
- "Check for updates" compares this copy with GitHub only when pressed.
- Book icon: Feature Guide. Opens the full guide to every feature, how to
  use it and its keys in a new tab.
- Settings menu: export or import all your data as one zip file.

Reader page:
- Open EPUB, MOBI, AZW3 and PDF; PDF page view has real pages, zoom,
  rotate, text selection, snapshots and password support.
- Paged or continuous layouts, 1-3 columns, fonts, spacing, indent,
  hyphenation, page turns, reader feels, light/sepia/dark themes, custom
  page and text colours, paper and custom textures, image fitting.
- Eye protection (blue light), brightness, perception expander guide lines.
- Focus mode (paragraph, sentence, line or word) with auto-read and
  words-per-minute setting; speed reader with word timing and resume.
- Auto-scroll with a cassette bar (line, page or pixels), auto page turn and
  a reading session timer.
- Read aloud with browser, Edge, Kokoro, Azure and Piper voices, voice
  lists, 0.5x-2x speed, pause sliders, word highlight and page follow.
- Search inside the book (contains, whole words, regex, nearby words).
- Highlights in four colours plus custom, notes, folds (bookmarks), Undo
  for deletes, and export to Markdown, HTML, Text, Obsidian, Joplin, Notion.
- Flashcards with study mode, review boxes and Anki/CSV/JSON export.
- Vocabulary and master vocabulary with spaced review, bulk actions and
  Anki/CSV/JSON (and Markdown for the master list) export.
- Quotes collection ("best things said") with optional speaker line, master
  quote list, and Markdown/HTML/EPUB export.
- Summary notebook per book with Markdown/HTML/EPUB export.
- Mind map tab in the side panel: a map of the whole book or of each chapter,
  8 Buzan-style templates, curved tapered branches, 34 colour shades, four
  node shapes, branch collapse, drag, delete and reset, and PNG or PDF export
  (one map or all maps of the book). Maps are saved on the server.
- Breeze Reading: shows short definitions above hard words, with CEFR or
  IELTS levels and word meanings from a local word file. Creative Reading
  opens a dandelion thesaurus popup on a hovered word (off by default).
- Local WordNet thesaurus in the Dictionary panel (part of speech,
  definitions, examples, synonyms and opposites), cached offline.
- Translate the page in view; dictionary lookup cached for offline use;
  translate a selection; quote card image maker.
- Reading presets (Fiction, Memoir, Technical, Self-Help, Spiritual)
  with categories, labels, filters, exports and a custom preset editor.
- Zettelkasten notes across all books, with tags, links, backlinks and
  export to Markdown, JSON or CSV.
- Book icon: Feature Guide in a new tab.
- Profiles, per-book settings, side panel on left or right, themes and
  custom reader themes, Moon+ Reader sync, keyboard shortcuts and Help.
- Offline reading: opened chapters, the manifest and the stylesheet are
  kept in the browser, so the saved book opens without the server.
- Optional HTTPS with a self-made certificate (--https).
- Installable PWA with an update prompt and a protected data backup.

Read aloud (optional extras)
----------------------------
Read aloud works at once with the browser voice. For the other engines, run
install-tts.bat once (needs the internet). It installs:

    edge-tts     online voices, the default engine
    piper-tts    local voices; a voice downloads on first use

Kokoro is not installed by that file. To use it, run:

    pip install kokoro-onnx

and put kokoro-v1.0.onnx and voices-v1.0.bin in user/kokoro/ (about 350 MB,
from the kokoro-onnx releases page). Azure needs your own key and region in
config.json (azure_speech_key, azure_speech_region).

Moon+ Reader sync (optional)
----------------------------
Moon-Sync.bat reads Moon+ Reader Pro marks from
%USERPROFILE%\\Dropbox\\Apps\\Books\\.Moon+ and brings them into the reader.
CC.bat runs it before the page opens. It does nothing when that folder is
not present.

Choosing the browser (optional)
-------------------------------
CC.bat opens the Windows default browser and asks nothing. To pin a particular
one, run this once; the answer is saved in browser.txt beside it:

    CC.bat --choose-browser

macOS
-----
Unpack calibre-crawler-v1.1.5-macos.tar.gz, then from the calibre-crawler
folder:

    ./run.sh                     start it and open the page in the browser
    ./run.sh --install-menu      add "Calibre Crawler" to ~/Applications
    ./run.sh --remove-menu       take it out again

You can also double-click "Calibre Crawler.command" in Finder. The first time,
right-click it and choose Open (or allow it in System Settings > Privacy &
Security). If Finder says it is not executable, run:  chmod +x run.sh
"Calibre Crawler.command"

python3 install.py does the same as install.bat: it copies the app to
~/Library/Application Support/Calibre Crawler, adds the app and starts it.
Python 3.8 or newer is needed (brew install python or from python.org).
CC.bat and install.bat do nothing here.

Linux
-----
Unpack calibre-crawler-v1.1.5-linux.tar.gz, then from the calibre-crawler
folder:

    ./run.sh                     start it and open the page in the browser
    ./run.sh --install-menu      add "Calibre Crawler" to the app menu
    ./run.sh --remove-menu       take it out again

python3 install.py does the same as install.bat: it copies the app to
~/.local/share/Calibre Crawler, writes an application-menu entry and starts
it. Python 3.8 or newer is needed; the file picker also needs tkinter
(sudo apt install python3-tk on Debian/Ubuntu). CC.bat and install.bat do
nothing here.

Doing it by hand instead
------------------------
- Rename config.example.json to config.json (optionally set "roots").
- Double-click CC.bat on Windows (or run:  python server.py --open).
- On macOS or Linux run:  ./run.sh
- The page opens on the port the app prints (8765 when it is free, or
  the first free port above it).

Notes
-----
- The app reads metadata.db in read-only mode. The optional Edit metadata
  button saves through Calibre's own calibredb tool (it closes Calibre
  first), backs up metadata.db to backups/, and embeds the metadata into
  the book files.
- Reader state (highlights, notes, bookmarks, reading position) is stored in
  user/reader-state.json; custom theme images live in user/theme-images/.
  The user/ folder is created on first run.
- Saved searches live in searches.json; unread marks in unread.json;
  Favorites, To be read and Read in shelves.json, with the read dates.
- The app itself needs only the Python standard library - no pip install.
  The optional Read aloud server engines use the packages listed above.
- Running install.bat again updates the program and keeps your config.json,
  saved searches, unread marks and reader state.
"""


def shipped(rel: str) -> bool:
    """True when this relative path belongs in a shipment."""
    name = rel.rsplit("/", 1)[-1]
    if name.endswith(SKIP_SUFFIXES):
        return False
    if rel in EXTRA_FILES:
        return True
    if "/" not in rel:
        return rel in INCLUDE_FILES
    return rel.split("/", 1)[0] in INCLUDE_DIRS


def walk_dirs(rel_dir: str) -> list[str]:
    """Which subfolders of a shipped folder to descend into."""
    root = HERE if not rel_dir else HERE / rel_dir
    keep = []
    for name in sorted(os.listdir(root)):
        path = root / name
        if not path.is_dir() or name in SKIP_DIRS or name.startswith("."):
            continue
        if rel_dir in ("", "."):
            if name in INCLUDE_DIRS:
                keep.append(name)
            elif name == "tools":
                keep.append(name)
        elif rel_dir.split("/", 1)[0] in INCLUDE_DIRS or rel_dir == "tools":
            keep.append(name)
    return keep


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    if OUT.exists():
        OUT.unlink()

    picked: list[str] = []

    def collect(rel_dir: str) -> None:
        root = HERE if not rel_dir else HERE / rel_dir
        for name in sorted(os.listdir(root)):
            path = root / name
            rel = f"{rel_dir}/{name}" if rel_dir else name
            if path.is_dir():
                if name in walk_dirs(rel_dir):
                    collect(rel)
            elif shipped(rel):
                picked.append(rel)

    collect("")

    missing = [R for R in REQUIRED if R not in picked]
    if missing:
        print("These files the app needs are missing, so no archives were written:")
        for m in missing:
            print("  " + m)
        sys.exit(1)

    parts: list[tuple[str, bytes, int]] = []
    for rel in picked:
        src = HERE / rel
        low = rel.lower()
        if low.endswith((".bat", ".cmd")):
            # cmd.exe cannot find its own :labels in a batch file with Unix
            # line endings, so every .bat ships as CRLF whatever the
            # working copy happens to use.
            body = src.read_bytes().replace(b"\r\n", b"\n").replace(b"\r", b"\n")
            parts.append(("calibre-crawler/" + rel, body.replace(b"\n", b"\r\n"), 0o644))
        elif low.endswith((".sh", ".command")):
            # The mirror image: bash reads a shebang ending in \r as
            # "#!/usr/bin/env bash\r", so a shell script must ship as LF,
            # and it needs its executable bit to be started from a
            # .desktop entry (run.sh) or by double-click in Finder (.command).
            body = src.read_bytes().replace(b"\r\n", b"\n").replace(b"\r", b"\n")
            parts.append(("calibre-crawler/" + rel, body, 0o755))
        else:
            parts.append(("calibre-crawler/" + rel, src.read_bytes(), 0o644))
    parts.append(("calibre-crawler/config.example.json",
                  (json.dumps(DEFAULT_CONFIG, indent=2) + "\n").encode("utf-8"), 0o644))
    parts.append(("calibre-crawler/SHIP-README.txt", SHIP_README.encode("utf-8"), 0o644))

    for archive in (OUT, OUT_MAC, OUT_LINUX):
        if archive.exists():
            archive.unlink()

    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data, mode in parts:
            info = zipfile.ZipInfo(name)
            info.external_attr = mode << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, data)

    stamp = int(time.time())
    for archive in (OUT_MAC, OUT_LINUX):
        with tarfile.open(archive, "w:gz") as t:
            for name, data, mode in parts:
                info = tarfile.TarInfo(name)
                info.size = len(data)
                info.mode = mode
                info.mtime = stamp
                t.addfile(info, io.BytesIO(data))

    skipped = sorted(p.name for p in HERE.iterdir()
                     if p.name not in INCLUDE_FILES and p.name not in INCLUDE_DIRS)
    print(f"Created: {OUT}")
    print(f"Created: {OUT_MAC}")
    print(f"Created: {OUT_LINUX}")
    print(f"Files packed: {len(picked)} (+ config.example.json, SHIP-README.txt)")
    print("Left out: " + ", ".join(skipped))


if __name__ == "__main__":
    main()
