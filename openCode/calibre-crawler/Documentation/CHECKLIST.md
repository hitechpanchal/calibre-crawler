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
| 11 | Duplicate export buttons in the top toolbar | done | toolbar `Export ▾` removed; exports live in the Marks, Flashcards and Vocabulary panels; Help updated |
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
| **Contents follow the book's own order and nesting** | done | `book.toc` tree → one row per entry, indented by depth; the "Not in the contents" section is hidden (Phase 208, reader request); spine list only when the book has neither nav nor NCX |
| **Contents hierarchy can be folded** | done | caret on any entry with children (whole row for a Part heading); the number still jumps; folds remembered per book in `crawler.toc.<key>`; the part being read opens itself |
| **An open book does not lock the file against Calibre** | done | parsed-book cache keeps 3 and closes what it drops; `forget_book()` on `/api/reader/close`, sent when the reader page is closed |
| **The library's Reading button opens the panel** | done | the filter pill and the overlay both had `id="reading"`; the pill is `readingPill` now |

## Batch 11 — offline / PWA

| # | Asked for | Status | Where |
|---|----------|--------|-------|
| 1 | Offline / PWA shell (app shell cached, offline fallback page, service worker) | done | `manifest.webmanifest`, `sw.js`, `offline.html`, registered in `index.html` and `reader.html`, served by `server.py` |

## Reading progress

- Every book opened in our own reader is written to `user/reader-state.json`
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

## Batch 14 — focus mode chunking, PDF "Read here", fold button cleanup (2026-12-04)

| Asked for | Status | Where |
|-----------|--------|-------|
| Focus-mode word chunks stop at sentence boundaries (., !, ?) | done | reader.html wordGroups/groupOfIndex (O(N) highlight) |
| Stepping advances by the whole chunk | done | focusStep word branch |
| Change word count live while in focus mode | done | "Words: N" floating button + #focuswcount select |
| PDF/EPUB "Read here" skips format prompt | done | showViewerMenu pdf/epub branches, bfmt param |
| Remove overlapping Fold button in focus mode | done | removed #foldfocusbtn; corner ear + B key remain |
| Exiting focus mode keeps reading position | done | toggleFocusMode exit branch restores scroll ratio |
| Fix focus-mode hang after ~10 lines | done | O(N) highlight instead of O(n^2) wordGroups on scroll |

## Batch 15 — focus mode, in-book search, themes and spread (2026-12-04)

| Asked for | Status | Where |
|-----------|--------|-------|
| Focus mode starts paused and waits for Space | done | toggleFocusMode / focusPaused init |
| Focus word chunks stop at sentence boundaries (., !, ?) | done | wordGroups / groupOfIndex |
| Stepping advances by the whole chunk | done | __focusStep word branch |
| Change word count live while in focus mode (1–10) | done | "Words: N" floating button + Ctrl+↑/Ctrl+↓ |
| WPM keyboard shortcut changes by 5 WPM | done | Shift+↑/Shift+↓ via __adjustAutoWpm |
| Exiting focus mode marks current focus in #CC0000, persists across refresh | done | crawlerFocusBookmark in localStorage |
| Focus mode persists across refresh | done | focusFirst() on chapter paint |
| Remove "Focus unit"/"Focus word count" from Reading settings menu | done | reader.html settings menu |
| In-book search (Contains/Whole words/Regex/Nearby, case, scope, grouped) | done | /api/reader/search + side panel |
| Help menu listing all keyboard shortcuts | done | ? button + overlay modal |
| Mark a group of words in normal mode to start focus from | done | selection + F via focusStartFromSelection |
| Spread (A4) half-page fix on refresh/reopen and side panel | done | applyCols snap + setSide recompute |
| Focus-mode N/P fixed to call __focusStep | done | key handler |
| Service worker updateViaCache "none" | done | reader.html SW registration |
| 67 themes in library and reader | done | theme gallery |

## Batch 16 — image fitting, page colours, user folder (2026-12-05)

| Asked for | Status | Where |
|-----------|--------|-------|
| Cover page image resizes to fit | done | `#page.coverpage img` rules + cover class in `openChapter` paint |
| All large book images resize to fit | done | `#page img` / `#page svg` max-width, max-height, object-fit |
| Theme setting for background colour | done | Theme → Page colours → Background colour (`pagebgcolor`), per-book `pageBgColor` |
| Theme setting for text/font colour | done | Theme → Page colours → Text colour (`pagetextcolor`), per-book `pageTextColor` |
| Reset page colours to the theme | done | Reset colours button clears both overrides |
| Custom theme image copied into a user folder | done | `POST /api/reader/theme-image` → `user/theme-images/`, served by `GET /user/...` |
| User folder for book/user settings | done | `user/reader-state.json` (migrated from root on first run), `user/theme-images/` |
| Theme panel buttons keep their labels | done | `data-reset` on Apply/Save/Delete/Set/Clear/Reset colours so the shortcut painter skips them |

## Batch 17 — E-ink (Kindle) feel (2026-12-05)

| Asked for | Status | Where |
|-----------|--------|-------|
| One more e-ink feel like Boox / Kindle | done | reader feel `eink`, "E-ink (Kindle)" in the Feel menu |
| Paper-white / ink-black matte palette | done | `html[data-feel="eink"]` light/sepia/dark rules |
| E-ink-like pictures | done | grayscale + slight contrast on book images and cover |

## Batch 18 — readable text in every app theme (2026-12-05)

| Asked for | Status | Where |
|-----------|--------|-------|
| Check font visibility for all app themes | done | contrast audit of all 67 themes in `index.html` and `reader.html` |
| Use correct font colours so text is visible | done | failing foregrounds moved to 4.5:1; 2,680 pairs pass in both files |

## Batch 19 — page colour through background textures (2026-12-05)

| Asked for | Status | Where |
|-----------|--------|-------|
| Background colour visible when a texture is applied | done | texture layer blended with `--paper`; fade layer reads `--paper` |
| Blend modes for the texture | done | Theme → Page background → Texture blend (Overlay default, Multiply, Soft light, Screen, Luminosity, Normal) |

## Batch 20 — search panel with match previews (2026-12-05)

| Asked for | Status | Where |
|-----------|--------|-------|
| One toolbar button opens a search panel | done | `#findbtn` / `#findpanel` in the reader header |
| All existing search controls, neatly organised | done | phrase, mode, case, scope, previous/next, clear, return |
| List every location of the searched phrase | done | `/api/reader/search` returns `snippets` per occurrence; panel lists each one |
| Preview with the phrase highlighted and bold | done | `.fprow .fpsnippet mark.find-hit` at 700 weight; click opens that match |

## Batch 21 — book-specific settings (2026-12-05)

| Asked for | Status | Where |
|-----------|--------|-------|
| Save theme with each book | done | `prefs.theme` + `prefs.appTheme` in the book record |
| Save font size and typography | done | size, font, spacing, margins, columns, flow |
| Save position | done | existing per-book `last` / `progress` |
| Save marks, vocabulary and highlights | done | existing per-book annotations, notes, cards and vocab |
| Save the rest of the look | done | background image/texture, blend, overlay, warmth, folds, focus settings |
| Restore all of it on reopen | done | manifest `state.prefs` merged over the browser fallback |

## Batch 22 — side panel hide and edge (2026-12-05)

| Asked for | Status | Where |
|-----------|--------|-------|
| Toolbar button hides the side panel | done | `#sidebtn` in the reader header |
| Toolbar button brings it back | done | same button toggles; `S` still works |
| Hiding means hover does not reopen it | done | Page layout → Reopen side panel on edge hover (off hides the sliver) |
| Side panel can sit on the right | done | Page layout → Side panel: Left / Right |
| Choice belongs to the book | done | `side`, `sidePinned`, `sideHover`, `sidePos` saved in book prefs |

## Batch 23 — SVG header wordmark (2026-12-05)

| Asked for | Status | Where |
|-----------|--------|-------|
| Use the supplied SVG instead of library title text | done | `.brandmark` mask from `/header-text.svg` |
| Keep it readable in every app theme | done | mask filled with `currentColor` |

## Batch 24 — feel + right panel polish (2026-12-05)

| Asked for | Status | Where |
|-----------|--------|-------|
| Make Feel actually change reading | done | feel presets write leading, paragraph spacing and measure |
| Mirror tab icons on the right panel | done | `aside` row-reverse; rail and tab mark move right |
| Right-align panel text on the right | done | pane, side headings and Contents rows |
| Keep the bookmark fold off the right panel | done | fold measured against the shell; repainted on panel show/hide |

## Batch 25 — saved custom textures (2026-12-05)

| Asked for | Status | Where |
|-----------|--------|-------|
| See images already in `theme-images` | done | `/api/reader/theme-images` + gallery in Theme → Page background |
| Preview them | done | `.bgthumb` image thumbnails |
| Select one | done | click sets `bgImage` and `bgTexture: custom`; current image outlined |
| Know when none exist | done | “No saved images yet — upload one above.” |

## Batch 26 — texture cleanup + focus marker (2026-12-05)

| Asked for | Status | Where |
|-----------|--------|-------|
| Delete saved textures | done | × on each thumbnail → `POST /api/reader/theme-image-delete` |
| Clear background when deleting the selected image | done | delete handler resets `bgImage` / `bgTexture` |
| Focus-exit red mark clears on re-entering focus | done | `clearFocusBookmark()` on focus start removes highlight and storage |
| Mark the actual last-focused words | done | saved block + character offset, rendered with `::highlight(crawler-focus-bookmark)` |
| Ship the installable PWA shell | done | packer/installer include `sw.js`, manifest, offline page and PNG favicon |

## Batch 27 — keyboard shortcuts in Help and docs (2026-12-06)

| Asked for | Status | Where |
|-----------|--------|-------|
| Library page shortcuts in Help | done | `index.html` `#helpMenu` → Keyboard — library |
| All reader shortcuts in Help | done | `reader.html` `#helpmodal`: Reading, Text and light, Focus mode, Find, PDF, Speed reader, Flashcards, Vocabulary |
| Documentation updated | done | `OVERVIEW.md` / `OVERVIEW.html` shortcut reference, `BUILD_LOG.md` Phase 27, `MASTER_PROMPT.md` amendment, this batch |

## Batch 28 — `?` opens the reader Help overlay (2026-12-07)

| Asked for | Status | Where |
|-----------|--------|-------|
| Real `?` key opens the reader Help overlay | done | `reader.html` main keydown handler, beside Escape |
| Same key closes an open overlay | done | toggles `#helpmodal` `on` / `hidden`, resets scroll |
| Does not steal typed `?` | done | after the `typing` guard (inputs, dialogs, overlays) |
| Shortcut listed in Help and docs | done | `#helpmodal` Reading table; `OVERVIEW.md` / `OVERVIEW.html` |

## Batch 29 — shortcut audit (2026-12-07)

| Checked | Result | Where |
|---------|--------|-------|
| Library `?` menu vs the code | matched; `E`/`F`/`j`/`k` now ignore Ctrl/Alt/Meta | `index.html` keyboard handler |
| Reader Help overlay vs the code | matched except the two rows below | `reader.html` |
| `Shift + -` (smaller text) | fixed: `keyCombo()` maps `_` to `-` | `reader.html` `keyCombo` |
| `Ctrl/Cmd + F` also toggled focus mode | fixed: bare-letter guard on A/L/S/F | `reader.html` main keydown |
| `↑`/`↓` in a one-chapter book | wording corrected: it turns the page | Help, `OVERVIEW.md`, `OVERVIEW.html` |

## Batch 30 — the ten follow-ups (2026-12-07)

| Asked for | Status | Where |
|-----------|--------|-------|
| Help overlay keeps the keyboard | done | `helpmodal` in the overlay guard; focus in, focus back |
| Help overlay is a dialog | done | `role="dialog"`, `aria-modal`, `aria-labelledby` |
| Every letter shortcut rebindable | done | `DEFAULT_KEYS` + `hit()`; Settings → Keyboard lists 18 actions |
| Keyboard selection actions | done | `H`, `Shift+N`, `C`, `D` press the selection bar's buttons |
| Dictionary lookup stays local | done | `GET /api/dict` + `user/dict-cache.json` |
| Search notes across books | done | `GET /api/notes?q=` + Notes view in the More menu |
| Continue reading shelf | done | `#shelf` above the grid, from `/api/reading-now` |
| `reader.html` split | done | `js/reader-main.js` (352 KB) via `tools/split_reader.py` |
| Speed reader per book + frequency | done | `prefs.spritzWpm`, chapter word counts in `spritzDelay` |
| Shortcut/Help check script | done | `tools/check_help.py` (file check, `--http` probe) |

## Batch 31 — Favorites and To be read; real key checks (2026-12-07)

| Asked for | Status | Where |
|-----------|--------|-------|
| A Favorites section in the library | done | `#myshelves`, `POST/GET /api/shelves` |
| A To be read section | done | same, `tbr` list |
| Add a book to either section | done | ★ / TBR on rows, buttons in the details panel |
| Verify the packer and installer ship `js/reader-main.js` | done | zip unpacked + `install.py` into temp; sha1 matched, packed server served it |
| Checker exercises the real key mapping | done | `tools/check_help.py` + `tools/check_keys.js` (79 keys run) |
| Regression proof for the checker | done | removing `_`→`-` made `Shift + -` fail, restored it passes |

## Batch 32 — collapsible/freezable shelves (2026-12-07)

| Asked for | Status | Where |
|-----------|--------|-------|
| Favorites / To be read / Continue reading collapsible | done | caret on each strip heading, `crawlerShelfCollapsed` |
| Option to freeze / unfreeze the area | done | ❄ button, sticky `#strips.frozen`, `crawlerStripsFrozen` |
| Frozen area verified | done | after scrolling the results 900 px, strip top stayed at the pane top |

## Batch 33 — theme text contrast, and saved page state (2026-12-07)

| Asked for | Status | Where |
|-----------|--------|-------|
| Check the text visibility of every app theme | done | `tools/check_contrast.py`, 27 pairs × 73 themes × 2 pages |
| Correct the failures | done | muted/dim search text, chip opacities, selected controls (`--press-text`), reader error text |
| Save the library state for the user | done | `POST /api/ui` → `user/ui-state.json` (query, facets, dates, sort, folds, Freeze, theme) |
| Save the reader state | done | same endpoint, `reader` section (app theme) |
| Read the state back on refresh | done | `GET /api/ui` on boot, applied before the first search; an explicit URL query wins |
| One app theme for library and reader | done | reader uses `crawlerTheme` + shared `appTheme` in `/api/ui` |

## Batch 34 — inverted shelf panel, bigger caret (2026-12-07)

| Asked for | Status | Where |
|-----------|--------|-------|
| Shelves use the theme's light colour on a dark theme and its dark colour on a light theme | done | `#strips` band: `--stripbg:var(--text)`, `--stripfg:var(--bg)` |
| Card borders, progress, ✕ and Freeze readable on the band | done | `--stripline`/`--striphover` mixes, band-specific pill colours |
| The twirling arrow is too small | done | `.scaret` 9 px → 13 px, padded toggle with hover |
| All themes covered, not one palette | done | works from each theme's own `--text`/`--bg`; contrast pair already checked |

## Batch 35 — separate page themes; review clean-up (2026-12-07)

| Asked for | Status | Where |
|-----------|--------|-------|
| Reader theme must not change the library theme | done | `crawlerReaderTheme` + `reader` section of `/api/ui`; verified both directions |
| Library theme must not change the reader theme | done | `crawlerTheme` + `library` section; shared `appTheme` removed |
| Help overlay focus handling | done | Tab/Shift+Tab trap, idempotent open, safe focus return |
| `selAction` without a hardcoded colour | done | first `.dot[data-c]` in the selection bar |
| One dictionary cache | done | browser Map removed, server cache guarded |
| Notes and reading list share their book query | done | `books_meta()` used by both |
| Continue-reading strip and covers | done | no cover request when `cover` is false |

## Batch 36 — the Help check proves the key mapping (2026-12-07)

| Asked for | Status | Where |
|-----------|--------|-------|
| A Help row whose handler is unreachable must fail | done | handler run already required a reaction; kept |
| Every Help key must normalise through `keyCombo` to a real binding | done | `FIXED_KEYS` + `DEFAULT_KEYS` assertion in `tools/check_help.py`, combos from `tools/check_keys.js` |
| Drift like the old dead `Shift + -` fails | done | removing `down: ["Shift+-"]` fails with the normalised-combination message |

## Batch 37 — publishing guide (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Baby-step steps for publishing on MobileRead and Reddit | done | `Documentation/PUBLISHING.md` §1–§8, in order, with paste-ready post text |
| One file to hand out, with its size known | done | §1: `pack_ship.py` measured at 259 files / 4.2 MB, plus what must not be inside |
| Screenshots to use, and what to check in them | done | §2 table names the existing `screenshot_*.png` / `focus_*.png` files |
| Rules that will actually be applied | done | §4 MobileRead rules + Promotion Posting Guidelines, Related Tools vs Self-Promotions; §5 r/Calibre 1:10 and advertising rules |
| Can it be installed on Linux | done | §6: Linux runs from the command line (`python3 server.py --open`), `~/.config/calibre` and `PATH` tools work; the Windows-only installer/browser-picker named. macOS dropped on request |

