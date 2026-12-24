# Calibre Crawler — Master Prompt (living document)

> Last amended: 2026-12-05. Append a dated note at the bottom whenever the app changes.

You are building **Calibre Crawler**: a Python-stdlib-only, single-machine web app
that gives a faceted search UI over Calibre ebook libraries stored at
`D:\myEbooks`, plus its own browser reader (`/reader`) for EPUB / MOBI / AZW3 / PDF.
No external Python dependencies. Every `metadata.db` is opened read-only; library
files are never written; no cover caching; reader state lives in
`calibre-crawler/user/reader-state.json`, with custom theme images in
`calibre-crawler/user/theme-images/`.

## 1. Stack and constraints

- Python 3 standard library only (`http.server`, `sqlite3`, `json`, `pathlib`,
  `zipfile`, `re`, `urllib`, …).
- One process, one port (8765 by default, or the first free port above it
  when 8765 is busy). Static files served from the same directory as
  `server.py`.
- Read-only access to Calibre libraries. Writes are limited to `user/`
  (`reader-state.json`, `theme-images/`) and `.reader-cache/uploads/` for
  externally opened files.
- Windows console is cp1252: print ASCII only (`encode("ascii", "replace")`).
- Server recipe: find the listener PID, kill it, then start
  `python -u server.py > run.log 2>&1` in the background from the
  `calibre-crawler/` directory (add `--port N` to pin one). Register the
  preview with that PID.

## 2. Data model

### Libraries
- Discovered by scanning `D:\myEbooks` for `metadata.db` files. Each library has a
  name, path and id. The selected library is persisted in a cookie/URL param.
- Books: read from Calibre's `books` / `authors` / `tags` / `series` /
  `publishers` / `languages` / `data` tables. Fields: id, title, authors, series,
  series_index, tags, publisher, language, pubdate, comments, formats, has_cover,
  path (relative to library root).

### Reader state (`user/reader-state.json`)
Per book key (`libid:bookid` or `ext:<path>`):
- `annotations`: list of `{id, chapter, text, note, color, created, updated}`.
- `notes`: list of `{id, body, created}`.
- `cards`: list of `{id, front, back, chapter, created, updated}`.
- `last`: `{chapter, offset}` (scroll ratio within the chapter).
- `progress`: `{chapter, total, pct, updated}`.

### External files
- Opened via `/reader?key=ext:<encoded path>` or uploaded through the shelf.
- Stored under `.reader-cache/uploads/` with a generated key. Supported formats: EPUB, MOBI,
  AZW3, PDF. The reader treats them exactly like library books (highlights,
  notes, cards, progress, export) except there is no cover.

## 3. Server routes

- `GET /` → `index.html` (library).
- `GET /reader` → `reader.html`.
- `GET /api/libraries` → list of libraries.
- `GET /api/books?lib=…&q=…&facet=…` → faceted search results.
- `GET /api/book/<key>` → full metadata.
- `GET /cover/<key>` → `cover.jpg` from the book folder (404 if absent).
- `GET /api/reader/manifest?key=…&bfmt=…` → `{key, title, authors, library,
  format, native, file_url, chapters, state, formats, style_url, cover_url}`.
- `GET /api/reader/chapter?key=…&n=…` → `{html, css, body_class}`.
- `GET /api/reader/asset?key=…&p=…` → binary asset inside an EPUB.
- `GET /api/reader/file?key=…` → the raw book file (for native PDFs).
- `GET /api/reader/style?key=…` → the book's CSS.
- `GET /api/reader/export?key=…&fmt=…` → Markdown / HTML / TXT / Anki / CSV /
  JSON exports.
- `POST /api/reader/position` → save `{key, chapter, offset, total}`.
- `POST /api/reader/annotation`, `/note`, `/card` → CRUD for marks.
- `POST /api/reader/translate` → proxy to Google Translate.
- `POST /api/reader/theme-image?ext=…` → copy a theme image into
  `user/theme-images/` and return `{url}`.
- `GET /user/<path>` → serve user images (path confined to `user/`).
- `POST /api/reader/upload?name=…` → store an external file and return its key.
- `GET /api/reader/external` → shelf data for the start screen.
- `GET /api/reading-now` → books in progress.
- `GET /manifest.webmanifest` (or `/manifest.json`) → PWA manifest.
- `GET /sw.js` → service worker (app-shell cache).
- `GET /offline.html` → offline fallback page.
- `GET /favicon.png` → app icon (64×64 PNG).

## 4. Reader engine (`reader.py`)

