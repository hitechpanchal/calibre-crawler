# Next ideas for Calibre Crawler

Written 2026-12-11, sorted by cost: the cheapest idea is first. Nothing here
is started. Each idea says what it is, why it is worth doing, and what it
costs.

**The cost scale.** Small is under a day of work. Medium is one to three days.
Large is more than that, and it comes with a design choice that is hard to
undo.

---

## 1. Undo for a delete - small - DONE

**State.** Done in `js/reader-main.js`: `toastUndo()` puts an Undo button in
the toast for ten seconds, and a deleted highlight, note, card or word comes
back with the same id.

**What.** After you delete a highlight, a note, a card or a word, show
"Deleted - Undo" in the toast for about ten seconds. Keep the record in
memory until the time runs out.

**Why it is worth it.** Delete is one click and it is final. One wrong click
on a card you wrote by hand hurts. The toast already exists; it only needs a
button and a copy of the record.

---

## 2. A loading banner while the libraries load - small - DONE (console)

**State.** Done in `server.py`: `startup_banner()` prints the wordmark, then
`counts_for()` prints one line per library. Steps 2 and 3 of this idea (a
splash page, then the in-app banner) are still open, and idea 14 covers them.

**What.** Show a moving wordmark and a line of progress while the server
counts the books.

**Why it is worth it.** The browser opens only after the count. On a slow
disk the screen shows a black window for a long time, and a user can think
the PC has hung. `CC.bat` runs `python server.py --open`, the server takes the
port, then `resolve_libraries()` and `counts_for()` read every `metadata.db`
(lines 4267-4268), and the browser opens last (line 4296). The count already
walks each library in a loop, so it can print "3 of 7" as it goes.

**Three ways, in order of cost:**
1. Console banner and a spinner while the count runs. No new files. A turning
   line in an old Windows console can look rough.
2. A splash page with an animated wordmark, opened first. It asks the port
   every second and jumps to the app when the answer comes. Two tabs open, or
   one tab that changes address.
3. The page answers at once and counts in the background, and the banner
   lives inside the app (see idea 14). One tab, real progress, and a phone on
   the network sees the same wait.

**Start with 1.** It is half a day of work and it removes the worry.

---

## 3. Review boxes for flashcards - small

**What.** Give the book's flashcards the same review boxes the vocabulary
already has: Again / Hard / Good, with a due date and a "cards due today"
count.

**Why it is worth it.** `server.py` already keeps Leitner boxes for
vocabulary, so the hard part is written. Today a flashcard deck only moves
forward and back, so nothing tells you when to study.

---

## 4. A translation cache per chapter - small - DONE

**State.** Done in `js/reader-main.js`: every translated block is kept per
book, chapter and language in localStorage, capped at 400 entries.

**What.** Keep every translated block by book, chapter and language, and
redraw from the cache.

**Why it is worth it.** The band calls the free Google endpoint again on
every draw, so a page turn, a column change or a theme change can spend
seconds and network for text you already saw. A cache makes the band feel
instant, works after a short network drop, and sends fewer words to Google.

---

## 5. One-file export and import of your own data - small

**What.** One button that writes a single zip with `user/reader-state.json`
(highlights, notes, cards, vocabulary, folds, positions), `shelves.json`,
`searches.json`, `unread.json` and the custom theme images. A second button
reads it back on another machine.

**Why it is worth it.** The porting work already proved the program is easy to
move; your own marks are the part that does not move yet. This is also the
cheapest safety net: one file to keep before any risky change or a new PC.

---

## 6. A small reading record - small

**What.** Pages read, minutes read and a simple streak, kept per book and per
day, shown in the Marks panel.

**Why it is worth it.** It is a pleasant reason to come back, and the reader
already tracks position and time. It is cheap, but it changes nothing about
how well you read or study, so it sits below the ideas that do.

---

## 7. Download the summary as an EPUB - small - DONE

**State.** Done: `reader.py` builds the EPUB, and the Summary panel has an
EPUB button beside Markdown and HTML.

**What.** One button in the Summary panel that writes a small EPUB of the
whole-book summary and the chapter summaries, with the book's title, author
and a contents list, saved to the downloads folder.

