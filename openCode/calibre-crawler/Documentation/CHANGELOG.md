# Changelog

All notable features of Calibre Crawler, newest first. The full build history
is in `BUILD_LOG.md`. The raw feature requests are in `features.txt`.

## 2026-12-31

### Changed

- **Release v1.1.5 packages rebuilt (Phases 360-361).** `releases/calibre-crawler-v1.1.5.zip`, `calibre-crawler-v1.1.5-macos.tar.gz` and `calibre-crawler-v1.1.5-linux.tar.gz` now hold `guide.html` and the Feature Guide build tools `tools/build_guide.py` and `tools/guide_style.html` (313 app files plus `config.example.json` and `SHIP-README.txt`, 315 entries each). `pack_ship.py` has an `EXTRA_FILES` set for these two tools. `releases/v1.1.5.md` and `v1.1.5-mobileread.txt` now list the Feature Guide page and the build tools, the new sizes and the new SHA-256 values. Cache stays `cc-shell-v458`.

- **Collapsible Feature Guide side rail.** The side contents bar is now a tree:
  each part heading has a fold button that hides or shows its sections. All
  parts start collapsed. The open parts are remembered, and a link to a
  section opens the part that holds it. The fold button, part labels and the
  current row use the app theme colours. The guide text, the User Guide, the
  overview, both READMEs and the reader Help now describe the foldable bar.
  Cache bumped `cc-shell-v456` -> `cc-shell-v457` -> `cc-shell-v458`.

### Fixed

- **Feature Guide side bar highlight.** The side contents bar now marks the
  current section on scroll, and also marks the part group above it. The
  scroll check now runs on a timer when the browser pauses paint frames in a
  background tab, and on resize, hash change and page load. Changing the app
  theme (light, dark or a custom theme) updates the guide at once. Cache
  bumped `cc-shell-v454` -> `cc-shell-v455`.

## 2026-12-30

### Added

- **Donate button and kindness panel (Phase 353, reader button Phase 354).**
  The library toolbar and the reader toolbar have a **Donate** button. They
  open a panel with the author's kindness letter
  ("👋 Hello, Friends!"), which asks for one small act of kindness instead of
  money, and links to Instagram (`@hitechpanchal`), The Opinionated Owl and
  the author's profile. The panel follows the app theme; **Close**, a click
  outside or `Esc` closes it.
- **Feature Guide and README overview (Phase 353).** New
  `Documentation/FEATURES_GUIDE.md` explains every main feature with what it
  is, why it exists, how to use it and its keyboard shortcuts, plus a full
  shortcut sheet. The README now covers the Read shelf and dates, reading
  record, themes and theme maker, Breeze Reading, Creative Reading, WordNet
  dictionary, hands-free reading, profiles and the Donate button, and links to
  the guide. `OVERVIEW.md` and `USER_GUIDE.md` updated (HTML rebuilt too).
  The reader toolbar button followed in Phase 354 (reader Help also lists it).
  Cache bumped `cc-shell-v447` -> `cc-shell-v448` -> `cc-shell-v449`.
- **Donate button look (Phase 355).** Both Donate buttons are now a pulsing
  pink heart icon. The library button has no text label. In the letter, the
  line "I simply hope that a little kindness gets passed along." uses `<em>`
  and is underlined. The pulse stops if the system asks for reduced motion.
  Cache bumped `cc-shell-v449` -> `cc-shell-v450`.
- **Release v1.1.5 (Phase 356).** Built `releases/calibre-crawler-v1.1.5.zip`,
  `calibre-crawler-v1.1.5-macos.tar.gz` and `calibre-crawler-v1.1.5-linux.tar.gz`
  (310 files each). Added `releases/v1.1.5.md` and
  `releases/v1.1.5-mobileread.txt`. `pack_ship.py` `VERSION` -> `v1.1.5` and
  its `SHIP-README.txt` names the Read shelf, read dates and the Donate
  button. Root `README.md` synced with the project README, so the GitHub main
  page shows the new text.
- **Feature Guide button in the toolbars (Phase 357).** A book icon in the
  library toolbar and the reader toolbar opens the Feature Guide in a new
  tab. The server route `/guide` serves `guide.html`, built from
  `Documentation/FEATURES_GUIDE.md` with `tools/guide_style.html` and the
  same light/dark look. `/guide` joins the offline shell; cache bumped
  `cc-shell-v450` -> `cc-shell-v451`. `guide.html` ships in the packages
  (`pack_ship.py`). Section 3.5 gives the full Zettelkasten step list: the
  `+ Zettel` dialog, tags, links, backlinks, source book and chapter, edit
  and delete, export formats and dialog keys.