- `EpubBook`: unpacks the EPUB zip, parses OPF (spine, manifest, metadata,
  TOC via NCX/nav), extracts per-chapter HTML and CSS, rewrites links/images,
  resolves the cover. Chapters are the spine items.
  - Contents are the book's own: the EPUB 3 nav document first (even when the
    package forgets `properties="nav"` and the file is just `nav.xhtml` or
    `toc.xhtml`; only the `toc` <nav> is read, not landmarks), then the NCX.
    A title is guessed from the chapter's own heading only for a reading unit
    the book's contents do not name (cover, copyright, a part divider), and
    only when the book has neither a nav nor an NCX is the whole list made up.
  - `book.toc` is that contents as nested `[{label, n, children}]`, sent to the
    reader in the manifest. The Contents panel renders it in the book's order
    and nesting, jumps to `n` (the spine index), and lists only the entries
    the book's contents name. The "Not in the contents" section for skipped
    reading units was removed at the reader's request (Phase 208); the page
    turns and the progress bar still reach those units.
    Entries with children fold by a caret (a Part heading row folds whole); the
    folded paths live in `crawler.toc.<key>` in localStorage, and a part opens
    itself when the chapter being read is inside it.
- Page turns (`prefs.anim`): `curl` (Apple's curl) and `flip` (Google's flip)
  are sheets of `#page`, copied, placed in a fixed `.turnleaves` host and swung
  about a hinge in 3D (`addLeaf`); a copied page carries its own text, so no
  snapshot or View Transition is needed. `leafTurn` decides the slices (one
  whole page, the spine, or every column), the hinge and the back face, and
  reports that it took the turn so `goPage` skips its fallback. Apple's curl is
  slower, with 2000px perspective and a `.turncurl` specular band that fades
  in; Google's flip is quicker and flatter (3400px) with a straight fold band.
  `slide`, `fade` and `off` stay on `turn()`, a CSS animation class on `#page`.
- Book files are borrowed, never held: `EpubBook` opens its zip for the life of
  the parsed copy, so the cache keeps only a few books, closes whatever it drops
  or replaces (`_shut`), and the reader page calls `forget_book()` through
  `/api/reader/close` on `pagehide`. A leaked handle stops Calibre from editing
  or replacing that book (Windows: "already opened in Python").
- `MobiBook` / `Azw3Book`: unpack the MOBI/AZW3 via Calibre's `mobimeta` logic
  (stdlib reimplementation) into an intermediate HTML, split into chapters.
- `PdfBook`: extracts text per page using a real PDF parser:
  - `_pdf_objects` splits the file into numbered objects.
  - `_pdf_font_maps_by_stream` walks each page's `/Resources /Font` dict and
    resolves `ToUnicode` CMaps (bfchar, bfrange, array form) per font.
  - `_pdf_stream_text` decodes strings (`Tj`, `TJ`) using the active font's map,
    tracks `Tf`, and joins glyph-by-glyph runs into words (`_join_glyphs`).
  - `_looks_readable` rejects mojibake (≥ 200 letters must contain common
    English fragments like the/and/ing/ion/ent/tha/for/ere/ate/his/her).
  - If readable, each page is a chapter; otherwise `native = True` (browser
    viewer fallback).
- `external_key`, `external_path`, `external_target`: helpers for non-library
  books.
- `manifest(book, key, meta)`: builds the manifest dict, including
  `cover_url = /cover/<key>` for library books.
- `book_state`, `save_state`: read/write `user/reader-state.json` (an older
  root file is copied in on first run and kept as a backup).
- Annotations, notes, cards: CRUD functions that mutate state and persist.

## 5. Reader UI (`reader.html`)

### Layout
- Header: back link, title/authors, cover thumbnail (26×36), tool cluster.
- `#scroller` (main) with `#page` article; `#veil` and `#blue` overlays cover the
  whole reading area.
- `#side` aside: tabs (Contents, Marks, Cards), scrollable pane, credit footer.
- `#status` bar: chapter number, fold chip, page/progress, progress fill.
- Overlays: selection bar, annotation pop, link popup, study, format picker, modal,
  toast.

### Reading controls (gear panel `#settings`)
- Page layout: flow (pages/continuous), columns (1/2/3), feel
  (classic/play/ibooks/paper/eink), alignment, theme (light/sepia/dark).
- Text: font (serif/sans), size (slider 14–32), line spacing, paragraph spacing,
  first-line indent, hyphenation.
- Eye protection: blue-light slider (0–100) + "follow time of day" auto.
- Motion & scrolling: page turn (curl/slide/off), auto-scroll speed, wheel step
  (line/page/pixel).
