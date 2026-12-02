# Calibre Crawler — Feature Roadmap

Status key: ✅ done · 🔄 in progress · ⏳ planned · ❌ dropped

## Reader experience
- ✅ Full-text search inside the open book (find in page + jump to location)
- ⏳ Bookmarks + notes persisted in `reader-state.json` (extend schema)
- ✅ Text-to-speech via browser `speechSynthesis` (no backend changes)
- ✅ Dark / sepia themes (night preset optional)

## Library / stats
- ⏳ Reading stats / streaks derived from reading-now data

## Export
- ✅ Export highlights/notes to Markdown / Anki / CSV / HTML / TXT

## AI (Freebuff API, OpenAI-compatible)
- ⏳ Chapter / whole-book summary via `https://freebuff.com/api/v1/paid` from `server.py` using `OPENAI_API_KEY` in `.env`; “Summarize” button in reader toolbar; result stored in `reader-state.json` under the book key. Model allowlist + per-user daily cap.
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
   on each book in `reader-state.json`, a session timer that ticks only while
   the reader is visible, a streak counter, and a Statistics sheet in the
   library. No new dependency.
2. **Spaced repetition for vocabulary** (`vocabbuilder.koplugin`) — our review
   deck is a flat shuffle; KOReader schedules lookups through SM-2 style boxes.
   Port: `box` and `due` per word, review only what is due, Again/Hard/Good.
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

## Already shipped (see BUILD_LOG.md)
- Faceted search, reader core, annotations, flashcards, quote maker, page-turn animations, font menu, etc.
