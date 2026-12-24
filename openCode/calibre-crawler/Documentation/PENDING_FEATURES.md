# Pending features and next ideas

One list of everything not yet done, sorted by cost (cheapest first).
Status: open / partial / planned / started. Update this file when an item
ships. Sources: `FEATURE_ROADMAP.md`, `CHECKLIST.md`, `FEATURE_BACKLOG.md`,
`NEXT_IDEAS.md`.

Cost scale: small = under one day; medium = one to three days;
large = more than three days. Completed items are marked ✅ **done**.

---

## Small (under one day)

1. Quick presets for the Moon+ theme maker (AMOLED, Sepia, Forest, Ocean,
   Sunset, Nord) - ✅ **done** - roadmap (reader theme maker preset row)
2. Clickable links inside PDF pages - ✅ **done** - roadmap (link layer)
3. Accessibility fonts in the Text panel (OpenDyslexic, Atkinson, iA Writer
   Duospace and others) - ✅ **done** - FONTS list in `reader-main.js`; bundled in
   `vendor/reader-fonts/accessibility/` (already present before this pass)
4. Auto page turn interval (10-120 s) in the Speed reading panel - ✅ **done** -
   roadmap (KOReader)
5. Reading session timer ("25 minutes" alarm) - ✅ **done** - roadmap (KOReader)
6. Perception expander (two vertical guide lines over the text) - ✅ **done** -
   roadmap (KOReader)
7. Per-book speed for the speed reader (WPM per book, capped) - ✅ **done** -
   roadmap (Kairo)
8. Bookmarks added while reading (fill the list from the open book) - ✅ **done** -
   roadmap (BookShelves)
9. Tap a highlight to open its card - ✅ **done** - roadmap (BookShelves)
10. Review boxes for flashcards (Again/Hard/Good, due dates, like vocabulary) - ✅ **done** - item 10
11. Remove the duplicate Export button in the top toolbar - ✅ **done** - checklist #11
12. Password-protected PDFs (wire PDF.js password prompt) - ✅ **done** - roadmap
13. Export a theme as a Moon+ `.mrthemes` file - ✅ **done** - reader Theme panel
    "Export .mrthemes" button; `POST /api/reader/theme-export` builds the zip
    (`theme_<Name>.xml` SharedPreferences XML + colours, margins, font size)
14. Per-theme text colour independent of the page theme - ✅ **done** - roadmap
15. Page-thumbnails rail for long PDFs - ✅ **done** - item 15
16. Export/import of the user's own data in one zip - ✅ **done** - settings
    menu "Your data": `GET /api/user-data/export` and `POST /api/user-data/import`
    (`reader-state.json`, `ui-state.json`, `reading-record.json`, shelves,
    searches, unread, theme images)
17. A small reading record (pages read, minutes read, streak) - ✅ **done** -
    reader tracks active minutes and forward page turns to
    `POST /api/reading-record`; shelf 📊 button shows today, all time, streak
    and the last 7 days
18. Reader annotations export - ✅ **done** - backlog #8
19. Test harness for the sort/paging race - ✅ **done** - `tools/test_sort_paging.js`
    runs the app's own sort handler, scroll sentinel and `runSearch()` against
    a fake DOM and /api/search
20. Shelf display mode (tooltip labels + icons vs scrollable list) - ✅ **done** -
    `#stripsView` (☰ List / ▦ Cards) in `index.html`, saved as
    `crawlerStripsView` and in `/api/ui`
21. Show reading progress as page number and/or percentage. If metadata
    gives a page count, estimate the current page from word count (approximate);
    if not, guess the page count at about 250-350 words per page. Applies to
    EPUB and PDF. - ✅ **done** - display-mode option wired (page/percent/both)

## Medium (one to three days)

22. Auto vocabulary extraction (AI pass pulls 10-20 terms + definitions) - planned
    - roadmap (AI)
23. Chapter / whole-book summary via Freebuff API - planned - roadmap (AI)
24. Profiles (saved bundles of prefs, switchable from header) - ✅ **done** -
    2026-12-19 11:08 - roadmap (KOReader/Kairo saved themes); header profile
    button `#profilebtn` with `#profilepanel` (save current, Apply, Delete),
    `crawlerProfiles` in localStorage and `/api/ui` reader state