- **Feature Guide theme and side contents bar.** The guide page now uses the
  app theme you selected (all built-in themes and your custom theme) and has a
  sticky side contents bar with every section. Click a heading to jump there;
  the current section is marked while you scroll. On a narrow screen a
  **Contents** button opens the bar. `tools/build_guide.py` builds
  `guide.html` from `Documentation/FEATURES_GUIDE.md` and the theme blocks in
  `index.html`. Cache bumped `cc-shell-v451` -> `cc-shell-v452`.
- **Feature Guide layout matches the reader Help.** The guide page now uses the
  same format as the in-app Help overlay: a grouped side nav with small
  uppercase group labels and the active section in an accent box, a sticky
  title bar, serif headings with line separators, uppercase labels for What /
  Why / How / Shortcuts, key-like code chips and line-only shortcut tables.
  The opening text is in a note card. The app theme and side bar stay. Cache
  bumped `cc-shell-v452` -> `cc-shell-v453`.
- **Feature Guide page fix.** `tools/build_guide.py` copied two JavaScript
  template lines from `index.html` as if they were theme CSS. Their braces
  stopped the browser from reading the guide layout CSS, so the page showed
  as plain text. The copy now takes only real theme blocks. The guide shows
  the Help-style layout, the app theme and the side bar on wide and narrow
  screens. Cache bumped `cc-shell-v453` -> `cc-shell-v454`.

## 2026-12-29

### Added

- **Read shelf and read dates (Phase 352).** Mark a book as read with **✓ Read** on any row or **+ Read** in the details panel. The book moves off To be read and Continue reading and joins a new **Read** shelf (sidebar category and shelf view, newest finished first). The details panel shows **Started** and **Finished** date fields for books on the Read shelf. The finish day defaults to today. Dates and shelf keys live in `shelves.json`. Clicking a date field no longer re-renders the details panel, so the date picker opens and saves. The `?shelf=` load waits for the first book search, so the shelf view is not overwritten. Cache bumped `cc-shell-v445` -> `cc-shell-v447`.
- **Mind map (Phases 332-349).** A Mind map tab in the reader side panel: maps of the whole book or each chapter, 8 Buzan-style templates, curved tapered branches joined to node edges and underline bars, 34 colour shades, four node shapes, line thickness, collapse a branch with a +N badge, cascade delete with warning, double-confirm reset, PNG/PDF/All maps PDF export, pop-out window, keyboard shortcuts and an always-light editor with a white canvas. The central idea uses a solid colour and gradients are never used. Maps save on the server with the book's notes.
- **macOS and Linux release packages (Phase 351).** `calibre-crawler-v1.1.4-macos.tar.gz` and `calibre-crawler-v1.1.4-linux.tar.gz` ship with `run.sh` and `Calibre Crawler.command` executable.

### Changed

- **Breeze Reading and Creative Reading (Phases 329-331).** Breeze skips common words, catches capitalised sentence-start words, uses exact CEFR levels from a larger list, and shows short meanings without ellipses. The Creative Reading dandelion popup has dashed lines, part of speech labels and theme colours, and Help has a new "What each tool is" section.

### Fixed

- **Library page script.** Removed the broken duplicate-variable block from the spine hover cover change (Phase 328).
- **Mind map save and export.** Slow save replies no longer replace a newer map, and PDF export waits for a pending save.
- **Install and ship.** `install.py` now copies `thesaurus/`, and `pack_ship.py` now ships `Calibre Crawler.command`.

## 2026-12-27

### Changed

- **Auto-save looked-up words is now off by default (Phase 322).** Looked-up words are no longer saved to Vocabulary unless you turn **Auto-save looked-up words** on in reader settings. Manual save still works. Cache bumped `cc-shell-v400` -> `cc-shell-v401`.

- **Creative Reading toggle for the dandelion popup (Phase 323).** The dandelion thesaurus popup is now off by default. Turn it on with the new **Creative Reading** checkbox in the Breeze Reading panel. When off, hover, touch and Alt+T no longer open the popup. Cache bumped `cc-shell-v401` -> `cc-shell-v402`.

- **Slower dandelion popup open and close-on-move-away (Phase 324).** The hover dwell is now 0.9 seconds (was 0.4) and the touch long-press is 0.7 seconds (was 0.5). The popup now closes when the pointer moves more than about 220 pixels from the popup centre. Cache bumped `cc-shell-v402` -> `cc-shell-v403`.

