# Calibre Crawler — User Guide

This guide teaches you how to use Calibre Crawler. It starts with opening the
app and moves through the library, the reader, study tools, read aloud and the
settings. Each section tells you where a control is and what it does.

Calibre Crawler is a local search and study reader for your Calibre libraries.
It runs on your own computer. It has no account, no cloud service and no
telemetry. It reads EPUB, MOBI, AZW3 and PDF books. It never changes your
Calibre database. Calibre Crawler is free to use and share. It has no paid
version.

---

## 1. Install and start

### What you need

- Python 3 (the app uses only the Python standard library).
- A modern Chromium-based browser (Chrome, Edge or Brave) for the best
  results.
- An optional Calibre library. You can also open single book files from disk.

### Start the app

1. Open a terminal in the `calibre-crawler` folder.
2. Run `python server.py`.
   On Windows you can double-click `CC.bat` instead.
   On Linux run `./run.sh`.
3. Open the URL the server prints, normally `http://127.0.0.1:8765`.
4. On the first run, open library settings and add the folder that holds your
   Calibre libraries. Press **Rescan**.

The port can be changed in `config.json` or with `--port`.

### Optional: read aloud engines on the server

The browser voice works with no extra package. To use Edge TTS or Piper on the
server, run `install-tts.bat` once on Windows, or `pip install edge-tts
piper-tts` on Linux. Azure TTS needs your own key in `config.json`.

### Optional: HTTPS

Start with `python server.py --https` (or set `"https": true` in
`config.json`) to use a self-made certificate. The first visit shows a
browser warning: trust the certificate to continue. Plain HTTP stays the
default and listens on localhost only.

### Optional: install as an app (PWA)

Use the browser install button ("Install app" in the address bar) to add
Calibre Crawler as a desktop or home-screen app. The app keeps its shell files
in the browser for offline use. When a new version is ready, the page shows
an **Update ready — Reload** prompt.

---

## 2. The library page (`/`)

### Search and filters

- Type in the search box and press Enter. Free text matches title, author,
  series, tags and more.
- Use field words to narrow the search: `title:`, `author:`, `tag:`,
  `series:`, `pub:1960-1980`, `lang:`, `format:`. Use `+` to require a word,
  `-` to exclude it, quotes for a phrase and `OR` for alternatives.
- **Small typos still find books.** If nothing matches as typed, a word of four
  or more letters is checked against the title and author words in your
  libraries: one wrong, missing or extra letter (two for longer words) or a
  swapped pair is fixed and the search runs again. The count line then reads
  `no exact match, showing “…”` with the corrected words.
- Filter chips under the search box filter by author, series, tag, publisher,
  language, format and date. Combine chips with the search text.
- Calibre custom columns are searched with their lookup name: `#edition:3`,
  `#epubcheck_result:true`, `#edition:false`. `true` matches books that have
  a value and `false` matches books without one. Calibre grouped search terms
  also work: `ac:true` searches every column in the `ac` group. Program
  columns with `program: annotation_count()` count the book's Calibre
  annotations.
- **Saved** stores a search with a name. The same menu lists recent queries
  (the last eight). Click one to run it again, remove it, or press **Clear**.
- If you have more than one library, pick one library or **All libraries**.

### Views and lists

- **List / Covers / Mosaic / Spines** switches how books are drawn. In **List**
  view a small menu beside the switch sets **1**, **2** or **3** columns of
  book rows, with a line between the columns and larger cover thumbnails; the choice is remembered. **Spines**
  stands the books on a shelf as book spines, with the title and author read
  top to bottom with the author's surname and the reading progress at the
  foot. Each spine takes a two-colour gradient from the left edge of the
  book's own cover, the part that wraps around a real spine. If that edge is
  pale, dark or has almost no colour, it takes the whole cover colour
  instead, with one dark band near the head; the
  text switches to dark or cream ink for clear contrast, with no text shadow.
  The spine shows only the book name, not the subtitle after a colon, in the
  condensed Roboto Condensed face; a short book name (14 letters or fewer)
  takes the decorative Cinzel face. The author surname sits right below the
  title on the same vertical line in smaller Inter; the face size shrinks so
  the full title and author fit the spine, with no ellipsis. All three faces
  ship with the app. The last added
  book in the main library stands face-out with its cover, and so does the newest book in a shelf view (Continue reading,
  Favorites, To be read): the last opened book for Continue reading, the
  last added book for Favorites and To be read, and the newest finished book
  for Read. Move the mouse over a spine
  to turn it and show its cover. In Spines view the **Shelf** menu can give the
  shelf a wood look: **theme** (plain), **oak**, **maple (burl)**, **birch**,
  **cedar** or **walnut (burl)**. The grain and burl come from small SVG
  noise tiles built into the page, so they work offline. A
  spine is thick according to the book's page count, taken from its file size
  on a log scale, from 26 px to 52 px; it is never thinner than the title
  text needs. Covers,
  mosaic tiles and the cover in the book-information panel are drawn as a
  real book with a spine groove, a page edge and a shadow. Click a book to
  select it; double-click to open it. The chosen view is remembered.