25. Cover browser (grid/mosaic/list modes in the library) - ✅ **done** -
    2026-12-20 15:05 - roadmap (KOReader); library view switch List / Covers /
    Mosaic in `index.html` (`booksView`, `localStorage` `crawlerBooksView` and
    library UI state), cover tiles with progress bar, click selects, double
    click opens; optional **Spines** view added in Phase 231 (see below)
26. Word frequency for the speed reader (bundled English frequency list) -
    ✅ **done** - 2026-12-19 11:17 - roadmap (Kairo); bundled
    `js/english-frequency.js` gives a rank per common word; `spritzDelay()`
    holds rare words longer and passes top words quicker
27. Word-level resume for the speed reader (keep word index beside char offset) -
    ✅ **done** - 2026-12-19 11:17 - roadmap (Kairo); `crawler.spritz.<key>.<chapter>`
    stores the word index with the word as a check; re-opening resumes at that word
28. Searchable annotations (search box over notes and highlights in Marks) -
    ✅ **done** - 2026-12-19 11:13 - roadmap (Kairo); `#marksearch` filters
    highlights and book notes in `renderMarks()`
29. Bookmarks that point at a word (fold keeps word position, not page) -
    ✅ **done** (already present) - 2026-12-19 11:26 - roadmap (Kairo); folds
    keep a text anchor (`anchor: positionAnchor()`) plus a 12-word preview,
    and `restoreFoldAt()` returns to those words, not a page number
30. Moon+ sync progress via WebDAV/Dropbox/Drive - partial - checklist #16
31. Saved searches + recent queries - ✅ **done** (recent queries) -
    2026-12-19 11:24 - backlog #3; saved searches already existed; recent
    queries (last 8) live in localStorage `crawlerRecentQueries` and show in
    the Saved menu, click to run again, delete or Clear
32. Theme polish and contrast safety - ✅ **done** - 2026-12-19 11:27 -
    backlog #4; reader theme maker shows a live WCAG 4.5:1 contrast report
    for the eight text pairs and asks before saving a low-contrast theme;
    `tools/check_contrast.py` reports all built-in themes pass
33. Accessibility pass (keyboard, focus, screen readers) - ✅ **done** -
    2026-12-19 11:33 - backlog #5; skip links in both pages, visible
    `:focus-visible` outline, `role="status"` toasts, `aria-label` on reader
    header selects, and `role="dialog" aria-modal="true"` on reader overlays
34. Offline / PWA hardening (cache versioning + update prompt) - ✅ **done** -
    2026-12-19 11:24 - backlog #6; cache versioning was in place; `sw.js`
    waits for `SKIP_WAITING` and both pages show an "Update ready — Reload"
    prompt (dismissable). Fixed 2026-12-19 14:21: removed two 404 shell
    entries so the worker installs; Reload waits for `controllerchange` and a
    stale prompt is removed on activation
35. In-app update check - ✅ **done** - 2026-12-20 16:44 - backlog #7; library
    **More → Check for updates** calls `GET /api/update-check`, which compares
    this copy's git commit with the newest commit on GitHub (public API, only
    when pressed); shows up to date / update available / local copy ahead /
    compare by date / offline message, with a GitHub link
36. Reader progress sync / resume robustness - ✅ **done** (already present) -
    2026-12-19 11:33 - backlog #2; position is saved with a text anchor plus
    ratio, restored across reflows with `beginRestore()`/`applyRestore()`
    and re-applied on fonts and images settling
37. Bulk actions in the side panel (select + Delete/Move) - ✅ **done** -
    2026-12-19 11:29 - next ideas #9; flashcards and vocabulary get a
    checkbox per item, Select all and Delete selected
38. Start with the machine and keep running (auto-start server) - open -
    optional only (user choice, off unless asked) - next ideas #10
39. HTTPS with a self-made certificate - ✅ **done** - 2026-12-22 - next
    ideas #11; `--https` flag or `"https": true` in `config.json`; certificate
    made on first run in `user/https/` (OpenSSL if present, else built-in RSA
    maker), self-signed for `localhost` / `127.0.0.1`; `--no-https` forces plain
    HTTP