## Batch 38 — run.sh and the Linux menu entry (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| A Linux launcher | done | `run.sh`: finds `python3` 3.8+, passes arguments to `server.py --open`, gives package names when Python is absent |
| A menu entry | done | `run.sh --install-menu` → `~/.local/share/applications/calibre-crawler.desktop` (quoted absolute `Exec`, `Path`, `favicon.png` icon); `--remove-menu` deletes it |
| In the packer | done | `pack_ship.py` `INCLUDE_FILES` + `REQUIRED`, shipped as LF with mode 755; `SHIP-README.txt` Linux section |
| In the installer | done | `install.py` `COPY_FILES` + `REQUIRED`; Linux default `~/.local/share/Calibre Crawler`, menu entry via `run.sh --install-menu`, launch without `cmd`; `fix_launcher()` forces LF + 755 on the copy |
| House rule set | done | library `?` Help note; `OVERVIEW.md` / `OVERVIEW.html` "Running it"; `BUILD_LOG` Phase 37; `sw.js` `cc-shell-v88` |

## Batch 39 — sorting direction (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Sorting actually sorts | done | `index.html`: choosing a sort sets its natural direction (added/pubdate/size/lastread/rating ↓, title/author/series ↑) and redraws the arrow; `order=` in a URL still wins |
| Last added book first | done | first visit defaults to `added`/`desc`; `added` ↓ verified as 2026-12-08 → 2026-11-05 across pages |
| Merged libraries agree with one library | done | `server.py` `sort_books()` rating `reverse=not desc` → `reverse=desc`; server default direction now includes `rating` |
| House rule set | done | `OVERVIEW.md` / `OVERVIEW.html` sorting bullet; `BUILD_LOG` Phase 38; `sw.js` `cc-shell-v89`; Help panel needs no edit (it lists keys, not sorts) |

## Batch 40 — the date column and same-batch order (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| See that date-added sorting is right | done | `index.html` row: the date column shows the date added ("8 Dec 2026", hover "date added") while sorted by `added`, the published year otherwise |
| Last added book first, same-day batches too | done | `server.py` `SORT_SQL["added"]` ties on `b.id` instead of title; `sort_books()` sorts merged libraries on `(added_ts, id)` with one key |
| Verified live | done | ↓ first row *The Law of the Sublime* (2026-12-08); ↑ starts at 6 Nov 2010 in id order; title sort still shows published years |
| House rule set | done | `OVERVIEW.md` / `OVERVIEW.html` sorting bullet; this log entry; `sw.js` `cc-shell-v90`; Help panel needs no edit (keys only) |

## Batch 41 — book descriptions keep their formatting (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Formatting shown as written | done | `server.py` `comments_html()` keeps paragraphs, `<hr>` rules, lists, quotes, emphasis and headings; `index.html` renders `description_html` inside `.desc` |
| Links work | done | `http`/`https`/`mailto` anchors kept, opened in a new tab with `rel="noopener noreferrer"`; any other `href` is dropped and its words remain |
| Nothing in a description can run | done | script/style bodies, images, `style=` and `on*` handlers stripped server-side; `javascript:` links unwrapped; Calibre's `<!-- void -->` comment removed |
| Plain-text records still fine | done | an empty `description_html` falls back to the existing paragraph folding of `description` |
| House rule set | done | `OVERVIEW.md` / `OVERVIEW.html` detail-panel bullet; Phase 40 above; `sw.js` `cc-shell-v91`; Help panel needs no edit (search syntax and keys only) |

## Batch 42 — merged sort, impossible dates and description layout (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Sorting must not look random | done | `server.py` `do_search()` keeps `sort_books()`'s result; the merged view was previously left in per-library order |
| Searched/own books must not come first | done | the 9999/9099 `timestamp` sentinel is treated as no date, so those books sort last in both directions and show "—" |
| Descriptions formatted properly | done | `comments_html()` wraps loose text in `<p>`, splits on blank lines and folds hard wraps; structured records keep their `<p>`, `<br>`, `<hr>`, lists and emphasis |
| Links open in another tab | done | anchors keep `target="_blank" rel="noopener noreferrer"`; the detail panel also opens them with `window.open` and cancels the click |
| House rule set | done | `OVERVIEW.md` / `OVERVIEW.html` sorting + detail-panel bullets; `BUILD_LOG` Phase 41; `sw.js` `cc-shell-v92`; Help panel needs no edit (search syntax and keys only) |

## Batch 43 — real dates for the pinned books, and a sort you can see (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Keep the 18 myProjects books where they were added | done | `server.py` `stored_added()` / `added_order()` fall back to the book folder's modified time for Calibre's 9999 timestamp and sort by it; cached until a rescan |
| Individual library sorts must read as sorted | done | `index.html` `rowWhen()` shows the sort key in the row's right column (date added, size, ★ rating, last read, published year) |
| Newest first must start with the newest published date | done | `_dated_sql()` mirrors `clean_date()`, so undated and junk-year records (empty, 0101, 9999, 2031) sort last both ways |
| House rule set | done | `OVERVIEW.md` / `OVERVIEW.html` sorting bullet; `BUILD_LOG` Phase 42; `sw.js` `cc-shell-v93`; Help panel needs no edit (search syntax and keys only) |

## Batch 44 — the reader's percentage reaches the library (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Reader and Currently reading agree | done | `js/reader-main.js` posts `percent` from `bookPct()` / PDF page count; `reader.save_position()` stores it instead of the chapter-count estimate |
| Library status agrees too | done | `reader.progress_of()` + `server.reading_state(con, ids, lib)` take the newer of Calibre's `pos_frac` and the reader's percentage |
| Older books | done | their stored number is the old chapter estimate until the book is opened again, which rewrites it |
| House rule set | done | this log entry; `sw.js` `cc-shell-v94`; Help panel needs no edit (search syntax and keys only) |


## Batch 45 — a sort no longer jumps into the middle of the list (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Sorting shows the sorted library straight away | done | `index.html` `runSearch()` keeps a generation number and a `searchBusy` flag; a response from an older search is dropped instead of painted |
| Infinite scroll must not hijack a fresh sort | done | the `IntersectionObserver` returns while a search is running or before `#rows` has any rows, so it cannot add a page to a cleared list |
| No reload needed | done | paging only extends a rendered list, so the first page is always offset 0 and its first row is what the sort put there |
| House rule set | done | `OVERVIEW.md` / `OVERVIEW.html` sorting bullet; `BUILD_LOG` Phase 44; `sw.js` `cc-shell-v95`; Help panel needs no edit (search syntax and keys only) |

## Batch 46 — squared frozen shelves (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| No border radius on the frozen shelves | done | `index.html` `#strips.frozen` sets `border-radius:0`; the unfolded panel keeps its rounded corners |
| House rule set | done | `OVERVIEW.md` / `OVERVIEW.html` shelves bullet; `BUILD_LOG` Phase 45; `sw.js` `cc-shell-v96`; Help panel needs no edit (keys and themes only) |

## Batch 47 — no rounded shelf corners at all (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Square shelves, frozen or not | done | `index.html` `#strips` no longer sets `border-radius`; the `border-radius:0` on `#strips.frozen` is gone as redundant |
| House rule set | done | `OVERVIEW.md` / `OVERVIEW.html` shelves bullet; `BUILD_LOG` Phase 46; `sw.js` `cc-shell-v97`; Help panel needs no edit (keys and themes only) |

## Batch 48 — tighter shelf margins (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| 3px left/right margins on the shelves, frozen and unfrozen | done | `index.html` `#strips` `margin:0 3px 10px`; `#strips.frozen` inherits it because it sets no margin |
| House rule set | done | `BUILD_LOG` Phase 47; `sw.js` `cc-shell-v98`; `OVERVIEW` and the Help panel need no edit (spacing only) |

## Batch 49 — Help and docs catch up with the list (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Help panel explains sorting and paging | done | `index.html` `#helpMenu` "Sorting and the list" block: the eight sorts, natural directions and the arrow, the sort-key column, rebuild-from-the-top, 80-per-page scrolling, Freeze, and what survives a reload |
| OVERVIEW says how the list loads | done | `OVERVIEW.md` / `OVERVIEW.html` sorting bullet: 80 books at a time, next page at the bottom |
| Rebuild notes up to date | done | `MASTER_PROMPT.md` §6: sentinel + generation-number paging (and the race it prevents), `DESC_SORTS`/`rowWhen()`/`syncURL()`/`/api/ui`, square 3px shelf band with sticky `.frozen` |
| House rule set | done | this log entry; `BUILD_LOG` Phase 48; `sw.js` `cc-shell-v99`; reader Help overlay needs no edit |

## Batch 50 — the credit opens in a new tab (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| "Calibre Crawler is developed by @hitechpanchal" opens a new tab | done | `index.html` footer, `reader.html` footer and the reader's About panel (`js/reader-main.js`) keep `target="_blank" rel="noopener noreferrer"`; the scripted `window.open` + `return false` that swallowed the click when popups were blocked is removed |
| House rule set | done | `BUILD_LOG` Phase 49; `sw.js` `cc-shell-v100`; `OVERVIEW` and the Help panel need no edit (the credit line is not described there) |

## Batch 51 - first free port on startup (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Start on 8765, but move to the first free port when it is busy | done | `server.py`: `find_free_port()` + `--port` default `None` resolved in `main()`; explicit `--port` still refused when busy |
| House rule set | done | `BUILD_LOG` Phase 50; `OVERVIEW.md`/`OVERVIEW.html`; `MASTER_PROMPT.md`; `pack_ship.py` shipped README |

## Batch 52 - shelf labels as tooltips, cards/list view (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Labels become tooltips; entries as icons or scrollable list | done | `index.html`: `stripHead()`, `#stripsView`, `state.stripsView`, `#strips.view-list` CSS; Help panel Shelves block |
| House rule set | done | `BUILD_LOG` Phase 51; `OVERVIEW.md`/`.html`; `MASTER_PROMPT.md`; `FEATURE_BACKLOG.md` item 1 marked started |

## Batch 53 - dedicated Shelves page and label-plus-count headings (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Separate page with all shelf entries, linked from top panel; 3 per shelf on main page | done | `server.py`: `/shelves` serves `index.html`; `index.html`: `SHELVES_PAGE`, `Shelves` header button, 3-entry slice + "See all N →", full list on Shelves page, `loadShelf()` no longer slices |
| Counts shown as `Favorites (n)` | done | `index.html`: `stripHead()`; Help panel Shelves block |
| House rule set | done | `BUILD_LOG` Phase 52; `sw.js` `cc-shell-v102`; OVERVIEW/MASTER_PROMPT to be updated |

## Batch 54 - Shelves page as library view (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Shelves page looks like library with aside categories and row listings | done | `index.html`: `SHELVES_PAGE` keeps sidebar/rows/detail, hides strips; `renderShelfCategories`, `loadShelfCategory`, `/api/books`; `server.py`: `books_by_keys` |
| See all opens in new tab / option to return to main library | done | `index.html`: shelfmore `target="_blank"`; header `Library` link |
| House rule set | done | `BUILD_LOG` Phase 53; `sw.js` `cc-shell-v103`; Help/OVERVIEW/MASTER_PROMPT updated |

## Batch 55 - inline shelf categories (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Shelf categories on the library page itself | done | `index.html`: `#shelfcats`, `renderShelfCats`, `enterShelfView`, `exitShelfView`; `/shelves` redirects to `/?shelf=...` |
| House rule set | done | `BUILD_LOG` Phase 54; `sw.js` `cc-shell-v104` |

## Batch 57 - responsive Continue reading strip and reading-pill restore (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Continue reading strip sizes to viewport, trailing "See all" tile on overflow | done | `index.html`: `readingStripCapacity()`, `renderReadingStrip()` |
| Reading pill pressed state preserved across inline shelf views | done | `index.html`: `enterShelfView()`, `exitShelfView()` save/restore `state.reading` |
| House rule set | done | `BUILD_LOG` Phase 57; `sw.js` `cc-shell-v120` |

## Batch 58 - cleanup (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Hide `#shelfcats` when all shelf counts are zero | done | `index.html`: `renderShelfCats()` |
| Move `books_by_keys()` after `unread_ids()` | done | `server.py` |
| House rule set | done | `BUILD_LOG` Phase 58; `sw.js` `cc-shell-v121` |

## Batch 59 - unread refresh (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Unread removes book from Continue reading strip/view | done | `index.html`: `setUnread()`, `markAllUnread()` |
| House rule set | done | `BUILD_LOG` Phase 59; `sw.js` `cc-shell-v122` |

## Batch 60 - unread clears strip (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Unread removes book from Continue reading strip | done | `index.html`: `setUnread()` |
| House rule set | done | `BUILD_LOG` Phase 60; `sw.js` `cc-shell-v123` |

## Batch 61 - mark unread in details for strip books (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Mark unread available for Continue reading books | done | `index.html`: `renderDetail()` |
| House rule set | done | `BUILD_LOG` Phase 61; `sw.js` `cc-shell-v124` |

## Batch 62 - remove from continue reading (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Remove control for Continue reading books | done | `index.html`: `renderDetail()`, click handler |
| House rule set | done | `BUILD_LOG` Phase 62; `sw.js` `cc-shell-v125` |

## Batch 63 - async click handler (2026-12-08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Fix async click handler | done | `index.html`: click listener |
| House rule set | done | `BUILD_LOG` Phase 63; `sw.js` `cc-shell-v126` |

## Batch 64 - one remove control (2026-12-09)

| Asked for | Status | Where |
|-----------|--------|-------|
| One remove control for strip books | done | `index.html`: `renderDetail()` |
| House rule set | done | `BUILD_LOG` Phase 64; `sw.js` `cc-shell-v127` |

## Batch 65 - app theme maker (2026-12-09)

| Asked for | Status | Where |
|-----------|--------|-------|
| Create app themes with color controls | done | `index.html`: `#thememaker`, `openThemeMaker()` |
| Change fonts | done | app font and heading font selects |
| Save as my app themes | done | `crawlerCustomThemes` + `/api/ui` library section |
| House rule set | done | `BUILD_LOG` Phase 65; `OVERVIEW.md/html`; `sw.js` `cc-shell-v128` |

## Batch 66 - delete returns to base (2026-12-09)

| Asked for | Status | Where |
|-----------|--------|-------|
| Delete a custom theme without forcing Light | done | `index.html`: `deleteThemeMaker()` |
| House rule set | done | `BUILD_LOG` Phase 66; `sw.js` `cc-shell-v129` |

## Batch 67 - theme maker grouped by section (2026-12-09)

| Asked for | Status | Where |
|-----------|--------|-------|
| Name the sections in the theme maker | done | `THEME_COLOR_SECTIONS`; `#thememaker .tmsecs` cards |
| Background / text / muted text per section | done | region tokens with fallback in the CSS; `withRegionDefaults()` |
| Keep built-in and old themes unchanged | done | each region token falls back to the token it replaced |
| House rule set | done | `BUILD_LOG` Phase 67; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v130` |

## Batch 68 - one rule per book information section (2026-12-09)

| Asked for | Status | Where |
|-----------|--------|-------|
| Remove the divider above Description and In this series | done | `index.html`: `.d-sec` CSS |
| Keep the line next to the label | done | `.d-sec-h i` unchanged |
| House rule set | done | `BUILD_LOG` Phase 68; `sw.js` `cc-shell-v131` |

## Batch 69 - reader theme maker (2026-12-09)

| Asked for | Status | Where |
|-----------|--------|-------|
| The same theme maker on the reading page | done | `reader.html` `#rtmaker`; `js/reader-main.js` `openRThemeMaker()` |
| Named sections with background, text and muted text | done | `RTHEME_SECTIONS`: Reading page, Top bar, Side panel, Status bar, Buttons and borders, Highlight and links |
| Save, edit and delete reader themes | done | **My themes** in the Theme panel; `crawlerReaderCustomThemes` + reader section of `/api/ui` |
| Keep the pages independent; page colour overrides still win | done | own tokens `--r-side-*`, `--r-foot-*`; CSS fallbacks |
| House rule set | done | `BUILD_LOG` Phase 69; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v132` |

## Batch 70 - library custom app themes on the reading page (2026-12-09)

| Asked for | Status | Where |
|-----------|--------|-------|
| See Custom app themes in the reader's UI theme menu | done | `js/reader-main.js`: `adoptCustomAppThemes()` adds them under **Custom** |
| Use one on the reading page | done | `customAppThemeCss` maps library tokens to the reader's `--app-*` tokens |
| Get the list from the user's saved state | done | browser copy first, then the `library` section of `/api/ui` |
| House rule set | done | `BUILD_LOG` Phase 70; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v133` |

## Batch 71 - library theme side panel and footer colours on the reading page (2026-12-09)

