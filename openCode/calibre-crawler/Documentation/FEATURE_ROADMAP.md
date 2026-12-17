# Calibre Crawler — Feature Roadmap

Status key: ✅ done · 🔄 in progress · ⏳ planned · ❌ dropped

Source by source, what each resource in `myResources/` gave (and what it did
not) is in `RESOURCES_ADOPTED.md`; the chronology is `BUILD_LOG.md` and the
request list `CHECKLIST.md`.

## Reader experience
- ✅ Full-text search inside the open book: Contains / Whole words / Regex /
  Nearby, case sensitivity, whole-book or current chapter, grouped results
- ✅ Bookmarks (folds) + notes persisted in `user/reader-state.json`
- ✅ Read aloud with Edge TTS, Kokoro, Azure, Piper and browser voices; speaker menu with engine, voice and 0.5–2× speed; speed changes live and with `[` / `]` keys; the highlight follows the spoken word and turns the page
- ✅ Dark / sepia themes plus per-book Background / Text colour overrides
- ✅ Large images and cover pages scale to fit the page
- ✅ Custom theme images copied into `user/theme-images/`, with saved-image
  previews and deletion from the Theme panel
- ✅ Focus mode: sentence-aware word chunks (1–10), pause/resume, WPM and
  word-count shortcuts, start from a text selection, exact red exit mark that
  clears when focus reading starts again
- ✅ Keyboard-shortcut Help overlay (`?`)

## Library / stats
- ⏳ Reading stats / streaks derived from reading-now data

## Export
- ✅ Export highlights/notes to Markdown / Anki / CSV / HTML / TXT

## AI (Freebuff API, OpenAI-compatible)
- ⏳ Chapter / whole-book summary via `https://freebuff.com/api/v1/paid` from `server.py` using `OPENAI_API_KEY` in `.env`;   “Summarize” button in reader toolbar; result stored in `user/reader-state.json` under the book key. Model allowlist + per-user daily cap.
- ⏳ Auto vocabulary extraction: same AI pass pulls 10–20 key terms + definitions into the existing vocab list (separate from flashcards).
- ⏳ “Ask this book” Q&A: small chat panel grounded in the currently open book’s text, reusing the same endpoint.

## Platform / app shell
- ✅ Offline / PWA shell (manifest, service worker, offline page)
- ✅ Choose which browser opens the app (browser.txt + Settings button + shortcut)
- ✅ Native file browse / drag-and-drop into the reader
- ✅ Vocabulary / language-learning section (separate from flashcards)
- ✅ Master vocabulary list across all books (auto-appends on save; export Anki/JSON/CSV/Markdown)

## Surveyed against KOReader (`myResources/koreader-master.zip`, 38 plugins, 2026-12-02)
What it ships, what transfers to a browser reader, and what is worth taking
next — ordered by value for effort in this app.

1. **Reading statistics** (`statistics.koplugin`) — KOReader keeps a small SQLite
   of time spent per page, capped per page so a book left open overnight does
   not count as twelve hours of reading. Port: `readSeconds` and a per-day map
   on each book in `user/reader-state.json`, a session timer that ticks only while
   the reader is visible, a streak counter, and a Statistics sheet in the
   library. No new dependency.
2. ✅ **Spaced repetition for vocabulary** (`vocabbuilder.koplugin`) — review
   deck now filters to due words; each word carries `box` (0–4) and `due`
   (ISO date); Again/Hard/Good buttons reschedule via Leitner boxes.
3. **Auto page turn** (`autoturn.koplugin`) — half-built already through the
   auto-scroll; expose a 10–120 s interval in the Speed reading panel.
4. **Reading session timer** (`readtimer.koplugin`) — a quiet “20 minutes”
   alarm, pairs with the two above.
5. **Perception expander** (`perceptionexpander.koplugin`) — two vertical guide
   lines over the text measure; a few lines of CSS, and it does help.
6. **Profiles** (`profiles.koplugin`) — saved bundles of the prefs we already
   have (feel, size, width, line-height, theme) switchable from the header.
7. **Cover browser** (`coverbrowser.koplugin`) — the library’s grid/mosaic/list
   modes; belongs to the planned library redesign, not the reader.

Not worth porting: SSH, terminal, systemstat, batterystat, keepalive, timesync
(hardware); OPDS, cloud storage, Wallabag, news downloader (different product);
kosync (needs a sync server, this app is one machine); autodim and autostandby
(the OS and our own screen light cover it); docsettingtweak, externalkeyboard,
qrclipboard, texteditor, bookshortcuts, japanese, hello.

