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
    click opens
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
39. HTTPS with a self-made certificate - open - next ideas #11
40. Read a chapter offline (IndexedDB cache of chapter HTML) - open - next
    ideas #12
41. Serve the app to the local network (access code, Origin check) - open -
    kept on hold by user - next ideas #13
42. Loading screen inside the app (server before count, background thread) -
    open - next ideas #14 (also finishes next ideas #2 steps 2-3)
43. "Ask this book" Q&A (chat panel grounded in book text) - planned -
    roadmap (AI)
44. Performance: virtualized list (only if measured) - open - backlog #9

## Large (more than three days)

45. Reader layout for small screens (slide-in panel, swipe, one toolbar) -
    open - next ideas #16
46. Sync between devices (newest change wins, short history on clash) - open -
    next ideas #17
47. Wrapper window with WebView2 (Windows only) - open - next ideas #15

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
- Next session: update the documentation and the help file for the latest
  work (read aloud pause and sound fixes, cover browser item 25, update check
  item 35), then continue with items 39, 40, 42 and 44.
- Stopped for the day on 2026-12-20 after the update check (Phase 191).
  Cache is `cc-shell-v266`. Work is saved in a local commit; nothing is
  pushed.