| Asked for | Status | Where |
|-----------|--------|-------|
| A library theme's side-panel colours paint the reader's side panel | done | `CUSTOM_APP_ALIASES`: `--aside-*` → `--r-side-*`; `reader.html` `#side` rule |
| A library theme's footer colours paint the reader's status bar | done | `CUSTOM_APP_ALIASES`: `--foot-*` → `--r-foot-*`; `reader.html` `#status` rule |
| Keep a reader theme in charge of those parts | done | the `html[data-rtheme]` rules are more specific, so they win |
| House rule set | done | `BUILD_LOG` Phase 71; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v134` |

## Batch 72 - root folder tidy (2026-12-10)

| Asked for | Status | Where |
|-----------|--------|-------|
| Make the root folder clean | done | only the app's own files stay in the root |
| Keep every file the app needs | done | code, pages, icons, `header-text.svg`, launchers, `browser.txt`, state JSON |
| Keep the store screenshots | done | moved to `Documentation/screenshots/`; paths updated in `PUBLISHING.md` |
| Keep the old reader-state backup | done | moved to `backups/` |
| Remove unused files | done | `calib.png`, `browsers.txt`, `run.log`, `__pycache__/`, `.reader-cache/`, 8 old focus shots |
| House rule set | done | `BUILD_LOG` Phase 72; no code change, so `sw.js` stays `cc-shell-v134` |

## Batch 73 - summary notebook (2026-12-10)

| Asked for | Status | Where |
|-----------|--------|-------|
| A notebook for every book | done | side-panel tab `Summary notebook`; `summary` in `user/reader-state.json` |
| Keep one summary per chapter | done | `+ Chapter`: paste box plus a chapter picker from the contents |
| A short whole-book summary first | done | `Whole book` → `Edit`; saved as `summary.overview` |
| Change or remove a summary later | done | `edit` / `delete` on each block; `POST /api/reader/summary` |
| One summary per chapter | done | a second save for the same chapter asks, then replaces it; `save_summary_chapter` and `_clean_summary` keep one block per chapter |
| Download the whole notebook | done | `Markdown` → `/api/reader/export?fmt=summary`, `<book> - summary.md` |
| House rule set | done | `BUILD_LOG` Phase 73; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v136` |

## Batch 74 - notebook from the library (2026-12-10)

| Asked for | Status | Where |
|-----------|--------|-------|
| Open a notebook from a library book card | done | `Summary` button on every row, `Summary notebook` in the details panel |
| Books the reader cannot open still get notes | done | `/notebook?key=...`; `GET /api/reader/notebook` returns an empty contents list when no file opens |
| Same notebook as the reader | done | same `summary` entry; add, edit, delete, replace question, Markdown download |
| House rule set | done | `BUILD_LOG` Phase 74; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v137` |

## Batch 75 - summary as formatted text (2026-12-10)

| Asked for | Status | Where |
|-----------|--------|-------|
| Markdown in a summary shows as formatting | done | `reader.md_to_html`; `html` fields from `GET /api/reader/notebook` |
| Keep HTML tags the model already wrote | done | safe tag list in `_keep_html`; Markdown inside them still converts |
| View the summary as HTML in a new tab | done | `View` in the reader Summary tab; `fmt=summary-html&inline=1` |
| Download the summary as HTML | done | `HTML` link; `<book> - summary.html` |
| House rule set | done | `BUILD_LOG` Phase 75; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v138` |

## Batch 76 - translate the page in view (2026-12-10)

| Asked for | Status | Where |
|-----------|--------|-------|
| Translate the page shown in the browser | done | `文A` button; caret range over the reading pane; `#pagetrans` over the same box |
| Not the whole chapter | done | only the text between the pane corners is sent |
| Not the toolbar or the panel | done | the range starts at `#page`; the panel is outside it |
| Back to the original | done | `Show original`, Escape, a page turn, a scroll or a resize |
| Google Translate | done | `POST /api/reader/translate`; same public endpoint; 4000-character limit |
| House rule set | done | `BUILD_LOG` Phase 76; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v139` |

## Batch 77 - side panel text follows its theme (2026-12-10)

| Asked for | Status | Where |
|-----------|--------|-------|
| Side panel text follows a library theme | done | `aside{color:var(--text)}`; `--text` maps to `--r-side-text` from `--aside-text` |
| Check it did not break a reader theme | done | default `gruvbox` panel text is `#EBDBB2`, the theme's text |
| House rule set | done | `BUILD_LOG` Phase 77; `OVERVIEW.md/html`; `sw.js` `cc-shell-v140` |

## Batch 78 - the translation keeps the page's shape (2026-12-10)

| Asked for | Status | Where |
|-----------|--------|-------|
| Keep the page formatting | done | `pageBlocks()` clones the page in view; `renderPageTrans()` puts the clone in the band and `ptSetText()` swaps only the words |
| Keep a bold word, an italic word or a link in its place | done | `ptPlan()` sends each inline part inside `<xN>` markers; `ptFill()` puts the words Google gives back into that part, and shares by length if a marker is lost |
| Translate the next page on a turn | done | Prev/Next call `step()`; `ptFollow()` waits 650 ms after a scroll and translates the page it stopped on |
| Keep translating as pages turn | done | keyboard turns and chapter changes keep `pageTransOn`, and the new chapter is redrawn after 450 ms |
| House rule set | done | `BUILD_LOG` Phase 78; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v141` |



## Batch 79 - the side panel shows the summary as formatted text (2026-12-10)



| Asked for | Status | Where |

|-----------|--------|-------|

| Same look in the side panel as the notebook page | done | the panel paints `overview_html` and each `html` from `/api/reader/notebook`, the notebook page's endpoint |

| Same renderer | done | both use `reader.md_to_html`; no second formatter |

| House rule set | done | `BUILD_LOG` Phase 79; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v142` |



## Batch 80 - a summary delete asks first (2026-12-10)



| Asked for | Status | Where |

|-----------|--------|-------|

| Ask before a summary delete | done | `confirm()` in the reader's `data-rmsum` handler and the notebook page's, with the chapter name |

| One wrong click keeps the text | done | Cancel returns before `chapter-delete`; nothing is sent |

| House rule set | done | `BUILD_LOG` Phase 80; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v143` |



## Batch 81 - the notebook finds a chapter (2026-12-10)



| Asked for | Status | Where |

|-----------|--------|-------|

| Search box in the summary notebook | done | `#find` in `notebook.html`; filters cards by chapter title and summary text |

| Find a chapter in a long book | done | the book's contents list is searched too, so a chapter with no summary is found |

| A result opens the chapter in the reader | done | "Chapters in this book" rows and each card's `open ↗` link go to `/reader?key=…&c=<chapter>` |

| House rule set | done | `BUILD_LOG` Phase 81; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v144` |

## Batch 82 - highlights, translation type, navigation (2026-12-10)

| Asked for | Status | Where |
|-----------|--------|-------|
| A highlight opens at its exact words | done | `jumpToAnn()` waits for the mark, turns to its page or scrolls it into view, then places the card there |
| The translation keeps the page's formatting | done | each block copies the live block's computed type (font, size, line-height, alignment, indent, margins, colour) and its class |
| Turning pages without the band's buttons | done | Prev/Next removed; keys, wheel and edge clicks turn the page and the translation follows |
| House rule set | done | `BUILD_LOG` Phase 82; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v145` |

## Batch 83 - translate mode: page turns, settings, focus (2026-12-11)

| Asked for | Status | Where |
|-----------|--------|-------|
| Space, wheel and next/prev change the page in translate mode | done | `pageClip()` uses the pane, so every page has a clip; the band takes the keys when it opens |
| Every text and page setting shows in the translation | done | the band copies the sheet's type and margins on each draw; a changed setting draws again |
| No Google button in the band | done | removed from `reader.html` and from `drawPageTrans()` |
| Focus leaves the top bar after Translate | done | `showPageTrans()` blurs the button and focuses the band |
| House rule set | done | `BUILD_LOG` Phase 83; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v146` |

## Batch 84 - fold flash colour (2026-12-11)

| Asked for | Status | Where |
|-----------|--------|-------|
| Go on a fold blinks its words in that fold's colour | done | `flashFold()` sets `--foldflash`; the highlight rule and the dark-theme mix use it |
| House rule set | done | `BUILD_LOG` Phase 84; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v147` |

## Batch 85 - translate mode: page layout and selection (2026-12-11)

| Asked for | Status | Where |
|-----------|--------|-------|
| The 1/2/3 page layout stays in translate mode | done | `drawPageTrans()` copies `column-count` and `column-gap`, and drops the measure on a spread |
| The selection menu opens in translate mode | done | `showSelBar(range, band)` and the mouseup/dblclick handlers accept a range in `#ptbody`; colours and note are left out |
| House rule set | done | `BUILD_LOG` Phase 85; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v148` |

## Batch 86 - the same selection menu in the translation (2026-12-11)

| Asked for | Status | Where |
|-----------|--------|-------|
| The same selection menu in translate mode | done | the band bar keeps every button; `bandToPageRange()` maps the translated selection to the book's words |
| House rule set | done | `BUILD_LOG` Phase 86; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v149` |

## Batch 87 - a highlight blinks like a fold (2026-12-11)

| Asked for | Status | Where |
|-----------|--------|-------|
| The fold blink for highlights | done | `blinkRange()` serves both; `jumpToAnn()` and a click on the words blink in `hlColor()` |
| House rule set | done | `BUILD_LOG` Phase 87; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v150` |

## Batch 88 - the vocabulary panel buttons line up (2026-12-11)

| Asked for | Status | Where |
|-----------|--------|-------|
| The Vocabulary buttons look different sizes | done | one 28 px height for `.sidehead button` and `.exportrow a`; `white-space:nowrap` stops `+ All` splitting; the master heading uses `.sidestack` for two rows |
| House rule set | done | `BUILD_LOG` Phase 88; `OVERVIEW.md/html`; Help overlay needs no edit (sizes only); `sw.js` `cc-shell-v151` |

## Batch 89 - the selected text is the card answer (2026-12-11)

| Asked for | Status | Where |
|-----------|--------|-------|
| The selected text is the front of a new card | done | `makeCard()` asks `askCardSide()`; the selection is the back by default, and two radio buttons in the dialog move it to the front |
| House rule set | done | `BUILD_LOG` Phase 89; `OVERVIEW.md/html`; Help overlay; `sw.js` `cc-shell-v152` |

## Batch 90 - packer fix and day backup (2026-12-11)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup everything | done | the full-day zip in `backups/` (310 files, 16.7 MB): the app folder plus `user/` state and `Documentation/` |
| Packer ships everything a port needs | fixed | `notebook.html` and `header-text.svg` added to `pack_ship.py` and `install.py`; the 263-file zip was unpacked and started from a temp folder, and every page answered 200 |
| House rule set | done | `BUILD_LOG` Phase 90; this batch; `PUBLISHING.md` counts and file list; no app change, so no Help or `sw.js` edit |

## Batch 91 - footnote link in the translation (2026-12-13)

| Asked for | Status | Where |
|-----------|--------|-------|
| A link in the translated page does nothing | fixed | `#ptbody a[href^='#c']` added to the link click handler in `js/reader-main.js`; `BUILD_LOG` Phase 96 |
| Check | done | *Numerology* chapter 24: the "1" and "2" links in the band open the chapter panel; no address change |
| Cache | done | `sw.js` `cc-shell-v163` |

## Batch 92 - a web link opens in a new tab (2026-12-13)

| Asked for | Status | Where |
|-----------|--------|-------|
| Any external link must open in a new tab | done | link click handler in `js/reader-main.js` takes `http:`, `https:`, `mailto:` and `//` links in `#page`, `#linkpage` and `#ptbody` and opens them with `window.open(..., "_blank", "noopener,noreferrer")`; `BUILD_LOG` Phase 97 |
| Check | done | *Numerology* chapter 24: a web link in the page and in the band opens with `_blank`; a `mailto:` link too; a book link still opens the panel and the address stays |
| Cache | done | `sw.js` `cc-shell-v164` |

## Batch 93 - Moon+ Reader highlights come in by text file (2026-12-14)

| Asked for | Status | Where |
|-----------|--------|-------|
| Read the Moon+ export `myfile.txt` and add its 3 highlights to *Three Blind Mice and Other Stories* (Fiction 1360) | done | `moon_import.py` matches each quote to its chapter and saves it; `BUILD_LOG` Phase 98 |
| Show the highlights on the page and in the Marks panel | done | `anchorLooseHighlights()` in `js/reader-main.js` finds the words and saves `start`/`end`; `update_annotation()` in `reader.py` takes them |
| Check | done | *Three Blind Mice and Other Stories* chapter 5: 3 highlights painted, 3 cards in the Marks panel, kept after a reload; a second run of the tool added 0 |
| Cache | done | `sw.js` `cc-shell-v165` |

## Batch 94 - Moon+ Reader bookmarks become folds (2026-12-14)

| Asked for | Status | Where |
|-----------|--------|-------|
| Read the bookmark place from Moon+ Reader | done | `parse_annotations()` in `moon_import.py` reads the zlib `.an` file; a negative `length` marks a bookmark, `*DELETED*` records are skipped; `BUILD_LOG` Phase 99 |
| Show the bookmark as a fold in this reader | done | `moon_import.py --annotations` saves a fold with the page snippet as its preview; `anchorLooseFolds()` in `js/reader-main.js` finds the words and saves the anchor |
| Check | done | *Three Blind Mice and Other Stories* chapter 5: the fold is listed in the Folds panel, "Go" lands on the bookmarked words, the corner paints as folded, and both stay after a reload |
| Cache | done | `sw.js` `cc-shell-v167` |

## Batch 95 - Moon+ sync in CC.bat, shorter fold text (2026-12-15)

| Asked for | Status | Where |
|-----------|--------|-------|
| Run the Moon+ sync when the reader starts | done | `CC.bat` calls `Moon-Sync.bat --quiet` before `server.py`; `BUILD_LOG` Phase 101 |
| Make a fold entry 10 to 15 words | done | `FOLD_PREVIEW_WORDS = 12` in `moon_import.py`; 12 words in `anchorWords()` and `pageSnippet()` in `js/reader-main.js` |
| Check | done | Quiet run of `Moon-Sync.bat` on the book: one fold, 12-word preview, second run adds nothing |
| Cache | done | `sw.js` `cc-shell-v169` |

## Batch 96 - Moon+ bookmark with a percent page (2026-12-15)

| Asked for | Status | Where |
|-----------|--------|-------|
| Bring in the bookmark at "He hummed cheerfully" (about 30%) | done | `_bookmark_words()` in `moon_import.py` now removes "(30.5%)" as well as "(73/243)"; `BUILD_LOG` Phase 102 |
| Check | done | Folds panel shows `#2 Fold · 30% of the book`; "Go" lands on the words; anchor saved |

## Batch 97 - force Dropbox sync on start (2026-12-15)

| Asked for | Status | Where |
|-----------|--------|-------|
| Option to make Dropbox fetch the Moon+ folder on start | done | `dropbox-force.txt` turns it on; `Moon-Sync.bat` passes `--dropbox`; `force_dropbox_sync()` in `moon_import.py` restarts Dropbox and waits for a Moon+ file to change; `BUILD_LOG` Phase 103 |
| Check | done | Quiet run restarted Dropbox, waited 20 seconds, imported; Dropbox running again after |

## Batch 98 - Moon+ sync for every book (2026-12-15)

| Asked for | Status | Where |
|-----------|--------|-------|
| Find the `.an` file for each book, no KEY or BOOK edits | done | `library_index()`, `book_for_an()` and `--all` in `moon_import.py`; `Moon-Sync.bat` runs `--all --moon-dir`; `BUILD_LOG` Phase 104 |
| Highlights for books with no text export | done | `parse_annotations()` returns highlights and bookmarks from the `.an` file |
| Check | done | Real folder: `already up to date`; test `.an` for another book matched `b0c11b:11`; test new bookmark gave `would add 1 fold(s)` |

## Batch 99 - Moon+ sync note in the reader (2026-12-15)

| Asked for | Status | Where |
|-----------|--------|-------|
| Show a short note when new Moon+ marks come in | done | `set_moon_note()` in `reader.py`, called from `sync_book()` in `moon_import.py`; `showMoonSyncNote()` in `js/reader-main.js`; `POST /api/reader/moon-sync` clears it; `BUILD_LOG` Phase 105 |
| Show nothing when nothing is new | done | No `moon_sync` note means no toast |
| Check | done | Test sync: reader showed "Moon+ sync: 1 new fold"; reload with no note showed no toast |
| Cache | done | `sw.js` `cc-shell-v170` |

## Batch 100 - no Dropbox installed (2026-12-15)

| Asked for | Status | Where |
|-----------|--------|-------|
| Go on with a simple line when Dropbox is not installed | done | `force_dropbox_sync()` in `moon_import.py` prints "No drop box installed, Install to sync with Moon Reader" and returns; `BUILD_LOG` Phase 106 |
| Check | done | Test with no Dropbox executable printed the line and returned False |

## Batch 101 - Moon+ saved place in the reader (2026-12-15)

| Asked for | Status | Where |
|-----------|--------|-------|
| Find the place from the `.po` file and the bookmark words in the `.an` file | done | `parse_position()` and `parse_annotations()` (keeps `offset`) in `moon_import.py`; `find_words()` finds the words in the chapter; `BUILD_LOG` Phase 107 |
| Save it as the book's last position with words | done | `set_moon_position()` in `reader.py` writes `last` (`chapter`, `offset`, `words`) and `moon_pos` (stamp marker) |
| Make the reader open there | done | `openChapter()` in `js/reader-main.js` anchors on `savedLast.words` with `anchorAtWords()`; `sw.js` `cc-shell-v171` |
| Make Continue reading percent match | done | `progress.percent` computed from the same chapter sizes as `bookPct()` |
| Check | done | Sync saved chapter 5 at 0.849, 29.94% of the book; second run "already up to date"; syntax checks passed |

## Batch 102 - write our place back to Moon+ (2026-12-15)

