# Calibre Crawler — Request Checklist

Every feature asked for so far, in the order it was asked, with where it lives.
Status: **done**, **partial**, or **open**. Kept in step with `BUILD_LOG.md`,
and what each resource in `myResources/` actually gave is in `RESOURCES_ADOPTED.md`.

Last checked: 2026-12-01.

## Batch 1 — the first fifteen

| # | Asked for | Status | Where |
|---|-----------|--------|-------|
| 1 | Sepia overlay over the whole reading area, not just the text column | done | `reader.html` `placeTints()` sizes `#veil` to `#scroller` |
| 2 | Meaningful icons, with dropdown panels for deeper settings | done | header icons, `#settings` gear panel, `#textset` Text panel |
| 3 | Blue-light / eye-protection filter, slider and auto | done | gear panel → Eye protection; `blueLevel()` follows the clock |
| 4 | Thin status bar: chapter number and progress | done | `#status`: chapter, fold chip, page, `#sfill` progress line |
| 5 | Rabbit-ear fold as a bookmark, colour choice, clicked at the page corner | done | `#fold` on the page's own top-right corner; 4 colours |
| 6 | A master prompt in Markdown, amended over time | done | `MASTER_PROMPT.md` |
| 7 | A build chronology in Markdown, amended over time | done | `BUILD_LOG.md` (Phases 0–6 + amendment log) |
| 8 | Icons with dropdown panels and tooltips on the library screen | done | `index.html` header icons, `#moremenu` (Libraries / Review / Stats) |
| 9 | Page-curl animation | superseded | shipped in Phase 4, then removed on request (#18) in favour of the fade |
| 10 | Click left/right of the reading pane to turn pages | done | `reader.html` click zones, left/right 12% |
| 11 | Duplicate export buttons in the top toolbar | open | the side panels export; the toolbar still has `Export ▾` |
| 12 | Show the book cover in the reader | done | `#bcover` in the reader header |
| 13 | Line spacing, paragraph spacing, first-line indent, hyphenation | done | Text panel (`#textsetmenu`) |
| 14 | Font-size slider plus rebindable shortcuts (size, theme) | done | gear panel → Keyboard; several combos per action |
| 15 | Wheel scroll step: line / page / pixel | done | gear panel → Motion; `wstep` |

## Batch 2 — sixteen to twenty-three

| # | Asked for | Status | Where |
|---|-----------|--------|-------|
| 16 | Sync reading progress, notes and highlights with Moon+ Reader | partial | `MoonReader` imports a `.mrexpt` export (highlights, notes, colour). No WebDAV/Dropbox/Drive progress sync |
| 17 | Fold hidden until the corner is clicked; a list of every fold; the curl on the right of the specific page in multi-page; colour choice | done | `#fold` + Bookmarks list in the Marks panel, per chapter/position |
| 18 | Remove the jumpy page curl; fade instead | done | `#page.fade` animation |
| 19 | Large images fit the page | done | `#page img{max-width:100%;height:auto}` |
| 20 | Drop the next/previous page buttons from the toolbar | done | `.nav{display:none}`, replaced by click zones and keys |
| 21 | Replicate the Goodreads quote maker | done | `vendor/quotecard/`, called by `openQuote()` |
| 22 | Text size as a dropdown with a slider; out of the reading settings | done | Text panel → Size slider; removed from the gear panel |
| 23 | Spritz speed reading, from the Spritz reader | done | `#spritzmodal`: fixed pivot, red ORP letter, WPM slider |

## Batch 3 — the five text/Spritz asks

| # | Asked for | Status | Where |
|---|-----------|--------|-------|
| 1 | Paragraph spacing actually applies | done | `#page p{margin:0 0 var(--ps)!important}` beats the book's CSS |
| 2 | Several key combinations per action | done | `keyList()`, chips in the gear panel |
| 3 | Reset font size to the default | done | "Reset" in the Text panel → 19 px |
| 4 | Text settings in their own dropdown panel | done | `Text ▾` in the toolbar |
| 5 | Take something from the Keith Wyland Spritz pen | done | the fixed pivot with the red recognition letter |

## Batch 4 — the quote maker

| # | Asked for | Status | Where |
|---|-----------|--------|-------|
| 1 | Use the Goodreads quote creator exactly as it is, site tag included | done | vendored byte-for-byte; `THE OPINIONATED OWL` / `theopinionatedowl.netlify.app` |

## Batch 5 — the fold, round by round

| Asked for | Status | Where |
|-----------|--------|-------|
| Fold marks the last reading position, not a chapter average | done | `paintFold()` matches chapter + scroll ratio |
| Fold visible on hover, no flicker | done | pure-CSS hover |
| Fold sits on the page's own corner, not in the gutter | done | `paintFold()` positions from the `#page` rect |
| Hover target as small as possible so text selects | done | 20px corner, down from the 28px triangle |
| **The Pen's corner curl (`codepen.io/libbyriley/pen/ZGrymM`)** | done | 45° gradient flap + peeled corner + soft shadow; 20px → 44px on hover |
| **A faint resting flake so the corner can be found, without the page reading as folded** | done | hairline crease + faint corner shading, 20px, no shadow, no colour |
| **Only the folded triangle carries the fold colour** | done | `.here` paints the flap half; the peeled corner stays page-shaded |
| **Fold anywhere in a chapter, not just its first page** | done | the ear is pinned to the corner of the page on screen; the page index and offset are saved with the fold |
| **Re-open a book and continue where you stopped** | done | saved chapter + offset restored (re-applied across reflows, browser scroll restoration off), "Back to chapter N, M% in" toast |
| **Page turn like a paper page, Apple's curl and Google's flip** | done | a copied page lifts about the spine and shades as it turns, its own text still on it, the next page already underneath (`leafTurn`); **Curl** is the soft, slower sheet with a specular band at its lifted edge, **Flip** the flatter, crisper sheet with a straight fold band; then **Slide**, **Fade** and **None** on the plain `turn()` |
| **Bookmark "Go" returns to that fold** | done | `data-foldgo`; it no longer collides with the contents list's `data-goto` and jumps to the last chapter |
| **Contents come from the EPUB's nav, generated only when it is missing** | done | nav (incl. unflagged `nav.xhtml`/`toc.xhtml`, `toc` nav only) → NCX → that chapter's own heading for units the contents skip |
| **Contents follow the book's own order and nesting** | done | `book.toc` tree → one row per entry, indented by depth; units the contents skip under "Not in the contents"; spine list only when the book has neither nav nor NCX |
| **Contents hierarchy can be folded** | done | caret on any entry with children (whole row for a Part heading); the number still jumps; folds remembered per book in `crawler.toc.<key>`; the part being read opens itself |
| **An open book does not lock the file against Calibre** | done | parsed-book cache keeps 3 and closes what it drops; `forget_book()` on `/api/reader/close`, sent when the reader page is closed |
| **The library's Reading button opens the panel** | done | the filter pill and the overlay both had `id="reading"`; the pill is `readingPill` now |

## Batch 11 — offline / PWA

| # | Asked for | Status | Where |
|---|----------|--------|-------|
| 1 | Offline / PWA shell (app shell cached, offline fallback page, service worker) | done | `manifest.webmanifest`, `sw.js`, `offline.html`, registered in `index.html` and `reader.html`, served by `server.py` |

## Reading progress

- Every book opened in our own reader is written to `reader-state.json`
  (`progress`: chapter, offset, total, percent, finished).
- `POST /api/reader/position` fires as you move (debounced ~0.9 s), and on close.
- The library's **Reading** button lists every book in progress with cover,
  percentage bar, chapter, "x min ago", Continue / Finish / Remove
  (`GET /api/reading-now`).
- A book counts as finished at 99.5 %, or when you press Finish.

## Batch 13 — reading tools (2026-12-02)

| Asked for | Status | Where |
|-----------|--------|-------|
| An option to review the master vocabulary too | done | Review button in the Master vocabulary section (`mvstudybtn`, `openMasterVocabStudy`); the overlay title says which list is under review |
| The listen function is not working | done | `#listen` had no click handler (only the L key) and the selection bar never handled Listen; both wired, speech reworked (deferred queue after cancel, resume, onend/onerror on every chunk) |
| Read aloud highlights the spoken word | done | `pageWords()` indexes the page's text nodes with whitespace flattened, so a boundary `charIndex` points at the word's Range; that is painted with `::highlight(crawler-speaking)` (Custom Highlight API). A sentence ticker covers engines that never fire word boundaries; the mark clears on stop and page change |
| PDF text reflow, following ReaderML's pipeline | done | `_pdf_runs` keeps each string's page position from the text matrix, so `_pdf_lines` rebuilds baselines, `_pdf_columns` splits a two-column page on the gutter before grouping, `_pdf_furniture` drops repeated running heads and page numbers, and a paragraph cut by a page break carries on at the top of the next page; `_pdf_reflow` breaks paragraphs on a short line, indent or wide gap and joins hyphenated line ends. Pages stitch into chapters of 24,000 characters rather than one chapter per page. No heading markup: a real text layer sets a size per glyph, so size cannot pick a heading out |
| Moon+ Reader page-turn animations | reviewed | its native libraries are format decoders only and the turns are Java/Canvas drawing, so nothing could be lifted; the reader's `leafTurn` already turns a copied page on its hinge with `rotateY`, a back face and a gutter shade - the same model |
| Side padding on each paged layout | done | the page's own margin, 30 px by default and 0–400 px on the slider: it sits inside the A4 sheet's 794 px width, and the open book takes it too, as the book's own margin on `#page.spread` (so two or three pages abreast are enabled, not locked). It is applied inside the page, never on the scroll box, so a large value insets the book without squeezing its columns. The slider reads 0 and is locked only on continuous scroll (`sidePadLocked`); the empty shelf is one plain column. `padx`, `pady` and `padb` survive a reopen |
| Nice icons instead of Note, Card, Define, Listen, Translate, Copy | done | the six selection-bar buttons are icon-only (19px stroked SVGs in 34px buttons, tooltips + aria-labels); their `padding:0` rule sits after the shared `.abtn` padding, so it can no longer be overridden by it; the colour dots are 24px to sit level; Define/Remove in the highlight popover got icons too |
| Page layout settings panel | done | its own dropdown behind a **Page layout settings** button in the find bar: Layout, Pages side by side, Page width, Side/Top/Bottom padding and Alignment; the settings panel keeps Feel and Theme, and opening any one dropdown closes the others |
| Right-click (or long-press) the fold to change the colour, one colour per fold | done | `#foldmenu` palette on the ear's contextmenu / 550 ms long press: four fixed swatches plus a fifth rainbow swatch that opens the system colour picker (repaints the ear live while the dialog is open, commits on close, and takes the selection outline when the fold wears a custom colour); `setFoldColor` stores the colour on that fold in `crawler.folds.<key>`; `paintFold` paints the ear from the fold under it |
| Book alignment for reflowed PDFs | done | a line short and inset from both edges of the measure by the same share of it (scale-free) marks its paragraph centred; prose keeps its first-line indent and flush edges, and a real PDF's own centred line shows as the book set it |
| Paper Mode (e-ink) as a reader theme | done | fourth reader feel, "Paper (e-ink)": warm sheet in every theme (#F4EFE3 light, #F3EAD6 sepia, #16150F dark), softer ink, 1.88 line-height, 640px measure, pictures and the header cover in grey (grayscale, contrast .9), grey text selection; picked from the header Feel menu, saved per book |
| Sorting by date added | done | the field brings its own direction (newest first) instead of inheriting the title order, the row's date column shows the added date with "Date added" on hover, an explicit order in a link still wins and a link with none takes the field's own |
| Seen through in the browser (2026-12-02) | fixed | the quote-card stylesheet (`/vendor/quotecard/cardmaker.css`) was repainting the reader whenever the OS was dark: its `:root:not([data-theme="light"])` block (0,2,0) outranked the theme blocks (0,1,1), so sepia got the card palette — beige accent, near-white sidebar text and a dark native scrollbar via its `color-scheme:dark`. Theme blocks now carry `[data-feel]` (0,2,1) and set `color-scheme` themselves. The fold palette's colour input painted its own solid swatch over the rainbow, so it is `opacity:0` now (still clickable) |
| Brightness and ComfortLight PRO, as a Kobo does it | done | sun button in the header opens `#lightpop`: Brightness 20-100% (a black layer over the reading pane only) and Blue light 0-100%, the reader's own amber filter (the old reading panel's ComfortLight row, with its label and its lock while Follow the time of day is on). Follow the time of day is the older stepped curve, restored: 10% by day, 30% through the late afternoon and early morning, 55% from 7 pm to 7 am |
| Header popovers stayed open while in use | done | the header used to fade 2.6 s after the pointer left the top strip, which pulled the light sliders, settings and export menu out from under the pointer; hiding now waits while any header menu is open |
| A rainbow colour picker for highlights too | done | a fifth dashed rainbow dot in the selection bar opens the system colour picker; the chosen `#rrggbb` is stored on that highlight and painted through a `::highlight()` rule written at paint time (the four presets stay stylesheet rules). `reader.py` now accepts any `#rrggbb` (`norm_color`) instead of forcing it to yellow, and the mark card and HTML export carry the colour |
| Move eye protection out of reading settings into Screen light | done | the ComfortLight and follow-the-time-of-day rows are gone from the reading panel; brightness and blue light, with Follow the time of day, all live behind the sun button. One place for the screen itself |
| SVGrepo symbols for the speed-read and quote buttons | done | the speed-read button is SVGrepo's "triangle double arrow right" in `#B40101`, the quote button its "double quote round" in `#FFD700`, both drawn inline; they keep their own icon size and fill (no white halo from the shared toolbar svg rule) and keep the toolbar's box - border and wash, plain `class="ibtn"` - so the coloured symbol sits in the row, with the old `»` and `“` glyphs gone |
| Hamburger for the reading settings, just before the pin | done | `#setbtn` is three lines now, and `#setwrap` sits between the speed-reader button and the pin |
| The vocabulary sorted newest first | done | both lists show the word added last at the top (`slice().reverse()` in `renderVocab`/`renderMasterVocab`); saving a word again moves it back to the top instead of leaving it buried (list order in `reader.py`) |
| Master vocabulary filled by hand, not by itself | done | `add_vocab` no longer copies into the master list; each book word has a **+ Master** button and the master heading a **+ All** button (`add_master_from_book`), both of which copy only when pressed |
| The master list stays closed until asked for | done | it sits behind a caret in its heading (`#mastertoggle` → `#masterwrap`), fetched on first open only - no request at startup |
| Deleting a word in one list leaves the other alone | done | each copy is its own card with its own id (`m...` in `add_master_vocab`), so deleting from the book or from the master list never touches the other side |
| Export highlights / notes / vocab, book by book, to Obsidian, Joplin and Notion | done | Marks panel → "Send to a notes app" gives three Markdown downloads from the same note body (highlights grouped by chapter, notes, and a vocabulary table): Obsidian with YAML front matter and tags, Joplin with inline `#tags`, Notion without front matter so it imports as text rather than literal YAML |
