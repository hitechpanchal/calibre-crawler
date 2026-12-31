# Calibre Crawler — Feature Guide

This guide explains each main feature of Calibre Crawler. Every section has
the same four parts:

- **What it is** — the feature in one or two lines.
- **Why it exists** — the problem it solves.
- **How to use it** — the steps and the control to press.
- **Shortcuts** — the keyboard keys that work with it.

The guide covers the library page first, then the reader, then study tools,
then the extras. A full shortcut sheet is at the end. The in-app `?` Help
holds the same keys. To open this guide from the app, press the book icon
in the library toolbar or the reader toolbar.

---

## Part 1 — Library page (`/`)

### 1.1 Search and faceted filters

**What it is.** One search box that searches every Calibre library at the
same time. Filter chips narrow the result by author, series, tag, publisher,
language, format and date.

**Why it exists.** Finding one book in a large Calibre library means
clicking through many fields. A single query with chips gets you to the book
in one step.

**How to use it.**

1. Type words in the search box and press `Enter`.
2. Add a field word to narrow the search: `title:`, `author:`, `tag:`,
   `series:`, `publisher:`, `language:`, `format:`, `isbn:`, `desc:`,
   `pub:1960-1980`, `added:2024`.
3. Use `+word` to require a word, `-word` to exclude it, `"exact phrase"`
   for a phrase and `OR` for alternatives. Example:
   `tags:Fiction +crime -true "exact phrase" OR author:herbert`.
4. Custom Calibre columns work with their lookup name: `#edition:3`,
   `#epubcheck_result:true`. Grouped terms like `mygroup:value` work too.
5. If nothing matches, a word of four or more letters with a small typo is
   corrected and the search runs again. The count line says
   `no exact match, showing "…"`.
6. Click a filter chip to add it to the query. Click it again to remove it.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `/` or `Ctrl/Cmd + K` | Focus the search box |
| `Enter` | Run the search |
| `Esc` | Close the Help menu or clear the selection |

### 1.2 Saved searches and recent queries

**What it is.** Named searches you save, plus a list of the last eight
queries you ran.

**Why it exists.** Repeated searches, such as "unread science fiction", take
time to type again. One click brings them back.

**How to use it.**

1. Run a search.
2. Open **Saved**, give the search a name and save it.
3. Click a saved chip to run it again. Remove a chip when you no longer
   need it.
4. Open **Saved** to see recent queries. Click one to run it, or press
   **Clear** to empty the list.

**Shortcuts.** None. Use the Saved menu.

### 1.3 Book views: List, Covers, Mosaic and Spines

**What it is.** Four ways to draw the book list.

- **List** shows rows with details. A small menu sets 1, 2 or 3 columns.
- **Covers** shows a grid of covers with title, author and progress.
- **Mosaic** shows a dense wall of covers.
- **Spines** shows books as spines on a shelf. The spine colour comes from
  the book's own cover. Books that are too thick or thin follow the page
  count from the file size. The last added book stands face-out with its
  cover; hover a spine to turn it and show its cover. The **Shelf** menu
  gives the shelf a wood look: theme, oak, maple, birch, cedar or walnut.

**Why it exists.** Some people find a book by its cover. Some want a compact
list. Spines make a library feel like a real bookshelf.

**How to use it.**

1. Use the view switch in the filter bar.
2. In List view, use the small menu beside the switch to pick 1, 2 or 3
   columns.
3. In Spines view, open **Shelf** to pick a wood look.
4. Click a book to select it. Double-click it to open it. The chosen view
   comes back on the next visit.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `↓` or `j` | Next book |
| `↑` or `k` | Previous book |
| `Enter` | Open the selected book |
| `E` | Edit the selected book |
| `F` | Show the selected book's folder |

### 1.4 Shelves: Continue reading, Favorites, To be read and Read

**What it is.** Four shelves above the book list.

- **Continue reading** lists the books you have opened, with progress and
  the current chapter.
- **Favorites** holds books you mark with ★.
- **To be read** holds books you mark with TBR.
- **Read** holds books you finish or mark as read. It lists the newest
  finished book first.

**Why it exists.** A library is a list of books you own. A shelf is a list of
books you are using now. The Read shelf also keeps the day you started and
the day you finished a book, so you can look back at your reading year.

**How to use it.**

1. On any book row, press ★ to add it to Favorites, TBR to add it to To be
   read, or **✓ Read** to mark it as read.
2. You can also use the **+ Favorite**, **+ TBR** and **+ Read** buttons in
   the details panel.
3. Marking a book as read moves it off To be read and Continue reading and
   puts it on the Read shelf. The finish day is set to today.
4. Select a book on the Read shelf. In its details panel, set **Started**
   and **Finished** with the date pickers. Both dates are optional.
5. Press **✓ Read** again to take the book off the Read shelf. This clears
   its dates.