| Asked for | Status | Where |
|-----------|--------|-------|
| Back up the Moon+ file before changing it | done | `_backup_file()` in `moon_import.py` copies to `backups/moon-plus/`, keeps newest 20 |
| Write our place when a book closes in our reader | done | `pagehide` sends the place in `/api/reader/close`; `_reader_close()` in `server.py` saves it then calls `write_place()` |
| Keep the Moon+ `.po` format | done | Only chapter, offset and percent change in `<stamp>*<chapter>@<gen>#<offset>:<percent>%`; unknown format is left alone; backup and atomic swap; `BUILD_LOG` Phase 108 |
| Learn the Moon+ offset from `.an` marks | done | `write_place()` measures the offset difference from marks of the same chapter and generation; no mark means no write |
| Check | done | Temp copy test: backup made, valid `.po` written, second call unchanged, unknown format untouched; syntax checks passed |
| Check on phone | not done | Moon+ Reader on Android was not opened to see it resume |
| Cache | done | `sw.js` `cc-shell-v172` |
| Back up before e2e test | done | `backups/pre-e2e-20261215-153838/` holds source, state and Moon+ Cache files |
| Say a clear line when no `.an` mark can measure the offset | done | `write_place()` returns and prints `no .an mark in generation N to measure the Moon+ offset; Moon+ file not changed`; no write |
| Fall back safely to another chapter's mark | done | `write_place()` uses a mark of the same generation in another chapter; returns `measured_from_chapter`; `BUILD_LOG` Phase 109 |
| Test close write-back end to end | done | Restarted server on `127.0.0.1:8765`; `POST /api/reader/close` wrote `.po` `1748191498052*4@1#17416:30.5%`, made a backup, saved `moon_pos`; second call `unchanged` |
| Check on phone | not done | Moon+ Reader on Android was not opened to see it resume |

## Batch 103 - write our folds back to Moon+ (2026-12-15)

| Asked for | Status | Where |
|-----------|--------|-------|
| Send a fold made in our reader to Moon+ on the phone | done | `write_folds()` in `moon_import.py` adds a Moon+ bookmark record to the book's `.an`; `_reader_folds()` and `_reader_close()` in `server.py` call it; `BUILD_LOG` Phase 110 |
| Keep the `.an` format safe and back up first | done | Copies title, paths and colour from the last record; backs up to `backups/moon-plus/`; atomic replace; clear line when no mark can measure the offset |
| No duplicate bookmarks | done | Skips a fold when its id or its first words are already in the `.an` |
| Import the phone bookmark that was missing | done | Ran `moon_import.py --all`; fold `1810` added to reader state |
| Temp tests | done | Temp copy of the `.an`/`.po`/state: 1 fold added, all marks parsed, backup equal, second call unchanged, no-mark case unchanged; syntax checks passed |
| Real write | done | Added fold `1797330544449` at offset 20711, 30.9% to the real `.an`; backup made |
| Check on phone | not done | Moon+ Reader on Android was not opened to see the new bookmark |

## Batch 104 - restore place without smooth scroll (2026-12-16)

| Asked for | Status | Where |
|-----------|--------|-------|
| Do not depend on Windows animation setting for the saved place | done | `reader.html`: removed `scroll-behavior:smooth` from `main`; `js/reader-main.js`: `setScroll()`, `applyCols()`, `applyRestore()` use `behavior:"instant"`; `sw.js` `cc-shell-v173`; `BUILD_LOG` Phase 111 |
| Keep smooth scroll where the user asks for it | done | `pageStep()` and arrow-key scroll still pass `behavior:"smooth"` |
| Check | partly | `node --check js/reader-main.js` passed; browser check with Windows animation effects on not done |

## Batch 105 - make Moon+ writes survive the phone sync (2026-12-16)

| Asked for | Status | Where |
|-----------|--------|-------|
| Check how Dropbox conflict copies happen | done | Dropbox makes one only when two edits race or a device edits offline; first to the server keeps the name, last saved gets `conflicted copy`. Moon+ uploads whole files with overwrite, so a later phone upload replaces ours with no copy. See `BUILD_LOG` Phase 112 |
| Make `.po` write survive the phone's old place | done | `write_place()` saves line, old lines, stamp and place snapshot in `moon_out.place`; `reconcile_book()` writes our line back and restores `last` when the phone sends a known old line; accepts a genuinely new phone place |
| Make `.an` fold writes survive a phone overwrite | done | `write_folds()` saves each record in `moon_out.folds`; `reconcile_book()` appends missing records beside phone records; `_append_records()` fixes `#` separator for 2+ records |
| Run before import on next sync | done | `sync_all()` calls `reconcile_book()` before reading marks and place; single-book path too |
| Back up before changes | done | `backups/pre-sync-protect-20261216/` has code, state and live `.an`/`.po` |
| Tests | done | Temp copies: stale `.po` restored, new place accepted, folds added/parsed/restored, ack clears record, `sync_all()` restored stale place; `py_compile` passed |
| Live record for fold 1823 | done | Seeded from current `.an`; reconcile left `.an` unchanged |
| Phone test | not done | Moon+ on Android was not opened to test the next sync |

## Batch 106 - books started on Moon+ join Currently reading (2026-12-16)

| Asked for | Status | Where |
|-----------|--------|-------|
| Find a library book that has a Moon+ place but is not in Currently reading | done | `sync_all()` scans `.po` files as well as `.an`; matches with `book_for_an()`; newer `.po` wins if two match one book; `BUILD_LOG` Phase 113 |
| Save its place when no `.an` mark is at the `.po` offset | done | `sync_book()` uses nearest same-chapter mark when possible, else whole-book percent, else offset/length; calls `set_moon_position()` |
| Open at that place and show in Continue reading | done | Saved `last` and `progress` are used by reader restore and `/api/reading-now` |
| Real sync | done | Manifest `bf8e0c:26461` chapter 12 and `b0c11b:1650` chapter 4 added to Currently reading |
| Tests | done | Temp `.po`-only books added progress; `py_compile` passed; backups in `backups/pre-started-import-20261216/` |
| Browser/phone check | not done | Did not open the Continue reading panel in a browser or test a new phone start |

## Batch 107 - open the Moon+ book in our app after sync (2026-12-16)

| Asked for | Status | Where |
|-----------|--------|-------|
| A book opened in Moon+ must open in our app after sync | done | `sync_book()` calls `set_moon_open(key)` when it saves a new Moon+ place; `pop_moon_open()` in `reader.py` picks the newest marked book and clears the marks |
| Open it on launch without asking | done | `index.html` `boot()` calls `POST /api/reader/moon-open` on the plain page and replaces it with `/reader?key=...` |
| Do not open again on later visits | done | The mark is removed when it is taken |
| Tests | done | Temp state: newest of two marks returned, both cleared, second call empty; `py_compile` passed; page script `node --check` passed |
| Live browser/phone check | not done | Did not test a real Moon+ start with the browser page |
| Backups | done | `backups/pre-autoopen-20261216/` |

- **Cache.** `sw.js` is at `cc-shell-v174`.

## Batch 108 - collapsible book information panel (2026-12-16)

| Asked for | Status | Where |
|-----------|--------|-------|
| Make the book information panel collapsible | done | `index.html` adds a `›` collapse button in `.d-head`, `#detail.collapsed` hides the panel, and `#dshow` edge tab opens it again; `syncDetail()` and `setDetailCollapsed()` keep the classes and tab in step |
| Remember the choice | done | Saved in `localStorage` as `crawlerDetailCollapsed` |
| Tests | done | Inline page script and `sw.js` passed `node --check` |
| Live browser check | not done | Did not open the page in a browser to click the collapse button |
| Backups | done | `backups/pre-detailcollapsible-20261216/` |
| Cache | done | `sw.js` is at `cc-shell-v175` |
| Collapse button color | done | `.d-collapse` uses `--accent` fill and `--accent-ink` text; hover uses `--btn-hover`; `sw.js` is at `cc-shell-v176` |
| Moon+ chapter numbers follow the contents list | done | `_flat_toc()`, `_moon_to_chapter_n()`, `_chapter_n_to_moon()` in `moon_import.py`; `moon_pos.v = 2` re-reads old places once; live sync and reader check passed; `BUILD_LOG` Phase 117 |
| Moon+ copy choice | done | `sync_all()` picks the entry by newest bookmark/highlight, then library file name, then file time; `b0c11b:1360` now uses "Other Stor" (chapter 5, 86% of chapter, 30% book); checked in browser; `BUILD_LOG` Phase 118 |
| Bookmark 1824 found | done | `find_words()` tries a letters-and-digits search when the plain search fails, for drop caps and small caps; fold 1824 added at chapter 8; sync ends with "not found 0"; `BUILD_LOG` Phase 119 |

## Batch 113 - auto-scroll and wheel step fixes (2026-12-17)

| Asked for | Status | Where |
|-----------|--------|-------|
| Auto-scroll moves by line, page or pixels | done | `ascroll` setting adds Line, Page and Pixels; line and pixel use the continuous page while active and restore the layout after; `BUILD_LOG` Phase 120 |
| Up/Down arrows change auto-scroll speed | done | `setAutoLevel()` with speed 1 to 10; checked in browser |
| On/off indication for auto-scroll | done | `#autobtn.on` accent fill and `#autobar` cassette bar at the bottom; checked in browser |
| Space pauses/continues, Esc exits | done | Key handler in `js/reader-main.js`; checked in browser |
| Cassette-player button bar | done | `#autobar` with slower, pause/play, faster, mode and exit buttons plus spinning reels |
| Wheel moves by line/page/pixel | done | Wheel handler now honors `wstep` in both layouts; checked in browser |
| Settings saved after reload | done | `wstep`, `ascroll`, `autospeed` added to `save_prefs()` in `reader.py`; checked in browser and state file |
| Cache | done | `sw.js` is at `cc-shell-v177` |
| Backups | done | `backups/pre-autoscroll-fix-20261217/` |

## Batch 114 - line/pixel wheel uses continuous layout (2026-12-17)

| Asked for | Status | Where |
|-----------|--------|-------|
| Wheel line stops scrolling sideways | done | `wstep` line/pixels switch to continuous layout with place kept; checked in browser (line 122 px, pixels 70 px) |
| Cache | done | `sw.js` is at `cc-shell-v178` |
| Backups | done | `backups/pre-wheel-line-20261217/` |

## Batch 115 - TTS engines, page flip and auto-scroll 30 (2026-12-17)

| Asked for | Status | Where |
|-----------|--------|-------|
| Edge, Kokoro and Azure TTS with a choice | done | `tts_reader.py`, `/api/reader/tts` in `server.py`, `ttsengine` setting and audio player in `js/reader-main.js`; check Az key |
| Page turn style | done | Page flip (3D) option (`anim = flip`) with CSS keyframes; checked in browser |
| Auto-scroll max speed 30 | done | Range 1–30 in settings and `reader.py` clamp; checked in browser |
| Cache | done | `sw.js` is at `cc-shell-v179` |
| Backups | done | `backups/pre-tts-flip-20261217/` |

## Batch 116 - focus start, click to start, TTS cassette bar (2026-12-17)

| Asked for | Status | Where |
|-----------|--------|-------|
| Focus mode starts from first word of current view | done | `focusRestore()` picks first visible target at top edge; checked in browser |
| Click a word to start focus reading from it | done | `focusPickAt()` and page click listener; checked in browser |
| Cassette bar for TTS when invoked | done | `#ttsbar` with pause/continue and stop, engine label and reels; checked in browser |
| Cache | done | `sw.js` is at `cc-shell-v180` |
| Backups | done | `backups/pre-focus-ttsbar-20261217/` |

## Batch 117 - TTS highlight, voices, menu, start and follow (2026-12-17)

| Asked for | Status | Where |
|-----------|--------|-------|
| Highlight follows speech | done | Edge WordBoundary `X-TTS-Timing` header; rAF ticker in `speakServer` |
| Choose voice per engine | done | `ttsvoice_edge` / `ttsvoice_kokoro` / `ttsvoice_azure` prefs and voice select |
| Scroll after last word on screen | done | `ttsFollow()` turns page or scrolls one screen; checked in browser |
| Kokoro stops after few words | done | shorter Kokoro pieces (200 chars), chunk retry; checked first two chunks in browser |
| Move TTS controls to speaker menu | done | `#ttswrap` / `#ttsmenu`; old settings row removed |
| Start from current view | done | `firstVisibleChar()` in `toggleListen()`; checked in browser |
| Click to choose start / jump | done | page click listener sets start or restarts at clicked word; checked in browser |
| Cache | done | `sw.js` is at `cc-shell-v181` |
| Backups | done | `backups/pre-tts-fixes-20261217/` |

## Batch 118 - full TTS voices and speed (2026-12-17)

| Asked for | Status | Where |
|-----------|--------|-------|
| Full Kokoro voice list | done | `/api/reader/tts/voices` reads all 54 voices in installed `voices-v1.0.bin`; grouped by language |
| Full Edge/Azure/browser voice lists | done | Edge 310 voices; Azure live list with key or built-in list; browser voices from browser |
| TTS speed control | done | `#ttsspeed` slider 0.5–2.0, saved as `ttsspeed`, sent to all engines; checked Edge 1 vs 1.5 |
| Cache | done | `sw.js` is at `cc-shell-v182` |
| Backups | done | `backups/pre-tts-voices-speed-20261217/` |

## Batch 119 - Piper local TTS (2026-12-17)

| Asked for | Status | Where |
|-----------|--------|-------|
| Check tts.ai free models | done | Kokoro already present; Piper chosen for local CPU use; tts.ai API limits too low for books |
| Add Piper engine | done | `piper` in `tts_reader.py`, engine option in speaker menu, 159 voices in 53 groups; checked in browser |
| Voice download | done | voices in `user/piper/`, auto-download on first use; 3 voices pre-downloaded |
| Speed | done | Piper `length_scale = 1 / speed`; checked 1.0 vs 1.5 |
| Cache | done | `sw.js` is at `cc-shell-v183` |
| Backups | done | `backups/pre-piper-20261217/` |

## Batch 120 - Live TTS speed (2026-12-17)

| Asked for | Status | Where |
|-----------|--------|-------|
| Change TTS speed while reading | done | slider updates playback rate at once for server audio; browser voice restarts from current word at new speed; checked live in browser |
| Cache | done | `sw.js` is at `cc-shell-v184` |
| Backups | done | `backups/pre-tts-live-speed-20261217/` |

## Batch 121 - Read aloud speed keys (2026-12-17)

| Asked for | Status | Where |
|-----------|--------|-------|
| Keyboard shortcut for TTS speed | done | `[` slower, `]` faster, 0.05× steps, works live; listed in Help and Settings → Keyboard; checked in browser |
| Auto-scroll restore | done | restored section removed by `c21281e`; `autoOn` error that blocked keys is fixed |
| Cache | done | `sw.js` is at `cc-shell-v186` |
| Backups | done | `backups/pre-tts-keys-20261217/` |

## Batch 122 - Shipping packer check (2026-12-17)

| Asked for | Status | Where |
|-----------|--------|-------|
| Check shipping batch file | done | `pack_ship.py` and `install.py` missed `moon_import.py`, `tts_reader.py`, `Moon-Sync.bat`; fixed both |
| New PC read aloud setup | done | `install-tts.bat` installs edge-tts and piper-tts; README covers Kokoro, Azure and Moon+ |
| Test shipment | done | `calibre-crawler-ship-20261217-154215.zip`, 267 files; test install and import passed |
| Backups | done | `backups/pre-ship-fix-20261217/` |
| pack-ship.bat Python not found | done | now finds Python like CC.bat (PATH, py -3, registry, folders); ran from cmd.exe |
| Update all docs | done | OVERVIEW.md/html, PUBLISHING.md, MASTER_PROMPT.md, FEATURE_ROADMAP.md, BUILD_LOG.md, CHECKLIST.md |

## Batch 123 - Shelf cards/list view finished (2026-12-18)

| Asked for | Status | Where |
|-----------|--------|-------|
| Finish shelf display mode (pending item 20) | done | `index.html`: `#stripsView` (☰ List / ▦ Cards) next to Freeze, `state.stripsView`, `#strips.view-list`, saved as `crawlerStripsView` and `stripsView` in `/api/ui`; Help Shelves block updated |
| Cache | done | `sw.js` is at `cc-shell-v192` |
| Backups | done | `backups/index.pre-shelfdisplay-finish-20261218.html` |

## Batch 124 - Card style row layout fix (2026-12-18)

| Asked for | Status | Where |
|-----------|--------|-------|
| Fix card style menu cut off in Flashcards and Vocabulary | done | `reader.html`: `.cardset` is now a responsive grid (label above a full-width select), so the three controls line up and do not overflow the sheet; `.overlay` scrolls and `.overlay .sheet` uses `margin:auto`, so tall sheets never clip their top |
| Dropdown text cut | done | `.sheet select` overrode the padding, margin and font of the card selects; `.cardset label select` now sets its own height, padding and font, and the controls use a two-column grid (label, full-width select) |
| Cache | done | `sw.js` is at `cc-shell-v194` |
| Backups | done | `backups/reader.pre-cardmenu-20261218.html`, `backups/reader.pre-cardmenu2-20261218.html` |

## Batch 125 - Reader Help overlay rebuilt (2026-12-18)