- Bookmark fold: fold colour (red/gold/teal/plum).
- This book: format (when multiple).
- Keyboard: rebindable shortcuts (bigger/smaller/theme), default Shift+= / Shift+- / Shift+D.

### Preferences (`localStorage` key `crawlerReaderPrefs`)
size, theme, face, feel, align, cols, flow, width, padx, pady, padb, autospeed,
lh, ps, indent, hyphen, blue, blueauto, wstep, anim, foldcolor, side, keys,
ttsengine, ttsspeed, ttsvoice_edge, ttsvoice_kokoro, ttsvoice_azure,
ttsvoice_piper, ttsvoice_browser, pageBgColor, pageTextColor, bgTexture, bgImage, bgOpacity, overlayColor,
overlayOpacity, overlayBlend.

### Features
- Spread paging: CSS multi-column; the side padding is the page's own margin
  (`#page.spread` padding), so a large value insets the open book without
  squeezing its columns, and `main.spread` carries only the A4 sheet's
  centring, set inline by `applyWidth`; turns use `behavior:"instant"`;
  `step` advances `columns × (columnWidth + gap)`. Every paged layout takes
  the padding, the open book included (30 px by default); the slider is
  locked at 0 only on a continuous page (`sidePadLocked`). The empty shelf
  (`#page.spread.empty`) is one plain column.
- Sepia: sticky `#veil` overlay (multiply blend) over the whole reading area;
  paper stays white.
- Blue-light filter: `#blue` overlay, opacity from slider or auto time-of-day.
- Auto-scroll (cassette bar, speed 1–30, line / page / pixel), wheel paging,
  internal-link popup, external links in a new tab. Its code sits in the
  `/* auto-scroll */` section of `js/reader-main.js`; keep that section when
  editing the read-aloud code.
- Read aloud: speaker button opens `#ttsmenu` (engine, voice, speed 0.5–2×);
  engines edge (edge-tts, online), kokoro (kokoro-onnx, models in
  `user/kokoro/`), azure (key in `config.json` or env), piper (piper-tts,
  voices in `user/piper/`, auto-download on first use) and browser voice.
  `tts_reader.py` synthesizes audio and lists voices; Edge also returns word
  timings in the `X-TTS-Timing` header. Playback splits the page into ~320
  char sentence chunks, prefetches the next chunk, highlights the word and
  turns the page when it leaves view. Speed changes live through the audio
  playback rate (browser voice restarts from the current word).
  `[` / `]` change speed by 0.05× (rebindable as ttsSlow / ttsFast;
  focus mode keeps them for auto-read pace).
- Highlights (4 colours) with notes, marks list, export (Markdown/HTML/TXT).
- Flashcards (front/back, study mode, export Anki/CSV/JSON).
- Book notes.
- Page turn: a short fade in the turn direction (the jumpy curl was removed
  on request).
- Click zones: left 12% of the reading area → previous page/chapter, right 12% →
  next.
- Rabbit-ear fold: a corner curl in the manner of `codepen.io/libbyriley/pen/ZGrymM`
  (45-degree gradient flap, peeled corner, soft shadow), pinned to the page's own
  top-right corner. An unfolded page shows only a faint 20 px crease (no shadow,
  no colour); it doubles to 44 px and curls up on hover, and once the page is
  folded the chosen colour fills the flap triangle alone. The ear sits on the
  corner of the page on screen, so a fold can be made anywhere in a chapter, not
  only at its first page; it records page and scroll position. Click marks the
  current position; the chip in the status bar jumps back.
- Re-opening a book resumes at the saved chapter and offset, with a "Back to
  chapter N, M% in" toast. `history.scrollRestoration = "manual"`, and the
  restore is re-applied over the first moments in case a reflow clamps it.
- Cover thumbnail in the header (from `/cover/<key>`).
- Large images fit the page: `max-width:100%`, viewport-height `max-height`,
  `object-fit:contain`; chapters titled "Cover" get `#page.coverpage`, which
  scales the cover to the column/page width.
- Theme → Page colours: optional Background colour and Text colour override
  `--paper`/`--ink` per book, with Reset colours.
- Theme → Page background: textures blended with the page colour
  (`bgBlend`, default overlay), custom image (copied to
  `user/theme-images/`), overlay colour/opacity/blend.
- Keyboard shortcuts for size and theme, rebindable.
- `?` opens the Help overlay listing every shortcut; keep it in sync when a
  shortcut is added or changed.

### Native PDF fallback
When `_looks_readable` is false, render an iframe to `file_url` plus a notice and
an "Open in a new tab" link.

## 6. Library UI (`index.html`)

