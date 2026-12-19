# Calibre Crawler — Application Overview

> Last updated: 2026-12-19

## What Calibre Crawler is

**Calibre Crawler is your own reading room for a Calibre library.** It
turns the books already on your computer into a fast, quiet place to
search, open and read — without opening Calibre itself and without an
internet connection.

It runs as one small Python program on your computer and opens in the
browser. It has two parts:

1.  **Library** — search and browse every book in one or more Calibre
    libraries, see covers and full details, and keep shelves, saved
    searches and a reading list.
2.  **Reader** — open a book and read it with your own typography,
    themes, highlights, notes, flashcards, vocabulary, focus mode,
    read-aloud, a speed reader and a real PDF page view.

Everything stays on your machine. There is no account, no cloud service
and no telemetry. The Calibre libraries are read-only, and the app writes
only its own state and copies of files you open from outside the
libraries.

### At a glance

- **Search first.** Faceted search and a small query language find a book
  by title, author, series, tag, publisher, language, format or date.
  Saved searches and recent queries bring a query back in one click.
- **Read without leaving.** EPUB, MOBI, AZW3 and PDF open where you found
  them, with position, marks and study material kept with the book.
- **Make it yours.** Page layout, fonts, reading themes, page textures,
  page turns, eye protection, focus mode and profiles fit the reader.
- **Study while you read.** Highlights, notes, flashcards, vocabulary,
  summaries, translation, dictionary lookup and export are built in.
- **Offline and durable.** The app installs as a PWA, works without a
  network, keeps state in plain JSON and asks before an update reloads
  the page.
- **Easy to reach.** Keyboard shortcuts for almost everything, a Help
  overlay for each area, skip links and visible focus outlines.

## Why it exists

Calibre is an excellent librarian but a heavy reading application. The
goals here are:

- **Search first.** Faceted search across title, author, series, tags,
  publisher, language, format and dates, with a query syntax for
  narrowing quickly.
- **Read without leaving.** EPUB, MOBI, AZW3 and PDF books open in the
  same place they were found, with reading position, marks and study
  material kept with the book.
- **Own the reading experience.** Page layout, typography, eye
  protection, focus mode, page turns, folds and themes are ours to
  shape, not a plugin’s.
- **Local and durable.** State lives in plain JSON next to the app; the
  database files are never modified.
- **Zero-install dependencies.** Python 3 standard library only, with
  PDF.js vendored for page rendering.

## The two surfaces

### Library (`/`)

- **Multi-library browsing.** Every Calibre `metadata.db` under the
  configured roots is discovered and can be selected individually or
  searched together (“All libraries”).
- **Faceted search.** Filter chips for authors, series, tags,
  publishers, languages, formats and publish/added dates; free-text
  search with fields (`title:`, `author:`, `tag:`, `series:`,
  `pub:1960-1980`, …), `+`/`-` requirements, quoted phrases and `OR`.
- **Saved searches and recent queries.** Named queries reappear as
  one-click chips. The Saved menu also lists the last eight queries you
  ran (`crawlerRecentQueries`); click one to run it again, remove it, or
  press **Clear** to empty the list.
- **Book grid and detail panel.** Covers, format badges, series and tag
  chips; the detail panel shows the full metadata record, identifiers,
  description, formats and actions. The description keeps Calibre's own
  formatting — paragraphs, separator rules, lists, emphasis and links open in
  their own tab — with scripts, inline styling and images stripped out first.
  The panel is resizable.
- **Reading list.** A “Reading” view collects books in progress with
  their percentage — the same number the reader prints, saved when the page
  moves — and resumes them.
- **Open a book from disk.** EPUB/MOBI/AZW3/PDF files outside the
  library can be opened directly; a copy is kept in the reader cache and
  given an `ext:` key so marks and progress still work.
- **More menu.** Library management, review and statistics views;
  rescan; settings for which external viewer/editor opens each format.
