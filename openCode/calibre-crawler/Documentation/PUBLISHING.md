# Publishing Calibre Crawler — baby steps

> Last updated: 2026-12-22

Two posts (MobileRead and Reddit) and one download. That is the whole job.
Nothing here changes the app; it is all text, a zip and a few screenshots.

Do the sections in order. Section 1 takes two minutes, sections 4 and 5 are the
actual posting, and section 6 is what you say about Linux.

---

## 1. Make the one file other people download

1. Open the `calibre-crawler` folder.
2. Double-click **`pack-ship.bat`** (or run `py -3 pack_ship.py`).
3. It prints `Created: ...\calibre-crawler-ship-<date>-<time>.zip`. The zip is
   written **next to** the app folder, in `D:\myTraining\openCode\`, not inside it.
   A current build is **267 files, about 4.1 MB**, including `run.sh` for Linux.
4. Open the zip and check three things with your own eyes:
   - `calibre-crawler/SHIP-README.txt` is there (that is the recipient's
     instructions).
   - `calibre-crawler/config.example.json` is there.
   - There is **no** `config.json`, no `reader-state.json`, no `user/` folder,
     no `shelves.json`. Those are yours and must not ship.
5. Keep this exact zip. Both posts link to the same file.

The packer is an allowlist: it only takes the program, the three pages
(library, reader and summary notebook), the header wordmark, the icons, the
launchers and `vendor/` + `js/`. If you ever add a file the app needs at
runtime, add it to `INCLUDE_FILES` in `pack_ship.py` and to `REQUIRED`, and to
`COPY_FILES` in `install.py`, or it will be silently left out. `notebook.html`
and `header-text.svg` were left out once, and a ported copy lost its notebook
page and its header wordmark. `tts_reader.py`, `moon_import.py`,
`Moon-Sync.bat` and `install-tts.bat` are in those lists now: `server.py`
imports the first two at start, so an old zip without them would not start.

`LICENSE` ships in the zip. Say in the post in one sentence what people may do
with the app (for example "MIT licence" or "free to use, please ask before
redistributing").

---

## 2. Gather 4–6 screenshots

You already have usable ones in `Documentation/screenshots/`:

| File | Shows |
|------|-------|
| `Documentation/screenshots/screenshot_theme2.png` | the library with a theme applied |
| `Documentation/screenshots/screenshot_theme_dropdown.png` | the 67-theme gallery |
| `Documentation/screenshots/screenshot_libraries_modal.png` | the multi-library view |
| `Documentation/screenshots/screenshot_libs2.png` | library browsing |
| `Documentation/screenshots/screenshot_theme3.png` | another theme |
| `Documentation/screenshots/focus_v7.png` / `focus_final.png` | focus mode in the reader |

Rules for the images:

1. **Look at each one before uploading.** They are of your real library: if a
   book title, author or a `D:\myEbooks\...` path is visible and you would
   rather it were not, crop it or take a fresh screenshot with a throwaway
   library.
2. No desktop taskbar, no other windows, no personal file names.
3. PNG is right; do not upscale. 1200–1600 px wide is plenty.
4. Upload images **to the post itself** (MobileRead attachment / Reddit image
   upload), do not link to `imgur`-style pages that can expire.

---

## 3. Write the announcement once, then paste it twice

Keep the text in a plain file so you can edit and re-post it for the next
version. Below is ready to paste; fill the four `[SQUARE BRACKETS]`.

### Title

- MobileRead: `[Windows] Calibre Crawler — fast faceted search and a study reader for a Calibre library (free, local)`
- Reddit: `I built a local search + reader for my Calibre library — 67 themes, focus mode, flashcards, no cloud`

### Body (long version, for MobileRead)

```
Calibre is a wonderful librarian but a heavy way to just look something up and
read a chapter. Calibre Crawler is a small local app I wrote for my own library
and have tidied up to share.

WHAT IT IS
- One Python process on your own computer; you use it in your browser at
  127.0.0.1. No account, no cloud, no telemetry, no internet needed after install.
- Python 3 only for the app itself. Read aloud works at once with the browser
  voice; an optional `install-tts.bat` adds online Edge and local Piper voices
  (needs the internet once).
- It reads your libraries' metadata.db in read-only mode. The optional
  metadata editor saves through Calibre's own `calibredb` tool (Calibre is
  closed first) and writes the metadata into the book files.

LIBRARY
- Faceted search across one library or all of them: author, series, tag,
  publisher, language, format, dates, plus a query syntax (title:, author:,
  tag:, pub:1960-1980, + / - and OR).
- Saved searches and recent queries; List, Covers and Mosaic book views; a
  detail panel with the full metadata record, a formatted description and
  actions (open, external viewer/editor, folder, Summary notebook, Favorites,
  To be read, mark unread).
