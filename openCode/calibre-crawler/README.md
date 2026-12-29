# Calibre Crawler

**A local, private library and reading app for your Calibre books.**

Calibre Crawler began as a quick search front-end for Calibre libraries. It is
now a complete reading and study app: search every book you own, then read
EPUB, MOBI, AZW3 and PDF in the same place, with highlights, notes, flashcards,
vocabulary, quotes, translation, read aloud, a speed reader and a quote-card
maker.

Everything runs on your own computer. There is no account, no cloud and no
telemetry. Your Calibre database is only read, never changed.

Calibre Crawler is free. You can download it, use it and share it at no cost.
There is no paid version, no price and no subscription.

![Calibre Crawler — library page](Documentation/screenshots/git/library.png)

## Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Project structure](#project-structure)
- [How it is built](#how-it-is-built)
- [Contributing](#contributing)
- [Documentation](#documentation)
- [Credits and license](#credits-and-license)

## Screenshots

### Library — search, filters, reading list and book details

Faceted search across every library at once, saved searches, recent queries,
Continue reading, unread marks, reading status (Reading / Complete /
Abandoned), shelves, library review, statistics and typo-tolerant search.

![Library page](Documentation/screenshots/git/library.png)

### Covers view — a grid of covers with title, author and progress

Switch between **List**, **Covers**, **Mosaic** and **Spines** in one click.
Every font the library, reader and quote-card maker use ships inside the app
(see `Documentation/FONTS.md`) and is cached for offline use. No commercial
font file is included. You can import your own font files from the library
Theme maker or the reader's Text settings; they stay in this browser and work
offline. **Spines** stands books on a shelf, each spine coloured from its own cover
with clear dark or cream text, and each spine is as thick as its page count
says (from the file size). The last added book in the main library stands
face-out with its cover, and so does the newest book in a shelf view. Hover
a spine to turn it and show its cover. Covers, mosaic tiles and the
book-information cover look like real books. Search, filter, sort, shelves and paging work in every
view, and a click selects a book to show its details.

![Covers view](Documentation/screenshots/git/covers.png)

### Statistics — “Library at a glance”

Totals for books, authors, series, tags, publishers and languages; formats,
ratings, books by decade and counts by library, read straight from your
Calibre databases.

![Library statistics](Documentation/screenshots/git/stats.png)

### Reader — paged EPUB with contents, themes and quick actions

Paged or continuous flow, one to three columns, reader feels and themes,
eye-protection warmth, focus mode, auto-scroll, auto page turn, footnotes in a
popup, bilingual sentence-by-sentence translation, a reading ruler, dialogue
highlighting and custom CSS per book.

![Reader](Documentation/screenshots/git/reader.png)

### Dictionary lookup — senses, Wiktionary and Wikipedia cards

Double-click a word (or select it and press **Look up**) to see phonetics and
senses, Wiktionary and Wikipedia cards, and your own web searches. Each lookup
is saved to Vocabulary with the sentence where the word was found.

![Dictionary lookup with Wiktionary and Wikipedia cards](Documentation/screenshots/git/lookup.png)

### Command palette — every action and setting behind `Ctrl+Shift+P`

Type to filter 25 actions and settings: side panel tabs, settings panels,
Find in book, Read aloud, Auto-scroll, Focus mode, Help, and switches for page
theme, E-ink mode, dialogue highlighting, reading ruler, auto-save of looked-up
words and text size.

![Command palette](Documentation/screenshots/git/palette.png)

### Quote card maker — layouts, card shapes and a QR link

Three layouts, several typefaces, colour and border controls, card shapes from
16:9 to 9:16, a QR link printed on the card, and download or share as JPG, PNG
or WebP.

![Quote card maker](Documentation/screenshots/git/quote-card.png)

## Features

### Library

- **Every library at once.** Each Calibre `metadata.db` under your roots is
  found and can be searched alone or all together.
- **Faceted search.** Title, author, series, tag, publisher, language, format
  and date filters, field words (`author:`, `tag:`, `pub:1960-1980`, …),
  `+`/`-`, phrases, `OR`, saved searches and recent queries. Calibre custom
  columns (`#edition:3`, `#epubcheck_result:true`) and grouped search terms
  (`mygroup:value`) work too. A small typo in a word of four or more letters
  is corrected and the search retried.
- **Views and lists.** List, Covers, Mosaic and Spines views; a Reading view;
  Favorites
  and To be read shelves; unread marks; **Edit metadata** in the book panel
  (uses Calibre's `calibredb`, works across libraries, and embeds the metadata
  into the EPUB and other book files); data files from the book's Calibre
  `data` folder (listed and opened from the book panel; **Data folder** opens
  the folder); **Reading status** (Reading, Complete,
  Abandoned); and a Continue reading strip.
- **Book details.** Cover, metadata, identifiers, description, formats, and
  actions to read in the browser, edit in Calibre, open the folder, or use an
  external viewer.
- **Review and Statistics.** Metadata gaps, possible duplicates, missing files,
  and totals for the whole library.
- **Open from disk.** Open an EPUB, MOBI, AZW3 or PDF file that is not in a
  Calibre library.

### Reader

- **Formats.** EPUB, MOBI, AZW3 and PDF, with a PDF page view (thumbnails,
  zoom, link layer, snapshot).
- **Layout.** Page-by-page or continuous flow, one to three pages side by side,
  page width, padding, alignment, hyphenation, paragraph spacing and indent.
- **Looks.** Reader feels (Classic, Play Books, iBooks, Paper, E-ink),
  light/sepia/dark page themes, reader themes with a live contrast report,
  background textures, page colours and a screen light with blue-light
  control. **E-ink mode** turns off all motion and shadows and paints black on
  white.
- **Moving around.** Contents, keyboard turns, click zones, reading progress,
  per-book memory of position and settings, and **bookmark folds** anchored to
  the words on the page.
- **Reading aids.** Footnote popups (also for notes in other chapters),
  keyword search inside a book, a reading ruler, dialogue highlighting,
  custom CSS, and **Focus mode**.
- **Read aloud.** Edge TTS (online), Kokoro, Piper, Azure TTS and the browser
  voice; sleep timer, pause after each sentence, sentence and paragraph jump
  keys, and a spoken-word highlight that follows the page.
- **Speed reader.** Spritz-style and Swift-style RSVP with per-book speed.
- **Translate.** A translation band for the page or sentence-by-sentence
  bilingual mode, with a transliteration line.
- **Command palette.** `Ctrl+Shift+P` opens a search box over actions and
  settings.
- **Reading record.** The 📊 button shows today and all-time totals, current
  and longest streaks, average daily time, reading speed in words per minute,
  a day-by-day calendar for the last 26 weeks, and time per book with merge
  and delete.

### Study and sharing tools

- **Highlights and notes** in four colours and three styles (highlight,
  underline, squiggly), with a marks list, search and export. Reading presets
  (Standard, Study, Fiction, Memoir, Technical, Self-Help, Spiritual) set a
  label set for each book. With a labeled preset the selection bar has a label
  picker, saved highlights show a label
  badge, and the popup changes or clears the label. The Marks list searches
  labels and filters by label or unlabelled marks. **Edit** beside the preset
  menu opens a preset editor: make, copy, change and delete your own presets
  with your own categories, labels, colours and tags. Built-in presets
  cannot be changed.
- **Flashcards and vocabulary** with review boxes (Again / Hard / Good),
  due dates, master lists, bulk actions and a study overlay.
- **Dictionary lookup** with auto-save to Vocabulary and the sentence where
  the word was found; Wiktionary and Wikipedia cards; your own `%WORD%` web
  searches.
- **Quotes — “Best things said”.** Save quotes from the book, keep a master
  list across books, generate quote cards with a QR link, and export.
- **Zettelkasten.** Atomic notes kept across all books. Open the **Z** tab in
  the side rail, add one idea per note with tags and links, see backlinks and
  the source book or chapter, and export as Markdown, JSON or CSV.
- **Mind map.** A Tony Buzan style map of the book or of each chapter in the
  side panel. Templates give a central topic, coloured tapered curved branches
  and one keyword per node. Add, drag, edit, delete or reset nodes; pick from
  34 colour shades. Export one map as PNG or PDF in landscape or portrait, or
  all maps of the book in one PDF. Maps are saved on the server with the
  book's notes and highlights.
- **Summary notebook.** One summary per chapter plus a whole-book summary.
- **Export.** Markdown, HTML, Text, EPUB, Obsidian, Joplin, Notion, CSV and
  Anki-ready word lists; one-zip backup and restore of your own data.

### Offline, privacy and extras

- **Offline reading** of opened chapters through the service worker and
  IndexedDB, and an installable PWA with an update prompt.
- **Moon+ Reader** import of highlights and bookmarks, and optional sync of
  the reading place and folds. A book that opens from Moon+ at start opens
  in its own window, beside the library page.
- **HTTPS** with a self-made certificate (`--https`).
- **No database of its own.** State is plain JSON in the `calibre-crawler`
  folder and in browser storage. Nothing is sent to a third party except the
  dictionary, Wikipedia/Wiktionary, translation and TTS requests you ask for.

## Requirements

- **Python 3** — the app uses only the Python standard library.
- A modern Chromium-based browser (Chrome, Edge or Brave).
- An optional Calibre library. You can also open single book files from disk.
- Optional for server read aloud: `pip install edge-tts piper-tts` (or run
  `install-tts.bat` on Windows).

## Quick start

```bash
cd calibre-crawler
python server.py
```

Open `http://127.0.0.1:8765`. Add your Calibre library folders in library
settings and press **Rescan**.

- On Windows, `CC.bat` starts the same server. On Linux, use `./run.sh`.
- Change the port with `--port 8766` or in `config.json`.
- Use `--https` for a local self-made certificate.

## Project structure

| Path | Role |
|------|------|
| `server.py` | HTTP server (standard library), routes, library, reader and study APIs |
| `reader.py` | EPUB/MOBI/AZW3/PDF extraction, chapter model, reader state, exports, Moon+ sync |
| `tts_reader.py` | Server read aloud engines (Edge, Piper, Kokoro) |
| `index.html` | Library page |
| `reader.html` | Reader shell, styles and the in-app Help overlay |
| `js/reader-main.js` | Reader logic: layout, marks, study tools, read aloud, translation, footnotes, palette |
| `js/english-frequency.js` | Word-frequency list for the speed reader |
| `notebook.html` | Standalone summary notebook view |
| `sw.js` | Service worker and offline cache (`CACHE` name) |
| `vendor/` | Bundled libraries: PDF.js, quote-card maker, QR generator, fonts (about 6 MB) |
| `tools/` | Checks: `check_help.py`, `check_contrast.py`, `test_sort_paging.js`; `shoot_readme.cjs` refreshes the README screenshots |
| `Documentation/` | Overview, user guide, build log, changelog, screenshots |

## How it is built

- **No build step.** The front end is plain HTML, CSS and JavaScript. The
  reader logic is one script, `js/reader-main.js`.
- **Python standard library only** on the server. No pip packages are needed
  to run the app.
- **Cache-first PWA.** `sw.js` keeps the app shell and every new asset in the
  browser cache; the `CACHE` name is bumped on every HTML, JS or CSS change.
- **Plain JSON files** hold state (`user/reader-state.json`, `unread.json`,
  `status.json`, `shelves.json`, `searches.json`). Calibre's database is
  read in read-only mode; metadata edits save through Calibre's own
  `calibredb` tool.
- **Small vendored libraries** (MIT or similar): PDF.js, the quote-card maker
  and qrcode-generator, and the reading fonts.

Code size today: about 5,500 lines in `server.py`, 4,400 in `reader.py`,
4,500 in `index.html`, 3,800 in `reader.html` and 14,300 in
`js/reader-main.js`.

## Contributing

Contributions are welcome — small fixes, new study tools, more formats and
better accessibility.

1. Read [CONTRIBUTING.md](CONTRIBUTING.md) for setup, coding rules and the
   checks every change runs.
2. Keep changes focused. Back up the files you edit into `backups/`, bump
   `CACHE` in `sw.js`, and update the docs: `CHANGELOG.md`, `BUILD_LOG.md`,
   `OVERVIEW.md` and `USER_GUIDE.md` (rebuild the HTML with pandoc).
3. Run the checks:

   ```bash
   node --check js/reader-main.js
   node --check sw.js
   python -m py_compile reader.py server.py
   python tools/check_help.py
   python tools/check_contrast.py
   ```

4. Open a pull request that says what changed and what you tested. Do not
   commit local state (`user/`, `backups/`, `reader-state.json`,
   `unread.json`, `status.json`, `shelves.json`, `searches.json`).

### Refresh the README screenshots

After a UI change, start the app and run:

```bash
node tools/shoot_readme.cjs
```

The script starts Chrome, Edge, Brave or Chromium headless with a throwaway
profile, picks books from your library and writes the seven PNGs into
`Documentation/screenshots/git/` (`library.png`, `covers.png`, `stats.png`,
`reader.png`, `lookup.png`, `palette.png`, `quote-card.png`). It does not
change your settings, saved UI state or reader state. It needs Node 22 or
newer and internet for the Wiktionary/Wikipedia cards (or a warm server
cache). Options: `--url`, `--chrome <path>`, `--out <dir>`.

Ideas that need no deep knowledge of the code: new Help text, more contrast
checks, small missing-feature reports with a screenshot, and tests in
`tools/`.

## Documentation

- [User Guide](Documentation/USER_GUIDE.md) — how to use every feature
  ([HTML version](Documentation/USER_GUIDE.html)).
- [Overview](Documentation/OVERVIEW.md) — what the app is and how it works
  ([HTML version](Documentation/OVERVIEW.html)).
- [Contributing](CONTRIBUTING.md) — setup, project map, coding and doc rules.
- [Changelog](Documentation/CHANGELOG.md) — notable changes by date.
- [Build log](Documentation/BUILD_LOG.md) — change history by phase.

## Credits and license

Built by [@hitechpanchal](https://linktr.ee/hitechpanchal).

Calibre Crawler is given away for free. It is released under the
[MIT License](LICENSE), so you can use, copy, share and change it. Bundled
third-party libraries keep
their own licenses: see `vendor/pdfjs/LICENSE`, `vendor/reader-fonts/NOTICE.txt`
and the license headers in `vendor/quotecard/` (qrcode-generator is MIT).