- **Sorting and persistence.** Sort by title, author, published, added,
  series, rating, last read or size. Each sort opens in its own direction —
  date added, published, size, last read and rating newest/largest first (↓),
  title, author and series A→Z — and choosing a sort resets the arrow to it,
  so "date added" can never quietly mean oldest first. The row's date column
  follows the sort — the date added while sorted by it, the published year
  otherwise — and books added in the same batch keep Calibre's insertion order,
  so the last book added is the first row. A sort, or a flip of the arrow,
  rebuilds the list from the top: paging only ever extends the list already
  on the page, so the first row is always the book the sort put there. The
  list arrives 80 books at a time and adds the next page as you reach the
  bottom. The same order holds when several
  libraries are shown together, and a stored add date in the future (Calibre's
  9999 no-date marker) is replaced by the book folder's own date, so those
  books stay where they were added. The row's right-hand column always shows
  the value being sorted by — date added, size, rating or last read, and the
  published year otherwise — and records with no usable published date sort
  last. The arrow still
  flips any of them, and a first visit opens on date added, newest first; the chosen
  library, sort and filters then survive a reload. The library saves its last state per user through
  `POST /api/ui` (`user/ui-state.json`): the query, every facet, the dates,
  sort and order, the collapsed facets, the folded strips and Freeze, and the
  app theme. On a plain reload `GET /api/ui` puts that state back before the
  first search, so the library opens where it was left; a URL with its own
  search still wins over the saved filters.
- **67 app themes, also available in the reader.** A searchable theme
  gallery in the header (and in the reader’s Theme panel): four
  signature themes (Light, Dark, Hitech, Hitech Night) plus light and
  dark palettes ported from the reference reader project. The gallery
  groups themes into Classic / Light / Dark with three filter buttons;
  the current theme’s group is shown first, and the list filters by name
  as you type. Each theme fills the whole library token set (panels,
  borders, header, chips, badges, scrollbars, overlays). Every foreground
  in every theme is checked against the surfaces it is drawn on to meet
  WCAG 4.5:1, so body, muted, dim, link, button, chip, badge and error
  text stay readable in both the library and the reader. `tools/check_contrast.py`
  checks every pair in every theme and fails if any falls under the target.
  The choice is stored in `localStorage` under `crawlerTheme` and saved per user
  through `/api/ui`. A theme maker in the same menu starts from any built-in




  theme and groups the colors by the part of the app they paint: Page, Top




  bar, Main toolbar, Aside, Listing, Book information, Shelves, Footer,




  Buttons and borders, and Highlight and links. Each part sets its own




  background, text and muted text color, so a region can differ from the




  page. A part with no color of its own copies the token that painted it




  before, so the built-in themes do not change. The maker also sets the app




  and heading fonts, previews the result live, and saves it under Custom in




  `crawlerCustomThemes` and the library section of `/api/ui`. The reader keeps its own app theme
  (`crawlerReaderTheme`, the reader section of `/api/ui`), so choosing a theme
  on one page never repaints the other. The reader has its own maker in the
  Theme panel: **New theme…** opens the same kind of card list for the parts
  of the reading page — Reading page, Top bar, Side panel, Status bar,
  Buttons and borders, Highlight and links. It previews live and saves under
  **My themes** in `crawlerReaderCustomThemes` and the reader section of
  `/api/ui`. A saved reader theme is picked beside the Light / Sepia / Dark
  choice; the page colour overrides still win over it. The reader's UI theme
  menu also lists the themes you made in the library, under **Custom**. A
  library theme's Aside and Footer colours paint the background and the
  text of the reader's side panel and status bar too; a saved reader theme
  still wins on those two parts. The maker's **Export .mrthemes** button
  downloads the current theme as a Moon+ Reader theme file (zip with
  `theme_<Name>.xml`), so the same colours can be imported in Moon+ Reader.
  In the reader theme maker a live contrast report checks the eight
  text/background pairs against WCAG 4.5:1 and asks before saving a theme
  with low contrast.
- **Continue reading shelf.** The books you have open in the reader sit in
  a strip above the grid with their cover, author, progress bar and chapter,
  newest first; each card opens the reader where you left off.