**Why it is worth it.** The summaries are the part you wrote to read again
later, and today they live only inside this app. An EPUB opens on a phone, on
an e-reader and in Calibre, and it keeps the chapter order. The text is
already on the server (`summary.overview` and `summary.chapters`), so the work
is a writer of the format, not a new place to keep data: `mimetype`,
`META-INF/container.xml`, `content.opf`, `nav.xhtml`, one XHTML page per
chapter. Python's `zipfile` is in the standard library, and the export routes
(`/api/reader/export`) already write a file to the browser.

**The catch.** An EPUB has rules. The `mimetype` file must be the first entry
and stored without compression, or some readers refuse the file. The chapter
text is pasted plain text, so blank lines become paragraphs and `&`, `<` and
`>` must be escaped. A cover can wait.

---

## 8. Open the app in its own window - small - DONE

**What.** Start the app in a window with no tabs and no address bar. Edge and
Chrome both take `--app=<url>`, so `CC.bat` can pass the browser it already
remembers in `browser.txt` plus `--app=http://127.0.0.1:8765/reader`.

**Why it is worth it.** This is most of the "small browser of our own" feel
for almost no work. The bloat you see is the browser frame, not the page.
`browser.txt` and `PREVIEW_BROWSER` already pick the browser, and
`open_browser()` already starts an external program with the address.

**The catch.** The window still belongs to Edge or Chrome. It has no back
button and no way to keep a second book open in a second window unless we ask
for another process.

---

## 9. Bulk actions in the side panel - medium

**What.** A select box on each card, plus "select all", then one Delete or one
Move for the chosen rows. Start with flashcards and vocabulary.

**Why it is worth it.** Cleaning a deck of forty cards one click at a time is
slow. The panels are already lists of cards, so this is mostly UI.

---

## 10. Start with the machine and keep running - medium

**What.** An option to start the server when the machine starts, and keep it
running with no window open (a Windows scheduled task, a systemd unit on
Linux).

**Why it is worth it.** A server on the shelf is only useful if it is up when
you pick up the phone. The code is small, but the care is not: it must survive
an update, and it needs a clear "how to remove it" note.

---

## 11. HTTPS with a self-made certificate - medium

**What.** An optional secure mode: a certificate made on first run, trusted
once per device.

**Why it is worth it.** It is the missing key for the offline cache, the
"install to home screen" icon, and for a browser that refuses some features
on a plain network address. It also protects your notes on a shared Wi-Fi.
The "trust this certificate" step needs a clear note for the reader, and that
is the real cost.

---

## 12. Read a chapter offline - medium

**What.** Store the current chapter's HTML in the browser (IndexedDB) so the
reader opens it when the server is off or the network is gone.

**Why it is worth it.** The service worker caches the page shell only, not
the book. On a laptop away from the house, the reader shows an empty page.
This is what makes the app a real offline reader. It needs idea 11 on any
address other than `localhost`.

---

## 13. Serve the app to the local network - medium

**What.** Run the app on one machine as a small server, and open it from
another device on the same Wi-Fi or cable network.

**Why it is worth it.** It is the feature you asked for, and it turns the
reader into something you can use from the sofa. A low-end PC is enough: the
server is Python standard library only, and it reads the Calibre database in
read-only mode.

**Where it stands today.** Part of the work is already there:
- `server.py` takes `--host`, so `python server.py --host 0.0.0.0 --port 8765`
  already listens for other machines.
- But `do_POST()` refuses a request unless its `Origin` is
  `127.0.0.1:<port>` or `localhost:<port>` (about line 2715). Saving a note,
  a card or a setting from another device gets a 403 today.
- There is no password. Anyone on the network who opens the page sees the
  library and can delete notes.
- The page is plain HTTP. A browser only allows a service worker and
  "install to home screen" on `localhost` or on HTTPS.
- The Open button starts a viewer on the server machine, not on the device
  in your hand.

**What to do.** Add a one-time access code that the server prints and the
first device must enter, accept the server's own network address in the
`Origin` check, hide the actions that only make sense on the server machine,
and write a short setup note in `OVERVIEW` and `PUBLISHING`.

---

## 14. The loading screen inside the app - medium

