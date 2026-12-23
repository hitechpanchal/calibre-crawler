// The quote-card drawing engine.
//
// Pure browser JS with no dependencies, shipped to site/assets/cardengine.js by
// convert.js and used by the maker pop-up behind "Get Quote Card". It draws one
// card onto a canvas at any of the three layouts and any of the four sizes, in
// whichever of the catalogue faces the reader picked.
//
// The rules that keep a card from printing over itself are all here, because
// every one of them was found by a card that did:
//   - the quote block is sized by searching for the largest size that still
//     fits the field by line count AND height. It used to step down a ladder of
//     ratios, which quantised the type in 12% jumps and made the reader's +1%
//     control able to land on a smaller size than before;
//   - the hanging quote mark takes the start of the first line, which is
//     wrapped short to clear it. Its ink is half its em box, so it cannot be
//     both large and hung in the left margin: the landscape panel's margin is
//     about 5% of the width, less than the mark needs at any useful size;
//   - each layout's quote field is clamped clear of the attribution, because a
//     face with more words per line picks a bigger size and will happily print
//     through the author's name;
//   - a slot far from the cover's own 2:3 gets a contained plate rather than a
//     centre crop, which was slicing the title off a book cover;
//   - the dangling quote mark is dropped wherever the cover is a plate, since
//     the book's own display type and ours read as a collision.

var CARD_STYLES = [
  { id: 'panel', label: 'Panel', note: 'Cover in a panel, quote beside it' },
  { id: 'bleed', label: 'Full bleed', note: 'Blurred cover behind the words' },
  { id: 'editorial', label: 'Type first', note: 'Paper, quote first, small cover' }
];

var CARD_FORMATS = [
  { id: 'landscape', label: 'Landscape', note: '1200 × 630 — link previews, X, Facebook, LinkedIn', W: 1200, H: 630 },
  { id: 'wide', label: 'Wide 16:9', note: '1600 × 900 — 16:9 screens and slides', W: 1600, H: 900 },
  { id: 'square', label: 'Square 1:1', note: '1080 × 1080 — 1:1 Instagram feed', W: 1080, H: 1080 },
  { id: 'portrait', label: 'Portrait 4:5', note: '1080 × 1350 — 4:5 Instagram portrait, the tallest feed size', W: 1080, H: 1350 },
  { id: 'story', label: 'Story', note: '1080 × 1920 — stories and reels', W: 1080, H: 1920 }
];

// Fallbacks per family group, so a face that has not loaded yet still lays out
// with sane metrics instead of a default sans.
var CARD_FALLBACKS = {
  serif: 'Georgia, "Times New Roman", serif',
  sans: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  script: 'cursive, Georgia, serif',
  mono: 'ui-monospace, "Courier New", monospace',
  site: 'Georgia, serif'
};

function dominantColor(img) {
  var size = 24;
  var c = document.createElement('canvas');
  c.width = size; c.height = size;
  var g = c.getContext('2d');
  g.drawImage(img, 0, 0, size, size);
  var d = g.getImageData(0, 0, size, size).data;
  var buckets = {};
  var best = null;
  for (var i = 0; i < d.length; i += 4) {
    var r = d[i], gg = d[i + 1], b = d[i + 2];
    var max = Math.max(r, gg, b), min = Math.min(r, gg, b);
    if (max > 240 && min > 215) continue;
    if (max < 28) continue;
    var key = (r >> 4) + ',' + (gg >> 4) + ',' + (b >> 4);
    var e = buckets[key] || (buckets[key] = { n: 0, r: 0, g: 0, b: 0 });
    e.n++; e.r += r; e.g += gg; e.b += b;
    if (!best || e.n > best.n) best = e;
  }
  if (best) return { r: best.r / best.n, g: best.g / best.n, b: best.b / best.n };
  var sr = 0, sg = 0, sb = 0, sn = d.length / 4;
  for (var j = 0; j < d.length; j += 4) { sr += d[j]; sg += d[j + 1]; sb += d[j + 2]; }
  return { r: sr / sn, g: sg / sn, b: sb / sn };
}