- **Favorites and To be read.** Two shelves above the grid keep the books
  you mark with ★ or TBR on any row, or from the details panel. Each shelf
  draws its own cards and a ✕ takes a book back out; the keys live in
  `shelves.json` beside the app, never in Calibre's metadata. Each strip
  (Favorites, To be read and Continue reading) folds from its caret. The count
  now reads as `Favorites (12)` rather than a bare number. **☰ List / ▦ Cards**
  switches between the cover cards and a compact scrollable list. **Freeze**
  pins the whole area to the top of the list so the books scroll underneath it.
  The main library page shows only the first three entries per shelf plus a
  "See all N →" link (or a shelf category in the sidebar) switches the sidebar
  to three shelf categories and renders that shelf's books as library rows in
  place, with a “← Back to library” button. The Continue reading strip now
  sizes itself to the viewport: it shows as many cards as fit (at least one)
  and keeps a trailing “See all N →” tile whenever there are more books than
  fit, re-rendering on resize. The reading pill's pressed state is preserved
  when entering and leaving an inline shelf view. The panel has square corners,
  frozen or not. The
  whole area inverts the app theme — a dark theme's light colour is the panel
  background with its dark colour as text, and a light theme's dark colour is
  the background — so the shelves stand apart from the page in every theme.
- **Marks and notes search.** The More menu has a Notes view that searches
  the quotes and notes written in every book at once and links each hit to
  its book (the server resolves titles across libraries).
- **Your data backup.** Settings → Your data → **Export .zip** downloads one
  archive of reader state, library/reader page state, reading record, shelves,
  saved searches, unread marks and theme images. **Import .zip…** restores it
  and first copies the replaced files to `backups/user-import-<stamp>/`.
- **Reading record.** The 📊 button in the header shows minutes read and pages
  turned today, the all-time totals, the current daily streak and the last
  seven days (kept in `user/reading-record.json`).
- **Offline app shell and update prompt.** Installable PWA with a service
  worker and an offline fallback page; the library and reader load without
  a network. A new service worker waits instead of taking over at once.
  When an update is ready, both pages show a dismissable “A new version is
  ready — Reload” prompt, and **Reload** switches to the new version.

### Reader (`/reader`)

The reader is a separate page keyed by a book key (`<lib>:<id>` for
library books, `ext:<encoded path>` for external files).

**Formats and engines**

- **EPUB** — unpacked from the zip, OPF spine parsed into chapters, the
  book’s own navigation document (EPUB 3 nav, then NCX) becomes the
  Contents panel.
- **MOBI / AZW3** — unpacked with a stdlib reimplementation of Calibre’s
  `mobimeta` extraction, then split into chapters.
- **PDF** — two modes:
  - **Page view (default).** PDF.js renders real pages with an
    Acrobat-style bar: previous/next, page number, Fit page / Fit width
    / Actual size, 50–400 % zoom, single / facing / continuous layouts,
    rotate, Copy, a Snapshot menu and a “Reflow text” switch. Continuous
    mode renders only the pages near the viewport. A real text layer
    supports selection, copy, dictionary lookup and highlights anchored
    to page rectangles. Scanned PDFs display correctly and can be
    captured as snapshots.
  - **Reflow text.** The original text-extraction reader: per-page
    chapters, full typography controls and the same marks/notes/cards
    tooling, for PDFs whose text can be extracted cleanly.
- **Password-protected PDFs** ask for the password when they open in the
  page view, retry after a wrong password, and stop if the prompt is
  dismissed.

**Opening a multi-format book.** When a book has more than one format,
the reader’s format chip menu offers “Read here”, which opens the chosen
format in the reader and skips the format prompt (PDF passes `bfmt=PDF`;
EPUB passes its format).

**Reading experience**

- **Layouts:** paged or continuous flow, one to three columns, measure
  and padding controls, click zones on the left/right edge to turn
  pages.
- **Typography:** font family (including Bookerly, Literata,
  Merriweather, Garamond, Libre Caslon and others), size slider, line
  spacing, paragraph spacing, first-line indent, hyphenation, alignment.
- **Page turns:** Apple-style curl, Google-style flip, slide, fade or
  none.
