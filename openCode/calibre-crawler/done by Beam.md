
2026-12-19 15:00 — Reader sidebar redesigned to match the referenced Dribbble/CodePen sidebar designs. Floating rounded card with brand tile, edge collapse handle, icon rail with rounded active tiles, hover name bubbles in collapsed state, and TOC tree guide lines. Collapsed state shrinks to a 58 px rail; mobile keeps the off-canvas drawer. sw.js bumped to cc-shell-v225. Backups stored in backups/*pre-sidebar-redesign-20261219-145435*. Checks: py_compile, node --check, check_help.py (81 keys), check_contrast.py, test_sort_paging.js all passed.

2026-12-19 15:30 — Replaced the pin icon on the reader side rail with the requested pin-list icon (svgrepo.com/svg/527842/pin-list). Converted its fills to currentColor so it follows the theme colors in light and dark modes. sw.js bumped to cc-shell-v226. Checks: py_compile, node --check, check_help.py (81 keys), check_contrast.py passed.

2026-12-19 16:00 — Fixed red text in the reader side panel. "Go"/"remove"/"delete"/"edit" buttons used var(--err,#B12704), but --err is undefined, so a fixed dark red was always used and was hard to see on dark themes. Changed both rules to var(--err-text) so the color follows the theme. sw.js bumped to cc-shell-v227. Checks: py_compile, node --check, check_help.py (81 keys), check_contrast.py passed.

2026-12-19 16:30 — Added progress-bar markers. Dots on #status show where folds and highlights sit in the book; clicking a dot jumps there. Fold dots use fold colour, highlight dots use highlight colour. Added #progmarks container and renderProgressMarks() in reader-main.js. sw.js bumped to cc-shell-v228. Checks: node --check, py_compile passed.

2026-12-19 17:00 — Sidebar polish. Removed radius from icon rail buttons; selected tab now uses accent text + inset border instead of overlay colour; removed top hide/show button; S shortcut now toggles collapse arrow. sw.js bumped to cc-shell-v229. Checks: node --check, check_help.py (81 keys), py_compile passed.

2026-12-19 17:15 — Removed overlay colour from selected side panel text; `.tocitem.on` now uses accent text colour plus a thin inset border. sw.js bumped to cc-shell-v230. Checks passed.

2026-12-19 17:30 — Removed radius from side bar/icon rail; fixed side panel button colours for all themes. sw.js bumped to cc-shell-v231. Checks passed.

2026-12-19 17:45 — Side panel now touches top menu and bottom status bar (no gap). sw.js bumped to cc-shell-v232. Checks passed.

2026-12-19 18:00 — Removed left gap in side rail. sw.js bumped to cc-shell-v233. Checks passed.

2026-12-19 18:15 — Removed right gap in side rail. sw.js bumped to cc-shell-v234. Checks passed.

2026-12-19 18:30 — Removed gap between reading pane and side rail. sw.js bumped to cc-shell-v235. Checks passed.

2026-12-19 18:45 — Progress dots grow on hover; removed fold count text from status bar. sw.js bumped to cc-shell-v236. Checks passed.

2026-12-19 19:00 — Fixed book loading: guarded foldinfo listener after removing the button. sw.js bumped to cc-shell-v237. Checks passed.

2026-12-19 19:15 — Progress bar moved to top of status bar. sw.js bumped to cc-shell-v238. Checks passed.

2026-12-19 19:30 — Fixed cut button in flashcard panel by wrapping. sw.js bumped to cc-shell-v239. Checks passed.

2026-12-19 19:45 — Restyled side panel buttons using uiverse.io brave-ladybug-0 look with theme colours. sw.js bumped to cc-shell-v240. Checks passed.

2026-12-19 20:00 — Sidebar now uses Noto Sans; reduced serif usage. sw.js bumped to cc-shell-v241. Checks passed.

2026-12-19 20:15 — Made Noto Sans explicit on the side panel. sw.js bumped to cc-shell-v242. Checks passed.

2026-12-19 20:30 — Reduced top menu button radius to 4px. sw.js bumped to cc-shell-v243. Checks passed.

2026-12-19 20:45 — Top menu buttons now match header colour with text-colour stroke. sw.js bumped to cc-shell-v244. Checks passed.

2026-12-19 21:00 — Forced Noto Sans on sidebar, verified top menu contrast, reviewed sidebar layout. sw.js bumped to cc-shell-v245. Checks passed.

2026-12-19 21:15 — Top menu buttons now use a glass effect. sw.js bumped to cc-shell-v246. Checks passed.

2026-12-19 21:30 — Aligned top menu buttons. sw.js bumped to cc-shell-v247. Checks passed.

2026-12-19 22:00 — PDF highlight markers now appear on progress bar. sw.js bumped to cc-shell-v248. Checks passed.

2026-12-19 22:30 — Contents rows no longer show chapter numbers; child entries jump to their fragment. sw.js bumped to cc-shell-v249. Checks passed.

2026-12-19 23:00 — Overlapping progress markers now shift apart. sw.js bumped to cc-shell-v250. Checks passed.

2026-12-19 23:30 — Contents now highlights only the selected entry. sw.js bumped to cc-shell-v251. Checks passed.

2026-12-19 16:45 — Documentation pass done. Backups created. Cache at cc-shell-v253.

2026-12-20 11:21 — Fixed progress marker freeze, side panel CSS, EPUB highlight marker positions and first-load contents highlight. Cache at cc-shell-v254.

2026-12-20 12:43 — Added Listen button to Vocabulary review card (stops on change/close) and fixed side-panel highlight cards to open the exact highlight. Cache at cc-shell-v255.

2026-12-20 12:55 — Replaced Marks, Flashcards, Vocabulary and Summary side-rail icons with themed `currentColor` SVGs. Cache at cc-shell-v256.

2026-12-20 13:01 — Space now pauses or continues read aloud while it is active instead of turning the page. Cache at cc-shell-v257.

2026-12-20 13:05 — Replaced Vocabulary review Listen text with a themed sound-wave icon. Cache at cc-shell-v258.

2026-12-20 13:32 — Read aloud now waits 300 ms at sentence ends, 1000 ms at dashes and 1500 ms at paragraph breaks. Titles and common abbreviations are expanded for speech, so Piper no longer pauses after Dr., Mr., Mrs., Jr., Sr. and others. Highlight stays in sync. Cache at cc-shell-v259.

2026-12-20 13:58 — Shortened read-aloud pauses (sentence 150 ms, dash 350 ms, paragraph 650 ms) and added three pause sliders to the Read aloud menu. Cache at cc-shell-v260.

2026-12-20 14:13 — Read aloud now starts at the first word of the first visible line, ignores a stale clicked word after scrolling, and no longer scrolls up on start. Cache at cc-shell-v261.

2026-12-20 14:23 — Read aloud now joins drawn-out sounds and maps hums and murmurs to sound spellings (`Hmnn` -> `hmm`, `Oh-h-h` -> `Ohh`), so Piper stops spelling them. Cache at cc-shell-v262.

2026-12-20 14:43 — Read aloud now turns the page as the last word of the page is spoken, uses the real visible reading area, and skips the turn animation for TTS turns. Cache at cc-shell-v263.

2026-12-20 14:59 — Read aloud no longer scrolls the page on start: auto-scroll stops when read aloud starts, the start word must be fully visible, and scroll-up happens only for a word fully above the view. Cache at cc-shell-v264.

2026-12-20 15:05 — Added the Cover browser to the library (pending need 25): List / Covers / Mosaic view switch, cover grid with title and author, dense cover mosaic, saved view. Cache at cc-shell-v265.

2026-12-20 16:44 — Added in-app update check (pending need 35) under More: compares the local commit with GitHub and shows up to date, update available, local ahead, compare by date or an offline message. Cache at cc-shell-v266.

2026-12-22 11:21 — Updated the help panels and docs for read aloud, Cover browser and update check: reader Help Read aloud section, library Help Book views block, `OVERVIEW.md` / `OVERVIEW.html`. Cache at cc-shell-v267.

2026-12-22 11:35 — Added optional HTTPS with a self-made certificate (pending need 39): `--https` or `"https": true`; certificate made on first run in `user/https/` with OpenSSL or the built-in maker; `https://` URL printed and opened. Cache stays cc-shell-v267.

2026-12-22 12:10 — Added offline reading (pending need 40): opened chapters, the book manifest and stylesheet are saved in IndexedDB (`crawler-offline`); the reader opens the saved copy when the server or network is gone. Cache at cc-shell-v268.

2026-12-22 12:10 — Added the Quotes collection (pending need 48): quote button in the selection bar, quote dialog with optional "who said it" speaker line and note, Quotes tab, master quotes across books, and Markdown / HTML / EPUB export. Cache at cc-shell-v268.

2026-12-22 12:40 — Browser check of offline reading and Quotes (Phase 196): Quotes tab, dialog, selection-bar quote button, master quotes, Delete and MD / EPUB export worked. Fixed offline reader loading: service worker now falls back to the cached `/reader` shell for URLs with a query string, `start()` uses the saved manifest data, and the position save ignores network loss. Offline run passed with the server stopped (saved chapter opened, offline toast shown). Cache at cc-shell-v270.

2026-12-22 12:55 — Added a collapse arrow to the current book's Vocabulary list (Phase 197): the caret button in the Vocabulary heading hides and shows the book's words, bulk bar and Export vocabulary row, like the Master vocabulary arrow. Cache at cc-shell-v271.

2026-12-22 13:50 — Book Vocabulary list hides the + Master button for words that are already in the master list (Phase 198). The master list loads on reader open; deleted master words get the button back. Cache at cc-shell-v272.

2026-12-22 14:15 - Full feature documentation pass (Phase 199): app overview, OVERVIEW.html, app descriptions (manifest, meta tags), PUBLISHING guide, SHIP-README and MASTER_PROMPT now list all features. Cache at cc-shell-v273.

2026-12-22 14:25 - Collapse/expand answers in the flashcard, vocabulary and master vocabulary lists: per-card caret and a Hide/Show answers button in each heading (Phase 200). Cache at cc-shell-v274.

2026-12-22 14:35 - Added Previous / Next icon buttons to the flashcard and vocabulary review cards, using the SVG Repo previous and next icons in theme colours (Phase 201). Cache at cc-shell-v275.

2026-12-22 14:45 - Vocabulary and study heading buttons are now compact theme-coloured icons with tooltips (eye for answers, review-customer for Review, word for Add word), fixing the cut-off last button (Phase 202). Cache at cc-shell-v276.

2026-12-22 14:55 - Answers in the study lists now start hidden, and all Vocabulary panels start collapsed; the eye button shows them (Phase 203). Cache at cc-shell-v277.

2026-12-23 11:51 - Bilingual sentence-by-sentence reading mode added (Phase 204): the Translate band has a Page / Bilingual switch, each original sentence has its translation under it, an eye button hides or shows all translations, the whole page is done at once, and audio stays on the original. Cache at cc-shell-v279.

2026-12-23 12:17 - Transliteration line added under each translation in bilingual mode (Phase 205): Google returns the transliteration in the same request (for example Hindi in Latin letters); it shows as a quieter line, and the eye button hides it with the translation. Cache at cc-shell-v280.

2026-12-23 12:26 - The Vocabulary pane heading now shows the current book's word count in brackets, like the master vocabulary heading (Phase 206). Cache at cc-shell-v281.

2026-12-23 12:40 - Readest feature list added to PENDING_FEATURES.md as a table sorted by cost (items 50-72). First batch built (Phase 207): underline and squiggly highlight styles (item 50), read-aloud sleep timer and pause each sentence (item 53), sentence and paragraph jump keys (item 54), and custom CSS per book (item 56). Cache at cc-shell-v284.

2026-12-23 13:05 - The "Not in the contents" section is hidden from the Contents panel (Phase 208). Contents shows only the book's own entries. Books with no contents still show the spine list. Cache at cc-shell-v285.

2026-12-23 13:35 - Second Readest batch (Phase 209): reading ruler (item 51) - a clear band follows the pointer and dims the rest of the page, with a switch, thickness and colour in the Text settings; dialogue highlighting (item 52) - quoted speech and italic text get a background, text colour or bold, picked in the Text settings. Cache at cc-shell-v287.

2026-12-23 13:45 - The make-flashcard button in the selection bar now uses the same icon as the Flashcards tab in the side icon rail (Phase 210). Cache at cc-shell-v288.

2026-12-23 14:05 - Footnote popup added (Readest item 55, Phase 211): a footnote link opens its note in a small popup at the link, also for notes in another chapter; Esc, × or a click outside closes it. Docs: new USER_GUIDE.md / .html, README.md and CONTRIBUTING.md. Cache at cc-shell-v289.

2026-12-23 14:50 - Fourth Readest batch (Phase 212): looked-up words are saved to Vocabulary with the sentence where they were found, with an Auto-save switch and a web-searches box in settings (item 57); the lookup popup shows Wiktionary and Wikipedia cards and the added %WORD% web searches (item 58); E-ink mode switch turns off motion and paints black on white (item 59); quote cards get a QR link and a Wide 16:9 shape, with 1:1 and 4:5 labels (item 60); reading status Reading / Complete / Abandoned in the book details, saved in status.json (item 61). Cache at cc-shell-v292.

2026-12-23 15:15 - Command palette added (item 64, Phase 213): Ctrl+Shift+P opens a search box for 25 actions and settings - panel tabs, settings panels, tools and toggles (page theme, E-ink mode, dialogue, ruler, auto-save, text size); arrows move, Enter runs, Esc closes. Cache at cc-shell-v293.

2026-12-23 15:25 - Library fuzzy search added (item 65, Phase 214): a query with a small typo (one or two letters, or a swapped pair) finds books by retrying with the nearest title or author word, and the count line says what was shown. Cache at cc-shell-v294.

2026-12-23 15:45 - GitHub README rewritten (Phase 215): shows the full library, reader, study, read-aloud and offline feature set, with five new screenshots in Documentation/screenshots/git (library, reader, dictionary cards, command palette, quote card maker), project structure and contributing steps. No cache change.

2026-12-23 15:58 - tools/shoot_readme.cjs added (Phase 216): regenerates the five README screenshots in Documentation/screenshots/git with headless Chrome/Edge on a throwaway profile (Node 22+, no packages; --url, --chrome, --out). README and CONTRIBUTING describe it. Screenshots refreshed. No cache change.

2026-12-23 16:15 - Two more README screenshots added to tools/shoot_readme.cjs (Phase 217): Covers view (covers.png) and Statistics, Library at a glance (stats.png); the Status row is in library.png. The script now blocks URL /api/ui writes from the throwaway browser so view switches are not saved to ui-state.json, and the saved view was restored to List. Seven screenshots refreshed. No cache change.

2026-12-23 16:40 - Item 62 reading statistics upgrade (Phase 218): calendar heatmap (26 weeks), average daily time, reading speed in words per minute, longest streak, and time per book with merge and delete. Cache is cc-shell-v295.
2026-12-23 17:35 - Editable word in the lookup popup (Phase 219): the word at the top of #dict is now an input; change it and press Enter or the arrow button to look it up again. Escape closes the popup. Cache is cc-shell-v296. Backed up to backups/pre-editword-20261223-173500/.
2026-12-23 17:45 - Top-toolbar icons follow the theme (Phase 220): quote-card and speed-read fills changed from #FFD700 / #B40101 to currentColor, so all top-toolbar icons use --head-text. Cache is cc-shell-v297. Backed up to backups/pre-iconcolor-20261223-174500/.

- 2026-12-23: Phase 221 - Zettelkasten notes. Added atomic notes across books (id, title, body, tags, links, backlinks, source), side-panel tab, add/edit/delete, export to Markdown/JSON/CSV. Cache at cc-shell-v298. Backed up to backups/pre-zettel-20261223-190049/.

- 2026-12-23: Phase 222 - Zettelkasten in the side rail. The Zettelkasten entry is a side-rail tab with the svgrepo z-letter icon (currentColor). Clicking it opens the Zettelkasten pane like the other panels. The add/edit dialog uses the modal overlay, theme colours and smaller elegant fonts. The old top-toolbar button and slide drawer are gone. Cache at cc-shell-v302. Backed up to backups/pre-zettelslide-20261223-195502/.
- 2026-12-24: Zettelkasten review and docs. Removed dead drawer code, tidied the source label, added the Zettelkasten section to the reader Help overlay, README feature bullet, and updated all docs for the rail tab and dialog. Cache at cc-shell-v303. Backed up to backups/pre-zettelreview-20261224-100146/.
- 2026-12-24 11:01: Reading presets Phase 1 (Phase 223, backend only). Added optional `cat`, `label` and `preset` fields to annotations, three built-in presets (Standard, Study, Fiction) with `GET /api/reader/presets`, per-book `prefs.preset`, category/label lines in Markdown/notes/text/HTML exports, and category/label names in `all_notes` and notes search. No reader UI or cache change (`cc-shell-v303`). Backed up to `backups/pre-reading-labels-p1-20261224-105249/`. Checks: `py_compile` and a temp-file test passed; running server was not restarted, so the endpoint is not live-tested.
- 2026-12-24 11:39: Reading presets Phase 2 (Phase 224, reader UI). Added the per-book Reading preset picker in Marks, selection-bar Label picker, popup label edit and clear, label badges on mark cards, label search and All labels filter, and PDF label fields. Help and docs updated. Cache `cc-shell-v304`. Backed up to `backups/pre-reading-labels-p2-20261224-112547/`. Server restarted; live presets endpoint returned HTTP 200. Checks: `node --check`, `py_compile`, `check_help.py`; UI not clicked through in a browser.
- 2026-12-24 12:00: Reading presets Memoir (Phase 225). Added built-in **Memoir** preset for autobiography and life stories: People (`@`), Turning point (`!`), Feeling (`F`) and Lesson (`L`), 16 labels. Updated hints, Help overlay and docs. Cache `cc-shell-v305`. Backed up to `backups/pre-reading-labels-memoir-20261224-115723/`. Server restarted; live presets endpoint returned HTTP 200 with standard, study, fiction and memoir. Checks: `py_compile`, `node --check`, `check_help.py`, Python preset check.
- 2026-12-24 12:09: Reading presets Technical, Self-Help and Spiritual (Phase 226). Added built-in `technical`, `selfhelp` and `spiritual` presets with four categories and 16 labels each. Hints now say "a labeled preset"; Help and docs list all seven presets. Cache `cc-shell-v306`. Backed up to `backups/pre-reading-labels-more-presets-20261224-120701/`. Server restarted; live presets endpoint returned HTTP 200 with all seven presets. Checks: `py_compile`, `node --check`, `check_help.py`, Python preset check.
- 2026-12-24 12:30: Reading presets custom preset editor (Phase 227). Added **Edit** beside the Reading preset menu and the preset editor dialog: make, copy, edit and delete custom presets with your own categories, labels, colours (Yellow/Green/Blue/Pink or any colour), tags and styles. Custom presets are saved in `user/reading-presets.json` through `GET`/`POST /api/reader/presets`, appear in every book, and resolve in exports and notes search. Cache `cc-shell-v307`. Backed up to `backups/pre-reading-custom-presets-20261224-122832/`. Help overlay and docs updated. Checks: `py_compile`, `node --check`, `check_help.py`, Python temp-file preset test, server restarted, live GET/POST presets checked; UI not clicked through in a browser.
- 2026-12-24 12:48: Docs rule and changelog (Phase 228). Added the custom preset editor to `features.txt`; updated `OVERVIEW.md` and rebuilt `OVERVIEW.html`; created `Documentation/CHANGELOG.md`; recorded the rule to update `features.txt`, `OVERVIEW.md`/`.html` and `CHANGELOG.md` after every feature in `CONTRIBUTING.md`, `MASTER_PROMPT.md` and new `AGENTS.md`. Cache stays `cc-shell-v307`. Backed up to `backups/pre-docs-rule-20261224-124703/`.
- 2026-12-24 13:10: Library stays open on launch (Phase 229). When a Moon+ book waits at start, index.html boot() opens it in a new window and the library page keeps loading. A bar with a link opens the book if the browser blocks the new window. Cache cc-shell-v308. Backed up to backups/pre-open-library-20261224-130952/.
- 2026-12-24 13:35: Edit built-in reading presets (Phase 230). Built-in presets (except Standard) have an Edit button in the preset editor. The edit is saved as an override in user/reading-presets.json, shows as "edited built-in", and Delete restores the original. Cache cc-shell-v309. Backed up to backups/pre-edit-builtin-presets-20261224-132955/.
- 2026-12-24 14:40: Optional Spines view in the library (Phase 231). New ▥ Spines button shows books as spines on a shelf (colour, width and height from the book key, title and author top to bottom, progress at the foot). Saved in crawlerBooksView and /api/ui. Help and docs updated. Cache cc-shell-v310. Backed up to backups/pre-spines-view-20261224-1423.zip and backups/pre-spines-view-20261224-1430/. Browser check of Phase 230 passed: edited built-in Study in place, override saved and listed as edited built-in; presets file restored.
- 2026-12-24 15:00: Removed in-place editing of built-in reading presets (Phase 232). Built-in presets are no longer editable; only custom presets can be edited or deleted. Added a Thought category (Holistic, Practical, Critical, Analytical, Creative, Convergent) to the Fiction, Memoir and Self-Help presets. Cache cc-shell-v311. Backed up to backups/pre-remove-preset-edit-20261224/.