| Asked for | Status | Where |
|-----------|--------|-------|
| Nice Help section, section wise, with features, how to access them and updated shortcuts | done | `reader.html` `#helpmodal`: sticky header, left section list (Start here, Reading, Look and feel, Tools, Study, More), anchored sections with short feature notes and shortcut tables in each matching section; `js/reader-main.js` `buildHelpNav()` jumps inside the sheet and marks the section in view |
| Updated shortcuts | done | Reading: `A` now says auto-scroll; `[` / `]` listed with their 0.05× range; Folds text corrected (`B` folds in Focus mode; the folded corner folds on the page); keyboard rules section added; `tools/check_help.py` gained `[` and `]` cases for Reading |
| Accurate tooltips | done | top bar `setbtn` title no longer claims `(S)`; Help button title names features and shortcuts |
| Cache | done | `sw.js` is at `cc-shell-v195` |
| Backups | done | `backups/reader.pre-helpv2-20261218.html`, `backups/reader-main.pre-helpv2-20261218.js` |

## Batch 126 - Small items 4-9, 11, 12, 14, 18 (2026-12-18)

| Asked for | Status | Where |
|-----------|--------|-------|
| 4 Auto page turn interval (10-120 s) | done | ☰ → Speed reading → `Auto page turn` (`autoTurn`, 0 = off, steps of 10 s); timer in `js/reader-main.js` turns the page after idle time; any key, wheel, click or touch restarts it; off in focus mode, auto-scroll, read aloud and dialogs; `reader.py` accepts `autoTurn` (0-120) |
| 5 Reading session timer (25 min alarm) | done | ☰ → Reading session: `Session length` (`sessionMin` 5-120), `Start session` / `Stop session`; status-bar chip `#sessionchip` shows the countdown and stops on click; alarm toast and three-tone beep at zero; end time kept in localStorage; `reader.py` accepts `sessionMin` |
| 6 Perception expander | done | Text settings → `Perception expander (guide lines)` (`guideLines`); `#guides` in `reader.html` draws two vertical lines framing the text column; placed on apply, resize, page turns and PDF view; `reader.py` accepts `guideLines` |
| 7 Per-book speed reader WPM | done | `reader.py` now stores `spritzWpm` (150-700) per book; the speed reader already loaded and saved it |
| 8 Bookmarks while reading | done (already present) | Folds added from the page edge or `B` in Focus mode fill the Folds tab (`#bookmarklist`) and persist in the book state |
| 9 Tap a highlight to open its card | done (already present) | Clicking or tapping a highlight opens `#annpop` with quote, note, Edit/Add note, Define and Remove; PDF highlights use the same popover |
| 11 Duplicate Export button | done | removed `#expwrap` from the top toolbar HTML and its runtime removal in `js/reader-main.js`; Help no longer lists `Export ▾`; panels keep every export |
| 12 Password-protected PDFs | done | PDF.js `task.onPassword` prompt wired in `pdfOpenPageView()` with retry on a wrong password and cancel |
| 14 Per-theme text colour | done (already present) | Theme → Page colours → Text colour (`pageTextColor`) and My themes → Reading page → Text (`ink`) already set the text colour apart from the background |
| 18 Reader annotations export | done (already present) | Marks and notes tab exports Markdown, HTML, Text, Obsidian, Joplin and Notion; cards and vocabulary have their own exports |
| Help text | done | Text and page layout section names Auto page turn, session timer and guide lines; PDF section says password PDFs ask for the password |
| Cache | done | `sw.js` is at `cc-shell-v200` |
| Backups | done | `backups/{reader.html,js/reader-main.js,reader.py,sw.js}` copies under `backups/` with `pre-item4` to `pre-item12` and `pre-item7`/`pre-item11` names |

## Batch 127 - Item 10 (flashcard review boxes) (2026-12-18)

| Asked for | Status | Where |
|-----------|--------|-------|
| 10 Review boxes for flashcards (Again/Hard/Good, due dates, like vocabulary) | done | Flashcards panel gains a `Review` button; study modal shows `Again` / `Hard` / `Good` buttons in review mode and 1/2/3 shortcuts; `reader.py` stores `box` and `due` on cards and adds `review_card()`; `server.py` `_reader_card` handles `op=review`; `sw.js` v204 |

## Batch 128 - Small items 13, 16, 17, 19 and fold-removal fix (2026-12-19)

| Asked for | Status | Where |
|-----------|--------|-------|
| Fix missing `remove_folds` (called by server, not defined) | done | `moon_import.py` now defines `remove_folds(key, fold_ids, moon)` to drop our fold records from the Moon+ `.an` file and forget them in `moon_out` |
| 13 Export a theme as Moon+ `.mrthemes` | done | reader Theme maker footer has "Export .mrthemes"; `POST /api/reader/theme-export` in `server.py` builds a zip with `theme_<Name>.xml` (colours, size, line/paragraph space, margins, justification) |
| 16 Export/import user data in one zip | done | `GET /api/user-data/export`, `POST /api/user-data/import`; settings menu "Your data" (Export .zip, Import .zip) with backup of replaced files under `backups/user-import-<stamp>/` |
| 17 Small reading record | done | `reader.py` `reading_record()`/`add_reading()` in `user/reading-record.json`; reader sends active minutes and forward page turns; shelf 📊 button shows today, all time, streak and last 7 days |
| 19 Test harness for sort/paging race | done | `tools/test_sort_paging.js` lifts the real sort handler, scroll sentinel and `runSearch()` from `index.html` and checks busy/empty/stale-response cases |
| Cache | done | `sw.js` is at `cc-shell-v208` |
| Backups | done | `backups/*.pre-smallitems-20261219.*` |

## Batch 129 - Medium item 24 (Profiles) (2026-12-19 11:08)

| Asked for | Status | Where |
|-----------|--------|-------|
| Profiles (saved bundles of prefs, switchable from header) | done | header `#profilebtn` / `#profilepanel` in `reader.html`; JS `profiles()`, `persistProfiles()`, `applyProfile()`, `deleteProfile()` in `js/reader-main.js`; stored in `crawlerProfiles` and `/api/ui` reader state |
| Cache | done | `sw.js` is at `cc-shell-v210` |
| Backups | done | `backups/{reader.html,js/reader-main.js,sw.js}` with `pre-medium24-20261219-110448` names |

## Batch 130 - Medium item 28 (searchable annotations) (2026-12-19 11:13)

| Asked for | Status | Where |
|-----------|--------|-------|
| Search box over notes and highlights in Marks | done | `#marksearch` in the Marks pane filters both lists in `renderMarks()` |
| Cache | done | `sw.js` is at `cc-shell-v211` |
| Backups | done | `backups/{reader.html,js/reader-main.js,sw.js}` with `pre-medium28-20261219-111135` names |

## Batch 131 - Medium items 26 and 27 (speed reader) (2026-12-19 11:17)

| Asked for | Status | Where |
|-----------|--------|-------|
| 26 Word frequency for the speed reader | done | bundled `js/english-frequency.js`; `spritzDelay()` holds rare words longer, passes top words quicker |
| 27 Word-level resume for the speed reader | done | localStorage `crawler.spritz.<key>.<chapter>` saves word index + word check; open resumes there, Restart clears it |
| Cache | done | `sw.js` is at `cc-shell-v213` |
| Backups | done | `backups/*.pre-medium26-20261219-111627.*`, `backups/*.pre-medium27-20261219-111452.*` |

## Batch 132 - Medium items 31 and 34 (2026-12-19 11:24)

| Asked for | Status | Where |
|-----------|--------|-------|
| 31 Saved searches + recent queries | done | last 8 text queries in localStorage `crawlerRecentQueries`, shown in the Saved menu with run again, remove and Clear |
| 34 Offline / PWA hardening (cache versioning + update prompt) | done | `sw.js` waits for `SKIP_WAITING`; both pages show a dismissable "A new version is ready — Reload" prompt |
| Cache | done | `sw.js` is at `cc-shell-v215` |
| Backups | done | `backups/*.pre-medium31-20261219-111927.*`, `backups/*.pre-medium34-20261219-112207.*` |

## Batch 133 - Medium items 29, 32 and 37 (2026-12-19 11:29)

| Asked for | Status | Where |
|-----------|--------|-------|
| 29 Bookmarks that point at a word | done (already present) | folds keep `anchor: positionAnchor()` + 12-word preview; `restoreFoldAt()` returns to the words |
| 32 Theme polish and contrast safety | done | `#rtmcontrast` live WCAG 4.5:1 report in the reader theme maker; save asks before low-contrast themes; `tools/check_contrast.py` passes |
| 37 Bulk actions in the side panel | done | flashcards and vocabulary have per-item checkboxes, Select all, Delete selected |
| Cache | done | `sw.js` is at `cc-shell-v217` |
| Backups | done | `backups/*.pre-medium32-20261219-112601.*`, `backups/*.pre-medium37-20261219-112745.*` |

## Batch 134 - Medium items 33 and 36 (2026-12-19 11:33)

| Asked for | Status | Where |
|-----------|--------|-------|
| 33 Accessibility pass | done | skip links, visible `:focus-visible` outlines, `role="status"` toasts, header select `aria-label`s, `role="dialog" aria-modal="true"` overlays |
| 36 Reader progress sync / resume robustness | done (already present) | text-anchor position save and settle-based restore |
| Cache | done | `sw.js` is at `cc-shell-v219` |
| Backups | done | `backups/*.pre-medium33-20261219-113148.*` |

## Batch 135 - Browser review fixes (2026-12-19 14:21)

| Asked for | Status | Where |
|-----------|--------|-------|
| Narrow reader side panel | done | `reader.html` `max-width:820px` shows the side panel when `data-side="shown"` and removes the 318 px `#scroller` margin |
| PWA service worker install | done | `sw.js` SHELL no longer lists 404 `/reader.html` and `/notebook.html`; `/reader` and `/notebook` stay cached |
| Update prompt Reload | done | `index.html` and `reader.html` wait for `controllerchange` (2.5 s fallback) and remove a stale prompt when a worker activates |
| Cache | done | `sw.js` is at `cc-shell-v224` |
| Backups | done | `backups/*.pre-narrow-side-20261219-fix.*`, `backups/*.pre-swupdate-20261219-fix.*` |

## Batch 136 - Reader sidebar redesign (2026-12-19 15:00)

| Asked for | Status | Where |
|-----------|--------|-------|
| Floating rounded sidebar card with shadow | done | `reader.html` `aside` CSS |
| Round collapse handle on card edge | done | `reader.html` `.side-collapse`, `reader-main.js` `#sidecollapse` |
| Collapsed state shrinks to icon rail | done | `reader.html` `html[data-side="hidden"] aside` (58 px) |
| Floating name bubble on hover (collapsed) | done | `reader.html` `.tabs button[data-label]::after` |
| Contents tree guide line | done | `reader.html` `.tocchildren::before` |
| Cache | done | `sw.js` is at `cc-shell-v225` |
| Backups | done | `backups/*.pre-sidebar-redesign-20261219-145435.*` |

## Batch 137 - Fix red text in reader side panel (2026-12-19 16:00)

| Asked for | Status | Where |
|-----------|--------|-------|
| Remove hardcoded red that ignored theme | done | `reader.html` `.markcard .foot button.rm`, `.bulkbar .bulkdel` |
| Use theme-aware error color | done | now `var(--err-text)` |
| Cache | done | `sw.js` is at `cc-shell-v227` |

## Batch 138 - Progress bar markers (2026-12-19 16:30)

| Asked for | Status | Where |
|-----------|--------|-------|
| Indicators on bottom progress bar for folds and highlights | done | `reader.html` `#progmarks`, `js/reader-main.js` `renderProgressMarks()` |
| Click to jump to that position | done | dot click handlers |
| Cache | done | `sw.js` is at `cc-shell-v228` |

## Batch 139 - Sidebar polish (2026-12-19 17:00)

| Asked for | Status | Where |
|-----------|--------|-------|
| No radius on `.tabs` / icon rail | done | `reader.html` `.tabs button { border-radius: 0 }` |
| Selected menu not overlay colour | done | `reader.html` `.tabs button.on` |
| Remove top hide/show button | done | removed `#sidebtn` markup |
| `S` bound to collapse arrow | done | `js/reader-main.js` keydown handler |
| Cache | done | `sw.js` is at `cc-shell-v229` |

## Batch 140 - Side panel selected text (2026-12-19 17:15)

| Asked for | Status | Where |
|-----------|--------|-------|
| No overlay colour on content panel text | done | `reader.html` `.tocitem.on` |
| Use text colour or thin border | done | accent text + inset border |
| Cache | done | `sw.js` is at `cc-shell-v230` |

## Batch 141 - Side bar radius and button visibility (2026-12-19 17:30)

| Asked for | Status | Where |
|-----------|--------|-------|
| Remove radius on icon rail and side bar | done | `reader.html` `aside`, `.sidebrand`, `.tabs button` |
| Fix button colour/text in vocab/flashcard | done | `reader.html` `.sidehead button` |
| All app themes | done | uses `--panel2`/`--line`/`--text` |
| Cache | done | `sw.js` is at `cc-shell-v231` |

## Batch 142 - Side panel gap (2026-12-19 17:45)

| Asked for | Status | Where |
|-----------|--------|-------|
| No top/bottom gap in side rail | done | `reader.html` `aside` top/bottom |
| Cache | done | `sw.js` is at `cc-shell-v232` |

## Batch 143 - Left gap (2026-12-19 18:00)

| Asked for | Status | Where |
|-----------|--------|-------|
| No left gap in icon rail | done | `reader.html` `aside` left, scroller margins |
| Cache | done | `sw.js` is at `cc-shell-v233` |

## Batch 144 - Right gap (2026-12-19 18:15)

| Asked for | Status | Where |
|-----------|--------|-------|
| No right gap in icon rail | done | `reader.html` right-side aside and margins |
| Cache | done | `sw.js` is at `cc-shell-v234` |

## Batch 145 - Reading pane gap (2026-12-19 18:30)

| Asked for | Status | Where |
|-----------|--------|-------|
| No gap between reading pane and side rail | done | `reader.html` scroller margins |
| Cache | done | `sw.js` is at `cc-shell-v235` |

## Batch 146 - Progress dots and fold count (2026-12-19 18:45)

| Asked for | Status | Where |
|-----------|--------|-------|
| Dots grow on hover | done | `reader.html` `.pm:hover` |
| Remove fold count text | done | removed `#foldinfo` markup |
| Cache | done | `sw.js` is at `cc-shell-v236` |

## Batch 147 - Book loading fix (2026-12-19 19:00)

| Asked for | Status | Where |
|-----------|--------|-------|
| Book loads again | done | `js/reader-main.js` foldinfo listener guarded |
| Cache | done | `sw.js` is at `cc-shell-v237` |

## Batch 148 - Progress bar position (2026-12-19 19:15)

| Asked for | Status | Where |
|-----------|--------|-------|
| Progress bar on top of status bar | done | `reader.html` `#sfill`, `#progmarks` |
| Cache | done | `sw.js` is at `cc-shell-v238` |

## Batch 149 - Flashcard button (2026-12-19 19:30)

| Asked for | Status | Where |
|-----------|--------|-------|
| Last button not cut | done | `reader.html` `.sidehead` flex-wrap |
| Cache | done | `sw.js` is at `cc-shell-v239` |

## Batch 150 - Side panel buttons (2026-12-19 19:45)

| Asked for | Status | Where |
|-----------|--------|-------|
| Neat buttons in side panel | done | `reader.html` `.sidehead button` |
| Theme-aware colours | done | uses `--btn-*` variables |
| Cache | done | `sw.js` is at `cc-shell-v240` |

## Batch 151 - Sidebar font (2026-12-19 20:00)

| Asked for | Status | Where |
|-----------|--------|-------|
| Use Noto Sans in sidebar | done | `reader.html` `aside` `--ui` |
| Reduce serif fonts | done | flashcard fonts use `--ui` |
| Cache | done | `sw.js` is at `cc-shell-v241` |

## Batch 152 - Noto Sans apply (2026-12-19 20:15)

| Asked for | Status | Where |
|-----------|--------|-------|
| Noto Sans visible in sidebar | done | `reader.html` `aside` font-family |
| Cache | done | `sw.js` is at `cc-shell-v242` |

## Batch 153 - Top menu radius (2026-12-19 20:30)

| Asked for | Status | Where |
|-----------|--------|-------|
| Reduce radius of top menu buttons | done | `reader.html` `.htools button`, `.nav` |
| Cache | done | `sw.js` is at `cc-shell-v243` |

## Batch 154 - Top menu colours (2026-12-19 20:45)

| Asked for | Status | Where |
|-----------|--------|-------|
| Top buttons match menu bar colour | done | `reader.html` `.htools button`; top-toolbar icons now use `currentColor` so they follow the theme (`#FFD700` and `#B40101` fills replaced) |
| Stroke in text colour | done | border uses `--head-text` |
| Cache | done | `sw.js` is at `cc-shell-v244` |

## Batch 155 - Sidebar polish review (2026-12-19 21:00)

| Asked for | Status | Where |
|-----------|--------|-------|
| Noto Sans visible in sidebar | done | `reader.html` `aside, aside *` |
| Top menu button contrast all themes | done | `check_contrast.py` |
| Sidebar layout reviewed | done | no leftover gaps |
| Cache | done | `sw.js` is at `cc-shell-v245` |

## Batch 156 - Glass buttons (2026-12-19 21:15)