- **Reading list** collects books you have started, with their progress, and
  resumes them.
- **Unread marks** hide a book from the Continue reading strip and the Reading
  list. The marks live in `unread.json`, not in Calibre. Books opened from a
  folder outside the library also show in the Continue reading shelf list and
  can be marked unread there. The Continue reading strip and shelf list update
  by themselves when you close the opened book.
- **Reading status**: select a book and use the **Status** row in its details
  to mark it **Reading**, **Complete** or **Abandoned**. Press the lit button
  again to clear the status. Status is saved in `status.json`, not in Calibre.
- **Read shelf and dates**: press **✓ Read** on any row or **+ Read** in the
  details panel to mark a book as read. It moves off To be read and Continue
  reading and joins the **Read** shelf in the sidebar and shelf view. Books on
  the Read shelf are listed newest finished first. The details panel shows
  **Started** and **Finished** date fields for them; the finish day starts as
  today, and you can pick any other day. Press **✓ Read** again to take the
  book off the Read shelf, which clears its dates. Shelf keys and dates are
  saved in `shelves.json`, not in Calibre.

### Book details and actions

- Select a book to see its details: metadata, series, tags, identifiers,
  description, formats and actions.
- Open the book in the reader, edit it in Calibre, show its folder, or open
  it with the external viewer set for that format.
- **Edit metadata** changes title, title sort, authors, author sort, series
  and number, tags, publisher, languages, published date, rating, identifiers
  and description. It works in the All libraries view, so you do not switch
  libraries. The save uses Calibre's own `calibredb` tool. If Calibre is open,
  it closes first (save your work there before you press Save metadata). A
  copy of `metadata.db` goes to `backups/` first. The same metadata is then
  written into the book files (EPUB and other formats) so other readers show
  it too. Authors, Series, Tags, Publisher, Languages and Identifiers suggest
  values already used in your libraries as you type; use the arrow keys and
  Enter or click a suggestion.
- **Data files** lists the files in the book's Calibre `data` folder (for
  example saved summaries) with links that open them in the browser. The
  **Data folder** button opens the folder on this computer.
- **Open from disk** opens an EPUB, MOBI, AZW3 or PDF file outside the
  library. A copy is kept in the app cache with an `ext:` key, so marks and
  progress still work.

### Donate button

The **Donate** button is a pink heart icon in the library toolbar and in
the reader toolbar. It pulses softly. It opens a short letter from the
author. It asks you to do one small act of kindness for someone else
instead of paying. The panel also links to the
author's Instagram, website and profile page; each link opens in a new tab.
Press **Close**, click outside the panel, or press `Esc` to close it.

### Feature Guide button

The **Feature Guide** button is a book icon in the library toolbar and the
reader toolbar. It opens the full guide to every feature in a new browser
tab. The guide tells what each feature is, why it exists, how to use it and
its keys. The `?` Help panels hold the short lists. The guide page uses
your app theme and has a side contents bar. Each part of the bar folds:
press the fold button to open a part. All parts start closed. The page
marks the section you are reading.

### More menu

- **Library settings**: add or remove library roots, choose external viewers,
  rescan.
- **Review**: lists metadata gaps, possible duplicate books, and missing
  format files after **Check files**.
- **Statistics**: totals for books, authors, series, tags, publishers,
  languages, formats, ratings, decades and each library.
- **Check for updates**: compares this copy with the newest build on GitHub.
  It uses the internet only when you press it and never changes files.
- **Theme**: picks the app colours for the library and the reader chrome.
- **Shelves**: group books into named shelves.
- **Reading record**: the chart button on the shelf. It shows minutes and
  pages read today, the current and longest streak, the average time on a day
  you read, the average per day over the last 30 days, reading speed in words
  per minute (WPM), a day-by-day calendar for the last 26 weeks, the last seven
  days, and the time spent in each book. Use **Merge** (pick another book in
  the list next to it) to join two entries for the same book, or **Delete** to
  remove a book's time from the record and from the daily totals.

### Keyboard on the library page