6. Open a shelf category in the sidebar (or the "See all" link) to show that
   shelf as a full list. Press **← Back to library** to return.
7. Use **☰ List** or **▦ Cards** to change how shelf cards look, and
   **Freeze** to pin the shelves while the book list scrolls.
8. A ✕ on a shelf card takes a book back out of that shelf.

Shelf keys and read dates live in `shelves.json` beside the app. They are
never written into Calibre's metadata.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Enter` | Open the selected book |
| `Esc` | Clear the selection |

### 1.5 Reading status and unread marks

**What it is.** Two separate marks for each book:

- **Status**: Reading, Complete or Abandoned.
- **Unread**: a flag that hides the book from Continue reading and the
  Reading view.

**Why it exists.** A book can be finished (Complete) and also marked unread
again to read it a second time. Status shows where you are in a book;
Unread hides books you do not want to see in your reading list.

**How to use it.**

1. Select a book. In the details panel, use the **Status** row. Press the lit
   button again to clear the status.
2. Press **Mark unread** on a row, in the details panel, or use **Mark all
   unread** in the More menu.
3. Open the **Reading** view to see books in progress with their percentage.

Status lives in `status.json` and unread marks live in `unread.json`.

**Shortcuts.** None. Use the buttons.

### 1.6 Book details and Edit metadata

**What it is.** The details panel shows the full record for the selected
book: cover, title, authors, series, tags, identifiers, description,
formats and actions. The **Edit metadata** button edits that record.

**Why it exists.** Calibre's own metadata editor is slow to open. A small
editor inside the library lets you fix a title, add a tag or rate a book
without leaving the page.

**How to use it.**

1. Select a book.
2. Read the details on the right. Fold a section from its caret to save
   screen space.
3. To edit, press **Edit metadata**. Change title, title sort, authors,
   author sort, series and number, tags, publisher, languages, published
   date, rating, identifiers or description.
4. While you type in Authors, Series, Tags, Publisher, Languages or
   Identifiers, suggestions from your libraries appear. Pick one with a
   click, the arrow keys and `Enter`, or close the list with `Esc`.
5. Press **Save metadata**. If Calibre is open, it closes first. A copy of
   `metadata.db` goes to `backups/`. Calibre's own `calibredb` tool saves the
   metadata and writes it into the book files.
6. From the details panel you can also open the book in the reader or an
   external viewer, show its folder, open its **Data folder** files, or
   open its Summary notebook.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `E` | Edit metadata for the selected book |
| `F` | Show the book's folder |
| `Esc` | Close the dialog |

### 1.7 Review and Statistics

**What it is.** Two views in the **More** menu.

- **Review** finds metadata gaps (no tags, no author, no cover, no date),
  possible duplicate books and — after **Check files** — missing book files.
- **Statistics** shows totals for the whole library: books, authors, series,
  tags, publishers, languages, formats, ratings, published by decade and
  books per library.

**Why it exists.** A library grows messy over time. Review shows what needs
fixing. Statistics show what you own.

**How to use it.**

1. Open **More** and choose **Review** or **Stats**.
2. In Review, press **Check files** to compare the database with the disk.
3. Press `Esc`, the close button, or click outside to close the view.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Esc` | Close the view |

### 1.8 Reading record

**What it is.** The 📊 button in the header opens the reading record. It
shows minutes read and pages turned today, all-time totals, the current and
longest daily streaks, average daily time, reading speed in words per
minute, a day-by-day calendar for the last 26 weeks, the last seven days,
and time per book.

**Why it exists.** Reading is easy to lose track of. A small record shows
your habit and helps you keep a streak.

**How to use it.**

1. Press the 📊 button in the header.
2. Read the today and all-time cards, the calendar and the per-book list.
3. Use **Merge** or **Delete** on a book row to fix its time.
4. Press `Esc` or the close button to close it.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Esc` | Close the reading record |

### 1.9 App themes, theme maker and custom fonts

**What it is.** 67 app themes in the header palette. A theme maker builds
your own theme for each part of the app. **Your fonts** imports your own
font files.

**Why it exists.** Everyone reads in different light and with different
eyes. A theme sets the colours of the whole app. The theme maker lets you
change one part, such as the shelves band or the toolbar, without touching
the rest.

**How to use it.**

1. Press the palette button in the header to open the theme menu.
2. Choose a theme. Use the group buttons (Classic, Light, Dark) or type in
   the search box to filter the list.
3. Press **Create theme** to open the theme maker. It groups colours by the
   part they paint: Page, Top bar, Main toolbar, Aside, Listing, Book
   information, Shelves, Footer, Buttons and borders, and Highlight and
   links.
4. Change the colours, the app font or the heading font. The preview
   updates at once. Save the theme under **Custom**.
5. Use **Your fonts** to import TTF, OTF, WOFF or WOFF2 files. They stay on
   this computer and work offline.