function luminance(c) {
  function ch(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
}

function rgb(c, a) {
  return 'rgba(' + Math.round(c.r) + ',' + Math.round(c.g) + ',' + Math.round(c.b) + ',' + (a == null ? 1 : a) + ')';
}

// The maker's colour pickers hand over `#rrggbb`; anything else (an empty
// string, a half-typed value) means "leave it to the cover".
function parseColor(v) {
  if (typeof v !== 'string') return null;
  var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
  if (!m) return null;
  var h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
}

function hexOf(c) {
  function two(v) { v = Math.max(0, Math.min(255, Math.round(v))).toString(16); return v.length < 2 ? '0' + v : v; }
  return '#' + two(c.r) + two(c.g) + two(c.b);
}

// `firstW` lets the opening line be narrower than the rest, which is how the
// hanging quote mark gets its room: the mark sits at the column edge and the
// first line starts after it.
function wrapLines(ctx, text, maxW, firstW) {
  var words = String(text).split(/\s+/).filter(Boolean);
  var lines = [];
  var cur = '';
  for (var i = 0; i < words.length; i++) {
    var w = words[i];
    var limit = lines.length ? maxW : (firstW == null ? maxW : firstW);
    var t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width <= limit) { cur = t; continue; }
    if (cur) { lines.push(cur); cur = ''; limit = maxW; }
    if (ctx.measureText(w).width <= limit) { cur = w; continue; }
    var chunk = '';
    for (var k = 0; k < w.length; k++) {
      var t2 = chunk + w[k];
      if (ctx.measureText(t2).width > limit && chunk) { lines.push(chunk); chunk = w[k]; limit = maxW; }
      else { chunk = t2; }
    }
    cur = chunk;
  }
  if (cur) lines.push(cur);
  return lines;
}

function fitText(ctx, str, maxW) {
  str = String(str || '');
  if (ctx.measureText(str).width <= maxW) return str;
  var s = str;
  while (s.length > 1 && ctx.measureText(s + '\u2026').width > maxW) s = s.slice(0, -1);
  return s + '\u2026';
}