- Faceted search over title/author/series/tags/publisher/language.
- Header buttons: Reading, Open a book…, More (dropdown: Libraries, Review,
  Stats). All with icons and tooltips.
- Footer: "Calibre Crawler is developed by @hitechpanchal" with profile link.
- Grid of book cards with covers, metadata chips, format badges.
- Detail panel, resize handle, sort/order, library selector, rescan.
- Reading overlay listing in-progress books with progress.
- The list arrives 80 at a time: a 1px sentinel appended to `#results` is
  watched by an `IntersectionObserver` that extends the list when it shows.
  Every `runSearch()` takes a generation number — only the newest response may
  paint, `searchBusy` is cleared by that search alone, and the observer adds a
  page only once `#rows` already has rows. Without those guards a reset search
  (which empties `#rows` and so exposes the sentinel) was replaced by page two,
  which read as "the sort does nothing until I reload".
- Sorts carry their own direction (`DESC_SORTS`), `rowWhen()` prints the value
  being sorted by in the row's right-hand column, `syncURL()` keeps the state
  in the address bar, and `POST /api/ui` stores the filters for the next visit
  (`GET /api/ui` restores them before the first search; an explicit URL wins).
- The shelves band (`#strips`) is a square, theme-inverted panel:
  `margin:0 3px 10px`, no `border-radius`; `#strips.frozen` makes it sticky
  with a shadow and a 62vh cap. Each strip folds from its caret and shows its
  count as `Favorites (12)`. `#strips.view-list` switches the entries to a
  compact scrollable list; `#stripsView` toggles it and persists as
  `crawlerStripsView` / `stripsView` in `/api/ui`. The sidebar also holds three
  shelf categories (Favorites / To be read / Continue reading); clicking one
  hides the facets and renders that shelf's books as normal rows via
  `/api/books`, with a "← Back to library" bar. `/shelves` redirects to
  `/?shelf=...`. The main page shows only three entries per shelf plus a
  "See all N" link that triggers the inline view.

## 7. Files

- `server.py` — HTTP server, routing, Calibre DB access, reader APIs.
- `reader.py` — extraction engine and state persistence.
- `moon_import.py` — Moon+ Reader `.an`/`.po` import and write-back.
- `tts_reader.py` — Read aloud engines: Edge, Kokoro, Azure, Piper, browser voice.
- `js/reader-main.js` — the reader's JavaScript (split from `reader.html`).
- `CC.bat`, `Moon-Sync.bat`, `install.bat`, `install-tts.bat`, `run.sh` —
  launchers and setup. `pack_ship.py` / `pack-ship.bat` build the shipping
  zip; `install.py` copies the app on setup and checks the needed files.
- `reader.html` — reader UI.
- `index.html` — library UI.
- `user/reader-state.json` — per-book reader state (legacy root file kept as
  a backup after migration).
- `user/theme-images/` — copied custom theme images.
- `.reader-cache/uploads/` — externally opened files.
- `manifest.webmanifest`, `sw.js`, `offline.html` — PWA offline app shell.
- `MASTER_PROMPT.md` — this file.
- `BUILD_LOG.md` — chronological feature history.
- `CHECKLIST.md` — every request so far and its status.
- `FEATURE_ROADMAP.md` — planned features and the surveys behind them.
- `RESOURCES_ADOPTED.md` — what each resource in `myResources/` gave, by source.

## 8. Documentation discipline

Every feature batch must update the documents in the same pass:

- `features.txt` — append the new feature request or feature at the end.
- `OVERVIEW.md` (and the generated `OVERVIEW.html`) for what the app does now.
- `CHANGELOG.md` — add a dated entry for every new feature, with the phase
  number.
- `BUILD_LOG.md` with a dated phase entry.
- `CHECKLIST.md` with the request and its status.
- `FEATURE_ROADMAP.md` when an item moves between planned and done.
- `MASTER_PROMPT.md` when the architecture, routes, files or preferences change.
- The `?` Help overlay in `reader.html` whenever a keyboard shortcut is added,
  removed or rebound, and the keyboard table in `OVERVIEW.md` with it.
- Bump the service worker cache in `sw.js` when shipping changed HTML/CSS/JS.

## 9. Verification checklist

- `python -m py_compile reader.py server.py`.
- `node --check` on the inline scripts of both HTML files.
- Start the server, confirm `GET /` and `GET /reader` return 200.
- Open a text PDF → readable chapters, no iframe; open a scanned PDF → iframe +
  notice + new-tab link.
- Browser: spread geometry at 1280px, 2 pages (no sliver); sepia overlay covers
  the whole reading area and sticks while scrolling.