| Key | Action |
|----|--------|
| `/` or `Ctrl/Cmd + K` | Focus the search box |
| `↓` / `j` | Next book |
| `↑` / `k` | Previous book |
| `Enter` | Open the selected book |
| `E` | Edit the selected book |
| `F` | Show the selected book's folder |
| `Esc` | Clear the selection, or close a menu or dialog |

Press `?` for the library help box.

---

## 3. Reading a book

Open a book from the library or from disk. The reader opens at your last
place. Every book keeps its own reading position, marks, cards and words.

### Move around

- Turn pages with the **←** / **→** buttons, the arrow keys, `Page Up` /
  `Page Down`, or `Space`.
- `↑` / `↓` move to the previous or next chapter. `Home` / `End` go to the
  first or last chapter.
- The **Contents** tab in the side panel lists the book's own chapters and
  sub-chapters. Click one to go there. Use the caret to fold or open nested
  entries.
- The status bar shows your progress: page number, percentage or both. Pick
  the style in **Page layout → Progress display**.
- The **Reading position** is saved with the words you are on, so it stays
  correct after a change of font, window size or layout.

### Search inside the book

1. Click the **magnifier** in the top bar (or press the find key).
2. Type a word or phrase.
3. Pick a **Mode**: Contains, Whole words, Regex or Nearby words.
4. Use **Case** for exact case and **Scope** for the whole book or this
   chapter.
5. Results are grouped by chapter. Click a result to open it.
6. Use **↩** to return to the reading position. The **Search** tab in the
   side panel keeps the list.

### Folds (bookmarks)

- Click the folded corner on the right edge of the page and pick a colour:
  Red, Gold, Teal, Plum or Custom.
- Each fold is saved with its words, not a page number, so it still points to
  the right place after a font or layout change.
- The **Folds** tab lists every fold. Press **Go** to open it; its words blink
  in its own colour.
- Set the default fold colour in **☰ → Bookmark fold**.

### Layout

- **Page by page** shows one page at a time. **Continuous** scrolls one long
  column.
- **Pages side by side** shows 1, 2 or 3 pages at once.
- **Reader feel** changes spacing and texture: Classic, Play Books, iBooks,
  Paper or E-ink.
- **E-ink mode** (Theme panel in **☰** settings) is one switch that turns off
  all motion and shadows and paints black ink on white paper, with grey
  pictures.
- **Page layout** (the page icon) sets the layout, columns, side panel edge,
  page width, padding, alignment and progress display.

### Links and footnotes

- A **footnote link** opens its note in a small popup at the link, so the
  page and your reading place stay. Press `Esc`, click the **×** or click
  outside the popup to close it.
- Footnote links are found by their EPUB note mark, by a note-like class or
  fragment, or by a short number or symbol in a superscript.
- A note in another chapter is fetched and only the note itself is shown. If
  the target cannot be found, the full chapter sheet opens instead.
- Other links inside the book open the chapter sheet with **Open in the
  reader** and **Close** buttons.
- Web links open in a new browser tab. The reader stays where it is.

### Offline reading

The chapters you open, the book's manifest and its stylesheet are kept in the
browser. If the server or network is gone, the reader opens the saved copy and
shows a small note. Up to 600 chapters are kept per book; the oldest are
dropped first. Pictures are not kept offline.

---

## 4. Reading aids

Open **Text** in the top bar (key `T`) for text settings. The panel holds the
font list (including accessibility fonts such as OpenDyslexic and Atkinson),
size, line spacing, paragraph spacing, first-line indent, hyphenation, font
weight, smooth text, ligatures and the reset buttons.

Below the font list, **Your fonts → Import…** adds a font file from your
computer (TTF, OTF, WOFF or WOFF2, up to 20 MB). Pick a font in the same row
and press **Remove** to delete it. Imported fonts work offline and are listed
in the reading font menu with "(imported)" after the name. The library Theme
maker has the same **Your fonts** row for **App font** and **Heading font**.

### Reading ruler

1. Open **Text** settings and find the **Reading ruler** section.
2. Turn on **Reading ruler**.
3. Set the **Ruler thickness** (24–140 px) and the **Ruler colour**.
4. Move the mouse over the reading pane. A clear band follows the pointer;
   the rest of the pane is dimmed.

### Dialogue highlighting

1. In **Text** settings, find **Dialogue highlight**.
2. Turn on **Highlight quoted speech**.
3. Pick the style: **Background**, **Text colour** or **Bold**.

Quoted speech in straight, curly or guillemet quotes and italic text are
marked in the page and in the translation band. The words of the book do not
change.

### Custom CSS for a book

