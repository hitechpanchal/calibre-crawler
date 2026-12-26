# Fonts used by Calibre Crawler

Every font the app uses for the library, the reader and the quote-card maker
ships inside the app, in `vendor/`. No page asks an online font service for a
face. With no internet, the pages keep their designed type. No commercial font
file ships in `vendor/`; you can import your own font files (see "Imported
fonts" below).

Run `python tools/check_fonts.py` to check that every font is local, present,
declared and in the offline cache. It must print `OK`.

## Where the fonts live

| Folder | What it holds |
|---|---|
| `vendor/quotecard/fonts/` | Literata (normal, italic), Playfair Display |
| `vendor/quotecard/fonts/card/` | 19 faces for the library, reader and quote-card maker |
| `vendor/reader-fonts/` | 8 reader faces (Merriweather, Roboto, Noto Serif, Noto Sans, Ubuntu, Source Serif 4, Source Code Pro, Libre Caslon Text) |
| `vendor/reader-fonts/accessibility/` | OpenDyslexic (4 cuts), Atkinson Hyperlegible (4 cuts), AccessibleDfA, iA Writer Duo (4 cuts), Lexend |
| `vendor/pdfjs/standard_fonts/` | Liberation Sans (4 TTF) and Foxit base fonts (10 PFB) for PDF page drawing |

Licences: the Google Fonts files are SIL Open Font License 1.1; Roboto is
Apache 2.0; Ubuntu is the Ubuntu Font License 1.0. The notice and licence
files sit beside the fonts: `vendor/reader-fonts/NOTICE.txt`,
`vendor/reader-fonts/accessibility/LICENSE-*.txt`,
`vendor/pdfjs/standard_fonts/LICENSE_LIBERATION`,
`vendor/pdfjs/standard_fonts/LICENSE_FOXIT`.

## Library interface

| Face | File | Used for |
|---|---|---|
| Playfair Display | `vendor/quotecard/fonts/playfairdisplay-latin.woff2` | Theme headings (Rose Pine, theme maker) |
| Inter | `vendor/quotecard/fonts/card/inter-400.woff2` | Hitech, Catppuccin app font; spine author |
| Atkinson Hyperlegible 400 / 700 | `vendor/reader-fonts/accessibility/atkinson-regular-400.woff2`, `atkinson-bold-700.woff2` | Legacy App font |
| Matangi 300 | `vendor/quotecard/fonts/card/matangi-300.woff2` | Quote-card script attribution; library @font-face kept |
| Roboto 400 | `vendor/reader-fonts/roboto-400.woff2` | Nord, Material, Ayu app font |
| Roboto Condensed 400 | `vendor/reader-fonts/roboto-condensed-400.woff2` | Spine title (default and non-fiction) |
| Cinzel 400 | `vendor/reader-fonts/cinzel-400.woff2` | Spine title for short book names and fantasy/romance |
| Oswald 400 | `vendor/quotecard/fonts/card/oswald-400.woff2` | Spine title for crime/suspense/thriller/action/sci-fi tags |
| Montserrat 400 | `vendor/quotecard/fonts/card/montserrat-400.woff2` | Spine author for crime/suspense/thriller/action/sci-fi tags |
| EB Garamond 400 | `vendor/quotecard/fonts/card/ebgaramond-400.woff2` | Spine title for literary/history tags |
| Source Sans 3 400 | `vendor/reader-fonts/source-sans-3-400.woff2` | Spine author for literary/history tags |
| Barlow Condensed 400 | `vendor/reader-fonts/barlow-condensed-400.woff2` | Spine title for non-fiction/business tags |
| Open Sans 400 | `vendor/reader-fonts/open-sans-400.woff2` | Spine author for non-fiction/business tags |
| Lato 400 | `vendor/reader-fonts/lato-400.woff2` | Spine author for fantasy/romance tags |
| JetBrains Mono 400 | `vendor/quotecard/fonts/card/jetbrainsmono-400.woff2` | Spine title for computer/programming tags |
| Bebas Neue 400 | `vendor/reader-fonts/bebas-neue-400.woff2` | Spine title (available; not used by default) |
| Libre Baskerville 400 | `vendor/quotecard/fonts/card/librebaskerville-400.woff2` | Spine title (available; not used by default) |
| Cormorant Garamond 300 | `vendor/quotecard/fonts/card/cormorant-300.woff2` | Spine title (available; not used by default) |
| Noto Sans 400 | `vendor/reader-fonts/notosans-400.woff2` | Tokyo Night, Nord Light app font |

The theme maker also offers system faces: System UI, Segoe UI, Arial,
Verdana, Trebuchet MS, Georgia, Palatino, Courier New. They come with Windows
and macOS and need no file. Each stack names a bundled or generic fallback
after them.

## Reader Font menu

All entries below are bundled and declared in `reader.html`:

| Menu entry | File(s) |
|---|---|
| Literata | `vendor/quotecard/fonts/literata-latin.woff2`, `literata-italic-latin.woff2` |
| Merriweather | `vendor/reader-fonts/merriweather-400.woff2` |
| Garamond | `vendor/quotecard/fonts/card/ebgaramond-400.woff2` (EB Garamond) |
| Libre Caslon Text | `vendor/reader-fonts/librecaslon-400.woff2` |
| Source Serif | `vendor/reader-fonts/sourceserif4-400.woff2` |
| Noto Serif | `vendor/reader-fonts/notoserif-400.woff2` |
| Cormorant | `vendor/quotecard/fonts/card/cormorant-300.woff2` |
| Spectral | `vendor/quotecard/fonts/card/spectral-300.woff2` |
| Newsreader | `vendor/quotecard/fonts/card/newsreader-300.woff2` |
| Libre Baskerville | `vendor/quotecard/fonts/card/librebaskerville-400.woff2` |
| Instrument Serif | `vendor/quotecard/fonts/card/instrumentserif-400.woff2` |
| Roboto | `vendor/reader-fonts/roboto-400.woff2` |
| Noto Sans | `vendor/reader-fonts/notosans-400.woff2` |
| Inter | `vendor/quotecard/fonts/card/inter-400.woff2` |
| Poppins | `vendor/quotecard/fonts/card/poppins-300.woff2` |
| Ubuntu | `vendor/reader-fonts/ubuntu-400.woff2` |
| Montserrat | `vendor/quotecard/fonts/card/montserrat-400.woff2` |
| Source Mono | `vendor/reader-fonts/sourcecodepro-400.woff2` |
| IBM Plex Mono | `vendor/quotecard/fonts/card/ibmplexmono-400.woff2` |
| Space Mono | `vendor/quotecard/fonts/card/spacemono-400.woff2` |
| JetBrains Mono | `vendor/quotecard/fonts/card/jetbrainsmono-400.woff2` |
| Courier Prime | `vendor/quotecard/fonts/card/courierprime-400.woff2` |
| OpenDyslexic | `vendor/reader-fonts/accessibility/opendyslexic-{regular,bold,italic,bolditalic}.woff2` |
| Atkinson Hyperlegible | `vendor/reader-fonts/accessibility/atkinson-{regular-400,bold-700,italic-400,italic-700}.woff2` |
| AccessibleDfA | `vendor/reader-fonts/accessibility/accessible-dfa.woff2` |
| iA Writer Duo | `vendor/reader-fonts/accessibility/ia-writer-duo-{regular,bold,italic,bolditalic}.woff2` |
| Lexend | `vendor/reader-fonts/accessibility/lexend.woff2` |

Not bundled, because they are commercial faces: **Book's own font** (the
book's own CSS), **Bookerly** (falls back to Literata), **Minion** (falls back
to Palatino then Georgia), **Calibre** (falls back to Segoe UI then Arial),
and the plain **Georgia** and **Palatino** entries. An installed copy is used
when it exists; the listed bundled or system face is always there instead.