- **Creative Reading mode icon (Phase 325).** When Creative Reading is on, a dandelion icon now shows in the lower-left active-modes strip, matching the Breeze Reading icon. Clicking it turns Creative Reading off. Uses the dandelion flower SVG from svgrepo. Cache bumped `cc-shell-v403` -> `cc-shell-v404`.

- **Popup close uses popup edges (Phase 326).** The dandelion popup now closes only when the pointer moves more than 80 pixels outside the popup's edges, instead of using the popup centre. This stops it closing while you move across the popup. Cache bumped `cc-shell-v404` -> `cc-shell-v405`.

- **Spine hover cover no longer clipped at edges (Phase 327).** In Spines view, books on the left or right edge (and on the bottom shelf) now have room for the animated hover cover, so it is not cut off. Added horizontal padding to the spines shelf. Cache bumped `cc-shell-v405` -> `cc-shell-v406`.

- **Spine hover cover uses fixed positioning (Phase 328).** The hover cover now escapes the scroll container via fixed positioning and flips inward near the window edges, so it is never clipped. The temporary shelf padding was removed. Cache bumped `cc-shell-v406` -> `cc-shell-v407`.

### Added

- **WordNet as offline base in the Dictionary panel (Phase 321).** The Dictionary panel now shows the local WordNet data first: part of speech, definitions, examples, synonyms and opposites. The existing cached dictionary and web cards remain as extra information. When there is no cached dictionary entry, the WordNet section still shows. Cache bumped `cc-shell-v399` -> `cc-shell-v400`.

- **Dandelion thesaurus popup (Phase 320).** Hover a word in the reader for about 0.4 seconds to open a dandelion popup: the word sits in the centre and up to 10 alternative words appear as tips around it, taken from the local WordNet data without changing the book text. Tips are picked round-robin across senses, each tip shows once, and each tip is coloured by its sense. The popup also shows the first sense definition, a "More words" list grouped by sense, and a separate "Opposites" list. Clicking a tip or chip copies that word. Touch long-press opens a bottom sheet. Keyboard: Alt+T opens the popup for the hovered or selected word, Esc closes. The popup closes on scroll, page turn, chapter change, and outside clicks. Cache bumped `cc-shell-v398` -> `cc-shell-v399`.

- **Local Open English WordNet 2026 thesaurus data (Phase 319).** Added the compact base thesaurus in `thesaurus/`: `index.json`, 27 first-letter chunks (`chunks/a.json` to `chunks/z.json` plus `chunks/other.json`), `irregular-forms.json`, `LICENSE.md`, `WNDB_License.txt` and `CREDITS.md`. The data has 127,365 lookup words (from 128,063 exact headwords), 107,535 meanings, 185,133 senses, 4,396 irregular forms and 6,625 words with antonyms. The local server now serves `/thesaurus/` files read-only, and the ship list includes the folder. Added `tools/build_thesaurus.py` to rebuild the files from the pinned Open English WordNet 2026 base zip. This adds the data only; the hover word helper followed in Phase 320. Cache is unchanged.

- **CEFR or IELTS word levels in Breeze (Phase 316).** The Breeze panel now has a **Word levels** choice: CEFR or IELTS. CEFR keeps the B1+, B2+, C1+ and C2 choices. IELTS shows the same local word levels as Band 5+, Band 6+, Band 7+ and Band 8.5+. The panel note says this is an approximate mapping from CEFR and that IELTS has no official word list. The word matcher also skips every word next to any apostrophe (straight, curly or modifier), so contractions like `didn't` never get a hint. Cache bumped `cc-shell-v395` -> `cc-shell-v396`.

- **Active reading-mode icons (Phase 315).** When Breeze Reading, Focus mode, auto-scroll, read aloud, auto page turn or the perception expander (guide lines) is on, a pulsing, theme-coloured icon shows in the lower-left corner of the reader. Hover an icon to see the mode name; click it to turn that mode off. In Focus mode the icons sit above the Focus controls, and PDFs hide the strip. Cache bumped `cc-shell-v394` -> `cc-shell-v395`.

- **Better Breeze hints for hard words and inflected forms (Phase 314).** Breeze now uses a frequency-based fallback list (Shiberu, CC BY-SA 4.0) to give levels to 60,600 more words beyond the CEFR list (69,542 words total), so words like `monumental` get a hint with a short meaning. Inflected forms (`sighed`, `whispered`, `glanced`, `children`, `went`) use their base word. An unlisted rare word gets a short meaning from the dictionary cache (first use needs the internet). Contractions stay plain and words with no meaning are not underlined. The server now picks the best dictionary sense for a short meaning. Cache bumped `cc-shell-v393` -> `cc-shell-v394`.