1. In **Text** settings, find the **Custom CSS** box.
2. Write CSS that targets `#page`, for example `p { text-indent: 1.5em; }`.
3. Press **Apply CSS**. Press **Clear CSS** to remove it.

The CSS is saved with the book's settings and applies after the book's own
styles. The translation band follows the same rules.

### Page turns and auto-scroll

- **☰ → Motion & scrolling** sets the page turn (**Slide**, **Fade**, **3D
  page flip** or **None**), the fade direction, the turn speed, the
  auto-scroll speed and the wheel step.
- Press `A` or the circle-arrow button to start **Auto-scroll**. The bar at
  the bottom has slower, pause/continue, faster, the step button (Line, Page,
  Pixels) and exit. `Space` pauses, `↑` / `↓` change speed, `Esc` exits.
- **Auto page turn** and the **reading session timer** (with an alarm) are in
  **☰** settings.

### Perception expander

Turn on **Perception expander (guide lines)** in **Text** settings to draw
two quiet vertical guide lines over the text column.

### Focus mode

Press `F` or the focus button. Focus mode hides the chrome and dims
everything except the current unit in the middle of the screen. Select text
first, then press `F`, to start from that passage. It starts paused; press
`Space` to read.

`U` cycles the unit: paragraph, sentence, line or word. `N` / `P` and the
arrow keys move between units. Pressing `B` adds a fold at the current
passage. Leave with `Esc` or `F`; the last passage stays marked so you can
find it again.

### Speed reader

Click **▶▶** in the top bar. One word shows at a time with the pivot letter
held still. Use the **WPM** slider (150–700), **Play / Pause** and
**Restart**. Pick Spritz or Swift in **☰ → Speed reading**. The pace is saved
per book, rare words stay a little longer and the reader resumes at the word
where you stopped.

### Breeze Reading

Click the **wind** button in the top bar and tick **Breeze Reading**. Open the
same panel and choose **Word levels**: **CEFR** or **IELTS**. For CEFR, choose
hints for B1 and above, B2 and above, C1 and above or C2 only. For IELTS,
choose hints for Band 5 and above, Band 6 and above, Band 7 and above or
Band 8.5 and above. The IELTS bands are an approximate mapping from the same
CEFR word levels (Band 5+ ≈ B1+, Band 6+ ≈ B2+, Band 7+ ≈ C1+, Band 8.5+ ≈
C2 only). IELTS has no official word list. Words at or above the chosen level
get a dotted underline; hover one for a short meaning. Breeze uses the local
CEFR list and a local
frequency list, so common words stay plain and harder words get a hint. An
inflected form such as `sighed` uses the meaning of its base word `sigh`. A
rare word in neither list gets a short meaning from the dictionary cache; the
first lookup needs the internet. Capitalized words, contractions and words
below the level stay plain. Breeze works on HTML books (EPUB, MOBI, AZW3).
The Breeze panel closes after you make a choice or click outside it.

### Active reading-mode icons

When a reading mode is on, a pulsing icon shows in the lower-left corner:
Breeze Reading (wind), Focus mode (rings), auto-scroll (circle with arrow),
read aloud (speaker), auto page turn (clock arrow) and perception expander
(two guide lines). Hover an icon to see its name. Click an icon to turn that
mode off. In Focus mode the icons sit above the Focus controls, and PDFs hide
the strip.

### Translate the page

Open the **Translate** band from the top bar. Pick the target language.

- **Page** translates the text in view in place.
- **Bilingual** shows each sentence with its translation below it, in smaller
  italic ink. A transliteration line appears when the service gives one.
- The eye button hides or shows all translations.
- Translations are cached per book, chapter and language, so page turns and
  layout changes redraw at once and work offline afterward.
- Translation needs an internet connection the first time.

---

## 5. Study tools

### Highlights and notes

1. Select text on the page. The selection bar opens above it.
2. Pick a style: **Highlight**, **Underline** or **Squiggly**.
3. Pick one of four colours or the custom colour picker. The highlight is
   saved at once.
4. Use **Note** to write a note with the highlight, **Quote** to keep the
   passage as a quote, **Card** to make a flashcard, **Look up** for the
   dictionary, **Listen** to hear it, **Translate** for Google Translate
   and **Copy** for the clipboard.

Click a saved highlight to open its popover. There you can change the style,
edit the note, look the word up or remove the highlight.

