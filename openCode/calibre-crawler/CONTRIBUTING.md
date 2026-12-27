# Contributing to Calibre Crawler

Thank you for your interest. This guide explains how to set up the project,
how the code is laid out, and the rules every change follows.

## Set up

You need Python 3 and a Chromium-based browser. The app uses only the Python
standard library, so there is nothing to install to run it.

```bash
cd calibre-crawler
python server.py
```

Open `http://127.0.0.1:8765`. Add a Calibre library root in library settings
and rescan.

For Read aloud on the server, run `install-tts.bat` (Windows) or
`pip install edge-tts piper-tts` (Linux).

## Project map

| File | Role |
|------|------|
| `server.py` | HTTP server, routes, static files, reader and library APIs |
| `reader.py` | EPUB/MOBI/AZW3/PDF extraction, chapter model, reader state, Moon+ sync |
| `tts_reader.py` | Server read aloud (Edge, Piper, Kokoro) |
| `index.html` | Library page |
| `reader.html` | Reader shell, styles and the in-app Help overlay |
| `js/reader-main.js` | Main reader logic: layout, marks, study tools, read aloud, translation, footnotes |
| `js/cefr-words.json` | Local CEFR A1-C2 word list with short meanings; used by Breeze Reading and speed reader timing |
| `notebook.html` | Standalone summary notebook view |
| `sw.js` | Service worker and offline cache (`CACHE` name) |
| `tools/` | Checks: `check_help.py`, `check_contrast.py`, `test_sort_paging.js`, backups; `shoot_readme.cjs` refreshes the README screenshots in `Documentation/screenshots/git/` |
| `Documentation/` | Public docs: overview, user guide, build log, changelog |
| `intDocs/` | Internal notes (local only, never committed) |

## Before you change code

1. **Back up the files you will edit** into a new folder:
   `backups/<short-name>-<YYYYMMDD-HHMMSS>/`. Keep the same relative paths
   inside it (for example `js/reader-main.js`).
2. Read `intDocs/PENDING_FEATURES.md` to see what is planned and what
   is off limits (some items need API keys or are on hold).
3. Keep EPUB formatting unchanged and keep Moon+ format safe.

## Coding rules

- Plain JavaScript in `js/reader-main.js`; no build step and no new
  dependencies unless the project already uses them.
- Icons and buttons use the theme colours (`var(--accent)`, `var(--text)`,
  `var(--link)` and so on). Do not hard-code colours on controls.
- Keep text in short, simple sentences.
- Read the settings from `prefs()` and save with `savePrefs()`. A new setting
  must be synced back in `syncSetPanel()`.
- A button that is a plain action inside a settings panel needs
  `dataset.reset = "1"` so `paintKeys()` does not draw a shortcut on it.
- **Bump the cache:** change `CACHE` in `sw.js` (for example `cc-shell-v290`)
  on every change to HTML, JS or CSS. The service worker is cache-first, so
  without a bump the browser keeps the old file.
- Add new Help text to the in-app Help overlay in `reader.html`. Every key
  listed in Help is checked by `tools/check_help.py`.
- Server changes in `reader.py` need a server restart to load. Stop the old
  listener and start a new one.

## Checks

Run the smallest set that covers your change:

```bash
node --check js/reader-main.js
node --check sw.js
python -m py_compile reader.py server.py
python tools/check_help.py
python tools/check_contrast.py
pandoc Documentation/OVERVIEW.md -s -o Documentation/OVERVIEW.html
pandoc Documentation/USER_GUIDE.md -s -o Documentation/USER_GUIDE.html
```

After a UI change, refresh the README screenshots with `node tools/shoot_readme.cjs`
(headless Chrome; needs Node 22+ and the server running), then update the page in
the browser. Reload the service worker
when needed: run `reg.update()` in the browser console, send
`{type: "SKIP_WAITING"}` to the waiting worker, then reload the page. Check
that only the new cache name remains in `caches.keys()`.

## Documentation to update

Each change updates these files, in the same style as the entries above:

- `intDocs/features.txt` — append each new feature request or feature
  at the end, so the feature list stays complete.
- `Documentation/OVERVIEW.md` — describe what the app does now, then
  rebuild `OVERVIEW.html` with pandoc.
- `Documentation/CHANGELOG.md` — add a dated entry for every new feature,
  with the phase number.
- `Documentation/BUILD_LOG.md` — a new phase with what changed and why.
- `intDocs/CHECKLIST.md` — a new batch table with what was asked and
  where it lives.
- `intDocs/PENDING_FEATURES.md` — mark a shipped item done with its
  phase and notes; keep the cache note current.
- `intDocs/done by Beam.md`.
- For user-facing features, update `Documentation/USER_GUIDE.md` and rebuild
  `USER_GUIDE.html`.

Internal docs (`intDocs/`) stay on this computer. Never commit or push them.

## Git workflow

- Branch from `master` for a feature, or work on `master` for small fixes.
- Commit only the files of your change inside `calibre-crawler/`. Do not
  commit local state or internal docs: `user/`, `intDocs/`, `reader-state.json`,
  `searches.json`, `unread.json`, `shelves.json`, `backups/` and `__pycache__/`
  stay out.
- Write a short commit subject that says what changed, for example
  `Add footnote popup (item 55)`.
- Do not push to `master` without the maintainer's OK. Open a pull request
  and describe what you tested.

## Feature list

The Readest feature list in `intDocs/PENDING_FEATURES.md` (items 50–72)
is a good source of small, agreed changes. Items 22, 23 and 43 need an
external API key; do not work on them unless the maintainer asks.
