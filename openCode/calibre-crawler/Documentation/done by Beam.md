# Done by Beam

Log of changes made by Beam in this project. One entry per change.

## 2026-12-18
- Item 15 done: PDF page-thumbnails rail (lazy render, click to navigate).
- Item 10 done: flashcard review boxes (Again/Hard/Good, due dates) like vocabulary; backend `review_card`, frontend Review button + grading.
- Fold removal sync: added `remove_folds()` in `moon_import.py` and wired it into `_reader_folds` and `_reader_close` in `server.py`, so folds removed in the reader are removed from the Moon+ `.an` file too.
- Note for future: Moon+ reading position (location) does not always land on the exact spot on the phone. Fold sync works. Investigate position mapping further.
- Moon+ write-back fix: `_measure_delta()` in `moon_import.py` now maps Moon+ chapters to our chapters via the book's contents list instead of assuming `+1`; `write_folds()` uses `_chapter_n_to_moon()` for the moon chapter. This fixes "no .an mark in generation N" failures for books with cover/title pages. Verified on "Let's Go Play at the Adams'" (write_place and write_folds now succeed).
- Visual prompt on sync: reader sets `crawlerMoonExportNote` on close; the shelf shows "Synced to Moon+ Reader" toast on next visit. `sw.js` bumped to `cc-shell-v203`. Backups: `backups/reader-main.pre-moonprompt-20261218.js`, `backups/index.pre-moonprompt-20261218.html`.
- Moon+ Reader place now scrolls to the exact spot: `anchorAtWords()` in `js/reader-main.js` tries the full phrase, then shorter prefixes, then a punctuation/whitespace-insensitive match before falling back to the ratio. `sw.js` bumped to `cc-shell-v202`. Backups: `backups/reader-main.pre-moonanchor-20261218.js`, `backups/sw.pre-moonanchor-20261218.js`.
- Fold preview now stores at least 10 words (up to 12). `pageSnippet()` in `js/reader-main.js` walks forward through text nodes when the first line is short. `sw.js` bumped to `cc-shell-v201`. Backups: `backups/reader-main.pre-foldwords-20261218.js`, `backups/sw.pre-foldwords-20261218.js`.
- Perception expander (item 6) already shipped: two guide lines framing text column, toggle in Text settings. See CHECKLIST Batch 126.
- Item 11: removed toolbar Export dropdown; exports stay in side panels.
- Items 4,5,6,7,8,9,11,12,14,18 marked done in PENDING_FEATURES.md.
" "instructions">
Create the "done by Beam" log file requested by the user.- Moon+ import direction fixed: phone-added folds now appear in the app. Added sync_for_key() in moon_import.py, /api/reader/moon-import endpoint, on-open sync in reader, and background sync at server startup. showMoonSyncNote now opens the Folds tab. sw.js bumped to cc-shell-v207.
- Fixed fold-removal sync: `remove_folds()` was called in `server.py` but missing from `moon_import.py`. Added it to remove our fold records from the `.an` file and drop them from `moon_out`.
- Item 13 done: reader Theme maker "Export .mrthemes"; `POST /api/reader/theme-export` builds a zip with `theme_<Name>.xml`.
- Item 16 done: user-data zip export/import via `/api/user-data/export` and `/api/user-data/import`, with a "Your data" section in settings and a backup of replaced files.
- Item 17 done: reading record (`user/reading-record.json`): active minutes, forward pages, streak, last 7 days; shelf 📊 button.
- Item 19 done: `tools/test_sort_paging.js` harness for the sort/paging race. `sw.js` bumped to `cc-shell-v208`.
- Hardened user-data import: JSON files must have the app's shape and theme images must have an allowed type and header; bad files are skipped. Reading record counts a page only on a real forward page change (reader pages and PDF). `sw.js` bumped to `cc-shell-v209`.
- Medium item 24 done (2026-12-19 11:08): Profiles in the reader header. Save the current reader settings as a named profile, apply it or delete it. Saved in localStorage `crawlerProfiles` and `/api/ui` reader state. `node --check js/reader-main.js` and `python tools/check_help.py` passed; UI not viewed. `sw.js` bumped to `cc-shell-v210`.
- Medium item 28 done (2026-12-19 11:13): Searchable annotations. Added `#marksearch` in the Marks pane; highlights and book notes filter as you type. `sw.js` bumped to `cc-shell-v211`.
- Medium item 27 done (2026-12-19 11:17): Word-level resume for the speed reader; word index and word check saved per book/chapter in `crawler.spritz.<key>.<chapter>`, resumes on open, Restart clears it.
- Medium item 26 done (2026-12-19 11:17): Word frequency for the speed reader; bundled `js/english-frequency.js` and `spritzDelay()` timing by common-word rank. `sw.js` bumped to `cc-shell-v213`.
- Medium item 31 done (2026-12-19 11:24): Recent queries added beside Saved searches (last 8, run again, remove, Clear). `sw.js` bumped to `cc-shell-v215`.
- Medium item 34 done (2026-12-19 11:24): PWA update prompt; service worker waits for `SKIP_WAITING`, both pages show a Reload prompt for a new version.
- Medium item 29 done (2026-12-19 11:26, already present): word-anchored bookmarks; folds store the text anchor and words, and Go returns to the words.
- Medium item 32 done (2026-12-19 11:27): theme contrast safety; live WCAG contrast report in the reader theme maker and a confirm before saving a low-contrast theme.
- Medium item 37 done (2026-12-19 11:29): bulk actions for flashcards and vocabulary (checkboxes, Select all, Delete selected). `sw.js` bumped to `cc-shell-v217`.
- Medium item 33 done (2026-12-19 11:33): accessibility pass; skip links, visible focus outline, status toasts, aria labels, modal dialog roles.
- Medium item 36 done (2026-12-19 11:33, already present): reader resume uses text anchors with settle-based restore. `sw.js` bumped to `cc-shell-v219`.
- Docs overview done (2026-12-19 13:03): `OVERVIEW.md` and `OVERVIEW.html` got a short introductory overview and cite the new features (recent queries, PWA update prompt, profiles, contrast report, mark search, bulk actions, speed-reader resume and frequency, accessibility). `BUILD_LOG.md` Phase 149.
- Browser review fixes done (2026-12-19 14:21): fixed narrow-window reader side panel and margin in `reader.html`; fixed `sw.js` SHELL 404 entries so the service worker installs; made the PWA update prompt Reload wait for `controllerchange` and clear a stale prompt in `index.html` and `reader.html`. `sw.js` bumped to `cc-shell-v224`. `BUILD_LOG.md` Phase 150.
- 2026-12-20: read aloud scroll fix and pause/sound fixes, library Cover browser (item 25), and in-app update check (item 35) are done. Cache at `cc-shell-v266`. Work is saved in a local commit. Next session: update documentation and the help file for these changes, then continue with items 39, 40, 42 and 44.