- Status bar shows chapter/progress; fold chip works; click zones turn pages.
- Report honestly what was and was not checked.

## Amendment log

- 2026-12-06: every keyboard shortcut is documented in the app (library `?`
  menu, reader `?` overlay) and in `OVERVIEW.md`; shortcut tables are grouped by
  surface. In the reader, `?` and the header `?` button both open the overlay.

- 2026-12-07: the ten follow-ups. An open overlay owns the keyboard (Help is a
  real dialog with focus handling); every letter action is rebindable through
  `DEFAULT_KEYS` and `hit()` (navigation keys stay fixed); selection actions have keys (`H`, `Shift+N`, `C`,
  `D`); dictionary lookups are cached by the server; the library searches notes
  across books and shows a Continue reading shelf; the reader script lives in
  `js/reader-main.js` (rebuild with `tools/split_reader.py`); the speed reader
  keeps a pace per book and dwells longer on first-seen words. Run
  `py -3 tools/check_help.py --http` after touching either Help panel.

- 2026-12-07: shortcut audit of both Help panels. `Shift+-` was dead (Shift
  reports `_`; `keyCombo()` now maps it), and the bare-letter reader shortcuts
  `A`/`L`/`S`/`F` plus the library's `E`/`F`/`j`/`k` now ignore Ctrl/Alt/Meta
  so browser commands such as `Ctrl+F` and `Ctrl+J` are left alone. Help and
  `OVERVIEW.md` note that `↑`/`↓` turn the page in a one-chapter book.

- 2026-12-07: the reader has a real `?` key again: it opens the Help overlay
  (and closes it when already open), matching the header `?` button; the
  shortcut is listed in the overlay and `OVERVIEW.md`.

- 2026-12-05: user data moved to `user/` (`reader-state.json`, copied theme
  images); page colour overrides, image fitting and cover sizing documented;
  theme-image upload route, keyboard Help sync and documentation discipline
  added.
- 2026-12-01: Offline/PWA shell added (manifest, service worker caching the app shell, offline fallback page, SW registration in both pages).
- 2026-12-17: Read aloud grew Edge, Kokoro, Azure and Piper engines with
  full voice lists and 0.5–2× speed, moved into the speaker menu, added a
  cassette bar, word-timing highlight and page follow, and starts from the
  view or a clicked word. Speed changes live and with `[` / `]`. The
  auto-scroll section (removed by an earlier edit) was restored. The shipping
  packer and installer now include `moon_import.py`, `tts_reader.py`,
  `Moon-Sync.bat` and `install-tts.bat`; `pack-ship.bat` finds Python the same
  way as `CC.bat`.
- 2026-11-28: Initial master prompt covering the full app through the PDF
  ToUnicode fix, attribution footer, "Open a book…" entry, and the 15-item
  reader enhancement batch (settings panel, blue-light, status bar, fold, curl,
  click zones, cover, spacing/indent/hyphenation, size slider + shortcuts, wheel
  step, library icon dropdown).

- 2026-12-22: full feature pass. The app now covers: library search with saved searches and recent queries, List/Covers/Mosaic views, detail panel with collapsible sections, Continue reading / Favorites / To be read shelves, read and unread marks, Review and Statistics views, 67 contrast-checked app themes and theme makers (library and reader, export as Moon+ .mrthemes), user data export/import zip, reading record, in-app update check, installable PWA with update prompt and offline shell, optional HTTPS with a self-made certificate; reader for EPUB, MOBI, AZW3 and PDF (PDF page view with zoom, rotate, snapshots, password support and reflow), layouts and typography, page turns and feels, page/text colours, textures, image fitting, eye protection, perception expander, focus mode, speed reader with word frequency and resume, calibration, auto-scroll, auto page turn, session timer, in-book search, highlights/notes/folds with Undo and exports (Markdown, HTML, Text, Obsidian, Joplin, Notion), flashcards with review boxes and bulk actions, vocabulary and master vocabulary with spaced review, bulk actions, collapse arrow, duplicate meaning update and "+ Master only when not in master", quotes collection with optional speaker, master quotes and MD/HTML/EPUB export, summary notebook, page/section translation with cache, dictionary cache, quote card maker, profiles, per-book memory, read aloud (browser/Edge/Kokoro/Azure/Piper with voice lists, 0.5-2x speed, pause sliders, highlight and page follow), Moon+ Reader sync (highlights, folds, place in and out), offline chapter cache (IndexedDB, up to 600 chapters), rebindable shortcuts, accessibility pass. Full inventory lives in Documentation/OVERVIEW.md; see also Documentation/CHECKLIST.md and BUILD_LOG.md.
