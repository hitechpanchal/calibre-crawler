'use strict';

// The typefaces the quote-card maker offers.
//
// One catalogue, used by three things: convert.js (to copy the files and emit the
// @font-face rules), the browser (to build the font menu, in category order), and
// tools/fetch-card-fonts.js (to download them). Keeping it in one place is what
// stops the menu offering a face the stylesheet never declares.
//
// Every family in the `fonts/card/` group is on Google Fonts under the SIL Open
// Font Licence 1.1, which allows self-hosting and redistribution inside a
// website. `bundled` entries already ship in fonts/ for the site's own text
// (style.css declares them), so they are offered here but not fetched twice.
//
// `canvas` is the family name canvas draw code must use; `weight` is the cut the
// file contains. Script faces are single-weight by design — do not ask them for
// 600 and expect anything but a synthesised bold.

var FONTS = [
  // The site's own faces, first in the menu.
  { id: 'literata', canvas: 'Literata', family: 'Literata', label: 'Literata', category: 'site', weight: 300, file: 'literata-latin.woff2', bundled: true, note: 'The site body face' },
  { id: 'playfair', canvas: 'Playfair Display', family: 'Playfair Display', label: 'Playfair Display', category: 'site', weight: 400, file: 'playfairdisplay-latin.woff2', bundled: true, note: 'The site heading face' },

  { id: 'cormorant', canvas: 'Card Cormorant', family: 'Cormorant Garamond', label: 'Cormorant Garamond', category: 'serif', weight: 300, file: 'cormorant-300.woff2', note: 'Delicate, high contrast' },
  { id: 'ebgaramond', canvas: 'Card EB Garamond', family: 'EB Garamond', label: 'EB Garamond', category: 'serif', weight: 400, file: 'ebgaramond-400.woff2', note: 'The classic book face' },
  { id: 'spectral', canvas: 'Card Spectral', family: 'Spectral', label: 'Spectral', category: 'serif', weight: 300, file: 'spectral-300.woff2', note: 'Crisp on screen, light' },
  { id: 'newsreader', canvas: 'Card Newsreader', family: 'Newsreader', label: 'Newsreader', category: 'serif', weight: 300, file: 'newsreader-300.woff2', note: 'Modern editorial' },
  { id: 'instrumentserif', canvas: 'Card Instrument Serif', family: 'Instrument Serif', label: 'Instrument Serif', category: 'serif', weight: 400, file: 'instrumentserif-400.woff2', note: 'Fashion-magazine display' },
  { id: 'librebaskerville', canvas: 'Card Libre Baskerville', family: 'Libre Baskerville', label: 'Libre Baskerville', category: 'serif', weight: 400, file: 'librebaskerville-400.woff2', note: 'Sturdy, wide, very readable' },

  { id: 'matangi', canvas: 'Card Matangi', family: 'Matangi', label: 'Matangi', category: 'sans', weight: 300, file: 'matangi-300.woff2', note: 'Devanagari-first, humanist Latin' },
  { id: 'inter', canvas: 'Card Inter', family: 'Inter', label: 'Inter', category: 'sans', weight: 400, file: 'inter-400.woff2', note: 'Neutral, screen-native' },
  { id: 'montserrat', canvas: 'Card Montserrat', family: 'Montserrat', label: 'Montserrat', category: 'sans', weight: 400, file: 'montserrat-400.woff2', note: 'Geometric, wide' },
  { id: 'poppins', canvas: 'Card Poppins', family: 'Poppins', label: 'Poppins', category: 'sans', weight: 300, file: 'poppins-300.woff2', note: 'Geometric, round, light' },
  { id: 'oswald', canvas: 'Card Oswald', family: 'Oswald', label: 'Oswald', category: 'sans', weight: 400, file: 'oswald-400.woff2', note: 'Condensed, poster-like' },

  { id: 'greatvibes', canvas: 'Card Great Vibes', family: 'Great Vibes', label: 'Great Vibes', category: 'script', weight: 400, file: 'greatvibes-400.woff2', note: 'Flowing formal script' },
  { id: 'dancingscript', canvas: 'Card Dancing Script', family: 'Dancing Script', label: 'Dancing Script', category: 'script', weight: 400, file: 'dancingscript-400.woff2', note: 'Loose, friendly handwriting' },
  { id: 'caveat', canvas: 'Card Caveat', family: 'Caveat', label: 'Caveat', category: 'script', weight: 400, file: 'caveat-400.woff2', note: 'Pen writing, informal' },
  { id: 'parisienne', canvas: 'Card Parisienne', family: 'Parisienne', label: 'Parisienne', category: 'script', weight: 400, file: 'parisienne-400.woff2', note: 'Fine italic script' },

  { id: 'jetbrainsmono', canvas: 'Card JetBrains Mono', family: 'JetBrains Mono', label: 'JetBrains Mono', category: 'mono', weight: 400, file: 'jetbrainsmono-400.woff2', note: 'Coding mono, generous spacing' },
  { id: 'ibmplexmono', canvas: 'Card IBM Plex Mono', family: 'IBM Plex Mono', label: 'IBM Plex Mono', category: 'mono', weight: 400, file: 'ibmplexmono-400.woff2', note: 'Typewriter, engineering' },
  { id: 'spacemono', canvas: 'Card Space Mono', family: 'Space Mono', label: 'Space Mono', category: 'mono', weight: 400, file: 'spacemono-400.woff2', note: 'Quirky, retro-terminal' },
  { id: 'courierprime', canvas: 'Card Courier Prime', family: 'Courier Prime', label: 'Courier Prime', category: 'mono', weight: 400, file: 'courierprime-400.woff2', note: 'Manuscript courier' }
];

// Group order and labels for the menu. The maker renders the menu in this order
// so a reader looking for handwriting does not have to scan the serifs first.
var CATEGORIES = [
  { id: 'site', label: 'The site’s own' },
  { id: 'serif', label: 'Serif' },
  { id: 'sans', label: 'Sans' },
  { id: 'script', label: 'Handwriting & script' },
  { id: 'mono', label: 'Monospace' }
];

// The families with a file under fonts/card/. Bundled faces are declared by
// style.css already.
function cardFonts() {
  return FONTS.filter((f) => !f.bundled);
}

// @font-face rules for the card faces, appended to the site stylesheet by
// render.js so every page that can open the maker also has the faces declared.
// font-display: swap with a local fallback in the canvas code means a visitor
// who opens the maker before the face arrives still sees a card.
function faces() {
  return cardFonts()
    .map((f) => `@font-face{font-family:'${f.canvas}';font-style:normal;font-weight:${f.weight};font-display:swap;src:url(fonts/card/${f.file}) format('woff2')}`)
    .join('\n');
}

// The catalogue as the browser needs it: no filesystem detail, no Node API.
function browserCatalogue() {
  return FONTS.map((f) => ({
    id: f.id,
    canvas: f.canvas,
    label: f.label,
    category: f.category,
    weight: f.weight,
    note: f.note || ''
  }));
}

// The same file is required by Node and loaded as a plain <script> in the
// browser, so both exports are guarded: no `module` object in a page, no
// `window` in the build.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FONTS, CATEGORIES, cardFonts, faces, browserCatalogue };
}
if (typeof window !== 'undefined') {
  window.CARD_FONT_CATALOGUE = { fonts: browserCatalogue(), categories: CATEGORIES };
}