- Continue-reading, Favorites and "To be read" shelves above the grid, with
  card/list views, folding, Freeze and a "See all" shelf view.
- Review view (metadata gaps, missing files, possible duplicates) and a
  Statistics view (totals, formats, ratings, decades, per library).
- A reading record of minutes read, pages turned, daily streak and the last
  seven days; read and unread marks.
- 67 app themes, every one checked for WCAG 4.5:1 text contrast; a theme
  maker grouped by app area; a backup of all your data as one zip file;
  "Check for updates" only when pressed.
- Optional HTTPS with a self-made certificate (--https).

READER
- Opens EPUB, MOBI, AZW3 and PDF from the same place you found them. PDF has
  a real page view: zoom, fit page/width, single/facing/continuous, rotate,
  text selection, snapshots, password-protected PDFs, and a reflow mode.
- Paged or continuous layouts, 1–3 columns, typography controls, page-turn
  animations, reader feels (Classic, Play Books, iBooks, Paper, E-ink),
  light/sepia/dark page themes, custom page and text colours, paper and custom
  texture backgrounds, image fitting, blue-light filter, brightness and a
  perception expander (guide lines).
- Focus mode: dims everything but the passage you are on, paragraph / sentence /
  line / word, with auto-read at your own WPM; a speed reader (Spritz/Swift)
  with word-frequency timing, per-book WPM, resume and a WPM calibration tool.
- Auto-scroll with a cassette bar (line/page/pixels, speed 1–30); auto page
  turn (10–120 s); a reading session timer with alarm.
- Search inside the book (contains, whole words, regex, nearby words).
- Highlights in four colours plus a custom colour, notes, and rabbit-ear folds
  (bookmarks) with text anchors, colours and Go-to blink; Undo for deletes.
- Flashcards with study mode, spaced-review boxes (Again/Hard/Good) and
  Anki/CSV/JSON export; bulk actions (Select all, Delete selected).
- Word lookup (cached for offline use) with a vocabulary builder and a master
  vocabulary list, spaced review, bulk actions, collapse arrow, and "already in
  Vocabulary" meaning updates; + Master only when the word is not in the master
  list; Anki/CSV/JSON (and Markdown for the master list) export.
- Quotes collection ("best things said"): select text, keep it with an optional
  speaker line and note, Quotes tab with Edit/Delete, master quote list across
  books, and Markdown/HTML/EPUB export.
- Summary notebook per book (Markdown/HTML/EPUB export, search).
- Read aloud: browser voice, or Edge / Kokoro / Azure / Piper voices with full
  voice lists, 0.5×–2× speed (live and with [ / ]), pause sliders for sentence,
  dash and paragraph, word highlight, page follow and start from the view or a
  clicked word.
- Translate the page in view (Google Translate), translate a selection, quote
  card image maker, notes search and Marks/Notes export to Markdown, HTML, Text,
  Obsidian, Joplin and Notion.
- Profiles (named setting bundles), per-book settings, side panel on the left
  or right, 67 app themes and custom reader themes (export as Moon+ .mrthemes),
  rebindable keyboard shortcuts and a section-wise Help overlay.
- Moon+ Reader sync: highlights, bookmarks (as folds) and the saved place come
  in from the Moon+ Dropbox folder; the reading place and folds go back.
- Offline reading: opened chapters, the manifest and the stylesheet are kept
  in the browser (IndexedDB), so the saved copy of a book opens with no server
  or network.
- Everything is kept per book: position, marks, cards, words, quotes,
  summaries, fonts, theme and settings.

REQUIREMENTS
- Windows 10 or 11, and Python 3.8 or newer.
- Linux: unzip and run `./run.sh`; `./run.sh --install-menu` puts it in the
  application menu, and `python3 install.py` installs it the way install.bat
  does on Windows.

INSTALL (Windows)
1. Unzip anywhere.
2. Install Python 3 from python.org once (tick "Add python.exe to PATH").
3. Double-click install.bat. It copies the app to
   %LOCALAPPDATA%\Calibre Crawler, finds your Calibre libraries, adds a desktop
   and Start-menu shortcut, and opens the app.
   Later: launch it from the "Calibre Crawler" shortcut. Re-running install.bat
   updates the program and keeps your config and reading state.
4. Optional: double-click install-tts.bat once for the Edge and Piper
   read-aloud voices. The browser voice works without it.

INSTALL (Linux)
1. Unzip anywhere.
2. Run ./run.sh — it starts the app and opens the page in your browser.
   ./run.sh --install-menu adds "Calibre Crawler" to the application menu (and
   --remove-menu takes it out again).
   python3 install.py does the whole install instead: it copies the app to
   ~/.local/share/Calibre Crawler, adds the menu entry and starts it.
   Optional read-aloud voices: pip install edge-tts piper-tts (the browser
   voice works without it).