- **Local CEFR word file and clear Breeze levels (Phase 310).** Breeze Reading now reads one local JSON file, `js/cefr-words.json`, built from `myResources/Vocab/ENGLISH_CERF_WORDS.csv`. It has 8,845 words at A1-C2, with the easiest level for duplicates, spelling variants split from forms like `behavior/behaviour`, and one short meaning per word. The Breeze panel now uses clear CEFR choices: B1 and above, B2 and above, C1 and above, or C2 only. Unknown words and words below the chosen level stay plain. The speed reader uses the A1-B1 part of the same file for common-word timing.

### Fixed

- **Breeze panel fits its controls (Phase 318).** The Breeze panel is wider (340px) and each row keeps its select inside the panel. The level select is capped at 196px and can shrink on small screens. The IELTS hints label is shorter ("Hints for IELTS"). On narrow windows, the panel is placed inside the screen just below the header. The panel also scrolls if the window is short. Cache bumped `cc-shell-v397` -> `cc-shell-v398`.

- **Fold and highlight blink with Breeze on (Phase 317).** With Breeze Reading on, choosing a fold or highlight in the side panel now blinks the right words again. Breeze hint spans split the page text, so old node paths could point at other text. Highlight ranges are now found by their quote while Breeze is on; fold blink uses the entry's preview words on the page first, with the saved path as fallback; highlight jump also uses the quote's current position. Cache bumped `cc-shell-v396` -> `cc-shell-v397`.

- **Breeze level change no longer scrolls the page (Phase 313).** Changing the Breeze level or turning Breeze on or off now updates the hints in place on the open page. The reader no longer loads the chapter again or restores an old saved position, so the scroll position stays exact. Cache bumped `cc-shell-v392` -> `cc-shell-v393`.

- **Common-word Breeze meanings (Phase 312).** Reviewed the short meanings in `js/cefr-words.json` for common A1 and A2 words. Fixed wrong senses (for example `kite`, `everyone`, `worker`, `smith`, `piano`, `toilet`), vague or technical text, and every cut-off definition. The file format and rebuild script are unchanged. Cache bumped `cc-shell-v391` -> `cc-shell-v392`.

- **Progress markers and Breeze panel (Phase 311).** Progress-bar markers now sit at their exact linear book position instead of being shifted apart by a collision rule, so folds and highlights line up with the fill bar and the position text. Breeze dropdown options now use black text on white, and the Breeze panel closes after a choice or an outside click. Removed the duplicate Breeze checkbox handler. Cache bumped `cc-shell-v390` -> `cc-shell-v391`.

- **Breeze errors from Phases 300-309 (Phase 310).** Removed the failed partial definition job and its old word map. Fixed `sw.js`, which listed a deleted `js/english-frequency.js` in its offline shell, and added the CEFR JSON to the offline shell, installer and ship check. Updated the Breeze help text and docs to match the real CEFR levels. Common function words and homographs now have plain learner meanings instead of wrong dictionary senses.

## 2026-12-26

### Added

- **Breeze Reading (Phase 300).** A toolbar toggle in the reader shows short definitions above hard words, for HTML books (EPUB, MOBI, AZW3). Words come from the bundled common-word list; definitions come from the existing dictionary cache (first use needs the internet). New endpoint: POST `/api/dict/batch`.

- **List view columns (Phase 294).** In List view a small menu beside the view switch sets 1, 2 or 3 columns of book rows, with a line between the columns and 60x85 px cover thumbnails in the multi-column layouts. The choice is saved in `crawlerListCols` and in the app state.

- **Metadata suggestions (Phase 293).** The metadata editor shows suggestions from your libraries while you type in Authors, Series, Tags, Publisher, Languages and Identifiers (type names). Pick with click, arrow keys and Enter, or Escape to close. New endpoint: GET `/api/metadata/suggest`.

- **Custom column search, grouped search terms and data files (Phase 291).**
  Queries can use Calibre custom columns (`#edition:3`,
  `#epubcheck_result:true`, `#edition:false`) and the library's grouped search
  terms (`mygroup:value`). Bool, text, comments, number, rating, date, series
  and enumeration columns are read from `metadata.db`; program columns with
  `program: annotation_count()` count the book's Calibre annotations. The book
  panel lists the book's `data` folder files as links and has a **Data folder**
  button. New route: GET `/data/<key>/<file>`.