**Reading presets and labels.** At the top of **Marks and notes**, choose a
**Reading preset** for this book: **Standard** (no labels), **Study**,
**Fiction**, **Memoir** (autobiography and life stories), **Technical**,
**Self-Help** or **Spiritual**. With a labeled preset, the selection bar gets a
**Label…** menu.
Pick a label to save the highlight with its category, label and colour. A
saved highlight shows a label badge in the list; click the highlight to open
its popup, then pick another label, **No label**, or **Clear label** to remove
it. Old highlights keep their colour and stay unlabelled. Changing the preset
does not change old highlights. Use the search box for words, categories or
labels, and the **All labels** filter below it to show one label or the
unlabelled marks.

**Your own presets.** Click **Edit** beside the **Reading preset** menu to open
the preset editor. Click **+ New preset** to start, or **Copy** on a built-in
preset to start from it. Give the preset a name, then add categories. Each
category has a name, a tag up to 3 characters, a style (highlight, underline
or squiggly) and its own labels. Each label has a name and a colour: Yellow,
Green, Blue, Pink or any custom colour. Click **Save preset**. Custom presets
are saved in `user/reading-presets.json` and appear in the preset menu in every
book. Click **Edit** on a custom preset to change it, or **Delete** to remove
it. Built-in presets cannot be changed; use **Copy** to start a custom
preset from one. Standard has no categories and has no Edit button. If you
delete a custom preset, its highlights keep their colour and words, but their
label names disappear.

The **Marks and notes** tab lists every highlight and book note. Use the
search box to filter them. Click an entry to jump to it; its words blink in
their own colour. **+ Note** adds a note about the whole book. The panel
exports to Markdown, HTML, Text, Obsidian, Joplin and Notion.

Keyboard with text selected: `H` highlight, `Shift + N` highlight and note,
`C` make a flashcard, `D` look up.

Deleting a highlight, note, flashcard or word shows **Undo** in the toast for
ten seconds.

### Dictionary and vocabulary

- Double-click a word, or select it and press **Look up**. The popup shows the
  word, its phonetics and its senses, then **Wiktionary** and **Wikipedia**
  cards. A second lookup of the same word works offline because it is cached.
- The word at the top of the lookup popup can be edited: change it and press
  Enter, or press the arrow button, to look up the new word.
- Each looked-up word is saved to Vocabulary automatically, with the sentence
  where the word was found. The sentence shows under the meaning. Turn
  **Auto-save looked-up words** off in **☰** settings → Dictionary & web
  search to save words by hand with **+ Vocabulary** instead.
- **Web searches**: in **☰** settings → Dictionary & web search write one
  search per line as `Name | URL`, with `%WORD%` for the word, for example
  `Google | https://www.google.com/search?q=%WORD%`. Each search shows as a
  link card in the lookup popup.
- The **Vocabulary** tab shows this book's words and a master list for all
  books. Use **+ Master** to copy a word to the master list.
- Each word has review boxes: **Again**, **Hard** and **Good** with due dates.
  Press **Review** to study the due words. Use the eye button to hide or show
  answers and the caret to fold a card.
- **Listen** reads the word aloud. **Add word** adds a word by hand. Select
  checkboxes or **Select all** to delete several words at once.

### Flashcards

- Select a passage and press **Card**, or press `C` with text selected. The
  new card takes the text as its front. You can edit both sides and add a
  note to the question.
- The **Flashcards** tab lists the cards. Use **+ Card** to add one by hand,
  the eye button to hide or show answers, and the caret to fold a card.
- Press **Review** to study due cards with **Again**, **Hard** and **Good**.
  The review card has previous and next buttons.
- Open the study overlay to flip cards with `Space`, move with arrows and
  grade with `1` / `A`, `2` / `H`, `3` / `G`.
- Card theme, question font and answer font are in the study overlay's
  settings row.
- Select checkboxes or **Select all** to delete several cards at once.

### Quotes ("Best things said")

- Select a passage and press **Quote** in the selection bar, or use **+ Quote**
  in the **Best things said** tab.
- In the dialog write the quote, an optional "who said it" line and an
  optional note. Press **Save quote**.
- The Quotes tab lists this book's quotes with Edit and Delete. **Master**
  lists quotes from all books; **+ All** copies every quote in this book to
  the master list.
- Export as Markdown, HTML or EPUB, or open the whole collection as a web
  page with **View**.
- **Quote card**: the card maker has a **QR link to the site** switch (on by
  default) that prints a scannable QR plate in the corner of the card. Card
  shapes include **Wide 16:9** (1600 × 900), **Square 1:1**, **Portrait 4:5**,
  **Landscape** and **Story**.

### Zettelkasten

- Click the **Z** icon in the side panel rail to open the **Zettelkasten** pane.
- Press **+ Zettel** to add one idea: a title, body, tags (space separated)
  and links to other zettel ids (space separated). A new zettel keeps its
  source book and chapter.