6. Use **Export .mrthemes** to download the theme for Moon+ Reader.
7. The reader has its own theme maker in its Theme panel: **My themes** →
   **New theme…**.

Every text and background pair is checked for enough contrast. The chosen
theme is kept in the app UI state and comes back on the next visit.

**Shortcuts.** None. Use the theme menu.

### 1.10 Notes search, backup and update check

**What it is.** Three tools in the **More** menu.

- **Notes** searches every highlight and note across all books.
- **Your data** (in settings) exports and imports one zip of your app data.
- **Check for updates** compares this copy with the newest build on GitHub.

**Why it exists.** Your notes are useful only if you can find them again and
keep them safe. Update check tells you when a newer build is on GitHub
without downloading anything on its own.

**How to use it.**

1. **More → Notes**: type a word and press `Enter`. Click a hit to open its
   book.
2. Settings → **Your data** → **Export .zip** saves reader state, page
   state, reading record, shelves, saved searches, unread marks and theme
   images. **Import .zip…** restores them. The old files go to `backups/`
   first.
3. **More → Check for updates**: it shows "up to date", "update available",
   "local copy ahead" or an offline message. It uses the internet only when
   you press it.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Esc` | Close the open panel |

### 1.11 Open a book from disk

**What it is.** The **Open a book…** button opens an EPUB, MOBI, AZW3 or PDF
file outside your Calibre libraries.

**Why it exists.** Not every book you read is in Calibre. An external book
still gets marks, notes, progress and study tools.

**How to use it.**

1. Press **Open a book…** in the header.
2. Choose a file. A copy is saved in the app cache with an `ext:` key.
3. Read it like a library book. It also shows in Continue reading and can be
   marked unread.

**Shortcuts.** None. Use the button.

### 1.12 The Donate button

**What it is.** A pulsing pink heart icon in the main toolbar. The reader
  toolbar has the same heart. It opens a short letter from the author and
  links to his pages.

**Why it exists.** Calibre Crawler is free and has no paid version. The
letter asks for one small act of kindness for someone else instead of a
payment.

**How to use it.**

1. Press the heart icon in the toolbar. It stays still if your system asks
   for reduced motion.
2. Read the letter. The links open Instagram, The Opinionated Owl and the
   author's profile in a new tab.
3. Press **Close**, click outside the panel, or press `Esc` to close it.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Esc` | Close the Donate panel |

### 1.13 Feature Guide button

**What it is.** A book icon in the library toolbar and the reader toolbar.
It opens this guide in a new browser tab.

**Why it exists.** The `?` Help panels give a short list. The Feature Guide
explains each feature in full: what it is, why it exists, how to use it and
its keys.

**How to use it.**

1. Press the book icon in the library toolbar, or in the reader toolbar.
2. The guide opens in a new tab, so the book stays open behind it.
3. Close the tab to return to the app.

The page uses the app theme you selected, including your own custom theme. It has a side contents bar on the left. The bar is a tree: each part heading has a fold button that hides or shows its sections. All parts start collapsed. Press a part's fold button to open it; the open parts are kept for your next visit. Click a heading to jump to that section. The bar marks the section you are reading and its part, and a link to a section opens the part that holds it. On a narrow screen, press **Contents** at the top left to open the bar. It works offline too.

**Shortcuts.** None. Use the button.

---

## Part 2 — Reader (`/reader`)

### 2.1 Layout and typography

**What it is.** The way the page is built: paged or continuous flow, one to
three pages side by side, page width, padding, alignment, hyphenation,
paragraph spacing and first-line indent. Typography controls set the font,
size, line spacing and page turns.

**Why it exists.** One fixed page shape does not fit every screen, book or
eye. You shape the page and the app remembers it for each book.

**How to use it.**

1. Open the **Page layout** panel for flow, columns, measure and padding.
2. Open the **Text** panel for font, size, line spacing, spacing, indent,
   alignment and hyphenation.
3. Import your own fonts from **Text** or from the library theme maker.
4. Pick a page-turn effect: Apple-style curl, Google-style flip, slide, fade
   or none.
5. The **perception expander** draws two vertical guide lines around the
   text column. Turn it on in Text settings.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Shift + =` | Bigger text |
| `Shift + -` | Smaller text |
| `S` | Show or hide the side panel |
| `←` / `→` or `Page Up` / `Page Down` | Turn the page |
| `↑` / `↓` | Previous or next chapter |
| `Home` / `End` | First or last chapter |
| `Space` | Next page when no text is selected |

### 2.2 Themes, feels, eye protection and E-ink

**What it is.** Reader feels (Classic, Play Books, iBooks, Paper, E-ink),
light/sepia/dark page themes, background textures, page colours, screen
brightness, a blue-light filter and a one-switch **E-ink mode**.

**Why it exists.** Night reading needs dark paper and less blue light.
Day reading needs clear ink on light paper. E-ink mode turns off all motion
and shadows for e-ink screens and for eyes that tire easily.

**How to use it.**

1. Open the **Theme** panel for light, sepia and dark, background colour,
   text colour and page textures.
2. Use the **Sun** panel for brightness and blue-light warmth. Turn on
   follow-time-of-day to change warmth with the clock.
3. Turn on **E-ink mode** for flat motion-free pages.
4. Open the reader's theme maker (**My themes → New theme…**) for your own
   reader colours. A live contrast report warns about low contrast.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Shift + D` | Dark or light reading theme |