- **Metadata editor (Phase 289).** The book panel has an **Edit metadata**
  button. It edits title, title sort, authors, author sort, series and number,
  tags, publisher, languages, published date, rating, identifiers and
  description, in any library from the All libraries view. Saves use
  Calibre's own `calibredb` tool: if Calibre is open it closes first, a copy
  of `metadata.db` goes to `backups/`, and `calibredb embed_metadata` writes
  the same metadata into the book files (EPUB OPF and others). New endpoints:
  GET `/api/metadata/status`, POST `/api/metadata/edit`.

### Changed

- **macOS support and safe rendered viewer (Phase 299).** Merged pull request #1: macOS paths and launchers, and a sandboxed viewer for HTML, Markdown and text files in a book's data folder. Hardened the HTML sanitizer (removes applet/base/meta-refresh, strips target/rel and javascript: URLs, adds noopener).

- **Author link now points to Linktree (Phase 298).** The credit links in the library footer, the reader footer, the reader About panel and the README now open https://linktr.ee/hitechpanchal instead of the old profile page.

- **Free to use note (Phase 297).** Calibre Crawler is given away for free. The README, user guide and overview now say that it is free to use and share and that there is no paid version. It stays under the MIT License.

- **Crime/suspense priority and monospace computer spines (Phase 285).**
  Crime/suspense tags now win over fantasy, and computer/programming
  books use JetBrains Mono for the title.

### Fixed

- **Continue reading shelf updates when the reader closes (Phase 296).** The reader page sends a message to the library page when it closes (`pagehide`, channel `crawler-reading`). The library page also reloads the shelf when it gets focus again. The Continue reading strip and, when it is open, the Continue reading shelf list now show the new progress and the newest book at once, without a page reload.

- **External books in Continue reading (Phase 295).** Books opened from a folder outside the library now show in the Continue reading shelf list (`/api/books?keys=` includes `ext:` keys), open a small detail panel, and can be marked unread there. POST `/api/reading` accepts `ext:` keys for unread and status, and **mark all unread** includes them.

- **Identifiers with invisible bidi marks (Phase 292).** The metadata editor strips invisible bidi marks (U+200B-U+200F, U+202A-U+202E, U+2060-U+2069, U+FEFF, U+00AD) from identifier keys and values. A book whose identifier was `asin ‏: ‎B07X39GYZV` now saves and becomes `asin:B07X39GYZV`.

- **Genre spine font quoting (Phase 284).** Fixed the inline
  `style` attribute so the genre fonts now apply to spines.

## 2026-12-25

### Changed

- **Superscript CSS fix (Phase 283).** Moved `.spinesup` out of the
  `.spinetitle` rule; verified in a browser.

- **Spine font debug log (Phase 282).** Logs the chosen genre font
  per spine to the browser console.

- **Superscript symbols on spines (Phase 281).** Characters such as
  ®, ™ and © now render as superscript on spine titles and authors.

- **Review spine fonts (Phase 280).** `fitSpines()` now measures with the
  font actually applied; broadened genre tag keywords; `FONTS.md` lists
  the new faces.

- **Genre spine fonts (Phase 279).** Spine title and author fonts now
  follow the book's tags (thriller/sci-fi, non-fiction/business,
  literary/history, fantasy/romance), with Roboto Condensed + Inter as
  the default.

- **Remove Waterfall view (Phase 278).** Removed the Waterfall view and all
  its code.

- **Fix Waterfall view flag (Phase 277).** Waterfall no longer falls back
  to the list view.

- **Fix Waterfall column count (Phase 276).** Waterfall now uses at least
  2 columns so it no longer looks like a list.

- **Waterfall view (Phase 275).** Added a Waterfall view that places each
  cover in the shortest column, with resize handling.

- **Truncate spine titles at 42 chars (Phase 274).** Spine title truncation
  limit raised from 26 to 42 characters.

- **Shelf-book covers only in main library (Phase 272).** The cover-for-shelf-
  books rule now applies only in the main library; shelf views keep spines.

- **Cover for shelf books (Phase 271).** In Spines view, a book that is also
  in Continue reading, Favorites or To be read shows its cover instead of a
  spine.

- **Truncate long spine titles (Phase 270).** Very long titles are cut to
  26 characters at a word boundary with an ellipsis.

- **Clear spine colour cache on load (Phase 268).** Cached spine colours
  from older rules are dropped so the new colour rules apply to every book.

- **Cover-derived head band (Phase 267).** The head band colour is now a
  darkened cover colour, not a hue-shifted accent.

- **Solid head band (Phase 266).** The head band is now a solid accent colour
  with no gradient.

- **Colourful head band (Phase 265).** The top head band is now a contrasting
  accent colour with a gradient fade instead of a dark cut mark.

