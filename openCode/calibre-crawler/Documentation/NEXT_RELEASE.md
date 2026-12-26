# Next release notes (draft)

Features and fixes after v1.1.0. Copy the entries you need into the release
notes when the next release is made. Add a new entry here as each feature
lands.

## Added

- **Metadata editor (Phase 289).** The book panel has an **Edit metadata**
  button. It edits title, title sort, authors, author sort, series and number,
  tags, publisher, languages, published date, rating, identifiers and
  description. It works from the All libraries view, so you do not switch
  libraries to edit a book. Saves use Calibre's own `calibredb` tool: if
  Calibre is open it closes first, a copy of `metadata.db` goes to
  `backups/`, and `calibredb embed_metadata` writes the same metadata into
  the book files (EPUB OPF and others), so other readers show it too.

## Changed

- Reads still use `metadata.db` in read-only mode. The metadata editor is
  the only write path, and it goes through `calibredb`.

## Fixed

- (none yet)