**What.** Start the web server before the count, do the count in a background
thread, and serve the page at once. The page shows the banner from idea 2 and
asks a small status route for progress, then hides the banner when the
libraries are ready.

**Why it is worth it.** This is the proper fix for the "has it hung?" worry:
one tab, one animation, and true progress. It also serves the phone case,
where a device on the network cannot see the console at all. The count is
about ten lines of code today; it only needs to move off the start path and
keep a small "ready" flag.

---

## 15. A wrapper window with WebView2 - medium to large

**What.** A tiny Windows program that opens one window and puts the page in
it, with our own icon and title. It uses WebView2, the browser part of Edge
that is already on Windows 10 and 11, so the file stays small.

**Why it is worth it.** It gives a real "our app, not a browser" window: our
name in the taskbar, no address bar, no tabs, no update prompt. The program
is a few hundred lines, and the runtime is already on the machine.

**The catch.** It is Windows only. It needs a compiler at build time, or a
ready-made `.exe` in the zip. A Linux or Mac build needs its own wrapper, with
its own engine. The page itself stays the same.

---

## 16. A reader layout for small screens - large

**What.** Make the reading page work on a phone: a slide-in side panel instead
of the fixed 318 px one, touch swipe to turn pages, and one quiet toolbar.

**Why it is worth it.** Idea 12 is only half useful if the page needs a mouse
and a wide screen. This is the difference between "the app loads on my phone"
and "I read on my phone".

**Where it stands today.** The panel is fixed at 318 px, the toolbar is one
row of buttons, and page turns use the wheel, keys and edge clicks.

---

## 17. Sync between devices - large

**What.** Two devices that see the same book show the same position,
highlights and cards. One rule for a clash: the newest change wins, and the
older one stays in a short history list.

**Why it is worth it.** This is the real prize of running one server: start a
chapter on the desktop, finish it on the phone. It changes how
`user/reader-state.json` is written, so it comes after idea 5 (the one-file
export) and after idea 13.

---

## 18. Write our own browser engine - do not do it

**What.** A browser built from zero: HTML parse, CSS layout, JavaScript
engine, fonts, images, and the many edge cases of each.

**Why it is not worth it.** This is years of work for a large team, not a
solo project. The reader page uses modern CSS and a lot of JavaScript, plus a
service worker and IndexedDB. One missing feature breaks the app, not one
pixel. The two ideas above (8 and 15) give the "small browser" feel without
that cost.

---

## The order in one line

1 undo, 2 loading banner, 3 card review, 4 translation cache, 5 export/import,
6 reading record, 7 the summary EPUB, 8 app window, 9 bulk actions, 10
auto-start, 11 HTTPS, 12 offline chapters, 13 the LAN server, 14 the in-app
loading screen, 15 the WebView2 wrapper, 16 a phone layout, 17 sync. Idea 18
is off the list.

---

## About your question: should the server wait?

You are mostly right, and one part needs a correction.

**Right:** the whole "server" picture - network access, a phone layout,
HTTPS, sync - is the most expensive thing on this list. It should come after
the cheap local wins. Those wins (undo, review boxes, the cache, the export)
are useful on their own, and each one makes the app better today.

**The correction:** the server is not one big job. Its core is medium: the
`--host` flag already listens, and the rest is an access code, the `Origin`
check and hiding the server-only buttons. The very costly parts are the phone
layout, HTTPS and sync. So do not push the word "server" to the very end;
push the full package to the end.

**One thing to keep in mind:** idea 5, the one-file export, is small now and
becomes a prerequisite for sync later. Doing it early costs little and saves
work later.

---

## About your question: our own small browser?

Short answer: a browser **window** of our own is cheap. A browser **engine** of
our own is not.

- Idea 7 gives the window in a day: Edge or Chrome opens the page with no
  tabs and no address bar.
- Idea 14 gives our own icon and name in a small program that uses WebView2,
  the Edge part already on Windows.
- Idea 17 is the engine, and I advise against it.

One point to note: on Linux, there is no WebView2, and on a phone there is no
wrapper at all. There, the app must be a good web page and the system browser
is the right host. So the wrapper is a nice Windows detail, not the base of
the app.