| Asked for | Status | Where |
|-----------|--------|-------|
| Glass effect instead of border | done | `reader.html` `.htools button` |
| Cache | done | `sw.js` is at `cc-shell-v246` |

## Batch 157 - Top menu alignment (2026-12-19 21:30)

| Asked for | Status | Where |
|-----------|--------|-------|
| Top menu buttons aligned | done | `reader.html` `.nav button`, `.ibtn .ti` |
| Cache | done | `sw.js` is at `cc-shell-v247` |

## Batch 158 - PDF progress markers (2026-12-19 22:00)

| Asked for | Status | Where |
|-----------|--------|-------|
| All highlights indicated on progress bar | done | `js/reader-main.js` `renderProgressMarks()` |
| Cache | done | `sw.js` is at `cc-shell-v248` |

## Batch 159 - Contents navigation (2026-12-19 22:30)

| Asked for | Status | Where |
|-----------|--------|-------|
| Hide chapter numbers in contents | done | `js/reader-main.js` `tocRow()` |
| Child contents entries jump to their spot | done | `reader.py` toc fragments + `js/reader-main.js` |
| Cache | done | `sw.js` is at `cc-shell-v249` |

## Batch 160 - Progress markers (2026-12-19 23:00)

| Asked for | Status | Where |
|-----------|--------|-------|
| All highlights shown on progress bar | done | `js/reader-main.js` `renderProgressMarks()` |
| Cache | done | `sw.js` is at `cc-shell-v250` |

## Batch 161 - Contents highlight (2026-12-19 23:30)

| Asked for | Status | Where |
|-----------|--------|-------|
| Exact highlight in contents | done | `js/reader-main.js` TOC active tracking |
| Cache | done | `sw.js` is at `cc-shell-v251` |

## Batch 162 - Pin icon (2026-12-19 23:45)

| Asked for | Status | Where |
|-----------|--------|-------|
| Pin icon changed to svgrepo pin-1 | done | `reader.html` `#pinbarbtn` |
| Icon color follows theme | done | `#pinbarbtn svg` uses currentColor |
| Cache | done | `sw.js` is at `cc-shell-v252` |

## Batch 163 - Pin state colors (2026-12-19 23:50)

| Asked for | Status | Where |
|-----------|--------|-------|
| Pin color changes by pinned/unpinned state | done | `reader.html` `#pinbarbtn`, `.pinbtn` |
| Colors follow theme | done | uses `--head-dim`, `--head-text`, `--muted`, `--accent` |
| Cache | done | `sw.js` is at `cc-shell-v253` |

## Batch 164 - Documentation pass (2026-12-19 16:45)

| Asked for | Status | Where |
|-----------|--------|-------|
| Back up all changed files | done | `calibre-crawler/backups/` timestamp 20261219-164340 |
| Document all changes | done | `BUILD_LOG.md`, `CHECKLIST.md`, `done by Beam.md` |
| Cache | done | `sw.js` is at `cc-shell-v253` |

## Batch 165 - Fix issue report (2026-12-20 11:21)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/` timestamp `20261220-112102` |
| Fix progress marker freeze | done | `renderProgressMarks()` / `placePct` in `js/reader-main.js` |
| Fix broken side panel CSS | done | `aside` rule in `reader.html` |
| Fix EPUB highlight marker positions | done | `epubAnnRatio()` / `cacheChapterRatios()` in `js/reader-main.js` |
| Fix contents highlight on first load | done | `tocActiveFor` tracking in `renderToc()` |
| Cache bump | done | `sw.js` at `cc-shell-v254` |

## Batch 166 - Vocabulary listen and highlight jump (2026-12-20 12:43)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/` timestamp `20261220-124337` |
| Listen button on Vocabulary review card | done | `#vlisten` in `reader.html`, `listenVocab()` in `js/reader-main.js` |
| Stop word speech on card change or close | done | `stopVocabSpeech()` in `showVocabCard()`, close button, Escape and deck end |
| Open exact highlight from side panel record | done | whole `.markcard` carries `data-jump`; delete is handled before jump; `jumpToAnn()` re-aligns after layout |
| Highlight jump fallback | done | `applyHighlights()` fills `live` before CSS highlight check and falls back to quote search |
| Cache bump | done | `sw.js` at `cc-shell-v255` |

## Batch 167 - Side rail icons (2026-12-20 12:55)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/` timestamp `20261220-125556` |
| New Marks and notes highlighter icon | done | `data-tab="marks"` SVG in `reader.html` |
| New Flashcards icon (not copy/paste look) | done | `data-tab="cards"` SVG: fanned cards with lightning bolt |
| New Vocabulary icon | done | `data-tab="vocab"` SVG: word card with "A" and lines |
| New Summary icon | done | `data-tab="summary"` SVG: report page with folded corner and chart |
| Icons follow the app theme | done | all use `currentColor` via `.tabs button svg`; no hardcoded colours |
| Cache bump | done | `sw.js` at `cc-shell-v256` |

## Batch 168 - Space pauses read aloud (2026-12-20 13:01)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/` timestamp `20261220-130147` |
| Space pauses read aloud instead of turning page | done | keydown handler in `js/reader-main.js` calls `toggleTtsPause()` when `speaking` is on |
| Help text matches | done | read-aloud menu hint and Help sections in `reader.html` |
| Cache bump | done | `sw.js` at `cc-shell-v257` |

## Batch 169 - Vocabulary Listen icon (2026-12-20 13:05)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/` timestamp `20261220-130510` |
| Replace Listen text with hear icon | done | `#vlisten` SVG waveform bars in `reader.html` |
| Icon follows theme colours | done | `currentColor`; button uses `var(--text)`, hover/focus uses `var(--accent)` |
| Cache bump | done | `sw.js` at `cc-shell-v258` |

## Batch 170 - TTS pauses, dashes and abbreviations (2026-12-20 13:32)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-tts-pauses-20261220-133150/` |
| Short pause at sentence ends | done | `TTS_GAP_SENTENCE` (300 ms) between sentence pieces in `js/reader-main.js` |
| Longer pause at paragraph changes | done | `pageWords()` records `breaks`; `TTS_GAP_PARAGRAPH` (1500 ms) after the last piece of a paragraph |
| Pause at dashes | done | `splitSpeech()` splits at `-`, `–`, `—`; `TTS_GAP_DASH` (1000 ms) |
| No pause after titles and suffixes | done | `TTS_ABBREV` rewrites Dr., Mr., Mrs., Ms., Jr., Sr. and common abbreviations only in the speech text |
| Highlight stays in sync | done | `speechRewrite()` keeps an origin map; chunk `map` is used for the highlight and Edge timings |
| Cache bump | done | `sw.js` at `cc-shell-v259` |

## Batch 171 - TTS pause tuning (2026-12-20 13:58)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-tts-gap-tune-20261220-135503/` |
| Shorter default pauses | done | `TTS_GAP_DEFAULTS` in `js/reader-main.js`: sentence 150 ms, dash 350 ms, paragraph 650 ms |
| Pause adjustment controls | done | three sliders in `#ttsmenu` in `reader.html`; prefs `ttsgap_sentence`, `ttsgap_dash`, `ttsgap_para`; saved in `reader.py` |
| Cache bump | done | `sw.js` at `cc-shell-v260` |

## Batch 172 - TTS start word and follow scroll (2026-12-20 14:13)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-tts-start-20261220-141340/` |
| Start at first word of first line in view | done | `firstVisibleChar()` and `wordInView()` in `js/reader-main.js` measure word boxes instead of sampling points |
| Ignore stale clicked word | done | `toggleListen()` keeps a clicked word only while it is in view |
| No scroll on start | done | `ttsFollow()` scrolls up only when the word is really above the view (`r.top < sr.top - 2`) |
| Cache bump | done | `sw.js` at `cc-shell-v261` |

## Batch 173 - TTS sounds and stretched words (2026-12-20 14:23)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-tts-sounds-20261220-142321/` |
| `Hmnn` read as `hmmm`, not spelled | done | `TTS_SOUNDS` in `js/reader-main.js`: hm+ / hm+n -> `hmm` |
| `Oh-h-h` read as a long oh | done | hyphen tail joined to `Ohhh`; then run of 3+ letters cut to two -> `Ohh` |
| Other written sounds | done | `mm`/`mmm` -> `hmm`, `mhm` -> `hmm-hmm`, `uhh` -> `uh`, `ummm` -> `um`, `shh` -> `shush` |
| Highlight stays in sync | done | rules run through `speechRewrite()` origin map |
| Cache bump | done | `sw.js` at `cc-shell-v262` |

## Batch 174 - Read aloud page turn timing (2026-12-20 14:43)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-tts-pageturn-20261220-144349/` |
| Page turns when TTS reaches page end, not later | done | `ttsFollow()` turns when the next word is outside the view (`ahead` check) |
| Correct visible edge with wide padding | done | `ttsViewBox()` in `js/reader-main.js` uses the scrollport, not the border box |
| Turn seen at once | done | TTS page turns set `ttsQuietTurn`, so `turn()` skips the animation; manual turns unchanged |
| Cache bump | done | `sw.js` at `cc-shell-v263` |

## Batch 175 - Read aloud scroll on start (2026-12-20 14:59)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-tts-scroll-cover-20261220-145907/` |
| No automatic scroll on read aloud | done | `toggleListen()` stops auto-scroll; `firstVisibleChar()` needs a fully visible word; `ttsFollow()` scrolls up only when the word is fully above the view |
| Cache bump | done | `sw.js` at `cc-shell-v264` |

## Batch 176 - Cover browser for the library (2026-12-20 15:05)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-tts-scroll-cover-20261220-145907/` |
| Next pending need: item 25 Cover browser | done | view switch List / Covers / Mosaic in `index.html`; `coverHTML()`, `renderRows()`, `setBooksView()` |
| Grid and mosaic modes | done | `#rows.view-grid` and `#rows.view-mosaic` CSS; cover tiles with title, author and progress in Covers; covers only in Mosaic |
| Same actions as the list | done | click selects, double click opens, arrow keys move, shelf views and filters keep working |
| View remembered | done | `crawlerBooksView` in `localStorage` and `booksView` in `/api/ui` library state |
| Cache bump | done | `sw.js` at `cc-shell-v265` |

## Batch 177 - In-app update check (2026-12-20 16:44)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-update-check-20261220-164437/` |
| Next pending need: item 35 In-app update check | done | **More → Check for updates** in `index.html`; `GET /api/update-check` in `server.py` |
| Compare with GitHub without changing files | done | `local_build_info()` vs `remote_build_info()` (public GitHub API, 6 s timeout); status current / available / ahead / unknown / error |
| Offline and error messages | done | dialog shows "Could not reach GitHub" and keeps the app local; network runs only on button press |
| Limits recorded | done | `PENDING_FEATURES.md`: 38 optional only, 41 on hold, 22/23/43 need API key |
| Cache bump | done | `sw.js` at `cc-shell-v266` |

## Batch 178 - Documentation and help file update (2026-12-22)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-docs-help-https-20261222-112135/` |
| Update help file for read aloud, cover browser, update check | done | `reader.html` `#help-tts` rewritten; `index.html` `#helpMenu` gets a Book views (List, Covers, Mosaic) block and a `--https` note; update check was already listed under More |
| Update documentation | done | `OVERVIEW.md` and `OVERVIEW.html`: date, Book views, Check for updates, expanded Read aloud, `user/https/`, new Secure mode (HTTPS) section |
| Cache bump | done | `sw.js` at `cc-shell-v267` |

## Batch 179 - HTTPS with a self-made certificate (2026-12-22)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-docs-help-https-20261222-112135/` |
| Next pending need: item 39 HTTPS | done | `--https` flag or `"https": true` in `config.json`; `--no-https` forces plain HTTP; `server.py` `https_files()` |
| Certificate made on first run | done | `user/https/cert.pem` and `key.pem`, valid 825 days for `localhost` and `127.0.0.1`; OpenSSL when present, else built-in stdlib RSA/X.509 maker; renewed when near expiry |
| Secure server | done | TLS 1.2+ context wraps the listening socket; printed and opened address is `https://`; busy-port check finds a secure server too |
| No new dependency | done | Python standard library only; how to trust and how to remove are in `OVERVIEW.md` / `OVERVIEW.html` |
| Checks | passed | `py_compile`, inline script syntax, `check_help.py`, `check_contrast.py`, `test_sort_paging.js`, temporary HTTPS test (built-in cert loads, real HTTPS request answers, plain HTTP refused, second start refused); UI not viewed |
| Cache bump | none | server-only change; stays `cc-shell-v267` |

## Batch 180 - Read a chapter offline (2026-12-22)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-offline-quotes-20261222-115343/` |
| Next pending need: item 40 offline chapter | done | `js/reader-main.js`: IndexedDB database `crawler-offline`, stores `chapters` and `manifests` |
| Opened chapters saved | done | `fetchChapter()` saves every chapter it loads; `cacheChapter()` + `offlinePrune()` keep at most 600, oldest dropped first |
| Opens without the server or network | done | `openChapter()`, `openLink()`, `loadChapterHtml()`, `loadBookCss()` and the manifest in `start()` fall back to the saved copy; one toast says it is the offline copy |
| Help and docs | done | Reader Help `#help-reading` Offline note; `OVERVIEW.md` / `OVERVIEW.html` offline reading bullet |
| Cache bump | done | `sw.js` at `cc-shell-v268` |

## Batch 182 - Browser check and offline fixes (2026-12-22)

| Asked for | Status | Where |
|-----------|--------|-------|
| Browser check of item 48 | done | Quotes tab, `+ Quote`, dialog, selection-bar quote button, `+ Master`, master drawer, Delete, MD / EPUB export links all worked; test data deleted |
| Offline page without query in cache | fixed | `sw.js`: navigation fallback to the cached page for the path (`/reader`) before `offline.html` |
| Offline reader start | fixed | `js/reader-main.js` `start()`: use `offlineBook.data` as `data` and `M` |
| Offline position save | fixed | `savePosition()` fetch has `.catch(() => {})` |
| Offline re-test | passed | Server stopped, reader opened saved book and saved chapter 11, toast shown, no script errors |
| Cache bump | done | `sw.js` at `cc-shell-v270` |

## Batch 183 - Collapse arrow for the book's vocabulary (2026-12-22)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-vocab-collapse-20261222-125500/` |
| Collapse arrow for the current book's Vocabulary | done | `reader.html` `#vocabtoggle` in the Vocabulary heading; `#vocabwrap` around bulk bar, words and export row |
| Hide and show | done | `js/reader-main.js` `toggleVocab()` flips `hidden`, `aria-expanded` and the button title; starts open |
| Browser check | passed | Vocab tab arrow hides and shows the list, `aria-expanded` changes, no script errors |
| Cache bump | done | `sw.js` at `cc-shell-v271` |

## Batch 181 - Quotes collection (item 48, 2026-12-22)

| Asked for | Status | Where |
|-----------|--------|-------|
| Backup before changes | done | `backups/pre-offline-quotes-20261222-115343/` |
| Select text and keep it | done | Quote button in the selection bar (`data-do="quote"`) opens `#quotedlg` with the selected words |
| Optional who-said-it line | done | `speaker` field in the dialog and quote card; shown as `— Name` only when filled in, also in exports |
| Section in the reader | done | New **Quotes** tab in the side panel: quote cards, `+ Quote`, Edit, Delete, chapter title, count |
| Master list like vocabulary | done | **Master quotes (all books)** drawer: `+ Master` per quote, `+ All`, Delete, count, export row; `GET /api/reader/master-quotes`, `POST /api/reader/master-quote` |
| Export EPUB / MD / HTML | done | `quotes-md`, `quotes-html`, `quotes-epub` on `/api/reader/export` and `/api/reader/export-master`; shared `_epub_bytes()` with the summary notebook |
| Storage and limits | done | `reader.py` per-book `quotes` and top-level master `quotes`; 2000 per book, 20000 master, 4000 chars text/note, 200 speaker |
| Help and docs | done | Reader Help `#help-quotes` and export line; `OVERVIEW.md` / `OVERVIEW.html` quotes bullet; `PENDING_FEATURES.md` item 48 done |
| Checks | passed | `py_compile`, `node --check`, inline script syntax, `check_help.py`, `check_contrast.py`, `test_sort_paging.js`, temporary quote/export unit check and routes check; UI not viewed |
| Cache bump | done | `sw.js` at `cc-shell-v268` |

## Batch 184 - + Master only for words not in the master list (2026-12-22)

| Asked for | Status | Where |
|-----------|--------|-------|
| Check that a word is already in Vocabulary | done (already existed) | `reader.py` `add_vocab` matches word (case-insensitive), kind and language, updates the meaning and returns `duplicate`; reader toast "Already in Vocabulary - meaning updated." |
| + Master only when the word is not in the master list | done | `js/reader-main.js` loads `/api/reader/master-vocab` on open (`masterKeys` set, same key as `add_master_vocab`); `renderVocab()` hides the button for words in the set; `renderMasterVocab()` refreshes it after copy/delete |
| Offline fallback | done | if the master list cannot be loaded, the + Master button stays visible |
| Cache bump | done | `sw.js` at `cc-shell-v272` |
| Checks | passed | `node --check`, `py_compile`, `check_help.py`, `check_contrast.py`; UI not viewed |

## Batch 185 - Full feature documentation pass (2026-12-22)

