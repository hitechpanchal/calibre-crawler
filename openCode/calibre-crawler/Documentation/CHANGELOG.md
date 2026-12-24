# Changelog

All notable features of Calibre Crawler, newest first. The full build history
is in `BUILD_LOG.md`. The raw feature requests are in `features.txt`.

## 2026-12-24

### Added

- **Spines view (Phase 231).** A new optional **Spines** button in the library
  view switch shows books as spines standing on a shelf. Each spine gets its
  own width, height and colour from the book, with the title and author read
  top to bottom and a reading progress bar at the foot. Click selects,
  double-click opens; search, filters, sorting, shelf views and paging work
  as in the other views. The choice is saved with the other views.
- **Edit built-in reading presets (Phase 230).** Built-in presets (Study,
  Fiction, Memoir, Technical, Self-Help, Spiritual) now have an **Edit**
  button in the preset editor. Change their categories, labels, tags, styles
  and colours in place. The edit is saved as an override in
  `user/reading-presets.json` and shows as "edited built-in" under **Your
  presets**. Delete the edit to restore the original built-in preset.
  Standard stays plain and has no Edit button.
- **Library stays open on launch (Phase 229).** When a book from Moon+ opens
  at start, the book opens in its own window and the main library window
  stays open. If the browser blocks the new window, the library shows a bar
  with a link to open the book.
- **Custom reading preset editor (Phase 227).** The **Edit** button beside the
  **Reading preset** menu opens a preset editor. Make, copy, edit and delete
  your own presets with your own categories, labels, colours (Yellow, Green,
  Blue, Pink or any colour), tags and styles. Custom presets are saved in
  `user/reading-presets.json` and appear in every book. They work in the label
  picker, popup, badges, search, filter, exports and notes search.
- **Technical, Self-Help and Spiritual presets (Phase 226).** Three built-in
  presets, each with four categories and 16 labels.
- **Memoir preset (Phase 225).** A built-in preset for autobiography and life
  stories, with People, Turning point, Feeling and Lesson categories.
- **Reading preset labels (Phases 223-224).** Built-in presets set a label set
  for each book. Pick a label in the selection bar, change or clear it in the
  highlight popup, see a label badge in the Marks list, search by label name
  and filter by label or unlabelled marks. Exports carry the category and
  label names.

## 2026-12-23

### Added

- **Zettelkasten notes (Phases 221-222).** Atomic notes across all books, with
  tags, links, backlinks and a source book and chapter. Open it from the side
  rail **Z** tab and export as Markdown, JSON or CSV.
- **Reading statistics upgrade (Phase 218).** Today and all-time totals,
  streaks, reading speed, a 26-week calendar and time per book.
- **Editable word in the lookup popup (Phase 219).** Change the looked-up
  word and look it up again.
- **Top-toolbar icons follow the theme (Phase 220).**
- **Command palette (Phase 213).** `Ctrl+Shift+P` opens a search box over
  actions and settings.
- **Library fuzzy search (Phase 214).**

## 2026-12-22

### Added

- Full feature pass: saved searches, book views (List, Covers, Mosaic),
  shelves, read and unread marks, reading record, app themes and theme
  makers, user data export and import, installable PWA with offline shell,
  optional HTTPS, read aloud, Moon+ Reader sync, quote cards, summary
  notebook, translation, vocabulary review, software profiles and
  rebindable shortcuts.

See `BUILD_LOG.md` for all earlier phases.