- Each zettel gets its own id and shows its backlinks.
- Use **Edit** or **Delete** on a card. In the dialog, `Esc` closes it and
  `Ctrl + Enter` saves it. Export the whole box as Markdown, JSON or CSV.

### Mind map

- Click the linked-circles **Mind map** icon in the side panel rail to open the
  **Mind map** pane. Press **Pop out** for a bigger window; press **Back to
  panel** or `Esc` to put it back in the side panel. It shows a Tony Buzan style map of the book: one central
  topic, coloured curved main branches and sub-branches, one keyword per node.
- Use the **scope** menu to pick **Whole book** or **This chapter**. Every
  chapter keeps its own separate map.
- Pick a **template** and press **Apply**: Book overview, Chapter map,
  Character study, Theme study, Problem solving, 5W1H (event), Word or
  concept, or a blank map with only the centre. The centre takes the book
  title (or the chapter title for Chapter map). Applying a template asks
  before it replaces the current map.
- Press **+ Node** to add a branch. A selected node becomes the parent; with
  nothing selected, the first node becomes the central topic.
- Click a node or a row in the **Nodes** list to select it. Drag a node to
  move it on the canvas. The connecting lines are curved (bezier) branches:
  each starts thick at the parent node and tapers thin toward the child node.
  Each branch starts and ends on the visible edge of its nodes: the shape box,
  circle, ellipse or, for an Underline node, the underline bar. A branch to an
  Underline child meets the near end of the underline bar, and a branch from an
  Underline parent starts from the bar end nearest the child. Branches never run
  to a node centre or pass inside a node shape.
- Select a node, then pick one of the **34 colour dots** (crayon and
  sketchpen shades) or use the colour box to choose its colour. The node and
  its branch change colour.
- Each node can be a **Rectangle**, **Circle**, **Ellipse** or just an
  **Underline**. Pick the shape, then press **Selected node**, **Central
  node** or **All nodes** to change that node, the central node, or every
  node in the map.
- Move the **Lines** slider to make every connecting branch thinner or
  thicker (0.4x to 2.4x). The thickness is saved with the map and is used in
  PNG and PDF exports.
- Press **Collapse branch** to hide every node below the selected node; the
  button then reads **Expand branch** and shows them again. Nothing is
  deleted. A folded node shows a blue **+N** badge with the count of hidden
  nodes, and its row in the node list has a caret (▾ open, ▸ folded). The fold
  is saved with the map and kept in PNG and PDF exports.
- Press **Edit** to change a keyword, or **Delete** to remove a node and all
  nodes below it. If child nodes are attached, the warning shows how many
  there are. They are deleted too.
- Keyboard (click a node first; keys follow the iMindMap 11 shortcut sheet):
  `Insert` or `Ctrl+Enter` adds a child branch, `Enter` adds a sibling branch,
  `F2` edits the node, `Delete` or `Backspace` deletes the node and its
  children, arrow keys move the selection (`←` parent, `→` first child or
  opens a folded branch, `↑`/`↓` sibling), `Shift+Alt+Down` collapses and
  `Shift+Alt+Up` expands the selected branch. Keys do nothing while you type
  in a box or menu.
- Press **Reset map** to reset the current map to blank and delete every node
  in it. It asks two times first, and other chapter maps stay.
- Press **Export** to save this map as **PNG** or **PDF**, in **Landscape** or
  **Portrait**. **All maps PDF** downloads every map of the book in one PDF,
  one page per map (whole-book map first, then chapters in order).
- The mind map editor always uses a light theme with a white canvas and dark
  text, in the side panel and in the pop-out window, even when the app or the
  reading page uses a dark theme.
- The maps are saved on the server in `reader-state.json` with the book's
  notes and highlights, and load again on every browser. Offline changes stay
  in this browser and move to the server when it is reachable.

### Summary notebook

- The **Summary notebook** tab keeps one summary per chapter and a whole-book
  summary. Paste text with **+ Chapter** or use **Edit** for the whole book.
- Export the notebook as Markdown, HTML or EPUB, or open it as a web page.

### Per-book export

Export every mark, note, card and word from the side panel in Markdown, HTML
or Text, or in an app-ready format (Obsidian, Joplin, Notion). Quotes and the
summary notebook also export to EPUB.

---

## 6. Read aloud

1. Click the **speaker** in the top bar (or press `L`) to open the Read aloud
   menu.
2. Pick an **Engine**: Edge TTS (online, free), Kokoro (local), Azure TTS
   (needs a key), Piper (local, fast) or Browser voice.