- **Reader feels:** Classic, Play Books, iBooks, Paper (e-ink) and
  E-ink (Kindle) — the last uses the Design.md e-ink palette
  (#FDFBF7 paper, #1A1A1A ink), a narrow measure, flat page and grey
  pictures.
- **Reading themes:** light, sepia and dark page treatments inside the
  book, independent of the library’s app theme. The Theme panel also has
  optional **Background colour** and **Text colour** pickers that override
  the theme’s paper and ink per book, with a Reset button.
- **Page backgrounds:** paper, linen, grain, leather or fibre textures,
  or a custom image. The texture is blended with the reading page colour
  (Overlay by default, with Multiply, Soft light, Screen, Luminosity and
  Normal available), so a chosen Background colour stays visible through
  it. Custom textures preview every image already saved in `theme-images`,
  and clicking a thumbnail selects it; the small × on a thumbnail deletes
  that saved image (and clears the background if it was in use). A custom image chosen from anywhere on disk is copied into
  `user/theme-images/` so the theme keeps working if the original is
  moved or deleted.
- **Image fitting:** large book images and cover pages scale down or up to
  fit the reading column and available height without distortion.
- **Eye protection:** adjustable blue-light filter with an optional
  follow-time-of-day mode.
- **Focus mode:** hides the chrome and dims everything except the
  passage in the middle of the screen. The unit can be a paragraph,
  sentence, line or word. When the unit is “word”, the highlighted chunk
  grows up to the chosen word count (1–10) but never crosses a sentence
  boundary (`.`, `!`, `?`), so a short sentence lights up whole and the
  next chunk starts at the next sentence. The word count can be changed
  live, both from Settings and from the floating “Words: N” button
  (bottom-left in focus mode) or with Ctrl+↑/Ctrl+↓. Focus mode starts
  paused and waits for Space. Auto-read advances at a calibrated
  words-per-minute pace, spending time proportional to the words
  actually lit; Shift+↑/Shift+↓ adjust the WPM by 5. Shift+Space or the
  floating Pause button pauses/resumes focus reading without leaving
  focus mode. Selecting text in normal mode and then pressing `F` starts
  focus mode from that passage. Exiting focus mode marks the exact text
  you were reading in red (`#CC0000`); the mark survives a reload and is
  cleared as soon as focus reading starts again. `F` or `Esc` exits. A `?` button opens a
  Help overlay listing every shortcut.
- **Progress and place:** chapter progress against the whole book, a
  status bar, resume-at-last-position, and rabbit-ear folds that mark a
  page and scroll offset in the chosen colour. The Go button in the Folds
  panel opens a fold and blinks its words in that fold's own colour.
- **Search inside the book** from one toolbar button that opens a search
  panel: Contains / Whole words / Regex / Nearby words, case sensitivity,
  accent handling, scope over the whole book or the current chapter, and
  a return-to-position link. Every occurrence is listed under its chapter
  with a preview and the searched phrase highlighted and bold; choosing a
  preview opens that chapter at the match. The side panel keeps a grouped
  chapter summary, plus a Contents panel and a cover thumbnail. A toolbar
  button hides or restores the side panel, Page layout can place it on the
  left or right (with the tab rail and panel text mirrored on the right),
  and edge-hover reopening can be turned off so a hidden panel stays hidden.
  The bookmark fold stays on the page's own corner in front of the panel.
- **Profiles:** the profile button in the reader header saves the current
  reader settings as a named bundle. Apply a saved profile to change the
  look at once, or delete a profile you no longer need. Profiles are kept
  in `crawlerProfiles` and the reader section of `/api/ui`.
- **Accessibility:** both pages have a skip link and a visible focus
  outline, toasts announce their text to screen readers, the reader
  header selects carry labels, and the reader overlays are marked as
  modal dialogs.
- **Per-book memory:** each book keeps its own app theme, page theme, font
  and size, spacing, margins, columns, background image/texture and blend,
  colour overlay, warmth, folds and focus-reading settings, along with its
  last position, highlights, notes, vocabulary, cards and progress. A new
  book starts from the browser-wide look.
- **Read aloud:** the speaker button opens a menu with the engine, voice and
  speed, and a cassette bar appears while reading. Engines: Edge TTS (online,
  free), Kokoro (local, free), Azure TTS (needs a key), Piper (local, fast,
  free) and the browser voice. Each engine loads its voice list live (Kokoro
  54 voices, Edge 310, Piper 159, Azure when a key is set, or the browser
  voices). Speed runs from 0.5× to 2×. Reading starts at the first word in
  view; click a word to start there or to jump while reading. The spoken word
  is highlighted and follows the page (a page turn in paged layout, a scroll
  in continuous layout). Space pauses from the bar. The speed can change while
  reading: server audio changes its playback rate at once, and the browser
  voice starts again from the current word. `[` and `]` change the speed by
  0.05×. The browser voice needs nothing extra; the server engines need the
  optional packages from `install-tts.bat`. Plus an RSVP speed-reader overlay.

**Study and sharing tools**

- Highlights in four colours with notes; a marks list that jumps back
  and exports to Markdown, HTML or text. A search box over the Marks panel
  filters highlights and book notes as you type.
- Book notes.
- A summary notebook per book: paste one summary per chapter from another
  AI chat, keep a short whole-book summary, and download all of it as one
  Markdown file. A second summary for a chapter asks first, then replaces
  the old text. The `Summary` button on a library book row or details panel
  opens the notebook on its own, even for a book the reader cannot open.
  Markdown and HTML tags in a pasted summary show as formatting, in the
  reader's side panel and on the notebook page, and the notebook downloads
  as Markdown or HTML, or opens as a web page. A delete asks first, so a
  wrong click keeps the pasted text. A search box finds a chapter by its name
  or by a word in its summary, and a result opens that chapter in the
  reader.
- Translate the page in view: one button in the reader covers the reading
  pane with the translation, and a switch returns to the original text.
  The page keeps its paragraphs, headings, lists and its own type and
  spacing, because each block carries the page's styles, and every text,
  spacing or page-layout setting shows in the translation as well, and the
  translation keeps the page's columns, one to three pages abreast. The same
  keys, wheel and edge clicks turn the page, and the new page is translated
  too. A selection in the translation opens the same bar, and a highlight
  or a note goes to the book's words at the same place in the paragraph.
  A highlight blinks its words, in its own colour, when the reader opens
  it from the Highlights panel or clicks the words. The band has no extra Google button. Google Translate does the work,
  and only the text on screen is sent.
- Flashcards with a study mode and Anki / CSV / JSON export. A card made
  from a selection starts with the selection as the answer, and two buttons
  in the dialog put it on the front instead. Each card has a checkbox, with
  **Select all** and **Delete selected** above the list, so several cards
  can be removed at once.
- Word lookup and translation with a separate vocabulary builder and a
  master vocabulary view. Its panel buttons and export links share one
  height, and the long master heading keeps its two buttons on a second
  row. The vocabulary list has the same checkboxes, **Select all** and
  **Delete selected** bulk actions as the flashcards.
- Keyboard actions for a selection: `H` highlights it, `Shift+N` highlights
  and notes it, `C` makes a card, `D` looks the word up — the same buttons as
  the selection bar, so there is one implementation of each.
- Dictionary lookups go through the server, which caches every answer in
  `user/dict-cache.json`: the first lookup of a word is the only one that
  leaves the machine, and repeat lookups work offline.
- Speed reader pace is stored per book, and the dwell time follows the words:
  a word met for the first time in a chapter is held longer than one the text
  repeats. A bundled English word-frequency list gives common words less
  time and rare words more. The speed reader also resumes at the saved word
  index in each chapter, and **Restart** clears that place.
- Quote maker for turning a selection into a shareable image.
- PDF snapshots: a dragged region, the current page or the selected
  passage is composited to a PNG on the clipboard.
- Per-book export of every mark and card.

## Architecture

    server.py          HTTP server, routing, Calibre DB queries, reader APIs,
                       static files, PDF byte ranges, PWA endpoints
    reader.py          EPUB/MOBI/AZW3/PDF extraction, chapter model, reader state
    moon_import.py     Moon+ Reader .an/.po import and write-back
    tts_reader.py      Read aloud engines: Edge, Kokoro, Azure, Piper, browser
    index.html         library UI (all CSS and JS inline)
    reader.html        reader UI and CSS; its script is js/reader-main.js
    js/reader-main.js  the reader's logic, served as one file (tools/split_reader.py)
    js/english-frequency.js  common English words in frequency order, used
                       by the speed reader timing
    user/              user data (created on first run)
    user/reader-state.json  per-book annotations, notes, cards, vocabulary,
                       position, progress and reader preferences; an older
                       root reader-state.json is copied in and kept as backup
    user/theme-images/ copies of custom theme background images
    user/reading-record.json  daily minutes read and pages turned (for the
                       reading record and streak)
    .reader-cache/     copies of externally opened files (uploads/)
    vendor/pdfjs/      vendored PDF.js 4.10.38 (worker, cMaps, standard fonts)
    config.json        roots, libraries, active library, external viewers, port
    CC.bat, install.bat, Moon-Sync.bat, install-tts.bat, run.sh
                       launchers and setup (Windows batch files, Linux script)
    Documentation/     build log, roadmap, checklist, master prompt, publishing
                       guide (PUBLISHING.md), screenshots/ (store pictures)
                       and this file

- **One process, loopback only.** The server binds `127.0.0.1` (port 8765
  by default) and, when that port is busy, walks upward to the first free one
  so the app still starts. It refuses to share a port with another instance
  and is not designed to be exposed to a network.
- **Read-only libraries.** `metadata.db` is opened read-only and book
  folders are never written. Reader state and copied theme images live in
  `user/`; state is written with a temp-file replace so a crash cannot
  leave half a JSON file.
- **Borrowed book files.** The reader closes its handle when the page
  goes away so Calibre can still edit a book that was just read.
- **Plain HTTP API.** JSON endpoints under `/api/` for search, facets,
  library state, settings, reader manifests/chapters/assets,
  annotations, notes, cards, vocabulary, positions, preferences,
  uploads, translation, MoonReader import/export and exports. PDF files
  are served through a byte-range endpoint so PDF.js can stream them.
- **No framework, no build step.** The two HTML files carry their own CSS;
  the reader's JavaScript is one served file (`js/reader-main.js`) split out
  of the page by `tools/split_reader.py`. The vendored PDF.js is the only
  bundled third-party runtime. The optional server Read aloud engines use pip
  packages (edge-tts, piper-tts, kokoro-onnx) when they are installed.
- **Theme and accessibility checks.** `tools/check_contrast.py` checks
  every text colour pair in every built-in library and reader theme, and
  the reader theme maker shows the same check live. Skip links, focus
  outlines, status toasts, select labels and dialog roles cover the
  keyboard and screen-reader path.
- **Checks.** `tools/check_help.py` turns every key printed in both Help
  panels into a synthetic keydown and runs it through the app's own handlers
  (`tools/check_keys.js`, against a small fake DOM), so a listed key that has
  stopped working fails the check. It also probes the served pages
  (`--http`), and `tools/backup_snapshot.py` writes a timestamped zip of the
  whole app.

## Running it

``` bash
cd calibre-crawler
python server.py
```

Then open the URL it prints (port 8765 when free, otherwise the first free
port above it). Configure the Calibre roots and
libraries in `config.json` (or through the app’s library settings) and
rescan. On Windows, `CC.bat` / `install.bat` wrap the same commands; on Linux
`./run.sh` does, and `./run.sh --install-menu` adds the app to the application
menu (`python3 install.py` installs it into `~/.local/share` that way). The
port can also be set in `config.json`. For the server Read aloud engines on
Windows, run `install-tts.bat` once (installs `edge-tts` and `piper-tts`); on
Linux run `pip install edge-tts piper-tts`. The browser voice needs no
package. Kokoro needs `kokoro-onnx` and its model files in `user/kokoro/`;
Azure needs your key and region in `config.json`.

## Keyboard quick reference

Every shortcut is also listed in the app itself: the library's `?` Help menu
holds the search syntax and the library keys, and in the reader `?` (or the
header `?` button) opens a section-wise Help overlay: a left section list
beside notes on every feature, how to open it, and the shortcut table for
that feature (reading, selection, text and light, focus mode, find, PDF page
view, speed reader, flashcards and vocabulary).
The reader's letter keys and its size, theme and help keys can be rebound in
Settings → Keyboard, with several combinations per action; the arrows, Space,
Page Up/Down, Home and End are fixed.

### Library (`/`)

| Key | Action |
|----|----|
| `/` or `Ctrl/Cmd + K` | Focus the search box |
| `↓` / `j` | Next book |
| `↑` / `k` | Previous book |
| `Enter` | Open the selected book |
| `E` | Edit the selected book |
| `F` | Show the selected book's folder |
| `Esc` | Clear the selection, or close the open menu or dialog |

### Reader (`/reader`)

| Key | Action |
|----|----|
| `←` / `→`, `PageUp` / `PageDown` | Turn the page |
| `↑` / `↓` | Previous / next chapter (one-chapter book or PDF page view: previous / next page) |
| `Home` / `End` | First / last chapter (PDF page view: first / last page) |
| `Space` | Next page (when no text is selected) |
| `A` | Toggle auto-scroll |
| `L` | Toggle listen (text-to-speech) |
| `[` / `]` | Read aloud slower / faster by 0.05× (rebindable; in focus mode these change the auto-read pace) |
| `S` | Show / hide the side panel |
| `F` | Toggle focus mode (select text first to start from that passage) |
| `Esc` | Close the open panel or dialog, stop auto-read or listening, or leave focus mode |
| `?` | Open / close the Help overlay |
| `Shift+=` / `Shift+-` | Larger / smaller text (rebindable) |
| `Shift+D` | Dark / light reading theme (rebindable) |
| `Ctrl/Cmd + F` | The browser's own find, for the whole page |

### Selection (reader, with text selected)

| Key | Action |
|----|----|
| `H` | Highlight the selected passage |
| `Shift+N` | Highlight it and write a note |
| `C` | Make a flashcard from it |
| `D` | Look the selected word up |

### Focus mode

| Key | Action |
|----|----|
| `Space` or `Shift+Space` | Pause / resume reading |
| `N` / `P` | Next / previous focus unit |
| Arrows, `PageUp` / `PageDown` | Step one focus unit |
| `U` | Cycle focus unit (paragraph → sentence → line → word) |
| `B` | Add a fold at the current passage |
| `[` / `]` | Slower / faster auto-read (switches auto-read on) |
| `Shift+↑` / `Shift+↓` | Auto-read WPM +5 / −5 |
| `Ctrl+↑` / `Ctrl+↓` | Words grouped (1–10) |
| `Esc` or `F` | Leave focus mode |

### Find, PDF, speed reader and study cards

| Where | Key | Action |
|----|----|----|
| Find in book | `Enter` / `Shift+Enter` | Next / previous match |
| Find in book | `Esc` | Clear the query |
| PDF page view | `Ctrl +` / `Ctrl -` / `Ctrl 0` | Zoom in / out / fit page |
| PDF page view | `Home` / `End` | First / last page |
| PDF page view | `Enter` in the page box | Jump to that page |
| Spritz / Swift | `Space` | Play / pause |
| Spritz / Swift | `↑` / `↓` | Speed up / down by 25 wpm |
| Flashcards and vocabulary | `Space` or `Enter` | Flip the card |
| Flashcards and vocabulary | `←` / `→` | Previous / next card (Page Up / Page Down too) |
| Vocabulary | `1`/`A`, `2`/`H`, `3`/`G` | Grade Again / Hard / Good |
| Any overlay | `Esc` | Close it |

## Current limits

- Calibre must own the library folders; the app only reads them. Books
  with DRM cannot be opened.
- Comic archives and other formats not listed above open in the external
  viewer configured in settings.
- There is no account system or cloud sync. Everything is local;
  MoonReader progress and notes can be imported/exported as files.
- Scanned PDF pages have no text to highlight; they can still be viewed,
  paged and captured.
- Reader state is not encrypted; it is ordinary JSON on the local disk.
