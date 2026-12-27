# Next release notes (draft)

Features and fixes after v1.1.0. Copy the entries you need into the release
notes when the next release is made. Add a new entry here as each feature
lands.

## Fixed

- **Breeze panel fits its controls (Phase 318).** The Breeze panel is wider and its level select stays inside the panel for both CEFR and IELTS. On narrow screens the panel stays inside the viewport below the header. Cache bumped `cc-shell-v397` -> `cc-shell-v398`.

- **Fold and highlight blink with Breeze on (Phase 317).** When Breeze Reading is on, choosing a fold or highlight in the side panel blinks the correct words again. Highlights and fold flashes now use the entry's words on the page instead of old text-node paths, because Breeze hint spans split the text. Cache bumped `cc-shell-v396` -> `cc-shell-v397`.

- **Breeze level change keeps scroll position (Phase 313).** Changing the Breeze level or toggle updates hints in place without reloading the chapter or restoring an old position. Cache bumped `cc-shell-v392` -> `cc-shell-v393`.

- **Common-word Breeze meanings (Phase 312).** Reviewed the A1 and A2 short meanings in `js/cefr-words.json`; fixed wrong senses, vague text and cut-off definitions. Cache bumped `cc-shell-v391` -> `cc-shell-v392`.

## Added

- **Local Open English WordNet 2026 thesaurus data (Phase 319).** A compact base thesaurus now ships in `thesaurus/` with first-letter chunks, an index, irregular forms, and the required Open English WordNet and Princeton WordNet licence and credit files. The local server serves the folder at `/thesaurus/`.

- **Auto-save looked-up words is now off by default (Phase 322).** Looked-up words are no longer saved to Vocabulary unless you turn **Auto-save looked-up words** on in reader settings. Manual save still works. Cache bumped `cc-shell-v400` -> `cc-shell-v401`.

- **WordNet as offline base in the Dictionary panel (Phase 321).** The Dictionary panel now shows the local WordNet data first: part of speech, definitions, examples, synonyms and opposites. The cached dictionary and web cards remain as extra information. When there is no cached entry, the WordNet section still shows. Cache bumped `cc-shell-v399` -> `cc-shell-v400`.

- **Dandelion thesaurus popup (Phase 320).** Hover a word in the reader for about 0.4 seconds to open a dandelion popup: the word sits in the centre and up to 10 alternative words appear as tips around it, from the local WordNet data without changing the book text. Tips are picked round-robin across senses, each tip shows once and is coloured by its sense. The popup also shows the first sense definition, a "More words" list grouped by sense, and a separate "Opposites" list. Clicking a tip or chip copies that word. Touch long-press opens a bottom sheet. Keyboard: Alt+T opens the popup for the hovered or selected word, Esc closes. The popup closes on scroll, page turn, chapter change and outside clicks. Cache bumped `cc-shell-v398` -> `cc-shell-v399`.

- **CEFR or IELTS word levels in Breeze (Phase 316).** A **Word levels** choice in the Breeze panel switches between CEFR labels (B1+, B2+, C1+, C2) and approximate IELTS band labels (Band 5+, 6+, 7+, 8.5+) over the same local word levels. The note explains the approximate CEFR mapping and that IELTS has no official word list. Contractions such as `didn't` stay plain, including curly and modifier apostrophes. Cache bumped `cc-shell-v395` -> `cc-shell-v396`.

- **Active reading-mode icons (Phase 315).** A pulsing, theme-coloured icon in the lower-left corner shows each active reading mode: Breeze Reading, Focus mode, auto-scroll, read aloud, auto page turn and guide lines. Hover for the name; click to turn the mode off. Focus mode lifts the icons above its controls. Cache bumped `cc-shell-v394` -> `cc-shell-v395`.

- **Better Breeze hints for hard words and inflected forms (Phase 314).** Breeze now uses a frequency-based fallback list (Shiberu, CC BY-SA 4.0) for 60,600 more words beyond the CEFR list (69,542 words total). Words like `monumental` get a hint with a short meaning; inflected forms (`sighed`, `children`, `went`) use their base word. Unlisted rare words get a short meaning from the dictionary cache (first use needs the internet). Contractions stay plain and words with no meaning are not underlined. The server picks the best dictionary sense for short meanings. Cache bumped `cc-shell-v393` -> `cc-shell-v394`.

- **Local CEFR word JSON and clear Breeze levels (Phase 310).** Breeze Reading reads `js/cefr-words.json` locally: 8,845 A1-C2 words, each with a short meaning. Duplicates use the easiest level and spelling variants are included. The Breeze panel offers B1 and above, B2 and above, C1 and above, or C2 only.