3. Pick a **Voice** and a **Speed** from 0.5× to 2×.
4. Press **Read aloud**, or click a word to start there. Click another word to
   jump there while reading.

While reading, the spoken word is highlighted and the page follows it. The bar
at the bottom has pause/continue and stop. `Space` pauses or continues; `Esc`
stops. `[` and `]` change the speed by 0.05×.

Read aloud menu extras:

- **Sleep timer**: off, 5, 10, 15, 30 or 60 minutes, or end of chapter. The
  time left shows in the read-aloud bar.
- **Pause each sentence**: wait after every sentence on every engine.
- **Pause sliders**: wait at a sentence end, at a dash and at a paragraph
  break (0 to 2000 ms).
- **Jump keys**: `Ctrl + ]` next sentence, `Ctrl + [` previous sentence. Add
  `Shift` to jump a whole paragraph.

Titles and short forms such as Dr., Mr. and etc. are spoken in full, and
drawn-out sounds are read as sounds.

---

## 7. Look and feel

### Page colours, themes and textures

- **Page colour** menu: Light, Sepia or Dark.
- **Theme** (palette): pick a reader feel, page colours and a page background
  texture (Paper, Linen, Grain, Leather, Fibre or a custom image), with
  transparency, an overlay colour and blend, or **My themes** to save your
  own.
- **UI theme** (four squares) sets the colours of the top bar, side panel,
  status bar and buttons.
- The library **More → Theme** and the reader **UI theme** share the app
  theme gallery.
- **Themes** in **☰** stores full look presets: **Apply**, **Save current**
  and **Delete**.
- **Screen light** (sun): **Brightness** (20–100%) and **Blue light**
  (0–100%). **Follow the time of day** moves the blue light on its own.

### Theme maker

Create a full reader theme with your own colours, margins and font size. The
maker shows a live contrast report and asks before saving a low-contrast
theme. You can export a theme as a Moon+ `.mrthemes` file.

### Profiles

The profile button in the reader header saves the current settings as a named
profile. Apply or delete profiles from the same panel. Each book keeps its
own look; a new book starts from your last look.

### Command palette

Press `Ctrl + Shift + P` (or `Cmd + Shift + P` on a Mac) to open a search box
over every action and setting. Type to filter: for example `marks`,
`read aloud`, `theme`, `e-ink` or `bigger`. Use `↑` / `↓` to move, `Enter` to
run and `Esc` or a click outside to close. The list covers side panel tabs,
settings panels, Find in book, Read aloud, Auto-scroll, Focus mode, Help, and
switches for page theme, E-ink mode, dialogue highlighting, reading ruler,
auto-save of looked-up words and text size.

### Keyboard settings

Open **☰ → Keyboard** to change a shortcut. Click **+** beside an action and
press the keys. An action can have more than one combination. Click a
combination to remove it, or press **Reset shortcuts**.

---

## 8. Your data, backup and privacy

- All state is plain JSON in the `calibre-crawler` folder and in browser
  local storage. Your Calibre database is only read.
- **Your data** in settings exports a zip with reader state, UI state,
  reading record, shelves, searches, unread marks and theme images, and
  imports it back.
- The app keeps its shell files in the browser cache for offline use. When a
  new version is ready, use **Update ready — Reload**. If an old page stays,
  press `Ctrl + Shift + R`.
- Reader state is not encrypted. It is ordinary JSON on your disk.

### Moon+ Reader

Highlights, bookmarks and the saved place can be imported from a Moon+
`.an` / `.mrexpt` file. The reading place and folds can be written back to
the Moon+ Dropbox folder (Windows and the optional `Moon-Sync.bat`). The
reader shows a note when a sync is done. When a book from Moon+ opens at
start, the book opens in its own window and the library page stays open.
If the browser blocks the new window, a bar on the library page has a link
to open the book.

---

## 9. Where to find every feature

