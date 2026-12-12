# What was built in this unattended run

Written 2026-12-12. This page is the list of what went in, and what did not.
Each line names the commit, so the change can be read or reverted alone.

Backup before any change: `backups/ideas-20261212-0943.zip` (314 files,
16.7 MB). It was written by `tools/backup_now.py`, which is part of the run.

---

## 1. The fold bug - fixed

**Commit** `aa93c10` "Save folds with the book, not in one browser".

A rabbit-ear fold lived only in the browser that made it (`localStorage`), so
the same book in another browser, or in a profile that was cleared, showed no
folds. Now:

- `reader.py` keeps the list as `folds` in each book's record in
  `user/reader-state.json`, beside the highlights, notes, cards and words.
- `save_folds()` checks every field before it is written, and
  `book_state()` returns the list with the rest of the book.
- `POST /api/reader/folds` is the new route.
- On open, the book copy wins. The first time, the browser's own list goes up,
  so the folds already in this browser are not lost.

The browser copy stays as a fast first paint. It is no longer the truth.

**Later fix, two browsers.** The first version had the reader send its whole
list, so the last browser to save replaced the list of the other one. Now the
server merges by fold id: each fold carries its own id, `save_folds()` keeps
the folds it already has and only adds or changes the ones it is given, and a
list of `remove` ids takes folds away. `removeFold()` in the reader marks that
one id, and the reader sends only the folds it made or recoloured and the ids
it unfolded. Two browsers can then fold and unfold apart, and a stale list
cannot put a removed corner back.

**To check by hand:** fold a corner in one browser, open the same book in a
second browser, and look at the Folds panel. Fold one page there, then reload
the first browser: both corners are there.

## 2. Undo for a delete - idea 1

**Commit** `e2d9e12` "Let a delete be undone".

A deleted highlight, note, card or word shows "Undo" in the toast for ten
seconds. Press it and the record comes back with the same id. The record waits
in memory only, so a reload forgets it.

**To check by hand:** delete a highlight, press Undo, and look for the same
highlight in the Marks panel.

## 3. Loading banner - idea 2, first step

**Commit** `ff64cbb` "Show a banner while the libraries load".

`server.py` prints the wordmark, then one line per library while the count
runs:

```
  C A L I B R E   C R A W L E R
  -----------------------------
  Looking for your libraries...
  Counting books in 14 libraries...
  [1/14] Default                          12645 books
```

It was checked against the real libraries: 14 lines, then the page answered
200. The splash page and the in-app banner (steps 2 and 3 of idea 2) are not
done; idea 14 covers them.

## 4. Translation cache - idea 4

**Commit** `6bc48ed` "Cache each chapter translation on disk".

Every translated block is kept per book, chapter and language in
`localStorage`, capped at 400 entries with the oldest dropped first. A page
turn, a column change or a theme change now redraws the band from the cache.

**To check by hand:** translate a page, turn the page and come back; the band
appears without a wait, and works with the network off.

## 5. The summary as an EPUB - idea 7, the new one

**Commit** `6f19dd5` "Download the summary notebook as an EPUB".

The Summary panel has a new **EPUB** button beside Markdown and HTML.
`reader.py` writes a small EPUB 3: the whole-book summary, then one page per
chapter summary in chapter order, with a contents list, a stylesheet, the
book's title and authors. `mimetype` comes first and uncompressed, as the
format asks. The text is escaped and `hr`/`br` are closed the XML way.

It was checked on a made-up book with a `&`, a `<tag>` and a horizontal rule:
every XML file parsed, `mimetype` was the first entry and stored, and the
contents list came out in chapter order. It was not opened in Calibre or on an
e-reader, so that is worth one look.

## 6. Open the app in its own window - idea 8, done before this run

**Commit** `4b360e2` "Add app-window browser entries".

`choose-browser.bat` lists Chrome and ungoogled Chromium, each with an
app-window entry that saves its switches in `browser-flags.txt`.

---

## What was not started

| Idea | Why not |
|---|---|
| 3. Review boxes for flashcards | It changes the card data and the study screen, so it needs a watchful eye, not an unattended one. |
| 5. One-file export and import | A zip of every state file is the safety net for the ideas above, so it is the next one to do. |
| 6. A small reading record | It needs a decision on what counts as a minute read. |
| 9 and up | Bulk actions, auto-start, HTTPS, offline chapters, the LAN server, the in-app banner, the wrapper, the phone layout and sync. The browser and the server work is held back on purpose, as asked. |

The only files touched outside the app code are the three launch scripts
(`CC.bat`, `choose-browser.bat`, `open-browser.bat`) and the new
`.gitignore`.
