# Next ideas for Calibre Crawler

Written 2026-12-11, sorted by cost: the cheapest idea is first. Nothing here
is started. Each idea says what it is, why it is worth doing, and what it
costs.

**The cost scale.** Small is under a day of work. Medium is one to three days.
Large is more than that, and it comes with a design choice that is hard to
undo.

---

## 1. Undo for a delete - small

**What.** After you delete a highlight, a note, a card or a word, show
"Deleted - Undo" in the toast for about ten seconds. Keep the record in
memory until the time runs out.

**Why it is worth it.** Delete is one click and it is final. One wrong click
on a card you wrote by hand hurts. The toast already exists; it only needs a
button and a copy of the record.

---

## 2. Review boxes for flashcards - small

**What.** Give the book's flashcards the same review boxes the vocabulary
already has: Again / Hard / Good, with a due date and a "cards due today"
count.

**Why it is worth it.** `server.py` already keeps Leitner boxes for
vocabulary, so the hard part is written. Today a flashcard deck only moves
forward and back, so nothing tells you when to study.

---

## 3. A translation cache per chapter - small

**What.** Keep every translated block by book, chapter and language, and
redraw from the cache.

**Why it is worth it.** The band calls the free Google endpoint again on
every draw, so a page turn, a column change or a theme change can spend
seconds and network for text you already saw. A cache makes the band feel
instant, works after a short network drop, and sends fewer words to Google.

---

## 4. One-file export and import of your own data - small

**What.** One button that writes a single zip with `user/reader-state.json`
(highlights, notes, cards, vocabulary, folds, positions), `shelves.json`,
`searches.json`, `unread.json` and the custom theme images. A second button
reads it back on another machine.

**Why it is worth it.** The porting work already proved the program is easy to
move; your own marks are the part that does not move yet. This is also the
cheapest safety net: one file to keep before any risky change or a new PC.

---

## 5. A small reading record - small

**What.** Pages read, minutes read and a simple streak, kept per book and per
day, shown in the Marks panel.

**Why it is worth it.** It is a pleasant reason to come back, and the reader
already tracks position and time. It is cheap, but it changes nothing about
how well you read or study, so it sits below the ideas that do.

---

## 6. Bulk actions in the side panel - medium

**What.** A select box on each card, plus "select all", then one Delete or one
Move for the chosen rows. Start with flashcards and vocabulary.

**Why it is worth it.** Cleaning a deck of forty cards one click at a time is
slow. The panels are already lists of cards, so this is mostly UI.

---

## 7. Start with the machine and keep running - medium

**What.** An option to start the server when the machine starts, and keep it
running with no window open (a Windows scheduled task, a systemd unit on
Linux).

**Why it is worth it.** A server on the shelf is only useful if it is up when
you pick up the phone. The code is small, but the care is not: it must survive
an update, and it needs a clear "how to remove it" note.

---

## 8. HTTPS with a self-made certificate - medium

**What.** An optional secure mode: a certificate made on first run, trusted
once per device.

**Why it is worth it.** It is the missing key for the offline cache, the
"install to home screen" icon, and for a browser that refuses some features
on a plain network address. It also protects your notes on a shared Wi-Fi.
The "trust this certificate" step needs a clear note for the reader, and that
is the real cost.

---

## 9. Read a chapter offline - medium

**What.** Store the current chapter's HTML in the browser (IndexedDB) so the
reader opens it when the server is off or the network is gone.

**Why it is worth it.** The service worker caches the page shell only, not
the book. On a laptop away from the house, the reader shows an empty page.
This is what makes the app a real offline reader. It needs idea 8 on any
address other than `localhost`.

---

## 10. Serve the app to the local network - medium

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

## 11. A reader layout for small screens - large

**What.** Make the reading page work on a phone: a slide-in side panel instead
of the fixed 318 px one, touch swipe to turn pages, and one quiet toolbar.

**Why it is worth it.** Idea 10 is only half useful if the page needs a mouse
and a wide screen. This is the difference between "the app loads on my phone"
and "I read on my phone".

**Where it stands today.** The panel is fixed at 318 px, the toolbar is one
row of buttons, and page turns use the wheel, keys and edge clicks.

---

## 12. Sync between devices - large

**What.** Two devices that see the same book show the same position,
highlights and cards. One rule for a clash: the newest change wins, and the
older one stays in a short history list.

**Why it is worth it.** This is the real prize of running one server: start a
chapter on the desktop, finish it on the phone. It changes how
`user/reader-state.json` is written, so it comes after idea 4 (the one-file
export) and after idea 10.

---

## The order in one line

1 undo, 2 card review, 3 translation cache, 4 export/import, 5 reading
record, 6 bulk actions, 7 auto-start, 8 HTTPS, 9 offline chapters, 10 the LAN
server, 11 a phone layout, 12 sync.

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

**One thing to keep in mind:** idea 4, the one-file export, is small now and
becomes a prerequisite for sync later. Doing it early costs little and saves
work later.
