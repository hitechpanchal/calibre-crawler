# Calibre Crawler v1.1.0

Second release. Changes since v1.0.0.

## Added

- **Spines view.** Show books as spines on a shelf. Each spine has its own
  width, height and colour from the book. Colours come from the book cover.
  Pick a shelf wood: theme, oak, maple, birch, cedar or walnut. The newest
  book stands face-out with its cover. Hover a spine to turn it to its cover.
- **Genre spine fonts.** Title and author fonts follow the book's tags:
  crime/suspense = Oswald + Montserrat, computer/programming = JetBrains
  Mono + Inter, fantasy/romance = Cinzel + Lato, literary/history = EB
  Garamond + Source Sans 3, non-fiction/business = Barlow Condensed + Open
  Sans, default = Roboto Condensed + Inter.
- **Trademark symbols on spines.** ®, ™ and © render as superscript in the
  spine title and author.
- **Zettelkasten notes.** Atomic notes across all books, with tags, links,
  backlinks, source book and chapter. Open from the side rail **Z** tab.
  Export as Markdown, JSON or CSV.
- **Reading presets.** New built-in presets: Memoir, Technical, Self-Help
  and Spiritual. Added labels with categories, search and filters. Custom
  preset editor lets you make, copy, edit and delete your own presets.
  Exports include category and label names.
- **Thought category.** A new category for Fiction, Memoir and Self-Help
  presets.
- **Your own fonts.** Import TTF, OTF, WOFF or WOFF2 files in the library
  Theme maker and the reader Text settings. Fonts stay in this browser and
  work offline. No commercial font files ship with the app.
- **Editable word in the lookup popup.** Change the looked-up word and look
  it up again.
- **Bigger book cover.** The cover in the book-information panel is larger,
  and the action buttons use the theme colours.
- **Library stays open on launch.** When a Moon+ book opens at start, it
  opens in its own window and the library stays open.

## Changed

- Cover and mosaic tiles are drawn as real books: spine groove, page block,
  edges and a shadow.
- Spine corners are nearly square, with one head band. Spine text is fitted
  to the spine: long titles are cut at a word boundary and shrink to fit.
- Top-toolbar icons follow the theme.
- The library loads the shipped Roboto and Noto Sans files, so built-in
  themes look the same offline.
- All fonts are listed in `Documentation/FONTS.md` and cached in the offline
  shell. `tools/check_fonts.py` checks them.

## Fixed

- Spine text uses cream ink on dark spines, so it stays readable.
- Cached spine colours from older colour rules are dropped on load.
- Genre spine fonts now show on spines (inline style quoting fixed).
- Superscript style for trademark symbols is now a valid CSS rule.

## Install

Download the release zip, unzip it, then double-click `install.bat` on
Windows. See `SHIP-README.txt` in the zip, or `README.md` in the repository.
The zip includes all fonts.

## Notes

- The app reads `metadata.db` in read-only mode.
- Reader state is stored in `user/reader-state.json`.
- The app needs only the Python standard library.
- After the update, accept the **Update ready — Reload** prompt to load the
  new offline cache.