- **Dominant cover colour for spine (Phase 264).** The spine background now
  uses the dominant cover colour, so a white cover gives a white spine.

- **Fix spine text colour (Phase 263).** Dark spines now get cream text instead
  of black, so the title and author stay readable.

- **Title and author on separate lines, group rotated (Phase 262).** The book name
  and the author surname are now two separate lines, centred, and the whole
  group is rotated 90 deg clockwise and centred on the spine.

- **Visible gap between title and author on spine (Phase 261).** The book name
  and the author surname now sit at opposite ends of the spine with a clear
  40 px gap between them.

- **Title at top, author at bottom of spine (Phase 260).** The title and the
  author surname now sit at opposite ends of the spine as separate blocks,
  with the flex rule actually applied (absolute fill + class hook).

- **Title at top, author at bottom of spine (Phase 259).** The book name and the
  author surname are now separate blocks at opposite ends of the spine:
  title at the top, author at the bottom.

- **Flat spine colour and separated title/author (Phase 258).** The gradient
  colour is removed from the spine; it now uses one flat colour. The book
  name and the author surname are separated by a clear gap and a dotted
  divider instead of one continuous line.

- **Remove parenthesised text from spine title (Phase 257).** Text inside
  parentheses is now removed from the book name shown on the spine, in
  addition to the subtitle after a colon.

- **Subtle seamless wood, separate spine text, no shelf gap (Phase 256).**
  The wood texture is now one subtle, seamless grain tile with no burls,
  and the shelf plank is darker than the back panel. The title and the
  author surname on a spine are now separate blocks with a clear gap, so
  they no longer read as one line. The book now sits on the shelf with no
  gap between them.

- **Subtle spine colours, fitted spine text, realistic wood (Phase 255).**
  The spine gradient is now subtle: the two colours sit close together and
  the saturation is lower. The title and the author surname now run on one
  vertical line, the title first and the author right below it. The face
  size shrinks to fit the spine height, so no ellipsis is needed. Dark ink
  is now used on every spine that is not truly dark, so light text no
  longer lands on a light spine. The wood shelf uses SVG noise tiles for
  realistic grain, and maple, cedar and walnut have burl eyes.

- **Cleaner spine type and burl wood shelves (Phase 254).** The text shadow
  on spine text is gone. A spine now shows only the book name, not the
  subtitle after a colon. The author surname sits right below the title in
  a smaller 9.5 px Inter face. A short book name (14 letters or fewer) uses
  the decorative Cinzel face. The Shelf menu now offers **oak**, **maple**,
  **birch**, **cedar** and **walnut**; maple and walnut have burl patterns.

- **Wood shelf and thinner spines (Phase 253).** In Spines view a new
  **Shelf** menu gives the shelf a wood look: **theme** (plain, the
  default), **oak**, **pine** or **mahogany**. The wood is drawn with
  colour gradients only, so nothing is downloaded. Spines are now less
  thick on a log scale: 26 px to 52 px (was 28 px to 66 px).

- **Spine colour from the left edge of the cover (Phase 252).** A real
  spine takes the colour at the left edge of the front cover. Spines now do
  the same. The library reads a strip 5 % to 15 % from the left of the cover
  and uses its colour, made vivid. When that strip is pale, dark or has
  almost no colour, the spine uses the whole cover colour as before.

- **Condensed spine title (Phase 251).** The bold spine text looked too
  heavy. The spine title now uses the condensed Roboto Condensed face at
  14.5 px and regular weight, so a long title fits the narrow spine. The
  author surname uses regular Inter at 10.5 px. The ink shadow is softer.

- **Tighter shelf and clearer spine text (Phase 250).** Spines now stand
  2 px apart instead of 6 px, so the shelf looks full. The spine title and
  the author surname now use the bold Atkinson Hyperlegible face, at 13.5 px
  and 10.5 px. The author is no longer faded. A thin shadow in the opposite
  tone to the ink keeps the text clear on light and dark covers.

- **Vivid spine colours (Phase 249).** Spines in Spines view now take a
  strong colour from the book's cover, not a pale one. Each spine keeps the
  cover's hue, but the colour has more saturation and stays in a clear light
  range. The dark band at the head is stronger too. Books with no cover use a
  stronger fallback colour. The white shine on a spine is lighter, so it does
  not wash the colour out.

- **New button look in the book-information panel (Phase 248).** The action
  buttons (Read here, Summary notebook, Read, Edit book, Folder) now have a
  theme-coloured gradient, a soft shadow and a clear focus ring. They sit in a
  two-column row. The shelf, status and reading buttons in the panel now have
  the same theme colours and a pressed look when they are on.