40. Read a chapter offline (IndexedDB cache of chapter HTML) - ✅ **done** -
    2026-12-22 - next ideas #12; `js/reader-main.js` keeps opened chapters,
    the manifest and the book stylesheet in IndexedDB (`crawler-offline`,
    stores `chapters` and `manifests`), uses the saved copy when the server
    or network is gone, and keeps up to 600 chapters (oldest dropped first)
41. Serve the app to the local network (access code, Origin check) - open -
    kept on hold by user - next ideas #13
42. Loading screen inside the app (server before count, background thread) -
    open - next ideas #14 (also finishes next ideas #2 steps 2-3)
43. "Ask this book" Q&A (chat panel grounded in book text) - planned -
    roadmap (AI)
44. Performance: virtualized list (only if measured) - open - backlog #9
48. Quotes collection ("Best things said in this book") - ✅ **done** -
    2026-12-22 - user idea; quote button in the selection bar and a quote
    dialog (words, optional "who said it" speaker line, optional note);
    Quotes tab with Edit/Delete, master quote list across books (+ Master,
    + All), exports as Markdown, HTML and EPUB (shared EPUB builder with the
    summary notebook); endpoints `/api/reader/quote`, `/api/reader/master-quote`,
    `/api/reader/master-quotes` and export formats `quotes-md`, `quotes-html`,
    `quotes-epub`
49. Bilingual sentence-by-sentence reading mode (original sentence with its
    translation under it) - ✅ **done** - 2026-12-23 - user idea; Translate
    band `Page` / `Bilingual` switch, sentence split with abbreviation,
    initial and decimal rules, inline bold/italic/links kept, translation in
    smaller italic ink, one eye button hides or shows all translations, whole
    page at once, EPUB first, read aloud stays on the original, mode saved in
    prefs (`ptmode`); a transliteration line in Latin letters sits under each
    translation when Google gives one (Phase 205)

## Large (more than three days)

45. Reader layout for small screens (slide-in panel, swipe, one toolbar) -
    open - next ideas #16
46. Sync between devices (newest change wins, short history on clash) - open -
    next ideas #17
47. Wrapper window with WebView2 (Windows only) - open - next ideas #15

## Readest features to add (2026-12-23)

Source: the Readest docs at readest.com/docs, compared with this reader.
Sorted by cost, cheapest first. Features we already have are not listed.

