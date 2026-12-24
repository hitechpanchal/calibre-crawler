# Agent notes for Calibre Crawler

Read `CONTRIBUTING.md` and `Documentation/MASTER_PROMPT.md` for the full rules.

## Standing documentation rule

After adding every feature, update these files in the same pass:

1. `Documentation/features.txt` — append the new feature request or feature.
2. `Documentation/OVERVIEW.md` — describe what the app does now, then rebuild
   `Documentation/OVERVIEW.html` with pandoc.
3. `Documentation/CHANGELOG.md` — add a dated entry for the new feature, with
   the phase number.
4. `Documentation/BUILD_LOG.md`, `Documentation/CHECKLIST.md` and both
   `done by Beam.md` files.
5. For user-facing features, `Documentation/USER_GUIDE.md` and its HTML, and
   the reader Help overlay where it applies.
6. Bump `CACHE` in `sw.js` on every HTML, JS or CSS change.