- **Breeze Reading (Phase 300).** A toolbar toggle in the reader shows short definitions above hard words in HTML books. Definitions come from the existing dictionary cache.

- **List view columns (Phase 294).** In List view a small menu beside the
  view switch sets 1, 2 or 3 columns of book rows, with a line between the
  columns and larger covers in the multi-column layouts. The choice is remembered.
- **Custom column search and grouped search terms (Phase 291).** Search by a
  Calibre custom column with `#label:value`, for example
  `#epubcheck_result:true` or `#edition:3`. Bool, text, comments, numbers,
  ratings, dates, series and enumeration columns work. `true`/`false` find
  books with or without a value. Calibre grouped search terms from the
  library's own settings also work (`mygroup:value`). Program columns using
  `program: annotation_count()` are evaluated from Calibre's annotations.
- **Data folder support (Phase 291).** The book panel lists the files in the
  book's Calibre `data` folder (for example saved summaries) with links to
  open them in the browser, and adds a **Data folder** button that opens the
  folder on this computer.
- **Metadata suggestions (Phase 293).** The metadata editor suggests values
  already used in your libraries while you type: authors, series, tags,
  publishers, languages and identifier types. Use the arrow keys and Enter,
  or click a suggestion. A multi-value field replaces the part you are typing.

- **Metadata editor (Phase 289).** The book panel has an **Edit metadata**
  button. It edits title, title sort, authors, author sort, series and number,
  tags, publisher, languages, published date, rating, identifiers and
  description. It works from the All libraries view, so you do not switch
  libraries to edit a book. Saves use Calibre's own `calibredb` tool: if
  Calibre is open it closes first, a copy of `metadata.db` goes to
  `backups/`, and `calibredb embed_metadata` writes the same metadata into
  the book files (EPUB OPF and others), so other readers show it too.

## Changed

- **macOS support and safe rendered viewer (Phase 299).** Merged pull request #1: macOS paths and launchers, and a sandboxed viewer for HTML, Markdown and text files in a book's data folder.

- **Author link now points to Linktree (Phase 298).** The credit links in the library footer, the reader footer, the reader About panel and the README now open https://linktr.ee/hitechpanchal.

- **Free to use (Phase 297).** Calibre Crawler is given away for free. The
  README and docs say that it is free to use and share and that there is no
  paid version.
- Reads still use `metadata.db` in read-only mode. The metadata editor is
  the only write path, and it goes through `calibredb`.

## Fixed

- **Progress markers and Breeze panel (Phase 311).** Markers on the progress bar use exact linear positions (no collision shift), Breeze dropdown text is black on white, and the Breeze panel closes after a choice or outside click. Cache bumped `cc-shell-v390` -> `cc-shell-v391`.

- **Breeze errors from Phases 300-309 (Phase 310).** The failed partial definition job and old word map are gone. `sw.js` no longer lists the deleted `js/english-frequency.js`, and the CEFR JSON is in the offline shell, installer and ship check. Breeze help and docs now match the real CEFR levels.

- **Continue reading shelf updates when the reader closes (Phase 296).**
  When you close a book in the reader, the Continue reading strip and the
  Continue reading shelf list reload by themselves. The new progress and the
  newest book show at once, without a page reload.
- **External books in Continue reading (Phase 295).** Books opened from a
  folder outside the library now show in the Continue reading shelf list as
  well as in the top strip. They can be marked unread there and from their
  detail panel, and **mark all unread** includes them.
- **Identifiers with invisible marks (Phase 292).** Identifiers copied from a
  shop can hold invisible bidi marks, such as `asin ‏: ‎B07X39GYZV`. The
  metadata editor now strips these marks, so a book like Maut Ka Khel saves
  without "Bad identifier" and its identifier becomes `asin:B07X39GYZV`.

- **Breeze Reading improvements (Phase 301).** Skips capitalized words; uses a
  5000-word common list; underlines hard words with hover definitions; adds a
  Light/Medium/Heavy level in Text settings; wind SVG button that follows the
  theme; short help note. Cache bumped cc-shell-v380 -> cc-shell-v381.

- **Breeze Reading CEFR levels (Phase 302).** Light/Medium/Heavy now use
  CEFR word levels (A1-C2). Cache bumped cc-shell-v381 -> cc-shell-v382.

- **Breeze Reading panel and working hints (Phase 303).** Level setting moved
  under the Breeze icon; missing hints fixed. Cache bumped cc-shell-v382 -> cc-shell-v383.

- **Combined word levels and Breeze icon fix (Phase 304).** One level map;
  unknown words tuned; panel now opens. Cache bumped cc-shell-v383 -> cc-shell-v384.