// The three designs, laid out for any aspect. `vertical` is true when the card
// is taller than it is wide, which is when the cover has to go across the top
// rather than down the side.
function layout(W, H, style) {
  var vertical = H > W * 1.05;
  var pad = Math.round(Math.min(W, H) * 0.062);
  var g = { W: W, H: H, pad: pad, vertical: vertical, style: style };

  if (style === 'bleed') {
    g.text = vertical
      ? { x: Math.round(W * 0.10), y: Math.round(H * 0.14), w: Math.round(W * 0.80), h: Math.round(H * 0.56) }
      : { x: Math.round(W * 0.10), y: Math.round(H * 0.16), w: Math.round(W * 0.80), h: Math.round(H * 0.55) };
    g.attrY = Math.round(H * (vertical ? 0.90 : 0.80));
    g.ruleY = g.attrY - Math.round(H * (vertical ? 0.085 : 0.09));
    g.brand = { x: Math.round(W * 0.10), y: Math.round(H * 0.10), align: 'left' };
    g.maxLines = vertical ? 18 : 9;
    g.scale = 1;
    return g;
  }

  if (style === 'editorial') {
    g.text = vertical
      ? { x: pad + 26, y: Math.round(H * 0.15), w: W - (pad + 26) * 2, h: Math.round(H * 0.52) }
      : { x: Math.round(W * 0.10), y: Math.round(H * 0.14), w: Math.round(W * 0.80), h: Math.round(H * 0.40) };
    var tw = vertical ? Math.round(W * 0.105) : Math.round(W * 0.078);
    g.thumb = { w: tw, h: Math.round(tw * 1.5) };
    g.thumbTop = Math.round(H * (vertical ? 0.74 : 0.64));
    g.attrY = g.thumbTop + Math.round(g.thumb.h * 0.62);
    g.ruleY = g.thumbTop - Math.round(H * (vertical ? 0.045 : 0.035));
    g.brand = { x: W - pad, y: Math.round(H * 0.07), align: 'right' };
    g.maxLines = vertical ? 16 : 9;
    return g;
  }

  // panel
  // A tall narrow slot crops a 2:3 cover down the middle and slices the title
  // off, so anything away from the landscape proportions gets a contained
  // "book plate" on the colour field instead: the whole cover, intact, with a
  // soft shadow. Only the landscape panel -- where the slot is close to the
  // cover's own 2:3 -- still crops to fill.
  if (vertical) {
    var cw = Math.round(W * 0.40);
    g.plate = true;
    g.cover = { x: Math.round((W - cw) / 2), y: Math.round(H * 0.055), w: cw, h: Math.round(cw * 1.5) };
    g.text = { x: pad + 8, y: g.cover.y + g.cover.h + Math.round(H * 0.045), w: W - (pad + 8) * 2, h: Math.round(H * 0.30) };
    g.attrY = H - Math.round(H * 0.145);
    g.brand = { x: pad + 8, y: H - Math.round(H * 0.055), align: 'left' };
    g.maxLines = 16;
  } else if (W / H < 1.4) {
    var pw = Math.round(W * 0.36);
    g.plate = true;
    var ph = Math.round(pw * 1.5);
    g.cover = { x: Math.round(pw * 0.20), y: Math.round((H - ph) / 2), w: pw, h: ph };
    var cx = Math.round(pw * 0.20) + pw + Math.round(W * 0.05);
    g.text = { x: cx, y: g.cover.y, w: W - cx - Math.round(W * 0.07), h: Math.round(H * 0.50) };
    g.attrY = H - Math.round(H * 0.17);
    g.brand = { x: cx, y: H - Math.round(H * 0.06), align: 'left' };
    g.maxLines = 12;
  } else {
    var panelW = Math.round(W * 0.30);
    g.cover = { x: 0, y: 0, w: panelW, h: H };
    var colX = panelW + Math.round(W * 0.047);
    g.text = { x: colX, y: Math.round(H * 0.15), w: W - colX - Math.round(W * 0.06), h: Math.round(H * 0.54) };
    g.attrY = H - Math.round(H * 0.17);
    g.brand = { x: colX, y: H - Math.round(H * 0.06), align: 'left' };
    g.maxLines = 9;
  }
  return g;
}

function drawCover(ctx, img, r, wash, shadow) {
  if (shadow) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.34)';
    ctx.shadowBlur = Math.round(r.w * 0.09);
    ctx.shadowOffsetY = Math.round(r.w * 0.035);
    ctx.fillStyle = '#000';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.restore();
  }
  var scale = Math.max(r.w / img.width, r.h / img.height);
  var dw = img.width * scale, dh = img.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  ctx.drawImage(img, r.x + (r.w - dw) / 2, r.y + (r.h - dh) / 2, dw, dh);
  if (wash) { ctx.fillStyle = wash; ctx.fillRect(r.x, r.y, r.w, r.h); }
  ctx.restore();
}