### 2.3 Moving in a book: contents, search, folds and footnotes

**What it is.** The Contents panel, search inside the book, rabbit-ear folds
that mark a page and place, footnote popups and a status bar with progress
and markers.

**Why it exists.** A long book needs more than one way back to a page. Search
finds a word. A fold marks a spot. A footnote stays on the page.

**How to use it.**

1. Open the **Contents** tab and choose a chapter.
2. Open **Find in book** and pick Contains, Whole words, Regex or Nearby
   words. Set case and accents, and search the whole book or this chapter.
   Choose a preview to open that place.
3. To add a fold, use the fold button on the page edge. The **Folds** panel
   lists them in the chosen colour. Press **Go** to open a fold and blink
   its words.
4. Click a footnote link to open the note in a small popup. Press `Esc`,
   the × or click outside to close it.
5. Click a progress dot in the status bar to jump to that fold or highlight.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Enter` / `Shift + Enter` | Find in book: next or previous match |
| `Esc` | Find in book: clear the query; or close a popup or panel |
| `↑` / `↓` | Previous or next chapter |
| `Home` / `End` | First or last chapter |

### 2.4 Focus mode

**What it is.** Focus mode hides the book page and shows one small unit of
text at a time: a paragraph, sentence, line or word. Auto-read moves through
the units at your reading pace.

**Why it exists.** Busy pages distract. One passage at a time helps you read
without losing your place, and auto-read keeps you moving.

**How to use it.**

1. Press `F`, or select text and press `F` to start from that passage.
2. Press `Space` or `Shift + Space` to pause or resume reading.
3. Press `N` or `P` (or the arrow keys) to move one unit.
4. Press `U` to change the unit. With the word unit, `Ctrl + ↑` and
   `Ctrl + ↓` set how many words light up at once (1 to 10). The words never
   cross a sentence end.
5. `Shift + ↑` and `Shift + ↓` change the auto-read speed by 5 words per
   minute. `[` and `]` change it faster.
6. `B` adds a fold at the current passage. The floating **Words: N** button
   also changes the word count.
7. Press `F` or `Esc` to leave focus mode. The exact text you were reading
   stays marked in red until focus reading starts again.
8. The `?` button opens the shortcut list for focus mode.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `F` | Start or leave focus mode |
| `Space` or `Shift + Space` | Pause or resume |
| `N` / `P` | Next or previous unit |
| `U` | Cycle the unit |
| `B` | Add a fold here |
| `Shift + ↑` / `Shift + ↓` | Auto-read speed +5 / −5 wpm |
| `Ctrl + ↑` / `Ctrl + ↓` | Words shown (1 to 10) |
| `[` / `]` | Slower or faster auto-read |
| `Esc` | Leave focus mode |

### 2.5 Auto-scroll, auto page turn and session timer

**What it is.** Three hands-free tools.

- **Auto-scroll** moves the page down by itself and shows a cassette bar for
  speed and step mode.
- **Auto page turn** turns the page after a set idle time (10 to 120
  seconds).
- **Session timer** counts down a reading session (5 to 120 minutes), beeps
  and shows a toast at zero.

**Why it exists.** Reading while eating, walking on a treadmill or resting
your hands needs a page that moves itself. A timer keeps a session to the
time you have.

**How to use it.**

1. Press `A` or the circle-arrow button to start auto-scroll. Use the bar
   for slower, pause, faster, step (Line, Page or Pixels) and exit.
2. Open the settings panel for auto page turn. Pick the idle time, or turn
   it off.
3. Set the session timer in the same area. The time left shows in the status
   bar.

Auto page turn stops while focus mode, auto-scroll, read aloud or a dialog
is open. Auto-scroll stops while read aloud is on.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `A` | Start or stop auto-scroll |
| `Space` | Pause or continue auto-scroll |
| `↑` / `↓` | Auto-scroll speed |
| `Esc` | Exit auto-scroll |

### 2.6 Read aloud

**What it is.** Text-to-speech with Edge TTS, Kokoro, Piper, Azure TTS or
the browser voice. A spoken-word highlight follows the page. It has a sleep
timer, sentence pauses and jump keys.

**Why it exists.** Read aloud helps tired eyes, long commutes and language
learners. It also lets you read while your hands are busy.

**How to use it.**

1. Press `L` or the speaker button. Pick the engine, voice and speed (0.5×
   to 2×), and set the pause sliders.
2. Reading starts at the first word of the first full line in view. Click a
   word to start there or to jump.
3. Use the cassette bar to pause, continue, change speed or stop.
4. Open the Read aloud menu for the **Sleep timer** (5, 10, 15, 30 or 60
   minutes, or end of chapter) and **Pause each sentence**.
5. `Ctrl + ]` and `Ctrl + [` go to the next or previous sentence. With
   `Shift`, they go by paragraph. `[` and `]` change the speed by 0.05×.

The browser voice needs no extra package. The server engines need the
optional packages from `install-tts.bat`.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `L` | Start or stop read aloud |
| `Space` | Pause or continue |
| `[` / `]` | Slower or faster by 0.05× |
| `Ctrl + ]` / `Ctrl + [` | Next or previous sentence |
| `Ctrl + Shift + ]` / `Ctrl + Shift + [` | Next or previous paragraph |
| `Esc` | Stop read aloud |

### 2.7 Speed reader

**What it is.** An RSVP speed reader with Spritz-style and Swift-style
display, per-book speed and word timing that gives rarer words more time.

**Why it exists.** RSVP shows one word at a fixed place, so your eyes do not
move across the line. This helps some readers read faster.

**How to use it.**

1. Press the ▶▶ button in the top bar.
2. Press `Space` to play or pause. `↑` and `↓` change the speed by 25 wpm.
3. **Restart** clears the saved word place for this chapter.
4. Press the ⏱ button to calibrate your words-per-minute pace from a short
   sample passage.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Space` | Play or pause |
| `↑` / `↓` | Speed +25 / −25 wpm |

### 2.8 Breeze Reading (hard-word hints)

**What it is.** The wind button underlines CEFR words above the level you
choose in HTML books (EPUB, MOBI, AZW3) and shows a short meaning on hover.

**Why it exists.** Language learners meet too many hard words at once. Breeze
shows which words are above your level and gives a quick meaning without a
full lookup.

**How to use it.**

1. Press the wind button in the top bar.
2. Pick **Word levels**: CEFR (B1+, B2+, C1+, C2) or IELTS (Band 5+, 6+,
   7+, 8.5+; an approximate CEFR mapping).
3. Hover an underlined word to see its short meaning.
4. Turn the switch off to remove the hints. A pulsing wind icon in the
   lower-left corner shows that the mode is on; click it to turn it off.

Breeze uses the local word file `js/cefr-words.json`. An unlisted rare word
needs one online lookup the first time.

**Shortcuts.** None. Click the wind button or its active-mode icon.

### 2.9 Creative Reading and the dandelion thesaurus popup

**What it is.** With **Creative Reading** on, hover a word in the reader for
about 0.9 seconds to open a dandelion popup. Up to 10 alternative words show
as tips around the word, with the first definition, a "More words" list and
a separate "Opposites" list. Click a tip to copy it.

**Why it exists.** A thesaurus helps you find a better word or understand a
word's family. The popup keeps the book text unchanged and works offline from
the local WordNet data.

**How to use it.**

1. Open the Breeze panel and turn on **Creative Reading**.
2. Hover a word for about 0.9 seconds. On a touch screen, long-press a word.
3. Click a tip or chip to copy that word. The popup closes when you move
   away from its edges, scroll, turn the page or click outside.
4. A dandelion icon in the lower-left corner shows that the mode is on.
   Click it to turn the mode off.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Alt + T` | Open the popup for the hovered or selected word |
| `Esc` | Close the popup |

### 2.10 Dictionary lookup and translation

**What it is.** Double-click a word or select text and press **Look up**.
The popup shows WordNet data, a cached dictionary entry, Wiktionary and
Wikipedia cards and your own web searches. **Translate** shows the page or
sentence-by-sentence bilingual translation with a transliteration line.

**Why it exists.** A reader should not need a second app to check a word or
a sentence. Cached lookups and translations work offline after the first
use.

**How to use it.**

1. Double-click a word, or select text and press **Look up**. The
   Dictionary panel shows part of speech, definitions, examples, synonyms
   and opposites from the local WordNet data, then the cached dictionary and
   web cards.
2. Add your own web searches in settings → **Dictionary & web search**, one
   `Name | URL` per line, with `%WORD%` for the word.
3. Press **Translate** for the page. Use the **Page** / **Bilingual**
   switch for sentence-by-sentence text. One eye button hides or shows all
   translations. `Esc` or the close button returns to the original text.
4. Each translated block is cached per book, chapter and language, so page
   turns redraw at once and work offline.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `D` | Look up the selected word |
| `Alt + T` | Thesaurus popup for the selected word |
| `Esc` | Close the popup or the translate band |

### 2.11 PDF page view and snapshots

**What it is.** PDFs open in a real page view with PDF.js: thumbnails, zoom,
facing and continuous pages, rotate, text selection, a snapshot tool and a
**Reflow text** switch.

**Why it exists.** A PDF is a fixed page. Text extraction loses its layout.
The page view keeps the real page and still lets you select, look up and
highlight words.

**How to use it.**

1. Open a PDF book. The page view starts by default.
2. Use the PDF toolbar for previous/next, page number, Fit page, Fit width,
   Actual size, 50–400 % zoom, single/facing/continuous layout, rotate and
   Copy.
3. Use **Snapshot** to send a dragged region, the current page or the
   selected passage to the clipboard as a PNG.
4. Turn on **Reflow text** for the text-extraction reader with full
   typography and study tools.
5. Password-protected PDFs ask for the password when they open.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Ctrl +` / `Ctrl -` / `Ctrl 0` | Zoom in, out or fit page |
| `Home` / `End` | First or last page |
| `Enter` in the page box | Jump to that page |

### 2.12 Profiles, command palette and keyboard settings

**What it is.** Profiles save the current reader settings as a named bundle.
The command palette (`Ctrl + Shift + P`) searches every action and setting.
Keyboard settings let you rebind the reader's letter keys.

**Why it exists.** One reader setup does not fit every kind of reading. A
profile switches a whole setup in one click. The palette runs any action
without hunting through menus.

**How to use it.**

1. Use the profile button in the reader header to save, apply or delete a
   profile.
2. Press `Ctrl + Shift + P` to open the palette. Type to filter. Use the
   arrow keys or `Page Up` / `Page Down` to move, `Enter` to run, `Esc` or
   an outside click to close.
3. Open Settings → **Keyboard**. Press **+** beside an action and type the
   keys. An action can have several combinations. Press **Reset shortcuts**
   to go back.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Ctrl/Cmd + Shift + P` | Open or close the command palette |
| `?` | Open or close the Help overlay |
| `Esc` | Close any overlay or panel |

---

## Part 3 — Study and sharing tools

### 3.1 Highlights, notes, styles and reading presets

**What it is.** Highlights in four colours plus a custom colour, three styles
(highlight, underline, squiggly), notes, a Marks list with search and
export, and reading presets that set a label set for each book.

**Why it exists.** A plain highlight says "this matters". A label says why it
matters — a theme, a character, a fact. Presets give you the right labels
for the kind of book you read.

**How to use it.**

1. Select text. Use the selection bar for style, colour, label and note.
2. `H` highlights the selection. `Shift + N` highlights it and opens a note.
3. Open the **Marks** tab to see, search and filter every mark. Click a
   mark to jump back; its words blink in their own colour.
4. Choose a preset from the preset menu (Standard, Study, Fiction, Memoir,
   Technical, Self-Help, Spiritual). Press **Edit** to make, copy, change
   or delete your own presets, with your own categories, labels, colours,
   tags and styles.
5. Export marks as Markdown, HTML, Text, Obsidian, Joplin or Notion.
6. Delete a mark and press **Undo** in the toast within ten seconds to bring
   it back.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `H` | Highlight the selection |
| `Shift + N` | Highlight and add a note |
| `C` | Make a flashcard from the selection |
| `D` | Look up the selected word |

### 3.2 Flashcards and vocabulary review

**What it is.** Flashcards made from the book, a study overlay, review boxes
(Again / Hard / Good) with due dates, and a vocabulary list with a master
list across all books.

**Why it exists.** Looking a word up once does not make it stick. Spaced
review shows a card again on the day you are likely to forget it.

**How to use it.**

1. Select text and press `C` to make a flashcard, or use the **Cards** tab.
2. Use **Study** to review. Press `Space` or `Enter` to flip. Use the arrow
   buttons or keys for the next card. Press `1`/`A`, `2`/`H` or `3`/`G` for
   Again, Hard or Good.
3. Use the checkboxes, **Select all** and **Delete selected** to remove
   several cards at once.
4. Save words to Vocabulary from the dictionary popup. Press **+ Master** to
   add a word to the master list.
5. Export this book or the master list as Anki, CSV, JSON or Markdown.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Space` or `Enter` | Flip the card |
| `←` / `→` or `Page Up` / `Page Down` | Previous or next card |
| `1` / `A`, `2` / `H`, `3` / `G` | Grade Again, Hard or Good |

### 3.3 Quotes, quote cards and the master quote list

**What it is.** Save a quote from a book, keep a list of quotes across books,
and make a shareable quote-card image with a QR link.

**Why it exists.** Some lines are worth keeping and sharing. A quote card
turns a passage into an image for a message or a post.

**How to use it.**

1. Select text and press the quote button in the selection bar. Add an
   optional speaker and note.
2. Open the **Quotes** tab to edit, delete or export quotes. Press
   **+ Master** or **+ All** to copy quotes to the master list.
3. Press the quote-mark button in the reader top bar to open the quote-card
   maker. Choose a layout, typeface, colour, border and card shape, and
   download or share as JPG, PNG or WebP.
4. Turn the QR link on or off on the card.

**Shortcuts.** None. Use the selection bar and buttons.

### 3.4 Summary notebook

**What it is.** One summary per chapter plus a whole-book summary, saved per
book and exported as Markdown or HTML.

**Why it exists.** A summary you write in your own words makes a book easier
to remember and to find again.

**How to use it.**

1. Open the **Summary** tab in the reader, or press **Summary** on a library
   book row. The notebook also opens for a book the reader cannot open.
2. Paste a chapter summary. A second summary for the same chapter asks
   first, then replaces the old text.
3. Add the whole-book summary.
4. Use the search box to find a chapter by name or by a word in its summary.
   Click the result to open that chapter.
5. Download as Markdown or HTML, or open it as a web page.

**Shortcuts.** None. Use the buttons.

### 3.5 Zettelkasten notes

**What it is.** Atomic notes kept across all books. Each note has its own
id, a title, a body, tags and links to other notes. The card list shows the
newest note first, the backlinks of each note, and the source book and
chapter.

**Why it exists.** An idea often connects to ideas from other books. The
Zettelkasten keeps ideas apart from single books, so links between them
become visible. One idea per note also makes the idea easy to find and to
reuse.

**How to use it.**

1. Open a book in the reader. Click the **Z** icon in the side panel rail.
   The icon shows the note count, such as `(12)`.
2. Press **+ Zettel**. The dialog shows the current book and chapter. Write
   a title, the text, tags (space separated) and links to other note ids
   (space separated). A new note keeps this source book and chapter.
3. Press **Save zettel**. A note needs a title or some text. Each new note
   gets its own id. The card shows the id, body, tags as `#tag`, links as
   `[[id]]`, backlinks (notes that link to this note) and the source book
   and chapter.
4. Press **Edit** or **Delete** on a card to change or remove a note.
   Delete asks first.
5. Use the **Export zettels** row to export the whole box as **Markdown**,
   **JSON** or **CSV**. The export includes notes from every book.

Notes save on the server, so every browser sees the same box. A full backup
in Settings → **Your data** also keeps the Zettelkasten.

**Shortcuts.**

| Key | Action |
|-----|--------|
| `Ctrl + Enter` | Save the open zettel dialog |
| `Esc` | Close the zettel dialog without saving |

### 3.6 Mind map

**What it is.** A Tony Buzan style mind map of the whole book or of each
chapter. It has curved, tapered, coloured branches, a central topic and one
keyword per node. It offers 8 templates, 34 colour shades, four node shapes,
branch thickness, collapse, PNG export, PDF export in landscape or portrait,
and one PDF with all maps of the book.

**Why it exists.** A map shows the shape of a book at a glance. Keywords and
branches help you remember structure better than a page of notes.

**How to use it.**

1. Click the linked-circles **Mind map** icon in the side panel rail.
2. Pick a scope: **Whole book** or **This chapter**.
3. Pick a template: Book overview, Chapter map, Character study, Theme
   study, Problem solving, 5W1H, Word or concept or a blank map.
4. Add a node, drag it, edit it, delete it or reset the map. A delete of a
   parent warns how many child nodes are attached and deletes them too. Reset
   asks two times.
5. Pick a node and set its shape (circle, rectangle, ellipse, underline) or
   colour. Use the **Lines** slider to change branch thickness.
6. Press **+** on a branch to collapse it, with a count badge. Press
   **Pop out** for a larger window; **Back to panel** or `Esc` returns.
7. Export as PNG or PDF (landscape or portrait), or **All maps PDF**.

Maps save on the server with the book's notes and highlights. The editor
always uses a light canvas.

**Shortcuts.** Click a node first, then use these keys.

| Key | Action |
|-----|--------|
| `Insert` or `Ctrl + Enter` | Add a child branch |
| `Enter` | Add a sibling branch |
| `F2` | Edit the node |
| `Delete` or `Backspace` | Delete the node and its children |
| `←` | Select the parent node |
| `→` | Select the first child, or open a folded branch |
| `↑` / `↓` | Move between sibling nodes |
| `Shift + Alt + ↓` / `Shift + Alt + ↑` | Collapse or expand the selected branch |
| `Esc` | Collapse the pop-out window |

### 3.7 Export and backup

**What it is.** Exports for marks, notes, cards, words, quotes, the summary
notebook, the Zettelkasten and the mind map. One zip backup and restore of
your app data in Settings → **Your data**.

**Why it exists.** Your study material should work in other tools and
survive a new computer.

**How to use it.**

1. Use the export row in each side panel tab: Markdown, HTML, Text, EPUB,
   Obsidian, Joplin, Notion, CSV, JSON or Anki.
2. Use Settings → **Your data** → **Export .zip** for a full backup and
   **Import .zip…** to restore it.

**Shortcuts.** None. Use the buttons.

---

## Part 4 — Extras

### 4.1 Moon+ Reader sync

**What it is.** Import of Moon+ Reader highlights, bookmarks and reading
place. The reader also writes its own place and folds back to Moon+.

**Why it exists.** Some readers use Moon+ on a phone and Calibre Crawler on a
computer. The sync keeps the place and marks together.

**How to use it.**

1. Use `Moon-Sync.bat` on Windows (it runs from `CC.bat`), or import a
   Moon+ export file.
2. Moon+ bookmarks become folds. The Moon+ place opens at the same spot.
3. A book started on Moon+ joins Continue reading and opens in its own
   window.

Everything is optional and does nothing when the Moon+ folder is missing.

**Shortcuts.** None.

### 4.2 Offline reading and the PWA

**What it is.** The app installs as a PWA. Opened chapters, the book
manifest and its stylesheet are kept in the browser. The library and reader
open with no network.

**Why it exists.** A local app should keep working without a connection.

**How to use it.**

1. Use the browser install button ("Install app") to add the app.
2. Opened chapters stay in the browser database `crawler-offline`. Up to 600
   chapters per book are kept; the oldest go first. Pictures are not saved.
3. When a new version is ready, press **Reload** on the update prompt.
4. If the page looks old, press `Ctrl + Shift + R`.

**Shortcuts.** None.

---

## Full keyboard shortcut sheet

### Library

| Key | Action |
|-----|--------|
| `/` or `Ctrl/Cmd + K` | Focus the search box |
| `↓` or `j` | Next book |
| `↑` or `k` | Previous book |
| `Enter` | Open the selected book |
| `E` | Edit the selected book |
| `F` | Show the selected book's folder |
| `Esc` | Clear the selection, or close the open menu or dialog |

### Reader

| Key | Action |
|-----|--------|
| `←` / `→` or `Page Up` / `Page Down` | Turn the page |
| `↑` / `↓` | Previous or next chapter |
| `Home` / `End` | First or last chapter |
| `Space` | Next page when no text is selected |
| `A` | Auto-scroll on or off |
| `L` | Read aloud on or off |
| `[` / `]` | Read aloud slower or faster |
| `S` | Show or hide the side panel |
| `F` | Focus mode |
| `Esc` | Close a panel or popup, stop auto-read or read aloud, leave focus mode |
| `?` | Help overlay |
| `Ctrl + Shift + P` | Command palette |
| `Shift + =` / `Shift + -` | Bigger or smaller text |
| `Shift + D` | Dark or light reading theme |
| `Alt + T` | Dandelion thesaurus popup for the hovered or selected word |

### Selection

| Key | Action |
|-----|--------|
| `H` | Highlight |
| `Shift + N` | Highlight and add a note |
| `C` | Make a flashcard |
| `D` | Look up the word |

### Focus mode

| Key | Action |
|-----|--------|
| `Space` or `Shift + Space` | Pause or resume |
| `N` / `P` | Next or previous unit |
| `U` | Cycle unit |
| `B` | Add a fold |
| `Shift + ↑` / `Shift + ↓` | Auto-read speed +5 / −5 wpm |
| `Ctrl + ↑` / `Ctrl + ↓` | Words shown (1 to 10) |
| `[` / `]` | Slower or faster auto-read |
| `Esc` or `F` | Leave focus mode |

### Find, PDF, speed reader and study cards

| Where | Key | Action |
|-------|-----|--------|
| Find in book | `Enter` / `Shift + Enter` | Next or previous match |
| Find in book | `Esc` | Clear the query |
| PDF page view | `Ctrl +` / `Ctrl -` / `Ctrl 0` | Zoom in, out or fit page |
| PDF page view | `Home` / `End` | First or last page |
| PDF page view | `Enter` in the page box | Jump to that page |
| Speed reader | `Space` | Play or pause |
| Speed reader | `↑` / `↓` | Speed +25 / −25 wpm |
| Flashcards and vocabulary | `Space` or `Enter` | Flip the card |
| Flashcards and vocabulary | `←` / `→` or `Page Up` / `Page Down` | Previous or next card |
| Vocabulary | `1`/`A`, `2`/`H`, `3`/`G` | Grade Again, Hard or Good |
| Read aloud | `Ctrl + ]` / `Ctrl + [` | Next or previous sentence |
| Read aloud | `Ctrl + Shift + ]` / `Ctrl + Shift + [` | Next or previous paragraph |
| Mind map | `Insert` / `Enter` / `F2` / `Delete` | Add child, add sibling, edit, delete |
| Mind map | `←` / `→` / `↑` / `↓` | Move between nodes |
| Mind map pop-out | `Esc` | Collapse the window |
| Any overlay | `Esc` | Close it |

The reader's letter keys, text size, theme and help keys can be rebound in
Settings → **Keyboard**.