| # | Feature | Cost | What Readest does | Status |
|---|---------|------|-------------------|--------|
| 50 | Underline and squiggly annotation styles | small | Highlights have three styles: highlight, underline and squiggly, with the same colors | ✅ done (Phase 207) - style buttons in the selection bar and the highlight popover; `style` field on annotations; underline and wavy rules in theme colors |
| 51 | Reading ruler | small | A movable band or line marks the line being read and dims the rest; color and thickness settings | ✅ done (Phase 209) - `#rulerbox` / `#rulerband` overlay on the reading pane; a clear band follows the pointer and the rest is dimmed; Text settings has on/off, thickness (24-140 px) and colour (`prefs.ruler`, `rulerThickness`, `rulerColor`) |
| 52 | Dialogue highlighting | small | Quoted speech (and italic text) gets a background, text color or heavier weight | ✅ done (Phase 209) - quoted speech in the page text is wrapped in `span.cc-dlg` at chapter load; `q`, `blockquote`, `em`, `i`, `cite` and `.cc-dlg` in `#page` and `#ptbody` get a background, text colour or bold from `html[data-dlg]`; Text settings has the switch and style pick (`prefs.dialogue`, `dialogueStyle`) |
| 53 | Read aloud sleep timer and pause after each sentence | small | Stops at the chapter end or after a set time; a button pauses after every sentence | ✅ done (Phase 207) - `#ttssleep` in the Read aloud menu (5/10/15/30/60 min or chapter end, countdown in the read-aloud bar) and `#ttspauseevery` pauses after every sentence on every engine |
| 54 | Read aloud sentence and paragraph jumps | small | Keys to skip to the next or previous sentence or paragraph while reading aloud | ✅ done (Phase 207) - `Ctrl+]` / `Ctrl+[` next or previous sentence, add Shift for a paragraph; `ttsJump()` and `ttsBounds()` in `reader-main.js` |
| 55 | Footnote popup | small | A footnote link opens its note in a popup without leaving the page | ✅ done (Phase 211) - footnote links (`epub:type="noteref"`, short numeric marks, note-like classes or fragments) open `#fnpop` at the link with the note text; a note in another chapter is fetched and only the target element is shown; `Esc`, outside click or × closes it; `reader.py` keeps `data-noteref` |
| 56 | Custom CSS per book | small | The reader can add their own CSS to change the book view | ✅ done (Phase 207) - Custom CSS box with Apply / Clear in the Text settings (`prefs.customCss`), `#customcssel` style, also applied to the translation band with `#page` mapped to `#ptbody` |
| 57 | Auto-save looked-up words with the sentence | small | Each dictionary lookup goes to Vocabulary with the sentence where it was found; a switch turns it off | ✅ done (Phase 212) - `sentenceFromRange()` / `sentenceFromQuote()` capture the sentence; `lookup(word, sentence)` auto-saves to Vocabulary with the new `sentence` field (`reader.py` `_clean_vocab`, `add_vocab`, `add_master_vocab`, `vocab_cards`); shown under the meaning in both vocabulary lists and in JSON exports; **Auto-save looked-up words** switch in ☰ settings → Dictionary & web search (`prefs.autoSaveVocab`, default on) |
| 58 | Wikipedia and Wiktionary cards, web lookups | small | A definition popup shows cards from Wiktionary, Wikipedia and added web searches (`%WORD%` URL) | ✅ done (Phase 212) - server `/api/dict/cards?word=` fetches the Wikipedia summary and Wiktionary definitions and caches them in `user/dict-cards.json`; `#dcards` in the lookup popup shows Wiktionary and Wikipedia cards (with Open links) and any web searches from `prefs.webSearches` lines `Name \| URL` with `%WORD%` |
| 59 | E-ink mode switch | small | One switch turns off animations and uses high-contrast ink and paper colors | ✅ done (Phase 212) - **E-ink mode** checkbox in ☰ settings (Theme) sets `html[data-eink="1"]` (`prefs.eink`); CSS in `reader.html` turns off animation, transition, text-shadow and box-shadow, sets black ink on white paper and greys pictures |
| 60 | Quote share as QR code and card shapes | small | Quote cards get a QR link and shapes (fit, 4:5, 1:1, 16:9) | ✅ done (Phase 212) - vendored `qrcode.js` (MIT) draws a scannable QR plate in the card corner (`drawQR()` in `vendor/quotecard/cardmaker.js`, **QR link to the site** switch `prefs.qr`); `CARD_FORMATS` adds **Wide 16:9** (1600 × 900) and labels Square 1:1 and Portrait 4:5 |
| 61 | Reading status | small | Mark a book Reading, Complete or Abandoned (we have read / unread marks) | ✅ done (Phase 212) - `status.json` + `load_status()` / `set_status()` in `server.py`; `POST /api/reading {key, status}` (empty string clears; also in the user-data backup); books carry `status`; details panel has a **Status** row with Reading / Complete / Abandoned buttons |
| 62 | Reading statistics upgrade | medium | Day-by-day calendar heatmap, average daily time, reading speed in words per minute, longest streak, per-book time with merge and delete | ✅ done (Phase 218) - `reader.py` `_record_summary()` now also returns `longest_streak`, `avg_daily_minutes` (days you read), `avg30_minutes` (last 30 days), `wpm` (words per minute from the words the reader sends with each page turn; only time with a word count is used), `heatmap` (last 26 weeks, Monday first) and `books` (time and words per book from the new `books` and `titles` fields); `add_reading(seconds, pages, key, title, words)`; `edit_record_books(op, key, target)` with `POST /api/reading-record/books` `{op: "merge", key, to}` / `{op: "delete", key}`; the 📊 Reading record menu (`renderRecord()` in `index.html`) shows the stats, `.hom` calendar grid, last 7 days and the per-book list with **Merge into…** and **Delete** buttons; reader sends `key`, `title` and `words` (words on the page turned) in `js/reader-main.js`; user-data backup check accepts the new fields |
| 63 | Proofread replacement rules | medium | Find and replace for OCR errors and TTS-only fixes; book or library scope, regex and case options | open |
| 64 | Command palette | medium | `Ctrl+Shift+P` opens a search box for every action and setting | ✅ done (Phase 213) - `#cmdpal` overlay built by `cmdBuild()` / `cmdOpen()` in `js/reader-main.js`: a search box over 25 commands (panel tabs, settings panels, find, read aloud, auto-scroll, focus mode, help, and toggles for page theme, E-ink mode, dialogue highlight, reading ruler, auto-save words and text size); arrows / PageUp / PageDown move, Enter runs, Esc or an outside click closes |
| 65 | Library fuzzy search | medium | Find a book even when the query has a small typo | ✅ done (Phase 214) - `do_search()` retries with a corrected query when nothing matched: `_fuzzy_vocab()` counts title and author words across active libraries (5 min cache); `correct_query()` fixes simple words of 4+ letters with an edit distance of 1 (up to 5 letters) or 2 (longer), swapped pairs counted as one edit, preferring the smallest distance and the most common word; the answer carries `fuzzy` and `corrected`, and the library count line shows `no exact match, showing “…”` |
| 66 | FB2, TXT and CBZ support | medium | Open FB2, plain text and comic archive books (we support EPUB, PDF, MOBI and AZW3) | open |
| 67 | Vertical text for CJK | medium | Vertical text layout for Chinese and Japanese books | open |
| 68 | Offline audio for read aloud | medium | Save the TTS audio of a chapter so it plays with no network later | open |
| 69 | Multi-field sort and custom book order | medium | Sort the library by several fields in priority order and drag books into your own order | open |
| 70 | Yomitan dictionary import | medium | Import a Yomitan dictionary bundle (`.zip` / `.rdict`) and show its entries in the lookup popup | open |
| 71 | Parallel Read | large | Two books side by side in one window with linked page turns and an optional chapter offset | open |
| 72 | Draw on the page | large | Freehand ink pinned to the words, so a drawing stays with the text when font or size changes | open |

