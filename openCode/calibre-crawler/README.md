# Calibre Crawler

A local, private search and study reader for your Calibre libraries.
Search your books, then read EPUB, MOBI, AZW3 and PDF in the same place.
No account, no cloud, no telemetry.

## Quick start

```bash
cd calibre-crawler
python server.py
```

Open the URL the server prints (normally `http://127.0.0.1:8765`). Add your
Calibre library folders in library settings and press **Rescan**.

On Windows, `CC.bat` runs the same server. On Linux, use `./run.sh`.
Use `--https` for a local self-made certificate.

## What it does

- Faceted search across title, author, series, tags, publisher, language,
  format and dates, with saved searches and recent queries.
- Library views (List, Covers, Mosaic), Reading list, unread marks, shelves,
  library review, statistics and an update check.
- Reader with page layout, themes, texture backgrounds, eye protection,
  page turns, focus mode, auto-scroll, auto page turn and a speed reader.
- Highlights in four colours and three styles (highlight, underline,
  squiggly), notes, bookmarks (folds), footnote popups, keyword search
  inside a book, and read aloud with a sleep timer.
- Study tools: flashcards and vocabulary with review boxes and master
  lists, quotes collection, summary notebook, dictionary and translation,
  and export to Markdown, HTML, Text, EPUB, Obsidian, Joplin and Notion.
- Bilingual sentence-by-sentence translation, reading ruler, dialogue
  highlighting and custom CSS per book.
- Offline reading of opened chapters (PWA), Moon+ Reader import and sync,
  and a one-zip export/import of your data.

## Documentation

- [User Guide](Documentation/USER_GUIDE.md) — how to use every feature.
- [Overview](Documentation/OVERVIEW.md) — what the app is and how it works.
- [Contributing](CONTRIBUTING.md) — how to work on the code.
- [Pending features](Documentation/PENDING_FEATURES.md) — the backlog.
- [Build log](Documentation/BUILD_LOG.md) — change history.

## Credits

Built by [@hitechpanchal](https://hitechpanchal.github.io/Profile/).