- **Even bigger cover in the book-information panel (Phase 247).** The cover at
  the top of the book-information panel is now 260 × 390 px (was 190 × 285 px).
  When the panel is too narrow to hold the cover and the title side by side, the
  title moves below the cover.

- **Bigger cover in the book-information panel (Phase 246).** The cover at the
  top of the book-information panel is now 190 × 285 px (was 160 × 228 px), so
  it is easier to see.

- **Import your own fonts (Phase 245).** The library Theme maker and the
  reader Text settings now have a **Your fonts** row: **Import font…** adds
  TTF, OTF, WOFF or WOFF2 files from this computer and **Remove** deletes
  them. Imported fonts are kept in the browser's IndexedDB, are shared by
  the library and the reader, and work offline. No commercial font file is
  bundled with the app.

- **Font repository and offline fonts (Phase 244).** Every font the library,
  reader and quote-card maker use is now listed in `Documentation/FONTS.md`
  and held in the offline shell. The library page now also loads the shipped
  Roboto and Noto Sans files, so the built-in themes that name them look the
  same without the internet. `tools/check_fonts.py` checks that every font is
  local, present and cached.

- **Real book look for the hover cover (Phase 243).** The cover that shows
  when you hover a spine now has the same book mock as the covers: a spine
  groove on the left, a page block on the right and soft edge shading.

- **Bigger hover cover (Phase 242).** The cover that shows when you hover a
  spine is now 35% taller than the spine, so it is easier to see.

- **Face-out last added book and hover cover (Phase 241).** In Spines view
  the book added last in the main library now stands face-out with its
  cover, as the newest book already did in a shelf view. Moving the mouse
  over a spine turns it in place to show the book's cover; the layout does
  not shift. The turn is off for reduced motion.

- **Spine tweaks and face-out newest book (Phase 240).** Spine corners are
  almost square (2 px), and the lower dark band is gone, so each spine has
  one band near the head. In Spines view, a shelf view (Continue reading,
  Favorites, To be read) starts with its newest book face-out: the last
  opened book for Continue reading, the last added book for Favorites and
  To be read. The rest stay as spines.

- **Spine gradient from the cover (Phase 239).** Each spine now uses a
  two-colour gradient instead of one flat colour. `coverTint()` takes the
  average of the cover's darker third and of its lighter third, and spreads
  the two colours a little when a cover is nearly flat.

- **Matangi spine title (Phase 238).** The spine title now uses the shipped
  Matangi face at 13 px and weight 300, so it is no longer heavy. The author
  stays in regular Atkinson Hyperlegible.

- **Clear spine fonts (Phase 237).** The library page now loads the shipped
  Inter and Atkinson Hyperlegible font files offline. Spine titles use bold
  Atkinson Hyperlegible at 12.5 px and authors use regular at 10 px with open
  letter spacing, and the blurry text shadow is gone so the small text stays
  crisp.

- **Spines coloured from the cover (Phase 236).** Each spine now takes its
  colour from the book's own cover, with two dark bands near the head and
  foot. The title and the author's surname switch to dark or cream ink so
  they stay clear on any cover colour. A book with no cover keeps a fallback
  colour. The panels use a new library Help line and public docs.

- **Leather-bound spines; book mock in the info panel (Phase 235).** Spines
  now look like classic leather-bound books: deep leather dyes with grain,
  raised bands, a gilt frame and larger gilt title and author. The minimum
  spine width is now 28 px so the gilt title stays clear. The cover in the
  book-information panel is drawn as a real book with a spine groove, a page
  block and a shadow, the same as the Covers and Mosaic tiles.

- **Realistic spines, covers and mosaic (Phase 234).** In Spines view the
  thickness of a spine now follows the book's page count, taken from its file
  size (about 2 KB per page). No spine is thinner than 22 px, so the title
  text stays visible. Spines gain cloth texture, headbands, rounded edges and
  a shelf shadow. Covers and mosaic tiles are drawn as a real book: spine
  groove on the left, page block on the right, shaded edges, a shadow under
  the book and a small lift on hover.

## 2026-12-24

### Added

- **Spines view (Phase 231).** A new optional **Spines** button in the library
  view switch shows books as spines standing on a shelf. Each spine gets its
  own width, height and colour from the book, with the title and author read
  top to bottom and a reading progress bar at the foot. Click selects,
  double-click opens; search, filters, sorting, shelf views and paging work
  as in the other views. The choice is saved with the other views.