| Feature | Where to find it |
|---------|------------------|
| Search books | Library search box |
| Saved searches, recent queries | Library **Saved** menu |
| Book views (List, Covers, Mosaic) | Library view switch |
| Reading list | Library **Reading** view |
| Review, Statistics, Update check | Library **More** menu |
| Shelves, reading record | Library side buttons |
| Donate letter, author links | Heart icon in the library and reader toolbars |
| Contents, search results, marks, folds, flashcards, vocabulary, summary, quotes | Reader side panel tabs |
| Fonts, size, spacing, reading ruler, dialogue highlight, custom CSS | Top bar **Text** |
| Layout, columns, progress display | Top bar **Page layout** |
| Font, theme, page colour, background | Top bar theme buttons |
| Screen brightness and blue light | Top bar **Sun** |
| Themes, profiles, keyboard | Reader header |
| Command palette (every action and setting) | `Ctrl + Shift + P` |
| Footnote popup | Click a footnote link in the page |
| Read aloud, sleep timer, jump keys | Top bar **Speaker** |
| Speed reader | Top bar **▶▶** |
| Breeze Reading (CEFR word hints) | Top bar **wind** button |
| Focus mode | `F` or the focus button |
| Auto-scroll | `A` or the circle-arrow button |
| Translate page / Bilingual | Top bar **Translate** |
| PDF page view, thumbnails, snapshot | Reader PDF toolbar |
| Highlights, notes, quotes, cards, vocabulary | Select text on the page |
| Export | Side panel export rows, Settings **Your data** |

---

## 10. Keyboard shortcuts

### Reader

| Key | Action |
|-----|--------|
| `←` / `→`, `Page Up` / `Page Down` | Turn the page |
| `↑` / `↓` | Previous / next chapter |
| `Home` / `End` | First / last chapter |
| `Space` | Next page |
| `A` | Auto-scroll on / off |
| `L` | Read aloud on / off |
| `[` / `]` | Read aloud slower / faster |
| `S` | Show / hide the side panel |
| `F` | Focus mode |
| `Esc` | Close panels and popups, stop auto-read or read aloud |
| `?` | Help overlay |
| `Ctrl + Shift + P` | Open or close the command palette |
| `Shift + =` / `Shift + -` | Bigger / smaller text |
| `Shift + D` | Dark / light reading theme |

### Selection and focus mode

| Key | Action |
|-----|--------|
| `H` | Highlight |
| `Shift + N` | Highlight and add a note |
| `C` | Make a flashcard |
| `D` | Look up the word |
| `Space` | Focus mode: pause / resume |
| `N` / `P` | Focus mode: next / previous unit |
| `U` | Focus mode: cycle unit |
| `B` | Focus mode: add a fold |
| `Ctrl + ]` / `Ctrl + [` | Read aloud: next / previous sentence |
| `Ctrl + Shift + ]` / `Ctrl + Shift + [` | Read aloud: next / previous paragraph |

### Find, PDF, speed reader and study cards

| Where | Key | Action |
|-------|-----|--------|
| Find in book | `Enter` / `Shift + Enter` | Next / previous match |
| Find in book | `Esc` | Clear the query |
| PDF page view | `Ctrl +` / `Ctrl -` / `Ctrl 0` | Zoom in / out / fit page |
| PDF page view | `Home` / `End` | First / last page |
| Speed reader | `Space` | Play / pause |
| Speed reader | `↑` / `↓` | Speed up / down by 25 wpm |
| Flashcards and vocabulary | `Space` or `Enter` | Flip the card |
| Flashcards and vocabulary | `←` / `→` | Previous / next card |
| Vocabulary | `1` / `A`, `2` / `H`, `3` / `G` | Grade Again / Hard / Good |
| Any overlay | `Esc` | Close it |

Every key in the app's Help overlay is checked by `tools/check_help.py`.

---

## 11. Troubleshooting

| Problem | What to do |
|---------|------------|
| The page looks old after an update | Press `Ctrl + Shift + R`, or click **Reload** on the Update ready prompt. |
| The port is already in use | The server moves to the next free port and prints the URL. Or start with `--port 9000`. |
| No voices in Read aloud | Install the TTS packages with `install-tts.bat`, or pick **Browser voice**. |
| Translation or dictionary fails | The first lookup needs internet. Cached lookups work offline. |
| A PDF page has no selectable text | Scanned pages have no text layer; you can still view, turn and capture them. |
| A book does not open | DRM-protected books cannot be opened. |
| Moon+ sync does not run | Check the Moon+ sync settings and the `.an` / Dropbox path. |
| Focus mode, read aloud and auto-scroll stop each other | They share the page; stop one before you start another. |

---

## 12. Documentation map

- **USER_GUIDE.md** (this file): how to use every feature.
- **FEATURES_GUIDE.md**: what each feature is, why it exists, how to use it
  and its keyboard shortcuts.
- **OVERVIEW.md**: the full technical overview of the app.
- **CONTRIBUTING.md**: how to set up, change and test the code.
- **README.md**: short project start.
- **PENDING_FEATURES.md**: the feature backlog.
- **BUILD_LOG.md**, **CHECKLIST.md**: change history.
- The in-app **? Help** overlay in both pages: a short guide with the key
  tables.