| Asked for | Status | Where |
|-----------|--------|-------|
| Update the app overview with all features | done | `Documentation/OVERVIEW.md`: Review/Statistics views, read/unread marks, collapsible details, auto-scroll, auto page turn, session timer, perception expander, status bar, calibration, Moon+ sync, Undo, review boxes, bulk actions, vocab collapse, duplicate word check, + Master hide, export formats, translation cache, reading record; MOBI/AZW3 note fixed |
| Update the app description | done | `manifest.webmanifest`, `index.html` meta description + Open Graph, `reader.html` meta description |
| Update all documentation | done | `OVERVIEW.html` regenerated (pandoc), `PUBLISHING.md` announcement body, `pack_ship.py` SHIP-README "What it does", `MASTER_PROMPT.md` dated feature pass |
| Backup before changes | done | `backups/pre-docs-full-features-20261222-135302/` |
| Cache bump | done | `sw.js` at `cc-shell-v273` |
| Checks | passed | `node --check sw.js`, `py_compile`, `check_help.py`, `check_contrast.py`, pandoc rebuild; pages not viewed |

## Batch 186 - Collapse or expand answers in flashcards and vocabulary (2026-12-22)

| Asked for | Status | Where |
|-----------|--------|-------|
| Collapse/expand an answer in the flashcard list | done | caret button `.ansbtn` before the question in `#cardlist`; answer row `.n` hides when closed |
| Collapse/expand an answer in the vocabulary list | done | same caret in `#vocablist`, and in the master vocabulary list `#mastervocablist` |
| Collapse/expand all answers at once | done | heading buttons `#cardansbtn`, `#vocabansbtn`, `#masteransbtn`: "Hide answers" / "Show answers" |
| State and access | done | `ansOpen` per kind and id, starts open; `aria-expanded` on the carets, `aria-pressed` on the heading button; theme colours |
| Cache bump | done | `sw.js` at `cc-shell-v274` |
| Backup before changes | done | `backups/pre-answer-collapse-20261222-140848/` |
| Checks | passed | `node --check`, `check_help.py`, `check_contrast.py`; UI not viewed |

## Batch 187 - Next / Prev icon buttons on review cards (2026-12-22)

| Asked for | Status | Where |
|-----------|--------|-------|
| Mouse Next / Prev in flashcard review | done | `reader.html` `#sprev`, `#snext` icon-only buttons in `#study` footer; wired to `studyStep(-1)` / `studyStep(1)` |
| Mouse Next / Prev in vocabulary review | done | `#vprev`, `#vnext` icon-only buttons in `#vstudy` footer; wired to `vocabStep(-1)` / `vocabStep(1)` |
| Use SVG Repo next / previous icons | done | paths from svgrepo.com/svg/469372/next and /468665/previous |
| Icon colour follows the theme | done | `.navbtn` buttons `color:var(--text)`, SVG `stroke:currentColor`; hover/focus `var(--accent)` |
| Cache bump | done | `sw.js` at `cc-shell-v275` |
| Backup before changes | done | `backups/pre-review-nav-icons-20261222-141700/` |
| Checks | passed | `node --check`, `check_help.py`, `check_contrast.py`; UI not viewed |

## Batch 188 - Icon buttons for Vocabulary and study headings (2026-12-22)

| Asked for | Status | Where |
|-----------|--------|-------|
| Fix cut-off buttons in the Vocabulary side panel heading | done | icon-only compact buttons `.iconbtn` (28 px) in `reader.html`; heading row fits the panel |
| Eye icon instead of Show/Hide answers text, with tooltip | done | SVG Repo 408454 `#ic-eye` in `#vocabansbtn`, `#cardansbtn`, `#masteransbtn`; tooltip "Hide all answers in this list" / "Show all answers in this list" |
| Review icon | done | SVG Repo 494557 `#ic-review` in `#vstudybtn`, `#cardreviewbtn`, `#mvstudybtn`; tooltips kept |
| Add word icon | done | SVG Repo 388986 `#ic-word` in `#newvocab`; tooltip kept |
| Icons follow the app theme | done | shared SVG symbols draw in `currentColor`; buttons use the theme button ink |
| Cache bump | done | `sw.js` at `cc-shell-v276` |
| Backup before changes | done | `backups/pre-vocab-icon-buttons-20261222-142236/` |
| Checks | passed | `node --check`, `check_help.py`, `check_contrast.py`; UI not viewed |

## Batch 189 - Hidden answers and collapsed Vocabulary panels by default (2026-12-22)

| Asked for | Status | Where |
|-----------|--------|-------|
| All answers hidden by default | done | `js/reader-main.js` `ansShown()` shows an answer only after its caret or the eye button is pressed; cards start with `.n` hidden and carets closed |
| All Vocabulary panels collapsed | done | `vocabOpen = false` (`#vocabwrap hidden`, `#vocabtoggle aria-expanded="false"`, title "Show this book's vocabulary"); master vocabulary drawer stays closed and fetches only when opened |
| Eye button starts as Show | done | eye buttons start with `aria-pressed="false"` and title "Show all answers in this list" |
| Cache bump | done | `sw.js` at `cc-shell-v277` |
| Backup before changes | done | `backups/pre-answers-collapsed-20261222-142725/` |
| Checks | passed | `node --check`, `check_help.py`, `check_contrast.py`; UI not viewed |

## Batch 190 - Bilingual sentence-by-sentence reading mode

| Asked for | Status | Where |
|-----------|--------|-------|
| In-place sentence pairs | done | `reader.html` `.bs-pair` / `.bs-src` / `.bs-tr`; `js/reader-main.js` `bsRanges()`, `bsPairs()`, `bsBlocks()`, `drawBilingual()` |
| Translation visible by default, one eye button hides or shows all | done | `#pteye` uses `#ic-eye`, starts pressed (shown), toggles `.pt-hide-tr` on `#ptbody`; hidden mode lets original sentences flow as a paragraph |
| Whole page at once | done | `drawBilingual()` draws the page copy from `pageBlocks()` and fills all sentence pairs; `ptFollow()` redraws on page turns |
| EPUB first | done | band uses the EPUB page copy; PDF pages have no text blocks and show the existing "No text in view" message |
| Audio on the original only | done | read aloud uses the live `#page`; the band is a view, so no translation is spoken |
| Mode switch | done | `Page` / `Bilingual` buttons (`#ptmodepage`, `#ptmodesent`) in the band head; mode saved in prefs as `ptmode` |
| Sentence split rules | done | `bsRanges()`: `. ! ? …`, closing quotes kept; Dr./Mr./p., initials and decimals do not split; ellipsis splits only before capital, digit or quote |
| Inline marks kept | done | each sentence is cut with `Range.cloneContents()`; bold, italic and links stay on their words |
| Cache bump | done | `sw.js` at `cc-shell-v279` |
| Backup before changes | done | `backups/pre-bilingual-sentences-20261223-114036/` |
| Checks | passed | `node --check`, `py_compile`, `check_help.py`, `check_contrast.py`, Node splitter test (7 cases), pandoc rebuild; UI not viewed |

## Batch 191 - Transliteration line in bilingual mode

| Asked for | Status | Where |
|-----------|--------|-------|
| Transliteration line along with the translation | done | `reader.py` `translate()` sends `dt=t` and `dt=rm`, returns `translit`; each sentence pair gets a `.bs-rm` line under the translation |
| Same request, no extra call | done | `js/reader-main.js` `ptOneTr()` uses the existing `POST /api/reader/translate`; server and `crawler.pt.*` cache keep both `text` and `translit` |
| No line when not needed | done | `reader.html` `.bs-rm:empty{display:none}`; empty when Google has no transliteration (Latin target) or it equals the translation |
| Eye button hides both lines | done | `.pt-hide-tr .bs-tr, .pt-hide-tr .bs-rm{display:none}`; checked in the browser |
| Cache bump | done | `sw.js` at `cc-shell-v280` |
| Backup before changes | done | `backups/pre-transliteration-20261223-121201/` |
| Checks | passed | `node --check`, `py_compile`, direct `reader.translate()` test (Hindi translit, Spanish empty), server restart, browser check: 9 Hindi pairs with transliteration, eye toggle works |

## Batch 192 - Vocabulary count in the book heading

| Asked for | Status | Where |
|-----------|--------|-------|
| Show this book's vocabulary count like the master count | done | `reader.html` `#vocabheadcount` in the Vocabulary pane heading; `js/reader-main.js` `renderVocab()` sets `(N)` or empty |
| Cache bump | done | `sw.js` at `cc-shell-v281` |
| Backup before changes | done | `backups/pre-vocab-count-20261223-122550/` |
| Checks | passed | `node --check`, `check_help.py`, `check_contrast.py`, pandoc rebuild, browser check |

## Batch 193 - Readest feature batch 1 (items 50, 53, 54, 56)

| Asked for | Status | Where |
|-----------|--------|-------|
| Readest feature list added as a cost-sorted table | done | `Documentation/PENDING_FEATURES.md` "Readest features to add" table, items 50-72 |
| 50 Underline and squiggly highlight styles | done | `reader.py` `style` on annotations; `reader-main.js` `hlName()` / `hlStyleOf()`; style buttons in `#selbar` and `#annpop`; CSS `-u` and `-s` highlight rules |
| 53 Sleep timer and pause each sentence | done | `reader.html` `#ttssleep`, `#ttspauseevery`; `reader-main.js` timer functions, countdown in the read-aloud bar, per-sentence pause in server and browser engines |
| 54 Sentence and paragraph jumps | done | `reader-main.js` `ttsJump()`, `ttsBounds()`; `Ctrl+]` / `Ctrl+[`, with Shift for a paragraph |
| 56 Custom CSS per book | done | Custom CSS box with Apply / Clear in the Text settings, `prefs.customCss`, `#customcssel`, also mapped in `ptApplyCss()` |
| Cache bump | done | `sw.js` at `cc-shell-v284` |
| Backup before changes | done | `backups/pre-readest-features-20261223-123142/` |
| Checks | passed | `node --check`, `py_compile`, `_clean_ann()` test, browser check of the new controls and styles; Apply/Clear CSS buttons marked `data-reset` after `paintKeys()` repainted them; stale -u/-s highlight keys removed in `applyHighlights()`; server on 8765 restarted (old PID 8032, new PID 20376) so `style` saves |

## Batch 194 - Hide "Not in the contents" (Phase 208)

| Asked for | Status | Where |
|-----------|--------|-------|
| Hide the "Not in the contents" section in Contents | done | `renderToc()` in `js/reader-main.js` no longer adds the `tocmore` heading or the skipped spine chapters |
| Books with no nav and no NCX still get a chapter list | kept | the spine list fallback stays |
| Cache bump and backup | done | `sw.js` at `cc-shell-v285`; backup `backups/pre-hide-notoc-20261223-130329/` |
| Checks | passed | `node --check`, browser check of the Contents panel |

## Batch 195 - Readest batch 2 (items 51, 52)

| Asked for | Status | Where |
|-----------|--------|-------|
| 51 Reading ruler | done | `reader.html` `#rulerbox` / `#rulerband` and CSS (renamed from `#ruler` to avoid the checkbox id); `js/reader-main.js` `placeRuler()` and pointer listener; Text settings switch, thickness and colour (`prefs.ruler`, `rulerThickness`, `rulerColor`) |
| 52 Dialogue highlighting | done | `js/reader-main.js` `wrapDialogue()` and `applyDialogue()`; `reader.html` `html[data-dlg]` rules for quotes, italics and `.cc-dlg` in `#page` and `#ptbody`; Text settings switch and style pick (`prefs.dialogue`, `dialogueStyle`) |
| Cache bump | done | `sw.js` at `cc-shell-v287` (the browser check found the overlay id clash; fixed by renaming the overlay `#rulerbox`) |
| Backup before changes | done | `backups/pre-readest-51-52-20261223-132818/` |
| Checks | passed | `node --check`, `check_help.py`, `check_contrast.py`, pandoc rebuild, browser check of the ruler and dialogue styles |

## Batch 196 - Flashcard icon in the selection bar (Phase 210)

| Asked for | Status | Where |
|-----------|--------|-------|
| Make-flashcard icon matches the Flashcards icon in the side icon rail | done | `js/reader-main.js` `showSelBar()` `data-do="card"` button uses the same two rotated cards and lightning bolt as the `data-tab="cards"` rail tab |
| Cache bump and backup | done | `sw.js` at `cc-shell-v288`; backup `backups/pre-cardicon-20261223-134252/` |
| Checks | passed | `node --check`, browser check of the selection bar icon |

## Batch 197 - Readest batch 3: footnote popup (item 55, Phase 211), user guide and git

| Asked for | Status | Where |
|-----------|--------|-------|
| 55 Footnote popup | done | `reader.html` `#fnpop` / `#fnbody`; `js/reader-main.js` `isFootnoteLink()`, `fnNodeFrom()`, `showFootnote()`, `fnPlace()`, click handler; `reader.py` `data-noteref` |
| Cross-chapter notes | done | `showFootnote()` fetches the chapter and shows only the target element; falls back to the chapter sheet when no element is found |
| Cache bump | done | `sw.js` at `cc-shell-v289`; server restarted for `reader.py` (PID 20376 -> 8820) |
| Backup before changes | done | `backups/pre-footnote-20261223-135653/` |
| Robust user document | done | `Documentation/USER_GUIDE.md` and `USER_GUIDE.html`; in-app Help updated; `README.md`; `CONTRIBUTING.md` for collaborators |
| Checks | passed | `node --check`, `py_compile`, `_Clean` test of `data-noteref`, pandoc rebuild, browser check of the same-chapter and cross-chapter footnote popup |

## Batch 198 - Readest batch 4 (items 57, 58, 59, 60, 61, Phase 212)

| Asked for | Status | Where |
|-----------|--------|-------|
| 57 Auto-save looked-up words with the sentence | done | `js/reader-main.js` `sentenceAt()`, `sentenceFromRange()`, `sentenceFromQuote()`, `lookup(word, sentence)` auto-save, `.ctx` under the meaning; `reader.py` `sentence` in `_clean_vocab`, `add_vocab`, `add_master_vocab`, `add_master_from_book`, `vocab_cards`; `#autosavevocab` switch (`prefs.autoSaveVocab`) |
| 58 Wikipedia / Wiktionary cards and `%WORD%` web searches | done | `server.py` `/api/dict/cards`, `dict_cards()`, `user/dict-cards.json`; `js/reader-main.js` `loadDictCards()`, `webSearchList()`; `#websearches` textarea (`prefs.webSearches`); `#dcards` in the lookup popup; the word in `#dict` is editable and re-looks up on Enter |
| 59 E-ink mode switch | done | `#einkmode` in Theme settings (`prefs.eink`); `html[data-eink="1"]`; `#einkcss` in `reader.html` (no motion or shadows, black on white, grey pictures) |
| 60 Quote QR code and card shapes | done | `vendor/quotecard/qrcode.js` (MIT); `drawQR()` and `#qm-qr` (`prefs.qr`) in `cardmaker.js`; Wide 16:9 in `CARD_FORMATS`, Square 1:1 and Portrait 4:5 labels in `cardengine.js` |
| 61 Reading status | done | `server.py` `status.json`, `load_status()`, `set_status()`, `POST /api/reading {status}`; `index.html` `setStatus()`, Status row in the details panel |
| Cache bump | done | `sw.js` at `cc-shell-v292`; server restarted for `server.py` |
| Backup before changes | done | `backups/pre-dict-20261223-143108/` |
| Checks | passed | `node --check` (reader-main, sw, cardmaker, cardengine, qrcode), `py_compile`, `check_help.py`, `check_contrast.py`, pandoc rebuilds, browser checks of all five features |

## Batch 199 - Command palette (item 64, Phase 213)

| Asked for | Status | Where |
|-----------|--------|-------|
| 64 Command palette | done | `#cmdpal` styles in `reader.html`; `cmdList()`, `cmdBuild()`, `cmdOpen()`, `cmdRender()`, `cmdMove()`, `cmdRun()`, `cmdClose()` and the `Ctrl/Cmd+Shift+P` listener in `js/reader-main.js`; 25 commands (panel tabs, settings panels, tools, toggles) |
| Cache bump | done | `sw.js` at `cc-shell-v293` |
| Backup before changes | done | `backups/pre-palette-20261223-150737/` |
| Checks | passed | `node --check`, pandoc rebuilds, browser check of opening, filtering, running a tab and a setting toggle, and closing |

## Batch 200 - Library fuzzy search (item 65, Phase 214)

| Asked for | Status | Where |
|-----------|--------|-------|
| 65 Library fuzzy search | done | `server.py` `_fuzzy_vocab()`, `_word_distance()` (swapped pair = one edit), `correct_query()`, retry in `do_search()` with `fuzzy` and `corrected` in the answer; `index.html` count line shows `no exact match, showing “…”` |
| Cache bump | done | `sw.js` at `cc-shell-v294`; server restarted for `server.py` |
| Backup before changes | done | `backups/pre-fuzzy-20261223-151555/` |
| Checks | passed | `py_compile`, curl checks of typos and exact words, browser check of the count line |

## Batch 201 - GitHub README and screenshots (Phase 215)

