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

## Already shipped (see BUILD_LOG.md)
- Faceted search, reader core, annotations, flashcards, quote maker, page-turn animations, font menu, etc.
