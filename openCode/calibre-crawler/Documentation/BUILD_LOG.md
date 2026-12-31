# Calibre Crawler — Build Log (living document)

> Last amended: 2026-12-05. Append a dated entry whenever a feature ships.

## Phase 0 — Foundation
- Python-stdlib-only HTTP server over Calibre `metadata.db` (read-only).
- Faceted search UI (title, author, series, tags, publisher, language).
- Book detail panel, covers, format badges, library selector, rescan.

## Phase 1 — Reader core
- `/reader` route with EPUB/MOBI/AZW3/PDF support.
- Chapter rendering, table of contents, position save/restore.
- Highlights (4 colours) with notes, marks panel, export (MD/HTML/TXT).
- Flashcards with study mode and Anki/CSV/JSON export.
- Book notes, annotations CRUD, reader state in `reader-state.json`.

## Phase 2 — Reading experience
- Google Translate integration.
- Book stylesheet application.
- 1/2/3-page spread with correct column geometry.
- Currently-reading + progress tracking.
- Hide/show contents panel.
- Wheel paging and chapter jumps.
- Internal-link popup; external links in a new tab.
- Reader feels (Classic / Play Books / iBooks).
- Format choice when multiple files exist.
- Reader without a book + open external files (path or upload).
- Alignment options; page vs continuous mode.
- Icons + tooltips.
- Page-turn animation.
- Keyboard shortcuts.
- Auto-scroll.
- TTS (read aloud).
- Sepia overlay (multiply tint over the whole reading area).

## Phase 3 — Fixes and polish (2026-11-28)
- PDF text extraction rewritten: real `ToUnicode` CMap decoding, page-local font
  maps from `/Resources /Font`, glyph-run joining. CASHTAGS PDF went from fallback
  to 265 readable pages.
- `_looks_readable` tightened (common English fragments).
- Native (scanned) PDF notice softened + "Open in a new tab" link.
- Attribution footer added to library and reader: "Calibre Crawler is developed
  by @hitechpanchal" → https://hitechpanchal.github.io/Profile/.
- Visible "Open a book…" entry in the library header (opens reader start screen).

## Phase 4 — Reader enhancement batch (2026-11-28)
- Sepia overlay now covers the complete reading area (fixed, sized to the scroller).
- Gear settings panel with meaningful sections: page layout, text, eye protection,
  motion & scrolling, bookmark fold, this book, keyboard.
- Eye-protection blue-light filter with slider and auto (time-of-day) mode.
- Thin status bar below the page: chapter number, page, progress fill.
- Rabbit-ear fold marker at the top-right page corner; selectable colour
  (red/gold/teal/plum); status-bar chip jumps back.
- Page curl animation (default) plus slide/off.
- Click zones: left 12% → previous page/chapter, right 12% → next.
- Cover thumbnail shown in the reader header.
- Line spacing, paragraph spacing, first-line indent, hyphenation controls.
- Font size slider (14–32) with Shift+/− (and Shift+D for theme) shortcuts,
  rebindable per action.
- Wheel scroll step: line / page / pixel.
- Library header: icons + "More" dropdown (Libraries, Review, Stats) with tooltips.
- Master prompt (`MASTER_PROMPT.md`) and this build log created.

## Phase 5 — Reader polish (2026-11-28)
- Paragraph spacing actually applies: book stylesheets set per-class margins that
  overrode it, so `#page p` margins/indent now win.
- Rabbit-ear fold is invisible until the pointer enters the top-right corner;
  multiple folds per book, listed under "Bookmarks" in the Marks panel.
- Page turn: the jumpy curl is gone, replaced by a short fade.
- Oversized images scale to the column.
- Redundant next/previous toolbar buttons hidden.
- Quote card maker (panel/minimal/centred, 3 sizes, 2 faces, alignment, marks,
  PNG download and share).
- Spritz speed reading: word-by-word, red optimum-recognition letter fixed on a
  pivot, punctuation pauses, WPM slider, Space/arrows, progress.
- MoonReader import: `.mrexpt` highlights, notes and colours merge into the book.
- Text panel ("Text ▾" in the toolbar) now owns font, size, line spacing,
  paragraph spacing, indent and hyphenation; the gear panel keeps layout, light,
  motion and keyboard.
- Size can be reset to the 19 px default from the text panel.
- Shortcuts accept several combinations per action, shown as removable chips,
  with a reset.

## Phase 6 — Quote maker, folds, progress, the More menu (2026-11-28)
- Quote cards come from the Goodreads site's own maker now, copied in unchanged
  under `vendor/quotecard/` (cardengine.js, cardmaker.js, cardfonts.js and the
  font files, byte for byte) and served by a `/vendor/` route. Three layouts,
  four sizes, twenty faces, JPEG/PNG/WebP, download and share, and the card
  still carries the site's own tag: THE OPINIONATED OWL /
  theopinionatedowl.netlify.app. Only the palette names are supplied locally so
  the maker's stylesheet needs no edit. That stylesheet is not hand-kept:
  `tools/build_cardmaker_css.py` assembles it from Goodreads/lib/style.css and
  lib/cardfonts.js the way the site's convert.js does, so it can be rebuilt
  whenever the site changes.
- Rabbit-ear fold fixed: the corner is a plain CSS hover pad, so the ear no
  longer flickers away the instant the pointer reaches it, and the ear sits on
  the page's own top-right corner instead of floating in the gutter. The button
  itself takes no pointer: only the ear's own clipped triangle did, resting at
  28px and growing to 54px on hover. The rest of the corner selects text again.
- The fold is now the corner curl from `codepen.io/libbyriley/pen/ZGrymM`:
  a square on the page's top-right corner painted with a 45-degree gradient, so
  its lower-left half is the lifted flap (sheen, hard crease, soft shadow) and
  its upper-right half is the corner peeled away. It rests at 20px — the old
  28px triangle was 392px2 of dead corner, this is 400px2 — and doubles to 44px
  down-left on hover, like the pen's own 40px to 80px.
- An unfolded page must not look folded. At rest the corner draws only a
  hairline crease and a whisper of corner shading (opacity 0.55, 0.75 when the
  book has folds elsewhere) with no shadow and no fold colour, so the spot can
  be found without a page reading as folded; hovering curls the paper up, still
  in paper tones. A folded page lays the fold colour on the flap triangle alone
  and leaves the peeled corner behind it in the page's own shading.
- Reading progress is the whole book's, weighted by each chapter's size, rather
  than one chapter in fifty counting as 2% of the book. The status bar reads
  "N% of the book · M% of this chapter".
- The library's More menu had no icon sizes of its own, so its three SVGs kept
  their default 300x150 box and printed black shapes (the Review circle read as
  a keyhole). Icons are 15px and stroked like the header's, and the rows line
  up with their labels.

## Phase 7 — Reading anywhere, resuming exactly (2026-11-29)
- Folding was only possible at a chapter's first page. In a paged spread the
  sheet is many screens wide, so pinning the ear to the sheet's right edge sent
  it off-screen the moment the reader turned a page. The ear now sits on the
  corner of the page on screen, wherever in the chapter the reader paused, and
  the fold records that page and its scroll position.
- Re-opening a book always came back to the top of the chapter. `openChapter`
  saved the position before its restore had been applied, and a late reflow
  (book stylesheet, webfonts, the spread becoming columns) clamped the restored
  scroll back to the start. The restore is now re-applied over the first
  moments, only while the reader is still at the start, the save happens after
  the scroll settles, and the browser's own scroll restoration is turned off so
  it cannot land on top of the saved place. Opening a book mid-chapter says
  "Back to chapter N, M% in".
- "Go" on a bookmark opened the last chapter: bookmark buttons carried
  `data-goto`, the attribute the contents list uses, and the document handler
  read the fold's timestamp id as a chapter number. They use `data-foldgo` now.

## Phase 8 — Contents come from the book (2026-11-29)
- The reader was already reading the book's own table of contents for chapter
  titles, but only from an EPUB 3 nav document that the package flagged with
  `properties="nav"`, and it read every `<a>` in that file, landmarks included.
  It now also picks up a nav shipped as `nav.xhtml` / `nav.html` / `toc.xhtml` /
  `toc.html` without the flag, reads only the `toc` `<nav>`, and falls back to
  the NCX as before. Measured on real books: 72/73, 72/75, 26/26 and 30/32
  spine items named from the book's own nav; the rest were guessed headings for
  cover/jacket/copyright pages the contents do not list.
- The Contents panel now renders that tree: the book's own entries, in its own
  order and nesting (a Part heading with its chapters indented under it), with
  jumps that land on the spine file each entry points to. Reading units the
  book's contents skip are listed under "Not in the contents" so they stay
  reachable; the flat spine list appears only when the book has neither a nav
  nor an NCX. Chapters remain the spine files, so turns, folds and progress are
  unchanged.
- That tree folds: an entry with something inside it gets a caret, the caret
  closes that branch (a Part heading row folds as a whole because it has no
  page of its own), the number still jumps, and the fold state is remembered
  per book in `crawler.toc.<key>`. The part holding the chapter being read
  opens itself, so the current row is never hidden. Books whose contents is a
  flat list get no carets at all.
- The library's Reading button did nothing: two elements shared `id="reading"`
  — the search filter pill and the overlay — and `$("reading")` returned the
  pill, so the overlay was never shown (and the pill was given a display). The
  pill is `readingPill` now and the overlay keeps `reading`.

## Phase 9 — an open book no longer locks the file (2026-11-29)
- `EpubBook` kept its `zipfile.ZipFile` open, the parsed-book cache held up to
  twelve books for the life of the server, and overflowing it with
  `_BOOKS.clear()` dropped the objects without closing them. So an EPUB stayed
  locked after the reader was closed, and Calibre reported "already opened in
  Python" and refused to edit or replace the book (`PermissionError WinError 5`
  on `replace_with_retry`).
- The cache now keeps three books and closes whatever it drops, replacing a
  book closes the stale copy, `forget_book(path)` releases a named file, and
  the reader page posts `/api/reader/close` on `pagehide` (and again on
  `beforeunload` through the position save). Verified with an exclusive-open
  probe (`CreateFileW`, share mode 0): held while a reader tab is open, free
  after the tab is closed, and the fourth book opened evicts the first.

## Phase 10 — a real page turn (2026-11-29)
- The reader's "Page turn" setting only ever slid the text 16px or faded it. The
  turn is now a leaf: the page lifts about the spine (its left edge), its text
  still on it, shading as it swings away, with the next page already underneath
  — the motion of the hackfin book pen (a page face rotating `rotateY(0→-180)`
  about `left top`, `backface-visibility:hidden`) with turn.js's shading.
- The text comes for free because the snapshot is the browser's own: the change
  that makes the next page (a scroll in pages mode, a new chapter in scroll
  mode) runs inside `document.startViewTransition`, and five CSS rules style
  `::view-transition-old/new(pageflip)` from `html[data-turn]`. 460 ms,
  `cubic-bezier(.32,.62,.28,1)`, 1700px perspective at the spine.
- The flip decorates, never gates: `flipSwap()` always applies the change, a
  140 ms timer applies it if the browser holds the snapshot (hidden tab, a
  window that stops painting), and the old fade/slide remain as the fallback
  when View Transitions are missing. The setting now reads Curl / Slide / Fade /
  None, with Curl the default. It runs even where the system asks for reduced
  motion — "None" is how the reader turns it off.
- Bug found while wiring it: the first version returned before applying the
  change when it could not animate, which left the page on "Loading…" forever.

## Phase 11 — Offline / PWA shell (2026-12-01)
- Added `manifest.webmanifest` (standalone display, SVG icon, theme colour) and linked it from `index.html` and `reader.html`.
- Added `sw.js` service worker caching the app shell (`/`, `/index.html`, `/reader`, `/reader.html`, favicon, manifest, offline page); network-first for `/api/`, cache-first otherwise with offline navigation fallback.
- Added `offline.html` fallback page.
- Registered the service worker from both pages on load.
- Server now serves `/manifest.webmanifest`, `/manifest.json`, `/sw.js`, `/offline.html` and `/favicon.png`.

## Amendment log
- 2026-11-28: created.
- 2026-11-29: fold rebuilt as the Pen's corner curl; the resting hint became a
  crease rather than a fold, and only the folded flap takes the fold colour;
  `CHECKLIST.md` added with every request and its status.
- 2026-11-29: folding works anywhere in a chapter, books reopen where the reader
  stopped, and bookmark Go no longer jumps to the last chapter.
- 2026-11-29: contents read the book's nav even without `properties="nav"`, and
  only its `toc` nav element.
- 2026-11-29: the Contents panel follows the book's own tree and nesting; the
  library Reading button works again (duplicate `id="reading"`).
- 2026-11-29: page turns are a leaf lifting about the spine (View Transitions
  snapshot of the real page); "Curl" is the default page-turn setting.
- 2026-11-29: the reader releases a book's file when its page closes, so
  Calibre can edit or replace it again.
- 2026-11-29: contents fold by caret. Also repaired `reader-state.json`: nine
  progress entries had been written under a retired library id (`6abe67`) while
  the same books now live in `bf8e0c` (Default); they were re-keyed onto the
  library that holds each id, merging the two entries where both existed. The
  pre-repair file is kept as `reader-state.json.bak-20261129-094901` (moved
  to `backups/` on 2026-12-10).
  Edit that file only with the server stopped: `_state()` caches on mtime, so a
  running server writes its copy back over an out-of-band edit.
- 2026-12-01: added a "Choose browser…" button in Settings and a choose-browser.bat
  launcher, so the web browser that opens Calibre Crawler (Chrome/Edge/Brave/Firefox /
  Windows default) can be picked without remembering the CC.bat --choose-browser flag;
  the choice is saved in browser.txt.

- 2026-12-01: full-text search in the reader — Find box in the header, highlights matches in the
  current chapter, Enter/Shift+Enter and ‹/› move between matches, and jumps to the next/previous
  chapter that contains the term (backend /api/reader/search). Cleared on chapter change.

- 2026-12-01: reader UI polish pass — header auto-hides (fades to display:none after 2.6s idle, reappears on mouse near top) with a pin toggle; cursor auto-hides after 3s; arrow keys turn pages with preventDefault; status-bar clock (#sttime) updated every 10s; 'S' shortcut toggles the side panel; fold ear moved flush to top:0; fold listings capture the first 4 words of the page (pageSnippet) into preview; header overflow visible normally so dropdowns are not clipped (hidden only when faded).
- 2026-12-01: side panel tabs converted to an Opera/Bootstrap-style vertical rail on the left (tab labels rotated -90°, sans-serif, darker text; the active tab's accent bar on the rail's outer edge, clear of the panel divider - the 180° label rotation puts a border-left on the visual right, so it is a border-right); a separate Folds panel (was merged into Marks) with its own tab and count; chapter indications removed from status bar and fold listings in favour of percentages; blue-light filter now re-covers the reading area on header hide/show so no untinted band remains.
- 2026-12-01: fonts — tab labels, menu/toolbar/panel text switched to sans-serif (var(--ui)) with darker colours; status bar speaks only percentages.

- 2026-12-03: the four docs now point at each other. `Documentation/`
  `RESOURCES_ADOPTED.md` is named from `CHECKLIST.md` (its line 4),
  `FEATURE_ROADMAP.md` (its header) and `MASTER_PROMPT.md` (Files, which now
  also lists `CHECKLIST.md` and `FEATURE_ROADMAP.md`). Kairo 1.4.0 and
  BookShelves 1.0.44 were opened with Python's `zipfile` only
  (`tools/inspect_apks.py`) and written up in `RESOURCES_ADOPTED.md` and the
  roadmap's new survey section. Nothing was adopted from either yet.

## Phase 12 — reading tools (2026-12-02)
- Master vocabulary can be reviewed on its own: the Master list gets a Review
  button, which fills the same review deck from every book's words (the book
  list still reviews only its own). The overlay header says which list is being
  reviewed ("this book" / "all books"). The button is disabled while the master
  list is empty (loaded on open and after every save).
- Read aloud did not work from the toolbar: `#listen` had a key (L) but no click
  handler at all, and the selection bar's Listen action was never handled.
  Both are wired now, and the speech itself is sturdier: the next utterance is
  queued a tick after `cancel()` (Chrome drops one queued in the same task),
  `resume()` wakes the engine, every chunk reports done (not only the last, so a
  dropped chunk cannot leave the button stuck "on"), and `onerror` resets it too.
- Read aloud marks the word it is speaking: the page's text nodes are indexed
  with every run of whitespace flattened to one space (`pageWords`), so a speech
  boundary's `charIndex` maps back to the node holding that word, which is
  painted through the Custom Highlight API (`::highlight(crawler-speaking)`, so the
  page's own text and its saved highlights are untouched). Word boundaries are
  not dependable in every engine, so each sentence also drives a word ticker as
  its fallback; both stop on `onend`/`onerror`, and the mark clears on stop and
  on page change.
- PDF text reflow, after reading ReaderML's APK. It is a Flutter app over
  PDFium (`libpdfium.so` in its arm64 split), and its Dart symbols name the
  pipeline it uses: `_lineEndHyphen`/`_settleLineEndHyphens`,
  `_ColumnPage`/`_inColumnGroupPhase`/`_flowColumnFrom`, `_paragraphBlock`, and
  `setContinuousReflow`/`reflow_continuous_scroll`. The reader cannot call
  PDFium, but its own extractor can carry the same information: `_pdf_runs` now
  reads the text matrix, so every shown string comes back with the position it
  starts at, and a line break, a space, a column gutter and a paragraph gap are
  measured instead of guessed. `_pdf_lines` groups those runs by baseline;
  `_pdf_columns` splits a two-column page on the empty band between the columns
  *before* lines are grouped (the columns share baselines, so grouping first
  would read across the gutter); `_pdf_furniture` drops running heads and page
  numbers that repeat at a page edge; and `_pdf_reflow` ends a paragraph at a
  short line, an indent or a wider gap, settling a hyphenated line end by
  joining the word.
- PDF pages are stitched into chapters of `PDF_CHAPTER_CHARS` (24,000) instead
  of one chapter per page: a PDF page is a page of paper, not a chapter. A
  paragraph that runs off the bottom of a page carries on at the top of the
  next, because the extraction knows the line that was cut was full and ended
  without closing punctuation; a hyphen at the break joins the word.
- Heading markup was tried and dropped: the text layer of a real book sets a
  size per glyph (Munger's pages run 10.5 to 17 within one paragraph, and the
  Agatha Christie large-print edition sets a whole paragraph at 66 against a
  page body of 48), so a size test marks body lines as headings - the
  Christie book came out with 70 `<h3>` on its first 15 pages. Paragraphs
  only is honest, and the reader's own type sizes still apply.
- Word spaces on real books: each run now uses its own size to judge the gap,
  so a line set in mixed sizes keeps its spaces, and Windows-1252 bytes in the
  0x80-0x9f range become the quotes and dashes they stand for.
- Side padding now applies to every paged layout, not only edge to edge: A4
  and the reader default take it too, 30 px by default with the slider
  reaching 400 px and going down to 0. The A4 sheet keeps its 794 px width
  (`#page` is `box-sizing:border-box`), so the padding sits inside the sheet
  instead of widening it and pushing the centred sheet off the pane; a spread
  still keeps its margins on the scroll box's borders so the turn lands
  column-aligned. The slider only stays locked on continuous scroll, which
  owns the whole pane. `padx`, `pady` and `padb` now survive a reopen: they
  are in the book's saved prefs, clamped server-side to 400/120/200.
  Real book note from the reflow pass: "rathersizable" in the Lovell PDF has
  no space in its own text layer, so that one is the source, not the join.
- Page layout has its own dropdown behind a new **Page layout settings** button
  in the find bar: Layout, Pages side by side, Page width, Side/Top/Bottom
  padding and Alignment. The settings panel keeps what the book looks like
  (Feel and Theme), so neither panel is one long list. Opening one dropdown
  closes the other two - they all open on the right edge and would overlap.
- Book alignment now reaches PDFs as well: their text layer carries no
  alignment, so a reflowed PDF lost every centred line (a chapter title, a
  page of poetry) and showed it flush left. The reflow now reads a line's
  alignment from where it sits - short, inset from both edges of the measure
  by the same share of it, so the test holds at any scan scale. Only lines
  of one paragraph that all share that place are marked centred; ordinary
  prose has a first-line indent (inset on the left only) or reaches both
  edges, and stays as it was. A PDF that really does centre a stray line
  (one Christie page has a centred half-sentence) is shown that way: it is
  the book's alignment, odd or not.
- Sorting by date added now reads as a date list: the field brings its own
  direction (newest first, as Calibre does on a column's first click) instead
  of inheriting the title order's oldest first, and the row's date column
  shows the date the list is sorted by (the added date, "Date added" on
  hover) rather than a published year that made the order look scrambled. A
  link with an explicit order still wins; a link with none takes the field's
  own.
- Moon+ Reader's APK was opened for its page turns. Its native libraries are
  format decoders only (`librdpdf`, `libmydjvu`, the image pipeline), so the
  turns are Java/Canvas drawing with no shader or asset to lift. The reader's
  own `leafTurn` already turns a copied page about its hinge with `rotateY`, a
  real back face and a gutter shade - the same model - so nothing was adopted
  there.
- The selection bar is icons only (Note, Card, Define, Listen, Translate, Copy):
  six words crowded the passage they act on. Elegant stroked icons, 19px, in 34px
  buttons; each keeps its tooltip and gains an aria-label. The highlight popover's
  Define and Remove rows got the matching icons. Two corrections after review: the
  icon-only `padding:0` rule has to come after the shared `.abtn` rules (it was
  written before them at equal specificity, so their 5px 9px padding returned and
  the buttons stayed text-sized), and the four 22px colour dots grew to 24px so the
  row sits level with the taller buttons.
- A fold can carry its own colour. Right-click (or a long press on a touch
  screen) on the ear opens a small palette — red, gold, teal, plum, or any colour
  from the picker — and only that fold changes, so two folds in one book can be
  told apart. Colouring a page that is not folded yet folds it first. `paintFold`
  now paints the ear in the colour of the fold under it instead of the global
  one, and the chosen colour also becomes the default for new folds. A long press
  does not also toggle the fold (its trailing click is swallowed).
  The fifth swatch is the picker itself: a rainbow ring beside the four fixed
  colours (an empty dashed circle read as a disabled control), which opens the
  system colour dialog, repaints the ear on every colour the dialog reports
  (`setFoldColor(value, true)` keeps those silent) and commits with one toast
  when the dialog closes. It takes the selection outline when the fold already
  wears a colour of its own, so the palette shows which of the five is in use.
- A fourth reader feel, Paper (e-ink), after the Paper Mode extension: the page
  reads as a sheet rather than a screen. A warm ground in every theme (#F4EFE3
  over light, #F3EAD6 over sepia, #16150F over dark), a softer ink, more air
  between the lines and a narrower measure (640px), pictures and the header cover
  in grey (grayscale with contrast eased to .9 so a photograph does not punch
  through the page), and a grey text selection. It sits in the header's Feel menu
  beside Classic / Play Books / iBooks and is saved per book with the other text
  prefs. CSS only: the filter is scoped to the reading area, so covers in the
  library, highlights and controls keep their colours.
- Checking that batch in a real browser turned up a collision that predates it:
  `/vendor/quotecard/cardmaker.css` is loaded by the reader for the quote-card
  dialog, and it paints `:root` too - including a `prefers-color-scheme:dark`
  block on `:root:not([data-theme="light"])` at specificity 0,2,0. That beat the
  reader's own theme blocks (0,1,1), so on a machine whose OS is in dark mode
  sepia and dark were repainted with the card palette: a beige accent bar, near
  white sidebar text on a light sepia panel, and `color-scheme:dark` giving the
  scroll box a dark native scrollbar. The theme selectors now carry `[data-feel]`
  (0,2,1) and set `color-scheme` explicitly, so the reader wins and the feels
  still win over the themes by coming later. Also: the palette's colour input
  painted its own solid swatch over the rainbow ring, so it is transparent now
  while remaining the click target.
- Screen light, after Kobo's ComfortLight PRO: a sun in the header opens a small
  panel with Brightness (20-100%), and Blue light (0-100%) with Follow the time
  of day. Brightness dims only the reading pane (see below). Blue light is the
  reader's own filter, the amber `#FFB468` layer in multiply: the panel's row
  writes the same `blue`/`blueauto` prefs the reading panel's old ComfortLight
  row did, with its label, and the slider locks while Follow the time of day is
  on ("the filter follows the time of day"), as it did there. Follow the time
  of day is the reader's older stepped curve, restored as it was: 10% by day,
  30% through the late afternoon and early morning, candlelight (55%) from
  7 pm to 7 am - so the Bedtime field went with the ramp it belonged to.
- The header used to hide itself 2.6 s after the pointer left the top strip,
  which pulled every popover inside it out from under the pointer mid-drag. The
  hide now waits while a header menu is open (light panel, settings, export,
  saved searches, more).
- Highlights can now take any colour, not just the four presets: a fifth rainbow
  dot in the selection bar opens the system picker, the `#rrggbb` is stored on
  that one highlight, and its `::highlight()` rule is written at paint time (a
  name per colour, since the preset rules are fixed in the stylesheet). The
  server had been silently turning every unknown colour into yellow
  (`COLORS` in reader.py); `norm_color` now keeps any `#rrggbb`, and the mark
  card and the HTML export show it.
- Exports for notes apps: the Marks panel grows a "Send to a notes app" row
  under Export, with Obsidian, Joplin and Notion Markdown for the open book. One body - highlights grouped by
  chapter with their notes, then a vocabulary table - wrapped for each app:
  YAML front matter and `tags:` for Obsidian, inline `#books #highlights` for
  Joplin, and no front matter for Notion, which would otherwise import the YAML
  as literal text (`export_note` in reader.py).
- The screen's light now lives in one place: brightness and blue light behind
  the sun button, and the reading panel's eye-protection rows are gone. The
  reading settings button is a hamburger (it was a gear, the same shape the
  light button used) and sits next to the pin.
- Brightness only dims the reading pane now, not the window: `#dimtint` shares the
  scroller's box through `placeTints()`, like the sepia veil and the warmth, so the
  header, side panel and status bar stay lit.
- The Screen light panel's rows are inset from its edge (6px), so the sliders and
  the time field no longer kiss the rounded corners.
- Its warmth control is the old reading-panel filter again, not a new one: the row
  says "Blue light", the switch says "Follow the time of day" (stronger after
  sunset, lighter by day), and the strength slider locks while the switch is on,
  exactly as that row did. The filter is the same amber `#FFB468` layer in
  multiply, so nothing about it changed but the name.
- Vocabulary is newest first in both lists, and saving a word again moves it back
  to the top (`add_vocab`/`add_master_vocab` re-append on update).
- The master list is no longer fed by every save: `add_vocab` stopped copying into
  it, and `add_master_from_book(key, id?)` copies one word - the **+ Master**
  button on a card - or the whole book's vocabulary - **+ All** in the heading.
  The list is a drawer now (`#mastertoggle` over `#masterwrap`) fetched on first
  open, never at startup. A copy carries its own id, so deleting from the book or
  from the master list leaves the other one alone.

  The master list already held the two words that the old automatic sync had
  copied in before this change; they were left in place rather than dropped, since
  they are the reader's own words.
- The speed-read and quote buttons in the header are drawn, not glyphs: the
  two-triangle arrow from SVGrepo's "triangle double arrow right", both
  paths filled `#B40101`, and the circled quote from "double quote round",
  filled `#FFD700`. They carry their own size and fill (the shared toolbar
  rule would give every button svg a 16px box and a white 1.8px stroke,
  which put a halo round these), and they keep the toolbar's own box - the
  border and wash their neighbours have - so the coloured symbol sits in the
  row instead of floating above it.
- `Documentation/RESOURCES_ADOPTED.md` now gathers, by source, what each
  resource in `myResources/` and each named link gave this reader - and what it
  did not: ReaderML's reflow model, Moon+'s `.mrexpt` import (and its page
  turns, nothing to lift), KOReader surveyed but not yet ported, the Goodreads
  quote maker copied verbatim, the fold and page-turn pens, Kobo's ComfortLight
  and the Spritz reader.
- The page turn is now two named sheets, the pair Moon+ Reader calls Apple's
  curl and Google's flip (its `NewCurl3D`/`FlipImageView` were studied; the
  FLIPPY bundle's WebGL `curl-v2.js` and StPageFlip were read for their look,
  neither vendored: `curl-v2.js` samples a rendered page as a texture and
  StPageFlip needs pre-built fixed pages, while this page is live reflowing
  HTML in CSS columns). "Page turn" reads Curl / Flip / Slide / Fade / None.
  Both sheets are the existing `leafTurn` engine: Apple's curl turns slower
  (470 ms) with 2000px perspective and a `.turncurl` specular band that fades
  in with the sheet, Google's flip turns quicker (380 ms, 280 ms over three
  columns) and flatter (3400px) with a straight double fold band. A chapter
  change takes the same sheet with the same timing. Nothing was added to
  `reader.py` or `server.py` — this is `reader.html` alone.
- The left rail keeps its five turned labels and gains the marker from
  ceramicSoda's pure-CSS pen (codepen.io/ceramicSoda/pen/WNgybXN): one plate
  slides down the rail and stops under the tab in use, instead of every tab
  painting its own background. The rail is a shade off the panel (`--panel2`),
  the plate is `--sel` with its hairline, its height and offset come from the
  chosen button (`placeTabMark`, on a click, a resize and at start), and the
  labels that are not in use sit at 55% and come up on hover. Nothing moves:
  the rail is still 40px wide with the text turned along the edge.
- The open book no longer takes the side padding. It was set as borders on
  `main.spread`, so a large value inset the whole spread and squeezed every
  column to a few characters (seen in the reader with 400 px on the slider).
  The padding is now the page's own margin, on `#page.spread`, so it only
  applies where one page owns the pane — the A4 sheet and the reader's default
  sheet — and the open book sits flush, filling the window. `main.spread`
  keeps only what `applyWidth` sets inline, the A4 sheet's centring. The open
  book was left with no side padding at all for a moment, which also locked
  the slider at 0 with two or three pages abreast; that was wrong, so the
  padding now lives on `#page.spread` for every paged layout (the open book
  included, 30 px by default) and `sidePadLocked` locks only a continuous
  page. The shelf shown with no book open was also drawn as a multi-column
  sheet, so it is one plain column now.
- The rail's tabs are drawn pictograms, not words: a bulleted list for Contents,
  a pen for Marks and notes, a ribbon for Folds, two cards for Flashcards and
  an open book for Vocabulary. Each is a 21 px stroked SVG in a 34x44 button
  (dim ink, rising to the page's ink and a `--hover` wash on hover and when in
  use), and its tooltip - `title`, with the same `aria-label` - names it, so
  the turned type of the rail is gone while the 2 px accent rule still slides
  to the tab in use (`placeTabMark`). The counts sit as 9 px figures in the
  icon's corner instead of after a word.
- The tab rail read as a control dropped into the panel: its own `--panel2`
  ground with a `--sel` plate and dimmed labels. It is the panel's own margin
  again — no ground of its own, one hairline against the pane — with the labels
  as small tracked capitals of the reading serif (10px, .18em, uppercase; the
  turn along the edge is unchanged), dim ink rising to the page's ink for the
  tab in use, and the plate reduced to a 2px accent rule that slides down the
  rail (`placeTabMark` still sets its height and offset). The panes, the counts
  and the click behaviour are untouched.
- Page turns: the curl's front face now clones the page before the scroll
  (was cloning the already-scrolled page), fixing the ghosted/distorted text;
  added a Turn speed setting (slow/normal/fast, default slow) and a
  Fade/slide-from setting (side/top), plus slower base durations.
- The reserved 318 px left margin (which stays empty when the side panel is
  hidden) now takes the reading paper's colour instead of the app background,
  so no contrasting band shows beside the page.
- applyCols now skips the paged spread on the shelf (empty page), so changing a
  setting while the shelf is open cannot re-enable column flow or horizontal
  scroll there; applyWidth's A4 borders are measured inside the same rAF that
  now also re-places the tint overlays.
- The side panel now floats over the reading pane instead of sharing its row,
  so showing or hiding it (button, S, hover or pin) no longer reflows the
  page or changes the column count; the reading layout stays put. The hover
  strip is shown/hidden via the `hidden` property (not a class) so it
  actually appears, and the A4 centring is measured on the next frame so it
  is right on first open.
- The shelf - the screen the library's open book leads to, with its drop zone
  and path box - was taking the reading layout: side padding, the measure,
  page columns and sheet height (it was drawn inside a spread), and with
  `!important` the alignment, indent, hyphenation and text size as well. It
  is the interface that opens a book, not the book, so `#page.empty` and
  `#page.empty.spread` now drop the padding, measure, columns and height,
  and its paragraphs and headings are left-aligned, unindented and
  unhyphenated whatever the book settings say. `.shelf` keeps its own type
  and width; a real chapter is unaffected.

## Phase 3 — Cylindrical curl + keyboard (2026-12-03)
- `cylindricalCurl()` now paints a blank back face behind each rotating strip
  (inner content gets `backface-visibility:hidden` + identity transform), so
  the page's ink no longer ghosts as mirrored text mid-turn; strips gain a
  1 px overlap to close sub-pixel gaps. Easing smoothed to
  `cubic-bezier(.4,0,.2,1)`. Durations honour `turnSpeedMul()` in chapter
  turns too.
- Keyboard paging: ArrowLeft = previous page, ArrowRight = next page, Space =
  next page, and at a chapter boundary they cross to the adjacent chapter
  (previous chapter lands at its end) instead of toasting "End/Start of
  chapter." (book boundaries still toast). `step()` guarded by the `turning`
  flag; `openChapter()` sets/clears it across the animation.
- Removed stray `console.log` debugging in `goPage`/`step`.

## 2026-12-04 — focus reading audit, calibration and themes

- Calibration sample: drawn from a random English EPUB across the whole
  library (new `/api/reader/random-book`), a random chapter and a random
  offset, and it starts at a sentence boundary, never mid-sentence. The
  sample names the library and the book it came from.
- Calibration is reachable outside Focus mode too: the clock button in the
  header opens the same modal.
- Calibration Start turns #0000CC while running and Stop turns #312A20 when
  it stops; both reset to green/red.
- Auto-read pace now uses the words in the focused sentence or line, not one
  word, so a calibrated 138 wpm no longer scrolls 138 lines a minute.
- Page background from the Moon+ theme maker: CSS textures (paper, linen,
  grain, leather, fibre), an uploaded or linked image, and an overlay colour
  with an opacity slider; the tint blends into the image under the text.

## 2026-12-04 — native PDF page reader

- PDFs no longer depend on the browser's own viewer or on text reflow
  succeeding. `vendor/pdfjs/` ships PDF.js 4.10.38 (build, cMaps and standard
  fonts) so the reader works offline and scans render as pages.
- `GET /api/reader/file` now answers byte ranges (`206`, `Content-Range`,
  `Accept-Ranges`), so a large PDF is streamed a chunk at a time instead of
  being read whole for every page turn.
- New `#pdfbar` page reader: page box with prev/next, zoom (fit page, fit
  width, actual size, 50–400%, Ctrl `+`/`-`/`0`), layout (single, facing,
  continuous), rotate, Copy, Snapshot and a Reflow text toggle. Page view is
  the default for a PDF; the reflowed reading is remembered per book and still
  one click away. A scan (no text layer) hides/refuses reflow.
- The text layer is built from `getTextContent()` as one transparent span per
  run, so drag-selection, Ctrl+C, the selection bar and double-click dictionary
  all behave like an EPUB. `TextLayer` from this PDF.js build could stall with
  no error; the explicit layer cannot.
- PDF highlights are anchored by page and normalised boxes (`page`, `rects`,
  cleaned in `reader.py`) and painted over the page. They survive zoom,
  rotation, continuous scrolling and reopening. The highlight popover now
  remembers the annotation id, so Remove and Edit note work (they silently did
  nothing before).
- Snapshot menu: drag a region, the current page, or the selected passage;
  the crop is composited from the page canvas plus its highlights, turned into
  a PNG and written to the system clipboard, with a download fallback when the
  clipboard refuses an image.
- Continuous mode draws only the pages around the viewport and gives back the
  bitmaps of pages left far behind. A background tab's paused
  `requestAnimationFrame` is replaced with a timer so a page still finishes
  drawing when the reader returns.
- Service worker cache bumped to `cc-shell-v2` so the new `reader.html` is
  used instead of the cached shell.

## 2026-12-04 — library theme gallery, focus pause, application overview

- The library's four themes grew into a searchable gallery of **67 themes**:
  the existing Light / Dark / Hitech / Hitech Night, plus 22 palettes ported
  from the reference reader at `D:\myTraining\q` (Pure White, Zen,
  Solarized, Forest, GitHub, Quiet, Kimbie, Monokai, Red Light, Forest Mist,
  Coffee, Pure Black, Cyberneon, One Dark, Dracula, Night Owl, Cobalt2, Molten
  Lava, Earthy Forest, in light and dark variants). Each theme fills the whole
  library token set (panels, borders, header, chips, badges, scrollbars,
  overlays), not just the page background. The picker groups themes into
  Classic / Light / Dark and filters by name as you type; the choice is still
  stored as `crawlerTheme`.
- **Pause focus reading without leaving focus mode.** Shift+Space or the new
  centred Pause button stops the auto-read countdown and keeps the current
  passage dimmed; the button changes to Resume, the countdown reads "paused",
  and the same controls restart the timer where it left off. Exiting focus
  mode clears the paused state.
- Added `Documentation/OVERVIEW.md`: what the application is, the Library and
  Reader surfaces, the formats and PDF page view, focus mode (including the
  new pause), study tools, architecture, file map, running instructions,
  keyboard reference and current limits.
- Service worker cache bumped to `cc-shell-v3` so the updated library and
  reader HTML replace the cached shell.

## 2026-12-04 — PDF text layer aligned with the page

- Selecting text in the PDF page view landed on the line or paragraph above
  the one under the pointer. The text layer was built with
  `top = pageHeight - baseline - fontSize`, but `viewport.transform` already
  flips PDF's y-up coordinates into screen y-down, so that mirrored every span
  vertically: the canvas drew the heading at the top while its transparent
  span sat near the bottom of the page.
- Spans are now placed at `baseline - fontAscent`, using the font's reported
  ascent/descent like PDF.js's own text layer, with rotation applied for
  sideways runs. Selection, caret placement, find marks and PDF highlight
  anchors now line up with the drawn glyphs. Verified on *Neville Goddard: The
  Complete Reader* (565 pages) and *The Great Divorce* sample: a caret placed
  on a visible line resolves to that line's span, and a drag across two lines
  starts on the first clicked line.
- Service worker cache bumped to `cc-shell-v4`.

## 2026-12-04 — the library's app-theme gallery in the reader

- The reader's Theme panel now carries the same searchable app-theme gallery
  as the library: 67 themes in Classic / Light / Dark, with swatches and a
  name filter. Choosing one saves the shared `crawlerTheme`, so the library
  and the reader use the same chrome palette.
- Reader app themes are scoped with a separate `data-apptheme` attribute.
  The reading page keeps its own `data-theme` (light / sepia / dark) and its
  `--paper`/`--ink` values, so changing the UI theme never changes the page's
  paper or text colour. Verified with a dark page under the light Hitech
  chrome and with Dracula chrome over a light page.
- The reader sets `color-scheme` from the chosen chrome theme for native
  controls, and reads `crawlerTheme` in the document head so the first paint
  already uses it.
- Service worker cache bumped to `cc-shell-v5`.

## 2026-12-04 — responsive overlay colour picker

- The page-background overlay colour did a full `savePrefs()` + `applyPrefs()`
  on every `input` tick from the system colour picker. `applyPrefs()` re-runs
  layout, sidebar, width, panels and the background stack, so dragging the
  picker spent most of its time recomputing the reader.
- The colour and opacity controls now repaint only `#textint`, using an
  in-memory copy of the three overlay values (no repeated parse of the whole
  preferences blob, which can contain a large background-image data URL).
  Storage is written once the drag pauses (300 ms) or immediately on `change`.
- Measured in the reader: 20 colour events took 0.3 ms through the new path,
  versus 84.4 ms for the old save + `applyPrefs` path (~4.2 ms per event).
  The tint updates live and the value survives a reload; the reader's overlay
  settings were restored to black / 0 % after testing.
- Service worker cache bumped to `cc-shell-v7`.

## 2026-12-04 — UI theme in its own reader panel

- The reader's app/UI theme gallery moved out of the book Theme panel into its
  own header button (four-swatch icon) and `#appthemepanel`, with the same
  search and 67 palettes. The Theme panel now only holds feel, page colour,
  type and background; both panels close each other.
- The app theme no longer paints the reading pane. Its palettes write
  `--app-*` tokens and a single chrome scope maps them onto the toolbar, side
  panel, status bar, menus, dialogs and popovers. `body`, `main`, `#scroller`
  and `#page` keep the reading theme's `--paper`/`--ink`/`--link`, and the
  global `color-scheme` override was removed.
- Verified in the reader: 26 UI-theme buttons, no app-theme section in the
  Theme panel, the two panels are mutually exclusive, and switching to Dracula
  recoloured the header while the page paper stayed white and its link colour
  unchanged. Restored Hitech afterwards.
- Service worker cache bumped to `cc-shell-v8`.

## 2026-12-04 — reader toolbar typefaces

- The book title in the reader toolbar now uses Playfair Display (the bundled
  card font), and the author line uses Roboto. The Playfair face is declared
  once in the reader's font block, pointing at the existing
  `vendor/quotecard/fonts/playfairdisplay-latin.woff2`.
- Service worker cache bumped to `cc-shell-v9`.

## 2026-12-04 — library wordmark

- The library header's "Calibre Crawler" wordmark now uses Playfair Display,
  and the existing app icon (`favicon.svg`) replaces the old accent dot beside
  it. The Playfair face uses the same bundled card font as the reader.
- Service worker cache bumped to `cc-shell-v10`.

## 2026-12-04 — focus mode chunking, PDF "Read here", fold button cleanup

- Focus mode (Word unit) now highlights a chunk of up to the chosen word count (1-10) that never crosses a sentence boundary (., !, ?): a short sentence lights up whole and the next chunk starts at the next sentence. Stepping advances by the whole chunk, not word by word. The word count can be changed live from Settings or from the floating "Words: N" button (bottom-left in focus mode), which re-applies the highlight immediately.
- Auto-read spends time proportional to the words actually lit, so a short final sentence gets a proportionally short delay.
- PDF (and EPUB) format chips gained a "Read here" option that opens the chosen format in the reader and skips the format prompt (bfmt=PDF / bfmt=<fmt>).
- Removed the redundant floating "Fold" button from focus mode; folding still works through the page-corner ear and the B key. This also fixed its overlap with the "Words: N" button.
- Exiting focus mode now restores the reading position instead of jumping to the first page (the single-column scroll position is converted back to the paged layout).
- Fixed a main-thread hang in focus mode caused by re-running the full word-grouping pass on every scroll event; highlight computation is now O(N) with N <= 5.

## Phase 15 — focus mode, in-book search, themes and spread (2026-12-04)

- Focus mode starts paused and waits for Space; Shift+Space or the floating
  Pause button pauses/resumes without leaving focus mode.
- Focus word chunks (Word unit) grow up to 1–10 words but never cross a
  sentence boundary (`.`, `!`, `?`); commas/colons/semicolons do not end a
  chunk. Stepping advances by the whole chunk. The count is changed live
  from Settings, the floating "Words: N" button, or Ctrl+↑/Ctrl+↓.
- WPM keyboard shortcuts (Shift+↑/Shift+↓) change the pace by 5 WPM and
  update the slider, label and scheduling.
- Exiting focus mode marks the current passage in red (`#CC0000`); the mark
  persists across reloads in `localStorage` (`crawlerFocusBookmark`) and is
  replaced on the next exit. Scroll position is restored on exit.
- Selecting text in normal mode and pressing `F` starts focus mode from that
  passage (selection is cleared and a toast confirms).
- A `?` button opens a Help overlay listing every keyboard shortcut.
- "Focus unit" and "Focus word count" removed from the Reading settings menu;
  they are changed inside focus mode.
- In-book search mirrors the Calibre viewer: Contains / Whole words / Regex /
  Nearby words, case sensitivity, accent/punctuation handling, scope over the
  whole book or the current chapter, grouped results by chapter, and a
  return-to-position link. Backend `/api/reader/search` extended with
  `mode`/`case`.
- The library and reader app-theme galleries now carry 67 themes; the stale
  "26 themes" references in the docs were corrected.
- Spread (A4) layout: snap-to-page-edge in `applyCols()` for spread mode, and
  a delayed `applyCols()` recompute in `setSide()` when the side/bookmark panel
  appears. Fixed half-page issue on refresh/reopen.
- Focus-mode N/P now call `__focusStep` (not normal `step`) to match Help.
- Service worker registration uses `updateViaCache: "none"`; cache bumped to
  `cc-shell-v32`.
- Focus mode persists across refresh via `focusFirst()` on chapter paint; new
  chapters start at top after a focus edge.

## Phase 16 — image fitting, page colours, user folder (2026-12-05)

- Book images are constrained to the page: `max-width:100%`, a viewport-height
  `max-height`, `height:auto` and `object-fit:contain`, so large pictures scale
  down without distortion. Chapters titled "Cover" get `#page.coverpage`, which
  scales the cover image up to the column/page width and keeps its ratio; SVG
  covers are constrained too.
- Theme → **Page colours** adds optional **Background colour** and **Text
  colour** pickers. They write inline `--paper`/`--ink` overrides on top of the
  chosen theme/feel, save per book, and have a **Reset colours** button.
- New `user/` folder for user data. `user/reader-state.json` is the live reader
  state; an older root `reader-state.json` is copied in on first run and left
  as a backup. Custom theme images live in `user/theme-images/`.
- The theme image picker now uploads the chosen file to
  `POST /api/reader/theme-image`; the server writes it to
  `user/theme-images/<uuid>.<ext>` and returns `/user/theme-images/...`, which
  `GET /user/...` serves. Moving or deleting the original picture no longer
  breaks the theme. The URL field still accepts a remote image URL.
- Fixed theme-panel buttons being overwritten by the keyboard-shortcut painter:
  Apply / Save current / Delete, Set / Clear and Reset colours now carry
  `data-reset` so they keep their labels instead of turning into "+".
- Service worker cache bumped to `cc-shell-v33`.

## Phase 17 — E-ink (Kindle) reader feel (2026-12-05)

- Added a fifth reader feel, **E-ink (Kindle)**, from the Design.md
  E-Ink/Paper reference: paper #FDFBF7 and ink #1A1A1A for light, warm
  #F5F0E4 / #26241F for sepia and inverted #181817 / #E8E6DD for dark.
- The feel uses a 640px measure, 1.78 line-height, slightly tighter heading
  tracking, grey pictures (`grayscale(1) contrast(1.05)`) and a grey text
  selection. It sits beside Paper (e-ink) in the Feel menu and is saved per
  book with the other text preferences.
- Service worker cache bumped to `cc-shell-v34`.

## Phase 18 — readable text in every app theme (2026-12-05)

- Audited all 67 app themes in both the library (`index.html`) and the reader
  (`reader.html`) for WCAG contrast between every foreground and the surfaces
  it is painted on: page/panel/search/tag/badge/hover/selected rows, header,
  buttons, links, chips and error text.
- More than 60 themes had at least one failing pair; several had body text
  below 2:1 (for example `classic-red-gold-light` 1.57 and `metallic-blue-dark`
  2.56). Failing colours were moved toward black or white only as far as needed
  to reach 4.5:1, and selection/button-hover backgrounds were adjusted where
  their original tone could not support readable text. Passing colours were
  left untouched, so the theme identities stay recognisable.
- The same palette corrections were applied to the library and reader copies;
  every one of the 2,680 checked foreground/background pairs now passes 4.5:1.
- Service worker cache bumped to `cc-shell-v35`.

## Phase 19 — page colour visible through backgrounds (2026-12-05)

- The reading-page texture is now blended with the page colour instead of
  sitting over it as a separate layer. A new **Texture blend** control under
  Theme → Page background offers Overlay (default), Multiply, Soft light,
  Screen, Luminosity and Normal. Overlay keeps the paper colour behind the
  texture while letting its grain through; Multiply is stronger, and Normal
  restores the old look.
- The texture fade layer now fades toward `--paper` (the reading page colour)
  rather than the app chrome's `--bg`, so a custom Background colour remains
  the colour behind the texture at every transparency setting.
- Applies to both the CSS textures (Paper, Linen, Grain, Leather, Fibre) and
  an uploaded/linked custom background image.
- Service worker cache bumped to `cc-shell-v37`.

## Phase 20 — search panel with match previews (2026-12-05)

- The toolbar's inline search controls moved into one **Search in book** button
  and a panel. The panel keeps every previous control — phrase, Contains /
  Whole words / Regex / Nearby words, case, book/chapter scope, previous/next,
  clear and return-to-reading-position — in labelled rows instead of stretching
  across the header.
- Book search now returns a preview around every occurrence, not only the first
  one per chapter. The panel groups previews by chapter and shows every match
  with the searched phrase highlighted and bold; clicking a preview opens that
  chapter and scrolls to that specific match. The side panel's Search results
  tab still shows the chapter summary.
- Preview snippets start and end on whole words, and double-escaped catalogue
  entities are decoded before display.
- Service worker cache bumped to `cc-shell-v38`.

## Phase 21 — every reading setting belongs to its book (2026-12-05)

- A book now remembers its whole reading look, not only font and page text:
  app theme, page theme, font size and family, line spacing, margins, columns,
  background texture/image, blend mode, colour overlay, warmth, folds, pinned
  bars, focus-reading settings and translation language are saved with the
  book in `reader-state.json` and restored when that book is reopened.
- The browser-wide copy remains as the starting look for a book that has no
  saved settings yet; the first open copies it to the book. Changes afterwards
  stay with that book.
- App theme is part of the book record and is re-applied after preferences so
  opening a different book no longer loses its chosen theme.
- Position, highlights/notes, vocabulary, cards, bookmarks/folds and progress
  continue to be stored per book and load with the same book state.
- Service worker cache bumped to `cc-shell-v39`.

## Phase 22 — side panel hide, return and edge (2026-12-05)

- The header now has a **side-panel button** beside the text controls: one
  click hides the contents/marks panel, another brings it back. Its pressed
  state and tooltip follow the panel.
- Page layout settings gained **Side panel: Left / Right**, stored with the
  book; the reading pane keeps its margin on that edge and the reopen sliver
  moves with it. Narrow screens still slide it in from the chosen edge.
- Page layout settings gained **Reopen side panel on edge hover**. With it off,
  hiding the panel also hides the edge sliver, so the mouse cannot bring it
  back; the toolbar button and the S key still can.
- The hidden/shown state, pin state, hover behaviour and side all sync to the
  book's settings.
- Service worker cache bumped to `cc-shell-v40`.

## Phase 23 — SVG wordmark in the library header (2026-12-05)

- The library header now draws **Calibre Crawler** from the supplied
  `myResources/header text.svg` wordmark instead of setting the name in the
  interface font. It is served as `/header-text.svg` and used as a CSS mask
  filled with `currentColor`, so it keeps the header's ink on every app theme.
- Service worker cache bumped to `cc-shell-v41`.

## Phase 24 — feels, mirrored side panel and the fold (2026-12-05)

- **Feel now changes the reading page.** A feel is a preset for leading,
  paragraph spacing and measure as well as colour. Choosing one writes those
  values into the saved preferences instead of leaving older inline `--lh` /
  `--ps` values to win over the feel stylesheet. Existing saves receive the
  preset once when they open.
- **Right-side panel is mirrored:** its tab rail moves to the right edge, the
  rail hairline and active mark flip, the visible pane's text aligns right,
  and Contents indentation grows from the right. Page margins and the edge
  trigger already followed the chosen side.
- **Bookmark fold stays on the page:** the fold is now positioned against the
  shell, not the scroller, so a right panel pushes it to the page's right
  corner in front of the panel. Showing or hiding the panel repaints it, and
  the colour menu follows to the left of the panel.
- Service worker cache bumped to `cc-shell-v42`.

## Phase 25 — saved custom textures are visible (2026-12-05)

- Custom page textures now show the images already kept in `user/theme-images`.
  A new `GET /api/reader/theme-images` lists the supported image files, newest
  first, and the Theme panel draws them as preview thumbnails beneath the
  upload row.
- Clicking a thumbnail selects that image, marks it as current, and copies its
  URL into the image field. A freshly uploaded image appears in the gallery
  immediately; the gallery is only shown when Texture is Custom image.
- Service worker cache bumped to `cc-shell-v43`.

## Phase 26 — texture cleanup + a reliable focus marker (2026-12-05)

- Saved texture thumbnails now carry a delete control. Deleting the image in
  use clears the background and switches the texture off; other choices are
  left alone. `POST /api/reader/theme-image-delete` validates the name stays
  inside `user/theme-images` before unlinking the file.
- The red focus-exit marker is now a text range (CSS Custom Highlight) rather
  than a DOM path captured after focus mode had wrapped words in spans. It
  stores the containing block and character offset, so reloading lands on the
  exact words instead of a mismatched node. Entering focus clears both the
  highlight and the saved bookmark, so the red mark no longer persists after
  reading resumes.
- The ship packer and installer now carry the PWA shell (`sw.js`,
  `manifest.webmanifest`, `offline.html`, `favicon.png`); SHIP-README points
  reader state at `user/reader-state.json`.
- Service worker cache bumped to `cc-shell-v44`.

## Phase 27 — Help lists every shortcut (2026-12-06)

- The library’s `?` menu now carries a **Keyboard — library** section beside the
  search syntax: `/` or `Ctrl/Cmd + K` for the search box, `↓`/`j` and `↑`/`k` to
  move, `Enter` to open, `E` to edit, `F` for the folder and `Esc` to clear the
  selection. Its button tooltip now says so.
- The reader’s Help overlay was rewritten from a partial list into seven
  sections: Reading, Text and light, Focus mode, Find in book, PDF page view,
  Speed reader (Spritz / Swift), Flashcards and Vocabulary, with a note that
  text size and theme are rebindable in Settings → Keyboard.
- Two stale claims were removed: the reader had only a header `?` button for
  Help (the `?` key arrived in Phase 28), and `Ctrl/Cmd + F` is the browser’s
  find, not the in-book panel.
- `OVERVIEW.md` and the generated `OVERVIEW.html` carry the same tables;
  `MASTER_PROMPT.md` and `CHECKLIST.md` were amended.
- Service worker cache bumped to `cc-shell-v77`.

## Phase 28 — `?` opens Help in the reader (2026-12-07)

- The reader now answers to a real `?` key (Shift+/ on most layouts): it opens
  the keyboard-shortcut Help overlay, and pressing it again closes it. It is
  handled beside the existing Escape-to-close path and skipped while an input,
  a dialog or another overlay owns the keyboard, so typing `?` in Find still
  types a character.
- The overlay’s Reading section lists the new key: `?` — open or close this Help
  overlay.
- `OVERVIEW.md` / `OVERVIEW.html` reader table gained the same row, and the
  stale “there is no `?` key” note was corrected.
- Service worker cache bumped to `cc-shell-v78`.

## Phase 29 — shortcut audit (2026-12-07)

- Every key listed in the library `?` menu and the reader Help overlay was
  checked against its handler. Two did not work as written:
  - `Shift + -` (smaller text) never fired. The browser reports `key === "_"`
    for Shift+minus and `keyCombo()` only normalised `+` to `=`; `_` now maps to
    `-`, so the saved `Shift+-` combination matches.
  - `Ctrl/Cmd + F` toggled focus mode as well as opening the browser’s find,
    because `A`, `L`, `S` and `F` were matched without looking at modifiers.
    They now need a bare keypress. The library’s `E`/`F`/`j`/`k` ignore
    Ctrl/Alt/Meta for the same reason (`Ctrl+J` was moving the selection).
- `↑`/`↓` in a one-chapter book turns the page rather than changing chapter;
  the reader Help and `OVERVIEW.md` / `OVERVIEW.html` now say so.
- Everything else matched: paging, Home/End, Space, A/L/S/F, the size and theme
  keys, focus mode (Space, N/P, arrows, U, B, `[`/`]`, Shift+↑/↓, Ctrl+↑/↓,
  Esc/F), find (Enter, Shift+Enter, Esc), PDF (Ctrl +/-/0, Home/End, Enter in
  the page box), Spritz (Space, ↑/↓, Esc), flashcards and vocabulary.
- Service worker cache bumped to `cc-shell-v79`.

## Phase 30 — the ten follow-ups (2026-12-07)

- **Help owns the keyboard.** `#helpmodal` joined the reader’s overlay guard,
  so `A`, `L`, `S`, `F` and the arrows no longer act on the book behind it. The
  sheet is `role="dialog"` with `aria-modal`, opening moves focus to its close
  button and closing returns it to whatever opened the overlay.
- **Shortcuts are rebindable.** `DEFAULT_KEYS` now carries every letter
  action (auto-read, listen, side panel, focus, fold, unit, next/prev unit,
  slower/faster, help, highlight, note, card, define) and the main keydown
  handler asks `hit(action, e)` instead of comparing letters. Settings →
  Keyboard lists all of them with labels; arrows, Space, Page Up/Down, Home
  and End stay fixed.
- **Selection from the keyboard.** `H` highlights, `Shift+N` highlights with a
  note, `C` makes a card and `D` looks a word up, by pressing the selection
  bar’s own buttons so there is still one implementation.
- **Local dictionary.** `/api/dict` answers from `user/dict-cache.json` and
  only the first lookup of a word goes to dictionaryapi.dev; 404s are cached as
  “no entry”, offline falls back to a stale entry.
- **Notes search across books.** `/api/notes?q=` scans every book’s highlights
  and notes, resolves titles per library and feeds a new Notes view in the
  More menu.
- **Continue reading shelf.** The library shows the books open in the reader,
  newest first, with progress and a link back to the reading position.
- **`reader.html` split.** The main script moved to `js/reader-main.js`
  (352 KB) by `tools/split_reader.py`; the page is now 209 KB and the server
  serves `/js/` with `no-cache`.
- **Speed reader.** Pace is stored per book (`spritzWpm`) and dwell time follows
  the chapter’s own word counts: a first sighting is held ~18% longer, a word
  used eight or more times runs ~10% faster.
- **`tools/check_help.py`.** Compares every `<kbd>` in both Help panels with the
  handler literals, checks the rebindable defaults and the shell, and probes the
  running server with `--http`.
- Service worker cache bumped to `cc-shell-v80`; its shell lists
  `/js/reader-main.js`.

## Phase 31 — Favorites / To be read, and checks that run the code (2026-12-07)

- **Two shelves for the library.** `shelves.json` holds two lists of book keys
  (`favorite`, `tbr`), newest first. `GET /api/shelves` returns both lists with
  titles resolved per library; `POST /api/shelves` adds or removes one book,
  after checking it still exists in its library. Nothing is written to Calibre.
- **Adding a book.** Every result row has ★ and TBR buttons, the details panel
  has one button per shelf, and both show `aria-pressed` plus a filled state.
  The two sections above the grid (`#myshelves`) draw the cards themselves; a
  card click selects the book and its ✕ removes it. Empty shelves keep their
  section hidden.
- **Help checker runs the handlers.** `tools/check_help.py` no longer greps for
  literals: it builds a synthetic keydown for every `<kbd>` in both Help panels
  and hands it to `tools/check_keys.js`, which lifts the real keydown handlers
  out of `js/reader-main.js` and `index.html` and evaluates them against a fake
  DOM. A key passes only when the handler reacts, so a dead shortcut fails.
  Verified by removing the `keyCombo` `_`→`-` fix: the checker reported
  `Shift + -` as dead, and passed again once restored.
- **Installer and packer verified for real.** `pack_ship.py` was run, its zip
  unpacked into a temp folder and `install.py` run from it with `--no-shortcuts
  --no-launch`; the installed `js/reader-main.js` matched the source byte for
  byte (sha1 `b25df06d…`), and the installed server on port 8788 answered `/`,
  `/reader`, `/sw.js`, `/js/reader-main.js` and `/api/shelves`.
- Service worker cache bumped to `cc-shell-v81`.

## Phase 32 — collapsible shelves, and freezing the strip area (2026-12-07)

- **Each strip folds.** Favorites, To be read and Continue reading now share one
  heading control (`[data-strip-toggle]`): the caret folds the cards away, the
  count stays visible, and the folded set is stored in `localStorage`
  (`crawlerShelfCollapsed`) so a strip opens the way it was left. The three
  strips live in a single `#strips` wrapper, which hides itself when all three
  are empty.
- **Freeze.** A small ❄ button pins `#strips` with `position: sticky` at the top
  of the results pane, so the shelves stay put while the book list scrolls under
  them. The state persists (`crawlerStripsFrozen`) and the button reads
  “Frozen” while it is on.
- Service worker cache bumped to `cc-shell-v82`.

## Phase 33 — every theme's text made readable, and the pages remember their state (2026-12-07)

- **Theme contrast audited for real.** `tools/check_contrast.py` parses all 73
  theme blocks in both `index.html` (`html[data-theme=…]`) and `reader.html`
  (`html[data-apptheme=…]`) and checks 27 foreground/background pairs per theme
  against WCAG (4.5:1 for text, 3:1 for an accent ink on its accent fill).
  It reports every failing pair and can fix the mapped ones with `--fix`.
- **The failures it found were fixed at the source, not patched per theme:**
  the search icon (`#565959` → `var(--muted)`) and the search `kbd` (`--dim` →
  `--muted`), two `opacity` fades on chips (`.chip em`, `.chip button`) replaced
  with real colours, `.no author` (`opacity:.5` → `color:var(--dim)`), selected
  theme-menu and theme buttons (`color:var(--text)` → `var(--press-text)`), and
  the reader's shelf message (`#B12704` → `var(--err-text)`). The checker now
  exits clean: “All theme text meets WCAG contrast targets.”
- **The library and the reader save their state per user.** `user/ui-state.json`
  behind `GET /api/ui` and `POST /api/ui` (`section` = `library` or `reader`),
  written atomically under a lock with a 200 KB cap. The library saves its query,
  facets, dates, library, sort and order, collapsed facets, folded strips and
  Freeze, and its app theme; the reader saves its theme. On boot the library
  restores that state before the first search, and a URL with its own query still
  wins; the reader restores the theme too.
- **One app theme across both pages.** The reader now uses the library's
  `crawlerTheme` key and `/api/ui` (`appTheme`, kept in step by the server from
  whichever section changed last), instead of its own `crawlerReaderTheme`; a
  book's old per-book `appTheme` copy no longer repaints the shell on open.
- Service worker cache bumped to `cc-shell-v85`.

## Phase 34 — inverted shelf panel and a bigger fold caret (2026-12-07)

- **Favorites / Continue reading / To be read now form one panel that inverts
  the app theme.** The band takes `--text` as its background and `--bg` as its
  text, so a dark theme gets its own light colour behind the cards and a light
  theme gets its dark colour. That is derived from the tokens every theme
  already defines, so all 73 themes get it with no per-theme palette; card
  borders, the progress bar, the ✕ and the Freeze pill use mixes of the same
  two tokens, and text is never dimmed (a few themes sit close to 4.5:1, so a
  muted step would drop under it). Every theme's text/background pair is
  already in `tools/check_contrast.py`'s set and the checker still passes.
- **The fold caret is bigger** (9 px → 13 px in a fixed 14 px box) and the
  heading control has padding and a hover background, so the fold target is
  easy to see and hit.
- Service worker cache bumped to `cc-shell-v86`.

## Phase 35 — the reader keeps its own theme, and a clean-up pass (2026-12-07)

- **The library and the reader no longer share an app theme.** The reader is
  back on `crawlerReaderTheme` and its own `reader` section of `/api/ui`; the
  library uses `crawlerTheme` and its `library` section. Changing either page
  leaves the other alone (checked both ways in the browser), and the old shared
  `appTheme` key is dropped from `user/ui-state.json` on the next save.
- **Help overlay:** focus now stays inside the sheet (Tab and Shift+Tab wrap),
  reopening while it is up no longer replaces the element focus returns to, and
  a close only restores focus to an element that still exists outside the
  sheet. The duplicated inline close fallbacks in the key handler are gone.
- **Selection actions:** the keyboard's Highlight action takes the first colour
  dot from the selection bar instead of naming "yellow" in a second place.
- **Dictionary:** one cache instead of two — the browser's unbounded `Map` is
  gone and `user/dict-cache.json` is the only store. The server ignores
  malformed cache entries instead of raising on them.
- **Notes and reading list:** both now share `books_meta()`, so the title/author
  query with its `group_concat` exists once; `reading_now()` no longer merges
  each progress record twice. The continue-reading strip skips the cover
  request for books that have no cover (external files).
- `install.py` keeps `shelves.json` on a reinstall, like the other user data.
- Service worker cache bumped to `cc-shell-v87`.

### Follow-up: the Help check now proves the key mapping, not just a reaction

`tools/check_help.py` ran every Help key through the real handler, but a row
still passed if *any* branch reacted. `tools/check_keys.js` now also returns
`keyCombo()` for each Help keydown and the reader's `DEFAULT_KEYS`, and the
checker asserts each normalised combination is either a `DEFAULT_KEYS` value or
a fixed key of that Help section (arrows, Space, Enter, Escape, the Focus /
Find / PDF / Spritz / card / vocabulary keys). Keys Help says belong to the
browser (`Ctrl/Cmd + F`) must not resolve to a binding. Removing
`down: ["Shift+-"]` from `DEFAULT_KEYS` now fails the check with
`'Shift + -' normalises to 'Shift+-', which is neither a DEFAULT_KEYS
combination nor a fixed key`; restoring it passes.

## Phase 36 — a publishing guide, and what Linux can really do (2026-12-08)

- **`Documentation/PUBLISHING.md`** is new: the whole job of announcing the app
  on MobileRead and Reddit in order, from `pack_ship.py` to "answer replies for
  a week", with the post text ready to paste, the forum and subreddit rules that
  actually apply, and a pre-flight checklist.
- **Shipment measured for the post**: `pack_ship.py` writes 259 files, a 4.2 MB
  zip, next to the app folder. That number is in the guide so the MobileRead
  attachment decision is made with the size known rather than guessed.
- **Platform audit, read from the code** (no Linux machine here, so this is a
  code reading, not a test): imports are standard library only; Calibre's
  settings are found at `~/.config/calibre` on non-Windows, so libraries appear
  without editing `config.json`; `ebook-viewer` / `ebook-edit` / `ebook-convert`
  come from `shutil.which`, which resolves `/usr/bin` on Linux; "Show folder"
  calls `xdg-open`, the right command there. The Windows-only parts are
  `install.bat`, `CC.bat`, the shortcut maker and the browser-picker, and the
  guide names them as such. macOS was dropped from the guide on request — it is
  not supported, not tested, and the post does not mention it. The guide says
  "Windows installer; Linux from the command line", not "cross-platform".
- Documentation only: no app code changed, so the Help overlay and the service
  worker cache are untouched.

## Phase 37 — a Linux launcher and a menu entry (2026-12-08)

- **`run.sh`** starts the app on Linux the way `CC.bat` does on Windows: it
  resolves its own folder, finds `python3` (3.8 or newer) and execs
  `server.py --open` with every argument passed through. With no Python it
  names the package command for Debian/Ubuntu, Fedora and Arch rather than
  printing a traceback.
- **`--install-menu` / `--remove-menu`** write and delete
  `~/.local/share/applications/calibre-crawler.desktop` (honouring
  `XDG_DATA_HOME`), with an absolute, quoted `Exec` back to that `run.sh`,   the app folder as `Path` and `favicon.png` as the icon. No hand-editing of
  a `.desktop` file, and no second copy of the format.
- **`install.py` on Linux** installs to `~/.local/share/Calibre Crawler`
  instead of the `%LOCALAPPDATA%` fallback (`~/Calibre Crawler`), asks
  `run.sh` for the menu entry, launches with `python3 server.py --open`
  instead of `cmd /c start`, and normalises `run.sh` to LF with mode 755 after
  copying. A Windows checkout or an unpacker that drops either would otherwise
  stop bash at the first line with `$'\r': command not found`.
- **`pack_ship.py`** carries `run.sh` in `INCLUDE_FILES` and `REQUIRED`, writes
  it into the zip as LF with mode 755 (the mirror of the CRLF it already
  forces on `.bat`), and `SHIP-README.txt` gains a Linux section: `./run.sh`,
  `--install-menu`, and `python3 install.py`.
- Documentation: the library `?` Help menu gains a "Starting it" note, and
  `OVERVIEW.md` / `OVERVIEW.html` "Running it", `PUBLISHING.md` (requirements,
  install, and §6 rewritten around `run.sh`) and `CHECKLIST.md` follow. Service
  worker cache `cc-shell-v87` → `v88`.
- Verified here: `bash -n run.sh`, `py_compile` on `pack_ship.py` and
  `install.py`, and a real pack — `Files packed: 260`, with `run.sh` at mode
  755 and not one CR byte in it. None of it has been run on a real Linux
  machine.

## Phase 38 — sorting now means what the arrow says (2026-12-08)

- **The complaint, reproduced in the code.** Picking a sort in the library only
  changed the field: the direction stayed whatever it already was, which is
  ascending on a first visit. So "date added" listed the oldest book first, and
  "rating" listed the worst first, with the arrow still showing ↑. Nothing was
  wrong with the SQL: `ORDER BY b.timestamp DESC` on this library returns
  2026-12-08, 2026-12-02, ... as it should, and ASC returns the 2010 imports.
- **Choosing a sort now sets its natural direction**: added, published, size,
  last read and rating open descending (newest / largest first, arrow ↓);
  title, author and series open ascending (A→Z). The arrow still flips any of
  them afterwards, and a URL that carries `order=` wins, so shared links keep
  their direction.
- **A first visit opens on date added, newest first** (`state.sort`/`order`
  were `title`/`asc`), which is the last book added at the top of the grid. A
  saved `library` state in `user/ui-state.json` still wins, as before.
- **A real bug in the merged-library path**: `sort_books()` sorted ratings with
  `reverse=not desc`, so "rating ↑" came back best-first when more than one
  library was active, while one library gave worst-first. It now matches the
  single-library SQL (`reverse=desc`), and the server's own default direction
  includes `rating` with the other descending sorts.
- **Checked against the running app** on port 8766: added ↓ is 2026-12-08 →
  2026-11-05 across pages 1–2 and monotonic over 60 rows; added ↑ starts at the
  2010 imports; rating ↓ is all 10s first, rating ↑ starts at the unrated; title
  is A→Z. `sort_books()` was exercised directly for the merged-library path.
- Help panel unchanged — it documents keys and search syntax, and says nothing
  about sorting. Service worker cache `cc-shell-v88` → `v89` because
  `index.html` changed.

## Phase 39 — the date column now shows the sort it is in (2026-12-08)

- **The complaint.** Sorting ascending and descending "still randomly sorts".
  The order was right both ways: `added` ↓ put *The Law of the Sublime*
  (2026-12-08, id 27618) first and `added` ↑ started at the 2010 imports. What
  was wrong was the evidence on screen — every row's date column printed the
  **publication year** (`yearOf(b.pubdate)`), so a correct date-added list read
  2026, 2014, 2026, 2016 down the page and looked scrambled.
- **The row's date column follows the sort**: the date added ("8 Dec 2026",
  title "date added") while sorted by `added`, the published year otherwise.
  It uses the read-only `dateOf()` that already existed for the detail panel.
- **Same-batch adds keep insertion order.** `SORT_SQL["added"]` broke ties on
  `b.sort` (title), so a bulk import sharing one timestamp came back
  alphabetical. It now ties on `b.id`, so "newest first" is the last book
  added; the appended stable `b.id ASC` is skipped when the sort already ends
  in `b.id`. `sort_books()` does the same for merged libraries with one key,
  `(added_ts, id)`, so the tie-break follows the arrow.
- **Checked live** on port 8765: ↓ first row *The Law of the Sublime* /
  "8 Dec 2026"; ↑ first rows 6 Nov 2010 in id order; sorting by title still
  shows published years. `server.py` compiles.
- Help panel unchanged (it documents keys, not sorts or columns). Service
  worker cache `cc-shell-v89` → `v90` because `index.html` changed.

## Phase 40 — the description shows the book's own formatting (2026-12-08)

- **The complaint.** The detail panel flattened every description to plain
  text, so the separator rules, bold/italic runs, lists and links a record was
  written with disappeared.
- **Cause.** `book_detail()` ran the `comments` field through `html_to_text()`,
  which strips every tag, and `index.html` only ever split the result into
  paragraphs.
- **The fix.** `server.py` now also returns `description_html`, produced by
  `comments_html()` — an `HTMLParser` that keeps the structural tags Calibre
  writes (`p`, `br`, `hr`, lists, `blockquote`, `div`, `span`, emphasis,
  headings, `code`) and unwraps anything else, keeping its text. `<a href>` is
  kept only for `http://`, `https://` and `mailto:` and gets
  `target="_blank" rel="noopener noreferrer"`; script and style bodies, images,
  inline CSS and every event handler are dropped, so pasted markup cannot run
  or reach a local file. Calibre's `<!-- void -->` marker is a comment and
  goes with them. The panel renders that HTML, with `.desc` styles for rules,
  links, lists, quotes and headings; a record with plain text only keeps the
  old paragraph folding. Plain `description` stays in the payload for the
  reader, CSV and search.
- **Checked** with `comments_html()` against three books that carry `<hr>` and
  one that carries links: structure came back intact, and a hostile sample
  (`<script>`, `<img onerror>`, `javascript:` href, `style=`, `onclick=`) lost
  all of it while keeping its words and its `&nbsp;`/`&mdash;` entities.
  `server.py` compiles; CRLF endings and the single-CR check on `index.html`
  are clean.
- Help panel unchanged (it documents search syntax and keys, not the panel).
  Service worker cache `cc-shell-v90` → `v91` because `index.html` changed.

## Phase 41 — merged sorting actually sorted, and real descriptions (2026-12-08)

- **Sorting was haywire in "All libraries" only.** `do_search()` called
  `sort_books(pool, f)` and dropped the result. The `added` and `pubdate`
  branches build a new list (dated first, undated tail) instead of sorting in
  place, so in the merged view nothing was re-ordered at all: the page was
  every library's own first page stacked in library order, which is why books
  from the library being looked at came first and everything else looked
  random. The call is now `pool = sort_books(pool, f)`.
- **A 9999 "date added" no longer pins books to the top.** `myProjects` carries
  Calibre's no-date sentinel in `books.timestamp` (9999/9099), so those 18
  books sat above every real add in date-added order. `SORT_SQL["added"]` now
  starts with a fixed `CASE WHEN substr(b.timestamp,1,10) > today THEN 1` term,
  `book_dict()` cleans `timestamp` like any other date, and `sort_books()` puts
  the undated tail last in **both** directions. They show "—" instead of
  "31 Dec 9999".
- **Descriptions keep their own paragraphs.** Calibre leaves many records as
  loose text with blank lines between paragraphs and hard-wrapped source lines.
  `comments_html()` now opens `<p>` around text that has no block tag of its
  own, splits on blank lines and folds single newlines back into spaces, so the
  panel shows paragraphs rather than one run-on block. Structured records
  (`<p>`, lists, `<hr>`, headings) are untouched.
- **Description links open in their own tab.** The anchor keeps `target="_blank"`
  and the detail panel also opens it with `window.open(..., "_blank",
  "noopener")` and cancels the click, so the library page is never navigated
  away.
- **Checked** live on port 8765: `added` ↓ across all libraries starts
  2026-12-08 (*The Law of the Sublime*), then 2026-12-02, 11-28, 11-12
  (Biographies — a different library, so the merge is really sorted); ↑ starts
  at the 1969 imports; the 18 undated `myProjects` books are the last page in
  both directions; `pubdate` ↓ is 2026-11-18 → 2026-10-05 across libraries.
  *Conspiracy of the Rich* now renders `<p>` paragraphs with its link, and a
  hostile sample still loses `<script>`, `<img onerror>`, `javascript:` hrefs
  and handlers. The preview browser blocks popups, so the new-tab behaviour was
  checked as "anchor has target=_blank and the page did not navigate", not by
  seeing a second tab appear.
- Help panel unchanged (search syntax and keys). Service worker cache
  `cc-shell-v91` → `v92`.

## Phase 42 — real dates for the 9999 books, and the row shows its sort key (2026-12-08)

- **`myProjects` gets its real add dates back.** Seventeen of its books carry
  Calibre's no-date marker in `books.timestamp` (9999/9099), so treating that
  as "no date" pushed them to the bottom. `stored_added()` reads the book
  folder's own modified time — when the book landed in the library — once per
  library, caches it until a rescan, and `added_order()` puts those times into
  the `ORDER BY` as a `CASE b.id …` list, while `book_dict()` uses the same
  value for the row and the detail panel. They now sit at 20–21 Nov and 6 Dec
  2026 where they belong, in both directions and in every library view.
- **No published date no longer floats to the top.** `pubdate` sorted an
  undated record by its raw value, so the empty/`0101`/`9999`/`2031` rows came
  first in "newest first". `_dated_sql()` is the SQL twin of `clean_date()` (a
  four-digit year between 1000 and next year) and sorts the rest last, so the
  order matches the year the row prints.
- **The row's right-hand column shows what the list is sorted by.** It was the
  published year for every sort except date added, so size, rating and last
  read looked random. `rowWhen()` now prints the date added, size on disk
  ("290.4 MB"), rating ("★ 4"), last read, or the published year, each with a
  matching tooltip. Combined with the earlier date-column and merged-sort
  fixes, every sort can be checked from the page itself.
- **Checked** by driving `search_lib()` directly on Default: `added` ↓
  2026-12-08 → 2026-11-05, ↑ from the 2010 imports; `pubdate` ↓ now starts
  2026-11-18 (the 2031 record is last); `size` ↓ 304 MB → 201 MB; `rating` ↓
  all 10s first; `title` and `author` A→Z; `myProjects` ↓ 2026-12-06 → 21 Nov,
  ↑ 20 Nov → 21 Nov after its one 1969 record. In the page, the size sort
  column reads 290.4, 285.8, 272.2, 214.9, 212.1 MB down the first five rows.
- Service worker cache `cc-shell-v92` → `v93`. Help panel unchanged.

## Phase 43 — one percentage for a book, in the reader and in the strip (2026-12-08)

- **The mismatch.** The reader printed a character-weighted percentage
  (`bookPct()` in `js/reader-main.js`: chapters are sized by their character
  counts), but it saved `((chapter - 1) + offset) / total` — a chapter count.
  A book 62% through by characters was stored as 41% by chapters, and that
  stored number is what the "Currently reading" sheet and the "Continue
  reading" strip show. The library rows were also blind to the reader: they
  read Calibre's `last_read_positions.pos_frac`, which only Calibre's own
  viewer writes.
- **The reader now sends what it shows.** `savePosition()` posts `percent`
  (`bookPct() / 100` for an EPUB, `PDF.num / PDF.doc.numPages` for a PDF);
  `save_position()` takes it, clamps it to 0..1 and rounds it to four places,
  keeping the chapter formula only as a fallback for anything that does not
  send one. `finished` follows the same number.
- **The library prefers that number.** `reader.progress_of()` returns the
  stored fraction and its timestamp, and `reading_state(con, ids, lib)` merges
  it with Calibre's `pos_frac`/`epoch`, taking whichever was written last. The
  rows, the detail panel and the reading views now agree with the reader.
- **Checked** with a temporary state file: `save_position(..., percent=0.6234)`
  stored 0.6234 and `progress_of()` returned it with its epoch; saving without
  a percentage still produced the old 0.3167 for chapter 10, offset 0.5 of 30;
  `reading_state()` on Default book 1 preferred the reader's newer value.
  `server.py`, `reader.py` compile and `node --check js/reader-main.js` passes.
  Books already read keep their old chapter-based number until they are opened
  again (the next save corrects it).
- Service worker cache `cc-shell-v93` → `v94` because `js/reader-main.js`
  changed. Help panel unchanged.


## Phase 44 — the sorted list starts at the top again (2026-12-08)

- **The complaint.** Choosing a sort, or flipping its arrow, rebuilt the list
  from the wrong place: the first row was a book from the middle of the
  library and the count could even change, and only a browser reload put it
  right. It read as "the sort does nothing until I refresh".
- **The cause was a race in `index.html`.** `runSearch(true)` empties `#rows`
  before the new request comes back, which makes the 1px infinite-scroll
  sentinel visible. The `IntersectionObserver` then added a page against the
  *old* total (`state.offset += state.limit`, 0 -> 80), aborted the fresh first
  page and asked for `offset=80`. The list left on screen was page two - books
  81 onwards - so it was sorted, but not from the top, and it looked unsorted.
  A reload always started at offset 0, which is why it appeared correct.
- **The fix.** `runSearch()` now carries a generation number and a
  `searchBusy` flag: a response that is not the newest search is dropped
  instead of painted, the busy class is only cleared by the search that owns
  it, and the observer returns early while a search is running or while
  `#rows` has no rows yet. Paging can therefore only extend a rendered list.
- **Checked** by driving the page with a fetch probe: before, a sort change
  issued `offset=0` and then `offset=80` three milliseconds later (abort, stale
  page two, first row "27 May 2026"); after the change the sort issues only
  `?sort=added&order=desc&limit=80&offset=0` and the first row is the newest
  book, 8 Dec 2026 *The Law of the Sublime*.
- Service worker cache `cc-shell-v94` -> `v95` because `index.html` changed.
  Help panel unchanged.

## Phase 45 — the frozen shelves sit square (2026-12-08)

- **Asked for:** no border radius on `#strips.frozen`. The strip panel keeps
  its 12px corners normally; `#strips.frozen` now sets `border-radius:0`, so
  the band pinned to the top of the list meets the edge squarely.
- Service worker cache `cc-shell-v95` -> `v96` because `index.html` changed.
  Help panel unchanged.

## Phase 46 — square shelves, frozen or not (2026-12-08)

- **Asked for:** no border radius on the shelves at all, not only while they
  are frozen. `#strips` loses its `border-radius:12px` and the `border-radius:0`
  added to `#strips.frozen` in Phase 45 is dropped as redundant, so the panel
  is square in both states.
- Service worker cache `cc-shell-v96` -> `v97` because `index.html` changed.
  Help panel unchanged.

## Phase 47 — the shelves sit closer to the edges (2026-12-08)

- **Asked for:** 3px left and right margins on `#strips`, frozen or not.
  `margin:0 10px 10px` -> `margin:0 3px 10px`; `#strips.frozen` sets no
  margin of its own, so the one rule covers both states (the bottom margin and
  the row padding are unchanged).
- Service worker cache `cc-shell-v97` -> `v98` because `index.html` changed.
  Help panel unchanged; `OVERVIEW` unchanged (no behaviour, a spacing tweak).

## Phase 48 — documentation pass for the day (2026-12-08)

- **The Help panel now covers the list, not only the search box.** A new
  "Sorting and the list" block lists the eight sorts, says each opens in its
  own direction and that the arrow flips it, explains that a row's right-hand
  column shows the value being sorted by, that choosing a sort rebuilds the
  list from the top, that the list arrives 80 books at a time as you scroll,
  that **Freeze** pins the shelves, and that query, facets, dates, sort and
  library come back on a reload.
- **`OVERVIEW.md` / `OVERVIEW.html`** gained the paging sentence the sorting
  bullet was missing: 80 books at a time, the next page as you reach the
  bottom.
- **`MASTER_PROMPT.md` §6** records the mechanics a rebuild must keep: the
  sentinel/`IntersectionObserver` paging with its generation number and
  `searchBusy` guard (and why: page two used to replace a fresh first page),
  `DESC_SORTS` and `rowWhen()`, `syncURL()` and `/api/ui`, and the shelf band's
  square, 3px-inset styling with its sticky `.frozen` state.
- Service worker cache `cc-shell-v98` -> `v99` because `index.html` changed
  (the Help panel lives in it). Reader Help overlay unchanged — nothing in it
  moved today.

## Phase 49 — the credit link is a plain new-tab link (2026-12-08)

- **Asked for:** "@hitechpanchal" in "Calibre Crawler is developed by" should
  open in a new tab. All three credit anchors (`index.html` footer,
  `reader.html` footer, the reader's About panel in `js/reader-main.js`) were
  `target="_blank"` but also carried
  `onclick="window.open(this.href,'_blank');return false;"`. When the browser
  refuses the scripted popup, `window.open` returns null and the `return false`
  cancels the link's own default, so nothing opened at all.
- **The fix.** The onclick is gone and the anchors keep
  `target="_blank" rel="noopener noreferrer"`, so the browser itself opens the
  new tab — it also works with Ctrl/Cmd-click and middle-click, and no popup
  permission is involved.
- Service worker cache `cc-shell-v99` -> `v100` because the shell files
  changed. Help panel unchanged.

## Phase 50 - pick the first free port on startup (2026-12-08)

- **Asked for:** the app starts on 8765, but other programs may use that port,
  so it should choose the first free port it finds instead of refusing to run.
- **The fix.** `server.py` no longer refuses to start when 8765 is busy. With
  no `--port`, it starts at the configured port (8765 by default) and walks
  upward through `find_free_port()` until a port nothing is listening on
  turns up, then binds that. An explicit `--port N` is still honoured exactly
  and refused (with the usual `port_report`) when something already holds it,
  so a pinned port keeps its old safety. `--port` now defaults to `None`
  internally; the chosen port is printed when it differs from the base, and
  `open_browser` uses it. `find_free_port()` uses the same exclusive bind as
  `port_in_use()`, so a port in TIME_WAIT or held by another program is
  skipped. Verified live: with 8765 occupied the app came up on 8766 and
  served `/api/state`.
- Service worker cache unchanged (no client asset changed). `OVERVIEW.md`,
  `OVERVIEW.html` and `MASTER_PROMPT.md` describe the new behaviour;
  `pack_ship.py`'s shipped README too.

## Phase 51 - shelf labels as tooltips, plus a cards/list view (2026-12-08)

- **Asked for:** the Favorites / To be read / Continue reading headings do not
  need visible text (show them as tooltips), and an option to show the entries
  as icons or as a list, the list scrollable.
- **The fix.** `stripHead()` no longer prints the label after the caret; the
  name is the caret's tooltip and the count keeps its own tooltip. A new
  `#stripsView` button (☰ List / ▦ Cards) next to Freeze toggles
  `#strips.view-list`, which turns each `.shelfrow` into a 150px scrollable
  block of compact rows. State lives in `state.stripsView`, persisted as
  `crawlerStripsView` and in `/api/ui` (`stripsView`), restored by
  `applyUiLook()`. Help panel gained a Shelves block; OVERVIEW, MASTER_PROMPT
  and BUILD_LOG/CHECKLIST updated. sw cache bumped v100 -> v101 (index.html changed).
- Backup: `backups/index.pre-shelfdisplay.20261208-180857.html`.

## Phase 52 - dedicated Shelves page and label-plus-count headings (2026-12-08)

- **Asked for:** a separate page listing every Favorite / To be read / Continue
  reading book, linked from the top panel, with only three entries per shelf
  on the main library page; and shelf counts shown as `Favorites (n)` instead
  of a bare number.
- **The fix.** `/shelves` now serves `index.html`; the client detects
  `SHELVES_PAGE` and hides the facets, result rows, detail pane and resizer,
  leaving the shelves full-width. The main page renders only the first three
  entries per shelf plus a "See all N →" card linking to `/shelves`; the
  Shelves page renders all of them. A new `Shelves` button in the header
  links to `/shelves`. `loadShelf()` no longer slices to ten, so the full
  continue-reading list is available on the Shelves page. `stripHead()` now
  prints `${label} (${count})` instead of a bare number. Help panel and sw
  cache (v101 -> v102) updated.

## Phase 53 - Shelves page becomes a library view (2026-12-08)

- **Asked for:** the "See all N" page should look like the library, with its own
  aside panel of clickable Favorites / To be read / Continue reading categories
  that open that category's listing; and it should open in a new tab or offer a
  way back to the main library.
- **The fix.** `/shelves` no longer hides the sidebar, rows, detail pane or
  resizer; the shelves strips are hidden instead. The aside is rebuilt as three
  category buttons (with counts); clicking one fetches `/api/books?keys=...`
  and renders that shelf's books as normal library rows. `loadShelves()` /
  `loadShelf()` are awaited before rendering so the first non-empty category
  loads. "See all N →" now opens in a new tab; a new **Library** button in the
  header returns to `/`. Server gained `books_by_keys()` and `/api/books`.
  Help, OVERVIEW and MASTER_PROMPT updated; sw cache bumped v102 -> v103.

## Phase 54 - shelf categories inline on the library page (2026-12-08)

- **Asked for:** the Favorites / To be read / Continue reading categories should
  live on the library page itself instead of a dedicated page.
- **The fix.** Removed the dedicated Shelves page: `/shelves` now redirects to
  `/?shelf=...`. The library sidebar gained a `#shelfcats` block with the three
  categories (counts included); clicking one calls `enterShelfView()`, which
  hides the facets, shows a "Showing … (N)" bar with a "← Back to library"
  button, fetches `/api/books` and renders those books as rows (with
  `state.total`/`state.offset` adjusted so infinite scroll does not append the
  main library). `exitShelfView()` restores the facets and re-runs the last
  search. The "See all N →" cards now trigger the inline view. Help and
  OVERVIEW updated; sw cache stays v103 (index.html already changed this
  cycle).

## Phase 55 - only Continue reading stays on the top strip (2026-12-08)

- **Asked for:** remove the Favorites and To be read strips from the top panel;
  keep only Continue reading.
- **The fix.** `SHELF_ORDER` is now empty, so `renderShelves()` hides
  `#myshelves`; `renderReadingStrip()` still draws `#shelf`. Favorites and To
  be read remain reachable through the sidebar shelf categories and the
  shelf cards' "See all". sw cache bumped v104 -> v105.

## Phase 56 - remove Reading button/modal and top-menu cleanup (2026-12-08)

- Removed the **Reading** top-menu button and the `#reading` modal it opened
  (`openReading`, `closeReading`, `renderReading`, `agoText`, associated CSS/HTML
  and listeners). Continue reading is still available via the shelf strip and
  inline shelf view. sw cache bumped v115 -> v116.

## Phase 57 - responsive Continue reading strip and reading-pill restore (2026-12-08)

- **Asked for:** on a wide monitor the Continue reading strip should show as many
  books as fit, with a trailing "See all" tile whenever there are more books than
  fit; the reading pill's pressed state should survive entering/leaving an
  inline shelf view.
- **The fix.** `readingStripCapacity()` sizes the strip from the viewport width
  (at least one card); `renderReadingStrip()` now shows `capacity - 1` books plus
  a trailing "See all N →" tile when overflowing, or all books when they fit.
  The strip re-renders on window resize. `enterShelfView()`/`exitShelfView()`
  save and restore `state.reading` (and update the reading pill's `aria-pressed`)
  instead of forcing it to false. sw cache bumped v118 -> v120.

## Phase 58 - cleanup: hide empty shelf categories and readable server ordering (2026-12-08)

- **Asked for:** hide `#shelfcats` when all shelf counts are zero; move
  `books_by_keys()` after `unread_ids()` in `server.py` for readability.
- **The fix.** `renderShelfCats()` now hides and clears `#shelfcats` when the
  total of the three shelf counts is zero. `books_by_keys()` was relocated to
  sit after `unread_ids()` (it depends on it). sw cache bumped v120 -> v121.

## Phase 59 - unread removes book from Currently reading (2026-12-08)

- **Reported:** marking a book unread left it in the Continue reading strip
  and shelf view.
- **The fix.** `setUnread()` and `markAllUnread()` now call `loadShelf()`
  (and reload the reading shelf view when active) so `state.readingBooks`
  and the strip stay in sync. sw cache bumped v121 -> v122.

## Phase 60 - unread also clears Continue reading strip (2026-12-08)

- **Reported:** marking a book unread left it in the Continue reading strip.
- **The fix.** `setUnread()` now also calls `/api/reading-now` with
  `op=remove` when the book is in `state.readingBooks`, so the app's own
  reader progress is cleared alongside the Calibre unread mark. sw cache
  bumped v122 -> v123.

## Phase 61 - mark unread available for Continue reading books (2026-12-08)

- **Reported:** a book shown only in the Continue reading strip had no
  "mark unread" control, so unread did nothing.
- **The fix.** The details panel now shows "mark unread" when the book is in
  `state.readingBooks`, even without Calibre progress; `setUnread()` clears
  the strip (Phase 60). sw cache bumped v123 -> v124.

## Phase 62 - remove from continue reading control (2026-12-08)

- **Reported:** an already-unread (or app-reader-only) book still showed in
  the Continue reading strip with no way to remove it.
- **The fix.** Details panel gains a "remove from continue reading" button
  when the book is in `state.readingBooks`; it calls `/api/reading-now`
  `op=remove` and refreshes the strip. sw cache bumped v124 -> v125.

## Phase 63 - fix async click handler for remove control (2026-12-08)

- **Reported:** `await` in the click handler broke all clicks.
- **The fix.** Made the main click listener `async`. sw cache bumped
  v125 -> v126.

## Phase 64 - one remove control for Continue reading books (2026-12-09)

- **Reported:** an unread book in the Continue reading strip showed both
  "restore" and "remove from continue reading".
- **The fix.** Books in the strip now show one "remove" control. Unread books
  outside the strip still show "restore"; books with progress still show
  "mark unread". sw cache bumped v126 -> v127.

## Phase 65 - app theme maker (2026-12-09)

- **Asked for:** a way to change colors and fonts for all elements and save
  the result as an app theme.
- **The feature.** The app theme menu gains **Create theme**. The maker starts
  from any built-in theme, edits the main color tokens (background, panel,
  text, muted text, accent, links, header, buttons, borders), and picks an app
  font and a heading font. It previews live, saves under **Custom**, and can
  edit or delete saved themes. Themes persist in `crawlerCustomThemes` and the
  library section of `/api/ui`. sw cache bumped v127 -> v128.

## Phase 66 - delete returns to the base theme (2026-12-09)

- **The fix.** Deleting a custom theme now applies the built-in theme it was
  based on, not always Light. sw cache bumped v128 -> v129.

## Phase 67 - theme maker colors grouped by app section (2026-12-09)

- **Reported:** the theme maker's flat list of colors made it hard to tell
  which color paints which part of the app.
- **The change.** The maker now shows ten cards - Page, Top bar, Main
  toolbar, Aside, Listing, Book information, Shelves, Footer, Buttons and
  borders, Highlight and links. Each card has a background, a text and a
  muted text color (Footer has two, Highlight has two, Page also has panels
  and menus). New region tokens (`--top-*`, `--bar-*`, `--aside-*`,
  `--list-*`, `--detail-*`, `--shelf-*`, `--foot-*`) are read with the old
  token as the fallback, so the built-in themes and old custom themes keep
  their look. `withRegionDefaults()` fills a region from its old token when
  the saved theme has none. sw cache bumped v129 -> v130.

## Phase 68 - one rule per book information section (2026-12-09)

- **Reported:** the description and series sections showed two separators, one
  above the section and one next to its label.
- **The change.** `.d-sec` keeps only a top margin; the `border-top` divider is
  gone. The line next to the label (`.d-sec-h i`) is now the only separator, in
  both the Description and In this series sections. sw cache bumped v130 ->
  v131.

## Phase 69 - reader theme maker (2026-12-09)

- **Asked for:** the same theme maker on the reading page.
- **The feature.** The reader's Theme panel gains **My themes**: a list of
  saved reader themes, and **New theme…**, **Edit** and **Delete**. The maker
  uses the same named-card layout as the library's: Reading page (paper and
  ink), Top bar, Side panel, Status bar, Buttons and borders, Highlight and
  links. It previews live and saves under `crawlerReaderCustomThemes` and the
  reader section of `/api/ui`, apart from the library's themes. The side panel
  and the status bar read their own tokens (`--r-side-*`, `--r-foot-*`) with
  the app chrome's tokens as the fallback, so a reader theme can paint them
  separately. Page colour overrides still win over a saved theme. sw cache
  bumped v131 -> v132.

## Phase 70 - library custom app themes on the reading page (2026-12-09)

- **Reported:** the reader's UI theme menu has no Custom group, so a theme made
  in the library cannot be picked there.
- **The change.** The reader reads the library's `crawlerCustomThemes` list (the
  browser copy at once, then the `library` section of `/api/ui`) and adds each
  theme to its own list under **Custom**. A generated `customAppThemeCss` style
  maps the library token names to the reader's `--app-*` names one for one, and
  the top bar's part tokens (`--top-*`) paint the reader's top bar. Deleting a
  library theme removes it from the reader too. sw cache bumped v132 -> v133.

## Phase 71 - library theme side panel and footer colours on the reading page (2026-12-09)

- **Asked for:** a library custom theme's side-panel and footer colours should
  also paint the reader's side panel and status bar.
- **The change.** `CUSTOM_APP_ALIASES` in `js/reader-main.js` now maps the
  library's `--aside-*` tokens to the reader's `--r-side-*` tokens and its
  `--foot-*` tokens to `--r-foot-*`. In `reader.html`, the `#side` and `#status`
  rules that read those tokens now also apply under `html[data-apptheme]`, with
  the app chrome's tokens as the fallback, so a built-in theme looks the same
  as before. A reader theme keeps its own values, because its rule is more
  specific. sw cache bumped v133 -> v134.

## Phase 72 - root folder tidy (2026-12-10)

- **Asked for:** the root folder has many files; make it clean and remove what
  is no longer needed.
- **Kept, and why.** Every file the app reads stays: the code, `index.html`,
  `reader.html`, `sw.js`, `offline.html`, `manifest.webmanifest`, the icons,
  `header-text.svg` (the page title mask), `run.sh`, the `.bat` launchers,
  `browser.txt` (the browser the user picked) and the JSON state files.
- **Moved.** The store screenshots (`screenshot_*.png`, `focus_v7.png`,
  `focus_final.png`) went to `Documentation/screenshots/`, and
  `PUBLISHING.md` now gives their paths there. The old
  `reader-state.json.bak-20261129-094901` went to `backups/`.
- **Deleted.** `calib.png` (unused image), `browsers.txt` (a hand list no code
  reads), `run.log` (written again at each start), `__pycache__/` (written
  again at each start), `.reader-cache/` (empty cache, written again on use),
  and these old focus-mode shots: `focus_checkbox.png`, `focus_clean2.png`,
  `focus_red.png`, `focus_v2.png`, `focus_v4.png`, `focus_v5.png`,
  `focus_v6.png`, `focus_vertical.png`. No code change, so the cache name
  stays `cc-shell-v134`.

## Phase 73 - summary notebook (2026-12-10)

- **Asked for:** keep the chapter summaries another AI chat writes, one
  book at a time, and download the whole notebook when the book is done.
- **Where it lives.** A new side-panel tab, `Summary notebook`, after
  Vocabulary. Each book keeps its own notebook in `user/reader-state.json`
  under `summary`: an `overview` text and a `chapters` list.
- **Adding one.** `+ Chapter` opens a paste box and a chapter picker
  filled from the book's contents, so a summary lands in book order. The
  same dialog edits an existing summary; each block can be edited or
  deleted.
- **One per chapter.** A chapter holds one block. Saving a second summary
  for a chapter asks first, then replaces the old text in the block that
  is already there. Old data with two blocks for one chapter is cut to the
  one saved last.
- **Whole book.** `Edit` under `Whole book` writes the short overall
  summary that the download puts first.
- **Download.** `Markdown` calls `/api/reader/export?fmt=summary` and saves
  `<book> - summary.md`: book and author, `## Whole book`, then
  `## Chapter summaries` in chapter order.
- **No AI call.** The app stores text only; the summary still comes from
  the chat the reader uses, so nothing leaves the machine. sw cache bumped
  v134 -> v135.

## Phase 74 - notebook from the library (2026-12-10)

- **Asked for:** reach a book's summary notebook from the library book
  card, so books the reader cannot open still get notes.
- **Buttons.** Every library row now has a `Summary` button, and the book
  details panel has `Summary notebook`. Both open `/notebook?key=...` in a
  new tab.
- **One page, no reading file.** `notebook.html` is a small page of its
  own: whole-book summary first, then one block per chapter, with the same
  add, edit, delete, replace question and `Markdown` download as the
  reader panel.
- **Data.** `GET /api/reader/notebook?key=...` returns the book title,
  authors, the contents list when the file can be opened, and the saved
  summary. Without a usable file the contents list is empty and the dialog
  asks for a chapter number and an optional title instead.
- **Where it writes.** The same `summary` entry in `user/reader-state.json`,
  so a notebook looks the same in the reader and in the library.
- **Cache.** sw cache bumped v135 -> v137, with `/notebook` in the shell
  list.

## Phase 75 - summary as formatted text (2026-12-10)

- **Asked for:** show the Markdown in a pasted summary as formatting in the
  library notebook, keep HTML tags the model already wrote, and add an HTML
  view and download in the reader.
- **One renderer.** `reader.md_to_html` turns headings, bold, italics, code,
  lists, quotes, rules and http links into tags. A small safe list of HTML
  tags passes through as tags, and Markdown inside them still converts.
  Everything else is escaped, so a script or an `onerror` can never run.
- **Library page.** `GET /api/reader/notebook` now also returns
  `overview_html` and one `html` field per block, so the page shows the
  formatted text and keeps the plain text for editing.
- **Reader links.** The Summary tab has `Markdown`, `HTML` and `View`.
  `View` opens `/api/reader/export?fmt=summary-html&inline=1` in a new tab;
  the same file without `inline=1` downloads as `<book> - summary.html`.
- **Cache.** sw cache bumped v137 -> v138.

## Phase 76 - translate the page in view (2026-12-10)

- **Asked for:** translate the page shown in the browser, not the whole
  chapter, and not the toolbar or the side panel.
- **Only the page.** The `文A` button reads the caret at the top-left and
  the bottom-right of the reading pane, takes the range between them, and
  joins its text with a line break between blocks. Only that text goes to
  Google, so the panel and the toolbar are never part of it.
- **In place.** `#pagetrans` covers the reading pane at the same place and
  size, in the reading colours. It holds a language picker, a Google link
  and `Show original`. Escape, a page turn, a scroll or a resize closes it.
- **Server.** `POST /api/reader/translate` takes `{text, lang}`, so a whole
  page fits without a very long URL. The public Google endpoint is the same
  one the selection translation uses; the text limit is now 4000 characters.
- **No saved page.** A page has no stable identity: its text moves when the
  font or the window changes. The answer is kept in memory only.
- **Cache.** sw cache bumped v138 -> v139.

## Phase 77 - side panel text follows its theme (2026-12-10)

- **Asked for:** a library theme's side panel text colour, not only its
  background.
- **Cause.** `aside` painted `background:var(--panel)` but set no `color`,
  so the panel took the reading page's ink. The theme's `--aside-text`
  reached only the rows that set their own colour.
- **Fix.** `aside` now sets `color:var(--text)`. The side panel already
  maps `--text` to `--r-side-text`, which `--aside-text` fills for a
  library custom theme, so background and text now come from one theme.
- **Cache.** sw cache bumped v139 -> v140.

## Phase 78 - the translation keeps the page's shape (2026-12-10)

- **Asked for:** the page translation was one plain paragraph, and it stopped
  at the page it was started on.
- **Blocks.** `pageBlocks()` clips the page the same way the old text reader
  did, then takes each paragraph, heading, list item, quote, table cell and
  caption in reading order (an outer block wins over a paragraph inside it).
  A page with no blocks falls back to its whole text as one paragraph.
- **Probes.** The band covers the page, so the two caret probes landed in the
  translation ("No text in view."). `pageRange()` hides the band for the
  probes and shows it again. If a probe still misses, `pageRangeFromRects()`
  takes the text boxes inside the clip instead, so a blank foot or a turn in
  flight cannot empty the page.
- **One request per block.** `ptOne()` sends each block to the same
  `/api/reader/translate`, four at a time, and keeps every answer for the
  session. A block over 3800 characters is split on a space and the parts are
  joined, because the server's limit is 4000. `renderPageTrans()` rebuilds the
  tags, and list items go under their own `ul` or `ol`.
- **It follows the page.** The band has Prev and Next, which call the reader's
  own `step()`. A scroll of the reading pane, a key turn, a band turn or a
  chapter change waits 650 ms for the sheet to settle, then translates the
  page it stopped on. `goPage()` also calls it, so a key turn, the band and
  the wheel all keep the translation moving. A counter drops a slow answer
  when a newer page already has the floor. `Show original` and Esc stop the
  mode.
- **Styles.** `#pagetrans .pt-body` no longer keeps the source's line breaks
  (`white-space: pre-wrap` went to `normal`) and now spaces headings, lists and
  quotes like the chapter does.
- **Cache.** sw cache bumped v140 -> v141.

## Phase 79 - the side panel shows the summary as formatted text (2026-12-10)

- **Asked for:** the summary in the reader's side panel should look like the
  library notebook page, through the same renderer.
- **Same HTML.** The panel asked `/api/reader/notebook`, the endpoint the
  notebook page uses, and painted `overview_html` and each chapter's `html`
  from `reader.md_to_html`. It paints the plain text first, so the panel is
  never empty, then swaps in the HTML.
- **Kept until a change.** `sumSignature()` covers the text, the chapter and
  the update time. A matching signature repaints the kept answer without a
  request; an edit or a save changes it and asks again. A request that lands
  after a newer save is dropped.
- **Styles.** `.sumtext` dropped `white-space: pre-wrap` and now spaces
  headings, lists, quotes, code and rules at the panel's size. The panel keeps
  its own scroll height of 220 px.
- **Cache.** sw cache bumped v141 -> v142.

## Phase 80 - a summary delete asks first (2026-12-10)

- **Asked for:** one wrong click on a summary's delete must not lose pasted
  text, in the reader and on the notebook page.
- **The question.** Both handlers now name the chapter and say the delete
  cannot be undone: "Delete the summary of Respect? This cannot be undone."
  Cancel does nothing; only OK sends `chapter-delete`. The wording follows
  the reader's other asks (a theme, a replaced summary), so there is one
  habit and one look.
- **Cache.** sw cache bumped v142 -> v143.

## Phase 81 - the notebook finds a chapter (2026-12-10)

- **Asked for:** a search box on the summary notebook, to find a chapter in a
  long book, and a result that opens that chapter in the reader.
- **The box.** `#find` sits in the "Chapter summaries" head. Typing filters
  the summary cards by chapter title or summary text, and the count stays at
  the total. With no match the list says which word found nothing.
- **Whole book.** The contents list the notebook already receives is searched
  too, so a chapter with no summary yet can still be found. Matches show in
  "Chapters in this book" as rows that open `/reader?key=…&c=<chapter>` in a
  new tab.
- **Keys.** Enter opens the first chapter found, Esc clears the box, and a
  card's own `open ↗` link goes to its chapter.
- **Cache.** sw cache bumped v143 -> v144.

## Phase 82 - highlights land on their words; the translation looks like the page (2026-12-10)

- **Highlights.** The `open` button on a highlight used to scroll 120 ms
  after the chapter was asked for. The chapter paints later than that, so the
  mark often did not exist yet and nothing moved. `jumpToAnn()` now waits for
  the mark (up to 3 s), turns to the page that holds it in a spread, or
  scrolls it into the pane in a scroll layout, then places the card beside the
  words where they now sit.
- **The translation's type.** Each block keeps the page's own type: the live
  block the range touches supplies font, size, weight, line-height, spacing,
  alignment, indent, margins, colour and left border, and the block also
  carries the book's class. The band takes the page's body classes, and the
  fallback rules are wrapped in `:where()` so a book's own CSS always wins.
  A block whose visible text is empty is paired with its live block by its
  words.
- **Navigation.** The band lost its Prev and Next buttons. The reader's own
  page turns now work through it: the keys on the document, a wheel that
  scrolls a long translation and turns the page at its end, and a click in the
  outer 12% of the pane turns the page. `goPage` also tells the band a turn
  happened, so the new page is translated.
- **Cache.** sw cache bumped v144 -> v145.

## Phase 83 - the page turns in the translation; every setting reaches it (2026-12-11)

- **No text after a turn.** `pageClip()` cut the visible box at the sheet's
  own border box. In a paged chapter the next pages are columns that overflow
  that box to the right, so after the first turn the box was off screen, the
  clip was empty and the band said "No text in view". The pane is the
  boundary now, and only the top and foot come from the sheet.
- **Space and the keys.** The band takes the keyboard when it opens, so a
  key press no longer lands on the button that opened it. Space turns the
  page from the band, and it goes back to the band after a language pick.
- **Every setting.** The band copies the sheet's font, size, weight, line
  height, letter spacing, colour and margins on each draw, and a changed
  setting draws the page again. The text is cached, so no extra network call.
- **One button less.** The band's own Google button is gone. The reader's
  selection panel keeps its Google Translate link.
- **Cache.** sw cache bumped v145 -> v146.

## Phase 84 - a fold's words blink in the fold's colour (2026-12-11)

- **The blink.** Go on a fold lit its words in one fixed teal, whichever
  colour the fold had. The colour now comes to the page as `--foldflash`,
  set from the fold's own colour, and the highlight rule uses it. In the dark
  theme the colour is mixed at 72% so the words stay readable.
- **Help.** A short Folds note names `B`, the colour menu and the blink.
- **Cache.** sw cache bumped v146 -> v147.

## Phase 85 - the translation keeps the page layout and the selection menu (2026-12-11)

- **The page layout.** The band copies the page's column count and column
  gap with the rest of the type, so one, two or three pages abreast read
  the same in the translation as in the book, and a spread uses the whole
  pane. A changed column count redraws it with no new network call.
- **The selection menu.** A selection inside the translation opens the same
  bar as a selection in the book, with card, define, listen, translate and
  copy. The highlight colours and the note are left out: the band shows
  translated words, which are not the book's text, so a mark would point
  at words the book does not have. Double-click lookup works there too.
- **Help.** The Translate note names the kept columns and the bar.
- **Cache.** sw cache bumped v147 -> v148.

## Phase 86 - the same selection menu in the translation (2026-12-11)

- **The full bar.** A selection in the translated page now opens the same
  bar as a selection in the book: the four colours, the picker, the note,
  card, define, listen, translate and copy.
- **Where the mark lands.** The band keeps the page block each translated
  block came from, and each rendered block carries it. A highlight or a
  note maps the selection to the same place in that block, by proportion,
  so the book carries a real mark. A translation has no word-for-word
  match, so the marked English words are the ones at that place.
- **Help.** The Translate note says the bar is the same and where a mark
  lands.
- **Cache.** sw cache bumped v148 -> v149.

## Phase 87 - a highlight's words blink too (2026-12-11)

- **One blink for two marks.** `flashFold()` built its own timer. The
  blink now lives in `blinkRange(range, colour)`, and both the fold's Go
  and a highlight use it.
- **When a highlight blinks.** Opening a highlight from the Highlights
  panel (`jumpToAnn()`) or clicking its words in the page blinks the
  marked words for ten seconds, like a fold.
- **Its own colour.** The preset colours map to the same hex the bar's
  dots show, and a picked colour is used as it is, so the blink matches
  the highlight.
- **Help.** The Folds note says a highlight blinks in its own colour.
- **Cache.** sw cache bumped v149 -> v150.

## Phase 88 - the vocabulary panel buttons line up (2026-12-11)

- **One height.** Every heading button and export link in the Vocabulary
  panel is 28 px high, so a row of controls reads as one row.
- **No split labels.** A heading button keeps its text on one line, so
  `+ All` no longer breaks into two lines and grows tall.
- **The master heading.** Its name is long, so the name takes the first
  row and `+ All` / `Review` take the second; the drawer caret sits with
  the name.
- **Cache.** sw cache bumped v150 -> v151.

## Phase 89 - a card starts with the selected text as its answer (2026-12-11)

- **The selected text goes on the back.** A card made from a selection used
  to put the words on the front, as a question. Now they are the answer,
  and the box asks the reader to write the question.
- **A choice in the dialog.** Two radio buttons sit above the box: the text
  is the answer (back, the default) or the text is the question (front).
  The box label follows the choice, so the reader always knows what to
  write there.
- **Same card, either side.** Both choices build one card through
  `saveCard()`, so a card keeps its chapter and title.
- **Help.** The Flashcards note says where the selected text lands.
- **Cache.** sw cache bumped v151 -> v152.

## Phase 90 - the packer carries every page, and the day is backed up (2026-12-11)

- **Two files were missing from a shipment.** `server.py` also serves
  `notebook.html` and `header-text.svg`, and neither the packer nor the
  installer copied them. A ported copy lost the summary notebook page and
  the header wordmark.
- **Fixed in both places.** `pack_ship.py` and `install.py` now list both
  files in their include and required sets, so a missing one stops the
  build instead of shipping a broken copy.
- **Checked for real.** The packer wrote 263 files, 4.0 MB. The zip was
  unpacked in a temp folder and its own `server.py` answered 200 for the
  library page, the reader, the notebook, the wordmark, the manifest and
  the reader script. The temp copy was then deleted.
- **Day backup.** The full-day zip in `backups/` holds
  the whole app folder: 310 files, 16.7 MB, with `user/` state,
  `Documentation/`, `myResources/` and `tools/`. The previous backups and
  `__pycache__` are the only things left out.
- **Publishing guide.** `PUBLISHING.md` gives the new count (263), names
  the notebook page and the wordmark, and says `LICENSE` now ships.
- **Cache.** No app change, so `sw.js` stays at v152.

## Phase 91 - an app window, ungoogled Chromium, and one page about browsers (2026-12-11)

- **The browser list grew.** `choose-browser.bat` now lists Google Chrome,
  Google Chrome as an app window, Edge, Brave, ungoogled Chromium, ungoogled
  Chromium as an app window, Firefox, the Windows default browser and an
  "other path" entry. Ungoogled Chromium is found in the two folders its
  Windows builds use.
- **Two entries open an app window.** They save their switches in
  `browser-flags.txt` beside `browser.txt`, with `$URL` where the address
  goes: `--app`, an own profile in `profile\`, `--no-first-run`,
  `--no-default-browser-check`, `--disable-extensions`, `--disable-sync` and
  `--disable-features=Translate,MediaRouter,OptimizationHints`.
- **`open_browser()` reads the switches.** `server.py` now also reads
  `PREVIEW_BROWSER_FLAGS` and starts the browser with one command line, so a
  quoted profile path survives. With no switches it behaves as before.
- **One bug, found by a test.** The `$URL` swap in `open-browser.bat` lost its
  closing `%`, so the whole line was passed as text. Fixed and re-tested: a
  stand-in browser received `--app=<url>` and the quoted `--user-data-dir`.
- **One line to change.** The app-window switches live in the `:ob_appmode`
  label of `open-browser.bat`. The profile folder is `profile\` beside
  `CC.bat`, and the new `.gitignore` keeps it, `browser.txt` and
  `browser-flags.txt` out of git.
- **Cache.** No app change, so `sw.js` stays at v152.

## Phase 92 - folds travel with the book, five ideas in (2026-12-12)

- **The fold bug is fixed.** The rabbit-ear list lived only in one browser, so
  another browser, or a cleared profile, opened the same book with no folds.
  `reader.py` now keeps `folds` in the book record with the highlights and
  notes, `POST /api/reader/folds` takes the list, and the reader sends it after
  every change and reads it back on open.
- **Undo.** A deleted highlight, note, card or word shows Undo in the toast
  for ten seconds and comes back with the same id.
- **Loading banner.** `startup_banner()` and a line per library in
  `counts_for()`. Seen against the real 14 libraries.
- **Translation cache.** A translated block is kept per book, chapter and
  language in localStorage, 400 entries at most.
- **Summary EPUB.** A new EPUB button in the Summary panel; `reader.py` writes
  the whole notebook as an EPUB 3 with the book's title and authors.
- **Backup first.** `tools/backup_now.py` wrote
  `backups/ideas-20261212-0943.zip` (314 files) before the first change.
- **The list.** `NEXT_IDEAS.md` has the new idea 7 (the summary EPUB), ideas 1,
  2, 4 and 7 marked done, and every number and cross-reference moved by one.
  `IMPLEMENTED.md` is the record of this run.
- **Cache.** `sw.js` is at `cc-shell-v156`.

## Phase 93 - folds merge by id, so two browsers cannot wipe each other (2026-12-12)

- **The hole.** `POST /api/reader/folds` replaced the whole list with what one
  browser sent. Two browsers on one book, each with its own copy, overwrote
  each other: the last to save won and the other's folds went.
- **Merge on the server.** `save_folds()` keeps the folds already in the book
  record, adds or changes the folds it is given by their `id`, and drops the
  ids named in `remove` (the route passes `payload["remove"]`). `_clean_fold()`
  is the one place a fold is checked, and an id of 0 or less is refused. The
  list stays sorted by `created` and stays capped at `MAX_FOLDS`.
- **Only the change goes up.** `saveFolds()` takes the folds this browser just
  made or recoloured and the ids it unfolded; `pushFolds()` buffers both for
  half a second and sends them together. A stale full list can no longer put
  back a corner the other browser removed; an old client that still sends a
  full list now merges instead of wiping.
- **Checked with two clients** through the real route on a temp state file:
  A folds, B folds, both stay; B recolours its fold and A's colour is kept; A
  unfolds and B's fold stays; a bad id in `remove` is ignored; the cap keeps
  the newest 500. `sw.js` is at `cc-shell-v157`.

## Phase 94 - the page translation keeps the page (2026-12-12)

- **The bug.** The translation band built itself from the text of the blocks
  only, so a page with pictures came back as words: every image, table rule
  and divider between the blocks was gone.
- **The page is cloned, not rebuilt.** `pageBlocks()` now keeps the clone of
  the page in view (`ptFrag`), `renderPageTrans()` puts that clone in the
  band, and `ptSetText()` gives the first text node of each block the new
  words and empties the rest. Pictures, links, emphasis, line breaks, tables
  and the space between blocks stay where the book put them, and only the
  words change.
- **The book's CSS reaches the band.** `ptApplyCss()` copies the chapter and
  book CSS, which is written for `#page`, with `#page` changed to `#ptbody`,
  so a picture keeps its size, a table its borders and a heading its place.
  A block still carries the computed style of the live block, as before.
- **Seen in the browser** on *Numerology* (12 pictures in chapter 7, a 10-row
  table in chapter 5): the diagram is shown above the translated heading, the
  table keeps its rows and cells and their words are translated, a page turn
  redraws the band, and closing and reopening it draws again. A highlight
  made in the band still maps back to the book block.
- **Cache.** `sw.js` is at `cc-shell-v158`.

## Phase 95 - the emphasis and the link keep their words (2026-12-12)

- **The bug.** The words of a block all went into its first text place, so a
  bold word, an italic word or a link lost its place: the emphasis stayed on
  a word at the start and the rest of the sentence came after it.
- **The inline parts go to Google inside markers.** `ptPlan()` finds the
  outermost inline part of each text place (a bold, an italic, a link, a
  span) and builds the same words with every part inside `<xN>...</xN>`.
  Google keeps those markers and puts them around the words that belong to
  the part; a test of the real endpoint kept them in place.
- **The answer says where the words go.** `ptFill()` takes the words between
  each marker pair and gives them to that part alone, so the italic holds the
  translation of the italic word. The words outside the markers go to the
  plain runs between them.
- **No marker, no harm.** A block over 3700 characters, or an answer that
  lost or moved a marker, falls back to `ptSpread()`, which shares the words
  by the length of the parts and keeps every part in order. Marker text is
  removed from the page in both paths.
- **Space between parts.** A part keeps the leading and trailing space of the
  words it replaced, so two parts never run one word into the next.
- **Seen in the browser** on *Numerology*: the italic around *kshatriya* now
  reads the Hindi word for *kshatriya*, in the middle of the sentence where
  the book put it; the paragraph above it keeps its space and its line
  breaks, no marker text shows, and the console has no error.
- **Cache.** `sw.js` is at `cc-shell-v162`.

## Phase 96 - a footnote link in the translation works (2026-12-13)

- **The bug.** The reader turned a book link into its own panel only for a
  link in the page or in the link panel. The band holds a copy of the page, so
  a footnote link in it fell through to the browser, which had nothing to jump
  to: the click did nothing.
- **The fix.** The click handler now also takes `#ptbody a[href^='#c']`, so a
  footnote in the band opens the same chapter panel as the same link in the
  page. Nothing else changed.
- **Seen in the browser** on *Numerology*, chapter 24 (Footnotes), translation
  on: clicking the "1" and then the "2" link in the band opened the panel with
  the Introduction chapter, the address stayed the same, and the translated
  band stayed in place behind the panel.
- **Cache.** `sw.js` is at `cc-shell-v163`.

## Phase 97 - a web link opens in a new tab (2026-12-13)

- **The bug.** A web link in the book took the reader tab away from the book.
  The page, the reading place and the translation band were gone.
- **The fix.** The click handler now looks at every link in the page, in the
  link panel and in the translation band. A link that starts with `http:`,
  `https:`, `mailto:` or `//` opens with `window.open(href, "_blank",
  "noopener,noreferrer")`, and the reader stays on its page. A book link
  (`#c...`) still opens the chapter panel as before.
- **Seen in the browser** on *Numerology*, chapter 24: a web link put in the
  page and in the translation band asked for a new tab (`_blank`), and a
  `mailto:` link did the same. A book link still opened the chapter panel, and
  the reader address did not change.
- **Cache.** `sw.js` is at `cc-shell-v164`.

## Phase 98 - Moon+ Reader highlights come in by text file (2026-12-14)

- **The ask.** The reader already showed the Moon+ reading place file, but the
  highlights stayed in Moon+.
- **The import.** `moon_import.py` reads the plain-text notes export from
  Moon+ Reader Pro (`myfile.txt`), matches each quote to the chapter whose text
  holds it, and saves it as a highlight of that book. It takes the book key, or
  a library folder and a Calibre book id. A quote already there is skipped, so
  the tool is safe to run again.
- **The place on the page.** The export has no page numbers. A highlight
  arrives with its words and no node paths, so `anchorLooseHighlights()` in
  `js/reader-main.js` finds the words on the page the first time the chapter is
  drawn, and saves the places through the annotation update route, which now
  takes `start` and `end`.
- **Seen in the browser** on *Three Blind Mice and Other Stories*, chapter 5
  (Fiction 1360): the three highlights from `myfile.txt` showed in the page and
  in the Marks panel, they stayed after a reload, and "open" put the quote card
  beside the words.
- **Cache.** `sw.js` is at `cc-shell-v165`.

## Phase 99 - Moon+ Reader bookmarks become folds (2026-12-14)

- **The ask.** The reading place from Moon+ came in already. The bookmarks
  stayed in Moon+.
- **The records.** The `.an` file in `Dropbox/Apps/Books/.Moon+/Cache` is
  zlib-compressed text. Each record gives ten fields on their own lines, then
  the words of the mark, then three zeros, and a `#` ends it. A highlight
  holds the length of its words in the `length` field; a bookmark holds a
  negative number there (`-65536` in the one seen). A removed record has id
  `0` and ends with `*DELETED*`, so it is skipped.
- **The import.** `moon_import.py` takes `--annotations <file.an>`, reads the
  bookmarks, finds the chapter that holds the words of the page snippet (the
  snippet is cut with a `(48/243)` page mark in front and an ellipsis at the
  end, and the search drops the last word when a word is cut), and saves a fold
  for it with the snippet as its preview. A bookmark already in the book is
  skipped, so the tool is safe to run again.
- **The corner on the page.** A fold needs a place in the markup, which only a
  browser has. `anchorLooseFolds()` in `js/reader-main.js` finds the words of
  the preview on the page the first time the chapter is drawn, and saves the
  anchor through the folds route. No vertical hint is stored: the words alone
  place the corner.
- **Seen in the browser** on *Three Blind Mice and Other Stories*, chapter 5
  (Fiction 1360): the fold showed in the Folds panel ("#1 Fold", with the
  preview), "Go" put the page on the bookmarked words, the corner painted as
  folded there, and both stayed after a reload.
- **Where it sits.** The words our page puts at the place match the Moon+
  character offset within 8 characters (Moon+ 63279, ours 63271).
- **Cache.** `sw.js` is at `cc-shell-v167`.

## Phase 100 - one click for the Moon+ sync (2026-12-14)

- **The ask.** A file to run instead of typing the import command.
- **The file.** `Moon-Sync.bat` runs `moon_import.py` for *Three Blind Mice and
  Other Stories* with both Moon+ files (`myfile.txt` for the highlights and the
  `.an` file for the bookmarks). It looks for Python first, keeps the window
  open, and says what is missing when the Dropbox folder or a file is not
  there. A mark already in the reader is skipped, so a second run changes
  nothing.
- **Seen on this computer.** Run from the folder, it printed
  `added 0, already there 3, not found 0` and `added 0 fold(s), already there
  1, not found 0`, and stopped for a key press.

## Phase 101 - Moon+ sync runs from CC.bat, shorter fold text (2026-12-15)

- **The ask.** The Moon+ import did not run by itself. Put the sync in
  `CC.bat`, and make a fold entry show 10 to 15 words.
- **Sync on start.** `CC.bat` calls `Moon-Sync.bat --quiet` before it starts
  the server. The quiet run prints the same lines but does not pause. It
  reuses the Python that `CC.bat` found. A sync problem does not stop the
  reader from opening.
- **Shorter fold text.** `moon_import.py` keeps the first 12 words of the
  bookmark page as the fold preview (`FOLD_PREVIEW_WORDS`). The browser's own
  fold entry and the live words in the panel also show 12 words now.
- **Same place, new bookmark id.** Moon+ gave the bookmark a new id (1798)
  for the same words. The import matches a fold by its first 6 words, so the
  old fold 1796 was replaced, not doubled.
- **Seen in the browser.** The Folds panel showed only 7 words because one text
  node ends at the first sentence. `anchorWords()` now reads on through the
  page, and the entry shows 12 words.
- **Simpler code.** `anchorLooseFolds()` is no longer `async`, and
  `Moon-Sync.bat` uses the `PY` from `CC.bat` when there is one.
- **Seen on this computer.** The quiet run printed `added 0, already there 3`
  and `added 1 fold(s)`, then `added 0 fold(s), already there 1` on the second
  run. The book record holds one fold with a 12-word preview.
- **Cache.** `sw.js` is at `cc-shell-v169`.

## Phase 102 - bookmark page in percent form (2026-12-15)

- **The report.** A new Moon+ bookmark at "He hummed cheerfully" (about 30%
  of the book) did not arrive.
- **The cause.** This device writes the page as "(30.5%)", not "(73/243)".
  `_bookmark_words()` removed only the slash form, so the words still began
  with "(30.5%)" and were not found in the book.
- **The fix.** `_bookmark_words()` now removes both forms.
- **Seen.** The quiet sync printed `added 1 fold(s)`. The Folds panel lists
  `#2 Fold · 30% of the book` with the words "He hummed cheerfully...".
  "Go" lands on the page with those words and the corner paints as folded.
  The fold has an anchor in the book record.

## Phase 103 - option to force Dropbox sync on start (2026-12-15)

- **The ask.** An option that makes Dropbox fetch the Moon+ app folder when
  the reader starts.
- **Why a restart.** Windows Dropbox has no command that forces a sync. A
  restart makes the desktop app check the server at once.
- **The option.** The file `dropbox-force.txt` turns it on. `Moon-Sync.bat`
  then passes `--dropbox` and `--moon-dir`, so every start from `CC.bat`
  restarts Dropbox first. Delete the file to turn the option off.
- **The wait.** `force_dropbox_sync()` in `moon_import.py` stops Dropbox,
  starts it again, and waits until a Moon+ file changes or 20 seconds pass.
  The import then runs on the files on disk.
- **Seen on this computer.** A quiet run printed
  `Restarting Dropbox to check for new Moon+ marks...`, then
  `No Moon+ file changed in 20 seconds.`, then the usual
  `added 0 fold(s), already there 1`. Dropbox was running again after it.

## Phase 104 - sync every book in the Moon+ folder (2026-12-15)

- **The ask.** No more editing KEY and BOOK in `Moon-Sync.bat` for each
  book. Sync should find the `.an` file that belongs to each book.
- **How a book is found.** Moon+ names an `.an` file after the book file
  (`Name - Author.epub.an`), and Calibre keeps that name in `data.name`.
  `library_index()` reads every library in `config.json` and maps the file
  name and title to `(library, book id)`. `book_for_an()` does the match.
  `myfile.txt` is matched by the book title in its first line.
- **Highlights from `.an` too.** The `.an` file holds highlights as well as
  bookmarks. `parse_annotations()` now returns both kinds. So a book with no
  text export still gets its highlights. `myfile.txt` still adds notes.
- **One code path.** `--all --moon-dir <folder>` runs `sync_book()` for each
  matched book. A book already up to date is not opened. The old `--key`,
  `--file` and `--annotations` form still works.
- **The batch file.** `Moon-Sync.bat` now runs `--all`; KEY and BOOK are gone.
- **Seen on this computer.** The quiet run printed `b0c11b:1360: already up to
  date`. A test `.an` for *Mightier Than the Sword* matched book
  `b0c11b:11`, opened its EPUB, and reported its test bookmark as not found.
  A test copy with one new bookmark printed `would add 1 fold(s)`.

## Phase 105 - a note in the reader when the Moon+ sync adds marks (2026-12-15)

- **The ask.** Show a short note in the reader when `CC.bat` brings in new
  Moon+ highlights or bookmarks. Show nothing when there is nothing new.
- **What the sync leaves.** When a sync adds marks, `sync_book()` in
  `moon_import.py` calls `reader.set_moon_note(key, folds, highlights)`. The
  note is stored in the book record under `moon_sync`.
- **What the reader shows.** On opening the book, `showMoonSyncNote()` in
  `js/reader-main.js` reads `st.moon_sync` and shows a toast, for example
  `Moon+ sync: 1 new fold`. Then it clears the note with
  `POST /api/reader/moon-sync`, so the note shows once.
- **Seen in the browser.** A test sync added one fold and left
  `{folds: 1}`. The reader showed `Moon+ sync: 1 new fold` and the note
  cleared. A reload with no note showed no toast. The test fold was removed
  and the state was put back.
- **Cache.** `sw.js` is at `cc-shell-v170`.

## Phase 106 - a clear line when Dropbox is not installed (2026-12-15)

- **The ask.** If Dropbox is not installed, do not stop the sync. Say
  "No drop box installed, Install to sync with Moon Reader" and go on.
- **The change.** `force_dropbox_sync()` in `moon_import.py` prints that
  line when it finds no `Dropbox.exe`, then returns. The import runs on the
  files on disk as before.
- **Why a restart when Dropbox is open.** Windows Dropbox has no command that
  asks it to check the server now. A restart makes it check at once. Without
  the restart, Dropbox checks on its own schedule and may be late.
- **Seen.** A test with `_dropbox_exe` returning None printed the line and
  returned False.

## Phase 107 - the Moon+ saved place opens in the reader (2026-12-15)

- **The ask.** Open each book near the place Moon+ Reader left it, save that
  place as the book's last position with words, and make the Continue reading
  percentage match.
- **Where the place comes from.** `parse_position()` in `moon_import.py` reads
  the last line of the `.po` file (`<time>*<chapter>@<n>#<offset>:<percent>%`).
  It takes the offset and looks for the `.an` bookmark or highlight with the
  same offset, which now keeps its `offset` field. The words of that mark are
  found in our chapter text with `find_words()`.
- **What is saved.** `reader.set_moon_position()` writes `last` with the
  chapter, the fraction of the chapter and the first 12 `words` of the place.
  It also writes `progress.percent` as the whole-book share, using the same
  chapter sizes as `bookPct()` in the reader, so Continue reading agrees with
  the page. A marker in `moon_pos` remembers the `.po` file stamp, so the
  same place is not imported again on every launch.
- **How the reader opens there.** `openChapter()` in `js/reader-main.js` turns
  the saved `words` into an anchor with `anchorAtWords()` and restores the
  page on them, so a change of font or columns does not move the place.
- **Seen.** The sync printed `saved place chapter 5 (1 Three Blind Mice) at
  84.9%, 30% of the book: He hummed cheerfully...`. The state has `offset
  0.849`, `words`, `progress.percent 0.2994`, and a second run printed
  `already up to date`. The running test server read the new `last` and
  `progress` from the state file.
- **Cache.** `sw.js` is at `cc-shell-v171`.

## Phase 108 - write our place back to Moon+ on close (2026-12-15)

- **The ask.** When a book closes in our reader, write our place into the
  Moon+ files in Dropbox, so Moon+ Reader resumes there. Back up first and
  keep the Moon+ format safe.
- **What is written.** `write_place()` in `moon_import.py` changes only one
  line of the book's `.po` file in the Moon+ `Cache` folder:
  `<book stamp>*<chapter>@<generation>#<offset>:<percent>%`. The book stamp
  and the generation stay the same. The old file is copied to
  `calibre-crawler/backups/moon-plus/` before the change, and the new file is
  written to a temp name and then swapped in. The newest 20 backups are kept.
- **How the offset is safe.** Moon+ counts chapter offsets differently from
  our chapter text by a fixed amount for each generation. `write_place()`
  reads the book's `.an` marks of the same chapter and generation, finds
  their words in our text, and learns that amount from the nearest mark. If
  the `.po` format is unknown or no mark can measure the offset, nothing is
  written.
- **When it runs.** The reader page sends its place in the same
  `/api/reader/close` call as the close. `server._reader_close()` saves that
  place, then calls `write_place(key)`. The `.po` file stamp is saved in
  `moon_pos` with `reader.set_moon_seen()`, so the next sync does not bring
  our own write back as a new place.
- **Seen in a temp copy.** The test copied the real Moon+ folder and the
  state to a temp folder. `write_place()` made one backup equal to the old
  file and wrote `1748191498052*4@1#17198:30.5%` (the place moved slightly
  with the page). A second call returned `unchanged`. A file with an unknown
  format was left alone. A made-up place at 95% of chapter 5 wrote offset
  29151 and 33.9%.
- **Not checked on the phone.** Moon+ Reader on Android was not opened to
  see it resume from the written `.po` file.
- **Cache.** `sw.js` is at `cc-shell-v172`.

## Phase 109 — close write-back, offset fallback (2026-12-15)
- **Backup first.** Copied `moon_import.py`, `server.py`, `reader.py`, `sw.js`,
  `js/reader-main.js`, `user/reader-state.json` and the Moon+ Cache files to
  `backups/pre-e2e-20261215-153838/`.
- **Offset fallback.** `write_place()` first measures the offset difference
  from a mark in the same chapter and generation. If that chapter has no
  mark, it uses a mark from another chapter of the same generation, because
  the difference is fixed per generation. It prints which chapter it used and
  returns `measured_from_chapter`.
- **Clear failure.** If no mark of that generation can measure the offset,
  `write_place()` prints and returns `no .an mark in generation N to measure
  the Moon+ offset; Moon+ file not changed`. The `.po` file stays as it was.
- **Temp tests.** Cross-chapter fallback wrote a valid `.po` and made one
  backup. A `.po` with a generation that has no mark returned the clear
  message, made no backup and left the file byte-for-byte the same. Same
  chapter path still works.
- **End-to-end with restarted server.** Stopped the old server and started a
  new one on `127.0.0.1:8765`. Sent a close body like the reader page sends.
  Response: `moon: {ok: true, chapter: 5, offset: 17416, percent: 30.5}`.
  The real `.po` changed from `1748191498052*4@1#19053:31.0%` to
  `1748191498052*4@1#17416:30.5%`. A backup with the old line was made in
  `backups/moon-plus/`. The state saved the place and the new `moon_pos`.
  A second close returned `unchanged` and made no new backup.
- **Not checked on the phone.** Moon+ Reader on Android was not opened to
  see it resume from the written `.po` file.

## Phase 110 — write our folds back to Moon+ (2026-12-15)
- **The problem.** A fold made in our reader stayed only in
  `user/reader-state.json`. Moon+ on Android still showed its old bookmark.
  The phone bookmark also had not come into the reader, because the sync did
  not run after it arrived.
- **Backup first.** Copied `moon_import.py`, `server.py`,
  `user/reader-state.json` and the real `.an`/`.po` files to
  `backups/pre-fold-write-20261215/`.
- **The change.** `write_folds()` in `moon_import.py` adds each reader fold
  to the book's `.an` file as a Moon+ bookmark record: negative length
  `-65536`, the chapter, the generation, the offset and the percent-prefixed
  page words. It copies the book title and storage paths from the last
  record in the file. The offset difference is measured by
  `_measure_delta()`, shared with `write_place()`. The `.an` file is backed
  up first and replaced in one step.
- **No repeats.** A fold is skipped when its id or its first words are
  already a bookmark in the `.an` file. If no mark of the generation can
  measure the offset, nothing is written and a clear line is printed.
- **When it runs.** `_reader_folds()` in `server.py` calls `write_folds()`
  after a fold is saved; `_reader_close()` calls it too as a retry, then
  writes the place.
- **Temp tests.** One fold added, file made from 6 to 7 records, all 4
  highlights and 2 bookmarks still parsed, backup equal to the old file,
  bookmark words found in chapter 5 at the right offset (delta 82601).
  Second call `unchanged` with no new backup. `write_place()` still works.
  Generation 9 with no mark gave the clear line and left the file unchanged.
- **Real files.** Ran the sync to bring the phone bookmark `1810` into the
  reader, then `write_folds()` added fold `1797330544449` (offset 20711,
  30.9%) to the real `.an`. Backup is
  `backups/moon-plus/...epub.an.20261215-162040.bak`.
- **Not checked on the phone.** Moon+ Reader on Android was not opened to
  see the new bookmark, and Dropbox on the phone was not checked.

## Phase 111 - Restore the reading place without smooth scrolling (2026-12-16)

- **What the reader saw.** With Windows animation effects off, opening a
  book landed on the saved page at once. With animation effects on, the page
  scrolled by itself after a few seconds and stopped near, not on, the saved
  place.
- **Cause.** `main` in `reader.html` had `scroll-behavior:smooth`. The restore
  wrote `scrollTop`/`scrollLeft` and `setScroll()` directly, so each write
  became a smooth scroll animation. The retry timers at 300, 800 and 1500 ms
  ran while the scroll was still moving and measured the stale position. The
  4 s `endRestore()` saved that mid-way position too. The restore depended on
  the operating system animation setting.
- **Fix.** Removed `scroll-behavior:smooth` from `main`. Changed `setScroll()`,
  the spread snap in `applyCols()` and `applyRestore()` to
  `scrollTo({..., behavior:"instant"})`. Smooth scrolling stays only on
  explicit page keys (`pageStep()`, arrow keys), where the user asks for it.
- **Cache.** `sw.js` `cc-shell-v173`.
- **Check.** `node --check js/reader-main.js` passed. Not tested in a browser
  with Windows animation effects on.

## Phase 112 - Keep our Moon+ writes when the phone syncs (2026-12-16)

- **What happened.** Our `.po` write at 10:21:17 was replaced by the
  phone's `.po` at 10:22:15. The phone also uploaded its `.an`, which kept
  fold 1823 only because the phone had downloaded our file first. Dropbox
  made no conflict copy in the Moon+ folder.
- **How Dropbox conflict copies work.** Dropbox makes a conflicted copy only
  when two versions race into the server or one device was offline with an
  edit. The first version keeps the original name; the last saved version
  gets `(user's conflicted copy DATE)` in its name. Moon+ uploads its whole
  `.po`/`.an` through the Dropbox app folder with overwrite. If our upload
  finished before the phone uploaded, the phone's upload is later and just
  replaces the cloud file. No conflict copy is made.
- **Protection record.** `write_place()` now saves our written line, the old
  line(s) it replaced, the file stamp and a snapshot of our saved place in
  `moon_out.place` in `reader-state.json`. `write_folds()` saves each
  bookmark record it writes in `moon_out.folds`.
- **Re-apply on the next sync.** `reconcile_book()` runs in `sync_all()`
  before marks and places are read, and in the single-book path.
  - `.po`: if the phone replaced our line with an old line we already knew,
    our line is written back (backup first, one-step replace) and our saved
    place and `moon_pos` are restored. If the phone moved to a different new
    place, that is accepted and our old write is dropped. If a later sync
    keeps our place, it is acknowledged and dropped from the record.
  - `.an`: if one of our bookmark records is missing, it is appended beside
    the phone's records (backup first, one-step replace). If a newer phone
    file contains our bookmark, it is acknowledged and dropped.
- **Fold format fix.** `_append_records()` now puts `#` between several
  records added at once; the old join missed the separator for 2+ folds.
- **Record for the live book.** Added live record for fold `1823`
  (chapter 5, offset 101324) from the current `.an`; reconcile left the file
  unchanged. Backups in `backups/pre-sync-protect-20261216/`.
- **Tests.** Temp copies of the real `.an`/`.po`/state: stale `.po`
  overwrite restored, new phone place accepted, two folds added and parsed,
  old `.an` overwrite restored all 3 missing folds beside phone records,
  newer `.an` acknowledged and record cleared, `sync_all()` restored a
  stale place and kept state. `py_compile` passed. Live phone test not done.

## Phase 113 - Bring in a book started on Moon+ (2026-12-16)

- **The gap.** A book opened in Moon+ gets a `.po` place, but it may have
  no `.an` marks or no `.an` file at all. `sync_all()` scanned only `.an`
  files, and `sync_book()` needed an `.an` mark at the exact `.po` offset.
  So a book started on the phone did not join Currently reading. Example:
  Manifest had `.po` chapter 11, 18% and an empty `.an`, and no progress.
- **Scan `.po` files too.** `sync_all()` now also looks at every `.po` file
  in the Moon+ Cache folder, matches it to the library with `book_for_an()`
  and adds the book to the sync list. If several `.po` files match one book,
  the one with the newer file time wins.
- **Fallback for the place.** When no `.an` mark sits at the `.po` offset,
  `sync_book()` uses the Moon+ chapter (`chapter + 1`) and:
  - shifts from the nearest mark of the same generation in that chapter,
    when one has words that can be found in the chapter text; else
  - estimates the place in the chapter from the `.po` whole-book percent
    against our chapter sizes. If that gives no useful number, it uses the
    offset against the chapter length.
  It saves that place with `set_moon_position()`, so the book joins
  Currently reading and opens at that place.
- **Real run.** `python moon_import.py --all` added Manifest
  (`bf8e0c:26461`, chapter 12, 51% of the book) and the matched
  `Three Blind Mice` book (`b0c11b:1650`, chapter 4, 73%). `/api/reading-now`
  lists both. The old line about bookmark `1824` not found in the book is
  still printed and is not new.
- **Tests.** Temp copy with `.po`-only books: Manifest got chapter 12 and
  progress; `b0c11b:1650` got chapter 4 and progress; `sync_all()` exit 0.
  `py_compile` passed. Backups in `backups/pre-started-import-20261216/`.

## Phase 114 - open the Moon+ book in our app after sync (2026-12-16)

- **The gap.** A book opened in Moon+ got its place in Currently reading,
  but the app still showed the library page. You had to find the book and
  click it.
- **The mark.** `set_moon_position()` is followed by `set_moon_open(key)` in
  `sync_book()` when a Moon+ place is brought in. The book record keeps
  `moon_open` with the time and the `.po` stamp. A sync with no new place
  sets no mark.
- **The open.** On start, the library page checks
  `POST /api/reader/moon-open` (only when there is no query string).
  `pop_moon_open()` returns the newest marked book and clears all marks,
  then the page replaces itself with `/reader?key=...`, which opens at the
  saved place. A later page load does not open it again.
- **Tests.** Temp state: two marked books, `pop_moon_open()` returned the
  newer one and cleared both; a second call returned nothing. `py_compile`
  and `node --check` of the page script passed. Live browser check not done.
- **Cache.** `sw.js` is at `cc-shell-v174`. Backups in
  `backups/pre-autoopen-20261216/`.

## Phase 115 - collapsible book information panel (2026-12-16)

- **The change.** The `<aside id="detail">` panel has a `›` button at the
  top right. It collapses the panel to a "Book info" tab on the right edge.
  Clicking the tab opens the panel again.
- **State.** The choice is saved in `localStorage` under
  `crawlerDetailCollapsed`, so it stays after a reload. Clearing the book
  selection (Escape, new search, library change) hides both the panel and
  the tab.
- **Tests.** Inline page script and `sw.js` passed `node --check`. Live
  browser check not done.
- **Cache.** `sw.js` is at `cc-shell-v175`. Backups in
  `backups/pre-detailcollapsible-20261216/`.

## Phase 116 - Batch 109: collapse button color (2026-12-16)
- **Change.** The `›` collapse button now uses the theme accent color.
  It has an accent fill and accent ink, and it darkens on hover.
- **Cache.** `sw.js` is at `cc-shell-v176`.
- **Check.** `node --check sw.js` passed. Browser check not done.

## Phase 117 - Batch 110: Moon+ chapter map from the contents list (2026-12-17)
- **Problem.** Moon+ counts chapters by their place in the book's contents
  list (0-based), not by the spine file number. `moon_ch + 1` opened the wrong
  chapter for books with cover or title pages missing from the contents
  (for example `b0c11b:1651`: Moon+ chapter 3 is the Prologue, our chapter 6).
- **Fix.** `_flat_toc()`, `_moon_to_chapter_n()` and `_chapter_n_to_moon()` in
  `moon_import.py` map both ways through the flattened TOC. The old `+1` map
  is only a fallback. `write_place()` now uses the reverse map. The exact
  offset match for the place also needs the same Moon+ chapter and generation.
- **One-time re-read.** `moon_pos.v = 2` marks the new map. An old saved place
  is read once more from the same `.po` line. Auto-open runs only for a new
  place.
- **Tests.** Temp state and temp Moon+ folder with live books: 1651 ch2 to
  Introduction, ch3 to Prologue; 1360 ch4 offset 101088 to 1 Three Blind Mice
  at 85.9% of the chapter; Manifest ch11 to STEP 2 at 18%; reverse map checked.
  Live sync moved Manifest from chapter 12 to chapter 10 (STEP 2, 18%) and
  1651 to Prologue. Reader opened at chapter 10, 18% of the book. A second
  dry run says all books are up to date.
- **Backups.** `backups/pre-moon-toc-20261217/`.

## Phase 118 - Batch 111: pick the Moon+ copy the phone reads (2026-12-17)
- **Problem.** Two Moon+ cache entries matched one book. The saved place came
  from the newest file time, so for `b0c11b:1360` the old copy
  "Three Blind Mice and Other Stories" won and the app opened chapter 8.
- **Fix.** `sync_all()` now scores each cache entry: newest bookmark or
  highlight first, then match with the current library file name, then file
  time. The place comes from the best entry.
- **b0c11b:1360 check.** The entry "Three Blind Mice and Other Stor" has the
  newest bookmark (id 1797403452232, 2026-12-16 12:14:12) and its name is the
  library EPUB name. The other copy has only a highlight from 12:04:14. The
  library-name copy now wins.
- **Tests.** Temp state and temp Moon+ copies: real files give chapter 5
  "1 Three Blind Mice" at 85.9% of the chapter; no marks gives the library-name
  copy; newer file time alone does not win. Live sync set `b0c11b:1360` to
  chapter 5, 86% of the chapter, 30% of the book. The browser reader opened
  there at the words of the Moon+ bookmark. Dry run after that: up to date.
- **Backups.** `backups/pre-duplicate-entry-20261217/`.

## Phase 119 - Batch 112: find bookmark words Moon+ joins (2026-12-17)
- **Problem.** Bookmark 1824 in `b0c11b:1360` was reported "not found". Moon+
  stores its words as "Four THE CASE OF THE PERFECT MAID   Oh, if you please".
  The chapter text has a drop cap and spaced small caps:
  "Four T HE C ASE OF THE P ERFECT M AID O h, if you please".
- **Fix.** `find_words()` keeps the plain search first. If it fails, it
  searches again with letters and digits only, then maps the hit back to the
  chapter text. `_squeeze()` and `_squeezed_chapter()` do the mapping.
- **Tests.** The words now land at chapter 8 "4 The Case of the Perfect Maid"
  at 0.0%. Live sync added fold 1824 (chapter 8, preview "Four THE CASE OF THE
  PERFECT MAID Oh, if you please, madam,"). The run ends with "not found 0".
- **Note.** Two other bookmarks, `1797402665450` and `1797403452232`, sit at
  the same place. Sync still swaps them on each run and prints one fold line.
- **Backups.** `backups/pre-bookmark1824-20261217/`.

## Phase 120 - Batch 113: auto-scroll and wheel step fixes (2026-12-17)
- **Problem.** Auto-scroll always turned pages in the page layout. Up/Down did
  not change its speed, Space did not pause it, and there was no clear on/off
  panel. The wheel setting "moves by line/page/pixel" only worked as page in
  the page layout. The wheel and auto-scroll settings were not in the saved
  preference list, so they were lost after a reload.
- **Fix.** Auto-scroll has a step setting: Line, Page or Pixels. Line and pixel
  modes use the continuous page while auto-scroll runs, then put the reader
  layout back when it stops. Speed is 1 to 10. Up/Down arrows change the
  speed, Space pauses and continues, and Esc exits. The auto-scroll button
  fills with the accent colour while it is on. A small cassette bar at the
  bottom shows the state, mode and speed, with slower, pause/play, faster,
  mode and exit buttons. The wheel now moves by one line (3 line heights), by
  page, or by 70 pixels in both layouts. `reader.py` saves `wstep`, `ascroll`
  and `autospeed`.
- **Tests.** `node --check js/reader-main.js` passed. In the browser: cassette
  bar shown and hidden, Space pause/continue, Up/Down speed, mode cycle
  Line/Page/Pixels, Esc exit and layout restore all worked. Wheel steps in
  continuous mode: pixel 70 px, line 122 px, page 753 px. Page layout wheel:
  pixel 70 px, line 41 px, page 683 px. Saved settings survived a reload.
  The test moved the reading place; state and the `.po` line were put back to
  the place before the test.
- **Backups.** `backups/pre-autoscroll-fix-20261217/`.

## Phase 121 - Batch 114: line/pixel wheel uses the continuous page (2026-12-17)
- **Problem.** Wheel "moves by line" scrolled the columns sideways in the
  page layout. Line and pixel steps need vertical scrolling, and the page
  layout uses horizontal columns.
- **Fix.** Choosing Wheel line or pixels in the page layout now switches to
  the continuous layout, keeps the place, and shows a short message. The
  wheel handler also switches if the reader is put back on the page layout.
  Line moves 3 text lines; pixels move 70 px. Wheel Page still turns pages in
  the page layout. Continuous layout works as before.
- **Tests.** In the browser: first wheel in page layout switched to
  Continuous with left 0. Next wheel moved down 122 px (one line step).
  Pixels moved 70 px. Layout was restored to the saved settings after the
  test.
- **Backups.** `backups/pre-wheel-line-20261217/`.

## Phase 122 - Batch 115: TTS engines, page flip and auto-scroll speed 30 (2026-12-17)
- **Read aloud engines.** New setting "Read-aloud engine": Edge TTS, Kokoro
  (local), Azure TTS and Browser voice. Edge uses `edge-tts` (installed,
  7.4.2). Kokoro uses `kokoro-onnx` with `user/kokoro/kokoro-v1.0.onnx` and
  `voices-v1.0.bin`. Azure uses the Speech REST API with `AZURE_SPEECH_KEY`
  and `AZURE_SPEECH_REGION` from the environment or `config.json`
  (`azure_speech_key`, `azure_speech_region`). Server endpoint
  `/api/reader/tts` in `server.py` calls `tts_reader.py`. The client splits a
  page into sentence chunks, prefetches the next chunk, plays audio, and
  paints the spoken word in step with the audio.
- **Page turn style.** New "Page flip (3D)" option in Page turn (`anim` =
  `flip`). CSS keyframes `pageFlipIn/Back` and top versions turn the page in
  3D around its edge. `reader.py` did not need a new key for `anim`.
- **Auto-scroll speed.** Range is now 1 to 30 (was 1 to 10). Pixel and line
  rates scale with the level; page delay is 350 ms at level 30.
- **Tests.** Python compile and `node --check` passed. Server endpoint:
  Edge 200 `audio/mpeg`, Kokoro 200 `audio/wav`; Azure returns a clear 400
  message because no key is set. Browser: Edge and Kokoro both fetched audio
  and played; Azure showed its message. Page turn added `flip-in` class and
  `pageFlipIn` animation. Speed slider max was 30. State and `.po` were
  restored after the test.
- **Backups.** `backups/pre-tts-flip-20261217/`.

## Phase 123 - Batch 116: focus start at top, click to start, TTS cassette bar (2026-12-17)
- **Problem.** Focus mode picked the word nearest the middle of the screen
  when it started. That was the old `focusRestore()` rule, not a deliberate
  reading rule. It also had no way to start from a clicked word.
- **Fix.** `focusRestore()` now picks the first focus unit in the current view
  (first word, line, sentence or paragraph at the top edge). A click on the
  page in focus mode moves the focus to the clicked word or unit. Links and
  text selections are left alone.
- **TTS cassette bar.** New `#ttsbar` appears when read aloud starts. It shows
  the engine name, spinning reels, a pause/continue button and a stop button.
  Pause works for server audio and browser speech. It hides when read aloud
  stops or ends. Escape still stops read aloud.
- **Tests.** Browser: focus mode started on the first visible word at the top
  edge. A click on a word in the page moved the focus to that word. Edge TTS
  showed the bar, pause changed to Paused and play icon, continue resumed, and
  stop hid the bar and turned off the listen button. State and `.po` restored
  after the test.
- **Backups.** `backups/pre-focus-ttsbar-20261217/`.

## Phase 124 - TTS sync, start point, voices and menu (2026-12-17)

- **Speaker menu.** Read aloud controls moved to the speaker icon dropdown:
  start/stop, engine select and voice select. The old Read aloud settings
  section is removed. Keyboard `L` still starts and stops reading.
- **Voices.** Each engine has its own saved voice list (`ttsvoice_edge`,
  `ttsvoice_kokoro`, `ttsvoice_azure`). The chosen voice is sent to
  `/api/reader/tts`.
- **Start and jump.** TTS starts from the first visible word in the current
  view, not at chapter start. A click on a word sets the start point; a click
  while reading jumps to that word.
- **Follow the page.** When the spoken word leaves the screen, page layout
  turns the page and continuous layout scrolls one screen ahead.
- **Highlight sync.** Edge TTS returns WordBoundary timings in `X-TTS-Timing`.
  The client maps each timed word to the page and highlights it with an rAF
  ticker. Other engines use the same ticker with a small lead.
- **Kokoro.** Server Kokoro pieces are shorter (about 200 chars) to stay under
  the model token limit. The client retries one failed chunk and keeps
  prefetching the next chunk.
- **Tests.** `node --check js/reader-main.js` and `python -m py_compile`
  passed. Browser: menu opened with engine and voices, voice choice changed,
  TTS started from the visible view, click jumped to a clicked word, page
  layout turned the page after the last visible word, Kokoro played first and
  second chunks without stopping. Edge timing header returned word times.
  State and `.po` restored after the test.
- **Backups.** `backups/pre-tts-fixes-20261217/`.

## Phase 125 - Full TTS voice lists and speed (2026-12-17)

- **Voice endpoint.** New `POST /api/reader/tts/voices` returns voices for one
  engine. Kokoro reads all names from `user/kokoro/voices-v1.0.bin` (54 voices
  in the installed file), grouped by language. Edge returns its full live list
  (310 voices), cached in `user/tts-voices-edge.json`. Azure returns its live
  list when a key is set; otherwise it returns the built-in short list.
  Browser voices come from `speechSynthesis.getVoices()`.
- **Voice menu.** The Voice select now uses groups by language/locale. The
  selected voice is saved per engine.
- **Speed.** New Speed slider in the speaker menu, 0.5 to 2.0, saved as
  `ttsspeed`. Edge and Azure use the rate, Kokoro uses `speed`, and browser
  speech uses `utterance.rate`.
- **Kokoro language.** Non-English Kokoro voices now use their own language
  code in the phonemizer (for example Hindi `hi`, Japanese `ja`, Chinese
  `cmn`).
- **Tests.** `node --check` and `py_compile` passed. Browser: Kokoro showed 54
  voices in 9 language groups; Edge showed 310 voices; speed changed to 1.5×,
  saved in prefs, and Edge chunk duration dropped from about 21s to 14s.
  Kokoro Hindi voice `hf_alpha` returned audio at speed 1 and 1.5. State and
  `.po` restored after the test.
- **Backups.** `backups/pre-tts-voices-speed-20261217/`.

## Phase 126 - Piper local TTS engine (2026-12-17)

- **Checked tts.ai.** The site lists 36+ open models. Free models include
  Kokoro (already in the reader), Piper, VITS, MeloTTS, Kitten TTS, Pocket TTS
  and MOSS-TTS Nano. Many others need a large GPU, a paid tier or a voice
  cloning licence. The free tts.ai API allows only 500 chars per request and
  5,000 chars per day without a key, so it is too small for book reading.
- **Piper added.** Installed `piper-tts` 1.9.2 on Python 3.14. New engine
  `piper` uses local ONNX voices in `user/piper/`. A missing voice downloads
  on first use (about 60 MB). The voice list has 159 single-speaker voices in
  53 language groups from the Piper catalog. Speed uses Piper `length_scale`.
- **Pre-downloaded voices.** `en_US-lessac-medium` (default),
  `en_GB-alba-medium` and `hi_IN-pratham-medium`. Other voices download when
  selected.
- **Tests.** `node --check` and `py_compile` passed. Piper synth took about
  0.1 s after the model loaded; speed 1.5 made a shorter file. Hindi and UK
  voices returned WAV audio. Browser: Piper appeared in the engine list, voice
  list showed 159 voices, default was `en_US-lessac-medium`, and playback
  continued into the second chunk with highlight. State and `.po` restored.
- **Backups.** `backups/pre-piper-20261217/`.

## Phase 127 - Live TTS speed change (2026-12-17)

- **Speed changes while reading.** The slider no longer waits for the next
  read aloud start. Server audio (Edge, Kokoro, Azure, Piper) changes its
  playback rate at once, with pitch kept the same. The rate is the new speed
  divided by the speed the audio was made at. New chunks use the new speed
  from the start.
- **Browser voice.** A browser utterance cannot change rate in the middle.
  On slider release, the reader starts again from the word being read, at
  the new speed. It does not restart while paused.
- **Tests.** `node --check` passed. Browser with Piper: rate changed from 1
  to 1.5 on slider input while audio kept playing, then to 0.75; the next
  chunk played at the right rate and changed to 1.5 live. Browser voice
  restarted from the current word with rate 1.6. State and `.po` restored.
- **Backups.** `backups/pre-tts-live-speed-20261217/`.

## Phase 128 - Read aloud speed keys and auto-scroll restore (2026-12-17)

- **Speed keys.** `[` makes read aloud slower and `]` makes it faster by
  0.05× per press, from 0.5× to 2×. The keys work while reading and when
  stopped. A toast shows the new speed. Settings → Keyboard lists them as
  "Read aloud slower" and "Read aloud faster". In focus mode the same keys
  still change the focus auto-read pace.
- **Auto-scroll restored.** Commit `c21281e` had removed the auto-scroll
  section from `js/reader-main.js` by mistake. That left `autoOn` undefined,
  so the key handler threw an error and all reading keys after it failed.
  The section is back from before that commit. Auto-scroll toggle and the
  cassette bar work again.
- **Tests.** `node --check` passed. Browser: `[` and `]` changed the slider
  and the audio rate while Piper was reading, and worked without reading.
  Auto-scroll turned on and off with `A`. State and `.po` restored.
- **Backups.** `backups/pre-tts-keys-20261217/`.

## Phase 129 - Shipping packer check and fix (2026-12-17)

- **Found missing files.** `pack_ship.py` and `install.py` did not include
  `moon_import.py`, `tts_reader.py` or `Moon-Sync.bat`. `server.py` imports
  the two Python files at start, so an install from the old zip would not
  start. `config.example.json` in the zip also had a personal library path.
- **Fixed.** Both lists now include the missing files. The install check also
  compiles `moon_import.py` and `tts_reader.py`. The example config starts
  with no roots.
- **Read aloud extras.** New `install-tts.bat` installs `edge-tts` and
  `piper-tts` with pip. `SHIP-README.txt` now covers the read aloud engines,
  the Kokoro model folder, Azure keys and the Moon+ sync.
- **Tests.** `py_compile` passed on the packer and installer. The packer let
  the missing-file check pass and wrote
  `calibre-crawler-ship-20261217-154215.zip` with 267 files. A test install
  from that zip copied 268 files, passed the file check, and the copied
  folder imported `server`, `moon_import` and `tts_reader`.
- **Not shipped on purpose.** Personal data stays out: `config.json`,
  `user/`, `browser.txt`, saved searches, unread marks, shelves, reader
  state, `myResources/`, backups and docs.
- **Backups.** `backups/pre-ship-fix-20261217/`.

### Follow-up (2026-12-17): pack-ship.bat Python lookup and all docs

- **pack-ship.bat fixed.** It used plain `where python` / `where py`, which
  fails when Python is not on PATH (the Windows Store alias counts wrongly).
  It now finds Python the same way as `CC.bat` and `install.bat`: run a test
  line, check the registry paths, then the usual folders. It prints a clear
  message when no Python is found.
- **Docs updated.** `OVERVIEW.md` / `OVERVIEW.html`, `PUBLISHING.md`,
  `MASTER_PROMPT.md` and `FEATURE_ROADMAP.md` now cover the TTS engines,
  voices, live speed and `[` / `]` keys, the restored auto-scroll, and the
  new ship files and TTS setup.
- **Check.** `pack-ship.bat` ran from cmd.exe and wrote
  `calibre-crawler-ship-20261217-155315.zip` (267 files, exit 0).

## Phase 129 - Finish shelf cards/list view (2026-12-18)

- **Asked for:** continue with the next item in the pending list. That is
  item 20 (shelf display mode), marked started, with the note to finish it
  first.
- **What was missing.** The `#strips.view-list` CSS was present, but the
  `#stripsView` button, its click handler, the saved state and the class
  toggle were gone.
- **The fix.** Added the `#stripsView` button next to Freeze in `#strips`
  (☰ List / ▦ Cards), `state.stripsView` (starts from
  `localStorage.crawlerStripsView`), `renderStrips()` toggles
  `view-list` and the button label, and the choice saves to
  `crawlerStripsView` and `stripsView` in `/api/ui` and restores in
  `applyUiLook()`. Help panel Shelves block now names the button.
- **Stale item.** Item 3 (accessibility fonts) is already in `reader-main.js`
  and `vendor/reader-fonts/accessibility/`, so it is marked done.
- **Check.** `node --check` passed on the inline script (extracted); server
  serves `index.html`. UI not viewed in a browser.
- **Cache.** `sw.js` v191 -> v192.
- **Backup.** `backups/index.pre-shelfdisplay-finish-20261218.html`.

## Phase 130 - Card style row layout fix (2026-12-18)

- **Asked for:** the menu items on the Flashcard and Vocabulary cards were
  not arranged well and looked cut off.
- **The fix.** `.cardset` is now a responsive grid
  (`repeat(auto-fit,minmax(140px,1fr))`). Each label sits above its select,
  and the select is `width:100%;min-width:0`. The Theme, Question font and
  Answer font controls line up in columns and shrink to fit the sheet.
  `.overlay` now scrolls (`overflow:auto`) and `.overlay .sheet` uses
  `margin:auto` instead of flex centering alone, so a tall sheet (long card
  plus controls) cannot clip its top off-screen.
- **Check.** CSS-only change in `reader.html`; rules inspected. UI was not
  viewed in a browser.
- **Follow-up.** The select text was still cut. The cause was `.sheet select`
  later in the same stylesheet: it added 8px padding, 10px bottom margin and
  13px font to the 28px-high card selects. `.cardset label select` now beats
  it and sets height 30px, padding 0 8px, margin 0 and 12px font. The row is
  a two-column grid: label text on the left, a full-width select on the right.
- **Cache.** `sw.js` v192 -> v194.
- **Backups.** `backups/reader.pre-cardmenu-20261218.html`,
  `backups/reader.pre-cardmenu2-20261218.html`.

## Phase 131 - Reader Help overlay rebuilt (2026-12-18)

- **Asked for:** a nice Help section that explains all the features, how to
  access them, and the updated keyboard shortcuts, section by section.
- **What changed.** `#helpmodal` in `reader.html` is now a two-column help
  sheet: a sticky header, a sticky left section list, and 21 anchored
  sections grouped as Start here, Reading, Look and feel, Tools, Study and
  More. Each section says where the feature lives (button, panel, menu or
  key) and the key table for that feature sits in the same section. The
  shortcut tables keep the exact `h4` names the Help checker reads.
- **Shortcut updates.** `A` now reads "Toggle auto-scroll". `[` / `]` are
  checked by `tools/check_help.py` (they were listed but had no case). The
  Folds note no longer says `B` folds the page in normal reading: `B` folds
  the current passage in Focus mode, and the folded corner on the page edge
  folds in normal reading. A "Keyboard rules" section covers rebinding and
  keys ignored while typing.
- **Navigation.** `buildHelpNav()` in `js/reader-main.js` intercepts the
  section links, scrolls inside the sheet and highlights the section in
  view; `openHelp()` resets to the top and syncs the marker. The top bar
  reading-settings tooltip no longer claims the `S` key.
- **Check.** `tools/check_help.py` and `node --check js/reader-main.js`.
  UI was not viewed in a browser.
- **Cache.** `sw.js` v194 -> v195.
- **Backups.** `backups/reader.pre-helpv2-20261218.html`,
  `backups/reader-main.pre-helpv2-20261218.js`.

## Phase 132 - Small items batch 1 (2026-12-18)

- **Item 4 - Auto page turn.** `autoTurn` (0 = off, 10-120 s) lives in
  ☰ → Speed reading with a 10 s step slider. A one-second check turns the
  page after the reader is idle; key, wheel, pointer and touch restart the
  count. Focus mode, auto-scroll, read aloud, open dialogs and text fields
  hold it. `reader.py` accepts `autoTurn` (0-120).
- **Item 5 - Reading session timer.** ☰ → Reading session: length
  `sessionMin` (5-120, default 25) and Start / Stop buttons. The end time
  is kept in `localStorage` (`crawlerSessionEnd`), the status bar chip
  `#sessionchip` shows the countdown (click to stop), and zero shows a
  toast and plays a three-tone beep. `reader.py` accepts `sessionMin`.
- **Item 6 - Perception expander.** Text settings checkbox `guideLines`
  shows `#guides`: two vertical lines framing the text column. `placeGuides()`
  follows the page or PDF view on apply, resize and page changes.
  `reader.py` accepts `guideLines`.
- **Item 7 - Per-book speed reader WPM.** The speed reader already saved
  `spritzWpm` in the book prefs, but `reader.py` dropped it. The allowlist
  and the 150-700 range now keep it per book.
- **Item 8, 9, 14, 18 - already present.** Folds are the reading bookmarks
  and fill the Folds tab; a highlight opens its `#annpop` card on click or
  tap; reader themes and Theme → Page colours already set the text colour;
  marks export to Markdown, HTML, Text, Obsidian, Joplin and Notion. They
  are marked done.
- **Item 11 - Export button.** Removed the toolbar `Export ▾` markup and
  the JS removal shim. The side panels hold every export. Help updated.
- **Item 12 - Password PDFs.** `pdfOpenPageView()` sets `task.onPassword`
  on the PDF.js loading task. It prompts, retries after a wrong password,
  and cancels the task when the prompt is dismissed. Help and OVERVIEW
  updated. Not tested with a real encrypted PDF here.
- **Checks.** `node --check js/reader-main.js`, `python -m py_compile
  reader.py`, `python tools/check_help.py` (81 keys). UI and the PDF
  prompt were not viewed in a browser.
- **Cache.** `sw.js` v195 -> v200.
- **Backups.** `backups/*.pre-item4-20261218.*` through
  `pre-item12-20261218`, plus `pre-item7` and `pre-item11`.

## Phase 133 - item 10 (flashcard review boxes)
- Added `box` and `due` to cards in `reader.py` (`_clean_card`, `_normalize_card`), plus `review_card()`.
- Added `op=review` to `_reader_card` in `server.py`.
- Added Review button and grading buttons (Again/Hard/Good) plus keyboard shortcuts in the study modal in `reader.html`/`js/reader-main.js`.
- Bumped `sw.js` v203 -> v204.
- Backups: `reader.pre-item10-20261218.*`, `server.pre-item10-20261218.py`, `reader-main.pre-item10-20261218.js`, `reader.pre-item10-20261218.html`.

## Phase 134 - item 15 (PDF thumbnails rail)
- Added `#pdfthumbs` rail in `reader.html` with CSS; renders 327-page thumbnails lazily (first 8 eager, rest on scroll) in `js/reader-main.js` `pdfRenderThumbs()`; click navigates via `pdfGoto`.
- Bumped `sw.js` v205 -> v206.
- Backups: `reader.pre-item15-20261218.html`, `reader-main.pre-item15-20261218.js`.

## Phase 135 - Moon+ import direction (phone -> app)
- Added `sync_for_key()` in `moon_import.py`: brings in Moon+ marks for one book on demand by matching `.an`/`.po` files in the Moon+ Cache.
- Added `/api/reader/moon-import` endpoint in `server.py` that runs `sync_for_key` for the open book and returns the updated state.
- Reader calls `/api/reader/moon-import` on book open, so folds added on a phone appear in the Folds tab without a manual Moon-Sync run.
- Server now runs `moon_import.py --all` in a background thread at startup.
- `showMoonSyncNote()` now opens the Folds tab when new folds are imported.
- Bumped `sw.js` v206 -> v207.

## Phase 136 - Small items 13, 16, 17, 19 and fold-removal fix (2026-12-19)
- Fixed a crash in fold-removal sync: `server.py` called `moon_import.remove_folds()` but the function did not exist. Added it in `moon_import.py` to drop our bookmark records from the `.an` file and forget them in `moon_out`.
- Item 13: "Export .mrthemes" in the reader theme maker; `POST /api/reader/theme-export` builds the zip (`theme_<Name>.xml`).
- Item 16: user-data zip export/import (`/api/user-data/export`, `/api/user-data/import`), with "Your data" in the shelf settings menu.
- Item 17: reading record (`user/reading-record.json`), tracked from reader heartbeats and shown behind the shelf 📊 button.
- Item 19: `tools/test_sort_paging.js` harness for the sort/paging race.
- Bumped `sw.js` v207 -> v208.
- Backups: `backups/*.pre-smallitems-20261219.*`.

## Phase 137 - User-data import hardening and page-count fix (2026-12-19)
- `user_data_import()` now checks each JSON file against the shape the app writes (`_valid_user_json()`) and each theme image against its type and file header (`_valid_user_image()`). Bad files are skipped and never replace the current file.
- Reading record: `goPage()` counts a page only on a real forward move (same-page jump and clamped chapter end no longer count). `pdfStep()` counts only when the PDF page moves forward; continuous PDF scroll does not count at the bottom.
- Bumped `sw.js` v208 -> v209.
- Backups: `backups/server.pre-hardening-20261219.py`, `backups/reader-main.pre-hardening-20261219.js`.

## Phase 138 - Medium item 24: profiles (2026-12-19 11:08)
- Added header Profiles button `#profilebtn` and panel `#profilepanel` in `reader.html`; saves the current reader prefs as a named profile, applies it, and deletes it.
- Profiles live in localStorage `crawlerProfiles` and are synced in the `/api/ui` reader state (`profiles`), restored when this browser has none.
- Bumped `sw.js` v209 -> v210.
- Backups: `backups/reader.pre-medium24-20261219-110448.html`, `backups/reader-main.pre-medium24-20261219-110448.js`, `backups/sw.pre-medium24-20261219-110448.js`.

## Phase 139 - Medium item 28: searchable annotations (2026-12-19 11:13)
- Added `#marksearch` in the Marks pane (`reader.html`) and filtered highlights and book notes by quote, note text and chapter in `renderMarks()` (`js/reader-main.js`).
- Bumped `sw.js` v210 -> v211.
- Backups: `backups/reader.pre-medium28-20261219-111135.html`, `backups/reader-main.pre-medium28-20261219-111135.js`, `backups/sw.pre-medium28-20261219-111135.js`.

## Phase 140 - Medium item 27: word-level resume for the speed reader (2026-12-19 11:17)
- Spritz/Swift keeps the word index per book and chapter in localStorage `crawler.spritz.<key>.<chapter>`, with word count and word text as a check. Re-opening resumes at that word; a changed chapter starts at word 1; Restart clears it.
- Backups: `backups/reader-main.pre-medium27-20261219-111452.js`, `backups/sw.pre-medium27-20261219-111452.js`.

## Phase 141 - Medium item 26: word frequency for the speed reader (2026-12-19 11:17)
- Added bundled `js/english-frequency.js` (`window.__EN_FREQ`, ordered common-word list) and loaded it in `reader.html`; added to `sw.js` SHELL.
- `spritzDelay()` uses `enFreqRank()`: words not in the list get +16% time, top-120 words -8%, words after rank 420 +8%.
- Bumped `sw.js` v211 -> v213.
- Backups: `backups/reader-main.pre-medium26-20261219-111627.js`, `backups/reader.pre-medium26-20261219-111627.html`, `backups/sw.pre-medium26-20261219-111627.js`.

## Phase 142 - Medium item 31: recent queries (2026-12-19 11:24)
- Saved searches already existed; added recent text queries to the same Saved menu. The last 8 queries live in this browser only (`crawlerRecentQueries`), are recorded when a search runs, and can be run again, removed one by one, or cleared.
- Backups: `backups/index.pre-medium31-20261219-111927.html`, `backups/sw.pre-medium31-20261219-111927.js`.

## Phase 143 - Medium item 34: PWA update prompt (2026-12-19 11:24)
- `sw.js` no longer calls `skipWaiting()` on install; it waits for a `SKIP_WAITING` message from the page.
- `index.html` and `reader.html` show a dismissable "A new version is ready — Reload" prompt when a new worker is installed and an old one is controlling the page; Reload asks the waiting worker to take over and reloads.
- Bumped `sw.js` v213 -> v215.
- Backups: `backups/index.pre-medium34-20261219-112207.html`, `backups/reader.pre-medium34-20261219-112207.html`, `backups/sw.pre-medium34-20261219-112207.js`.

## Phase 144 - Medium item 32: theme contrast safety (2026-12-19 11:27)
- Reader theme maker (`js/reader-main.js`) now measures eight text/background pairs with WCAG 2.1 contrast (`relLuminance()`, `contrastRatio()`, `rthemeContrastIssues()`), shows a live report (`#rtmcontrast`) in the maker, and asks before saving a theme with text under 4.5:1.
- `tools/check_contrast.py` reports all built-in library and reader themes meet the targets.
- Backups: `backups/reader.pre-medium32-20261219-112601.html`, `backups/reader-main.pre-medium32-20261219-112601.js`, `backups/sw.pre-medium32-20261219-112601.js`.

## Phase 145 - Medium item 29: word-anchored bookmarks (2026-12-19 11:26)
- Verified already present: `addFold()` stores `anchor: positionAnchor()` and a 12-word preview; `restoreFoldAt()` and `foldPageIndex()` use the word anchor; the Folds list shows the live words (`previewOf()`), and Go flashes them. No code change.

## Phase 146 - Medium item 37: bulk actions in the side panel (2026-12-19 11:29)
- Flashcards and Vocabulary panes get a `.bulkbar` (`Select all`, `Delete selected`, count) and a checkbox on each card/word. `bulkDelete()` deletes the selected items through the existing delete routes; selections are kept in memory and pruned when the item is gone.
- Bumped `sw.js` v215 -> v217.
- Backups: `backups/reader.pre-medium37-20261219-112745.html`, `backups/reader-main.pre-medium37-20261219-112745.js`, `backups/sw.pre-medium37-20261219-112745.js`.

## Phase 147 - Medium item 33: accessibility pass (2026-12-19 11:33)
- Added a `Skip to reading` / `Skip to book list` link and a visible `:focus-visible` outline in `reader.html` and `index.html`.
- Toasts now announce (`role="status" aria-live="polite"`); reader header selects have `aria-label`; study, vocabulary, speed reader and MoonReader overlays have `role="dialog" aria-modal="true"`; `#page` is focusable (`tabindex="-1"`).
- Backups: `backups/reader.pre-medium33-20261219-113148.html`, `backups/index.pre-medium33-20261219-113148.html`, `backups/sw.pre-medium33-20261219-113148.js`.

## Phase 148 - Medium item 36: resume robustness (2026-12-19 11:33)
- Verified already present: `savePosition()` stores a text anchor and ratio; `beginRestore()`/`applyRestore()`/`settleRestore()` re-apply the anchor on layout, font and image settle, with a 4 s timeout and fallback to the ratio. No code change.
- Bumped `sw.js` v217 -> v219.

## Phase 149 - Docs update and app overview (2026-12-19 13:03)
- `OVERVIEW.md` and the regenerated `OVERVIEW.html` gained a short introductory overview of the app with an at-a-glance list, and now cite the features shipped since the last commit: saved recent queries, the PWA update prompt, reader profiles, the live theme contrast report, the mark search box, bulk actions for flashcards and vocabulary, speed-reader word resume and word-frequency timing, and the accessibility pass.
- `js/english-frequency.js` and `tools/test_sort_paging.js` listed in the architecture and checks notes.
- Backups: `backups/OVERVIEW.pre-overview-20261219-114500.md`, `backups/OVERVIEW.pre-overview-20261219-114500.html`.

## Phase 150 - Browser review fixes (2026-12-19 14:21)
- Fixed narrow-window reader layout: under 820 px the side panel stayed off-screen and the reading pane kept a 318 px left margin. In `reader.html` the `max-width:820px` rules now show `aside` when `data-side="shown"` and drop the left/right margin on `#scroller`.
- Fixed the PWA install and update prompt: `sw.js` SHELL listed `/reader.html` and `/notebook.html`, which return 404, so `cache.addAll()` failed and the service worker never installed. Removed both entries; the real routes `/reader` and `/notebook` stay cached.
- Hardened the update prompt in `index.html` and `reader.html`: Reload now waits for `controllerchange` before reloading (with a 2.5 s fallback), and any stale prompt is removed when a new worker activates without a reload.
- Bumped `sw.js` v219 -> v224. Browser review verified: profiles save/apply/delete, mark search filter and empty state, vocabulary and flashcard bulk bars, live theme contrast report (ok and warn), PWA prompt and Reload (old cache removed), and the overview intro.
- Backups: `backups/reader.pre-narrow-side-20261219-fix.html`, `backups/sw.pre-narrow-side-20261219-fix.js`, `backups/index.pre-swupdate-20261219-fix.html`, `backups/reader.pre-swupdate-20261219-fix.html`, `backups/sw.pre-swupdate-20261219-fix.js`.

## Phase 151 - Reader sidebar redesign (2026-12-19 15:00)
- Redesigned the reader side panel to match the Dribbble/CodePen sidebar references: a floating rounded card with a soft shadow, a brand tile and a round collapse handle on its edge, an icon rail with rounded active tiles, floating name bubbles on hover in the collapsed state, and a guide line along nested contents.
- Collapsed state now shrinks the card to the icon rail instead of removing it; the reading pane keeps a matching margin; the edge-hover strip still reopens it. Mobile keeps the off-canvas drawer.
- `sw.js` bumped v224 -> v225.
- Backups: `backups/reader.pre-sidebar-redesign-20261219-145435.*`, `backups/reader-main.pre-sidebar-redesign-20261219-145435.*`, `backups/sw.pre-sidebar-redesign-20261219-145435.js`.

## Phase 152 - Fix red text in reader side panel (2026-12-19 16:00)
- Side panel "Go"/"remove"/"delete"/"edit" buttons used `color:var(--err,#B12704)`. The `--err` variable does not exist, so the fallback `#B12704` (dark red) was always used. It is barely visible on dark themes.
- Changed both rules to `color:var(--err-text)`, which is defined per theme (light red on dark themes). Files: `reader.html` lines for `.markcard .foot button.rm` and `.bulkbar .bulkdel`.
- `sw.js` bumped v226 -> v227.

## Phase 153 - Progress bar markers for folds and highlights (2026-12-19 16:30)
- Added clickable dots on the bottom progress bar (`#status`) showing where folds and highlights sit in the book.
- Each dot is placed at the book percentage of that item; clicking it jumps to that fold or highlight.
- Fold dots use the fold colour; highlight dots use the highlight colour (or accent).
- New `#progmarks` container and `.pm` dots in `reader.html`; `renderProgressMarks()` in `js/reader-main.js`, called on book open, state changes, fold add/remove/colour, and mark changes.
- `sw.js` bumped v227 -> v228.

## Phase 154 - Sidebar polish: square tabs, lighter selection, S toggles collapse (2026-12-19 17:00)
- Removed rounded corners from the icon rail buttons (`.tabs button { border-radius: 0 }`).
- Selected tab no longer uses the accent overlay background; it uses accent text plus a 1 px inset border (and bold icon).
- Removed the top-menu hide/show button (`#sidebtn`); the `S` shortcut now toggles the collapse arrow (`sidecollapse`) instead.
- Hover name bubbles remain defined for the collapsed rail; no change needed.
- `sw.js` bumped v228 -> v229.

## Phase 155 - No overlay colour on side panel selected text (2026-12-19 17:15)
- `.tocitem.on` no longer paints an accent-soft background over the text; it uses accent text colour plus a thin inset border.
- `sw.js` bumped v229 -> v230.

## Phase 156 - Remove radius from side bar and fix side panel buttons (2026-12-19 17:30)
- Removed border radius from the side bar card (`aside`), the icon rail brand tile, and the icon rail buttons.
- Side panel heading buttons (vocab/flashcard/etc.) now use `--panel2` background, `--line` border, and `--text` colour for better visibility in all app themes.
- `sw.js` bumped v230 -> v231.

## Phase 157 - Side panel touches top and bottom bars (2026-12-19 17:45)
- Changed `aside` top/bottom from 12px/14px to 0 so the side panel reaches the top menu and bottom status bar with no gap.
- `sw.js` bumped v231 -> v232.

## Phase 158 - Remove left gap in side rail (2026-12-19 18:00)
- Set `aside` left to 0 and adjusted scroller margins (shown 336px, hidden 70px) to remove the left gap.
- `sw.js` bumped v232 -> v233.

## Phase 159 - Remove right gap in side rail (2026-12-19 18:15)
- Set right-side panel to the right edge and adjusted margins (shown 336px, hidden 70px) to remove the right gap.
- `sw.js` bumped v233 -> v234.

## Phase 160 - Remove gap between reading pane and side rail (2026-12-19 18:30)
- Set scroller margins to the panel width (shown 324px, hidden 58px) so the reading pane touches the side rail.
- `sw.js` bumped v234 -> v235.

## Phase 161 - Larger progress dots on hover and remove fold count text (2026-12-19 18:45)
- Progress bar dots now scale up on hover/focus for easier clicking.
- Removed the "folds · N" text from the status bar.
- `sw.js` bumped v235 -> v236.

## Phase 162 - Fix book loading (foldinfo listener) (2026-12-19 19:00)
- The removed `#foldinfo` button still had an unguarded `addEventListener` call, which threw on load and stopped the book from opening. Guarded it.
- `sw.js` bumped v236 -> v237.

## Phase 163 - Progress bar on top of status bar (2026-12-19 19:15)
- Moved `#sfill` and `#progmarks` from bottom to top of the status bar.
- `sw.js` bumped v237 -> v238.

## Phase 164 - Fix cut button in flashcard panel (2026-12-19 19:30)
- Added `flex-wrap:wrap` to `.sidehead` so long button rows (flashcards/vocab) wrap instead of cutting the last button.
- `sw.js` bumped v238 -> v239.

## Phase 165 - Neat side panel buttons (2026-12-19 19:45)
- Restyled `.sidehead button` after the uiverse.io "brave-ladybug-0" button: rounded 4px, shadow, accent colours for background/text/border that follow the theme, hover lift.
- `sw.js` bumped v239 -> v240.

## Phase 166 - Noto Sans in sidebar (2026-12-19 20:00)
- Set the side panel `--ui` variable to "Noto Sans" so all sidebar text uses Noto Sans instead of theme serif fonts.
- Flashcard default question/answer fonts now use `--ui` (Noto Sans) instead of serif.
- `sw.js` bumped v240 -> v241.

## Phase 167 - Ensure Noto Sans applies (2026-12-19 20:15)
- Added explicit `font-family:"Noto Sans",sans-serif` to the side panel so the change is visible even when the theme sets a serif UI font.
- `sw.js` bumped v241 -> v242.

## Phase 168 - Reduce top menu button radius (2026-12-19 20:30)
- Changed top menu button and nav border radius from 8px to 4px.
- `sw.js` bumped v242 -> v243.

## Phase 169 - Top menu button colours (2026-12-19 20:45)
- Top menu buttons now use the header background colour with a border in the button text colour.
- `sw.js` bumped v243 -> v244.

## Phase 170 - Noto Sans visible, contrast, sidebar review (2026-12-19 21:00)
- Forced Noto Sans on the sidebar with an `aside, aside *` rule using `!important`.
- Verified top menu button contrast across all themes (`check_contrast.py` passes, including head-text on head-bg).
- Reviewed sidebar layout: tabs 58px + sidecol 264px = 322px inside 324px aside; no leftover gaps.
- `sw.js` bumped v244 -> v245.

## Phase 171 - Glass effect on top menu buttons (2026-12-19 21:15)
- Replaced the solid border with a glass effect: translucent background, blur, and a subtle inner highlight.
- `sw.js` bumped v245 -> v246.

## Phase 172 - Align top menu buttons (2026-12-19 21:30)
- Made `.nav` buttons the same height as other toolbar buttons and centred their content.
- Changed the Text button label font to Noto Sans and removed the vertical offset.
- `sw.js` bumped v246 -> v247.

## Phase 173 - PDF highlight markers (2026-12-19 22:00)
- PDF highlights now get progress-bar markers using their page number, instead of being skipped because page numbers exceed chapter count.
- `sw.js` bumped v247 -> v248.

## Phase 174 - TOC chapter numbers and child jumps (2026-12-19 22:30)
- Removed the chapter number from contents rows.
- Stored the fragment from each contents entry and made child entries jump to that spot in the chapter.
- `sw.js` bumped v248 -> v249.

## Phase 175 - Show all progress markers (2026-12-19 23:00)
- Shifted overlapping progress-bar markers so all highlights and folds stay visible.
- Restarted the 8766 server instance for the latest reader code.
- `sw.js` bumped v249 -> v250.

## Phase 176 - Exact contents highlight (2026-12-19 23:30)
- Contents highlighting now marks only the selected entry instead of every entry in the same chapter.
- `sw.js` bumped v250 -> v251.

## Phase 177 - Pin icon (2026-12-19 23:45)
- Replaced the top-bar pin emoji with the SVG Repo pin-1 icon.
- Icon uses currentColor, so it follows the selected theme.
- `sw.js` bumped v251 -> v252.

## Phase 178 - Pin state colors (2026-12-19 23:50)
- Top-bar pin icon is muted when unpinned and full header text color when pinned.
- Side-rail pin already uses muted/accent by state; both follow theme variables.
- `sw.js` bumped v252 -> v253.

## Documentation pass (2026-12-19 16:45)
- Backed up changed files to `calibre-crawler/backups/` with timestamp 20261219-164340.
- Documented phases 176 (exact contents highlight), 177 (pin icon), 178 (pin state colors).
- Cache is at `cc-shell-v253`.

## Phase 179 - Fix issue report (2026-12-20 11:21)
- Backed up changed files to `backups/` with timestamp `20261220-112102`.
- Progress marker overlap loop now searches left and right with a limit, so markers at 100% no longer freeze the reader.
- Moved the side panel shadow, overflow and width transition into the valid `aside` rule.
- EPUB highlight markers now use the saved text position (`start.path` / `start.offset`) instead of `Number(a.start)`; missing chapter positions are loaded once and cached.
- Contents highlight recomputes on each new book, so the first row is marked on load and no path carries over from another book.
- `sw.js` bumped `cc-shell-v253` -> `cc-shell-v254`.

## Phase 180 - Vocabulary listen and highlight jump (2026-12-20 12:43)
- Backed up changed files to `backups/` with timestamp `20261220-124337`.
- Added a Listen button to the Vocabulary review card. It speaks the current word with the current read-aloud voice and stops on word change, close, Escape or the end of the deck.
- Clicking anywhere on a highlight card in the Highlights panel now jumps to that highlight, not only the small open button. The delete button still deletes without jumping.
- Jumping to a highlight now re-aligns after layout settles and still works when the browser cannot paint CSS highlights. Loose highlights can also be found by their quote text.
- `sw.js` bumped `cc-shell-v254` -> `cc-shell-v255`.

## Phase 181 - Side rail icons (2026-12-20 12:55)
- Backed up changed files to `backups/` with timestamp `20261220-125556`.
- New Marks and notes icon: highlighter pen with a drawn stroke.
- New Flashcards icon: fanned deck of two cards with a lightning bolt, so it no longer looks like copy/paste.
- New Vocabulary icon: word card with an "A" and text lines.
- New Summary notebook icon: report page with folded corner, text lines and a small bar chart.
- All four icons use `currentColor` through the existing `.tabs button svg` rule, so they follow the app theme, hover colour and active accent.
- `sw.js` bumped `cc-shell-v255` -> `cc-shell-v256`.

## Phase 182 - Space pauses read aloud (2026-12-20 13:01)
- Backed up changed files to `backups/` with timestamp `20261220-130147`.
- While read aloud is active, Space now pauses or continues the speech instead of turning the page or moving auto-scroll.
- Updated the read-aloud hint, Help key table and Help read-aloud section to match.
- `sw.js` bumped `cc-shell-v256` -> `cc-shell-v257`.

## Phase 183 - Vocabulary Listen icon (2026-12-20 13:05)
- Backed up changed files to `backups/` with timestamp `20261220-130510`.
- Replaced the Vocabulary review "Listen" text with a sound-wave "hear" icon in `#vlisten`, inspired by SVG Repo's hear icon.
- The icon uses `currentColor`, with button colour from `var(--text)` and accent on hover/focus, so it follows the app theme.
- `sw.js` bumped `cc-shell-v257` -> `cc-shell-v258`.

## Phase 184 - TTS pauses, dashes and abbreviations (2026-12-20 13:32)
- Backed up changed files to `backups/pre-tts-pauses-20261220-133150/`.
- `pageWords()` now records paragraph breaks and `<br>` line breaks as offsets, so read aloud knows where a new paragraph starts.
- `splitSpeech()` sends one sentence per request and waits between pieces: 300 ms at a sentence end, 1000 ms at a dash (`-`, `–`, `—`), and 1500 ms at a paragraph break.
- Common abbreviations and titles are rewritten only in the text sent to the speech engine: `Dr.` -> `Doctor`, `Mr.` -> `Mister`, `Mrs.` -> `Missus`, `Ms.` -> `Miss`, `Jr.` -> `Junior`, `Sr.` -> `Senior`, plus `Prof.`, `Rev.`, `Capt.`, `Sgt.`, `St.`, `vs.`, `etc.`, `e.g.`, `i.e.`, `a.m.`, `p.m.`, `U.S.`, `U.K.`, months, weekdays, degrees, addresses, initials and more. This stops Piper from adding a false full stop after a title or suffix.
- Each speech piece keeps a character map back to the page text, so the spoken-word highlight and Edge word timings stay on the right word.
- `sw.js` bumped `cc-shell-v258` -> `cc-shell-v259`.

## Phase 185 - TTS pause tuning (2026-12-20 13:58)
- Backed up changed files to `backups/pre-tts-gap-tune-20261220-135503/`.
- Shortened default read-aloud pauses: sentence 300 -> 150 ms, dash 1000 -> 350 ms, paragraph 1500 -> 650 ms.
- Added three pause sliders to the Read aloud menu: Sentence pause, Dash pause and Paragraph pause (0-2000 ms, step 50 ms). They save as `ttsgap_sentence`, `ttsgap_dash` and `ttsgap_para`.
- `reader.py` accepts and clamps the three new prefs (0-2000 ms).
- Pause values are read when read aloud starts, so a change applies from the next read-aloud start.
- `sw.js` bumped `cc-shell-v259` -> `cc-shell-v260`.

## Phase 186 - TTS start word and follow scroll (2026-12-20 14:13)
- Backed up changed files to `backups/pre-tts-start-20261220-141340/`.
- Read aloud found its start word by sampling screen points near the scroller's top-left corner. Those points can sit in padding or a border, and the browser can answer with a word just above or beside the visible view (for example the last line of the previous column). TTS then started on a hidden word and the follow logic turned the page or scrolled to reach it.
- `firstVisibleChar()` now measures words in reading order and picks the first word whose box is inside the scroller view. Whole text nodes outside the view are skipped so a long chapter stays fast. Read aloud now starts at the first word of the first line in the current view.
- A word clicked before a scroll or page turn is used only while it is still in view; otherwise read aloud falls back to the first visible word.
- `ttsFollow()` no longer scrolls up for a word that is only inside the top 8 px of the view. It scrolls up only when the word is really above the view, so starting read aloud at the top line does not move the page.
- `sw.js` bumped `cc-shell-v260` -> `cc-shell-v261`.

## Phase 187 - TTS sounds and stretched words (2026-12-20 14:23)
- Backed up changed files to `backups/pre-tts-sounds-20261220-142321/`.
- Added `TTS_SOUNDS` rules in `js/reader-main.js`, applied only to the speech text and run through the same origin map, so highlights stay on the right word.
- Drawn-out tails are joined: `Oh-h-h` -> `Ohhh`, `Hm-m-m` -> `Hmmm`, `Ah-h` -> `Ahh`.
- Runs of the same letter over two are cut to two: `Nooooo` -> `Noo`, `Hmmm` -> `Hmm`.
- Interjections that Piper spelled letter by letter are mapped to sounds: `Hm`, `Hmnn` -> `hmm`; `mm`, `mmm` -> `hmm`; `mhm` -> `hmm-hmm`; `uhh` -> `uh`; `ummm` -> `um`; `shh` -> `shush`.
- Checked the target spellings with Piper's phonemizer (`en_GB-alan-medium`): `hmm` -> h ə m, `ohh` -> ə ʊ, `ahh` -> ɑː, `uh` -> ʌ, `um` -> ʌ m, `shush` -> ʃ ʌ ʃ. `Hmnn`, `Oh-h-h`, `mmm`, `mhm`, `uhh`, `shh` were spelled as letters before.
- `sw.js` bumped `cc-shell-v261` -> `cc-shell-v262`.

## Phase 188 - Read aloud page turn timing (2026-12-20 14:43)
- Backed up changed files to `backups/pre-tts-pageturn-20261220-144349/`.
- Read aloud checked the spoken word against the scroller's full box, which includes the paper borders. With wide side padding the next page could start inside that border area, so its first words did not count as off-screen at once. The page turn now uses the real scrollport (`ttsViewBox()`), without borders.
- `ttsFollow()` now looks one word ahead: when the next word is on the next page, the page turns while the last word on the current page is spoken. The next page is already on screen when its audio starts.
- A page turn from read aloud skips the turn animation (`ttsQuietTurn`), so it is visible at once even with a slow fade or flip. Manual page turns keep their animation.
- `ttsViewBox()` is also used by `wordInView()` and `firstVisibleChar()` for the same border-padding reason.
- `sw.js` bumped `cc-shell-v262` -> `cc-shell-v263`.

## Phase 189 - Read aloud scroll on start (2026-12-20 14:59)
- Backed up changed files to `backups/pre-tts-scroll-cover-20261220-145907/`.
- `firstVisibleChar()` now takes only a word that is fully inside the view. A first line cut off at the top edge was accepted as visible, and the follow logic then scrolled up almost a full screen when that word was spoken.
- `ttsFollow()` scrolls up only when the word is fully above the view (`r.bottom < sr.top + 4`), not when it is clipped at the top edge.
- `toggleListen()` now stops auto-scroll before read aloud starts. Auto-scroll and read aloud both moved the page at the same time.
- `sw.js` bumped `cc-shell-v263` -> `cc-shell-v264`.

## Phase 190 - Cover browser for the library (2026-12-20 15:05)
- Backed up changed files to `backups/pre-tts-scroll-cover-20261220-145907/`.
- Library pending need 25: added a view switch in the filter bar with three modes: List, Covers (grid with cover, title and author) and Mosaic (dense wall of covers only).
- `renderRows()` draws list rows or cover tiles (`coverHTML()`), so search, filters, sorting, shelf views and infinite scroll work in every mode.
- Cover tiles show the book cover, a reading progress line and a placeholder when the book has no cover. Click selects the book and opens the detail panel; double click opens it; arrow keys and Enter work as in the list.
- The chosen view is saved in `localStorage` (`crawlerBooksView`) and in the library UI state (`booksView`).
- Existing row clicks, selection clearing, Escape and `markAllUnread` now include cover tiles.
- `Documentation/PENDING_FEATURES.md` item 25 marked done.
- `sw.js` bumped `cc-shell-v264` -> `cc-shell-v265`.

## Phase 191 - In-app update check (2026-12-20 16:44)
- Backed up changed files to `backups/pre-update-check-20261220-164437/`.
- Library pending need 35: **More → Check for updates** opens a small dialog and calls `GET /api/update-check`.
- `server.py` `check_for_update()` reads this copy's git commit, date, message, branch and uncommitted file count (`local_build_info()`), then reads the newest commit on the default branch of `hitechpanchal/calibre-crawler` from the public GitHub API (`remote_build_info()`). Nothing is downloaded or changed.
- Status values: `current` (same commit), `available` (GitHub commit is not in this copy), `ahead` (GitHub commit is already in this copy's history), `unknown` (no git history, for example a zip install), and an offline / HTTP error message.
- The dialog shows the result, a GitHub link and update steps (`install.bat` again or `./run.sh`; settings stay). The network is used only when the button or **Check again** is pressed.
- `Documentation/PENDING_FEATURES.md` item 35 marked done; recorded the limits for items 38 (optional only), 41 (on hold) and 22/23/43 (need API key).
- `sw.js` bumped `cc-shell-v265` -> `cc-shell-v266`.

## Phase 192 - Documentation and help file update (2026-12-22)
- Backed up changed files to `backups/pre-docs-help-https-20261222-112135/`.
- Library Help menu (`#helpMenu` in `index.html`) gains a **Book views (List, Covers, Mosaic)** block: what each view shows, that search, filters, sorting and paging work in all views, click selects and double-click opens, and the view is remembered. The starting note now mentions `--https`.
- Reader Help (`#helpmodal` in `reader.html`), Read aloud section, rewritten for the latest fixes: reading starts at the first word of the first full line, no jump on start, auto-scroll stops, page turns as the last word is spoken (continuous layout scrolls), three pause sliders, titles and short forms spoken in full, drawn-out sounds read as sounds.
- `Documentation/OVERVIEW.md` and `OVERVIEW.html` updated: date, Book views bullet, Check for updates in the More menu bullet, expanded Read aloud bullet, `user/https/` in the file list, and a new Secure mode (HTTPS) section.
- `sw.js` bumped `cc-shell-v266` -> `cc-shell-v267`.

## Phase 193 - HTTPS with a self-made certificate (2026-12-22)
- Backed up changed files to `backups/pre-docs-help-https-20261222-112135/`.
- Library pending need 39: optional secure mode. Start with `--https` (or `"https": true` in `config.json`); `--no-https` keeps plain HTTP even when the config asks for HTTPS.
- `https_files()` in `server.py` makes `user/https/cert.pem` and `user/https/key.pem` on first run, valid 825 days for `localhost` and `127.0.0.1`. It uses OpenSSL through `shutil.which("openssl")` when present; otherwise a built-in standard-library RSA key and X.509 certificate maker (`_self_signed_python()`) writes the same files. An old certificate is replaced when it is about to expire.
- `main()` wraps the listening socket with `ssl.SSLContext(PROTOCOL_TLS_SERVER)`, TLS 1.2 or newer. The printed and opened address uses `https://`; the banner and the `Open` line show the secure address.
- `served_state()` now tries HTTP and then HTTPS (unverified context), so a second start on a busy secure port still detects the running app and refuses.
- No new dependency: Python standard library only. `user/https/` holds the private key (chmod 600 where the system allows it). Remove the folder and stop using `--https` to delete the certificate.
- Checks passed: `py_compile server.py`, inline script syntax of both HTML files, `tools/check_help.py`, `tools/check_contrast.py`, `tools/test_sort_paging.js`, and a temporary HTTPS test: built-in certificate loads and has the right name and addresses, `https_files()` reuses files, a real server on a spare port answers `/api/state` and `/` over HTTPS, plain HTTP does not, and a second start is refused. The UI was not viewed.
- No shell change in this phase; cache stays `cc-shell-v267`.

## Phase 194 - Read a chapter offline (2026-12-22)
- Backed up changed files to `backups/pre-offline-quotes-20261222-115343/`.
- Library pending need 40: `js/reader-main.js` keeps the chapters you open in IndexedDB (database `crawler-offline`, store `chapters`), so a chapter you have opened can still be read when the server or the network is gone.
- The book's manifest (with the last saved reader state) and its stylesheet are kept too (store `manifests`), so the reader page can start offline and open the saved copy.
- New helpers: `offlineDb()`, `offlineGet()`, `offlinePut()`, `offlinePrune()`, `cacheManifest()`, `savedManifest()`, `cacheChapter()`, `savedChapter()` and `fetchChapter()`. `fetchChapter()` fetches from the server, saves the chapter, and on a network error or failed response returns the saved copy.
- `openChapter()`, `openLink()`, `loadChapterHtml()` and `loadBookCss()` use the saved copy when the network is gone. A toast says "Offline: reading the saved copy of this book." once per visit.
- `openChapter()` now also clears `loadingChapter` when a chapter fails to load, so the reader does not stop on chapter changes after an error.
- The store keeps at most 600 chapters; the oldest saved chapters are dropped first. Pictures are not saved.
- Reader Help (`#help-reading`) has an Offline note; `OVERVIEW.md` / `OVERVIEW.html` describe offline reading.
- No new dependency. `sw.js` bumped `cc-shell-v267` -> `cc-shell-v268` with the UI changes below.

## Phase 195 - Quotes collection (2026-12-22)
- Backed up changed files to `backups/pre-offline-quotes-20261222-115343/`.
- Library pending need 48 (user idea): "Best things said in the book". Select text in the reader and press the new **quote** button (quotation marks) in the selection bar. The quote dialog takes the words, an optional **Who said it** speaker line and an optional note; `Ctrl+Enter` saves and `Esc` closes.
- `reader.py`: `quotes` list per book and a top-level master `quotes` list; `_clean_quote()`, `add_quote()`, `update_quote()`, `delete_quote()`, `master_quotes()`, `add_master_quote()`, `add_master_from_quotes()`, `delete_master_quote()`. Limits: 2000 per book, 20000 master, 4000 characters for the words and the note, 200 for the speaker.
- `server.py`: `POST /api/reader/quote` (add/update/delete), `POST /api/reader/master-quote` (from-book/delete/list), `GET /api/reader/master-quotes`; export formats `quotes-md`, `quotes-html`, `quotes-epub` on `/api/reader/export` for one book and on `/api/reader/export-master` for the master list.
- Exports: Markdown (blockquotes, `— Speaker` and chapter/book line only when filled in, notes), HTML page and EPUB. The EPUB builder of the summary notebook was moved into `_epub_bytes()` and is shared by the summary and quotes exports; `EPUB_CSS` gains `.who`, `.where` and `.note` rules.
- `reader.html`: new **Quotes** tab with count, `+ Quote`, quote cards (words, speaker, note, chapter) with **Edit**, **Delete** and **+ Master**, export row (Markdown / HTML / EPUB), and a **Master quotes (all books)** drawer with `+ All`, Delete and its own export row. New `#quotedlg` dialog; Help gains a Quotes section and an export line; Export help updated.
- `js/reader-main.js`: quote dialog, `renderQuotes()`, `renderMasterQuotes()`, `toggleMasterQuotes()`, `loadMasterQuotes()`, `copyQuoteToMaster()`, `copyAllQuotesToMaster()`, `removeQuote()`, `removeMasterQuote()`, tab pane hiding and button wiring.
- Checks passed: `py_compile server.py reader.py`, `node --check js/reader-main.js`, inline script syntax, `tools/check_help.py`, `tools/check_contrast.py`, `tools/test_sort_paging.js`, a temporary unit check of quote add/update/delete, duplicate handling, master copy and all three export formats (EPUB zip checked), and a temporary server route check of the master-quotes, export and error paths. The UI was not viewed in a browser.
- `sw.js` is at `cc-shell-v268`.

## Phase 196 - Browser check of items 40 and 48, offline fixes (2026-12-22)
- Checked in a live browser at `http://127.0.0.1:8765` on "The Aesop for Children" (key `af5f69:1422`). Quotes tab, `+ Quote`, the quote dialog (words, optional speaker, optional note, `Esc` / Cancel), the selection-bar quote button, `+ Master`, master drawer, Delete and the MD / EPUB export links all worked; the master EPUB export answered `application/epub+zip`. Test quote and master copy were deleted again.
- Offline check 1: a page reload while the server was down showed `offline.html` instead of the reader, because the service worker looked up the full reader URL with its query string. Fixed in `sw.js`: a navigation request that cannot be fetched falls back to the cached page for its path (e.g. `/reader`), then `offline.html`.
- Offline check 2: the reader shell opened and said "Offline: reading the saved copy of this book.", then `start()` stopped because `data` stayed `null` in the offline branch. Fixed in `js/reader-main.js`: `data = offlineBook.data; M = data;` before the state line.
- Offline check 3: `savePosition()` left an unhandled `Failed to fetch` promise rejection with no network. Fixed: `fetch(...).catch(() => {})`.
- After the fixes the full offline run passed: server stopped, reader reload opened the saved book (152 chapters), the toast showed, and the saved chapter 11 ("Belling the Cat") rendered from IndexedDB with no script errors.
- `sw.js` is at `cc-shell-v270`. `py_compile` and `node --check` passed.

## Phase 197 - Collapse arrow for the book's vocabulary (2026-12-22)
- Backed up changed files to `backups/pre-vocab-collapse-20261222-125500/`.
- User asked for a collapse arrow on the current book's Vocabulary list, like the Master vocabulary drawer.
- `reader.html`: the Vocabulary heading on the Vocab tab now has a caret button (`#vocabtoggle`, class `accbtn`, `aria-expanded="true"`) before `+ Word` and `Review`; the book's bulk bar, word list and Export vocabulary row sit in `#vocabwrap`.
- `js/reader-main.js`: `vocabOpen` and `toggleVocab()` hide or show `#vocabwrap`, set `aria-expanded`, and change the button title between "Hide this book's vocabulary" and "Show this book's vocabulary". The list starts open.
- `sw.js` bumped `cc-shell-v270` -> `cc-shell-v271`.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `tools/check_help.py`, `tools/check_contrast.py`. Browser check: the Vocab tab shows the arrow; it hides the list and export row and shows them again, `aria-expanded` changes true -> false -> true, no script errors.

## Phase 198 - Hide + Master for words already in the master list (2026-12-22)
- Backed up changed files to `backups/pre-vocab-master-hide-20261222-134702/`.
- User asked: is there a check that a word is already in the Vocabulary list? Yes: `add_vocab` in `reader.py` matches word (case-insensitive), kind and language, updates the meaning and returns `duplicate: true`; the reader shows "Already in Vocabulary - meaning updated."
- User also asked: show **+ Master** only when the word is not already in the master list. `js/reader-main.js` now loads the master list on reader open (`loadMasterVocab()` in `start()`) and keeps a `masterKeys` set (word lower-case, kind, language - the same key as `add_master_vocab`). `renderVocab()` leaves out the **+ Master** button for words in that set. `renderMasterVocab()` refreshes the set and re-renders the book list after copy, delete and review. When the master list cannot be loaded (offline), the button stays visible.
- `sw.js` bumped `cc-shell-v271` -> `cc-shell-v272`.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `py_compile server.py reader.py`, `tools/check_help.py`, `tools/check_contrast.py`.

## Phase 199 - All documentation lists the full feature set (2026-12-22)
- Backed up changed files to `backups/pre-docs-full-features-20261222-135302/`.
- `Documentation/OVERVIEW.md`: added the missing features to the overview - Review view (metadata gaps, missing files, duplicates), Statistics view, read/unread marks, collapsible book details, auto-scroll with cassette bar, auto page turn, reading session timer, perception expander guide lines, status bar details (time left, progress dots, session chip), reading speed calibration, Moon+ Reader sync (highlights, folds, saved place, write-back), Undo for deletes, flashcard review boxes, bulk actions, vocabulary collapse arrow, "already in Vocabulary" meaning update, + Master only when not in master, quote master copy notes, translation cache, full export formats, reading record, and corrected the MOBI/AZW3 note (uses Calibre `ebook-convert`, plain MOBI7 in-process fallback). Added limits for Moon+ and offline reading.
- `Documentation/OVERVIEW.html` regenerated from the Markdown with pandoc 3.12.1.
- App description: `manifest.webmanifest` description, new meta description on `index.html` and `reader.html`, and Open Graph title/description/type on `index.html`.
- `Documentation/PUBLISHING.md`: updated the announcement body (library and reader lists) with every feature, plus the short-post hint; date bumped.
- `pack_ship.py`: `SHIP-README.txt` gains a "What it does" section for the library and the reader.
- `Documentation/MASTER_PROMPT.md`: dated feature-pass amendment with pointers to `OVERVIEW.md`.
- `sw.js` bumped `cc-shell-v272` -> `cc-shell-v273` (meta tags changed in both HTML pages).
- Checks passed: `node --check sw.js`, `py_compile pack_ship.py server.py reader.py`, `tools/check_help.py`, `tools/check_contrast.py`, pandoc rebuild, `pack_ship.py` dry check (no zip made).

## Phase 200 - Collapse or expand answers in the study lists (2026-12-22)
- Backed up changed files to `backups/pre-answer-collapse-20261222-140848/`.
- User asked for an option to collapse and expand the answers in the side panel lists for flashcards and vocabulary.
- `js/reader-main.js`: `ansOpen` keeps the open state per list kind (`card`, `vocab`, `master`) and card id (a new item starts open). `ansCaret(kind, id)` draws a small caret button before the question or word; `renderCards()`, `renderVocab()` and `renderMasterVocab()` use `.qrow` and hide the `.n` answer row when closed. `toggleAnswer(btn)` flips one card; `toggleAllAnswers(kind)` flips the whole list; `setAnsAllLabel(kind)` updates the heading button text between "Hide answers" and "Show answers" and keeps `aria-expanded` / `aria-pressed` true to the state. Clicks go through the existing side panel click handler (`data-anstoggle`, `data-ansall`).
- `reader.html`: CSS for `.qrow`, `.ansbtn` (theme colours, caret rotates when open) and `.n[hidden]`; new heading buttons `#cardansbtn`, `#vocabansbtn` and `#masteransbtn`.
- `sw.js` bumped `cc-shell-v273` -> `cc-shell-v274`.
- `OVERVIEW.md` / `OVERVIEW.html` mention the per-card caret and the Hide/Show answers button.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `tools/check_help.py`, `tools/check_contrast.py`. UI not viewed in the browser.

## Phase 201 - Previous / Next buttons with icons on the review cards (2026-12-22)
- Backed up changed files to `backups/pre-review-nav-icons-20261222-141700/`.
- User asked for mouse control of Next / Prev on the flashcard and vocabulary review cards, with the SVG Repo icons `next` (469372) and `previous` (468665), coloured by the theme.
- `reader.html`: the flashcard study overlay (`#study`) now shows `#sprev` and `#snext` as icon-only buttons with the two SVG Repo paths (previous `M17 3V21L5 12Z`, next `M17 12L5 21V3Z`), keeping their titles and `aria-label`s. The vocabulary review overlay (`#vstudy`) gains `#vprev` and `#vnext` icon buttons in its footer; their click handlers already existed in `js/reader-main.js` (`vocabStep(-1)` / `vocabStep(1)`). New `.navbtn` CSS draws the icons with `stroke:currentColor`, so they follow the card theme and turn to `--accent` on hover/focus.
- `sw.js` bumped `cc-shell-v274` -> `cc-shell-v275`.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `tools/check_help.py`, `tools/check_contrast.py`. UI not viewed in the browser.

## Phase 202 - Icon buttons in the study side panel headings (2026-12-22)
- Backed up changed files to `backups/pre-vocab-icon-buttons-20261222-142236/`.
- User reported that the Vocabulary heading buttons were cut off, and asked for SVG Repo icons: eye-view-reveal-show (408454) for Show/Hide answers, review-customer (494557) for Review, and word (388986) for Add word, coloured by the app theme.
- `reader.html`: added three shared SVG symbols (`#ic-eye`, `#ic-review`, `#ic-word`) with the SVG Repo paths drawn in `currentColor`; the word icon strokes and the eye and review icons fill in `currentColor`. The Vocabulary heading buttons `#vocabansbtn`, `#newvocab`, `#vstudybtn` are now icon-only (`.iconbtn`, 28 px wide) with the same tooltips and `aria-label`s. The same icons are used for `#cardansbtn`, `#cardreviewbtn`, `#masteransbtn` and `#mvstudybtn`, so no heading row overflows. All icons inherit the button ink (`var(--btn-ink)`), so they follow the app theme.
- `js/reader-main.js`: `setAnsAllLabel(kind)` no longer replaces the button text; it updates `title` and `aria-label` only, so the eye icon stays.
- `sw.js` bumped `cc-shell-v275` -> `cc-shell-v276`.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `tools/check_help.py`, `tools/check_contrast.py`. UI not viewed in the browser.

## Phase 203 - Answers hidden and Vocabulary panels folded by default (2026-12-22)
- Backed up changed files to `backups/pre-answers-collapsed-20261222-142725/`.
- User asked that all answers start hidden and all Vocabulary panels start collapsed.
- `js/reader-main.js`: `ansShown(kind, id)` now returns true only when the card was opened (`ansOpen[kind][id] === true`), so every new answer in the flashcard, vocabulary and master vocabulary lists starts hidden and its caret starts closed. `vocabOpen` now starts `false`, so the book's vocabulary list starts folded; the master vocabulary drawer already started folded (`masterOpen = false`).
- `reader.html`: `#vocabtoggle` starts with `aria-expanded="false"` and the title "Show this book's vocabulary"; `#vocabwrap` has `hidden`. The three eye buttons start with `aria-pressed="false"` and the title "Show all answers in this list".
- `sw.js` bumped `cc-shell-v276` -> `cc-shell-v277`.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `tools/check_help.py`, `tools/check_contrast.py`. UI not viewed in the browser.

## Phase 204 - Bilingual sentence-by-sentence reading mode (2026-12-23)
- Backed up changed files to `backups/pre-bilingual-sentences-20261223-114036/`.
- User asked for a bilingual sentence-by-sentence reading mode: in-place sentence pairs, translation visible by default with one eye button to hide or show all, whole page at once, EPUB first, audio on the original only.
- `reader.html`: the page-translation band head has a mode switch `Page` / `Bilingual` (`#ptmodepage`, `#ptmodesent`, pressed state in the theme accent colours), the title `#pttitle` changes with the mode, and an eye icon button `#pteye` (the shared `#ic-eye` symbol) hides or shows every translation. CSS for `.bs-pair`, `.bs-src` and `.bs-tr`: each pair is a block that keeps the book's shape, the translation sits under its sentence in smaller italic ink (`opacity:.8`), and `.pt-hide-tr` hides the translations and lets the original sentences flow as a paragraph again.
- `js/reader-main.js`: `bsRanges()` splits a block's text into sentences at `. ! ? …` with closing quotes kept; short forms (Dr., Mr., p.), initials (J.) and decimals (3.14) do not split, and a mid-sentence ellipsis splits only before a capital, digit or quote. `bsPairs()` cuts each sentence out of the cloned block with `Range.cloneContents()`, so bold, italic and links stay on their words, then puts the original in `.bs-src` and a `.bs-tr` span under it. `bsBlocks()` uses only the innermost blocks (a quote or list item with a paragraph inside is handled by that paragraph) and skips `pre`. `bsFill()` translates one sentence per request, four at a time, through the existing `ptOne()` cache; a failed sentence shows "Translation failed" and retries on the next view. `drawBilingual()` finds the leaf blocks before the page copy moves into the band (an appended fragment is empty), then draws the whole page at once; `drawPageTrans()` branches to it when `ptMode` is `sent`. `setPtChrome()` updates the title, mode buttons and eye button. The mode is saved in prefs as `ptmode`; the eye starts showing translations on each open. Read aloud still reads the live page, so audio stays on the original text.
- `sw.js` bumped `cc-shell-v277` -> `cc-shell-v279`.
- `OVERVIEW.md` / `OVERVIEW.html` describe the bilingual mode; `PENDING_FEATURES.md` adds item 49 as done.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile`, a Node test of the sentence splitter (7 cases passed, including abbreviations, decimals, initials, quotes and ellipsis), `tools/check_help.py`, `tools/check_contrast.py`, pandoc rebuild. UI not viewed in the browser.

## Phase 205 - Transliteration line in bilingual mode (2026-12-23)
- Backed up changed files to `backups/pre-transliteration-20261223-121201/`.
- User asked for a transliteration line along with the translation, for language learning.
- `reader.py`: `translate()` sends `dt=t` and `dt=rm` to Google, so the same request returns the translation and the target-language transliteration. The transliteration piece (no first cell, Latin letters in the third) is joined into `translit` and added to the result; a Latin-script target has no such piece, so the value is empty. The server cache keeps both.
- `js/reader-main.js`: `ptOneTr()` asks the same endpoint and returns `{x, r}` (translation and transliteration). It keeps its own memory cache and stores both in the existing per-book `crawler.pt.*` disk cache (old entries without `r` are fetched again). `bsPairs()` adds a `.bs-rm` span under each `.bs-tr`; `bsFill()` fills the translation and the transliteration, and leaves the transliteration line empty when there is none or when it matches the translation. Failure handling is unchanged.
- `reader.html`: `.bs-rm` CSS: a smaller, normal-style, quieter line under the translation; `:empty` hides it; the eye button hides both lines; `.bs-pair` carries the bottom gap so a missing transliteration line leaves no hole.
- `sw.js` bumped `cc-shell-v279` -> `cc-shell-v280`.
- `OVERVIEW.md` / `OVERVIEW.html`, `CHECKLIST.md` and `PENDING_FEATURES.md` (item 49) mention the transliteration line.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile reader.py server.py`, a direct `reader.translate()` test (Hindi returns `translit`, Spanish returns empty), restart of the app server, and a browser check: 9 pairs with Hindi translation and Latin transliteration, no failed lines, eye button hides and shows both lines. Spanish/no-transliteration line not viewed in the browser.

## Phase 206 - Vocabulary count in the book heading (2026-12-23)
- Backed up changed files to `backups/pre-vocab-count-20261223-122550/`.
- User asked to show the count of the current book's vocabulary in the Vocabulary pane, like the master vocabulary shows its count.
- `reader.html`: the Vocabulary pane heading now carries `<span id="vocabheadcount"></span>` after the word "Vocabulary", the same way the master heading carries `#mastervocabcount`. The count on the Vocabulary tab icon (`#vocabcount`) stays.
- `js/reader-main.js`: `renderVocab()` writes `(N)` into `#vocabheadcount` when the book has words, and leaves it empty at zero, like the master count.
- `sw.js` bumped `cc-shell-v280` -> `cc-shell-v281`.
- `OVERVIEW.md` / `OVERVIEW.html` mention the heading count.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `tools/check_help.py`, `tools/check_contrast.py`, pandoc rebuild, and a browser check of the heading count.

## Phase 207 - Readest feature batch 1: highlight styles, read-aloud extras, custom CSS (2026-12-23)
- Backed up changed files to `backups/pre-readest-features-20261223-123142/`.
- User asked for the Readest feature list in `PENDING_FEATURES.md` as a table sorted by cost, then to start building it. Items 50-72 were added to `PENDING_FEATURES.md` with a "Readest features to add" table (small, medium, large) and a note of items not planned.
- **Item 50 - Underline and squiggly styles.** `reader.py`: `_clean_ann()` keeps `style` (`highlight`, `underline`, `squiggly`); `add_annotation()` and `update_annotation()` save it. `reader.html`: CSS rules for the four preset colors in underline (`-u`) and wavy (`-s`) styles, plus a pressed look for style buttons. `applyHighlights()` removes the -u and -s preset highlights on every pass, so an old style key does not stay after a style change. `reader-main.js`: `hlName(color, style)` and `hlStyleOf(ann)`; custom colors get a dynamic rule per style; the selection bar has three style buttons before the color dots (`hlStyle` decides what a dot applies); the highlight popover has style buttons that call `updateAnn()`; new annotations carry `style`.
- **Items 53 and 54 - Read aloud sleep timer, pause each sentence, jumps.** `reader.html`: a Sleep timer select (`#ttssleep`: off, 5/10/15/30/60 minutes, end of chapter) and a Pause each sentence checkbox (`#ttspauseevery`) in the Read aloud menu, and the hint now names the jump keys. `reader-main.js`: `startTtsSleep()`, `ttsSleepTick()`, `clearTtsSleep()`, `ttsSleepRemain()`; the read-aloud bar shows the time left; a chapter-end timer stops when the chapter changes. Speech chunks carry a `stop` flag for sentence ends; `speakServer()` waits in the paused state after each sentence when the option is on; `speakBrowser()` now speaks one sentence at a time so it can pause too. `ttsJump()` with `ttsBounds()` moves to the next or previous sentence (`Ctrl+]` / `Ctrl+[`) or paragraph (with Shift) and restarts reading at that word.
- **Item 56 - Custom CSS per book.** `reader.html`: `.customcssrow` and `#customcss` styles. `reader-main.js`: a Custom CSS textarea with Apply CSS and Clear CSS buttons in the Text settings, saved as `prefs.customCss`; `applyCustomCss()` writes `#customcssel`; `ptApplyCss()` includes it in the translation band with `#page` mapped to `#ptbody`.
- `sw.js` bumped `cc-shell-v281` -> `cc-shell-v284` (the first browser check showed the Apply/Clear buttons were painted as shortcut keys by `paintKeys()`; `dataset.reset = "1"` on both fixes that. The second check showed stale `crawler-<color>-u` keys in `CSS.highlights` after a style change; `applyHighlights()` now deletes the -u and -s keys too. The old server on port 8765 (PID 8032) was replaced with a new one so the `style` field is saved). `PENDING_FEATURES.md` rows 50, 53, 54 and 56 marked done; `OVERVIEW.md` / `OVERVIEW.html` updated.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile reader.py server.py`, a direct `_clean_ann()` test of the style field, and a browser check of the highlight styles, custom CSS and read-aloud controls.

## Phase 208 - Hide "Not in the contents" from Contents (2026-12-23)
- The reader asked to hide the "Not in the contents" section in the Contents panel. It listed spine chapters that the book's own nav/NCX does not name (cover, copyright, a part divider, and the like) so they could be jumped to. The reader finds it confusing.
- `js/reader-main.js` `renderToc()`: the `rest` list, the `tocmore` heading and the `covered` set are removed. Contents now shows only `M.toc` entries. The existing fallback still lists all spine files when a book has no nav and no NCX. The skipped units stay reachable by page turns, the progress bar and read-aloud.
- `sw.js` bumped `cc-shell-v284` -> `cc-shell-v285`. Backup: `backups/pre-hide-notoc-20261223-130329/`. `MASTER_PROMPT.md` and `CHECKLIST.md` updated to match.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, and a browser check of the Contents panel.

## Phase 209 - Readest batch 2: reading ruler and dialogue highlighting (2026-12-23)
- Backed up changed files to `backups/pre-readest-51-52-20261223-132818/`.
- **Item 51 - Reading ruler.** `reader.html`: `#rulerbox` and `#rulerband` overlay after `#guides` (the box was first named `#ruler`, which clashed with the settings checkbox id; the browser check caught it); the band has 2 px top and bottom edges in `--rulerc` and a `100vmax` box-shadow that dims the rest, clipped to the reading pane. `js/reader-main.js`: `placeRuler()` runs from `placeTints()` and keeps the box on `#scroller`; a passive `mousemove` listener moves the band with the pointer; Text settings has a Reading ruler heading with a switch (`prefs.ruler`), thickness slider (24-140 px, `prefs.rulerThickness`) and colour picker (`prefs.rulerColor`).
- **Item 52 - Dialogue highlighting.** `js/reader-main.js`: `wrapDialogue()` wraps quoted speech (“…”, «…», "…") in `span.cc-dlg` at chapter load (`paint()`) and unwraps with `page.normalize()` when turned off; `applyDialogue()` sets `html[data-dlg]` to `bg`, `color` or `bold` from `prefs.dialogue` / `prefs.dialogueStyle` and re-wraps on a toggle. `reader.html`: rules paint `q`, `blockquote`, `em`, `i`, `cite` and `.cc-dlg` in `#page` and `#ptbody` with an accent background, the link colour or weight 600. Text settings has a Dialogue highlight heading with the switch and style pick.
- `sw.js` bumped `cc-shell-v285` -> `cc-shell-v286` (the overlay id was renamed `#rulerbox` after the browser check showed the duplicate id with the settings checkbox `#ruler`; cache went on to `cc-shell-v287`). `PENDING_FEATURES.md` rows 51 and 52 marked done; `OVERVIEW.md` / `OVERVIEW.html` updated.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py`, `python tools/check_contrast.py`, pandoc rebuild, and a browser check of both features.

## Phase 210 - Flashcard icon in the selection bar (2026-12-23)
- The reader asked that the make-flashcard icon look like the Flashcards icon in the side icon rail.
- `js/reader-main.js` `showSelBar()`: the `data-do="card"` button now uses the same two rotated cards with a lightning bolt as the `data-tab="cards"` button in `reader.html`, so the selection bar and the rail show one icon. The bar's stroke rules (`#selbar .abtn svg`) already match the rail's (`fill:none;stroke:currentColor`).
- `sw.js` bumped `cc-shell-v287` -> `cc-shell-v288`. Backup: `backups/pre-cardicon-20261223-134252/`.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, and a browser check of the selection bar icon.

## Phase 211 - Readest batch 3: footnote popup (2026-12-23)
- Backed up changed files to `backups/pre-footnote-20261223-135653/`.
- **Item 55 - Footnote popup.** `reader.py` `_Clean._link()` keeps the EPUB footnote mark as `data-noteref="1"` when the link has `epub:type` or `role` with `noteref` / `doc-noteref`. `reader.html`: `#fnpop` small popup (header, `#fnbody`, `#fnclose`) with theme colours, added to the app-theme selector; CSS. `js/reader-main.js`: `isFootnoteLink()` (noteref mark, note-like fragment or class, link inside `sup`, short numeric mark), `fnNodeFrom()` (clone the target element, or the block around an empty anchor, without copying ids), `showFootnote()` (same chapter from `#page`; other chapter fetched with `fetchChapter()` and only the target element shown; falls back to `openLink()` when nothing is found) and `fnPlace()` (popup opens beside the link and stays on screen). The click handler intercepts footnote links in `#page`, `#linkpage` and `#ptbody` before the chapter-link handler; `Esc`, the × button, a click outside, a chapter change and another selection close it.
- `sw.js` bumped `cc-shell-v288` -> `cc-shell-v289`. The server was restarted to load `reader.py` (old PID 20376, new PID 8820).
- Docs: `PENDING_FEATURES.md` row 55 marked done; in-app Help updated for footnote popup, reading ruler, dialogue highlight, custom CSS, highlight styles, sleep timer and jump keys; new `Documentation/USER_GUIDE.md` + `USER_GUIDE.html` (full user manual); new `README.md` and `CONTRIBUTING.md`; `OVERVIEW.md` / `OVERVIEW.html` updated.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile reader.py server.py`, a direct `_Clean` test of `data-noteref`, pandoc rebuild, and a browser check of the same-chapter and cross-chapter footnote popups.

## Phase 212 - Readest batch 4: lookup auto-save and web cards, e-ink mode, reading status, quote QR and shapes (2026-12-23)
- Backed up changed files to `backups/pre-dict-20261223-143108/`.
- **Item 57 - Auto-save looked-up words with the sentence.** `js/reader-main.js`: `sentenceAt()`, `sentenceFromRange()` (walks up to the paragraph or sibling block and picks the sentence that holds the selection) and `sentenceFromQuote()` (same, from a saved mark's words); `lookup(word, sentence)` takes the sentence from the selection-bar Define button, the double-click handler and the annotation popover; a found meaning is saved to Vocabulary unless `prefs.autoSaveVocab === false`; `dictSaveButton()` keeps the sentence for the manual button too; `saveVocab()` sends `sentence`; `renderVocab()` and `renderMasterVocab()` show it under the meaning as `.ctx` (quoted, muted, with an accent rule). `reader.py`: `_clean_vocab()` keeps `sentence` (spaces squeezed, at most 600 chars); the duplicate update in `add_vocab()` and `add_master_vocab()` refreshes it; `add_master_from_book()` copies it; `vocab_cards()` includes it for the JSON export. Settings: **Dictionary & web search** heading in ☰ settings with **Auto-save looked-up words** (`#autosavevocab`) and a `#websearches` textarea (`prefs.webSearches`), synced in `syncSetPanel()`.
- **Item 58 - Wikipedia and Wiktionary cards, web lookups.** `server.py`: `dict_cards(word)` with the route `/api/dict/cards?word=`; `_wiki_card()` trims the Wikipedia summary REST response (title, extract, page URL, thumbnail, description); `_wikt_card()` strips HTML from the English Wiktionary definition API and keeps up to 4 parts of speech with 4 senses each; results cache in `user/dict-cards.json` (same 30-day TTL and size cap as the dictionary cache), and a stale copy is used when offline. `js/reader-main.js`: `webSearchList()` parses `prefs.webSearches` lines (`Name | URL` or `Name = URL`, URL must be http(s) and contain `%WORD%`; a bare URL takes the host as its name); `loadDictCards(word)` adds `#dcards` inside `#dbody` for every lookup result (found, not found or offline), shows Wiktionary and Wikipedia cards with **Open** links and the web search link chips. `reader.html`: `#dcards` card CSS; `#websearches` shares the Custom CSS textarea style; `.markcard .ctx` style.
- **Item 59 - E-ink mode switch.** `js/reader-main.js`: **E-ink mode** checkbox in the Theme panel (`#einkmode`, `prefs.eink`); `applyPrefs()` sets `html[data-eink="1"]`; `syncSetPanel()` and `flag()` wiring. `reader.html`: `#einkcss` style block at the end of the page turns off animation, transition, text-shadow and box-shadow everywhere, sets a white paper and black ink palette (both the reader variables and `#page`), removes shadows and greys pictures.
- **Item 60 - Quote share as QR code and card shapes.** `vendor/quotecard/qrcode.js`: qrcode-generator 1.4.4 (MIT, Kazuhiko Arase) added and loaded in `reader.html` before the card maker. `vendor/quotecard/cardengine.js`: `CARD_FORMATS` adds **Wide 16:9** (1600 x 900); Square and Portrait chips now say 1:1 and 4:5. `vendor/quotecard/cardmaker.js`: `prefs.qr` (default true, saved), **QR link to the site** checkbox (`#qm-qr`), `qrText()` (adds `https://` to a bare domain) and `drawQR()` (white rounded plate, 4-module quiet zone, black modules, bottom-right corner of the card, auto type number with a fixed-size fallback); `redraw()` calls it after `engine.drawCard()`. The checkbox is disabled when the quote has no URL or the library is missing.
- **Item 61 - Reading status.** `server.py`: `STATUS_PATH = HERE / "status.json"`, `STATUS_LABELS` (`reading`, `complete`, `abandoned`), `load_status()` (mtime cache) and `set_status()` (empty string clears); `POST /api/reading` with a `status` field validates and saves it; `status` is added to books in search rows, shelf rows and book details; `status.json` is in `USER_DATA_FILES` and validated on restore. `index.html`: `setStatus(key, status)`, a **Status** row in the details panel with Reading / Complete / Abandoned buttons (lit button clears), `[data-status]` in the click delegation.
- `sw.js` bumped `cc-shell-v289` -> `cc-shell-v292`. Server restarted for `server.py` (PID 8820 -> 18848 -> 21264 during the pass).
- Browser checks: looked-up words saved with the sentence (auto on), auto-save off respected, Wiktionary/Wikipedia cards and `%WORD%` web search links rendered, e-ink palette white/black with 0s transitions, QR plate drawn and removed with its switch, Wide 16:9 canvas 1600 x 900, reading status set and cleared from the details panel. Test state (test words, statuses, prefs, quote-card format) was restored.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, `node --check` on the three quote-card scripts, `python -m py_compile reader.py server.py`, `python tools/check_help.py`, `python tools/check_contrast.py`, pandoc rebuilds.

## Phase 213 - Command palette (item 64) (2026-12-23)
- Backed up changed files to `backups/pre-palette-20261223-150737/`.
- **Item 64 - Command palette.** `reader.html`: `#cmdpal` overlay styles in the `#einkcss` block (centred sheet, search input, list rows with group, label and hint, footer line). `js/reader-main.js`: `cmdList()` builds the commands from the current prefs and the reader's own buttons - side panel tabs (Contents, Search results, Marks and notes, Folds, Flashcards, Vocabulary, Quotes, Summary notebook), settings panels (Text, Page layout, Reading, Theme, Profiles), tools (Find in book, Read aloud, Auto-scroll, Focus mode, Help), settings (next page theme, E-ink mode, dialogue highlighting, reading ruler, auto-save looked-up words, bigger and smaller text). `cmdTab()` opens the side panel with `setSide(true)` before clicking a tab; `cmdClick()` clicks the same toolbar buttons; `cmdSet()` saves and applies a pref. `cmdBuild()`, `cmdOpen()`, `cmdRender()` (word filter over group, label and hint), `cmdMove()`, `cmdRun()`, `cmdClose()`. A capture-phase keydown listener opens or closes on `Ctrl/Cmd+Shift+P` and closes on `Esc` while the palette is open; the input handles arrows, PageUp/PageDown, Enter and Escape, and rows run on mousedown.
- `sw.js` bumped `cc-shell-v292` -> `cc-shell-v293`.
- Browser check: 25 commands listed, focus in `#cmdq`, filter `mark` showed Marks and notes and Folds, Enter opened the Marks tab and showed the side panel, `e-ink` toggled E-ink mode on and off with the label changing and a toast, Esc and the outside click closed the palette.
- Docs: `PENDING_FEATURES.md` row 64 done; `OVERVIEW.md` / `OVERVIEW.html` and `USER_GUIDE.md` / `USER_GUIDE.html` updated with the palette and shortcut.
- Checks passed: `node --check js/reader-main.js`, `node --check sw.js`, pandoc rebuilds.

## Phase 214 - Library fuzzy search (item 65) (2026-12-23)
- Backed up changed files to `backups/pre-fuzzy-20261223-151555/`.
- **Item 65 - Library fuzzy search.** `server.py`: `_fuzzy_vocab()` builds a word count of titles and author names across the active libraries and keeps it for 5 minutes; `_word_distance()` is a bounded edit distance that counts an adjacent swap as one edit (limit + 1 when too far); `correct_query()` fixes simple query words of 4+ letters (limit 1 up to 5 letters, 2 for longer; tokens with field prefixes or short words stay as typed) and picks the candidate at the smallest distance with the highest count, requiring the top count to be at least twice the next unless it is the only candidate; if all tokens are unchanged it returns an empty string. `do_search()` runs the correction only when the normal search found nothing and not all libraries failed, retries with the corrected query and returns the retry with `fuzzy: True` and `corrected` when it finds books. `index.html`: the count line appends `no exact match, showing “…”` when `data.fuzzy` is set.
- `sw.js` bumped `cc-shell-v293` -> `cc-shell-v294`. Server restarted for `server.py` (PID 21264 -> 17660 -> 21580 -> 21788 during the pass).
- Checks: `/api/search?q=potetr` gave 92 books with `fuzzy: true, corrected: "potter"` (same 92 as the exact `potter` search); `manifstation` -> `manifestation` (36 either way); `programmng` -> `programming`; `zzzzqqqq` stayed at 0 with no correction. Browser check in the library: searching `potetr` showed `92 books · 147.1 ms · no exact match, showing “potter”`; clearing the box returned to 16,928 books.
- Docs: `PENDING_FEATURES.md` row 65 done; `OVERVIEW.md` / `OVERVIEW.html` and `USER_GUIDE.md` / `USER_GUIDE.html` updated.
- Checks passed: `python -m py_compile server.py`, pandoc rebuilds.

## Phase 215 - README for GitHub and screenshots (2026-12-23)
- Backed up `README.md` and the docs to `backups/pre-readme-20261223-154044/`.
- The reader asked for a proper `README.md` for GitHub (the app is much more than a search front-end now) and real screenshots to attract forks.
- New `README.md`: headline and intro, hero image, contents list, five screenshot sections with captions (Library, Reader, Dictionary lookup, Command palette, Quote card maker), grouped feature list (Library, Reader, Study and sharing tools, Offline/privacy/extras), requirements, quick start, project structure table, "How it is built" (no build step, Python standard library, cache-first PWA, JSON state, vendored libraries, code size), Contributing steps with good first areas, Documentation links, credits and MIT license with vendor license pointers.
- New screenshots in `Documentation/screenshots/git/`, all 1440 x 900 PNG from a clean headless Chrome (no panel badge, fresh profile, real app data): `library.png` (list, filters, Continue reading, details with Status), `reader.png` (paged EPUB with Contents), `lookup.png` (dictionary popup with Wiktionary and Wikipedia cards), `palette.png` (command palette), `quote-card.png` (quote card maker, Wide 16:9, QR on the card). The test lookup word was deleted from reader state afterwards.
- Checks: all five images opened and reviewed; image paths in the README match the files; git status shows only README, the docs and the new screenshot folder.

## Phase 216 - Screenshot script for the README (2026-12-23)
- Backed up `README.md`, `CONTRIBUTING.md` and the docs to `backups/pre-shotscript-20261223-155506/`.
- The reader asked for a small script in `tools/` that regenerates the README screenshots with headless Chrome, and for the new README to be pushed.
- New `tools/shoot_readme.cjs` (Node 22+, no packages): finds Chrome, Edge, Brave or Chromium (`--chrome` or `CHROME` overrides it; checks the usual paths on Windows, macOS and Linux); starts it headless on a free port with a throwaway temp profile; drives it over the built-in WebSocket (CDP) at 1440 x 900; saves `library.png`, `reader.png`, `lookup.png`, `palette.png`, `quote-card.png` into `Documentation/screenshots/git/` (or `--out`); kills the browser and deletes the profile. `--url` points at another server address.
- How it stays safe and repeatable: it refuses to run when the app is not reachable; it picks the books from `/api/search` (first EPUB with prose for the reader, same book and cover for the quote card); `Page.addScriptToEvaluateOnNewDocument` turns `prefs.autoSaveVocab` off in the throwaway profile, so the lookup shot does not touch reader state; the test paragraph is removed, the dictionary popup and quote card are closed; the reader turns pages with `ArrowDown` until a chapter has two long paragraphs and no table (front matter is skipped), opens the side panel with `S` and the Contents tab; the quote is a real paragraph from that chapter; the quote card switches to Wide 16:9 so the QR plate shows. A warning is printed when the Wiktionary/Wikipedia cards do not load.
- Ran the script three times. The first run failed because the first EPUB's opening chapter was too short; fixed with the prose check. The second showed a title-page table (the first `Acknowledgements` text); fixed by requiring two long paragraphs and no table, and by opening the side panel. The final run refreshed all five images: reader book `#2Sides: My Autobiography` (Acknowledgements chapter, Contents panel shown), lookup cards loaded, QR on the card. Verified that no word was added to reader state and that every image is 1440 x 900.
- Docs: `README.md` (project structure row and a "Refresh the README screenshots" section under Contributing), `CONTRIBUTING.md` (tools row and checks note), `BUILD_LOG.md`, `CHECKLIST.md`, both `done by Beam.md`.

## Phase 217 - Two more README screenshots: Covers view and Statistics (2026-12-23)
- Backed up `README.md` and the docs to `backups/pre-shotscript2-20261223-160640/`.
- The reader asked for two more README screenshots in `tools/shoot_readme.cjs`: the Covers view and the book-details Status row or library Statistics. Statistics was chosen; the Status row is visible in `library.png`.
- `tools/shoot_readme.cjs`: the header comment and the final message now say seven PNGs. A second library block opens a fresh library page, clicks `[data-booksview="grid"]`, waits for at least six cover images and saves `covers.png`; then it clicks `#statsBtn` and waits (up to 30 s) until `#statsNote` stops saying "Reading the libraries…" and `#statsBody` has text, then saves `stats.png`. `openPage()` now adds a script to every throwaway page that blocks non-GET writes to `/api/ui` (fetch and `sendBeacon`), so view switches and panel toggles made for the shots are not saved to `user/ui-state.json`. A warning is printed if the Statistics card did not fill in time.
- Found and fixed while testing: the Covers click from the earlier run had been saved to `user/ui-state.json` (`library.booksView: "grid"`), so the next run opened the library in Covers view and `library.png` was wrong. The saved view was set back to `list` and the `/api/ui` write guard keeps it that way; verified after the final run that `booksView` is still `list`.
- Final run: all seven PNGs refreshed at 1440 x 900. Viewed `library.png` (List view, details with the Status row), `covers.png` (cover grid) and `stats.png` (Library at a glance: 16,928 books across 15 libraries, formats, ratings, decades, by library).
- Docs: `README.md` gained Covers view and Statistics screenshot sections and now lists seven PNGs in "Refresh the README screenshots"; `CHECKLIST.md` and both `done by Beam.md` updated.

## Phase 218 - Reading statistics upgrade (item 62) (2026-12-23)
- Backed up `reader.py`, `server.py`, `index.html`, `js/reader-main.js`, `sw.js`, the docs and `user/reading-record.json` to `backups/pre-stats62-20261223-162302/`.
- `reader.py`: `_save_record()` helper. `_record_summary()` now also returns `longest_streak`, `avg_daily_minutes` (average on a day you read), `avg30_minutes` (average per day over the last 30 days), `wpm`, `heatmap` (last 26 weeks from Monday, `minutes` by day), `books` (time and words per book), `today.words` and `total.words`. Reading speed uses only time that came with a word count. `add_reading(seconds, pages, key=None, title=None, words=0)` adds the session to today, the book's time in that day (`books[key] = {seconds, words}`) and `titles[key]`. `edit_record_books(op, key, target)` merges one book into another (time, words and title move) or deletes a book's time and words from every day and from the daily totals; a day that becomes empty is removed.
- `server.py`: `POST /api/reading-record` passes `key`, `title` and `words`; new `POST /api/reading-record/books` `{op: "merge", key, to}` / `{op: "delete", key}` returns the new summary or a 400 message. `_valid_user_json()` accepts `words`, per-day `books` and top-level `titles` in a restored `user/reading-record.json`.
- `index.html`: the Reading record menu (`#recordMenu`, now 390 px wide with a scroll limit) shows eight stats (today minutes and pages, current and longest streak, average per reading day, average per day over 30 days, WPM, all time), the 26-week calendar grid (`.hom`, theme accent tinted by minutes), the last 7 days, and **Time per book** rows with a **Merge into…** select, **Merge** and **Delete** buttons (`POST /api/reading-record/books`, with a confirm step).
- `js/reader-main.js`: `recPageWords()` counts the words on the sheet over its screens; `recPage(words)` and `goPage()` pass the words for the page just read; `recFlush()` sends `words`, `key` and `title` (`recTitle()`).
- `sw.js`: cache `cc-shell-v295`.
- Checks: `python -m py_compile reader.py server.py`; `node --check js/reader-main.js sw.js`; `tools/check_help.py` (81 keys); `tools/check_contrast.py`; a temp-file test of legacy data, adds, merge, delete and errors; server restarted; HTTP checks of `GET /api/reading-record`, a bad operation (400), merge and delete against temporary book rows (the real `user/reading-record.json` was restored afterwards); a headless 1440 x 900 look at the open Reading record menu (8 stats, 182 calendar cells, 3 book rows). The new reader word count itself was not run live.
- Docs: `README.md` (Reading record bullet), `USER_GUIDE.md`, `OVERVIEW.md`, `PENDING_FEATURES.md` (row 62 done, cache note), both `done by Beam.md`; `USER_GUIDE.html` and `OVERVIEW.html` rebuilt with pandoc; the repository-root `README.md` was synced again.

## Phase 219 - Editable word in the lookup popup (2026-12-23)
- Backed up `js/reader-main.js` and `reader.html` to `backups/pre-editword-20261223-173500/`.
- `js/reader-main.js`: the `#dict` header now holds an editable `#dword` input (instead of a fixed bold word) plus a `#dgo` button. Enter in the field, or a click on the button, calls `lookup()` again with the new word. Escape closes the popup.
- `reader.html`: CSS for `#dict .dhead input.dword` and `#dict .dhead button.dgo`.
- `sw.js`: cache `cc-shell-v295` -> `cc-shell-v296`.
- Docs: `USER_GUIDE.md` + `.html`, `CHECKLIST.md`, both `done by Beam.md`.
- Checks: `node --check js/reader-main.js`; `pandoc` rebuild of `USER_GUIDE.html`.

## Phase 220 - Top-toolbar icons follow the theme (2026-12-23)
- Backed up `reader.html` to `backups/pre-iconcolor-20261223-174500/`.
- `reader.html`: the quote-card and speed-read icons used fixed fills (`#FFD700`, `#B40101`); both are now `currentColor`, so every icon in the top toolbar follows `--head-text` and stays visible on any theme.
- `sw.js`: cache `cc-shell-v296` -> `cc-shell-v297`.
- Docs: `CHECKLIST.md`, both `done by Beam.md`.
- Checks: visual change only; no code syntax to check.

## Phase 221 - Zettelkasten notes (2026-12-23)

- Added a Zettelkasten note box: atomic notes kept across all books.
- Each zettel has an id, title, body, tags, links to other zettels, and an
  optional source (book, chapter, quote). Backlinks are computed.
- Storage: new top-level `zettels` list in `reader-state.json`.
- Backend: `reader.py` functions (zettels, add_zettel, update_zettel,
  delete_zettel, zettel_backlinks, export_zettels) and server routes
  `/api/reader/zettels`, `/api/reader/zettel`, `/api/reader/export-zettels`.
- Frontend: new "Zettelkasten" tab in the reader side panel, a list of cards
  with tags, links and backlinks, an add/edit dialog, delete, and export to
  Markdown, JSON and CSV.
- `sw.js`: cache `cc-shell-v297` -> `cc-shell-v298`.
- Backed up to `backups/pre-zettel-20261223-190049/`.

## Phase 222 - Zettelkasten in the side rail (2026-12-23, reviewed 2026-12-24)

- The Zettelkasten entry is a tab on the reader side rail, marked with the
  svgrepo `z-letter` icon. The icon uses `currentColor`, so it follows the
  theme.
- Clicking the **Z** opens the Zettelkasten pane in the side panel, like
  Contents, Quotes and the other tabs. The pane has **+ Zettel**, the list of
  notes and the export row (Markdown, JSON, CSV).
- The add/edit dialog (`#zetteldlg`) uses the modal overlay and theme colours,
  with smaller serif/sans type. `Esc` closes it and `Ctrl + Enter` saves it.
- The short-lived right-hand slide panel and top-toolbar button were removed.
- The reader Help overlay now has a Zettelkasten section; the docs describe
  the rail tab, the dialog and the export.
- Cleanup: removed dead drawer CSS and functions, and fixed the source label
  when only the chapter title is present.
- `sw.js`: cache `cc-shell-v298` -> `cc-shell-v303` (through v299-v302 while
  the Zettelkasten UI settled).
- Backed up to `backups/pre-zettelslide-20261223-195502/` and
  `backups/pre-zettelreview-20261224-100146/`.

## Phase 223 - Reading presets Phase 1: labels and presets (backend) (2026-12-24)

- Backed up `reader.py`, `server.py`, `BUILD_LOG.md`, `PENDING_FEATURES.md`,
  `CHECKLIST.md` and both `done by Beam.md` to
  `backups/pre-reading-labels-p1-20261224-105249/`.
- `reader.py`: annotations now accept optional `cat`, `label` and `preset` ids
  (lower-case letters, digits, `-` and `_`, max 32 chars). Old highlights need
  no migration. `_clean_ann`, `add_annotation`, `update_annotation` and
  `all_notes` carry the fields. A plain add on the same span keeps an existing
  label.
- `reader.py`: three built-in presets: `standard` (no categories, default),
  `study` (Key idea `!`, Question `?`, Quote `“`) and `fiction` (Character `C`,
  Plot `P`, Feeling `F`, Language `L`). Each category has a default style, a
  1-3 character margin tag and four labels with a preset colour.
- `reader.py`: `save_prefs` accepts `preset` only when it matches a built-in id.
  `book_state` returns the effective `preset` (`standard` when unset).
  `reading_presets()` returns a copy of the built-in list.
- `reader.py`: Markdown, notes-app, text and HTML exports add an optional
  Category / Label line. It uses the annotation's saved preset, or the book
  preset when the annotation has none. `all_notes` adds raw ids plus resolved
  `category_name` and `label_name`.
- `server.py`: `GET /api/reader/presets` returns the built-in presets and the
  default id. Library-wide notes search matches category and label names.
- No reader UI or asset changes in this phase. `sw.js` stays at
  `cc-shell-v303`. The label picker and margin tags are Phase 2 and 3.
- Checks: `python -m py_compile reader.py server.py`; temp-file tests for
  presets, validation, prefs, add/extend/update/clear, `all_notes`, exports and
  `notes_search` passed. The running server was not restarted, so the new
  endpoint is not live-tested yet.

## Phase 224 - Reading presets Phase 2: reader labels and preset picker (2026-12-24)

- Backed up `reader.html`, `sw.js`, `js/reader-main.js`, `BUILD_LOG.md`,
  `CHECKLIST.md`, `PENDING_FEATURES.md`, `OVERVIEW.md`/`.html`,
  `USER_GUIDE.md`/`.html`, `README.md` and both `done by Beam.md` to
  `backups/pre-reading-labels-p2-20261224-112547/`.
- `js/reader-main.js`: reads `/api/reader/presets` at start and keeps the last
  good list in localStorage for offline use. `currentPresetId()` uses the
  book's saved `preset`, then `prefs.preset`, then `standard`.
- Marks and notes: a new **Reading preset** menu sets the preset for this book
  and saves `prefs.preset` through `/api/reader/prefs`. Existing highlights do
  not change. A short hint lists the categories in the active preset.
- Selection bar: with Study or Fiction, a **Label…** menu lists the active
  preset's categories and labels. Pick a label to save the highlight with that
  category, label, colour and category style. Standard shows a disabled Label
  menu with a hint. Reflow and PDF highlights both save the fields.
- Highlight popup: shows the saved label badge and a category/label menu. A
  new label updates category, label, preset, colour and style; **No label** or
  **Clear label** clears `cat`, `label` and `preset`. A highlight labelled
  under an older preset keeps that preset for editing.
- Marks list: each labelled highlight shows a coloured badge with the category
  tag, category name and label name. Search matches words, category names and
  label names as well as old raw ids. A new **All labels** menu filters to one
  label, labels from other saved presets, or **No label**.
- `reader.html`: CSS for the new controls in theme colours, the preset row and
  label filter in `#markspane`, and the Help overlay section on presets and
  labels.
- `sw.js`: cache `cc-shell-v303` -> `cc-shell-v304`.
- Docs: README feature bullet, USER_GUIDE Markdown and HTML, OVERVIEW Markdown
  and HTML, PENDING_FEATURES, CHECKLIST, BUILD_LOG and both done by Beam files.
- Checks: `node --check js/reader-main.js`, `node --check sw.js`,
  `python -m py_compile reader.py server.py` and `tools/check_help.py` (81 keys)
  passed. The local server was stopped (old PID 18400) and started again from
  `calibre-crawler`. Live `GET /api/reader/presets` returned HTTP 200 with
  `standard` (0 categories), `study` (3) and `fiction` (4), and `sw.js` serves
  `cc-shell-v304`. UI not clicked through in a browser.

## Phase 225 - Reading presets: Memoir preset (2026-12-24)

- Backed up `reader.py`, `reader.html`, `sw.js`, `js/reader-main.js` and the
  docs to `backups/pre-reading-labels-memoir-20261224-115723/`.
- `reader.py`: added built-in `memoir` preset, name **Memoir**, for
  autobiography and life stories. Four categories: People (`@`: Family,
  Friend, Rival, Mentor), Turning point (`!`: Choice, Loss, Success, Change),
  Feeling (`F`: Joy, Sad, Anger, Funny), Lesson (`L`: Insight, Belief, Regret,
  Advice). Each category has a style and each label has a preset colour.
- `js/reader-main.js`: the Standard hint and the disabled selection-bar title
  now name Study, Fiction or Memoir.
- `reader.html`: the Help overlay lists Memoir as the preset for autobiography
  and life stories.
- `sw.js`: cache `cc-shell-v304` -> `cc-shell-v305`.
- Docs: README, USER_GUIDE (md/html), OVERVIEW (md/html), PENDING_FEATURES,
  CHECKLIST, BUILD_LOG and both done by Beam files.
- Checks: `python -m py_compile reader.py server.py`, `node --check` on
  `reader-main.js` and `sw.js`, `tools/check_help.py` (81 keys) and a Python
  preset check passed (Standard 0 categories, Study 3, Fiction 4, Memoir 4
  with 16 labels). Local server restarted; live `GET /api/reader/presets`
  returned HTTP 200 with all four presets, and `sw.js` serves `cc-shell-v305`.

## Phase 226 - Reading presets: Technical, Self-Help and Spiritual (2026-12-24)

- Backed up `reader.py`, `reader.html`, `sw.js`, `js/reader-main.js` and the
  docs to `backups/pre-reading-labels-more-presets-20261224-120701/`.
- `reader.py`: added three built-in presets after Memoir:
  - `technical` (**Technical**): Concept (`C`), Method (`M`), Problem (`?`),
    Reference (`R`), 16 labels.
  - `selfhelp` (**Self-Help**): Habit (`H`), Mindset (`M`), Action (`!`),
    Lesson (`L`), 16 labels.
  - `spiritual` (**Spiritual**): Teaching (`T`), Practice (`P`), Experience
    (`E`), Passage (`“`), 16 labels.
- `js/reader-main.js`: the Standard hint and disabled Label title now say
  "a labeled preset" instead of naming a fixed list of presets.
- `reader.html`: Help overlay lists all seven presets: Standard, Study,
  Fiction, Memoir, Technical, Self-Help and Spiritual.
- `sw.js`: cache `cc-shell-v305` -> `cc-shell-v306`.
- Docs: README, USER_GUIDE (md/html), OVERVIEW (md/html), PENDING_FEATURES,
  CHECKLIST, BUILD_LOG and both done by Beam files.
- Checks: `python -m py_compile reader.py server.py`, `node --check` on
  `reader-main.js` and `sw.js`, `tools/check_help.py` (81 keys) and a Python
  preset check passed (seven presets; Technical, Self-Help and Spiritual each
  have 4 categories and 16 labels; all styles, tags and colours valid). Local
  server restarted; live `GET /api/reader/presets` returned HTTP 200 with all
  seven presets, and `sw.js` serves `cc-shell-v306`. UI not clicked through in
  a browser.

## Phase 227 - Reading presets: custom preset editor (2026-12-24)

- Backed up `reader.py`, `server.py`, `reader.html`, `sw.js`,
  `js/reader-main.js` and the docs to
  `backups/pre-reading-custom-presets-20261224-122832/`.
- `reader.py`: custom presets live in `user/reading-presets.json`.
  `custom_presets()` reads and checks the file (with an mtime cache).
  `save_custom_presets()` checks a list and writes it: each preset needs a
  name and at least one category with one label; a preset gets a safe id
  (`custom-<name>`, made unique); categories and labels get safe ids; styles
  fall back to `highlight`; tags are cut to 3 characters; colours are Yellow,
  Green, Blue, Pink or `#rrggbb`; limits are 30 custom presets, 8 categories
  and 12 labels per category. `reading_presets()` returns the seven built-ins
  then the custom presets, and `_preset_for`, `_clean_preset`, `prefs.preset`
  and `_annotation_names` now accept custom ids, so exports, notes search and
  labels resolve custom preset names too.
- `server.py`: `GET /api/reader/presets` returns built-ins plus custom
  presets; new `POST /api/reader/presets` with `{"presets": [...]}` saves the
  custom list and returns every preset.
- `reader.html`: **Edit** button beside the **Reading preset** menu, the
  `#preseteditor` dialog and theme-coloured CSS, and a Help overlay paragraph
  on your own presets.
- `js/reader-main.js`: preset editor. The list view shows your presets with
  **Edit** and **Delete**, and built-in presets with **Copy**. The form has a
  preset name, categories (name, tag up to 3 characters, style) and labels
  (name, Yellow/Green/Blue/Pink or any custom colour); add and remove
  categories and labels; **Save preset** saves through
  `POST /api/reader/presets` and updates the shared preset list and the
  offline cache. The preset menu, selection-bar **Label…** picker, popup
  label menu, badge list, search and **All labels** filter all use custom
  presets at once. Old highlights stay as they are. Deleting a custom preset
  keeps highlights with their words and colour; their label names fall back
  to raw ids.
- `sw.js`: cache `cc-shell-v306` -> `cc-shell-v307`.
- Docs: README, USER_GUIDE (md/html), OVERVIEW (md/html),
  PENDING_FEATURES, CHECKLIST, BUILD_LOG and both done by Beam files.
- Checks: `python -m py_compile reader.py server.py`, `node --check` on
  `reader-main.js` and `sw.js`, `tools/check_help.py` (81 keys) and a Python
  test with a temp presets file passed (save, ids, colours, duplicates,
  validation errors, resolve names, delete). Local server restarted; live
  `GET` and `POST /api/reader/presets` checked with a temp custom preset,
  then the test preset was removed. `sw.js` serves `cc-shell-v307`. UI not
  clicked through in a browser.

## Phase 228 - Feature file, overview, changelog and standing docs rule (2026-12-24)

- Backed up `features.txt`, `OVERVIEW.md`/`.html`, `CONTRIBUTING.md`,
  `MASTER_PROMPT.md`, `BUILD_LOG.md`, `CHECKLIST.md` and both `done by Beam.md`
  files to `backups/pre-docs-rule-20261224-124703/`.
- `Documentation/features.txt`: appended the custom reading preset editor
  request as done (Phase 227).
- `Documentation/OVERVIEW.md`: date set to 2026-12-24, at-a-glance study line
  and file tree mention the preset editor, changelog and feature file, and a
  spacing typo is fixed. `OVERVIEW.html` rebuilt from the Markdown.
- New `Documentation/CHANGELOG.md`: dated user-facing feature entries for
  Phase 227 (custom preset editor), Phases 223-226 (reading presets and
  labels) and recent 2026-12-23 features, with a pointer to `BUILD_LOG.md`.
- Standing rule recorded in `CONTRIBUTING.md`, `MASTER_PROMPT.md` and new
  `AGENTS.md`: after every feature, update `features.txt`, `OVERVIEW.md`
  (and HTML), `CHANGELOG.md` and the other docs.
- Checks: pandoc rebuilt `OVERVIEW.html`; `python tools/check_help.py` passed;
  no app HTML, JS or CSS changed, so the cache stays `cc-shell-v307`. UI not
  checked.

## Phase 229 - library stays open when the Moon+ book opens at start (2026-12-24)

- **The change.** `index.html` `boot()` called `location.replace("/reader?key=...")`
  when a Moon+ book was waiting, so the library page was lost. Now it opens
  `/reader?key=...` in a new window with `window.open(..., "_blank")` and
  continues to load the library. The main library window stays open.
- **If the browser blocks the new window.** `window.open` then returns null.
  The library stays open and a bar under the header (`#lastbookbar`,
  `#lastbooklink`) gives a one-click link to the book. The bar uses theme
  colours and has a close button.
- **Cache and backup.** `sw.js` `cc-shell-v307` -> `cc-shell-v308`.
  Backups in `backups/pre-open-library-20261224-130952/`.
- **Docs.** `features.txt`, `CHANGELOG.md`, `OVERVIEW.md`/`.html`,
  `USER_GUIDE.md`/`.html`, `README.md`, this log, `CHECKLIST.md` and both
  `done by Beam.md` files.
- **Checks.** Inline library script and `sw.js` pass `node --check`;
  `tools/check_help.py` passed; live `sw.js` serves `cc-shell-v308`. The
  launch with a waiting Moon+ book was not tried in a browser; the bar and
  the new window are not viewed.

## Phase 230 - Edit built-in reading presets in place (2026-12-24)

- **Built-in presets can be edited.** In the preset editor (Marks and notes,
  **Edit** beside the **Reading preset** menu), each labeled built-in preset
  (Study, Fiction, Memoir, Technical, Self-Help, Spiritual) now has an
  **Edit** button. Standard stays plain and has no Edit button. The editor
  opens the built-in's categories and labels; you can add, rename, remove and
  restyle them.
- **Saved as an override.** `reader.py`: `_clean_custom_presets()` now
  accepts a custom entry whose id is a built-in id and marks it
  `override: true` (a second entry with the same id is renamed as before).
  `reading_presets()` puts the override in the built-in's place in the list;
  `_preset_for()` checks the override before the built-in, so label names,
  badges, filters, exports and notes search use the edited categories.
  Delete the edit (same `user/reading-presets.json`) to restore the original.
- **UI.** `js/reader-main.js`: the built-in rows have **Edit**; the edit
  keeps the built-in id, the list shows it under **Your presets** with
  "edited built-in", and its Delete asks to restore the original. The editor
  hint no longer says built-ins cannot be changed. `reader.html` Help
  overlay updated. Old marks keep their preset id; an edited preset changes
  the names shown on old marks that use it.
- **Cache and backup.** `sw.js` `cc-shell-v308` -> `cc-shell-v309`.
  Backups in `backups/pre-edit-builtin-presets-20261224-132955/`.
- **Docs.** `features.txt`, `CHANGELOG.md`, `OVERVIEW.md`/`.html`,
  `USER_GUIDE.md`/`.html`, `README.md`, this log, `CHECKLIST.md`,
  `PENDING_FEATURES.md` and both `done by Beam.md` files.
- **Checks.** `reader.py` and `server.py` pass `py_compile`; a temp-file
  Python test checked override save, merge order, label names, duplicate
  rename, delete restore and strict errors; `js/reader-main.js` and `sw.js`
  pass `node --check`; `tools/check_help.py` passed. The editor dialog was
  not clicked through in a browser.

## Phase 231 - optional Spines view in the library (2026-12-24)

- **The change.** `index.html`: a fourth view button **▥ Spines** beside
  List, Covers and Mosaic. In Spines view each book is drawn as a book spine
  standing on a shelf: the width, height and colour come from a hash of the
  book key (so a book keeps the same spine on every visit), the title and
  author run top to bottom with vertical writing, and a progress bar sits at
  the foot. The shelf is a theme-coloured plank under each row of spines.
- **Interactions.** Click selects the book and opens the detail panel,
  double-click opens it, keyboard j/k and arrow keys move the selection.
  Search, filters, sorting, shelf views and paging work as in the other
  views. `.spinecard` is included in the row, select, keyboard, mark-all-unread
  and clear-all selectors.
- **Saved choice.** `booksView` accepts `spines` in `state`, `applyUiLook`
  and `/api/ui` (`crawlerBooksView` in `localStorage`). The view stays
  optional: the default is still List.
- **Help overlay.** The library Help block now covers List, Covers, Mosaic
  and Spines.
- **Cache and backup.** `sw.js` `cc-shell-v309` -> `cc-shell-v310`. Full zip
  backup `backups/pre-spines-view-20261224-1423.zip`; changed files copied
  to `backups/pre-spines-view-20261224-1430/`.
- **Docs.** `features.txt`, `CHANGELOG.md`, `OVERVIEW.md`/`.html`,
  `USER_GUIDE.md`/`.html`, `README.md`, this log, `CHECKLIST.md`,
  `PENDING_FEATURES.md` and both `done by Beam.md` files.
- **Browser check of Phase 230 (done before this work).** Opened `/reader`,
  opened Marks and notes, clicked **Edit** by the Reading preset menu, edited
  the built-in **Study** preset (renamed its first label to "Key idea
  edited") and saved. The server saved an override with id `study` and
  `override: true` in `user/reading-presets.json`; the list showed "Study …
  edited built-in" under **Your presets**. The presets file was then restored
  to its previous content (`custom-fiction` and `custom-fiction-2` only).
- **Checks.** Inline library script and `sw.js` pass `node --check`;
  `tools/check_help.py` passed; pandoc rebuilt `OVERVIEW.html` and
  `USER_GUIDE.html`. Browser check: switched the library to Spines (46
  spines drawn, 4 per row and on), clicked a spine to select it (detail
  panel opened), reloaded and the Spines view came back; the view was then
  set back to Covers, which was the saved view before the test. Spines
  view seen in a screenshot.

## Phase 232 - Thought category; remove in-place edit of built-in presets (2026-12-24)

- **The change.** `reader.py`: removed the override mechanism for built-in presets (`_clean_custom_presets`, `reading_presets()`, `_preset_for()` back to their pre-Phase-230 form). Built-in presets can no longer be edited in place; only custom presets can be edited or deleted. Added a **Thought** category (labels Holistic, Practical, Critical, Analytical, Creative, Convergent) to the Fiction, Memoir and Self-Help presets. `js/reader-main.js`: preset editor no longer shows an Edit button on built-in presets (only Copy), no "edited built-in" label, and the delete confirm message is the simple one. Subtitle says built-in presets cannot be changed. `sw.js`: `cc-shell-v310` -> `cc-shell-v311`.
- **Backups.** `backups/pre-remove-preset-edit-20261224/` (reader.py, reader-main.js).
- **Checks.** `py_compile reader.py server.py`, `node --check sw.js`, `node --check js/reader-main.js`, and a temp Python check of `reading_presets()` (Thought present in Fiction, Memoir, Self-Help with six labels; no override entries).

## Fix - Thought category not showing in presets (2026-12-24)

- **The change.** `js/reader-main.js`: versioned the cached reading-presets localStorage key from `crawlerReadingPresets` to `crawlerReadingPresets-v2` and cleared the stale key on load, so the reader fetches the current preset list (with the Thought category) instead of using a stale cached copy. `sw.js`: `cc-shell-v311` -> `cc-shell-v312`.
- **Checks.** `node --check js/reader-main.js`, `node --check sw.js` passed.

## Phase 233 - Verify Phase 232, fix preset Help text, remove dead code (2026-12-25)

- **Verified.** Live `GET /api/reader/presets` returned Thought (Holistic, Practical, Critical, Analytical, Creative, Convergent) in Fiction, Memoir and Self-Help; built-ins show no Edit button, only Copy; `crawlerReadingPresets-v2` cache key and stale-key cleanup are in place.
- **Bug fixed.** `reader.html` Help overlay still told the reader to edit a built-in preset in place ("edited built-in"). It now says built-in presets cannot be changed and to use Copy.
- **Dead code removed.** `js/reader-main.js`: unused `charIndexAtPoint`, `findFoldScroll`, `ttsInitials`. `reader.py`: unused `zettel_backlinks`. `server.py`: unused `LIB_SOURCES`. `reader.html`: unused `#toccount` span. `sw.js`: `cc-shell-v312` -> `cc-shell-v313`.
- **Docs and repo.** Internal docs stay in `intDocs/` (now in `.gitignore`, root `done by Beam.md` merged there and removed from git). README, CONTRIBUTING and AGENTS point to the new internal doc paths. Moved internal docs are removed from git.
- **Backups.** `backups/pre-verify-cleanup-20261225-093116/`.
- **Checks.** `py_compile reader.py server.py`, `node --check sw.js`, `node --check js/reader-main.js`, `node tools/...` inline script check, `python tools/check_help.py`.

## Phase 234 - realistic spines, covers and mosaic (2026-12-25)

- **The change.** `index.html`: in Spines view `spineWidth(b)` sets the spine width from the book file size (`b.size`) as a page-count stand-in on a log scale: about 40 KB -> 22 px, about 4.8 MB -> 60 px. The minimum width of 22 px keeps one line of the 11 px title text visible. `spineHTML()` uses it instead of the hash width; height and colour still come from the hash. Spines gain a cloth texture, two headbands, rounded edges, inset highlights and a shelf shadow. Covers and mosaic tiles (`.coverpic`) gain a cover mock: spine groove on the left, page block on the right, shaded edges, layered shadow and a small lift on hover (off with reduced motion). The library Help text, `OVERVIEW.md`, `USER_GUIDE.md`, `README.md` and `CHANGELOG.md` note the new spine thickness and the book look.
- **Cache and backup.** `sw.js` `cc-shell-v313` -> `cc-shell-v314`; backup `backups/pre-realistic-views-20261225-102308/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The views were not opened in a browser.

## Phase 238 - Matangi spine title (2026-12-25)

- **The change.** `index.html`: added an `@font-face` rule for the shipped Matangi 300 file (`/vendor/quotecard/fonts/card/matangi-300.woff2`). `.spinetitle` now uses `300 13px/1.25 Matangi` with Atkinson Hyperlegible as the next fallback, so the title is lighter than the earlier bold face. The author stays regular Atkinson Hyperlegible.
- **Cache and backup.** `sw.js` `cc-shell-v317` -> `cc-shell-v318`; backup `backups/pre-matangi-title-20261225-105512/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The view was not opened in a browser.

## Phase 239 - spine gradient from the cover (2026-12-25)

- **The change.** `index.html`: `coverTint()` now keeps the cover's coloured pixels, sorts them by brightness, and averages the darker third and the lighter third (`avgPixels`, `tintFor`). Those two colours set `--sb` and `--sb2`, and `.spine` uses `linear-gradient(180deg, var(--sb), var(--sb2))` instead of a flat colour. If the two colours are within 28 levels, the darker one is darkened and the lighter one lightened so the gradient stays visible. Ink and band still come from the overall cover average.
- **Cache and backup.** `sw.js` `cc-shell-v318` -> `cc-shell-v319`; backup `backups/pre-spine-gradient-20261225-105754/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The view was not opened in a browser.

## Phase 240 - spine corners, one band, face-out newest book on a shelf (2026-12-25)

- **The change.** `index.html`: `.spine` border radius reduced from `4px 6px 3px 3px` to `2px 2px 1px 1px`. The lower dark band (`.spine::after`) is removed, so only the top band (`.spine::before`) remains. In `renderRows()`, when the list is a shelf view (`state.shelfView` set) and the view is Spines, the first book renders with `coverHTML()` (a face-out cover on the shelf plank) instead of `spineHTML()`. That book is the last opened for Continue reading and the last added for Favorites and To be read. New CSS under `#rows.view-spines .covercard` sizes the face-out cover and gives it the same shelf plank. Help text and public docs updated.
- **Cache and backup.** `sw.js` `cc-shell-v319` -> `cc-shell-v320`; backup `backups/pre-spine-tweaks-20261225-112157/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The view was not opened in a browser.

## Phase 241 - face-out last added book, hover cover on a spine (2026-12-25)

- **The change.** `index.html`: in Spines view `renderRows()` now picks one face-out book on each fresh render: the first book in a shelf view, and in the main library the book with the newest `added` date in the loaded list. `spineHTML()` adds a hidden `.spineface` cover image sized to the spine height. On hover (or focus within) the cover turns in place from edge-on (`rotateY(-90deg)`) to face-on over the spine (`z-index:5`, `pointer-events:auto` only while shown), with a transform and opacity transition and no layout shift. Reduced motion skips the turn. Help text and public docs updated.
- **Cache and backup.** `sw.js` `cc-shell-v320` -> `cc-shell-v321`; backup `backups/pre-spine-hover-20261225-113534/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The view was not opened in a browser.

## Phase 242 - bigger hover cover (2026-12-25)

- **The change.** `index.html`: the `.spineface` cover height in `spineHTML()` is now `ht * 1.35` (about 205 to 289 px tall) instead of the spine height, so the cover shown on hover is 35%% bigger.
- **Cache and backup.** `sw.js` `cc-shell-v321` -> `cc-shell-v322`; backup `backups/pre-hover-size-20261225-114009/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` passed. The view was not opened in a browser.

## Phase 245 - import your own fonts (2026-12-25)

- **The change.** Added `js/user-fonts.js`: it reads font files (TTF, OTF, WOFF, WOFF2; 20 MB limit) with `FontFace`, keeps them in IndexedDB (`crawlerUserFonts`), loads them on both pages and emits `ccuserfonts`. `index.html`: the theme maker has a **Your fonts** row with **Import font…** and **Remove**; imported fonts join the App font and Heading font lists as "(imported)". Reader: `reader.html` loads the script and has small styles; `js/reader-main.js` adds a **Your fonts** row to Text settings, adds imported fonts to the reading font menu, and accepts `user-*` ids. `sw.js` SHELL includes `/js/user-fonts.js`; `install.py` and `pack_ship.py` list the new file. `tools/check_fonts.py` fails on a bundled commercial font file and checks the import script. No commercial font file is shipped.
- **Cache and backup.** `sw.js` `cc-shell-v324` -> `cc-shell-v325`; backup `backups/pre-import-fonts-20261225-125217/`.
- **Checks.** `node --check js/user-fonts.js`, `js/reader-main.js` and `sw.js`; inline library scripts `node --check`; `python tools/check_fonts.py`; `python tools/check_help.py`; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The UI was not opened in a browser.

## Phase 248 - new button look in the book-information panel (2026-12-25)

- **The change.** `index.html`: the book-information action buttons (`.d-act button`) now use a theme-colour gradient (`--btn-bg` mixed with white and black), a 10 px radius, a 40 px height, a soft shadow, a hover lift, a pressed state and an accent focus ring. `.d-act` wraps, so the five buttons sit in two columns in the 400 px panel. Ghost actions use a panel-tone gradient. `.shelfbtns` is now a flex row, and `.shelfbtns button` plus `#detail .kv dd > button.ghost` (Favorites, To be read, Status, reading row) get the same theme-coloured button look, with an accent press state for `.on`.
- **Cache and backup.** `sw.js` `cc-shell-v327` -> `cc-shell-v328`; backup `backups/pre-info-buttons-20261225-133347/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. The panel was not opened in a browser.

## Phase 247 - even bigger cover in the book-information panel (2026-12-25)

- **The change.** `index.html`: `.d-cover` is now 260 px wide and 390 px tall (was 190 × 285 px), the same 2:3 shape. The fallback image rule `.d-head img:not(.d-cover img)` uses the same size. `.d-head` now wraps (`flex-wrap:wrap`) and `.d-title` has `flex:1 1 160px`, so in the 400 px panel the title moves below the cover instead of being squeezed beside it.
- **Cache and backup.** `sw.js` `cc-shell-v326` -> `cc-shell-v327`; backup `backups/pre-info-cover-big-20261225-132328/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. The panel was not opened in a browser.

## Phase 246 - bigger cover in the book-information panel (2026-12-25)

- **The change.** `index.html`: `.d-cover` is now 190 px wide and 285 px tall (was 160 × 228 px), the same 2:3 shape. The fallback image rule `.d-head img:not(.d-cover img)` uses the same size. The cover sits beside the title in the book-information panel.
- **Cache and backup.** `sw.js` `cc-shell-v325` -> `cc-shell-v326`; backup `backups/pre-info-cover-size-20261225-131944/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. The panel was not opened in a browser.

## Phase 244 - font repository and offline fonts (2026-12-25)

- **The change.** Added `Documentation/FONTS.md`, a single list of every font the app uses (library UI, reader menu, quote-card maker, PDF standard fonts) with its file, licence and use. `index.html` now declares `@font-face` for Roboto 400 and Noto Sans 400 from the shipped `vendor/reader-fonts/` files; the built-in Nord, Material, Ayu, Tokyo Night and Nord Light themes name them. `sw.js` SHELL now holds all 58 shipped font files, so the service worker caches them on install. Added `tools/check_fonts.py` to check local `@font-face` files, the SHELL list, theme and reader font stacks, and card faces.
- **Cache and backup.** `sw.js` `cc-shell-v323` -> `cc-shell-v324`; backup `backups/pre-font-repo-20261225-115557/`.
- **Checks.** `python tools/check_fonts.py` passed; inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` passed. The view was not opened in a browser.

## Phase 243 - realistic book look for the hover cover (2026-12-25)

- **The change.** `index.html`: `.spineface` now has the same book mock as `.coverpic`: `.spineface::before` draws the spine groove, inset highlights and edge shading, and `.spineface::after` draws the thin page block on the right edge.
- **Cache and backup.** `sw.js` `cc-shell-v322` -> `cc-shell-v323`; backup `backups/pre-hover-book-20261225-114334/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` passed. The view was not opened in a browser.

## Phase 237 - clear spine fonts (2026-12-25)

- **The change.** `index.html`: added `@font-face` rules for the font files the app already ships offline: Inter regular (`/vendor/quotecard/fonts/card/inter-400.woff2`) and Atkinson Hyperlegible regular and bold (`/vendor/reader-fonts/accessibility/atkinson-regular-400.woff2`, `atkinson-bold-700.woff2`). The Hitech theme already named Inter, so it now loads the real face too. Spine title CSS uses bold Atkinson Hyperlegible at 12.5 px, line height 1.25; the author uses regular at 10 px, line height 1.2, letter spacing .07em, uppercase. The blurry text shadow is removed. Fallback stack: Inter, Segoe UI, Arial, sans-serif.
- **Cache and backup.** `sw.js` `cc-shell-v316` -> `cc-shell-v317`; backup `backups/pre-spine-fonts-20261225-105210/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The views were not opened in a browser.

## Phase 235 - leather-bound spines; book mock in info panel (2026-12-25)

- **The change.** `index.html`: the Spines view palette (`SPINE_LEATHERS`) now uses eight deep leather dyes (oxblood, brown, tan, dark green, navy, plum, burgundy, dark brown). `.spine` has leather grain, shading, raised bands (`::before`) and a gilt frame (`::after`). The title is 12 px bold gilt serif and the author is 10 px italic gilt, both above the overlays, with the minimum spine width raised from 22 to 28 px so the title fits inside the frame. The book-information cover is wrapped in `.d-cover` and drawn with the same book mock as `.coverpic`: spine groove, page block on the right, shaded edges and a shadow. The library Help text and public docs describe the new look.
- **Cache and backup.** `sw.js` `cc-shell-v314` -> `cc-shell-v315`; backup `backups/pre-leather-spines-20261225-103614/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The views and the info panel were not opened in a browser.

## Phase 236 - spines coloured from the cover (2026-12-25)

- **The change.** `index.html`: after the Inshelf demo and spine tool, each spine now takes the main colour of its own cover instead of a fixed leather palette. `coverTint()` loads `/cover/<key>` on a 40x40 canvas and averages the coloured pixels (else all pixels); `tintFor()` sets the spine colour, a 38% darker band colour, and dark (`#161412`) or cream (`#faf7f0`) ink by cover brightness. `tintSpines()` runs after `renderRows()` in Spines view and caches each colour; a book with no cover keeps a fallback colour from `SPINE_FALLBACK`. The CSS spine uses cover colour, rounded spine shading and two dark bands near the head and foot (replacing the leather grain, raised bands and gilt frame). The author at the foot is now the surname in uppercase. Help text and public docs updated.
- **Cache and backup.** `sw.js` `cc-shell-v315` -> `cc-shell-v316`; backup `backups/pre-cover-spines-20261225-104330/`.
- **Checks.** Inline library script and `sw.js` pass `node --check`; `python tools/check_help.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The views were not opened in a browser.

## Phase 249 - vivid spine colours (2026-12-25)

- **The change.** `index.html`: spine colours on the shelf looked pastel. `tintFor()` now sends the cover's dark-third and light-third colours through a new `vivid()` helper (with `rgbToHsl()` and `hslCss()`): it keeps the hue, raises the saturation to at least 66%, and holds the lightness in 0.36-0.46 (lower stop) and 0.46-0.56 (upper stop). The head band is vivid too (saturation 70%, lightness 0.26-0.34). Ink is dark or cream by the lightness of the upper stop. `SPINE_FALLBACK` (books with no cover) now uses stronger colours (saturation 54-70%, lightness 36-42%). The white shine layers on `.spine` are reduced (top .16 -> .1, middle .08 -> .05, side shadow .26 -> .24) so the colour stays strong.
- **Cache and backup.** `sw.js` `cc-shell-v328` -> `cc-shell-v329`; backup `backups/pre-vivid-spines-20261225-182927/`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. The view was not opened in a browser.

## Phase 250 - tighter shelf, clearer spine text (2026-12-25)

- **The change.** `index.html`: spine cards `padding:0 3px 10px` -> `0 1px 10px` (6 px gap between spines -> 2 px), `#rows.view-spines` side padding 12 px -> 8 px and row gap 24 px -> 22 px; the face-out cover card padding 3 px -> 2 px. `.spine` padding `18px 5px 22px` -> `17px 4px 21px`. `.spinetitle` now uses `700 13.5px/1.22 "Atkinson Hyperlegible"` (was `300 13px Matangi`), `.spineauthor` uses `700 10.5px/1.15 "Atkinson Hyperlegible"` with `opacity:1` (was 400, 10 px, .9). Both get `text-shadow:var(--ink-sh,...)`. `tintFor()` returns `inkSh`: `0 1px 0 rgba(255,255,255,.55)` for dark ink and `0 1px 2px rgba(0,0,0,.65)` for cream ink; `tintSpines()` sets `--ink-sh` on the spine. Docs: `OVERVIEW.md`, `USER_GUIDE.md`, `FONTS.md` updated.
- **Cache and backup.** `sw.js` `cc-shell-v329` -> `cc-shell-v330`; backup `backups/pre-spine-gap-text-20261225-183531/`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The view was not opened in a browser.

## Phase 251 - condensed spine title, undo the bold text (2026-12-25)

- **The change.** `index.html`: the Phase 250 bold spine text looked too heavy. Undid it. Added the open-source condensed face Roboto Condensed 400 (latin subset, 20 KB, from Google Fonts) as `vendor/reader-fonts/roboto-condensed-400.woff2`, with an `@font-face` in the library page. `.spinetitle` is now `400 14.5px/1.2 "Roboto Condensed"` with letter-spacing .015em; `.spineauthor` is `400 10.5px/1.15 Inter` with opacity .92 and letter-spacing .08em. The ink shadow is softer: dark ink `0 1px 0 rgba(255,255,255,.45)`, cream ink `0 1px 2px rgba(0,0,0,.5)`. `sw.js` SHELL holds the new font file. Docs: `OVERVIEW.md`, `USER_GUIDE.md`, `FONTS.md` updated.
- **Cache and backup.** `sw.js` `cc-shell-v330` -> `cc-shell-v331`; backup `backups/pre-spine-condensed-20261225-183850/`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The view was not opened in a browser.

## Phase 252 - spine colour from the left edge of the cover (2026-12-25)

- **The change.** `index.html`: `coverTint()` now also collects the cover pixels in columns 2 to 5 of the 40 px canvas (5 % to 15 % from the left edge) and calls a new `leftTint(strip)`. If the strip average has lightness 0.16-0.78 and saturation of at least 0.15, the spine uses that colour: `vivid()` makes a lower stop (lightness 0.36-0.46), an upper stop (0.46-0.56) and a head band; ink is dark or cream by the upper stop. If the strip is pale, dark or near grey, `leftTint()` returns null and the earlier whole-cover dark-third/light-third gradient is used.
- **Cache and backup.** `sw.js` `cc-shell-v331` -> `cc-shell-v332`; backup `backups/pre-spine-leftcolor-20261225-184831/`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The view was not opened in a browser.

## Phase 253 - wood shelf and thinner spines (2026-12-25)

- **The change.** `index.html`: Spines view has a new `#shelfWood` select (shown only in Spines view) with **theme** (plain, default), **oak**, **pine** and **mahogany**. The choice is saved in `state.shelfWood` (`localStorage` `crawlerShelfWood` and the `/api/ui` library state). `renderRows()` puts `wood-oak`, `wood-pine` or `wood-mahogany` on `#rows`; CSS gives that class a gradient wood back panel, a wood plank (`--shelf-plank`) 9 px thick and a soft inset shadow. No image is downloaded. `spineWidth()` now uses `26 + t * 26` (26-52 px) instead of `28 + t * 38` (28-66 px), still on a log scale from the book file size.
- **Cache and backup.** `sw.js` `cc-shell-v332` -> `cc-shell-v333`; backup `backups/pre-wood-shelf-20261225-185557/`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The view was not opened in a browser.

## Phase 254 - cleaner spine type, burl wood shelves (2026-12-25)

- **The change.** `index.html`: removed `text-shadow` from `.spinetitle` and `.spineauthor` (no text shadow on spine text). Added the open-source Cinzel 400 file (`vendor/reader-fonts/cinzel-400.woff2`, latin subset, from Google Fonts) with an `@font-face`; `.spine.shortname .spinetitle` uses `400 15.5px Cinzel`. `spineHTML()` takes the book name only: `fullTitle.split(":")[0]`, adds class `shortname` when the name is 14 characters or fewer, and keeps the full title in the tooltip. `.spine` is now a column (`flex-direction:column;align-items:center;gap:7px`), so the author sits right below the title; `.spineauthor` is `400 9.5px Inter`. The wood shelf list is now **oak**, **maple**, **birch**, **cedar**, **walnut** (state, saved UI state, select options, event handler); maple and walnut (and a light burl in the others) have burl eye layers built from radial gradients. `sw.js` SHELL holds the Cinzel file. Docs: `OVERVIEW.md`, `USER_GUIDE.md`, `FONTS.md` updated.
- **Cache and backup.** `sw.js` `cc-shell-v333` -> `cc-shell-v334`; backup `backups/pre-spine-typo-20261225-190327/`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The view was not opened in a browser.

## Phase 255 - subtle spine colours, fitted spine text, realistic wood (2026-12-25)

- **The change.** `index.html`: spine text is now one vertical inline flow inside a new `.spinetext` wrapper (`writing-mode:vertical-rl`): the title first, then the author surname right below it (`padding-bottom:7px`); `.spine` is a centred flex box again. New `fitSpines(holder)` measures the title and author with a canvas and sets `--fs` so the line fits `spine.clientHeight - 38`; it runs in `renderRows()` for Spines view and again on `document.fonts.ready`. `vivid()` stops are narrower and calmer (saturation 0.54, lower 0.39-0.45, upper 0.46-0.52; band 0.58, 0.29-0.35; `SPINE_FALLBACK` saturation 42-52). Ink rule is now `darkInk = top.l >= 0.42` in `tintFor()` and `leftTint()`, and the no-cover inline `--ink` follows `lum >= 42`. Wood shelves use inline SVG `feTurbulence` grain tiles and burl tiles in the CSS backgrounds (maple, cedar and walnut have burl), blended with `background-blend-mode:multiply`.
- **Cache and backup.** `sw.js` `cc-shell-v334` -> `cc-shell-v335`; backup `backups/pre-woodreal-20261225-191851/`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The view was not opened in a browser.

## Phase 256 - subtle seamless wood, separate spine text, no shelf gap (2026-12-25)

- **The change.** `index.html`: title and author on a spine are now separate inline blocks (`.spinetitle` and `.spineauthor` become `display:inline-block`) with a 10 px gap between them, so they no longer read as one line; `fitSpines()` keeps the 10 px gap in its measure. Wood shelf: all burl layers removed; one subtle, seamless SVG `feTurbulence` grain tile (stitchTiles, low contrast) over the wood colour, `background-blend-mode:multiply,normal`; plank colour (`--shelf-plank`) is now darker than the back panel. Gap between book and shelf removed: `.covercard` and `.spinecard` bottom padding set to 0, so the book sits on the shelf. `sw.js` cache v335 -> v336.
- **Cache and backup.** `sw.js` `cc-shell-v335` -> `cc-shell-v336`; backup `backups/pre-spinefix-.../`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed; pandoc rebuilt `OVERVIEW.html` and `USER_GUIDE.html`. The view was not opened in a browser.

## Phase 257 - remove parenthesised text from spine title (2026-12-25)

- **The change.** `index.html`: `spineHTML()` now also strips any text inside parentheses from the book name shown on the spine (after the subtitle-after-colon cut). `sw.js` cache v336 -> v337.
- **Cache and backup.** `sw.js` `cc-shell-v336` -> `cc-shell-v337`; backup `backups/pre-spine-paren-.../`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `check_help.py` passed. The view was not opened in a browser.

## Phase 258 - flat spine colour, separated title and author (2026-12-25)

- **The change.** `index.html`: the spine background gradient is removed; the spine now uses one flat colour (`background:var(--sb,#6b5140)`). Title and author are no longer one continuous line: the title keeps a 24 px gap plus a dotted divider before the author surname. `fitSpines()` measure uses a 35 px gap to match. `sw.js` cache v338 -> v339.
- **Cache and backup.** `sw.js` `cc-shell-v338` -> `cc-shell-v339`; backup `backups/pre-spinegrad-.../`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. The view was not opened in a browser.

## Phase 259 - title at top, author at bottom of spine (2026-12-25)

- **The change.** `index.html`: `.spinetext` is now an inline flex column; when an author is present it uses `justify-content:space-between`, so the book name sits at the top of the spine and the author surname at the bottom, clearly separate blocks. Books without an author keep the title centred. `fitSpines()` measure uses an 8 px gap. `sw.js` cache v339 -> v340.
- **Cache and backup.** `sw.js` `cc-shell-v339` -> `cc-shell-v340`; backup `backups/pre-spineblocks-.../`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. The view was not opened in a browser.

## Phase 260 - make title/author separation actually apply (2026-12-25)

- **The change.** `index.html`: `.spinetext` is now absolutely positioned to fill the spine content area (top/bottom/left/right), so the flex `space-between` places the title at the top and the author at the bottom. A `hasauthor` class is added in `spineHTML()` (plus a `:has()` fallback) so the rule applies without depending on layout. `sw.js` cache v341 -> v342.
- **Cache and backup.** `sw.js` `cc-shell-v341` -> `cc-shell-v342`; backup `backups/pre-spineabs-.../`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. The view was not opened in a browser.

## Phase 261 - visible gap between title and author (2026-12-25)

- **The change.** `index.html`: title and author are absolutely positioned at the top and bottom of the spine text area, and `fitSpines()` now keeps a 40 px gap between them, so the separation is visible. `sw.js` cache v343 -> v344.
- **Cache and backup.** `sw.js` `cc-shell-v343` -> `cc-shell-v344`; backup `backups/pre-spineabs2-.../`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. The view was not opened in a browser.

## Phase 262 - title and author as separate lines, group rotated (2026-12-25)

- **The change.** `index.html`: spine text is no longer one vertical flow. The title and the author surname are now two separate horizontal lines, centred, then the whole group is rotated 90 deg clockwise and centred on the spine. `fitSpines()` now fits the longest line to the spine height and the two stacked lines to the spine width. `sw.js` cache v344 -> v345.
- **Cache and backup.** `sw.js` `cc-shell-v344` -> `cc-shell-v345`; backup `backups/pre-spinerot-.../`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Verified the layout in a browser test page.

## Phase 263 - fix spine text colour (2026-12-25)

- **The change.** `index.html`: `tintFor()` and `leftTint()` now choose dark or cream ink from the average of the two colour stops, so a dark spine gets cream text instead of black. `sw.js` cache v345 -> v346.
- **Cache and backup.** `sw.js` `cc-shell-v345` -> `cc-shell-v346`; backup `backups/pre-inkfix-.../`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Not viewed in a browser.

## Phase 264 - dominant cover colour for spine (2026-12-25)

- **The change.** `index.html`: the spine background now uses the dominant cover colour instead of the left 5-15% strip, so a white cover gives a white spine. Added `dominantTint()`; `coverTint()` calls it first. `sw.js` cache v346 -> v347.
- **Cache and backup.** `sw.js` `cc-shell-v346` -> `cc-shell-v347`; full snapshot backup `backups/full-snapshot-20261225-201440/`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Not viewed in a browser.

## Phase 265 - colourful head band (2026-12-25)

- **The change.** `index.html`: the top head band is now a contrasting accent colour (hue shifted 54 deg) with a gradient fade, instead of a dark cut mark. Applied in `tintFor()`, `leftTint()` and `dominantTint()`. `sw.js` cache v347 -> v348.
- **Cache and backup.** `sw.js` `cc-shell-v347` -> `cc-shell-v348`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Not viewed in a browser.

## Phase 266 - solid head band (2026-12-25)

- **The change.** `index.html`: the head band is now a solid accent colour (no gradient). `sw.js` cache v348 -> v349.
- **Cache and backup.** `sw.js` `cc-shell-v348` -> `cc-shell-v349`.
- **Checks.** `node --check sw.js`; `python tools/check_help.py`; `python tools/check_fonts.py` passed. Not viewed in a browser.

## Phase 267 - cover-derived head band (2026-12-25)

- **The change.** `index.html`: the head band colour is now derived from the cover again (darkened cover colour), not a hue-shifted accent. `sw.js` cache v349 -> v350.
- **Cache and backup.** `sw.js` `cc-shell-v349` -> `cc-shell-v350`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Not viewed in a browser.

## Phase 268 - clear spine colour cache on load (2026-12-25)

- **The change.** `index.html`: `tintSpines()` now clears `spineTints` and removes `data-tinted` when `crawlerSpineTintVer` does not match `SPINE_TINT_VER` (v350), so cached colours from older rules are dropped. `sw.js` cache v350 -> v351.
- **Cache and backup.** `sw.js` `cc-shell-v350` -> `cc-shell-v351`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Not viewed in a browser.

## Phase 270 - truncate long spine titles (2026-12-25)

- **The change.** `index.html`: very long spine titles are truncated to 26 characters at a word boundary with an ellipsis, so the text stays readable. `sw.js` cache v351 -> v352.
- **Cache and backup.** `sw.js` `cc-shell-v351` -> `cc-shell-v352`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Not viewed in a browser.

## Phase 271 - cover instead of spine for shelf books (2026-12-25)

- **The change.** `index.html`: in Spines view, a book that is also in Continue reading, Favorites or To be read now shows its cover instead of a spine. Added `isShelfBook()` and reordered init so shelves load before the first render. `sw.js` cache v352 -> v353.
- **Cache and backup.** `sw.js` `cc-shell-v352` -> `cc-shell-v353`; full snapshot backup `backups/full-snapshot-20261225-203155/`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Not viewed in a browser.

## Phase 272 - shelf-book covers only in main library (2026-12-25)

- **The change.** `index.html`: the cover-for-shelf-books rule now applies only in the main library; shelf views keep their spines (face-out first book only). `sw.js` cache v353 -> v354.
- **Cache and backup.** `sw.js` `cc-shell-v353` -> `cc-shell-v354`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Not viewed in a browser.

## Phase 274 - truncate spine titles at 42 chars (2026-12-25)

- **The change.** `index.html`: spine title truncation limit raised from 26 to 42 characters. `sw.js` cache v354 -> v355.
- **Cache and backup.** `sw.js` `cc-shell-v354` -> `cc-shell-v355`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Not viewed in a browser.

## Phase 275 - Waterfall view (2026-12-25)

- **The change.** `index.html`: added a Waterfall view using JavaScript that places each cover in the shortest column, with resize and image-load re-layout. `sw.js` cache v355 -> v356.
- **Cache and backup.** `sw.js` `cc-shell-v355` -> `cc-shell-v356`; full snapshot backup `backups/full-snapshot-20261225-205148/`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Layout verified in a browser test page.

## Phase 276 - fix Waterfall column count (2026-12-25)

- **The change.** `index.html`: Waterfall now uses at least 2 columns (min 150 px) and re-layouts after 120 ms, so it no longer collapses to a single column. `sw.js` cache v356 -> v357.
- **Cache and backup.** `sw.js` `cc-shell-v356` -> `cc-shell-v357`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Not viewed in a browser.

## Phase 277 - fix Waterfall view flag (2026-12-25)

- **The change.** `index.html`: added "waterfall" to the view computation in `renderRows()`, so the Waterfall view no longer falls back to the list view. `sw.js` cache v357 -> v358.
- **Cache and backup.** `sw.js` `cc-shell-v357` -> `cc-shell-v358`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. Not viewed in a browser.

## Phase 278 - remove Waterfall view (2026-12-25)

- **The change.** `index.html`: removed the Waterfall view and all its code (button, CSS, layout function, resize handler). `sw.js` cache v358 -> v359.
- **Cache and backup.** `sw.js` `cc-shell-v358` -> `cc-shell-v359`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_help.py` and `python tools/check_fonts.py` passed. No Waterfall references remain.

## Phase 279 - genre spine fonts (2026-12-25)

- **The change.** `index.html`: added genre-based spine font pairing driven by book tags (thriller/sci-fi -> Oswald + Montserrat; non-fiction/business -> Barlow Condensed + Open Sans; literary/history -> EB Garamond + Source Sans 3; fantasy/romance -> Cinzel + Lato; default -> Roboto Condensed + Inter, Cinzel for short names). Added `@font-face` for Oswald, Montserrat, EB Garamond, Cormorant Garamond, Libre Baskerville, Bebas Neue, Barlow Condensed, Open Sans, Source Sans 3, Lato. Downloaded five missing font files to `vendor/reader-fonts/`. `sw.js` cache v359 -> v360.
- **Cache and backup.** `sw.js` `cc-shell-v359` -> `cc-shell-v360`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_fonts.py` and `python tools/check_help.py` passed. Not viewed in a browser.

## Phase 280 - review spine fonts, fix sizing, update FONTS.md (2026-12-25)

- **The change.** `index.html`: `fitSpines()` now measures text with the font actually applied to each spine (genre-based), instead of always Roboto Condensed/Cinzel/Inter. Broadened genre tag keywords. `Documentation/FONTS.md`: lists the new spine faces and their files. `sw.js` cache v360 -> v361.
- **Cache and backup.** `sw.js` `cc-shell-v360` -> `cc-shell-v361`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_fonts.py` and `python tools/check_help.py` passed. Not viewed in a browser.

## Phase 281 - superscript trademark symbols on spines (2026-12-25)

- **The change.** `index.html`: characters such as ®, ™ and © in a spine title or author are now wrapped in `<sup class="spinesup">` so they render as superscript. Added `.spinesup` CSS. `sw.js` cache v361 -> v362.
- **Cache and backup.** `sw.js` `cc-shell-v361` -> `cc-shell-v362`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_fonts.py` and `python tools/check_help.py` passed. Not viewed in a browser.

## Phase 282 - spine font debug log (2026-12-25)

- **The change.** `index.html`: added a `console.log("[spine font]", ...)` line for each spine that picks a genre font, to help verify tag matching. `sw.js` cache v362 -> v363.
- **Cache and backup.** `sw.js` `cc-shell-v362` -> `cc-shell-v363`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`. Not viewed in a browser.

## Phase 283 - fix superscript CSS placement (2026-12-25)

- **The change.** `index.html`: moved the `.spinesup` rule out of the `.spinetitle` rule so it is a valid separate rule. Verified in a browser that `.spinesup` computes to 8.99 px font size, `vertical-align: super` and `line-height: 0` inside the rotated spine. `sw.js` cache v364 -> v365.
- **Cache and backup.** `sw.js` `cc-shell-v364` -> `cc-shell-v365`.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `python tools/check_fonts.py` and `python tools/check_help.py` passed. Verified in a browser (computed style + screenshot).

## Phase 284 - fix genre spine font quoting (2026-12-26)

- **What I found.** The genre font inline style used double quotes inside a double-quoted `style` attribute (`style="font-family:"Oswald", ..."`). The HTML broke, so the inline font was dropped and every spine fell back to Roboto Condensed. The genre fonts were never visible.
- **The change.** `index.html`: the `titleFontStyle` and `authorFontStyle` attributes now use single quotes. `fitSpines()` now measures trademark symbols at 0.62em, matching the `<sup>` size. `sw.js` cache v365 -> v366.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `check_fonts.py` and `check_help.py` passed. In a browser after clearing the service worker cache: 19 spines use Oswald, 12 Barlow Condensed, 10 EB Garamond, 12 Cinzel; the SPIN® spine uses Barlow Condensed and its `<sup>` is 8.99px with `vertical-align: super`.

## Phase 285 - crime/suspense priority + monospace computer spines (2026-12-26)

- **The change.** `index.html`: the thriller/action/sci-fi/crime/mystery/suspense/detective rule is now checked before the fantasy rule, so crime/suspense books use Oswald + Montserrat even when they also have fantasy tags. Added a computer/technology rule (computers, programming, software, coding, languages, AI, algorithms, Linux and more) that uses JetBrains Mono for the title and Inter for the author. Added the `JetBrains Mono` `@font-face` (file was already in `sw.js` SHELL). Monospace titles truncate at 26 characters and may shrink to 6.5 px so they fit the spine. `sw.js` cache v366 -> v367.
- **Checks.** Inline library scripts and `sw.js` pass `node --check`; `check_fonts.py` and `check_help.py` passed. In a browser after clearing the service worker cache: on `tag:computers` all 79 spines use JetBrains Mono with no overflow; on `tag:crime or tag:suspense` the checked books (The Tasting Menu, Shutter Island, The Fire, etc.) use Oswald + Montserrat with no overflow.

## Phase 286 - release notes for v1.1.0 (2026-12-26)

- **The change.** Added `Documentation/RELEASE_NOTES_v1.1.0.md` with the changes since the v1.0.0 tag (Phases 219-285).

## Phase 287 - verify pack_ship fonts and setup README (2026-12-26)

- **Checked.** `pack_ship.py` and `install.py` ship the whole `vendor/` and `js/` folders. A test run packed 279 files, including all 65 font files and `js/user-fonts.js`, with no user data, docs or tools. Every `sw.js` SHELL file is in the zip.
- **The change.** Added the main spine font files to `REQUIRED` in `pack_ship.py` and `install.py`, so a missing font stops the pack or install with a clear message. Updated the setup README in `pack_ship.py` to list Spines view, imported fonts, reading presets and Zettelkasten.

## Phase 288 - releases folder with v1.1.0 package (2026-12-26)

- **The change.** `pack_ship.py` now writes the ship zip to `releases/calibre-crawler-<VERSION>.zip` (constant `VERSION = "v1.1.0"`). Added `releases/calibre-crawler-v1.1.0.zip` and `releases/v1.1.0.md` with release info, SHA-256 and notes.

- Added `releases/v1.1.0-mobileread.txt`, a plain-text release update for the MobileRead forum (no Markdown).

- Formatted `releases/v1.1.0-mobileread.txt` with basic HTML tags (b, br, ul, ol, li, a).

- Formatted `releases/v1.1.0-mobileread.txt` with MobileRead forum BBCode (b, size, list, *, url), checked from https://www.mobileread.com/forums/misc.php?do=bbcode.

## Phase 289 - metadata editor (2026-12-26)

- **What it does.** The book-information panel has an **Edit metadata** button. The dialog edits title, title sort, authors (with `&`), author sort, series and number, tags, publisher, languages, published date, rating, identifiers and description. It uses the book key, so it works from the All libraries view without switching libraries.
- **Server.** New `calibre_running()`, `close_calibre()` (normal close first, then force), `metadata_fields()` (checks values, derives sort fields, builds HTML comments, noon UTC dates), `edit_metadata()` (backs up `metadata.db` to `backups/metadata-edit-<stamp>-<key>/`, runs `calibredb set_metadata`, then `calibredb embed_metadata`) and routes GET `/api/metadata/status`, POST `/api/metadata/edit`. A lock serialises edits. Calibre is closed before the edit; the app never writes to `metadata.db` itself.
- **Frontend.** The dialog has theme-coloured controls, auto title sort and author sort while untouched, and a confirm step when Calibre is open. After save it reloads the list, shelves and the selected book.
- **Checks.** `python -m py_compile server.py`; inline script syntax check with Node; backend test on a temp library: set fields, clear fields, bad input rejected, EPUB OPF had the new title, authors, publisher, series, tags, ISBN and description; GET `/api/metadata/status` found `calibredb`; browser check: opened the dialog from a selected book, fields filled, no console errors. Not tested: closing a live Calibre window and a save on a real library.
- Added `[data-editmeta]` to the delegated click handler (the technical button in the book panel). `sw.js` cache `cc-shell-v367` -> `cc-shell-v368`. Docs and the ship README now say reads stay read-only and edits go through `calibredb`.

## Phase 290 - next release notes tracker (2026-12-26)

- Added `Documentation/NEXT_RELEASE.md` to collect features after v1.1.0 for the next release log. First entry: metadata editor (Phase 289).

## Phase 291 - custom columns, grouped search terms and data files (2026-12-26)

- **Custom columns.** `#label:value` now searches a library's custom columns: bool, text, comments, int, float, rating, datetime, series/enumeration (linked tables) and `true`/`false` (has value / no value). Column layout is read from `custom_columns` and `PRAGMA table_info`, cached by `metadata.db` mtime. A library without that column contributes no matches.
- **Grouped search terms.** `grouped_search_terms` from each library's `preferences` table is read; `group:value` becomes an OR over its member fields (builtin or `#custom`).
- **Program columns.** `program: annotation_count()` is computed with Calibre's own query on the `annotations` table (`json_extract(annot_data,'$.removed') IS NULL`), so `#ac:true` works. Other program templates are not evaluated yet.
- **Virtual libraries.** `translate_calibre_query` now passes `#label` and grouped names through for that library.
- **Data folder.** `book_detail` returns `data_files` from `<book>/data` (max 200, hidden files skipped). New GET `/data/<key>/<relative path>` serves them read-only; HTML/SVG/JS are served as plain text to stay safe on the app origin. New open target `datafolder`; the book panel shows a Data files list and a Data folder button.
- **Checked.** `py_compile`; JS syntax check; backend tests against IT and Default libraries (counts matched direct SQL for `#edition:true`, `#edition:3`, `#edition:=3`, `#edition:false`, `#epubcheck_result:true/false/yes`); temp copy of IT with a synthetic composite column `program: annotation_count()` and grouped terms `ac`/`alled` (`#ac:true/false/>=2`, `ac:true/false` matched); data file for Default book 27451 listed and served (204,244 bytes, application/json), path traversal returned 404; live server search `#epubcheck_result:true` returned 2 books across active libraries; browser check showed the Data files section and Data folder button for book 27451. Not tested: a real composite program template other than annotation_count().
- `sw.js` cache `cc-shell-v368` -> `cc-shell-v369`. Server restarted on 8765 with the new code.

## Phase 292 - identifier invisible-mark fix (2026-12-26)

- **Cause.** Book 27497 (Maut Ka Khel) stores its identifier as key `asin \u200f` and value `\u200e B07X39GYZV` (bidi marks from a shop copy). The dialog joined them and `metadata_fields()` rejected the key.
- **Fix.** `metadata_fields()` strips invisible bidi/format marks from identifier keys and values before checking (key stays lower-case); the Edit metadata dialog cleans the identifier text it shows. Calibre's `calibredb` accepts both forms, so saving works and the stored identifier becomes `asin:B07X39GYZV`.
- **Checked.** `py_compile`; JS syntax check; `metadata_fields` now returns `asin:B07X39GYZV` for the real book's value and still rejects malformed text; a temp library edit changed the dirty identifier to a clean one and embedded metadata into the EPUB. `sw.js` cache `cc-shell-v369` -> `cc-shell-v370`.

## Phase 293 - metadata editor suggestions (2026-12-26)

- **Server.** New GET `/api/metadata/suggest` returns values already used in the active libraries: authors, series, tags, publishers, languages and identifier types, most used first (limit 20000 per list). Invisible marks are stripped from identifier types. ~0.12 s and 354 KB for the 15 local libraries.
- **Dialog.** A suggestion list opens under Authors, Series, Tags, Publisher, Languages and Identifiers while typing or on focus (first 12 matches, prefix matches first). Authors (`&`), Tags/Languages (`,`) and Identifiers (`,`) replace the current part, then add the separator; Identifiers suggest type names and add `:`. Arrow keys move, Enter picks, Escape closes the list, click works. The list uses fixed position so the scrolling dialog does not cut it. Suggestions are cached for the page and reloaded after a save.
- **Checked.** `py_compile`; JS syntax check; `curl` endpoint (10,501 authors, 568 series, 4,546 tags, 2,973 publishers, 11 languages, 97 identifier types; 0.12 s). Browser check in the editor: Authors "Suren" listed Surender Mohan Pathak, picked it (author sort updated to "Pathak, Surender Mohan"); Publisher "Peng" listed and picked Penguin; Series "Three" picked The Three Investigators with Enter; Tags "Fic" listed Fiction; Identifiers "as" listed asin and picked `asin:`. Not checked: the dropdown position on a small screen.
- `sw.js` cache `cc-shell-v370` -> `cc-shell-v371`. Server restarted on 8765. Docs: README not changed; USER_GUIDE and its HTML updated.

## Phase 294 - list view columns (2026-12-26)

- **Request.** In List view, an option to show the list in 1, 2 or 3 columns.
- **UI.** New `#listCols` select next to the view switch (List: 1 column / 2 columns / 3 columns), shown only in List view. `state.listCols` starts from `localStorage` `crawlerListCols`, is saved in `crawlerListCols` and in `/api/ui` (`listCols`).
- **CSS.** `#rows.view-list.lcols-2` and `lcols-3` use a 2- or 3-column grid. In those modes the row is a 40px thumbnail plus text; the date and action buttons go under the text and the buttons wrap. Empty-state box spans all columns. 1 column is unchanged.
- **Help.** Book views block in the help menu names the column menu.
- **Checked.** `node --check sw.js`; inline library script syntax check; `tools/check_help.py`; browser check of 2 and 3 columns, switching views hides/shows the menu, reload keeps the choice. Not viewed: small screen widths.
- `sw.js` cache `cc-shell-v371` -> `cc-shell-v373` (v372 added the select; v373 added `.pill-toggle[hidden]{display:none}` so the column menu and the Shelf menu hide on other views); docs USER_GUIDE, OVERVIEW and HTML rebuilt.
- **Column border (same phase).** Rows in the second and third columns get `border-left:1px solid var(--line)` with extra left padding; the grid gap is 0 and rows stretch so the line runs from the first row to the last. Empty-state box has no line. `sw.js` cache `cc-shell-v373` -> `cc-shell-v374`.
- **Larger thumbnails in multi-column list.** In 2- and 3-column list view the thumbnail grows from 40x56 px to 60x85 px and the row's first grid column from 40 px to 60 px. 1 column stays at 48x68 px. `sw.js` cache `cc-shell-v374` -> `cc-shell-v375`.

## Phase 295 - external books in the Continue reading shelf (2026-12-26)

- **Cause.** The Continue reading shelf view loads rows with GET `/api/books?keys=...`. `books_by_keys()` skipped every `ext:` key, so a book opened from a folder outside the library showed in the top strip but not in the list. POST `/api/reading` also rejected `ext:` keys, so the unread mark failed.
- **Fix.** New `ext_book_dict(key)` builds a row for an external book (title, authors, format, size, progress, unread, status). `books_by_keys()` appends these rows; GET `/api/book/<ext:key>` returns the same shape so the detail panel opens. POST `/api/reading` accepts `ext:` keys for unread and status. `markAllUnread()` in the page also marks external rows unread.
- **Checked.** `py_compile`; JS syntax check; `tools/check_help.py`; backend test with a real external key: `/api/books?keys=` returned the book, `/api/book/` returned its detail, unread on/off wrote `unread.json`, and the files were restored; browser check of the Continue reading shelf and unread button. `sw.js` cache `cc-shell-v375` -> `cc-shell-v376`. Server restarted on 8765. USER_GUIDE and HTML updated.

## Phase 296 - Continue reading shelf updates on reader close (2026-12-26)

- **Request.** The Continue reading shelf must update by itself as soon as the opened book is closed.
- **Cause.** The reader opens in its own window. The library page loaded `/api/reading-now` only at page load, so the strip kept the old progress and list until a reload.
- **Fix.** The reader posts `{type: "reader-closed"}` on BroadcastChannel `crawler-reading` in its `pagehide` handler (next to `/api/reader/close`). `index.html` listens on that channel and calls `refreshAfterReader()`: `loadShelf()` after 350 ms and again at 1.4 s, because the reader saves its place while it closes. The library page also calls it on `window` `focus` and `visibilitychange` (when visible) as a fallback. When the Continue reading shelf view is open and the reading list changed, `enterShelfView("reading")` reloads the rows.
- **Checked.** Inline library script and `js/reader-main.js` syntax check; `node --check sw.js`; server restarted on 8765; browser test opened a book, turned pages, closed the reader tab and saw the strip update without reload. `sw.js` cache `cc-shell-v376` -> `cc-shell-v377`. USER_GUIDE, OVERVIEW and their HTML rebuilt.

## Phase 297 - free to use note (2026-12-26)

- **Request.** Add a note that the app is free to use and given away for free.
- **Change.** `README.md` intro and Credits and license, `Documentation/USER_GUIDE.md` intro and `Documentation/OVERVIEW.md` intro now say Calibre Crawler is free, with no paid version, and free to use and share under the MIT License. USER_GUIDE.html and OVERVIEW.html rebuilt with pandoc. No app HTML, JS or CSS changed, so the `sw.js` cache stays at `cc-shell-v377`.
- **Checked.** Docs read back; HTML rebuilt.

## Phase 298 - author link points to Linktree (2026-12-26)

- **Request.** Point every link to the author info at https://linktr.ee/hitechpanchal.
- **Change.** Replaced `https://hitechpanchal.github.io/Profile/` with `https://linktr.ee/hitechpanchal` in `index.html` footer, `reader.html` footer, `js/reader-main.js` About panel and `README.md`. Cache bumped `cc-shell-v377` -> `cc-shell-v378`. README link also updated.
- **Checked.** grep confirms no old profile URL remains in app files; `node --check js/reader-main.js`.

## Phase 299 - merge PR #1 and harden viewer (2026-12-26)

- **Request.** Review the pull request safe rendered viewer and HTML sanitizer for security gaps, then merge.
- **Change.** Merged PR #1 (macOS support + safe rendered viewer for book data files). Hardened `_sanitize_data_html` in `server.py`: removes applet, base and meta-refresh tags; strips target and rel attributes; neutralises javascript:/vbscript: URLs; adds rel="noopener noreferrer" to links. Cache bumped cc-shell-v378 -> cc-shell-v379.
- **Checked.** py_compile, node --check, check_help.py, sanitizer sample tests.

## Phase 300 - Breeze Reading hints (2026-12-26)

- **Request.** Add a Word Wise-like feature ("Breeze Reading") that shows simple definitions above hard words in any book, on demand.
- **Change.** Toolbar toggle `#breezeBtn` in `reader.html`; common-word set from `js/english-frequency.js`; `applyBreeze()` wraps rare words (4+ letters not in the common set) in ruby with a hint; `fetchBreezeDefs()` gets short senses from new `POST /api/dict/batch` (server `dict_batch` / `dict_short`, using the existing dictionary cache). Runs in `openChapter` paint before highlights. Cache bumped cc-shell-v379 -> cc-shell-v380.
- **Checked.** `python -m py_compile server.py`, `node --check js/reader-main.js`, `tools/check_help.py`, batch endpoint smoke test.

## Phase 301 - Breeze Reading improvements (2026-12-26)

- **Request.** Skip capitalized words; use a larger common-word list; add a short help note; replace button text with the wind SVG that follows the theme; fix that it seemed to do nothing; alter line spacing; add a level setting for how many words are breezed; underline hard words instead of increasing spacing.
- **Change.** `js/reader-main.js`: regex now matches only all-lowercase words of 4+ letters; common set built from the first N words of the 5000-word list based on `prefs().breezeLevel` (Light 5000, Medium 2000, Heavy 500); hints now use `span.breeze-w` with underlines and hover titles instead of ruby; added `#breezeLevel` control in Text settings. `js/english-frequency.js` now holds 5000 words. `reader.html`: button uses a wind SVG with `currentColor`; help note added; `span.breeze-w` underline CSS. Cache bumped cc-shell-v380 -> cc-shell-v381.
- **Checked.** `node --check js/reader-main.js`, `python -m py_compile server.py`, `tools/check_help.py`.

## Phase 302 - CEFR levels for Breeze Reading (2026-12-26)

- **Request.** Use word levels from Cambridge/Oxford (CEFR) to tune Breeze Reading, for Light and all settings.
- **Change.** Added `js/cefr-levels.js` with 8607 words mapped to CEFR levels A1-C2. `breezeCommonSet()` now uses CEFR levels: Light breezes only C2, Medium C1-C2, Heavy B2-C2. Added script include in `reader.html`. Cache bumped cc-shell-v381 -> cc-shell-v382.
- **Checked.** `node --check`, `python -m py_compile`, `tools/check_help.py`.

## Phase 303 - Breeze panel and working hints (2026-12-26)

- **Request.** Breeze Reading not happening; move Breeze setting from Text panel to its own panel under the Breeze icon.
- **Change.** `js/reader-main.js`: `wordLevel()` now falls back from CEFR to frequency rank, then treats unknown words as advanced; thresholds shifted so more words get hints. Added `#breezemenu` panel with an enable checkbox and level select; binding moved out of Text settings; button now opens the panel. `reader.html`: added `#breezeset` / `#breezemenu` and CSS. Removed Breeze level row from Text settings. Cache bumped cc-shell-v382 -> cc-shell-v383.
- **Checked.** `node --check`, `python -m py_compile`, `tools/check_help.py`.

## Phase 304 - Combined levels and Breeze icon fix (2026-12-26)

- **Request.** Combine CEFR and frequency word lists into one smaller level map; tune fallback; Breeze icon disabled.
- **Change.** Replaced `js/cefr-levels.js` and `js/english-frequency.js` with `js/word-levels.js` (one combined map plus `__EN_FREQ`). Unknown words now level 4. Fixed `closeOtherPanels("#breezeset")` so the panel stays open. Cache bumped cc-shell-v383 -> cc-shell-v384.
- **Checked.** `node --check`, `python -m py_compile`, `tools/check_help.py`.

## Phase 305 - Breeze fallback tune (2026-12-26)

- **Change.** Tuned Breeze fallback so unknown words use level 3. Cache bumped cc-shell-v384 -> cc-shell-v385.
- **Checked.** `node --check`, `python -m py_compile`.

## Phase 306 - Breeze menu colours (2026-12-26)

- **Change.** Fixed the Breeze panel colours to follow the reader theme. Cache bumped cc-shell-v385 -> cc-shell-v386.

## Phase 307 - Word map with short meanings (2026-12-26)

- **Change.** Added short meanings to the word map for Breeze hover hints. Cache bumped cc-shell-v386 -> cc-shell-v387.

## Phase 308 - Breeze dropdown contrast (2026-12-26)

- **Change.** Fixed the Breeze level dropdown text contrast. Cache bumped cc-shell-v387 -> cc-shell-v388.

## Phase 309 - EVP-based word map (2026-12-26)

- **Change.** Built the word map from an EVP-style list with levels and short meanings. Cache bumped cc-shell-v388 -> cc-shell-v389.
- **Note.** A background definition job stopped after 40 of 1,641 words and left the map uncommitted and incomplete. Phase 310 replaces it.

## Phase 310 - Local CEFR word JSON and clear Breeze levels (2026-12-27)

- **Request.** Correct the Breeze errors first. Build one local word JSON from the CEFR CSV with a short meaning per word, the easiest level for duplicates and all spelling variants. Make Breeze read from that file and show clear CEFR levels in its panel.
- **Change.** Added `tools/build_cefr_words.py` and `js/cefr-words.json`: 8,845 words at A1-C2, 8,845 meanings. Duplicate words take the easiest level. Forms split by `/` (for example behavior/behaviour) are all included. Meanings reuse the old list and fill gaps from the local cache, Datamuse and dictionaryapi.dev; common function words and homographs have plain learner overrides. `js/reader-main.js` loads the JSON once (`loadCefrWords()`), uses it for Breeze, keeps unknown words plain, and sets the speed reader common list from A1-B1 words. `reader.html` Breeze panel now offers B1 and above, B2 and above, C1 and above, and C2 only, with a note. Removed `js/word-info.js`, the old `tools/fill_defs.py` job and its logs. Fixed `sw.js` SHELL (removed the deleted `js/english-frequency.js`, added `/js/cefr-words.json`), and added the JSON to `install.py` and `pack_ship.py` required lists. Updated overview, user guide, contributing and Help text. Cache bumped cc-shell-v389 -> cc-shell-v390.
- **Checked.** `python tools/build_cefr_words.py` reports 8,845/8,845 words with meaning; `node --check js/reader-main.js`; `python -m py_compile server.py install.py pack_ship.py tools/build_cefr_words.py`; `tools/check_help.py`; JSON level/duplicate/variant checks; `sw.js` SHELL file check. Reader UI not viewed.

## Phase 311 - Progress markers and Breeze panel fixes (2026-12-27)

- **Request.** Check progress-bar markers that look non-linear and out of sync with the reading position; fix unreadable Breeze dropdown text; close the Breeze menu after a selection.
- **Change.** `js/reader-main.js`: added `bookPctExact()`; `bookPct()` rounds it for text and the fill bar. `renderProgressMarks()` now places folds, PDF highlights and EPUB highlights at exact linear percentages instead of shifting overlapping markers by 0.6%. Markers show true one-decimal percentages in their titles. Breeze panel: added a document outside-click listener; level change and Breeze toggle now close the panel; removed the duplicate Breeze checkbox handler that called an out-of-scope function. `reader.html`: added `#breezemenu select option{background:#fff;color:#000}` for readable dropdown text. `sw.js` cache bumped cc-shell-v390 -> cc-shell-v391.
- **Checked.** `node --check js/reader-main.js`, `python -m py_compile server.py`, `tools/check_help.py`. In an incognito reader tab: three folds at 48.04%, 48.35% and 48.14% rendered at those exact left positions; the option colour was rgb(0,0,0) on white; the panel closed after level change, checkbox change and outside mousedown, with no console errors. UI state restored.

## Phase 312 - Common-word meaning review (2026-12-27)

- **Request.** Review the short meanings in `js/cefr-words.json` for common words and tighten bad, wrong-sense or cut-off definitions. Keep the file format and rebuild script the same, then update the JSON.
- **Change.** Reviewed all A1 and A2 entries and added learner overrides to `OVERRIDES` in `tools/build_cefr_words.py`; 1,809 A1/A2 meanings changed (693 A1, 1,116 A2) for wrong senses (for example kite, everyone, worker, smith, cd, mum, pants, piano, toilet, tomato), vague or technical dictionary text, and cut-off definitions. Rebuilt `js/cefr-words.json` with the same `{source, levels}` format and the same builder. A1 and A2 now have zero cut-off meanings (448 remain in B1-C2). `sw.js` cache bumped cc-shell-v391 -> cc-shell-v392.
- **Checked.** `python tools/build_cefr_words.py` reports 8,845/8,845 words with meaning; `python -m py_compile tools/build_cefr_words.py`; JSON key/level counts unchanged; spot checks of fixed A1/A2 words; `git diff --check`. No UI change; no browser check.

## Phase 313 - Breeze level change keeps scroll position (2026-12-27)

- **Request.** Changing the Breeze level scrolled the page to an arbitrary place.
- **Cause.** The level and toggle handlers called `openChapter(cur, { restore: true })`, which loaded the chapter again and restored `st.last`, an old saved position with a text path that could not match after the hint spans changed.
- **Change.** `js/reader-main.js`: added `unwrapBreeze()` and `refreshBreeze()`. Level and toggle changes now remove the hint spans, re-apply Breeze on the open page, refresh CSS highlights from quotes (`applyHighlights(true)`), restore the exact scroll position and save it. No chapter load, no saved-position restore. `sw.js` cache bumped cc-shell-v392 -> cc-shell-v393.
- **Checked.** `node --check js/reader-main.js`. In an incognito reader tab on `b0c11b:1360` chapter 8: B2 showed 90 hints, C1 18, B1 224; `scrollTop` stayed 8 and the URL/chapter did not change; toggle off removed all hints and kept scroll; no console errors.

## Phase 314 - Breeze hard-word coverage and base forms (2026-12-27)

- **Request.** In "Bobby sighed an absolutely monumental sigh", Breeze at B1 and above marked `absolutely` and `sigh`, but not `monumental` or `sighed`. Make Breeze Reading as complete as possible and research how to fine-tune it.
- **Cause.** `js/cefr-words.json` held only the 8,845 EVP CSV words. Hard literary words outside that list, and inflected forms, stayed plain. The dictionary short-sense picker could also cut a good definition at a comma.
- **Research.** CEFR lists (EVP, CEFR-J/Octanove) are small and miss many literary words; word frequency is the strongest predictor of a missing word's level; lemmatization is needed for inflected forms; coverage studies debate the 98% figure (Hu and Nation 2000; Kremmel 2023) and support short glosses for learning. Chose the Shiberu English frequency list (80,000 lemmas, CC BY-SA 4.0, https://shiberu.app/english-frequency-list) as the fallback. Its source TSV, README and license are in `myResources/Vocab/` (`en-frequency-2026.tsv`, `en-frequency-2026-README.txt`, `LICENSE-CC-BY-SA-4.0.txt`).
- **Change.** `tools/build_cefr_words.py`: reads the frequency list, maps rank to CEFR with cut-offs (500, 2,000, 6,000, 24,000, 60,000), adds 60,697 frequency words (69,542 total), skips inflected forms of core words, keeps fetched dictionary cache meanings out of the extras, and adds learner overrides (`absolutely`, `sigh`, `monumental`, `breathtaking`, `unputdownable`, `whisper`, `glance`, `child`). `js/reader-main.js`: added `IRREGULAR_BASE`, `baseCandidates()`, `lookupWord()`; `breezeTransformText` uses the base word when the exact word is an inflection; fetched definitions for unknown words are cached in memory; contractions are skipped with a negative lookahead; a word with no meaning is unwrapped instead of left underlined with an empty tooltip. `server.py`: added `_dict_score()` and improved `dict_short()` sense choice, no comma split, 72-character limit. `reader.html`: updated Breeze note and Help text. New frequency source files and license added. Cache bumped `cc-shell-v393` -> `cc-shell-v394`.
- **Checked.** `python tools/build_cefr_words.py` reports 69,542 words, 8,847 with meaning, core missing 0; `node --check js/reader-main.js`; `python -m py_compile server.py tools/build_cefr_words.py`; `dict_short` returns "Large, grand and imposing." for `monumental`. In an incognito reader tab on port 8766, `b0c11b:1360` chapter 8, Breeze B1 on a test sentence: `sighed`, `absolutely`, `monumental`, `sigh`, `whispered`, `glanced`, `unputdownable`, `unfathomable` all showed hint titles; `went` and `children` stay plain (base words `go` and `child` are A1); `wasn't` was not split; no blank underlines were left (0 of 465); `scrollTop` stayed 8; no console errors. The running server on port 8765 still has the old `dict_short` until it is restarted.

## Phase 315 - Active reading-mode icons (2026-12-27)

- **Request.** When Breeze Reading is active there is no sign that it is on. Add a flashing Breeze icon in the lower-left corner and the same indication for other reading modes.
- **Change.** `reader.html`: added `#modebadge`, a fixed lower-left strip of pulsing, theme-coloured icon buttons for Breeze Reading, Focus mode, auto-scroll, read aloud, auto page turn and guide lines; CSS `mbflash` pulse with reduced-motion fallback; focus mode moves the strip above the Focus panel; PDF mode hides it. Added an Active mode icons note to Help. `js/reader-main.js`: added `syncModeBadge()`, which shows each mode that is on and turns that mode off when its icon is clicked; hooked into `savePrefs()`, `applyPrefs()`, `syncAutoBar()`, `syncTtsBar()` and PDF mode entry. Cache bumped `cc-shell-v394` -> `cc-shell-v395`. Overview, user guide, changelog and release notes updated; HTML docs rebuilt.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py`. In an incognito reader tab on port 8767: Breeze + auto page turn + guide lines showed three pulsing icons at lower-left; Focus mode showed its icon and the strip moved above the Focus panel (badge bottom 422, panel top 440, no overlap); auto-scroll added its icon; all five icons showed together; clicking each icon turned off that mode (prefs, controls, guides and body classes matched); all hidden when no mode is on; no console errors. Read aloud icon was not started in the browser test; its hook is the same `syncModeBadge()` call in `syncTtsBar()`. UI not viewed as a screenshot.

## Phase 316 - Breeze word levels: CEFR or IELTS (2026-12-27)

- **Request.** Add a Word levels choice in the Breeze panel: CEFR or IELTS, using the same local word levels with approximate IELTS band labels (Band 5+, 6+, 7+, 8.5+) and a clear note that this is an approximate CEFR mapping. Also check why Breeze marks contractions like `didn't`.
- **Change.** `reader.html`: added the `#breezeScale` select (CEFR / IELTS) to the Breeze panel; `#breezeLevelLabel` and `#breezeNote` update from it; updated the Help wind bullet. `js/reader-main.js`: added `BREEZE_SCALE_TEXT`, `breezeScale()` and `syncBreezeScaleUI()`; IELTS labels are Band 5+ = B1, Band 6+ = B2, Band 7+ = C1, Band 8.5+ = C2 only; the note says this is an approximate mapping from CEFR and that IELTS has no official word list; the preference is saved as `breezeScale`. Hardened the Breeze word regex to skip a word next to any apostrophe (straight, curly, modifier `ʼ`, prime, acute) or letter, so contractions like `didn't`, `wasn't`, `rock'n'roll` and `O'Brien` never mark a word part. Cache bumped `cc-shell-v395` -> `cc-shell-v396`.
- **Checked.** `node --check js/reader-main.js`, `python tools/check_help.py`. Regex test on `didn't`, `didn’t`, `didnʼt`, `wasn‘t`, `rock'n'roll`, `O'Brien` matched no words; `Bobby sighed monumental` matched `sighed`, `monumental`. In an incognito reader tab on port 8768: CEFR labels matched; switching Word levels to IELTS changed the label to Hints for IELTS band, the options to Band 5 / 6 / 7 / 8.5 and the note to the approximate-mapping text; `breezeScale` saved and the panel closed; switching back to CEFR restored the CEFR text. A test paragraph with `didn't`, `didn’t`, `didnʼt`, `wasn't`, `rock'n'roll` and `O'Brien` showed no contraction fragments; at B1 it showed `sigh`, `whisper`, `monumental`, `neither` and `glance` with meanings; no console errors.

## Phase 317 - Fold and highlight blink with Breeze on (2026-12-27)

- **Request.** With Breeze Reading on, choosing a fold or highlight in the side panel goes to the place but does not blink the text like it does in normal mode.
- **Cause.** Breeze hint spans split each page text node into new text nodes and spans. Saved highlight paths then resolved to the wrong text (in chapter 5 one highlight's live range was only "The " instead of its full quote), and fold flashes and jump-to-highlight used stale node paths.
- **Change.** `js/reader-main.js`: `applyHighlights()` now finds a highlight by its quote while Breeze is on; `jumpToAnn()` uses the quote's current range for scrolling and blinking with `item.range` as fallback; `flashFold()` matches the fold's preview words on the page with `rangeForQuote()` first, and falls back to the saved anchor path. Cache bumped `cc-shell-v396` -> `cc-shell-v397`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py`. In an incognito reader tab on port 8769 with Breeze at B1: chapter 5 highlight ranges were all full quotes (the broken one was fixed); clicking a highlight progress marker set `crawler-foldflash` to the full quote with a visible rect; a fold flashed `Obediently shutting the door, Edna advan…`; a fold opened from chapter 5 to chapter 8 flashed its words; with Breeze off the highlight flash still worked; no console errors.

## Phase 318 - Breeze panel fits its controls (2026-12-27)

- **Request.** The Breeze panel is not sized properly; the drop-down menu overflows outside the panel.
- **Cause.** The Breeze panel was 260px wide while a `.setrow` select can be up to 158px. The longer IELTS label "Hints for IELTS band" plus the level select was wider than the panel row.
- **Change.** `reader.html`: `#breezemenu` is now 340px wide with `max-height:calc(100vh - 90px);overflow-y:auto`; Breeze rows have a smaller gap, the label can shrink, and Breeze selects are capped at 196px and can shrink (`min-width:0`). `js/reader-main.js`: IELTS label is now "Hints for IELTS"; added `placeBreezeMenu()` to keep the panel inside the viewport and below the header when it opens or the window resizes; outside-click also ignores clicks inside `#breezemenu`. Cache bumped `cc-shell-v397` -> `cc-shell-v398`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py`. In an incognito reader tab on port 8770: at 1281px the panel was 340px wide and both selects fit inside it for CEFR and IELTS; at 390px the panel was fixed at left 25, right 365, top 126 (below header bottom 120) with selects inside; at 320px the panel was left 12, right 308, top 126 with selects inside; no child overflowed the panel; no console errors. UI not viewed as a screenshot.

## Phase 319 - Local Open English WordNet 2026 thesaurus data (2026-12-27)

- **Request.** Build the compact base Open English WordNet 2026 thesaurus JSON with per-letter chunks, index, irregular forms, and the required licence and credit files. Do not add the hover feature yet.
- **Change.** Added `tools/build_thesaurus.py`: downloads the pinned base zip `english-wordnet-2026-json.zip` (SHA-256 `126d2718...a04597`), checks source counts, converts entries and synsets to lower-case lookup words, and writes minified per-word records `s: [[pos, definition, members, example?], ...]` plus optional `a: [antonyms]`. Generated `thesaurus/index.json` (metadata, schema, counts, chunk map), `thesaurus/chunks/a.json`..`z.json` plus `other.json` for 310 non-letter headwords, `thesaurus/irregular-forms.json`, and copied `LICENSE.md`, `WNDB_License.txt` and generated `CREDITS.md`. Added a read-only `/thesaurus/` route in `server.py` (JSON, Markdown, text types; blocks parent paths) and added `thesaurus` to `pack_ship.py` `INCLUDE_DIRS` and `REQUIRED`. No HTML, JS or CSS changed; cache stays `cc-shell-v398`. Backup: `backups/thesaurus-data-20261227-141305/`.
- **Checked.** Source zip downloaded fresh; fresh rebuild matched generated files byte for byte (`diff -r`). Counts: 128,063 exact headwords, 127,365 lookup words, 107,535 synsets, 185,181 source senses (48 merged case duplicates), 4,396 irregular forms (52 shared forms), 6,625 antonym words, 0 unresolved antonym links, 0 empty definitions. Files: index 3,594 bytes; 27 chunks 24,789,674 bytes raw (7,198,387 gzip; largest `s.json` 2,909,286); irregular forms 88,423 bytes; licences and credits present. Tested `/thesaurus/index.json`, `chunks/h.json`, `chunks/other.json`, `irregular-forms.json`, `CREDITS.md`, `WNDB_License.txt`, `LICENSE.md` on server port 8771: all HTTP 200 with correct content type; `/thesaurus/../server.py` and encoded traversal return 404. `happy` lookup returns 4 senses and antonym `unhappy`. `python -m py_compile tools/build_thesaurus.py server.py pack_ship.py` passed. No UI change.

## Phase 320 - Dandelion thesaurus popup (2026-12-27)

- **Request.** Build the dandelion hover popup for the thesaurus as designed: no page text wrapping, sense grouping, at most 10 tips, and touch and keyboard support. Do not change the book text.
- **Change.** `reader.html`: added `#dandpop` dialog (head, flower, definition, more words, opposites) and its CSS; added `#dandpop` to the app-theme colour mapping. `js/reader-main.js`: added thesaurus loader (`/thesaurus/index.json`, `irregular-forms.json`, chunks), `thesLookup()` with exact headword, irregular form and base-form rules, `wordAtPoint()` using the caret API, 400 ms hover dwell, popup rendering with round-robin tip selection (max 10, one tip once, coloured by sense), definition caption, grouped "More words", separate opposites, click-to-copy, touch long-press bottom sheet, Alt+T shortcut, Esc close, and close on scroll/outside clicks. `sw.js`: cache `cc-shell-v398` -> `cc-shell-v399`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js` passed. Backup: `backups/dandelion-popup-20261227-150724/`.

## Phase 321 - WordNet as offline base in the Dictionary panel (2026-12-27)

- **Request.** Use the local WordNet thesaurus data as an offline base in the reader's Dictionary panel, showing part of speech, definitions, examples, synonyms and opposites, while keeping the existing dictionary cache and translation as extra information.
- **Change.** `js/reader-main.js`: `lookup()` now calls `thesLookup()` and renders a WordNet section first via `renderWordNetSection()` (pos, definition, example, synonyms, opposites). Existing cached dictionary entries render after it under a "Dictionary (cached)" heading. When no cached entry exists but WordNet data exists, the WordNet section still shows. `reader.html`: added CSS for `.wn*`. `sw.js`: cache `cc-shell-v399` -> `cc-shell-v400`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js` passed. Backup: `backups/dict-wordnet-20261227-151029/`.


## Phase 322 - Auto-save looked-up words off by default (2026-12-27)

- **Request.** Make auto-save of looked-up words off by default.
- **Change.** `js/reader-main.js`: changed the default for `autoSaveVocab` from on to off in the settings checkbox, the lookup save condition, and the command palette. `sw.js`: cache `cc-shell-v400` -> `cc-shell-v401`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js` passed.

## Phase 323 - Creative Reading toggle for the dandelion popup (2026-12-27)

- **Request.** Add an enable/disable control for the dandelion thesaurus popup under the Breeze Reading panel, named "Creative Reading", off by default.
- **Change.** `reader.html`: added a "Creative Reading" checkbox (`#creativeReadingToggle`) to the Breeze Reading panel. `js/reader-main.js`: added `creativeReadingOn()` (reads `prefs().creativeReading`), wired the checkbox to save the preference and close the popup when turned off, and gated the hover, touch and Alt+T handlers on it. `sw.js`: cache `cc-shell-v401` -> `cc-shell-v402`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js` passed. Backup: `backups/creative-reading-toggle-20261227-153452/`.

## Phase 324 - Slower dandelion popup and close on move away (2026-12-27)

- **Request.** Increase the popup open delay (too instant) and close the popup when the mouse moves a considerable distance away.
- **Change.** `js/reader-main.js`: hover dwell 400 ms -> 900 ms; touch long-press 500 ms -> 700 ms; mousemove handler now closes the open popup when the pointer is more than 220 px from the popup centre. `sw.js`: cache `cc-shell-v402` -> `cc-shell-v403`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js` passed.

## Phase 325 - Creative Reading mode icon (2026-12-27)

- **Request.** Add a lower-left active-mode icon for Creative Reading, like the Breeze icon, using the dandelion flower SVG from svgrepo.
- **Change.** `reader.html`: added a `data-mode="creative"` button to `#modebadge` with the dandelion flower SVG (viewBox 0 0 512 512, fill currentColor). `js/reader-main.js`: `syncModeBadge()` now shows it when `creativeReadingOn()` and turns Creative Reading off on click; initial sync added after the toggle wiring. `sw.js`: cache `cc-shell-v403` -> `cc-shell-v404`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js` passed.

## Phase 326 - Popup close uses popup edges (2026-12-27)

- **Request.** The popup closed too quickly on mouse move; use the popup edges as reference instead of its centre.
- **Change.** `js/reader-main.js`: mousemove close test now checks whether the pointer is more than 80 px outside the popup's bounding box (edges), not distance from centre. `sw.js`: cache `cc-shell-v404` -> `cc-shell-v405`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js` passed.

## Phase 327 - Spine hover cover not clipped at edges (2026-12-27)

- **Request.** In Spines view, the animated hover cover for books on the edges (and on the bottom shelf) was cut off.
- **Change.** `index.html`: `#rows.view-spines` horizontal padding 8 px -> 60 px, giving the hover cover room at the left and right edges. `sw.js`: cache `cc-shell-v405` -> `cc-shell-v406`.
- **Checked.** `node --check sw.js` passed.

## Phase 328 - Spine hover cover fixed positioning (2026-12-27)

- **Request.** Avoid padding the shelf; make the popped cover escape the clipping container instead.
- **Change.** `index.html`: reverted the shelf horizontal padding to 8 px; the hover cover now uses `position: fixed` (set on hover) with left/top computed in JS, flipping inward near window edges. Removed the temporary padding approach. `sw.js`: cache `cc-shell-v406` -> `cc-shell-v407`.
- **Checked.** `node --check sw.js` passed.

## Phase 329 - Creative Reading dandelion look and help (2026-12-28)

- **Request.** Make the Creative Reading pop-up look like a dandelion (connecting lines, part of speech under each alternative), use app theme colours, and add a "what each tool is" section to Help.
- **Change.** `js/reader-main.js`: dandelion petals now sit on dashed lines from the centre, show the part of speech in small parentheses, and use `var(--accent)` / `var(--text)`. `reader.html`: tip styles updated; Help overlay gained a "What each tool is" section. `sw.js`: cache `cc-shell-v409` -> `cc-shell-v410`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py` passed.

## Phase 330 - Breeze common-word skip and dandelion border removal (2026-12-28)

- **Request.** Improve Breeze Reading so common words are not highlighted and difficult words are not missed; remove ellipses tooltips; remove border boxes from dandelion petals.
- **Change.** `js/cefr-words.json`: added a `common` list (top frequency words plus A1-B1). `js/reader-main.js`: Breeze now skips common words; initial tooltip no longer shows ellipses. `reader.html`: dandelion petals have no border. `sw.js`: cache `cc-shell-v410` -> `cc-shell-v411`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py` passed.

## Phase 331 - Breeze exact CEFR levels and sentence-start words (2026-12-28)

- **Request.** Improve Breeze Reading so common words are not highlighted and difficult words are not missed; use a better exact-level source.
- **Change.** `js/cefr-words.json`: levels corrected/expanded from the CEFR-J/Octanove CEFR word list (HuggingFace w3nabil/english-cefr-wordlist), preserving meanings. `js/reader-main.js`: Breeze regex now also catches capitalised sentence-start words. `sw.js`: cache `cc-shell-v412` -> `cc-shell-v413`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py` passed.

## Phase 332 - Mind map side-panel tab (basic) (2026-12-28)

- **Request.** Start the mind-map feature with its button on the side panel.
- **Change.** Added a "Mind map" tab button in the side rail and a `mindmappane` with a canvas and node list. Basic node add, drag and localStorage save per book. `sw.js`: cache `cc-shell-v415` -> `cc-shell-v416`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py` passed.

## Phase 333 - Mind map server save, Buzan templates, delete and docs (2026-12-28)

- **Request.** Document the Mind map tab, save its nodes on the server like other book data, add delete for nodes, and add good templates on Tony Buzan's guidelines after checking *Mind Map Mastery*.
- **Change.** `reader.py`: added `mindmap` to the book state with `_clean_mindmap`, `mindmap`, `save_mindmap` and `delete_mindmap_node` (children move up to the parent). `server.py`: `GET /api/reader/mindmap` and `POST /api/reader/mindmap` (`save`, `delete`, `clear`), returning the book state like the notes endpoints. `js/reader-main.js`: replaced the localStorage-only list with a server-saved SVG map: 8 templates built from Buzan's Basic Ordering Ideas, central topic, coloured curved branches that get thinner outward, one keyword per node, add, drag, edit, delete, and migration of old localStorage nodes. `reader.html`: new pane controls/styles, Help "What each tool is" and "Side panel tabs" mentions, new Help section "Mind map" with Buzan's rules and how-to, export note. Docs: `USER_GUIDE.md`, `OVERVIEW.md`, `README.md`, `MIND_MAP_PLAN.md` (Buzan laws from *Mind Map Mastery*, storage, templates) and `intDocs/features.txt`. Backup: `backups/pre-mindmap-server-20261228.zip`. `sw.js`: cache `cc-shell-v416` -> `cc-shell-v417`.
- **Checked.** `python -m py_compile reader.py server.py`, `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py`, Python test of save/delete/state with a temp state file.

## Phase 334 - Mind map bezier branches and node colours (2026-12-28)

- **Request.** Make the connecting lines real bezier curves, and let the reader choose colours for nodes.
- **Change.** `js/reader-main.js`: branch paths now bow sideways with cubic Bezier control points, so vertical and horizontal connectors curve too; added `setMindColor` and colour controls that recolour the selected node and its branch; the central node uses its chosen colour when set. `reader.html`: added eight colour dots and a custom colour box to the Mind map pane, plus Help text. `USER_GUIDE.md`: documented colour choice and curved lines. `sw.js`: cache `cc-shell-v417` -> `cc-shell-v418`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py` passed.

## Phase 335 - Mind map tapered bezier branches (2026-12-28)

- **Request.** Check *Mind Map Handbook* (Tony Buzan) on branches, and make the connecting lines Bezier curves that start thick at the parent and taper thin toward the child node.
- **Book notes.** *Mind Map Handbook*, Chapter 2: "draw some thick branches radiating out from the central image. Use a different colour for each"; "Connect your main branches to the central image and connect your second and third-level branches to the first and second levels"; "Make your branches CURVED rather than straight-lined... Curved, organic branches, like the branches of trees".
- **Change.** `js/reader-main.js`: each branch is now a filled outline of a cubic Bezier, sampled at 18 points, with width shrinking from 11 px to 4 px for main branches, 6 px to 2.4 px for level 2 and 3.6 px to 1.4 px deeper. `reader.html`: Help text says the branches start thick at the parent and taper thin toward the child. `USER_GUIDE.md`: same note. `sw.js`: cache `cc-shell-v418` -> `cc-shell-v419`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py` passed.

## Phase 336 - Mind map chapter scopes, colours, reset and PNG/PDF export (2026-12-28)

- **Request.** Export the mind map in landscape or portrait as PNG or PDF; add at least 25 standard crayon/sketchpen colours; delete or reset the whole map; keep a separate map per chapter; download all maps of a book in one PDF.
- **Change.** `reader.py`: added `mindmaps` per book keyed `book` or `c<N>` (old `mindmap` reads as whole-book), scope-aware save/delete, `mindmap` title, and a standard-library PDF writer (`_mind_pdf_page`, `_build_pdf`, `export_mindmap_pdf`) that draws A4 vector pages in landscape or portrait, with tapered Bezier branches and node labels, and one page per map for `scope=all`. `server.py`: scope-aware `/api/reader/mindmap` reply and `GET /api/reader/export-mindmap` (`fmt=pdf`, `scope`, `orient`). `js/reader-main.js`: scope selector with chapter maps that follow page turns, 34 colour shades, Reset map, PNG export from an inline SVG rendered to canvas, PDF export, All maps PDF, per-scope local cache. `reader.html`: scope and export/reset controls, colour row layout, Help text. Docs: `USER_GUIDE.md`, `OVERVIEW.md`, `README.md`, `MIND_MAP_PLAN.md`, `intDocs/features.txt`. Backup: `backups/pre-mindmap-export-20261228.zip`. `sw.js`: cache `cc-shell-v419` -> `cc-shell-v420`.
- **Checked.** `python -m py_compile reader.py server.py`, `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py`, Python temp-state test of scopes, reset and PDF export.

## Phase 337 - Mind map delete warning shows attached nodes (2026-12-28)

- **Request.** When deleting a parent node with child nodes, warn that there are n nodes attached.
- **Change.** `js/reader-main.js`: `deleteMindNode` counts all attached child nodes with `mindAttachedCount` and shows them in the confirm text ("There are N nodes attached. They will move up to the parent."). `reader.html` and `USER_GUIDE.md`: Help and guide mention the warning. `sw.js`: cache `cc-shell-v420` -> `cc-shell-v421`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py` passed.

## Phase 338 - Mind map pop-out window and browser test (2026-12-28)

- **Request.** Test the Mind map in the browser (chapter scopes, colours, reset, delete warning, PNG/PDF export in both orientations, All maps PDF), fix failures, add a pop-out window and a way to collapse it back to the panel, and fix the PDF export "not found" error.
- **PDF error cause.** The running servers (8756/8772) were started before the export route existed. A fresh server on 8772 returned 200 with `application/pdf`; the user's main server on 8765 still needs a restart.
- **Change.** `reader.html`: added the **Pop out** button, a `#mindmapmodal` window with **Back to panel**, and styles that scale the canvas to about 1064 x 789 px. `js/reader-main.js`: `popOutMindMap` moves the pane into the pop-out slot; `collapseMindMap` (also on Esc) moves it back and hides it; overlay and auto-turn blockers include the pop-out window; Help and `USER_GUIDE.md` updated. `sw.js`: cache `cc-shell-v421` -> `cc-shell-v422`.
- **Browser test (fresh server, Chromium, key 513dd8:46).** Book template saved 14 nodes (13 branches) to whole-book scope; chapter 7 template saved 7 nodes as a separate map titled "Chapter 7 · Respect"; recolouring KEY IDEAS to #e53935 saved and recoloured its branch path; delete warning on CHARACTERS showed "There are 2 nodes attached. They will move up to the parent." (cancel kept 14 nodes, confirm reparented Main and Others to the root, 13 left); chapter reset left the book map at 13 and book reset left both at 0; PNG export produced valid 2480x1754 landscape and 1754x2480 portrait files; PDF export gave 200 PDFs for book/c7 landscape/portrait and all maps (2 pages in all maps, correct A4 orientation); pop-out opened the map at 1064x789 and Back to panel / tab click restored it. Test maps were left empty afterwards.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py` passed; browser console had no errors.

## Phase 339 - Mind map node shapes and branch thickness (2026-12-28)

- **Request.** Let the reader choose a node shape (circle, rectangle, ellipse or underline), use it on the central node and on all nodes, and vary the thickness of connecting lines.
- **Change.** `js/reader-main.js`: nodes keep a `shape` and the map keeps a `branch` thickness scale (0.4 to 2.4, default 1); `mindShapeSvg` draws the four shapes on the canvas and in the PNG SVG export; `setMindShape` applies the shape to the selected node, the central node or all nodes; `setMindBranch` changes the branch width scale; the select shows the selected node's shape. `reader.py`: `_clean_mindmap` keeps `shape` and `branch`; `_mind_pdf_page` draws circles, ellipses and underlines and scales branch widths by `branch`. `reader.html`: shape picker row with Selected node, Central node and All nodes buttons, Lines slider with value, hint and Help text. `USER_GUIDE.md` and `MIND_MAP_PLAN.md` updated. Backup: `backups/pre-mindmap-shapes-20261228.zip`. `sw.js`: cache `cc-shell-v422` -> `cc-shell-v423`.
- **Checked.** `python -m py_compile reader.py server.py`, `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py` passed.

## Phase 340 - Mind map dropdown menus readable and not cut off (2026-12-28)

- **Request.** The drop-down menus were not clearly visible and looked cut off in the Mind map pane. Check every drop-down menu.
- **Cause.** The export row held two selects and a button in the 264 px side panel, so both selects were squeezed and their text was cut. The selects also used the browser arrow, which is faint when the app theme and the reader theme differ, and option colours were not set for the side panel.
- **Change.** `reader.html`: every Mind map select (scope, template, shape, export format, orientation) is now 32 px tall, full width in its row, with 9 px left padding, a drawn arrow that shows in light and dark themes, and a focus ring. The export format and orientation selects have their own row; Export and All maps PDF share the next row; Reset map has its own row. Options for side panel, overlay, dictionary and translation selects set both background and text colour, so option lists stay readable in every theme. `sw.js`: cache `cc-shell-v423` -> `cc-shell-v424`. Backup: `backups/pre-mindmap-dropdowns-20261228.zip`.
- **Checked.** `node --check sw.js`, `python tools/check_help.py` passed. The Mind map pane was then checked in the browser; see Phase 341.

## Phase 341 - Mind map shapes kept on save and export, browser check of menus (2026-12-28)

- **Request.** Open the reader in a browser, check every Mind map drop-down in light and dark themes, fix anything cut off or hard to read, confirm on screen. Also: node shapes reset when selecting another node and when exporting.
- **Cause of the shape reset.** The running server on port 8765 was started before the shape code existed, so its save reply dropped `shape` and `branch` and its PDF used the default shape. Separately, a slow earlier save reply could replace a newer map, and a PDF export did not wait for the save in flight. Also the "Central node" button text was clipped in the side panel.
- **Change.** `js/reader-main.js`: `saveMindMap` numbers each save and ignores any reply that is not the newest; `mindSavePending` is awaited before a PDF export, so the PDF matches the map on screen; choosing a shape in the menu now applies it to the selected node at once. `reader.html`: shape buttons are two rows (Selected node + Central node, then All nodes) so no label is cut; export format option is now "PNG image" / "PDF file". `sw.js`: cache `cc-shell-v425` -> `cc-shell-v426`. Restarted the server on port 8765 with the current code. Backup: `backups/pre-shape-save-fix-20261228.zip`.
- **Browser check (Chromium, key 513dd8:46, fresh server on 8765).** All five Mind map menus measured with no text cut and option contrast 18.94:1 (light) and 14.39:1 (dark); screenshots taken in light and dark. Pop-out menus also not cut. A circle shape stayed on its node after selecting another node; ellipse, underline and All nodes saved to the server (`book` map, 14 nodes) with line thickness 1.8; the dropdown showed each selected node's own shape. An immediate PDF export after a shape change saved first: PDF was 200 `application/pdf` with 13 circle/ellipse shapes and 1 underline; PNG export was 2480x1754 and shapes stayed in the saved map. Test map was reset to empty afterwards.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile reader.py server.py`, `python tools/check_help.py` passed.

## Phase 342 - Leaf branches stop at the node edge (2026-12-28)

- **Request.** If a node is the last node and has no children yet, its connecting line should only reach the edge of the node, not the centre.
- **Change.** `js/reader-main.js`: `mindLeafEnd` finds where the branch meets the boundary of the child's shape (rectangle box, circle radius, ellipse curve). In `renderMindMap` and `mindMapExportSvg` a branch to a leaf node now ends at that boundary point; branches to nodes with children still meet the centre. `reader.py`: `_mind_pdf_page` uses the same rule, with a `label_box` helper shared by branches and nodes. `USER_GUIDE.md`: noted the rule. `sw.js`: cache `cc-shell-v426` -> `cc-shell-v427`. Backup: `backups/pre-leaf-branch-end-20261228.zip`. Restarted the server on port 8765.
- **Browser check (Chromium, key 513dd8:46).** A two-node map (Root, Leaf) with the leaf as Underline: the branch path stopped 13 px from the leaf centre on a 28 px tall node, at its edge, not at the centre. PDF export returned 200. Test map reset to empty afterwards.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile reader.py server.py`, `python tools/check_help.py` passed.

## Phase 343 - Branches welded to node edges (2026-12-28)

- **Request.** The lines that end on nodes were not welded to the node.
- **Cause.** Phase 342 stopped a leaf branch at the boundary point along the straight parent-to-node ray, but the bowed curve arrived at a different angle. The flat tip was skewed against the outline, and the rounded corner radius of the node box was ignored, so a gap or overlap could show.
- **Change.** `js/reader-main.js`: replaced `mindLeafEnd` with `mindShapeInside` (matches `mindShapeSvg`, including rounded corners and the underline bar) and `mindBranchTrim` (finds where the natural Bezier leaves the parent shape and enters the child shape). `renderMindMap` and `mindMapExportSvg` now draw only the trimmed part of the curve. `reader.py`: same helper logic in `_mind_pdf_page`. Branches now meet both the parent and the child node on their edge, along the real curve direction. `USER_GUIDE.md`: updated the rule. `sw.js`: cache `cc-shell-v427` -> `cc-shell-v428`. Backup: `backups/pre-branch-weld-20261228.zip`. Restarted the server on port 8765.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile reader.py server.py`, `python tools/check_help.py`. Browser and PDF checks listed below.

## Phase 344 - Branches tucked into both node edges (2026-12-28)

- **Request.** The lines that end on nodes were not welded to the node. The start of each line on the parent node must also join the parent fully, and the same for the child.
- **Cause.** Underline nodes used the padded label box as their outline, so a branch could stop in empty space beside the text or the underline bar. The branch ends also met the edge exactly, which can leave a hairline gap.
- **Change.** `mindShapeInside` (JS) and `shape_inside` (Python) now use the visible text line plus the underline bar for Underline nodes, so branches meet ink, not padding. `mindBranchTrim` and `trim_branch` extend both ends 1.4 px under the node edge so the branch tucks into the parent and the child with no gap. These rules apply on the canvas, in the PNG export and in the PDF export. `sw.js`: cache `cc-shell-v429` -> `cc-shell-v430`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile reader.py server.py`, `python tools/check_help.py`. Browser and PDF checks listed below.

## Phase 345 - Masked branch joints, cascade delete, double-check reset (2026-12-28)

- **Request.** The line start on the parent node and end on the child node must join the node fully. Deleting a parent node must delete its children. Resetting a mind map to blank must ask for confirmation twice.
- **Weld change.** `js/reader-main.js`: replaced the JS trim (`mindShapeInside`, `mindBranchTrim`) with an SVG mask. `mindShapeMask` makes a hole for every node shape (rounded rect, circle, ellipse, underline). For Underline nodes the hole is the text column plus a slab from the text bottom down through the underline bar, so a branch meets the letters or the bar and cannot show between them or across the bar. Branches are drawn along the full centre-to-centre curve and cut by the mask at the visible edge of both nodes, in `renderMindMap` and `mindMapExportSvg`, so each joint closes across the full branch width. `reader.py`: the same underline area in `shape_inside`, with the 1.4 px tuck. Tested on the Book overview template and on a mixed map (circle, rect, ellipse, underline): branches leave the parent edge and meet the child edge with no gap; the all-Underline map has no branch stubs between text and underline bar. `sw.js`: `cc-shell-v432` -> `cc-shell-v433`.
- **Delete change.** `deleteMindNode` collects the node and all descendants (`mindSubtreeIds`), warns with the child count ("It/They will be deleted too"), and removes the whole subtree. The selection moves to the parent when the selected node is deleted.
- **Reset change.** `resetMindMap` now asks twice ("Reset ... to blank?" then "Are you sure? This cannot be undone.") before it clears the map. `reader.html` Help, `USER_GUIDE.md` updated. `sw.js`: `cc-shell-v431` -> `cc-shell-v432`. Backup: `backups/pre-delete-cascade-reset-20261228.zip`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile reader.py server.py`, `python tools/check_help.py` passed. Browser checks: cascade delete of a parent removed its children; reset asked twice and cancelled on No; accepted twice left the map blank.

## Phase 346 - Branches join the underline bar (2026-12-28)

- **Request.** Lines ending on a node and lines leaving a parent node must be fully joined to the node. For an Underline node (usually the last child) the line must touch the underline.
- **Change.** `js/reader-main.js`: `mindJoinPoint` / `mindBranchJoins` choose the join point for each branch. Filled shapes join at the centre and the mask cuts the branch at the shape edge. Underline nodes join their underline bar: a branch ends on the bar end nearest the other node (or the bar middle when the other node is straight above or below), and a branch from an Underline parent starts at the bar end nearest its child. Used in `renderMindMap` and `mindMapExportSvg`. The underline mask now covers the full bar with round caps, and the text column, so branches meet the bar or letters and never show through the gap. `reader.py`: same join points and underline area in `_mind_pdf_page`. `USER_GUIDE.md` updated. `sw.js`: `cc-shell-v433` -> `cc-shell-v434`. Backup: `backups/pre-underline-join-20261228.zip`. Restarted the server on port 8765.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile reader.py server.py`, `python tools/check_help.py`. Browser checks (key 513dd8:46): on the all-Underline Word or concept map all six branches start and end exactly on the underline bar (anchor error 0 for every branch; end Y equals the bar Y for every branch), screenshot `mindmap-weld-underline3.png`; the Rectangle Book overview template shows flush joints at the parent and child box edges, screenshot `mindmap-weld-rect2.png`. PDF export: 200 for the Rectangle map (14 rounded rects) and 200 for the all-Underline map (14 underline strokes), after fixing the `sx`/`sy` unpack in `_mind_pdf_page`. Test map reset to empty afterwards.

## Phase 347 - Mind map editor always light with a white canvas (2026-12-28)

- **Request.** The mind map editor should always use a light theme, preferably a white background, whatever the app theme is.
- **Change.** `reader.html`: `.mmcanvas` (side panel and pop-out) now has a white background and light border. A scoped light theme block sets the light palette variables on `#side .sidebody:has(#mindmappane:not([hidden]))` (only while the Mind map pane is shown) and on `#mindmapmodal .mm-popsheet` (pop-out window), with `color-scheme:light` so native controls and option lists come up light. `#mindmappane` gets a white background and dark text. `js/reader-main.js`: canvas node text is fixed `#222222` on pale node fills and `#ffffff` on the centre and main nodes (it was `var(--text)`, which is light in dark themes), and the selected-node dashed ring is fixed blue `#2f6fb5` so it shows on white. `USER_GUIDE.md` updated. `sw.js`: `cc-shell-v434` -> `cc-shell-v435`. Backup: `backups/pre-mindmap-light-theme-20261228.zip`.
- **Browser check (Chromium, key 513dd8:46, dark theme forced on the page).** With the Mind map tab open: side body, pane and canvas background `rgb(255,255,255)`; pane and row text `rgb(15,17,17)`; scope select background white with dark text and light option; Add button `rgb(255,216,20)` with dark text; small note `rgb(107,107,107)`; SVG node text fills only `#ffffff` and `#222222`; selected-node ring `#2f6fb5`. Pop-out: sheet white, head text dark, canvas white, select light with dark option. After switching to another tab the side body returned to the dark theme. Screenshot: `mindmap-light-editor-dark.png`. Test map reset to empty afterwards and the saved theme restored by reload.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile reader.py server.py`, `python tools/check_help.py` passed.





## Phase 348 - Collapse a branch and mind map keyboard shortcuts (2026-12-28)

- **Request.** Add an option to collapse a branch. Also check the iMindMap 11 shortcut document at https://www.scribd.com/document/415316729/imindmap-11 and use useful keyboard shortcuts.
- **Collapse change.** `js/reader-main.js`: node data now carries `collapsed`. `mindVisibleNodes()` hides every node below a collapsed node, on the canvas, in the Nodes list and in PNG export. A folded node shows a blue `+N` badge with the number of hidden nodes; its row has a caret (▾ open, ▸ folded) that folds and unfolds it. `#mindmapfold` button (beside Reset map) collapses or expands the selected branch; it is disabled when the selected node has no children. `toggleMindFold`, `mindCollapseSelected`, `mindExpandSelected`. The state is saved with the map, stays after reload and is kept in PNG and PDF exports. `reader.py`: `_clean_mindmap` keeps `collapsed` as a strict bool; `_mind_pdf_page` skips hidden nodes and draws the same `+N` badge on a folded node. `reader.html`: fold button, canvas `tabindex="0"` with a focus ring, fold row/button CSS, Help text. `USER_GUIDE.md` updated.
- **Shortcuts adopted (iMindMap 11).** `Insert` or `Ctrl+Enter` adds a child branch; `Enter` adds a sibling branch; `F2` edits; `Delete`/`Backspace` deletes the node and its children; `←` selects the parent; `→` selects the first child (or opens a folded branch); `↑`/`↓` move between siblings (from the centre, `↓`/`↑` move to the first/last main branch); `Shift+Alt+Down` collapses and `Shift+Alt+Up` expands the selected branch. Keys do nothing while typing in a box or menu. The source is an unverified user-uploaded guide on Scribd; the chosen keys match iMindMap 11 where they do not clash with browser or reader shortcuts. `Tab` was not used because it moves focus; `Ctrl+B`/`Ctrl+I` were not used because they are taken by the reader; `Ctrl+Z`/`Ctrl+Y`, zoom and colour shortcuts were left to the browser or existing controls.
- **Files.** `js/reader-main.js`, `reader.html`, `reader.py`, `sw.js`, `Documentation/USER_GUIDE.md`, `Documentation/BUILD_LOG.md`. Backup: `backups/pre-collapse-shortcuts-20261228.zip`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile reader.py server.py`, `python tools/check_help.py` (81 keys). Browser checks on Chromium tab `b0f7efc6-d920-4921-8beb-a9a96f715da0`: Book overview template (14 nodes) applied; collapsing CHARACTERS hid 2 nodes, showed a `+2` badge and reduced the Nodes list and SVG from 14 to 12; caret click and the fold button both work; Shift+Alt+Down/Up collapse and expand; Insert, Enter, Delete and the arrow keys move the selection and add or remove nodes; server save kept `collapsed:true`; PDF export had 2 branches and a `+1` badge where collapsed (3 branches and no badge when expanded); test maps reset to empty afterwards. `sw.js`: cache `cc-shell-v443` -> `cc-shell-v444`. Server restarted on port 8765.


## Phase 349 - Solid colour for the central idea (2026-12-28)

- **Request.** Use a solid colour instead of a gradient fill for the central idea in the mind map; gradients are never used.
- **Change.** `js/reader-main.js`: the centre node now fills with solid `#2f6fb5` (or its chosen colour) on the canvas and in the PNG export instead of the `mmgrad`/`mmexpgrad` linear gradients; the gradient `<defs>` were removed. The PDF export already used a solid fill. `sw.js`: cache `cc-shell-v444` -> `cc-shell-v445`.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`. Browser check: Book overview template centre node fill is `#2f6fb5`, no `<linearGradient>` in the SVG. Test maps reset to empty.


## Phase 350 - Review after handoff and test-map cleanup (2026-12-29)

- **Review.** No source files changed after Phase 349. The app server was started again on port 8765 at 10:23 on 2026-12-29 from the current code; it answers `/` and `/reader` with 200. `user/reader-state.json` and `user/ui-state.json` changed through normal use.
- **Error found.** Two books still held populated mind-map test templates: `b0c11b:1651` (book map, 9 nodes, Chapter map with centre "10", Q1, Q2) and `af5f69:1422` (book map, 14 nodes, Book overview). Both dated 2026-12-28 before the server mind-map phase and were migrated test data.
- **Fix.** Saved both `book` maps as empty with their original titles through `/api/reader/mindmap`. Backup: `backups/user-state.pre-mindmap-testmap-cleanup-20261229.json`. All mind maps in the state are now empty. Checked: state file, API reply, `node --check js/reader-main.js`, `node --check sw.js`, `python -m py_compile reader.py server.py`, `python tools/check_help.py`.

## Phase 351 - Release v1.1.4 prep, pack-ship fixes, macOS/Linux packages (2026-12-29)

- **Pack check.** `pack_ship.py` shipped `thesaurus`, `js/` and `vendor/`, but it did not ship `Calibre Crawler.command` (the macOS launcher), gave `.command` no executable bit, and `install.py` `COPY_DIRS` did not copy `thesaurus/`, so an installed copy would have lost the WordNet data. Fixed both: `pack_ship.py` includes `Calibre Crawler.command` in `INCLUDE_FILES` and `REQUIRED`, packs `.sh` and `.command` as LF with mode 755, and its `SHIP-README.txt` now covers macOS, the mind map, Breeze Reading, Creative Reading and the WordNet dictionary. `install.py` copies `thesaurus/`, requires its key files and gives `Calibre Crawler.command` LF endings and mode 755. `VERSION` -> `v1.1.4`.
- **Packages.** `pack_ship.py` now writes three archives from the same 310 files: `releases/calibre-crawler-v1.1.4.zip` (Windows), `releases/calibre-crawler-v1.1.4-macos.tar.gz` and `releases/calibre-crawler-v1.1.4-linux.tar.gz`. The tar.gz files keep mode 755 for `run.sh` and `Calibre Crawler.command` and LF endings; zip regular files are 644. Checked: zip has 312 entries (310 files + `config.example.json` + `SHIP-README.txt`), no `config.json`, `user/`, `reader-state.json` or `backups/`; both tar.gz files also have 312 entries with mode 755 on both launchers.
- **Release docs.** Added `releases/v1.1.4.md` (GitHub release notes with sizes and SHA-256 for all three packages) and `releases/v1.1.4-mobileread.txt` (MobileRead BBCode). The repo also had the untracked v1.1.3 release notes and zip from 2026-12-27; they are committed with this push.
- **Last release on git.** Before this push, the last GitHub release and tag were `v1.1.0` (2026-12-26) and git `master` was at Phase 328. `v1.1.3` existed only as local files in `releases/`.
- **Checks.** `node --check js/reader-main.js`, `node --check sw.js`, all three inline scripts in `index.html`, `python -m py_compile reader.py server.py pack_ship.py install.py`, `python tools/check_help.py` (81 keys) and `python tools/check_fonts.py` passed. The macOS and Linux packages were not run on a real Mac or Linux machine.

## Phase 352 - Read shelf and read dates (2026-12-29)

- **Request.** Add an option to mark a book as read, a Read shelf where read books move, and start/finish reading dates the reader can choose.
- **Server.** `server.py`: `SHELF_LABELS` adds `read: Read`; `shelves.json` now also stores `readDates` (`{key: {start, finish}}`). `load_read_dates()` / `set_read_dates()` validate dates as `YYYY-MM-DD`. `set_shelf(key, "read", True)` removes the book from `tbr`, keeps or sets a finish date (today if missing) and the book leaves Continue reading via `book_reader.set_finished`. Taking it off Read clears its dates. `POST /api/shelves` accepts `{key, start, finish}` for date edits; `GET /api/shelves` returns `readDates` and start/finish on Read shelf books. `shelves.json` import validation accepts `read` and `readDates`.
- **Date picker fix.** `index.html`: the details panel click handler ignored `input/select/textarea`, so clicking a date field no longer calls `selectBook` and re-renders the panel before the picker can open. `boot()` awaits `runSearch(true)` before `enterShelfView`, so a direct `?shelf=read` load keeps the Read shelf rows. Cache `cc-shell-v447`.
- **Library page.** `index.html`: new **✓ Read** row button, **+ Read** details button, Started/Finished date inputs in the details panel, Read shelf category and shelf view (sorted by finish date, newest first; `/ ?shelf=read` opens it), and read cards included in the shelf book test. `sw.js`: cache `cc-shell-v445` -> `cc-shell-v446`.
- **Checked.** `node --check sw.js`, all 3 inline scripts in `index.html`, `python -m py_compile server.py`. Server functions tested on a temp `shelves.json`: marking read moves from TBR, sets finish to today, dates save and validate, bad date rejected, removing read clears dates. UI not opened in a browser.

## Phase 353 - Donate button, Feature Guide and README overview (2026-12-30)

- **Request.** Update the GitHub README overview for all the new features. Add a detailed guide that tells what, why and how for each feature and its keyboard shortcuts. Add a Donate button on the main toolbar that opens a panel with the author's kindness letter and links to Instagram, The Opinionated Owl and his profile.
- **Change.** `index.html`: added the **Donate** button in the header, a `#donateDlg` modal with the kindness letter and the three links, CSS for the panel, and `openDonate`/`closeDonate` with Close, outside-click and `Esc` handlers. `sw.js`: cache `cc-shell-v447` -> `cc-shell-v448`. `README.md`: updated the intro, Library and Reader feature lists (Read shelf and dates, reading record, 67 themes and theme maker, Breeze Reading, Creative Reading, WordNet dictionary, hands-free reading, profiles, Donate), added a Feature guide section and the author's three links. New `Documentation/FEATURES_GUIDE.md`: What / Why / How / Shortcuts for every main feature and a full shortcut sheet. `OVERVIEW.md`, `USER_GUIDE.md`, `CHANGELOG.md` updated; `OVERVIEW.html`, `USER_GUIDE.html` and `FEATURES_GUIDE.html` rebuilt with pandoc.
- **Checked.** Inline scripts, `node --check sw.js`, `python tools/check_help.py`, pandoc rebuilds.

## Phase 354 - Donate button in the reader toolbar (2026-12-30)

- **Request.** Put the Donate button in the reader toolbar too.
- **Change.** `reader.html`: added the heart `#donatebtn` button in the header before Help, the `#donatedlg` overlay with the same kindness letter and the three links, and `.kindness-message` / `.donate-links` styles. Updater: Help top-bar list names the Donate button. `js/reader-main.js`: `openDonate`/`closeDonate` with Close, outside click, `Esc` and focus return; the dialog joins the overlay lists so Space and auto page turn do not act under it. `sw.js`: cache `cc-shell-v448` -> `cc-shell-v449`. README, OVERVIEW, USER_GUIDE, CHANGELOG and HTML docs updated.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, `python tools/check_help.py`, pandoc rebuilds.

## Phase 355 - Pulsing Donate heart, icon-only library button, underlined em line (2026-12-30)

- **Request.** Make the Donate icon pulsate like a CSS heart animation. Remove the text label of the Donate button in the library toolbar. Wrap the line "I simply hope that a little kindness gets passed along." in `<em>` and underline it in the Donate panel.
- **Change.** `index.html`: `#donateBtn` is now icon-only (34px round button, `aria-label="Donate"`, no text). Added `@keyframes heartPulse` with a 1.6s scale beat on the pink `#ff4d6d` heart SVG, turned off under `prefers-reduced-motion: reduce`. `#donateDlg .kindness-message em` is italic and underlined. `reader.html`: same pulse on the `#donatebtn` heart, same `<em>` underline in `#donatedlg`, Help top-bar line notes the pulsing heart. `sw.js`: cache `cc-shell-v449` -> `cc-shell-v450`. README, OVERVIEW, USER_GUIDE, FEATURES_GUIDE, CHANGELOG and HTML docs updated.
- **Checked.** `node --check sw.js`, inline script parse of `index.html`, `python tools/check_help.py`, pandoc rebuilds. Not viewed in a browser.

## Phase 356 - Release v1.1.5 (2026-12-30)

- **Request.** Check the features added since the last release (v1.1.4) and make a new release with the related documents.
- **New since v1.1.4.** Read shelf and read dates (Phase 352); Donate button in the library and reader toolbars with the kindness letter (Phases 353-354), now a pulsing heart icon with no library text label and an underlined `<em>` line (Phase 355); Feature Guide (`Documentation/FEATURES_GUIDE.md` + `.html`); README overview update and root README sync with the Calibre link, "not a library manager" note and Kovid Goyal thanks.
- **Pack.** `pack_ship.py`: `VERSION` -> `v1.1.5`; `SHIP-README.txt` names the Read shelf, the Started/Finished dates and the Donate button, says `shelves.json` holds read dates, and uses the v1.1.5 macOS/Linux archive names. Built `releases/calibre-crawler-v1.1.5.zip` (12,320,772 bytes), `calibre-crawler-v1.1.5-macos.tar.gz` and `calibre-crawler-v1.1.5-linux.tar.gz` (12,119,347 bytes each), 310 files plus `config.example.json` and `SHIP-README.txt` (312 entries each).
- **Release docs.** Added `releases/v1.1.5.md` (GitHub release notes with sizes and SHA-256 for all three packages) and `releases/v1.1.5-mobileread.txt` (MobileRead BBCode). CHANGELOG updated. No front-end change, so the cache stays `cc-shell-v450`.
- **Checks.** `node --check js/reader-main.js`, `node --check sw.js`, all three inline scripts in `index.html`, `python -m py_compile reader.py server.py pack_ship.py install.py`, `python tools/check_help.py`, `python tools/check_fonts.py`. The macOS and Linux packages were not run on a real Mac or Linux machine.

## Phase 357 - Feature Guide button in the toolbars (2026-12-30)

- **Request.** Add feature guide access from the toolbar.
- **Change.** `index.html`: book icon link `#guideBtn` in the library header (`/guide`, new tab), round 34px like the Donate heart. `reader.html`: `#guidebtn` book icon in the reader toolbar before the heart; Help top-bar list names the Feature Guide. `js/reader-main.js`: clicking `#guidebtn` opens `/guide` in a new tab. `server.py`: new route `/guide` (and `/guide.html`) serves `guide.html`. `sw.js`: `/guide` joins the offline shell; cache `cc-shell-v450` -> `cc-shell-v451`. `guide.html`: new page at the app root, built from `Documentation/FEATURES_GUIDE.md` with `pandoc -s --metadata pagetitle="Calibre Crawler — Feature Guide" -H tools/guide_style.html -o guide.html`, so it has its own light/dark look and no external files. `tools/guide_style.html`: the page style. `pack_ship.py`: `guide.html` added to `INCLUDE_FILES` and `REQUIRED`; `SHIP-README.txt` names the book icon in both toolbars. Section 1.13 added to `FEATURES_GUIDE.md`; `USER_GUIDE.md`, `OVERVIEW.md`, `CHANGELOG.md`, README (project and root) updated; `FEATURES_GUIDE.html`, `OVERVIEW.html`, `USER_GUIDE.html` rebuilt with pandoc.
- **Checked.** `node --check js/reader-main.js`, `node --check sw.js`, all three inline scripts in `index.html`, `python -m py_compile reader.py server.py pack_ship.py install.py`, `python tools/check_help.py`, `python tools/check_fonts.py`, and a server smoke test of `GET /guide` (200, HTML, contains the guide title). The page was not viewed in a browser. Packages were not rebuilt; the next release will carry `guide.html`.
- **Follow-up.** The live server on port 8765 still ran the old code, so `GET /guide` gave 404. The server was restarted. Section 3.5 (Zettelkasten notes) in `FEATURES_GUIDE.md` was expanded to cover the `+ Zettel` dialog, tags, links, backlinks, source book and chapter, edit and delete, export formats and the dialog keys. `guide.html` and `FEATURES_GUIDE.html` were rebuilt with pandoc.
- **Guide page theme and contents bar.** `guide.html` now uses the app theme and has a sticky side contents bar. New `tools/build_guide.py` copies every `html[data-theme]` block from `index.html`, fills the `/*__APP_THEMES__*/` marker in `tools/guide_style.html` (now CSS only, using app tokens: `--bg`, `--panel`, `--text`, `--link`, `--line`, `--sel`, `--aside-bg`), runs pandoc, then wraps the body in `.glayout` with `<aside class="gnav">` links from the h2/h3 headings and a script. The script reads `crawlerTheme` from localStorage, then `/api/ui` library `theme`, and applies a `crawlerCustomThemes` custom theme with injected CSS. It also toggles the bar on screens 900 px and less, marks the active link on scroll and hides the bar in print. `sw.js` cache `cc-shell-v451` -> `cc-shell-v452`. `FEATURES_GUIDE.md` section 1.13, `OVERVIEW.md`, `CHANGELOG.md` updated; `FEATURES_GUIDE.html` and `OVERVIEW.html` rebuilt with pandoc. Rebuild command: `python tools/build_guide.py`.
- **Guide page layout like the reader Help.** `tools/guide_style.html` rewritten to follow the `#helpmodal` Help overlay: side nav with uppercase group labels (h2 parts) and accent-soft active rows for h3 sections, sticky title bar (`.ghead`, serif 17px), main text in a `--panel` column, serif h2/h3 with line separators, h4 and `strong.lead` labels in 11px uppercase `--dim`, `code` as key-style chips (2px bottom border), shortcut tables with row lines only, and a `.gintro` note card. `tools/build_guide.py` moves the pandoc h1 into `.ghead`, turns `What it is.` / `Why it exists.` / `How to use it.` / `Shortcuts.` lead-ins into `h4` (alone) or `strong.lead` (with text), and wraps the text before the first h2 in `.gintro`. Theme reading, side bar toggle and scroll-spy script are unchanged. `sw.js` cache `cc-shell-v452` -> `cc-shell-v453`. `OVERVIEW.md` and `CHANGELOG.md` updated. Not viewed in a browser.
- **Guide page fix after browser check.** Viewed `/guide` in a browser. The page first showed as plain text because `tools/build_guide.py` `theme_css()` matched JS template lines in `index.html` (`html[data-theme="${id}"]{...`), and their braces broke the CSS parse. The theme regex now allows only plain theme ids and blocks without inner braces, so 67 theme blocks are copied and no JS leaks into the style. Rebuilt `guide.html`. Viewed wide (1400 px), narrow (430 px, menu button and title do not overlap, no side scroll) and dark theme (contrast good). `sw.js` cache `cc-shell-v453` -> `cc-shell-v454`.

## Phase 358 - Guide scroll-spy fix and theme follow check (2026-12-31)

- **Request.** Check in a browser that the Feature Guide side bar marks the current section on scroll, fix it if the active row does not update, and confirm the guide follows the app theme when it switches between light, dark and a custom theme.
- **Change.** `tools/build_guide.py` script: `spy()` now marks the active h3 link and its h2 group label (`aria-current` on both); the scroll handler adds a 120 ms timer fallback next to `requestAnimationFrame`, because a background tab pauses paint frames; `spy` also runs on `resize`, `hashchange` and `load`. The `storage` listener now also re-applies the theme when `crawlerCustomThemes` changes. Rebuilt `guide.html`. `sw.js` cache `cc-shell-v454` -> `cc-shell-v455`. `CHANGELOG.md` updated.
- **Checked.** In the browser (port 8766): the preview tab reported `visibilityState: hidden`, so it sent no real scroll events and a wheel scroll timed out; the handler was checked by dispatching `scroll` after scrolling to 0, 4000, 9000, 14000 and the end. The active row changed to 1.8, 2.5, 3.4 and Focus mode, with the matching part label marked. A real wheel scroll in a visible tab was not checked. In the app tab the theme was switched to Dracula (dark), Forest (light) and the custom theme HP; the guide tab followed each time (dark: page `rgb(40,42,54)`, panel and side bar `rgb(52,54,65)`, text `rgb(248,248,242)`; light: page `rgb(241,243,240)`; custom: injected `html[data-theme="custom-my-theme"]` rule applied, also after a guide reload). The app theme was put back to Forest. `node --check sw.js`, `python -m py_compile tools/build_guide.py`.

## Phase 359 - Collapsible guide rail, closed by default (2026-12-31)

- **Request.** Make the Feature Guide side rail collapsible by its hierarchy (each part folds its sections), start with all parts collapsed, and use the app theme colours for the rail.
- **Change.** `tools/build_guide.py`: `build_nav()` now makes one `.gngroup` per h2 part with a `.gntoggle` button (`aria-expanded`, `aria-controls`, `aria-label`), its `.lvl1` label and a `.gnsubs` box of `.lvl2` links. The script reads open parts from `localStorage` `guideNavOpen`; all parts start collapsed. A toggle click opens or closes its part and saves the state. A hash link opens the part of its target heading. Scroll-spy no longer opens parts, so a closed part stays closed and its part label still shows the current position. `tools/guide_style.html`: group, toggle and chevron styles using app theme tokens (`--aside-bg`, `--aside-text`, `--aside-dim`, `--hover`, `--accent`, `--accent-soft`, `--link`), collapsed `.gnsubs` hidden, chevron rotation off under reduced motion. Rebuilt `guide.html`. `sw.js` cache `cc-shell-v456` -> `cc-shell-v457`. `CHANGELOG.md` updated.
- **Docs and Help follow-up.** `Documentation/FEATURES_GUIDE.md` section 1.13, `USER_GUIDE.md`, `OVERVIEW.md` and both READMEs now describe the foldable side rail (parts start collapsed, open parts remembered, a section link opens its part, current section and part marked). The reader Help row for the Feature Guide names the foldable bar (`reader.html`). Rebuilt `guide.html` with `python tools/build_guide.py` and `FEATURES_GUIDE.html`, `USER_GUIDE.html`, `OVERVIEW.html` with pandoc. `sw.js` cache `cc-shell-v457` -> `cc-shell-v458`. `intDocs/features.txt`, `intDocs/CHECKLIST.md` and `intDocs/done by Beam.md` updated (not committed). `CHANGELOG.md` updated.
- **Checked.** In the browser (port 8766): fresh load showed all 5 parts collapsed; toggle opened Part 1 (`display: block`, stored `["part-1-library-page"]`); a reload kept that state; `#focus-mode` opened Part 2; scrolling to 2.5 marked Part 2 and 2.5 but left Parts 2-5 closed. In the app tab switched to Dracula; the guide rail followed (rail background `rgb(52,54,65)`, text `rgb(248,248,242)`, fold button `rgb(160,160,163)`), then switched back to Forest. Not checked with a real wheel scroll (preview tab is hidden). `node --check sw.js`, `python -m py_compile tools/build_guide.py`.

## Phase 360 - Rebuild v1.1.5 packages with guide.html (2026-12-31)

- **Request.** The v1.1.5 packages do not include `guide.html` or the new build tools. Rebuild the three packages so the archives include the Feature Guide page, and update the release notes and checksums.
- **Change.** Ran `python pack_ship.py`: `releases/calibre-crawler-v1.1.5.zip` (12,358,867 bytes, SHA-256 `d04cb848293f78f754743149a1f72eb1db25181cce63ef74316e6d937e86ebe2`), `calibre-crawler-v1.1.5-macos.tar.gz` and `calibre-crawler-v1.1.5-linux.tar.gz` (12,156,385 bytes each, SHA-256 `d42b8ae6f955b7e4b8b1ef73a0d78b13f6892233a54d44e5221bb038025071b2` and `1ddcc1919f57e16b72bf2eef3f0e5a179773044a55177804036d8d28df7cf0d3`), 311 app files plus `config.example.json` and `SHIP-README.txt` (313 entries each). `releases/v1.1.5.md` and `releases/v1.1.5-mobileread.txt`: date 2026-12-31, new sizes and SHA-256 values, Feature Guide page added, cache `cc-shell-v458`, packages rebuilt note. `tools/` stays out of the packages on purpose: `pack_ship.py` ships only files the app needs to run. `CHANGELOG.md` updated.
- **Checked.** Listed the zip and both tar.gz archives: 313 entries each, all hold `calibre-crawler/guide.html`, no `tools/`. `sha256sum` and `ls -la` match the notes.

## Phase 361 - Add Feature Guide tools to the v1.1.5 packages (2026-12-31)

- **Request.** Include the build tools in the v1.1.5 packages: ship `tools/build_guide.py` and `tools/guide_style.html`, rebuild the three archives and update the release notes and checksums.
- **Change.** `pack_ship.py`: new `EXTRA_FILES = {"tools/build_guide.py", "tools/guide_style.html"}`; `shipped()` accepts an exact `EXTRA_FILES` path; `walk_dirs()` descends into `tools/` so those two files are collected and nothing else in `tools/` ships; both paths added to `REQUIRED`. Rebuilt the three archives: `calibre-crawler-v1.1.5.zip` (12,366,795 bytes, SHA-256 `f2f17c288d0ab5260b9f3efed73b67d8f5d2fc91ee42ce1c94cd70c1c588041d`), `calibre-crawler-v1.1.5-macos.tar.gz` (12,164,349 bytes, `1f8b62aa839f6a1c04047b40b49d3c2fcab95f1854524283916be2c74e85d967`) and `calibre-crawler-v1.1.5-linux.tar.gz` (12,164,349 bytes, `9742176bbd02f805ae1b4eda92b530c453f08faff4d6c6bb54bf3400279bd427`), 313 app files plus `config.example.json` and `SHIP-README.txt` (315 entries each). `releases/v1.1.5.md` and `releases/v1.1.5-mobileread.txt`: new sizes, checksums and tool mention. `CHANGELOG.md` updated.
- **Checked.** `python -m py_compile pack_ship.py`. Listed the zip and both tar.gz archives: 315 entries each, all hold `calibre-crawler/guide.html`, `calibre-crawler/tools/build_guide.py` and `calibre-crawler/tools/guide_style.html`, and no other `tools/` file.