// o: { W, H, style, font, weight, category, quote, author, book, brand, url, img,
//      lineHeight?, sizeScale?, bg?, ink? }
//
// `bg` and `ink` are optional `#rrggbb` overrides from the maker's colour
// pickers. With neither, the card is coloured by the cover (as it always was);
// setting only one leaves the other's contrast worked out from it.
//
// `font` is the canvas family name from the catalogue; `category` picks the CSS
// fallback so an unloaded face still lays out sensibly. `lineHeight` and
// `sizeScale` are optional per-family corrections: a script face needs room, a
// condensed sans can take more words per line.
function drawCard(ctx, o) {
  var W = o.W, H = o.H, style = o.style;
  var g = layout(W, H, style);
  var bgOverride = parseColor(o.bg);
  var coverColor = dominantColor(o.img);
  // Type first prints on its own paper, so that -- not the cover's colour -- is
  // the ground the card reports to the pickers and measures contrast against.
  var bg = bgOverride || (style === 'editorial' ? parseColor('#F7F1E5') : coverColor);
  var inkOverride = parseColor(o.ink);
  // The spine down the left of a Type first card: the maker's pick, else the
  // picked background, else the cover's own colour.
  var spineColor = parseColor(o.spine) || bgOverride || coverColor;
  var dark = luminance(bg) < 0.5;
  var onColor = dark ? '#F8F4EC' : '#1B1710';
  var inkHex = inkOverride
    ? hexOf(inkOverride)
    : (style === 'editorial' && !bgOverride ? '#2A2018' : onColor);
  var fallback = CARD_FALLBACKS[o.category] || CARD_FALLBACKS.serif;
  var face = function (px, w, italic) {
    return (italic ? 'italic ' : '') + (w || o.weight || 400) + ' ' + px + 'px "' + o.font + '", ' + fallback;
  };
  var lineFactor = o.lineHeight || 1.36;
  // The reader's own nudge, in pixels of type. It moves the size the card would
  // otherwise set -- not just the ceiling the fit search may climb to. That
  // distinction is the whole point: with only the ceiling moved, every quote long
  // enough to be fit-limited (which is most of them) ignored the control entirely.
  var nudge = Math.round(o.quoteNudge || 0);
  if (nudge > 10) nudge = 10;
  if (nudge < -10) nudge = -10;
  var base = Math.min(W, H) * (o.sizeScale || 1) * (style === 'bleed' ? 0.115 : 0.125);
  // Where the column's words sit: a left-aligned card may hang its opening quote
  // mark in the margin, centred and right-aligned ones cannot, so those print
  // without the mark and without a first-line indent.
  var align = o.align === 'center' || o.align === 'right' ? o.align : 'left';

  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // ---- ground -------------------------------------------------------------
  if (style === 'bleed') {
    // The blurred cover stays under every full-bleed card, a picked background or
    // not: it is what gives the ground its depth instead of a flat rectangle.
    //
    // With a picked background the cover is drained of its own colour first, so
    // the hue on the card is the pick and only the cover's light and shade show
    // through; the wash is then heavy enough (75-92%) that the ground reads as
    // that colour. An automatic card keeps the cover's colour and the lighter
    // gradient that carries it across.
    ctx.save();
    if (ctx.filter !== undefined) {
      ctx.filter = 'blur(' + Math.round(Math.min(W, H) * 0.03) + 'px)' + (bgOverride ? ' saturate(0)' : '');
    }
    var s = Math.max((W * 1.24) / o.img.width, (H * 1.24) / o.img.height);
    ctx.drawImage(o.img, (W - o.img.width * s) / 2, (H - o.img.height * s) / 2, o.img.width * s, o.img.height * s);
    ctx.restore();
    if (ctx.filter !== undefined) ctx.filter = 'none';
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    if (bgOverride) {
      grad.addColorStop(0, rgb(bg, 0.75));
      grad.addColorStop(1, rgb(bg, 0.92));
    } else {
      grad.addColorStop(0, rgb(bg, 0.38));
      grad.addColorStop(0.45, rgb(bg, 0.72));
      grad.addColorStop(1, rgb(bg, 0.94));
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  } else if (style === 'editorial') {
    ctx.fillStyle = rgb(bg);
    ctx.fillRect(0, 0, W, H);
    // The spine down the left edge, in its own colour when the maker gave one.
    // Its width is capped well clear of the words, which start a fixed inset in.
    var spineW = Math.min(Math.max(0, Math.round(o.spineW == null ? 14 : o.spineW)), Math.round(W * 0.07));
    if (spineW > 0) {
      ctx.fillStyle = rgb(spineColor);
      ctx.fillRect(0, 0, spineW, H);
    }
  } else {
    ctx.fillStyle = rgb(bg);
    ctx.fillRect(0, 0, W, H);
    drawCover(ctx, o.img, g.cover, g.plate ? null : rgb(bg, 0.42), !!g.plate);
    if (!g.plate) {
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      if (g.vertical) ctx.fillRect(0, g.cover.h, W, 1);
      else ctx.fillRect(g.cover.w, 0, 1, H);
    }
  }

  // No style may let its quote field reach the attribution: a face with a
  // smaller footprint (EB Garamond) packs more words per line, picks a bigger
  // size, and used to print straight through the author line.
  var fieldLimit = g.attrY - g.text.y - Math.round(H * 0.06);
  if (style === 'editorial') fieldLimit = (g.ruleY || g.attrY) - g.text.y - Math.round(H * 0.03);
  if (fieldLimit > 0 && g.text.h > fieldLimit) g.text.h = fieldLimit;

  // The reader's picks win; otherwise the editorial card keeps its brown ink,
  // and a card whose background has been changed gets contrast worked out
  // against that new background rather than against the cover it came from.
  var ink = inkOverride
    ? rgb(inkOverride)
    : (style === 'editorial' && !bgOverride ? '#2A2018' : onColor);
  var muted = inkOverride
    ? rgb(inkOverride, 0.72)
    : (style === 'editorial' && !bgOverride ? '#6B5B49' : (dark ? 'rgba(248,244,236,0.78)' : 'rgba(27,23,16,0.72)'));

  // ---- the quote ----------------------------------------------------------
  var display = String(o.quote || '').trim();
  // The reader's own marks, single or double. The quote's own enclosing pair is
  // stripped so the card never prints two sets of them.
  var markChar = o.mark === 'single' ? '\u2018' : '\u201C';
  if (style !== 'bleed') display = display.replace(/^["\u2018\u201C](.*)["\u2019\u201D]$/, '$1');
  // The hanging mark, and how much of the first line it takes.
  //
  // A quotation mark's ink is about half its em box -- far wider than it looks
  // -- so a mark this much larger than the type cannot simply live in the left
  // margin of any layout: the landscape panel gives the column barely 5% of the
  // width in which to hang it. Instead the mark sits at the column's left edge
  // and the opening line is wrapped short to clear it, which is what a printed
  // book does and what makes the mark readable at size.
  var markRef = 100;
  function inkRatioOf(ch) {
    ctx.font = '900 ' + markRef + 'px "Playfair Display", Georgia, serif';
    var m = ctx.measureText(ch);
    return ((m.actualBoundingBoxRight > 0 ? m.actualBoundingBoxRight : m.width) +
            (m.actualBoundingBoxLeft > 0 ? m.actualBoundingBoxLeft : 0)) / markRef;
  }
  var markInkRatio = inkRatioOf(markChar);
  // A single mark's ink is a fraction of the double one's, so at the same type
  // size it would read as a speck. It is drawn larger to sit at the same weight,
  // which is what makes the choice a change of mark rather than of size.
  var doubleRatio = inkRatioOf('\u201C');
  var markBoost = 1;
  if (markChar !== '\u201C' && markInkRatio > 0.001) markBoost = Math.min(2.4, doubleRatio / markInkRatio);
  var MARK_SCALE = 2.05;
  var MARK_GAP = 0.30;                     // gap between mark and first line, in type sizes
  var showsMark = style !== 'bleed' && !g.plate && align === 'left';
  // The mark's own width, in pixels, once the card knows how big it will set it.
  // Kept out of `indentFor` until then (0 means "size it from the type"), because
  // the mark is sized from the card's own choice, not from the reader's nudge.
  var markInk = 0;
  function indentFor(sz) {
    // Width the first line gives up to the mark, in whole pixels.
    if (!showsMark) return 0;
    return (markInk || Math.round(sz * MARK_SCALE * markInkRatio)) + Math.round(sz * MARK_GAP);
  }

  // The largest size that fits, found by search rather than by stepping down a
  // coarse ladder. A ladder quantises the type in 12% jumps, which made the
  // reader's +1% button able to land on a *smaller* size than before.
  //
  // `room` is how tall the words may stand. The layout keeps a gap between the
  // quote and the rule (the 6% below, and the centring slack in g.text.h), and a
  // reader asking for bigger type may spend that gap; the absolute ceiling is the
  // rule itself, so even +10px can never print over the attribution.
  var ceiling = (style === 'editorial' ? (g.ruleY || g.attrY) : g.attrY) - g.text.y - Math.round(H * 0.035);
  var maxH = Math.max(g.text.h, ceiling);

  function fitUnder(cap, fieldH) {
    var lo = Math.max(8, Math.round(base * 0.15));
    var hi = Math.max(lo, Math.round(cap));
    var best = null, bestLines = null;
    for (var step = 0; step < 14 && lo <= hi; step++) {
      var mid = Math.round((lo + hi) / 2);
      var lh = Math.round(mid * lineFactor);
      ctx.font = face(mid);
      var trial = wrapLines(ctx, display, g.text.w, g.text.w - indentFor(mid));
      if (trial.length <= g.maxLines && trial.length * lh <= fieldH) {
        best = mid; bestLines = trial; lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return { size: best || lo, lines: bestLines };
  }

  // Two sizes: what the layout picks on its own, and the biggest that still fits
  // when the reader has asked for more. The nudge then moves the first and is
  // clamped by the second, which is why every click changes the type unless the
  // quote is already at the room's edge.
  var auto = fitUnder(base, g.text.h);
  // The mark is sized from the card's own choice of type, so nudging the quote
  // bigger or smaller leaves it alone -- only the words move.
  var markSize = Math.round(auto.size * MARK_SCALE * markBoost);
  markInk = Math.round(markSize * markInkRatio);
  // Fit again now that the mark's real width is known, so the opening line clears
  // it at the size actually used rather than at the provisional one.
  auto = fitUnder(base, g.text.h);
  var allowed = nudge > 0 ? fitUnder(base + nudge, maxH) : auto;
  var size = Math.max(8, Math.min(auto.size + nudge, allowed.size));
  var lines, font, lineH;
  lineH = Math.round(size * lineFactor);
  font = face(size);
  ctx.font = font;
  if (size === auto.size && auto.lines) lines = auto.lines;
  else if (size === allowed.size && allowed.lines) lines = allowed.lines;
  else lines = wrapLines(ctx, display, g.text.w, g.text.w - indentFor(size));
  var atMax = size >= allowed.size;
  var room = Math.min(g.maxLines, Math.max(1, Math.floor(maxH / lineH)));
  if (lines.length > room) {
    lines = lines.slice(0, room);
    ctx.font = font;
    var last = lines[room - 1];
    var lastW = room === 1 ? g.text.w - indentFor(size) : g.text.w;
    while (last.length > 1 && ctx.measureText(last + '\u2026').width > lastW) last = last.slice(0, -1);
    lines[room - 1] = last + '\u2026';
  }
  var blockH = lines.length * lineH;
  // Centred in its column while it fits it; once a bigger nudge has spent the
  // slack, the block starts at the top and grows down into the gap it was given.
  var y = g.text.y + Math.max(0, (g.text.h - blockH) / 2);

  // The quote mark hangs in the margin beside the first line, not over the
  // cover: a photographed cover already carries its own display type, and two
  // big marks in one card read as a collision.
  //
  // It is placed by its ink, not by its advance width -- a quotation mark's ink
  // is a fraction of its em box -- and its right edge is held a fixed gap clear
  // of g.text.x, so the mark grows into the margin instead of onto the words.
  // The whole mark is also sized well beyond the type so it reads as a printed
  // device rather than a stray character.
  ctx.fillStyle = ink;
  var markIndent = 0;
  if (showsMark) {
    ctx.save();
    ctx.globalAlpha = style === 'editorial' ? 0.26 : 0.34;
    ctx.font = '900 ' + markSize + 'px "Playfair Display", Georgia, serif';
    ctx.textBaseline = 'alphabetic';
    var mark = ctx.measureText(markChar);
    var inkLeft = mark.actualBoundingBoxLeft > 0 ? mark.actualBoundingBoxLeft : 0;
    var inkAsc = mark.actualBoundingBoxAscent > 0 ? mark.actualBoundingBoxAscent : markSize * 0.62;
    // Ink left edge on the column edge, ink top on the first line's cap top.
    ctx.fillText(markChar, g.text.x - inkLeft, y + Math.round(size * 0.12) + inkAsc);
    ctx.restore();
    markIndent = indentFor(size);
  }

  ctx.fillStyle = ink;
  ctx.font = font;
  ctx.textBaseline = 'top';
  // One anchor per alignment: the column edges for left and right, its middle for
  // centre. Only a left-aligned card carries the hanging mark, so only it needs
  // the first line pushed clear of one.
  ctx.textAlign = align === 'center' ? 'center' : align === 'right' ? 'right' : 'left';
  var anchorX = align === 'center' ? g.text.x + g.text.w / 2 : align === 'right' ? g.text.x + g.text.w : g.text.x;
  for (var n = 0; n < lines.length; n++) {
    ctx.fillText(lines[n], anchorX + (n === 0 ? markIndent : 0), y + n * lineH);
  }
  ctx.textAlign = 'left';

  // ---- attribution --------------------------------------------------------
  var attrX = g.text.x, attrW = g.text.w;
  if (style === 'editorial') {
    drawCover(ctx, o.img, { x: attrX, y: g.thumbTop, w: g.thumb.w, h: g.thumb.h }, null);
    attrX = attrX + g.thumb.w + Math.round(W * 0.028);
    attrW = g.text.w - (attrX - g.text.x);
  }
  if (style !== 'panel') {
    ctx.strokeStyle = inkOverride
      ? rgb(inkOverride, 0.25)
      : (style === 'editorial' && !bgOverride ? 'rgba(42,32,24,0.20)' : (dark ? 'rgba(248,244,236,0.30)' : 'rgba(27,23,16,0.25)'));
    ctx.lineWidth = 1;
    var ry = g.ruleY != null ? g.ruleY : Math.round(g.attrY - H * 0.10);
    ctx.beginPath();
    ctx.moveTo(g.text.x, ry + 0.5);
    ctx.lineTo(g.text.x + g.text.w, ry + 0.5);
    ctx.stroke();
  }

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  var nameSize = Math.round(Math.min(W, H) * (g.vertical ? 0.032 : 0.030));
  var bookSize = Math.round(nameSize * 0.72);
  // A script face belongs to the quote alone. Set in 600-weight capitals, a
  // signature face turns the author's name into a flourish that is harder to
  // read than the quote, and the book line underneath it into a second script
  // nobody asked for. On script cards the attribution stays in Matangi -- the
  // catalogue's humanist sans -- so only the words of the quote change hand.
  var scriptQuote = o.category === 'script';
  var attrFace = function (px, weight, italic) {
    if (!scriptQuote) return face(px, weight, italic);
    // 300 is the only Matangi cut the project ships; asking for more would be a
    // synthesised bold on a light face, which at caption size reads as a smudge.
    return (italic ? 'italic ' : '') + '300 ' + px + 'px "Card Matangi", system-ui, sans-serif';
  };
  // Mono faces have no true bold to lean on: the author line gets a letter-spaced
  // capital in the same weight instead of a synthesised one, which looks smeared.
  var smallCaps = !scriptQuote;
  // Alignment belongs to the quote alone: the name and the book stay flush left
  // under it, where a printed signature sits whatever the words above do.
  ctx.fillStyle = ink;
  if (o.author) {
    ctx.font = attrFace(nameSize, smallCaps
      ? Math.min(700, Math.max(600, Math.round((o.weight || 400) * 1.5)))
      : 500);
    var name = String(o.author).toUpperCase();
    ctx.save();
    if (ctx.letterSpacing !== undefined) ctx.letterSpacing = Math.round(nameSize * (smallCaps ? 0.09 : 0.03)) + 'px';
    ctx.fillText(fitText(ctx, name, attrW), attrX, g.attrY);
    ctx.restore();
  }
  if (o.book) {
    ctx.fillStyle = muted;
    // A synthesised italic on a script face is the same slant already in the
    // letterforms, so only the text families get the italic book line.
    ctx.font = scriptQuote
      ? attrFace(bookSize, 400, false)
      : face(bookSize, o.weight || 400, o.category === 'serif' || o.category === 'sans' || o.category === 'site');
    ctx.fillText(fitText(ctx, o.book, attrW), attrX, g.attrY + Math.round(bookSize * 1.55));
  }

  // ---- brand --------------------------------------------------------------
  ctx.fillStyle = inkOverride
    ? rgb(inkOverride, 0.62)
    : (style === 'editorial' && !bgOverride ? '#7A6448' : (dark ? 'rgba(248,244,236,0.72)' : 'rgba(27,23,16,0.62)'));
  ctx.font = '500 ' + Math.round(Math.min(W, H) * 0.016) + 'px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = g.brand.align === 'right' ? 'right' : 'left';
  if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '2px';
  ctx.fillText(String(o.brand || '').toUpperCase() + (o.url ? '   ' + o.url : ''), g.brand.x, g.brand.y);
  ctx.textAlign = 'left';
  if (ctx.letterSpacing !== undefined) ctx.letterSpacing = '0px';
  // ---- border -------------------------------------------------------------
  // A frame in the card's own ink, inset from the edge so a thick line sits
  // inside the card instead of straddling its crop. The stroke is centred on the
  // inset rectangle the way a canvas border always is, hence the half-width.
  var borderW = Math.round(o.border || 0);
  // The frame's colour: the maker's pick, else the text colour the card chose,
  // which is what it has always been.
  var borderC = parseColor(o.borderInk) || parseColor(inkHex);
  if (borderW > 0) {
    var inset = Math.max(0, Math.round(o.borderInset || 0));
    var half = borderW / 2;
    ctx.save();
    ctx.strokeStyle = rgb(borderC);
    ctx.lineWidth = borderW;
    ctx.strokeRect(inset + half, inset + half, W - (inset + half) * 2, H - (inset + half) * 2);
    ctx.restore();
  }

  // The maker reads these back: the px size it actually set, whether the type can
  // go any bigger at all, so the + button can say so instead of doing nothing.
  g.quoteSize = size;
  g.sizeAtMax = atMax;
  // What the card actually ended up with, so the pickers can show the cover's
  // own colours while they are on "automatic".
  g.bgHex = hexOf(bg);
  g.inkHex = inkHex;
  g.spineHex = hexOf(spineColor);
  g.borderHex = hexOf(borderC);
  return g;
}

// Same file, two audiences: convert.js writes it to site/assets/cardengine.js
// as a plain script, and the Node checks can require() it.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { drawCard, dominantColor, luminance, wrapLines, fitText, parseColor, hexOf, CARD_STYLES, CARD_FORMATS, CARD_FALLBACKS };
}
if (typeof window !== 'undefined') {
  window.CardEngine = { drawCard: drawCard, CARD_STYLES: CARD_STYLES, CARD_FORMATS: CARD_FORMATS };
}