## Quote-card maker

The maker's faces come from `vendor/quotecard/cardfonts.js`. Literata and
Playfair Display live in `vendor/quotecard/fonts/`; the other 19 live in
`vendor/quotecard/fonts/card/`: Cormorant Garamond, EB Garamond, Spectral,
Newsreader, Instrument Serif, Libre Baskerville, Matangi, Inter, Montserrat,
Poppins, Oswald, Great Vibes, Dancing Script, Caveat, Parisienne, JetBrains
Mono, IBM Plex Mono, Space Mono, Courier Prime.

## PDF pages

PDF.js draws pages with `vendor/pdfjs/standard_fonts/`: Liberation Sans
(regular, italic, bold, bold italic) and the Foxit base fonts (Courier, Times,
Helvetica, Symbol, Dingbats).

## Imported fonts (your own)

Your own fonts are optional. The app ships no commercial font files. Import
only font files you have the right to use.

- **Library:** **More → Theme → Create theme** (Theme maker). The **Your
  fonts** row has **Import font…** and **Remove**. Imported fonts then appear
  in the **App font** and **Heading font** lists with "(imported)" after the
  name.
- **Reader:** **Text** settings → **Your fonts** → **Import…**. Imported fonts
  then appear in the reading font menu with "(imported)" after the name. Pick
  one in **Your fonts** and press **Remove** to delete it.
- Files: TTF, OTF, WOFF or WOFF2, up to 20 MB each.
- Storage: files stay in this browser's IndexedDB on this computer (database
  `crawlerUserFonts`), shared by the library and the reader. They work offline,
  are not uploaded, and are not part of the app folder or git.
- A theme or book that names a removed font falls back to the next face in its
  stack.

## Offline behaviour

- The service worker (`sw.js`) lists all 58 shipped font files in its `SHELL`.
  It caches them on first install, so the faces work with no internet.
- The app also runs from its own local server, so the files are served from
  disk even with no network.
- `python tools/check_fonts.py` fails if a `@font-face` uses a remote URL, a
  listed file is missing, a font file is not in `SHELL`, a theme or reader
  font starts with an unbundled family, a card face has no file, or a
  commercial font file is put under `vendor/`. It also checks that both pages
  load `js/user-fonts.js` and that the script is in `SHELL`.