- **Thought category (Phase 232).** A new **Thought** category (Holistic,
  Practical, Critical, Analytical, Creative, Convergent) is added to the
  Fiction, Memoir and Self-Help presets. Built-in presets can no longer be
  edited in place; only custom presets can be edited or deleted.
- **Library stays open on launch (Phase 229).** When a book from Moon+ opens
  at start, the book opens in its own window and the main library window
  stays open. If the browser blocks the new window, the library shows a bar
  with a link to open the book.
- **Custom reading preset editor (Phase 227).** The **Edit** button beside the
  **Reading preset** menu opens a preset editor. Make, copy, edit and delete
  your own presets with your own categories, labels, colours (Yellow, Green,
  Blue, Pink or any colour), tags and styles. Custom presets are saved in
  `user/reading-presets.json` and appear in every book. They work in the label
  picker, popup, badges, search, filter, exports and notes search.
- **Technical, Self-Help and Spiritual presets (Phase 226).** Three built-in
  presets, each with four categories and 16 labels.
- **Memoir preset (Phase 225).** A built-in preset for autobiography and life
  stories, with People, Turning point, Feeling and Lesson categories.
- **Reading preset labels (Phases 223-224).** Built-in presets set a label set
  for each book. Pick a label in the selection bar, change or clear it in the
  highlight popup, see a label badge in the Marks list, search by label name
  and filter by label or unlabelled marks. Exports carry the category and
  label names.

### Fixed

- **Preset editor Help and dead code.** The reader Help overlay now says that built-in presets cannot be changed (it still described the removed in-place edit). Removed unused code: `charIndexAtPoint`, `findFoldScroll` and `ttsInitials` in `js/reader-main.js`, `zettel_backlinks` in `reader.py`, `LIB_SOURCES` in `server.py`, and the unused `#toccount` element in `reader.html`. Cache `cc-shell-v312` -> `cc-shell-v313`.
- **Thought category not showing (cache).** The reader cached the reading-preset list in `localStorage` under `crawlerReadingPresets`; a stale copy without the new Thought category could keep showing. The key is now versioned (`crawlerReadingPresets-v2`) and the stale key is cleared on load, so the current preset list is fetched. Cache `cc-shell-v311` -> `cc-shell-v312`.

## 2026-12-23

### Added

- **Zettelkasten notes (Phases 221-222).** Atomic notes across all books, with
  tags, links, backlinks and a source book and chapter. Open it from the side
  rail **Z** tab and export as Markdown, JSON or CSV.
- **Reading statistics upgrade (Phase 218).** Today and all-time totals,
  streaks, reading speed, a 26-week calendar and time per book.
- **Editable word in the lookup popup (Phase 219).** Change the looked-up
  word and look it up again.
- **Top-toolbar icons follow the theme (Phase 220).**
- **Command palette (Phase 213).** `Ctrl+Shift+P` opens a search box over
  actions and settings.
- **Library fuzzy search (Phase 214).**

## 2026-12-22

### Added

- Full feature pass: saved searches, book views (List, Covers, Mosaic),
  shelves, read and unread marks, reading record, app themes and theme
  makers, user data export and import, installable PWA with offline shell,
  optional HTTPS, read aloud, Moon+ Reader sync, quote cards, summary
  notebook, translation, vocabulary review, software profiles and
  rebindable shortcuts.

## 2026-12-26

### Changed

- Breeze Reading (Phase 301). Skips capitalized words; uses a 5000-word common
  list; underlines hard words with hover definitions; adds a Light/Medium/Heavy
  level in Text settings; wind SVG button that follows the theme; short help note.
  Cache bumped cc-shell-v380 -> cc-shell-v381.

## 2026-12-26

### Changed

- Breeze Reading (Phase 302). Uses CEFR word levels (A1-C2) to tune
  Light/Medium/Heavy: Light breezes C2 words, Medium C1-C2, Heavy B2-C2.
  Cache bumped cc-shell-v381 -> cc-shell-v382.

## 2026-12-26

### Changed

- Breeze Reading (Phase 303). Fixed missing hints with a word-level
  fallback (CEFR, then frequency, then rare). Moved the level setting to a
  panel under the Breeze icon; the button now opens that panel. Cache bumped
  cc-shell-v382 -> cc-shell-v383.

## 2026-12-26

### Changed

- Combined word levels (Phase 304). One map (`js/word-levels.js`) replaces the
  separate CEFR and frequency lists. Unknown words tuned to level 4. Fixed the
  Breeze icon panel so it opens. Cache bumped cc-shell-v383 -> cc-shell-v384.

See `BUILD_LOG.md` for all earlier phases.