Readest items not planned: AI features (X-Ray, Context Dictionary, AI translator, Ask AI) need an API key and match items 22, 23 and 43; Readest Cloud, subscriptions, Readest Voice, cloud storage sync and KOReader / CrossPoint / Grimmory sync need an account or paid service; OPDS and Calibre-Web connection duplicate what this app already does with a local Calibre library.

## Dropped

- Write our own browser engine - dropped - next ideas #18 (not worth it)

---

## Notes

- Item 17 covers the roadmap "reading stats / streaks" entry (same feature).
- Profiles (item 23) covers the roadmap "saved themes" entry (same feature).
- Update status to "done" and record the work in `BUILD_LOG.md` and
  `CHECKLIST.md` when an item ships.
- Items 22, 23 and 43 need an external API key: do not work on them unless the
  user asks.
- Item 38 (auto-start) must stay optional (user choice, off unless asked).
- Item 41 (local network server) is on hold at the user's request.
- 2026-12-22: docs and help updated (Phase 192), item 39 HTTPS done (Phase
  193), item 40 offline chapter cache done (Phase 194), item 48 Quotes
  collection done (Phase 195). Browser check and offline fixes done (Phase
  196). Book vocabulary collapse arrow added (Phase 197). + Master hidden for words already in
  the master list (Phase 198). Bilingual sentence-by-sentence reading mode
  added (Phase 204): `Page` / `Bilingual` switch in the Translate band,
  translation under each sentence, eye button hides or shows all. A
  transliteration line under each translation added (Phase 205). Vocabulary
  pane heading shows the book's word count (Phase 206). Readest feature list
  added as items 50-72, sorted by cost. First Readest batch (Phase 207):
  items 50 (underline and squiggly), 53 (sleep timer, pause each sentence),
  54 (sentence and paragraph jumps) and 56 (custom CSS) are done. Second
  Readest batch (Phase 209): items 51 (reading ruler) and 52 (dialogue
  highlighting) are done. Cache is `cc-shell-v287`. Phase 210: the selection bar
  make-flashcard button uses the side rail Flashcards icon. Third Readest
  batch (Phase 211): item 55 (footnote popup) is done. Cache is
  `cc-shell-v289`. Fourth Readest batch (Phase 212): items 57 (auto-save
  words with the sentence and auto-save switch), 58 (Wiktionary and Wikipedia
  cards plus `%WORD%` web searches), 59 (E-ink mode switch), 60 (quote card QR
  and shapes)   and 61 (reading status) are done. Cache is `cc-shell-v292`. Item 64 (command
  palette, Phase 213) is done. Cache is `cc-shell-v293`. Item 65 (library fuzzy
  search, Phase 214) is done. Cache is `cc-shell-v294`. Item 62 (reading
  statistics upgrade, Phase 218) is done. Cache is `cc-shell-v295`. Answer collapse/expand in the flashcard and vocabulary lists added (Phase 200, Batch 186). Previous/Next icon buttons on the review cards added (Phase 201, Batch 187). Icon buttons for answers, word and review in the study headings Answers start hidden and Vocabulary panels start collapsed (Phase 203, Batch 189). added (Phase 202, Batch 188). All documentation lists the full feature set (Phase 199, Batch 185): overview, descriptions, publishing guide and ship readme.
