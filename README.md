# Calibre Crawler

**A fast, distraction-free browser companion that sits on top of your Calibre library.**

Calibre Crawler began as a quick search front-end for Calibre libraries. It is
now a complete reading and study app: search every book you own, then read
EPUB, MOBI, AZW3 and PDF in the same place, with highlights, notes, flashcards,
vocabulary, quotes, translation, read aloud, a speed reader, a quote-card maker,
mind maps, zettelkasten notes, a reading record, a Read shelf with reading
dates, 67 app themes and a theme maker.

Everything runs on your own computer. There is no account, no cloud and no
telemetry. Your Calibre database is only read, never changed.

The app lives in [`openCode/calibre-crawler/`](openCode/calibre-crawler/). This
page is the project README, copied to the repository root so GitHub shows it.

> **Calibre Crawler is not a library manager.** It does not replace
> [Calibre](https://calibre-ebook.com/). It reads the libraries that Calibre
> already keeps. If you do not have Calibre yet, install it first and add your
> books there.

Calibre Crawler is free. You can download it, use it and share it at no cost.
There is no paid version, no price and no subscription. The pulsing heart
icon (in the library toolbar and the reader toolbar) opens a short letter from the
author: it asks for one small act of kindness for someone else, not money.

Need to know what a feature is for, how to use it and which keys to press? See
the [Feature Guide](openCode/calibre-crawler/Documentation/FEATURES_GUIDE.md), or
press the book icon in the library or reader toolbar.

![Calibre Crawler — library page](openCode/calibre-crawler/Documentation/screenshots/git/library.png)

## Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Feature guide](#feature-guide)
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

![Library page](openCode/calibre-crawler/Documentation/screenshots/git/library.png)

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

![Covers view](openCode/calibre-crawler/Documentation/screenshots/git/covers.png)

### Statistics — “Library at a glance”

Totals for books, authors, series, tags, publishers and languages; formats,
ratings, books by decade and counts by library, read straight from your
Calibre databases.

![Library statistics](openCode/calibre-crawler/Documentation/screenshots/git/stats.png)

### Reader — paged EPUB with contents, themes and quick actions

Paged or continuous flow, one to three columns, reader feels and themes,
eye-protection warmth, focus mode, auto-scroll, auto page turn, footnotes in a
popup, bilingual sentence-by-sentence translation, a reading ruler, dialogue
highlighting and custom CSS per book.

![Reader](openCode/calibre-crawler/Documentation/screenshots/git/reader.png)

### Dictionary lookup — senses, Wiktionary and Wikipedia cards

Double-click a word (or select it and press **Look up**) to see phonetics and
senses, Wiktionary and Wikipedia cards, and your own web searches. Each lookup
is saved to Vocabulary with the sentence where the word was found.

![Dictionary lookup with Wiktionary and Wikipedia cards](openCode/calibre-crawler/Documentation/screenshots/git/lookup.png)

### Command palette — every action and setting behind `Ctrl+Shift+P`

Type to filter 25 actions and settings: side panel tabs, settings panels,
Find in book, Read aloud, Auto-scroll, Focus mode, Help, and switches for page
theme, E-ink mode, dialogue highlighting, reading ruler, auto-save of looked-up
words and text size.

![Command palette](openCode/calibre-crawler/Documentation/screenshots/git/palette.png)

### Quote card maker — layouts, card shapes and a QR link

Three layouts, several typefaces, colour and border controls, card shapes from
16:9 to 9:16, a QR link printed on the card, and download or share as JPG, PNG
or WebP.

![Quote card maker](openCode/calibre-crawler/Documentation/screenshots/git/quote-card.png)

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
- **Views and lists.** List (1, 2 or 3 columns), Covers, Mosaic and Spines
  views; a Reading view; **Favorites**, **To be read** and **Read** shelves;
  unread marks; **Edit metadata** in the book panel (uses Calibre's
  `calibredb`, works across libraries, suggests values as you type, and embeds
  the metadata into the EPUB and other book files); data files from the book's
  Calibre `data` folder (listed and opened from the book panel; **Data folder**
  opens the folder); **Reading status** (Reading, Complete, Abandoned); and a
  Continue reading strip.
- **Read shelf and reading dates.** Press **✓ Read** on a row or **+ Read** in
  the details panel to mark a book as read. It moves off To be read and Continue
  reading and joins the **Read** shelf, newest finished first. The details
  panel has **Started** and **Finished** date pickers; the finish day defaults
  to today. Press **✓ Read** again to remove it and clear its dates. Shelves
  and dates live in `shelves.json`, never in Calibre.
- **Book details.** Cover, metadata, identifiers, description, formats, and
  actions to read in the browser, edit in Calibre, open the folder, or use an
  external viewer.
- **Review and Statistics.** Metadata gaps, possible duplicates, missing files,
  and totals for the whole library.
- **Reading record.** The 📊 button shows today and all-time totals, current
  and longest daily streaks, average daily time, reading speed in words per
  minute, a 26-week calendar and time per book with merge and delete.
- **67 app themes and a theme maker.** Light and dark themes grouped as
  Classic / Light / Dark, with a search box. The theme maker sets colours for
  each part of the app (Page, Top bar, Main toolbar, Aside, Listing, Book
  information, Shelves, Footer, Buttons and borders, Highlight and links),
  previews live, and saves under Custom. **Your fonts** imports TTF, OTF, WOFF
  or WOFF2 files. A theme can be exported as a Moon+ Reader theme file. Every
  text and background pair passes a WCAG 4.5:1 contrast check.
- **Donate button.** A pulsing pink heart icon in the library toolbar and the
  reader toolbar. It opens the author's kindness letter and links to his
  Instagram, website and profile.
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
- **Speed reader.** Spritz-style and Swift-style RSVP with per-book speed,
  per-chapter saved place and a words-per-minute calibration test.
- **Breeze Reading.** Underlines CEFR words above the chosen level in EPUB,
  MOBI and AZW3 books (B1+ to C2, or IELTS bands) and shows a short meaning on
  hover. A frequency list covers 60,000+ more words and inflected forms use
  their base word.
- **Creative Reading.** With it on, hover a word for about 0.9 seconds to open
  the dandelion thesaurus popup: up to 10 alternative words as tips, the first
  definition, a grouped "More words" list and a separate "Opposites" list.
  Click a tip to copy it. It works offline from the local Open English WordNet
  data.
- **Hands-free reading.** Auto-scroll with a cassette bar, auto page turn
  after an idle time, and a reading session timer with a beep and a toast.
- **Profiles, palette and keyboard.** Save named reader profiles; run any of
  25 actions and settings from `Ctrl+Shift+P`; rebind the reader's letter keys
  in Settings → Keyboard.
- **Dictionary and WordNet.** The Dictionary panel uses the local WordNet
  thesaurus first (part of speech, definitions, examples, synonyms and
  opposites), then the cached dictionary and Wiktionary/Wikipedia cards.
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

### Feature guide

The [Feature Guide](openCode/calibre-crawler/Documentation/FEATURES_GUIDE.md) explains every main
feature in four parts: **what it is**, **why it exists**, **how to use it** and
its **keyboard shortcuts**. It covers the library page, the reader, study
tools, extra tools and a full shortcut sheet for both pages. The guide page uses your app theme and has a foldable side contents bar.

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
- An optional [Calibre](https://calibre-ebook.com/) library. You can also open
  single book files from disk.
- Optional for server read aloud: `pip install edge-tts piper-tts` (or run
  `install-tts.bat` on Windows).

## Quick start

```bash
cd openCode/calibre-crawler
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

1. Read [CONTRIBUTING.md](openCode/calibre-crawler/CONTRIBUTING.md) for setup, coding rules and the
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

- [Feature Guide](openCode/calibre-crawler/Documentation/FEATURES_GUIDE.md) — what each feature is,
  why it exists, how to use it and its keyboard shortcuts.
- [User Guide](openCode/calibre-crawler/Documentation/USER_GUIDE.md) — how to use every feature
  ([HTML version](openCode/calibre-crawler/Documentation/USER_GUIDE.html)).
- [Overview](openCode/calibre-crawler/Documentation/OVERVIEW.md) — what the app is and how it works
  ([HTML version](openCode/calibre-crawler/Documentation/OVERVIEW.html)).
- [Contributing](openCode/calibre-crawler/CONTRIBUTING.md) — setup, project map, coding and doc rules.
- [Changelog](openCode/calibre-crawler/Documentation/CHANGELOG.md) — notable changes by date.
- [Build log](openCode/calibre-crawler/Documentation/BUILD_LOG.md) — change history by phase.

## Credits and license

Built by [@hitechpanchal](https://linktr.ee/hitechpanchal).

**A big thank you to Kovid Goyal** for [Calibre](https://calibre-ebook.com/),
the free, open-source e-book manager. It has been a gift to readers for many
years. Calibre Crawler sits on top of Kovid's work and would not exist without
it.

- Instagram: [@hitechpanchal](https://www.instagram.com/hitechpanchal/)
- Website: [The Opinionated Owl](https://theopinionatedowl.netlify.app/)
- Profile: [hitechpanchal.github.io/Profile](https://hitechpanchal.github.io/Profile/)

Calibre Crawler is given away for free. It is released under the
[MIT License](openCode/calibre-crawler/LICENSE), so you can use, copy, share and change it. Bundled
third-party libraries keep
their own licenses: see `vendor/pdfjs/LICENSE`, `vendor/reader-fonts/NOTICE.txt`
and the license headers in `vendor/quotecard/` (qrcode-generator is MIT).