DOWNLOAD
[SQUARE BRACKET: link to the zip, or attach it to this post]

No administrator rights are needed and nothing is installed as a service. The
.bat files are unsigned, so Windows SmartScreen may ask once — "More info" then
"Run anyway"; or skip them and run `python server.py --open` yourself.

KNOWN LIMITS
- DRM-protected books cannot be opened.
- MOBI/AZW3 opening uses Calibre's own ebook-convert, so Calibre must be installed.
- Comics and other formats open in whichever external viewer you set.
- Reader state is ordinary JSON next to the app, not encrypted.
- [SQUARE BRACKET: licence, e.g. "MIT-licensed" / "free to use, please ask
  before redistributing"]

It is early and I would rather hear what breaks than keep polishing it in
private. Bug reports, "this is how I would search" and screenshots of your own
library are all welcome in this thread.
```

### Body (short version, for Reddit)

```
[One or two sentences on why you made it.]

What it does: [3–5 bullets — faceted search and shelves, 67 themes, reader
for EPUB/MOBI/AZW3/PDF, focus mode and read aloud, flashcards / vocabulary /
quotes, Moon+ sync and offline reading.]

What it is not: no account, no cloud, no sync, no telemetry. One Python process
on your machine, Python 3 only (browser read-aloud built in), libraries opened
read-only; metadata edits go through `calibredb`.

Windows: unzip, install Python 3 once, double-click install.bat. It finds your
Calibre libraries and puts a shortcut on the desktop.
Linux: unzip and run `./run.sh` (`./run.sh --install-menu` puts it in the menu).

Download: [SQUARE BRACKET]
Screenshots: [the ones from section 2]
Licence: [SQUARE BRACKET]

Happy to answer anything, and I would love to know what your library has that
makes this fall over.
```

**Say it is yours.** "I wrote this" in the first two lines is what keeps these
posts welcome; a promotional tone without that is what gets them removed.

---

## 4. MobileRead — step by step

1. **Sign in** (or register and confirm the email) at
   <https://www.mobileread.com/forums/>. Use a normal account, not a brand name.
2. **Read the two rules pages before posting**, five minutes:
   - The forum rules, section 5 "Advertising and Promotion", and section 8 on
     links: <https://www.mobileread.com/forums/faq.php?faq=vb_faq>
   - The **Promotion Posting Guidelines** thread linked from those rules. It is
     short and it is the text a moderator will judge your post by.
   The two things that matter: announcements are supposed to go through the
   promotion area rather than being scattered, and URL shorteners are banned.
3. **Pick the forum.** Comparable third-party Calibre tools live in
   **Calibre → Related Tools**: <https://www.mobileread.com/forums/forumdisplay.php?f=238>
   (it is described as "third party applications that integrate, or are used in
   conjunction, with calibre"). If the guidelines tell you announcements belong
   in **Self-Promotions** instead:
   <https://www.mobileread.com/forums/forumdisplay.php?f=226>
   Post it **once**, in the one you chose. If a moderator moves it, thank them
   and carry on in the new place — do not open a second thread.
4. **Check the title format used by neighbours** in that forum (they mostly read
   like `[Windows] Name — one-line description`). Use it.
5. **New Thread** → paste the title → paste the long body from section 3.
6. **Add the screenshots** with the attachment manager, inline where they make
   sense (library first, then the theme gallery, then the reader).
7. **Add the zip** as an attachment if the forum accepts 4 MB, otherwise paste
   the download link on its own line. Never a shortened link.
8. **Post**, then open the thread and **subscribe to it** so replies reach you.
9. **Come back the same day** and answer everything, even "does it work on
   Kobo?" with a plain "no, it runs on the computer". Silence reads as
   drive-by spam.
10. **For the next version**, edit your first post (add
    `Edit 2026-12-20: version 2 — ...` at the bottom) and post one short reply
    saying what changed. Do not bump with "any interest?".

---

## 5. Reddit — step by step

1. **Use your normal account.** A brand-new account posting one link is the
   textbook spam pattern.
2. **Read the rules of the sub you chose** before posting. For
   **r/Calibre** (<https://www.reddit.com/r/Calibre/>) the ones that apply:
   - self-promotion is allowed but the sub asks for Reddit's **1:10 guideline**
     (about one post of your own content per nine ordinary contributions), and
     it asks you to take part in the community;
   - "no unapproved advertising or excessive promotion";
   - posts must be about Calibre or tools for it — this one is, so say
     "for Calibre libraries" early and clearly.
3. **Be a person there first.** Before posting, spend a day or two answering a
   couple of ordinary questions in the sub. That is the 1:10 rule in practice.
4. **Choose the sub.** r/Calibre is the direct audience. A second sub (for
   example a self-hosting or ebook one) only if the audience is genuinely
   different — and **not on the same day**.
5. **Create the post**: title from section 3, body from the short version, then
   **upload the images to Reddit itself** rather than linking off-site, and put
   the download link in the body (not the title).
6. **Flair it** with whatever the sub offers for tools/software.
7. **Answer every comment for the first day.** Edit the post to add a line like
   `Edit: thanks — known issue on Windows 11 with X, fix coming` rather than
   replying the same thing twenty times.
8. **Do not**: post the same text in five subs at once, DM people the link,
   ask for upvotes, or make a second account to praise it.

---

## 6. Linux — what is true today

Read this before you write "cross-platform" in a post, because only Windows
ships a double-click installer. **macOS is out of scope**: it is not supported,
not tested, and the post should not mention it. Linux is supported, through
`run.sh` rather than a `.bat`.

**Starting it:** unzip, then from the `calibre-crawler` folder

``` bash
./run.sh                    # start it and open the page in the browser
./run.sh --port 9000        # anything server.py takes goes through
./run.sh --install-menu     # "Calibre Crawler" in the application menu
./run.sh --remove-menu      # take it out again
```

`run.sh` finds `python3` itself and, when there is none, prints the one-line
package command for Debian/Ubuntu, Fedora and Arch instead of dying in a
traceback. The menu entry is written to
`~/.local/share/applications/calibre-crawler.desktop` (honouring
`XDG_DATA_HOME`) with an absolute `Exec` back to that `run.sh`, so it keeps
working even though the folder is not on `PATH`.

**Installing it:** `python3 install.py` is the Linux equivalent of
`install.bat` — it copies the app to `~/.local/share/Calibre Crawler`, writes
the same menu entry and starts it. `--dir`, `--roots`, `--ask`,
`--no-shortcuts` and `--no-launch` behave as they do on Windows.

**What already works:** Calibre's settings in `~/.config/calibre` are read, so
the libraries appear without editing `config.json`; `ebook-viewer`,
`ebook-edit` and `ebook-convert` come off `PATH` (`/usr/bin`), so the
external-viewer and MOBI/AZW3 paths work; "Show folder" calls `xdg-open`,
the right command there. The file-picker dialog needs `tkinter`
(`sudo apt install python3-tk` on Debian/Ubuntu, `python3-tkinter` on Fedora;
`tk` ships it on Arch).

**Still Windows-only:** `CC.bat`, `install.bat`, the PowerShell shortcut maker
and the browser-picker (`CC.bat --choose-browser`, which answers "browser
picking is Windows-only"). Set `PREVIEW_BROWSER` in the environment instead, or
let the app open the default browser.

`run.sh` and the Linux branch of `install.py` have not been run on a real Linux
machine here — they are checked by reading them and by packing them (`bash -n`
passes, and the zip carries LF endings and mode 755 for `run.sh`, which is what
unpackers otherwise get wrong). So in a post, say **"Windows installer; Linux
from `run.sh`"**, not "cross-platform".

---

## 7. Pre-flight checklist

Tick all of these before the first post goes up.

- [ ] `pack_ship.py` ran and printed `Files packed: 267`, and the zip has
      `run.sh`, `notebook.html`, `header-text.svg`, `tts_reader.py`,
      `moon_import.py`, `Moon-Sync.bat` and `install-tts.bat`.
- [ ] The zip has `SHIP-README.txt` and no `config.json` / `user/` / `reader-state.json`.
- [ ] I installed from that exact zip into a temp folder once and it opened.
- [ ] Four to six screenshots, looked at one by one, nothing personal visible.
- [ ] Title and body pasted into a text file, brackets filled in.
- [ ] Licence sentence decided and present.
- [ ] MobileRead rules + Promotion Posting Guidelines read.
- [ ] r/Calibre rules read; I have contributed there before posting.
- [ ] Download is a plain, permanent link (or a forum attachment) — no shortener,
      no account wall, no expiring file host.
- [ ] I have an hour free after posting to answer replies.

---

## 8. The first week after

1. Answer every reply the same day if you can; a "not yet, but it is on the
   list" is a good answer.
2. Keep one list of reported bugs, in `Documentation/BUILD_LOG.md` or a note.
3. Fix the small ones, bump the service-worker cache, re-run `pack_ship.py`,
   and post a short reply with the new zip. Edit the first post so a newcomer
   sees the latest version without reading the thread.
4. Do not argue with "why not just use Calibre's content server?". Answer once,
   factually (this reads the library directly and is a reading app, not a
   server), and move on.
