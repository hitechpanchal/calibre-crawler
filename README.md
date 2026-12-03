# Calibre Crawler

A local web reader for a [Calibre](https://calibre-ebook.com/) library. It reads
Calibre's `metadata.db` read-only and serves a searchable library plus an
in-browser reader for EPUB, MOBI, AZW3 and PDF books, with highlights, notes,
bookmarks, flashcards, read-aloud and a speed reader. No accounts, no cloud and
no administrator rights.

The app lives in [`openCode/calibre-crawler/`](openCode/calibre-crawler/); this
README sits at the git root because the repository root is the folder *above*
the project.

## Run it

Double-click `openCode/calibre-crawler/CC.bat`, or from a terminal:

```
cd openCode\calibre-crawler
CC.bat
```

`CC.bat` finds a working Python 3 (skipping the Microsoft Store `python.exe`
alias, and installing Python with winget if none is found), starts
`server.py --open` and opens the page at <http://127.0.0.1:8765>.

To choose which browser it opens in, run `CC.bat --choose-browser`; the choice is
saved in `browser.txt` and used next time.

## First-time setup

`install.bat` finds the Calibre libraries, writes `config.json`, copies the app
to a permanent folder and makes the shortcuts, then offers to start the reader.
`CC.bat` also works on its own once `config.json` names your libraries.

Requirements: Windows, Python 3, and an existing Calibre library folder.

## Docs

`openCode/calibre-crawler/Documentation/` holds the living documents:
`BUILD_LOG.md` (what shipped, by date), `CHECKLIST.md` (every request and where
it lives), `FEATURE_ROADMAP.md` (what is planned, and which other readers were
surveyed), `RESOURCES_ADOPTED.md` (what each resource gave) and
`MASTER_PROMPT.md`.