| Asked for | Status | Where |
|-----------|--------|-------|
| Proper README for GitHub that shows the full app | done | `README.md` rewritten: intro, hero image, contents, screenshot sections, grouped features, requirements, quick start, project structure, how it is built, contributing, docs, credits and license |
| Real screenshots for the repo | done | `Documentation/screenshots/git/` - `library.png`, `reader.png`, `lookup.png`, `palette.png`, `quote-card.png` (1440 x 900, headless Chrome, fresh profile) |
| Backup before changes | done | `backups/pre-readme-20261223-154044/` |
| Checks | passed | images reviewed, README image paths checked, git status clean apart from the docs |

## Batch 202 - Screenshot script for the README (Phase 216)

| Asked for | Status | Where |
|-----------|--------|-------|
| Small script in `tools/` that regenerates the README screenshots with headless Chrome | done | `tools/shoot_readme.cjs` (Node 22+, no packages; Chrome/Edge/Brave/Chromium headless on a temp profile; writes the five PNGs to `Documentation/screenshots/git/`; options `--url`, `--chrome`, `--out`) |
| Screenshots refresh after UI changes | done | script ran three times; final run refreshed all five at 1440 x 900, reader shot shows prose with Contents, lookup cards and QR present; reader state unchanged |
| Docs for the script | done | `README.md` (structure row + "Refresh the README screenshots"), `CONTRIBUTING.md`, `BUILD_LOG.md`, `CHECKLIST.md`, both `done by Beam.md` |
| Backup before changes | done | `backups/pre-shotscript-20261223-155506/` |
| Checks | passed | `node --check tools/shoot_readme.cjs`, three script runs, image sizes and two spot-checked views |

## Batch 203 - Covers view and Statistics screenshots (Phase 217)

| Asked for | Status | Where |
|-----------|--------|-------|
| Covers view screenshot | done | `tools/shoot_readme.cjs` clicks `[data-booksview="grid"]` on a fresh library page and saves `covers.png` after the cover images load |
| Statistics screenshot (Status row is in `library.png`) | done | clicks `#statsBtn` and waits for the totals card, then saves `stats.png` |
| Same clean headless setup, no saved-state side effects | done | throwaway profile kept; a new page script blocks non-GET writes to `/api/ui` (`fetch` and `sendBeacon`); saved `library.booksView` was restored to `list` after the earlier run changed it |
| README and docs | done | Covers view and Statistics sections added; "Refresh the README screenshots" lists seven PNGs; `BUILD_LOG.md` Phase 217, `CHECKLIST.md`, both `done by Beam.md` |
| Backup before changes | done | `backups/pre-shotscript2-20261223-160640/` |
| Checks | passed | `node --check`, script run to completion (no warnings), `ui-state.json` `booksView` still `list`, viewed `library.png`, `covers.png`, `stats.png`, all 1440 x 900 |

## Batch 204 - Reading statistics upgrade (item 62, Phase 218)

| Asked for | Status | Where |
|-----------|--------|-------|
| Calendar heatmap | done | `heatmap` in `_record_summary()` (26 weeks, Monday first); `.hom` grid in `renderRecord()` |
| Average daily time | done | average on a day you read and average per day over the last 30 days |
| Reading speed (WPM) | done | reader sends words on each page turned (`recPageWords()`); `wpm` uses only time with a word count |
| Longest streak | done | `longest_streak` from all active days |
| Per-book time, merge and delete | done | reader sends book key and title; `POST /api/reading-record/books` merge / delete; per-book rows with select and buttons |
| Backup first | done | `backups/pre-stats62-20261223-162302/` (code, docs and `user/reading-record.json`) |
| Docs and cache | done | `BUILD_LOG.md` Phase 218, `PENDING_FEATURES.md` row 62 + cache note, `USER_GUIDE.md/.html`, `OVERVIEW.md/.html`, `README.md` + root README, both `done by Beam.md`; `sw.js` `cc-shell-v295`; backup restore check accepts the new fields |
| Checks | passed | py_compile, `node --check`, `check_help.py` (81 keys), `check_contrast.py`, temp-file unit test, HTTP checks (bad op 400, merge, delete), headless 1440 x 900 view of the open menu; real `reading-record.json` restored; reader word count not run live |

## Zettelkasten (Phase 221-222)

| Feature | Status | Notes |
|---|---|---|
| Atomic notes across books | done | id, title, body, tags, links, backlinks, source |
| Side-rail tab | done | svgrepo `z-letter` icon in `currentColor`; opens the side-panel pane |
| Add / edit / delete | done | `+ Zettel`, dialog with theme colours and smaller type; `Esc` closes, `Ctrl + Enter` saves |
| Export | done | Markdown, JSON, CSV |
| Help and docs | done | Help overlay section, README, BUILD_LOG, USER_GUIDE, OVERVIEW, PENDING_FEATURES, done by Beam |
| Cache and backup | done | `cc-shell-v303`; `backups/pre-zettelreview-20261224-100146/` |

## Batch 205 - Reading presets Phase 1 (backend, Phase 223)

| Asked for | Status | Where |
|-----------|--------|-------|
| Explicit category and label fields | done | optional `cat`, `label`, `preset` on annotations in `reader.py`; safe ids, max 32 chars; old marks unchanged |
| Built-in reading presets | done | `READING_PRESETS` in `reader.py`: Standard, Study, Fiction (categories with style, tag and labels) |
| Per-book preset setting | done | `prefs.preset` via `save_prefs`; `book_state()` returns the effective `preset` |
| Export and search fields | done | Category / Label line in Markdown, notes-app, text and HTML exports; ids and resolved names in `all_notes`; library notes search matches names |
| Presets endpoint | done | `GET /api/reader/presets` in `server.py` |
| Reader UI | not changed | Phase 2; no asset changes, cache stays `cc-shell-v303` |
| Backup | done | `backups/pre-reading-labels-p1-20261224-105249/` |
| Checks | passed | `py_compile`; temp-file tests for presets, validation, add/extend/update/clear, prefs, exports and notes search; live endpoint not checked because the running server was not restarted |

## Batch 206 - Reading presets Phase 2 (reader UI, Phase 224)

| Asked for | Status | Where |
|-----------|--------|-------|
| Restart server and check live presets endpoint | done | old PID 18400 stopped; new server PID 6288; `GET /api/reader/presets` returned HTTP 200 with `standard`/`study`/`fiction` |
| Label picker | done | **Label…** menu in `#selbar` when the book preset is Study or Fiction; pick a label to save category, label, colour and style; disabled with hint in Standard |
| Popup edit and clear | done | label badge and `#annlabel` menu in `#annpop`; **No label** or **Clear label** clears `cat`, `label`, `preset`; older saved presets stay editable |
| Marks badge | done | coloured `.lblbadge` with category tag, category name and label name on each labelled mark card in `#annlist` |
| Search and filter | done | Mark search matches quote, note, chapter, category names, label names and ids; `#markfilter` filters one label, other saved presets or **No label** |
| Per-book preset picker | done | `#presetpick` in `#markspane`; saves `prefs.preset`; old highlights keep their saved labels and colours |
| PDF marks | done | `pdfAddHighlight` saves category, label, preset, style and colour too |
| Cache and backup | done | `cc-shell-v303` -> `cc-shell-v304`; `backups/pre-reading-labels-p2-20261224-112547/` |
| Docs and Help | done | Help overlay `#help-marks`, README, USER_GUIDE md/html, OVERVIEW md/html, PENDING_FEATURES, BUILD_LOG, CHECKLIST, both done by Beam files |
| Checks | passed | `node --check` on reader JS and sw.js, `py_compile`, `check_help.py` (81 keys), live endpoint HTTP 200; UI not clicked through in a browser |

## Batch 207 - Reading presets: Memoir preset (Phase 225)

| Asked for | Status | Where |
|-----------|--------|-------|
| A preset for autobiographical books | done | built-in `memoir` preset, **Memoir**, in `READING_PRESETS` in `reader.py`; People (`@`), Turning point (`!`), Feeling (`F`), Lesson (`L`), 16 labels |
| Preset list in UI and hints | done | `/api/reader/presets` carries Memoir; Standard hint and selection-bar title name Study, Fiction or Memoir; Help overlay updated |
| Old highlights | safe | existing saved presets and labels unchanged; Memoir is additive |
| Cache and backup | done | `cc-shell-v304` -> `cc-shell-v305`; `backups/pre-reading-labels-memoir-20261224-115723/` |
| Docs | done | README, USER_GUIDE md/html, OVERVIEW md/html, PENDING_FEATURES, BUILD_LOG, CHECKLIST, both done by Beam files |
| Checks | passed | `py_compile`, `node --check` reader JS and sw.js, `check_help.py` (81 keys), Python preset check, server restarted, live endpoint HTTP 200 with `standard`/`study`/`fiction`/`memoir`, `sw.js` serves `cc-shell-v305` |

## Batch 208 - Reading presets: Technical, Self-Help and Spiritual (Phase 226)

| Asked for | Status | Where |
|-----------|--------|-------|
| Technical preset | done | `technical` in `READING_PRESETS` in `reader.py`: Concept (`C`), Method (`M`), Problem (`?`), Reference (`R`); 16 labels |
| Self-Help preset | done | `selfhelp`: Habit (`H`), Mindset (`M`), Action (`!`), Lesson (`L`); 16 labels |
| Spiritual preset | done | `spiritual`: Teaching (`T`), Practice (`P`), Experience (`E`), Passage (`“`); 16 labels |
| UI hints and Help | done | hints say "a labeled preset"; Help overlay lists all seven presets |
| Old highlights | safe | existing saved presets and labels unchanged; new presets are additive |
| Cache and backup | done | `cc-shell-v305` -> `cc-shell-v306`; `backups/pre-reading-labels-more-presets-20261224-120701/` |
| Docs | done | README, USER_GUIDE md/html, OVERVIEW md/html, PENDING_FEATURES, BUILD_LOG, CHECKLIST, both done by Beam files |
| Checks | passed | `py_compile`, `node --check` reader JS and sw.js, `check_help.py` (81 keys), Python preset check, server restarted, live endpoint HTTP 200 with all seven presets, `sw.js` serves `cc-shell-v306`; UI not clicked through |

## Batch 209 - Reading presets: custom preset editor (Phase 227)

| Asked for | Status | Where |
|-----------|--------|-------|
| Make your own presets | done | **Edit** beside the **Reading preset** menu opens `#preseteditor`; **+ New preset** or **Copy** a built-in; **Edit** and **Delete** custom presets |
| Categories, labels, colours, tags | done | category name, tag (up to 3 characters), style (highlight, underline, squiggly); labels with name and Yellow/Green/Blue/Pink or any custom colour; add and remove categories and labels |
| Save custom presets | done | `reader.py` `user/reading-presets.json`, `GET` / `POST /api/reader/presets`; limits 30 presets, 8 categories, 12 labels; safe ids and colour checks |
| Use everywhere | done | preset menu, selection-bar **Label…**, popup label menu, badge list, search, **All labels** filter; exports and notes search resolve custom names |
| Old highlights | safe | old highlights unchanged; deleting a custom preset keeps highlight words and colour, label names fall back to raw ids |
| Cache and backup | done | `cc-shell-v306` -> `cc-shell-v307`; `backups/pre-reading-custom-presets-20261224-122832/` |
| Docs and Help | done | Help overlay `#help-marks`, README, USER_GUIDE md/html, OVERVIEW md/html, PENDING_FEATURES, BUILD_LOG, CHECKLIST, both done by Beam files |
| Checks | passed | `py_compile`, `node --check` reader JS and sw.js, `check_help.py` (81 keys), Python temp-file preset test, server restarted, live GET/POST `/api/reader/presets`, `sw.js` serves `cc-shell-v307`; UI not clicked through in a browser |

## Batch 210 - Feature file, overview, changelog and standing docs rule (Phase 228)

| Asked for | Status | Where |
|-----------|--------|-------|
| Update the feature file | done | `Documentation/features.txt` appended with the custom reading preset editor (done, Phase 227) |
| Update the overview file | done | `Documentation/OVERVIEW.md` updated (date, at-a-glance, file tree) and `OVERVIEW.html` rebuilt with pandoc |
| Create a changelog file | done | new `Documentation/CHANGELOG.md` with dated entries, newest first; full history stays in `BUILD_LOG.md` |
| Remember after every feature | done | rule added to `CONTRIBUTING.md`, `Documentation/MASTER_PROMPT.md` and new `AGENTS.md` |
| Backup and checks | done | `backups/pre-docs-rule-20261224-124703/`; pandoc rebuild and `check_help.py` passed; cache stays `cc-shell-v307` |

## Batch 211 - library stays open on launch (Phase 229)

| Asked for | Status | Where |
|-----------|--------|-------|
| Main library window opens too | done | `index.html` `boot()` opens the waiting Moon+ book with `window.open(url, "_blank")` and does not replace the library page; the library keeps loading |
| Book still opens at its place | done | the book opens at `/reader?key=...`, so the saved place and marks load as before |
| If the browser blocks the new window | done | a theme-coloured bar under the header (`#lastbookbar`) shows a link `#lastbooklink` to the book and a close button `#lastbookhide` |
| Cache and backup | done | `sw.js` `cc-shell-v307` -> `cc-shell-v308`; `backups/pre-open-library-20261224-130952/` |
| Docs | done | `features.txt`, `CHANGELOG.md`, `OVERVIEW.md`/`.html`, `USER_GUIDE.md`/`.html`, `README.md`, `BUILD_LOG.md`, `CHECKLIST.md`, both `done by Beam.md` files |
| Checks | passed | inline library script and `sw.js` pass `node --check`; `check_help.py` passed; live `sw.js` serves `cc-shell-v308`; startup with a waiting book not tried in a browser, bar not viewed |

## Batch 212 - edit built-in reading presets (Phase 230)

| Asked for | Status | Where |
|-----------|--------|-------|
| Edit categories and labels of existing presets | done | built-in presets (Study, Fiction, Memoir, Technical, Self-Help, Spiritual) have an **Edit** button in the preset editor; Standard stays plain |
| Saved as an override | done | `reader.py` `_clean_custom_presets()` accepts a built-in id as an override (`override: true`) in `user/reading-presets.json`; `reading_presets()` puts it in the built-in's place; `_preset_for()` resolves label names through it |
| Restore the original | done | **Delete** on an edited built-in in **Your presets** removes the override and restores the built-in default |
| UI | done | `js/reader-main.js` built-in rows have **Edit**; edited built-ins show under **Your presets** as "edited built-in"; `reader.html` Help overlay updated |
| Cache and backup | done | `sw.js` `cc-shell-v308` -> `cc-shell-v309`; `backups/pre-edit-builtin-presets-20261224-132955/` |
| Docs | done | `features.txt`, `CHANGELOG.md`, `OVERVIEW.md`/`.html`, `USER_GUIDE.md`/`.html`, `README.md`, `BUILD_LOG.md`, `PENDING_FEATURES.md`, both `done by Beam.md` files |
| Checks | passed | `py_compile`, temp-file Python override test, `node --check`, `check_help.py`; editor dialog not clicked through in a browser |

## Batch 213 - optional Spines view in the library (Phase 231)

| Asked for | Status | Where |
|-----------|--------|-------|
| Optional Spines view | done | fourth view button **▥ Spines** (`data-booksview="spines"`) in the library view switch; default stays List |
| Spine look | done | `spineHTML()` draws a spine per book: width, height and colour from a key hash, title and author top to bottom, progress bar at the foot, theme-coloured shelf plank under each row (`#rows.view-spines` CSS) |
| Works with the library | done | click selects, double-click opens, keyboard and mark-all-unread include `.spinecard`; search, filters, sorting, shelf views and paging unchanged |
| View remembered | done | `crawlerBooksView` and `/api/ui` `booksView` accept `spines` |
| Help overlay | done | `index.html` Book views block lists List, Covers, Mosaic and Spines |
| Cache and backup | done | `cc-shell-v309` -> `cc-shell-v310`; full zip `backups/pre-spines-view-20261224-1423.zip` and file copies `backups/pre-spines-view-20261224-1430/` |
| Docs | done | `features.txt`, `CHANGELOG.md`, `OVERVIEW.md`/`.html`, `USER_GUIDE.md`/`.html`, `README.md`, `BUILD_LOG.md`, `PENDING_FEATURES.md`, both `done by Beam.md` files |
| Browser check of preset editing | passed | edited built-in **Study** in place in `/reader` (label renamed); saved override (`study`, `override: true`) appeared as "edited built-in"; presets file restored afterwards |
| Checks | passed | inline library script and `sw.js` `node --check`, `check_help.py`, pandoc rebuild of `OVERVIEW.html` and `USER_GUIDE.html` |
| Browser check of Spines view | passed | 46 spines drawn in two rows on the shelf, clicked a spine selects it and opens details, reload keeps Spines; view set back to the saved Covers view afterwards; seen in a screenshot |

## Batch 214 - Thought category; remove in-place edit of built-in presets (Phase 232)

| Item | Status | Notes |
|---|---|---|
| Remove in-place edit of built-ins | done | `reader.py` override logic reverted; built-ins no longer editable; only custom presets editable/deletable |
| Thought category | done | added to Fiction, Memoir, Self-Help presets with Holistic, Practical, Critical, Analytical, Creative, Convergent |
| Preset editor UI | done | no Edit button on built-ins; only Copy; no "edited built-in" label; simple delete confirm |
| Cache bump | done | `cc-shell-v310` -> `cc-shell-v311` |
| Backup | done | `backups/pre-remove-preset-edit-20261224/` |
| Checks | passed | `py_compile`, `node --check sw.js`, `node --check js/reader-main.js`, temp Python preset check |