- Next eligible needs: 42 (loading screen), 44 (virtualized list), 45 (small
  screens), 46 (sync), 47 (WebView2).
- Item 48 note: the "who said it" speaker line is optional per quote and is
  left out of an export when it is empty.

## Zettelkasten (Phase 221-222) - IMPLEMENTED

Atomic notes across books with ids, tags, links, backlinks and export. Open it
from the Z icon in the reader side rail. The dialog uses theme colours and
smaller type. Cache is `cc-shell-v303`. See BUILD_LOG.md Phases 221-222.

## Reading presets, labels and margin tags (KOnnotation-inspired) - STARTED

A small plan for highlight categories and labels, reading presets and margin
symbols. It stores the category and label on the highlight, so a preset change
does not silently change the meaning of old marks.

| Phase | Status | Notes |
|---|---|---|
| 1. Data, built-in presets, per-book preset, export/search | ✅ done (Phase 223) | optional `cat` / `label` / `preset` fields; `standard`, `study` and `fiction` presets; `GET /api/reader/presets`; `prefs.preset`; exports and `all_notes` carry labels; no UI yet |
| 2. Reader UI: label picker, popup edit/clear, Marks badge/search/filter, preset picker | ✅ done (Phase 224-226) | seven built-ins: Standard, Study, Fiction, **Memoir**, **Technical**, **Self-Help** and **Spiritual**; selection bar **Label…** menu; popup label menu, **Clear label** and **No label**; label badge, search and **All labels** filter in Marks; per-book **Reading preset** menu; PDF reflow/page marks carry labels; cache `cc-shell-v306`; no new rail tab |
| 2b. Custom preset editor | ✅ done (Phase 227) | **Edit** button in Marks opens the preset editor: make, copy, edit and delete custom presets with your own categories, labels, colours and tags; saved in `user/reading-presets.json`; `GET` / `POST /api/reader/presets`; cache `cc-shell-v307` |
| 2c. Edit built-in presets in place | ✅ done (Phase 230) | Built-in presets (except Standard) have **Edit**; the edit is saved as an override with the same preset id, shows as "edited built-in" under Your presets, and **Delete** restores the original; cache `cc-shell-v309` |
| 3. Margin tags | pending | small overlay tags in the page margin; click opens the highlight; reflow books first |
| Later | optional | import and export of presets, icons, PDF tags |

## Bookshelf-inspired library views (optional) - STARTED

Ideas taken from a Bookshelf-style shelf look and reimplemented here; no
third-party code is copied. Every part is optional.

| Item | Status | Notes |
|---|---|---|
| Spines view | ✅ done (Phase 231) | **▥ Spines** button in the library view switch; books stand as spines on a shelf with title, author and progress; saved in `crawlerBooksView` and `/api/ui` |
| Face-out rules | pending | optional; show chosen books face-out beside the spines |
| Per-shelf style | pending | optional; a different look for Favorites, To be read and Continue reading |
