# Calibre Crawler — what came from the resources

Written 2026-12-03. This is the record of the apps, projects and links put in
`myResources/` (and the folders and links named in the requests), and of what
each one actually gave this reader. It is a companion to `BUILD_LOG.md` (the
chronology), `CHECKLIST.md` (the requests and their status) and
`FEATURE_ROADMAP.md` (what is planned, the surveys included): the feature
entries there are the evidence, gathered here by source.

How the APKs were read: they are `.apks` bundles, opened with Python's
`zipfile` (standard library only) far enough to list the splits, the native
libraries and the symbol strings inside them (`tools/inspect_apks.py`). No
decompiler and no third-party tool was used, and no code was copied from a resource unless a licence allowed
it — the quote-card maker is the one verbatim copy, and it ships with its own
tag and its own site credit.

## At a glance

| Resource in `myResources/` | What it is | What was adopted | Where it lives |
| --- | --- | --- | --- |
| `ReaderML (io.github.mkhub55.readerml) - 3.6.2[56].apks` | Flutter reader over PDFium | The PDF reflow *model*: positioned runs → lines → columns → furniture → paragraphs, hyphen settling, pages stitched into chapters | `reader.py` (`_pdf_runs`, `_pdf_lines`, `_pdf_columns`, `_pdf_furniture`, `_pdf_reflow`, `_pdf_para_html`, `PdfBook`) |
| `Moon+ Reader Pro (com.flyersoft.moonreaderp) - 10.8[1008000].apks` | Java/Canvas reader | `.mrexpt` import (highlights, notes, colours); page turns studied | `reader.html` (MoonReader sync dialog, `#moonmodal`, `doMoonImport`), `server.py` (`/api/reader/moonimport`, which parses the export) |
| `moon-reader-Moon-Reader-v10.8.zip` | Moon Reader source drop | Nothing recorded separately — the page-turn study was done on the APK | — |
| `koreader-master.zip`, `koreader-2026.07.1.zip` | KOReader source, 38 plugins | Nothing yet — surveyed, with the ports ranked | `FEATURE_ROADMAP.md` ("Surveyed against KOReader") |
| `BookShelves (app.getbookshelves.android) - 1.0.44[1004402].apks` | Flutter shell around a local HTML/JS reader | Nothing adopted yet; surveyed 2026-12-03 — its accessibility font bundle and tap-a-highlight menu are the two worth taking | `FEATURE_ROADMAP.md` ("Surveyed against Kairo and BookShelves") |
| `Kairo (com.kairo.reader) - 1.4.0[16].apks` | RSVP reader over EPUB/MOBI/PDF | Nothing adopted yet; surveyed 2026-12-03 — its word-frequency table, word-level resume and per-book WPM are the ones worth porting | `FEATURE_ROADMAP.md` (same section) |