## Surveyed against Kairo and BookShelves (`myResources/`, 2026-12-03)
Both `.apks` bundles were opened with Python's `zipfile` only (splits, resource
and asset names, symbol strings) — `tools/inspect_apks.py`. What each one is
worth, most useful first.

**Kairo 1.4.0** (an RSVP reader over EPUB/MOBI/PDF, Room database):
1. **Word frequency for the speed reader** — it ships a compressed English
   frequency list (`/reading/english-frequency.tsv.gz`) and a `frequencyScore`
   per word, so the flash timing follows how rare a word is. Port: a small
   bundled list, a score per word, a longer dwell on the rare ones.
2. **Word-level resume** — `rsvpResumeCursor` and `wordIndex` per reading
   position, so a re-flow or font change still lands on the same word. Port:
   keep the word index beside the character offset.
3. **Per-book speed** — `estimatedWpmOverride`, `maxSpeedupFactor` and
   `unlockExtremeSpeed`: a WPM per book, with a cap, not one global. Port:
   store it on the book's state.
4. **Saved themes** — `savedThemes`/`readerTheme` are named bundles of the
   look. That is the profiles idea already ranked under the KOReader survey.
5. **Annotations you can search** — `saved_annotations(kind, color, note,
   selectedText, startTokenIndex, endTokenIndex)`, searched with
   `LIKE ? ESCAPE '\\'`. Port: a search box over notes and highlighted text
   in the Marks panel.
6. **Bookmarks that point at a word** — `bookmarks(chapterIndex, tokenIndex,
   previewText)`. Port: the fold list keeps its word position, not a page.
Not taken: PDFBox-Android (the reflow is already the ReaderML pipeline).

**BookShelves 1.0.44** (Flutter shell around a local HTML/JS reader):
1. **Accessibility fonts** — it bundles OpenDyslexic (4 faces), AccessibleDfA,
   Atkinson Hyperlegible and iA Writer Duospace beside Literata, Lora,
   Merriweather, Lexend and Noto (OFL/CC, the licences ship in the bundle).
   Port: an accessibility face choice in the Text panel.
2. **Tap a highlight to open it** — `handleHighlightClicked`,
   `updateHighlightClickability` and a per-chapter `buildHighlightsContent`
   menu. Port: tap a mark in the page and its card opens.
3. **Streak and total read** — its dashboard ships `dashboard-streak.png`
   and `dashboard-total-read.png`: the two numbers the planned stats sheet
   should show.
4. **Bookmarks added while reading** — `addBookmarksWhileReadingTo`, the list
   filled from the open book and not only from the library.
Not taken: ML Kit on-device translation (Android only; we link to Google
Translate), `PagedEpubReaderView.animatePageTurn` (the leaf turn is ours).

## Already shipped (see BUILD_LOG.md)
- Faceted search, reader core, annotations, flashcards, quote maker, page-turn animations, font menu, etc.

## Moon+ theme maker — feature checklist (2026-12-04)

Implemented:
- [x] Background colour (themes)
- [x] Text colour (themes)
- [x] Background image (upload or URL); uploaded files are copied to
  `user/theme-images/` so the original can move or be deleted
- [x] Background textures
- [x] Overlay colour with transparency
- [x] Font family, size, weight, spacing, margins
- [x] Justified text
- [x] Saved theme bundles (Apply/Save/Delete)

Still to do:
- [ ] Quick presets (AMOLED, Sepia, Forest, Ocean, Sunset, Nord)
- [ ] Export a theme as a Moon+ `.mrthemes` file
- [ ] Per-theme text colour independent of the page theme

## PDF page reader — shipped (2026-12-04)
- [x] Acrobat-style page view with single / facing / continuous layouts
- [x] Fit page, fit width, actual size and 50–400% zoom, rotate, page box
- [x] Text layer: select, copy, dictionary, cards, highlights and notes
- [x] PDF highlights anchored by page + boxes, listed in Marks, exported
- [x] Snapshots: region, page or selected passage, PNG to the clipboard
- [x] Reflow text stays available as an option and is remembered per book

Still to do:
- [ ] Password-protected PDFs (PDF.js can ask; no prompt is wired yet)
- [ ] Clickable links inside PDF pages
- [ ] A page-thumbnails rail for long books