| Link / project you named | What it gave |
| --- | --- |
| `D:\myTraining\openCode\Goodreads` (the quote maker) | The quote-card maker, copied byte for byte into `vendor/quotecard/` |
| `codepen.io/libbyriley/pen/ZGrymM` | The rabbit-ear fold's corner curl (45° flap, peeled corner, soft shadow) |
| `codepen.io/hackfin/pen/KKrXwy` | The leaf page turn: page rotating `rotateY(0→-180)` about the spine, with turn.js shading |
| Kobo's ComfortLight PRO help pages | The Screen light panel: Brightness, Blue light, Follow the time of day |
| `github.com/KBedfordConsulting/spritz-reader` | Spritz speed reading (asked for from that reader): word by word, red optimum-recognition letter on a fixed pivot, punctuation pauses, WPM, Space/arrows |
| `codepen.io/slyka85/pen/EojWbB`, `codepen.io/a7rarpress/pen/ExdMPLx`, `freefrontend.com/css-book-effects/`, `codepen.io/keithwyland/pen/yLyLNz` | Nothing taken (the fold pen was taken for its corner only, not its turn; the fade is this reader's own fallback, and the Spritz stage is its own panel) |

## ReaderML — the PDF reflow

The bundle is a Flutter app; its arm64 split carries PDFium (`libpdfium.so`),
and the Dart symbol strings name the pipeline it uses:

- `_lineEndHyphen`, `_settleLineEndHyphens` — a hyphen at a line end is a
  settled line break, not a word.
- `_ColumnPage`, `_inColumnGroupPhase`, `_flowColumnFrom` — a page is split on
  its column gutter *before* lines are grouped.
- `_paragraphBlock` — lines grouped into paragraphs.
- `setContinuousReflow`, `reflow_continuous_scroll` — its continuous mode.

The browser cannot call PDFium, so none of its code was taken; its *model* was
rebuilt on this app's own extractor, which carries the same information:

- `_pdf_runs` reads the text matrix, so every string comes back with the
  position it starts at (a real line break, space, gutter and paragraph gap can
  be measured instead of guessed).
- `_pdf_lines` groups runs by baseline, `_pdf_columns` splits a two-column page
  on the empty band between the columns, `_pdf_furniture` drops running heads
  and page numbers that repeat at a page edge, and `_pdf_reflow` ends a
  paragraph at a short line, an indent or a wider gap and joins a hyphenated
  line end.
- Pages stitch into chapters of 24,000 characters (`PDF_CHAPTER_CHARS`)
  instead of one chapter per page, and a paragraph cut by a page break carries
  on at the top of the next page.
- Later additions from the same reading: `_pdf_body_size` (the size most of the
  text is set in) and `_pdf_para_html` (a line set in from both edges of the
  measure by the same share of it marks its paragraph centred — the book's own
  alignment, which a PDF's text layer does not otherwise carry).

Not taken: Flutter and PDFium themselves, its continuous-reflow scroll mode
(this reader keeps pages and chapters), and heading markup — a real text layer
sets a size per glyph (Munger runs 10.5–17 in body text), so size cannot pick a
heading out. All of this is in `BUILD_LOG.md` ("PDF text reflow, after reading
ReaderML's APK") and `CHECKLIST.md` ("PDF text reflow, following ReaderML's
pipeline").

## Moon+ Reader — `.mrexpt` import, and its page turns

- Adopted: the **MoonReader import** (`#moonmodal`, `#moonfile`, `#moonimport`)
  reads a `.mrexpt` export and merges its highlights, notes and colours into the
  book. This is the only MoonReader sync that exists: the menu entry for the
  rest is parked, and the dialog and its code sit below it in `reader.html` so
  that putting the menu line back is all it takes to restore it.
- Not adopted: **progress sync** over FTP/WebDAV/Dropbox/Drive (there is no
  server to sync with; `CHECKLIST.md` records it as *partial*: import only).
- Studied, nothing lifted, then rebuilt as its two named turns: its
  **page-turn animations**. The APK's native libraries are format decoders only
  (`librdpdf`, `libmydjvu`, the image pipeline), so the turns are Java/Canvas
  drawing with no shader or asset to take. `com.flyersoft.views.NewCurl3D` and
  `FlipImageView` turn a page about a hinge with `rotateY`, a back face and a
  gutter shade — the model the reader's `leafTurn` already had. What was taken
  is the pair of *named* presets, Apple's curl and Google's flip: the Curl and
  Flip choices in the Page turn setting, the curl softer and slower with a
  specular band at its lifted edge, the flip flatter and crisper with a
  straight fold band.

## Flippy — its page-curl lab, and StPageFlip

`myResources/Flippy_+AI+PDF+&+EPUB+Reader_5.4_APKPure.xapk` is a split bundle
of five APKs. Its WebView carries `assets/flipbook/curl-lab.html` and
`assets/flipbook/curl-v2.js`, a WebGL1 curl renderer (Apple = one quad with a
cylindrical curl in the fragment shader, Naver = a hinged mesh) built on the
Xerox PARC "page curl shader" maths, and its parameter names are the ones used
here: lift, snapMs, threshold, shadowW/A, backDim, specA, edgeBend.

- Read, nothing vendored: `curl-v2.js` samples the page as a texture, so it
  needs a rendered page per turn; this reader's page is live reflowing HTML,
  which a WebGL quad cannot sample. Its *look* is what was taken: the fold's
  specular band, the shadow ahead of the fold, and its two speeds.
- Checked as asked: [StPageFlip](https://nodlik.github.io/StPageFlip/)
  (`page-flip`) flips fixed-width/height pages that are already DOM elements
  (or images), `data-density="soft|hard"` picking the fold. It paginates
  nothing: every column of a reflowed chapter would have to be rebuilt into its
  own fixed page on every resize, font or padding change, so the reader keeps
  CSS multi-column pagination and the library was not added. Its hard flip is
  what the Google preset does here.

## KOReader — surveyed, nothing adopted yet

Both zips are the source tree (38 plugins). `FEATURE_ROADMAP.md` holds the
survey: what transfers to a browser reader and what does not. The ports are
ranked, not built: reading statistics, SM-2 spaced repetition for the vocabulary
deck, auto page turn (the auto-scroll already half does it), a session timer,
the perception expander's guide lines, profiles, and the cover browser. Ruled
out as hardware or a different product: SSH/terminal/systemstat/batterystat,
OPDS and cloud storage, kosync, autodim, and the clipboard/keyboard plugins.

No KOReader feature has shipped, so the honest line is: surveyed, roadmap
written, nothing adopted yet.

## Goodreads — the quote maker

The quote-card maker is the site's own, copied unchanged under
`vendor/quotecard/` (`cardengine.js`, `cardmaker.js`, `cardfonts.js`, the font
files, byte for byte) and served by the `/vendor/` route. Three layouts, four
sizes, twenty faces, JPEG/PNG/WebP, download and share, and the card still
carries the site's own tag (THE OPINIONATED OWL /
theopinionatedowl.netlify.app); only the palette names are supplied locally so
the maker's stylesheet needs no edit. Its stylesheet is not hand-kept:
`tools/build_cardmaker_css.py` assembles it from `Goodreads/lib/style.css` and
`lib/cardfonts.js` the way the site's own `convert.js` does, so it can be
rebuilt when the site changes.

One collision came with it: that stylesheet paints `:root` too, including a
`prefers-color-scheme:dark` block, which repainted this reader's sepia and dark
themes whenever the OS was dark. The theme selectors now carry `[data-feel]`,
so the reader wins (`CHECKLIST.md`, "Seen through in the browser").

## Codepen links

- **`libbyriley/pen/ZGrymM`** — the rabbit-ear fold. The corner is a square on
  the page's top-right corner painted with a 45° gradient: its lower-left half
  is the lifted flap (sheen, hard crease, soft shadow), its upper-right half the
  corner peeled away. It rests at 20px and doubles to 44px down-left on hover,
  like the pen's own 40px to 80px. An unfolded page draws only a hairline
  crease and faint corner shading so the spot can be found without the page
  reading as folded; only the folded triangle carries the fold colour.
- **`hackfin/pen/KKrXwy`** — the real page turn. Each page lifts about the
  spine (its left edge), its text still on it, shading as it swings away, with
  the next page already underneath: a page face rotating `rotateY(0→-180)`
  about `left top`, `backface-visibility:hidden`, with turn.js's shading. The
  text comes from the browser's own view transition, so the lift decorates and
  never gates the change.
- Not taken: `slyka85/pen/EojWbB`; the fold pen as a page-turn animation
  (its corner curl was taken, its turn was not); the fade pen
  (`a7rarpress/pen/ExdMPLx`) — the short fade that replaced the jumpy curl is
  this reader's own fallback; and `keithwyland/pen/yLyLNz` with the Freefrontend
  CSS book effects — the Spritz stage is this reader's own panel.

## Kobo's ComfortLight PRO — the Screen light panel

Taken from Kobo's two help pages: a sun in the header opens `#lightpop` with
**Brightness** (20–100%, a black layer over the reading pane only) and **Blue
light** (0–100%, the reader's amber filter, adjustable by slider or automatic),
plus **Follow the time of day** (10% by day, 30% through late afternoon and
early morning, 55% from 7 pm to 7 am). The old reading panel's comfort rows
moved there, so the screen lives in one place.

## Spritz

The speed reader is this app's own stage, built for the `spritz-reader` request:
word by word, the red optimum-recognition letter fixed on a pivot, punctuation
pauses, a WPM slider, Space/arrows, and progress. It took the *idea and the ORP
model*, not the linked project's code, which is a standalone page.

## Kairo 1.4.0 — an RSVP reader, mined 2026-12-03

What it is: an RSVP (rapid serial visual presentation) reader over EPUB,
MOBI and PDF, its own Room database (books, chapters, reading_positions,
bookmarks, saved_annotations, saved_themes) and Kotlin/Compose UI. Its PDF
side is PDFBox-Android (`com.tom_roush`) — that is the one part not worth
taking, since the reflow is already ReaderML's pipeline.

What is worth taking (ranked in `FEATURE_ROADMAP.md`):

- **Its speed reader is fed by word frequency, not by punctuation alone.**
  It carries `/reading/english-frequency.tsv.gz` and keeps a `frequencyScore`
  per word, so a rare word stays up longer than "and". That is the one thing
  this reader's speed mode lacks.
- **Resume at a word.** `reading_positions` stores both `wordIndex` and
  `rsvpResumeCursor`, so a re-flow or a font change still lands on the same
  word rather than somewhere near it.
- **A speed per book.** `estimatedWpmOverride`, `maxSpeedupFactor` and
  `unlockExtremeSpeed`: the global WPM becomes a default, a book can keep its
  own, and there is a cap rather than no limit.
- **Saved themes.** `saved_themes` with `customTheme` and `onOpenTheme`: a
  named bundle of the look, switchable. That is the profiles idea the KOReader
  survey already ranked.
- **Annotations you can search.** `saved_annotations(kind, color, note,
  selectedText, startTokenIndex, endTokenIndex)`, queried with
  `LIKE ? ESCAPE '\'` over both the highlighted text and the note — a search
  box in the Marks panel, not a scroll through every mark.
- **Bookmarks that point at a word.** `bookmarks(chapterIndex, tokenIndex,
  previewText, createdAt)` — the fold list would keep a word position.

Not taken: Room, Compose, and the PDFBox dependency.

## BookShelves 1.0.44 — a local web reader, mined 2026-12-03

What it is: a Flutter app whose reader is HTML/JS served from a local endpoint
(`ReaderAssets/reader.css`, `reader.js`, `reader-scroll.js`, `reader-fonts.css`,
served so that a font's `url()` resolves against the font endpoint rather than
the chapter path). Same shape as this app: a local server and a web reader.

What is worth taking:

- **Accessibility fonts, bundled.** `reader-fonts.css` declares OpenDyslexic
  (regular, bold, italic, bold italic), AccessibleDfA (low vision), iA Writer
  Duospace and Atkinson Hyperlegible beside Literata, Lora, Merriweather,
  Lexend and Noto Sans/Serif (variable) and STIX Two Math. The licences ship
  inside the bundle (`LICENSE-OpenDyslexic`, `LICENSE-AtkinsonHyperlegible`,
  `LICENSE-AccessibleDfa`, …), so the files can be carried over with their
  terms. This reader's font menu offers system faces only; a dyslexia-friendly
  and a low-vision face are the two a reading app should have.
- **Tap a highlight to open it.** `handleHighlightClicked`,
  `updateHighlightClickability` and a per-chapter `buildHighlightsContent`
  menu, so a mark on the page is a control, not only paint.
- **Streak and total read.** `dashboard-streak.png` and
  `dashboard-total-read.png` are the two numbers its dashboard leads with —
  the same two the planned statistics sheet should show.
- **Bookmarks filled while reading.** `addBookmarksWhileReadingTo`: the list
  is built from the open book, not only from the library.

Not taken: ML Kit on-device translation (Android-only models; this reader
links to Google Translate), `PagedEpubReaderView.animatePageTurn` (the leaf
turn already does this), the Flutter shell.

## Where this is recorded

- `BUILD_LOG.md` — the chronology, phase by phase, with the source named at
  each entry (reflow, `.mrexpt`, quote cards, fold, page turn, Screen light).
- `CHECKLIST.md` — one row per request and its status, including the partial
  MoonReader sync and the PDFs' book alignment.
- `FEATURE_ROADMAP.md` — the KOReader, Kairo and BookShelves surveys and
  what to port next.
- `MASTER_PROMPT.md` — the brief; its Files section lists all of these.
