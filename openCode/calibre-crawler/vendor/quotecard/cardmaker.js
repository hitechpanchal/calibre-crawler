// The quote-card maker: the pop-up behind "Get Quote Card".
//
// Shipped to site/assets/cardmaker.js. It owns its whole dialog — markup, styles
// come from lib/style.css — so a quote page only needs a script tag and this
// file fills in the rest. Depends on window.CardEngine (the drawing code) and
// window.CARD_FONT_CATALOGUE (the faces), both loaded before it.
//
// What it does: one card at a time, with a fixed set of layouts, four sizes and
// the whole typeface catalogue, then a download in JPEG, PNG or WebP (or the
// native share sheet where the browser has one). The last choice is remembered
// in localStorage, because nobody wants to re-pick their layout for every card.

(function () {
  'use strict';

  var engine = window.CardEngine;
  var catalogue = window.CARD_FONT_CATALOGUE;
  if (!engine || !catalogue) return;

  var STORE_KEY = 'owl:quote-card';
  var FORMATS = engine.CARD_FORMATS;
  var STYLES = engine.CARD_STYLES;
  var FONTS = catalogue.fonts || [];
  var CATEGORIES = catalogue.categories || [];
  var MIME = [
    { id: 'image/jpeg', label: 'JPG', ext: 'jpg', quality: 0.92, note: 'smallest file, best for sharing' },
    { id: 'image/png', label: 'PNG', ext: 'png', quality: undefined, note: 'sharpest text, larger file' },
    { id: 'image/webp', label: 'WebP', ext: 'webp', quality: 0.94, note: 'small and sharp, newer browsers only' }
  ];

  // A number stored beside the string prefs: the reader's own text-size nudge, in
  // pixels of type, two a step and ten either way. Pixels rather than a percentage
  // because a percentage of a fitted size can round to the same size twice in a
  // row, which is how the old control managed to look broken.
  var NUDGE_MIN = -10;
  var NUDGE_MAX = 10;
  var NUDGE_STEP = 2;
  // The frame around the card, in pixels of line, and how far its edge sits from
  // the card's own edge. Zero thickness is no frame at all.
  var BORDER_MIN = 2;
  var BORDER_MAX = 24;
  var BORDER_STEP = 2;
  var INSET_MAX = 120;
  var INSET_STEP = 4;
  // The edge down the left of a Type first card: 14 px of cover colour is the
  // look it has always had, and 0 removes it.
  var SPINE_DEFAULT = 14;
  var SPINE_MAX = 48;
  var SPINE_STEP = 2;
  var ALIGNS = [
    { id: 'left', label: 'Align left' },
    { id: 'center', label: 'Centre' },
    { id: 'right', label: 'Align right' }
  ];
  var CASES = [
    { id: 'original', label: 'Original' },
    { id: 'lower', label: 'lowercase' },
    { id: 'upper', label: 'UPPERCASE' },
    { id: 'title', label: 'Title Case' },
    { id: 'sentence', label: 'Sentence case' },
    { id: 'reverse', label: 'Reverse case' }
  ];
  var HEX = /^#[0-9a-f]{6}$/i;
  var prefs = { style: 'panel', format: 'landscape', font: 'cormorant', mime: 'image/jpeg', align: 'left', mark: 'double', nudge: 0, case: 'original', ink: '', bg: '', border: 8, borderOn: false, borderInk: '', borderInset: 16, spine: '', spineW: SPINE_DEFAULT, qr: true };
  try {
    var saved = JSON.parse(window.localStorage.getItem(STORE_KEY) || '{}');
    for (var k in prefs) {
      // Colours are deliberately not read back: a pick made for one quote must
      // not greet the next card. (Older browsers may still hold a saved pair;
      // it is ignored and dropped on the next save.)
      if (k === 'ink' || k === 'bg' || k === 'spine' || k === 'borderInk') continue;
      if (saved && typeof saved[k] === 'string' && saved[k]) prefs[k] = saved[k];
    }
    if (saved && typeof saved.nudge === 'number') prefs.nudge = saved.nudge;
    if (saved && typeof saved.border === 'number') prefs.border = saved.border;
    if (saved && typeof saved.borderInset === 'number') prefs.borderInset = saved.borderInset;
    // Older cards had no on/off switch: a stored width above zero meant a border.
    if (saved && typeof saved.borderOn === 'boolean') prefs.borderOn = saved.borderOn;
    else if (saved && typeof saved.border === 'number') prefs.borderOn = saved.border > 0;
    if (saved && typeof saved.spineW === 'number') prefs.spineW = saved.spineW;
    if (saved && typeof saved.qr === 'boolean') prefs.qr = saved.qr;
  } catch (e) { /* private mode, or a value someone edited by hand */ }
  // An older card stored a percentage (95-105). Its step was too fine to be worth
  // carrying over, so those readers start again from the card's own size.
  prefs.nudge = Math.min(NUDGE_MAX, Math.max(NUDGE_MIN, Math.round((prefs.nudge || 0) / NUDGE_STEP) * NUDGE_STEP));
  if (!ALIGNS.some(function (a) { return a.id === prefs.align; })) prefs.align = 'left';
  if (prefs.mark !== 'single') prefs.mark = 'double';
  if (!CASES.some(function (c) { return c.id === prefs.case; })) prefs.case = 'original';
  // Colour pickers always hand back #rrggbb; anything else means "automatic",
  // the colours the card takes from the cover.
  if (!HEX.test(prefs.ink)) prefs.ink = '';
  if (!HEX.test(prefs.bg)) prefs.bg = '';
  prefs.border = Math.min(BORDER_MAX, Math.max(BORDER_MIN, Math.round(prefs.border || 8)));
  prefs.borderInset = Math.min(INSET_MAX, Math.max(0, Math.round(prefs.borderInset == null ? 16 : prefs.borderInset)));
  prefs.spineW = Math.min(SPINE_MAX, Math.max(0, Math.round(prefs.spineW == null ? SPINE_DEFAULT : prefs.spineW)));

  // A font id that has since been removed from the catalogue would otherwise
  // leave the menu blank and the card in the fallback face.
  if (!FONTS.some(function (f) { return f.id === prefs.font; })) prefs.font = FONTS[0] ? FONTS[0].id : '';
  if (!FORMATS.some(function (f) { return f.id === prefs.format; })) prefs.format = 'landscape';
  if (!STYLES.some(function (s) { return s.id === prefs.style; })) prefs.style = 'panel';
  if (!MIME.some(function (m) { return m.id === prefs.mime; })) prefs.mime = 'image/jpeg';

  function savePrefs() {
    try {
      // Everything but the colours is remembered; see the note above.
      var keep = {};
      for (var key in prefs) {
        if (key !== 'ink' && key !== 'bg' && key !== 'spine' && key !== 'borderInk') keep[key] = prefs[key];
      }
      window.localStorage.setItem(STORE_KEY, JSON.stringify(keep));
    } catch (e) { /* ignore */ }
  }

  function el(tag, props, kids) {
    var node = document.createElement(tag);
    if (props) {
      for (var p in props) {
        if (p === 'class') node.className = props[p];
        else if (p === 'text') node.textContent = props[p];
        else if (p === 'html') node.innerHTML = props[p];
        else node.setAttribute(p, props[p]);
      }
    }
    (kids || []).forEach(function (kid) { if (kid) node.appendChild(kid); });
    return node;
  }

  var dialog = null;
  var canvas, ctx, status, shareBtn, downloadBtn, fontSelect, mimeNote;
  var scaleDown, scaleUp, scaleOut, scaleHint, markBox;
  var inkInput, bgInput, spineInput, borderColorInput, borderOnInput;
  var qrBox;
  var autoColors = { ink: '#1B1710', bg: '#F7F1E5', spine: '#7A6448', border: '#1B1710' };
  var borderOut, insetOut, borderDown, borderUp, insetDown, insetUp;
  var typeEdgeSet, spineOut, spineDown, spineUp;
  var colorTimer = 0;
  var lastAtMax = false;       // the drawn card is already at the room's edge
  var current = null;          // { quote, author, book, cover, brand, url }
  var coverImage = null;
  var coverFor = '';
  var drawToken = 0;
  var lastFocus = null;

  // A label, an output and a pair of step buttons -- the shape the quote-size
  // control already uses, so a pixel count is set the same way everywhere.
  function numberStepper(id, labelText, narrower, wider) {
    var out = el('output', { class: 'qm-scale', id: id, 'aria-live': 'polite' });
    var down = el('button', { type: 'button', class: 'qm-step', 'aria-label': narrower, title: narrower, text: '\u2212' });
    var up = el('button', { type: 'button', class: 'qm-step', 'aria-label': wider, title: wider, text: '+' });
    var wrap = el('div', { class: 'qm-field' }, [
      el('span', { class: 'qm-label', id: id + '-label', text: labelText }),
      el('div', { class: 'qm-stepper', role: 'group', 'aria-labelledby': id + '-label' }, [down, out, up])
    ]);
    return { wrap: wrap, out: out, down: down, up: up };
  }

  // Three little text-block glyphs -- lines flush left, centred, flush right -- so
  // the alignment control reads at a glance and matches the icon buttons used
  // elsewhere on the site: an inline SVG, an aria-label, and a title for the tip.
  function alignIcon(id) {
    var bars = id === 'center'
      ? [[2, 12], [4, 8], [2, 12], [4.5, 7]]
      : id === 'right'
        ? [[3, 12], [7, 8], [3, 12], [8, 7]]
        : [[1, 12], [1, 8], [1, 12], [1, 7]];
    var out = '';
    for (var i = 0; i < bars.length; i++) {
      out += '<rect x="' + bars[i][0] + '" y="' + (2.5 + i * 3) + '" width="' + bars[i][1] +
        '" height="1.6" rx="0.8"/>';
    }
    return '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="currentColor">' + out + '</svg>';
  }

  function build() {
    canvas = el('canvas', { class: 'qm-canvas' });
    ctx = canvas.getContext('2d');
    status = el('p', { class: 'qm-status', 'aria-live': 'polite' });
    fontSelect = el('select', { class: 'qm-select', id: 'qm-font' });

    CATEGORIES.forEach(function (cat) {
      var group = el('optgroup', { label: cat.label });
      FONTS.filter(function (f) { return f.category === cat.id; }).forEach(function (f) {
        var opt = el('option', { value: f.id, text: f.label + (f.note ? ' — ' + f.note : '') });
        group.appendChild(opt);
      });
      if (group.children.length) fontSelect.appendChild(group);
    });

    var layoutBtns = STYLES.map(function (s) {
      return el('button', { type: 'button', class: 'qm-chip', 'data-style': s.id, title: s.note, text: s.label });
    });
    var sizeBtns = FORMATS.map(function (f) {
      return el('button', { type: 'button', class: 'qm-chip', 'data-format': f.id, title: f.note, text: f.label });
    });
    var mimeBtns = MIME.map(function (m) {
      return el('button', { type: 'button', class: 'qm-chip', 'data-mime': m.id, title: m.note, text: m.label });
    });
    var alignBtns = ALIGNS.map(function (a) {
      return el('button', {
        type: 'button', class: 'qm-chip qm-align', 'data-align': a.id,
        title: a.label, 'aria-label': a.label, html: alignIcon(a.id)
      });
    });
    var caseBtns = CASES.map(function (c) {
      return el('button', { type: 'button', class: 'qm-chip', 'data-case': c.id, title: c.label, text: c.label });
    });
    inkInput = el('input', { type: 'color', class: 'qm-color', id: 'qm-color-ink' });
    bgInput = el('input', { type: 'color', class: 'qm-color', id: 'qm-color-bg' });
    var autoColorsBtn = el('button', {
      type: 'button', class: 'qm-chip qm-auto-colors',
      title: 'Use the colours the card takes from the cover', text: 'Cover colours'
    });
    var swapColorsBtn = el('button', {
      type: 'button', class: 'qm-chip qm-swap-colors',
      title: 'Put the background colour on the text and the text colour behind it', text: 'Swap'
    });
    borderOnInput = el('input', { type: 'checkbox', id: 'qm-border-on' });
    borderColorInput = el('input', { type: 'color', class: 'qm-color', id: 'qm-color-border' });
    var borderColorReset = el('button', {
      type: 'button', class: 'qm-chip qm-border-auto',
      title: 'Use the text colour for the border', text: 'Text colour'
    });
    var borderSel = numberStepper('qm-border', 'Thickness', 'Thinner border, 2 px', 'Thicker border, 2 px');
    var insetSel = numberStepper('qm-border-inset', 'Inset', 'Border closer to the edge, 4 px', 'Border further from the edge, 4 px');
    borderOut = borderSel.out; borderDown = borderSel.down; borderUp = borderSel.up;
    insetOut = insetSel.out; insetDown = insetSel.down; insetUp = insetSel.up;
    spineInput = el('input', { type: 'color', class: 'qm-color', id: 'qm-color-spine' });
    var spineReset = el('button', {
      type: 'button', class: 'qm-chip qm-spine-auto',
      title: 'Use the colour the cover gives the edge', text: 'Cover colour'
    });
    var spineSel = numberStepper('qm-spine', 'Thickness', 'Thinner edge, 2 px', 'Thicker edge, 2 px');
    spineOut = spineSel.out; spineDown = spineSel.down; spineUp = spineSel.up;
    // Only Type first draws this edge, so the row appears with that layout.
    typeEdgeSet = el('fieldset', { class: 'qm-set qm-typeedge', hidden: '' }, [
      el('legend', { text: 'Type first edge' }),
      el('div', { class: 'qm-colours' }, [
        el('div', { class: 'qm-colorfield' }, [el('label', { for: 'qm-color-spine', text: 'Colour' }), spineInput]),
        spineReset
      ]),
      spineSel.wrap,
      el('p', { class: 'qm-hint', text: 'Thickness 0 removes the edge. It is drawn on the Type first layout only.' })
    ]);
    mimeNote = el('p', { class: 'qm-hint' });
    downloadBtn = el('button', { type: 'button', class: 'qm-primary', text: 'Download' });
    shareBtn = el('button', { type: 'button', class: 'qm-secondary', hidden: '', text: 'Share' });

    var sheet = el('div', { class: 'qm-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'qm-title' }, [
      el('div', { class: 'qm-head' }, [
        el('h2', { class: 'qm-title', id: 'qm-title', text: 'Quote card' }),
        el('button', { type: 'button', class: 'qm-close', 'aria-label': 'Close', text: '×' })
      ]),
      el('div', { class: 'qm-body' }, [
        el('div', { class: 'qm-preview' }, [canvas]),
        el('div', { class: 'qm-controls' }, [
          el('fieldset', { class: 'qm-set' }, [el('legend', { text: 'Layout' }), el('div', { class: 'qm-chips' }, layoutBtns)]),
          el('fieldset', { class: 'qm-set' }, [el('legend', { text: 'Size' }), el('div', { class: 'qm-chips' }, sizeBtns), mimeNote]),
          el('div', { class: 'qm-field' }, [el('label', { for: 'qm-font', text: 'Typeface' }), fontSelect]),
          el('div', { class: 'qm-field' }, [
            el('span', { class: 'qm-label', id: 'qm-scale-label', text: 'Quote text size' }),
            el('div', { class: 'qm-stepper', role: 'group', 'aria-labelledby': 'qm-scale-label' }, [
              scaleDown = el('button', { type: 'button', class: 'qm-step', 'aria-label': 'Smaller quote text, 2 px', title: 'Smaller quote text, 2 px a step', text: '−' }),
              scaleOut = el('output', { class: 'qm-scale', id: 'qm-scale', 'aria-live': 'polite', text: '0 px' }),
              scaleUp = el('button', { type: 'button', class: 'qm-step', 'aria-label': 'Bigger quote text, 2 px', title: 'Bigger quote text, 2 px a step', text: '+' })
            ]),
            scaleHint = el('p', { class: 'qm-hint', id: 'qm-size-hint' })
          ]),
          el('div', { class: 'qm-field' }, [
            el('span', { class: 'qm-label', id: 'qm-align-label', text: 'Text alignment' }),
            el('div', { class: 'qm-aligns', role: 'group', 'aria-labelledby': 'qm-align-label' }, alignBtns)
          ]),
          el('fieldset', { class: 'qm-set' }, [el('legend', { text: 'Text case' }), el('div', { class: 'qm-chips' }, caseBtns)]),
          el('fieldset', { class: 'qm-set' }, [
            el('legend', { text: 'Colours' }),
            el('div', { class: 'qm-colours' }, [
              el('div', { class: 'qm-colorfield' }, [el('label', { for: 'qm-color-ink', text: 'Text' }), inkInput]),
              el('div', { class: 'qm-colorfield' }, [el('label', { for: 'qm-color-bg', text: 'Background' }), bgInput]),
              autoColorsBtn,
              swapColorsBtn
            ])
          ]),
          el('fieldset', { class: 'qm-set' }, [
            el('legend', { text: 'Border' }),
            el('label', { class: 'qm-check' }, [borderOnInput, el('span', { text: 'Show border' })]),
            el('div', { class: 'qm-colours' }, [
              el('div', { class: 'qm-colorfield' }, [el('label', { for: 'qm-color-border', text: 'Colour' }), borderColorInput]),
              borderColorReset
            ]),
            el('div', { class: 'qm-borderrow' }, [borderSel.wrap, insetSel.wrap]),
            el('p', { class: 'qm-hint', text: 'The border starts in the text colour. Inset is the gap from the card edge.' })
          ]),
          typeEdgeSet,
          el('div', { class: 'qm-field' }, [
            // No `for` here: the box is inside the label, so it is already
            // associated -- and a `for` would make one click toggle it twice.
            markBox = el('label', { class: 'qm-check' }, [
              el('input', { type: 'checkbox', id: 'qm-mark' }),
              el('span', { text: 'Double quotation mark' })
            ])
          ]),
          el('div', { class: 'qm-field' }, [
            qrBox = el('label', { class: 'qm-check' }, [
              el('input', { type: 'checkbox', id: 'qm-qr' }),
              el('span', { text: 'QR link to the site' })
            ])
          ]),
          el('fieldset', { class: 'qm-set' }, [el('legend', { text: 'File' }), el('div', { class: 'qm-chips' }, mimeBtns)]),
          el('div', { class: 'qm-actions' }, [downloadBtn, shareBtn]),
          status
        ])
      ])
    ]);

    dialog = el('div', { class: 'qm', hidden: '' }, [sheet]);
    document.body.appendChild(dialog);

    dialog.addEventListener('click', function (ev) {
      if (ev.target === dialog) close();
    });
    dialog.querySelector('.qm-close').addEventListener('click', close);

    layoutBtns.forEach(function (b) {
      b.addEventListener('click', function () { prefs.style = b.getAttribute('data-style'); syncChips(); redraw(); });
    });
    sizeBtns.forEach(function (b) {
      b.addEventListener('click', function () { prefs.format = b.getAttribute('data-format'); syncChips(); redraw(); });
    });
    mimeBtns.forEach(function (b) {
      b.addEventListener('click', function () { prefs.mime = b.getAttribute('data-mime'); syncChips(); });
    });
    alignBtns.forEach(function (b) {
      b.addEventListener('click', function () { prefs.align = b.getAttribute('data-align'); syncChips(); redraw(); });
    });
    caseBtns.forEach(function (b) {
      b.addEventListener('click', function () { prefs.case = b.getAttribute('data-case'); syncChips(); redraw(); });
    });
    // "input" fires while the picker is still open, so the card follows the
    // colour being dragged; the short timer keeps that from drawing on every
    // pixel the pointer passes over.
    function onColor(which, input) {
      input.addEventListener('input', function () {
        prefs[which] = HEX.test(input.value) ? input.value.toLowerCase() : '';
        savePrefs();
        clearTimeout(colorTimer);
        colorTimer = setTimeout(redraw, 60);
      });
    }
    onColor('ink', inkInput);
    onColor('bg', bgInput);
    autoColorsBtn.addEventListener('click', function () {
      prefs.ink = '';
      prefs.bg = '';
      syncChips();
      redraw();
    });
    // Swap works from what the pickers show, so a card still on "cover colours"
    // has a definite pair to trade and the two swatches visibly change hands.
    swapColorsBtn.addEventListener('click', function () {
      var inkNow = HEX.test(inkInput.value) ? inkInput.value.toLowerCase() : autoColors.ink;
      var bgNow = HEX.test(bgInput.value) ? bgInput.value.toLowerCase() : autoColors.bg;
      prefs.ink = bgNow;
      prefs.bg = inkNow;
      syncChips();
      redraw();
    });
    borderOnInput.addEventListener('change', function (ev) {
      prefs.borderOn = ev.target.checked;
      syncChips();
      redraw();
    });
    borderColorReset.addEventListener('click', function () { prefs.borderInk = ''; syncChips(); redraw(); });
    onColor('borderInk', borderColorInput);
    borderDown.addEventListener('click', function () { stepPx('border', -1, BORDER_STEP, BORDER_MIN, BORDER_MAX); });
    borderUp.addEventListener('click', function () { stepPx('border', 1, BORDER_STEP, BORDER_MIN, BORDER_MAX); });
    insetDown.addEventListener('click', function () { stepPx('borderInset', -1, INSET_STEP, 0, INSET_MAX); });
    insetUp.addEventListener('click', function () { stepPx('borderInset', 1, INSET_STEP, 0, INSET_MAX); });
    spineDown.addEventListener('click', function () { stepPx('spineW', -1, SPINE_STEP, 0, SPINE_MAX); });
    spineUp.addEventListener('click', function () { stepPx('spineW', 1, SPINE_STEP, 0, SPINE_MAX); });
    spineReset.addEventListener('click', function () { prefs.spine = ''; syncChips(); redraw(); });
    onColor('spine', spineInput);
    markBox.querySelector('input').addEventListener('change', function (ev) {
      prefs.mark = ev.target.checked ? 'double' : 'single';
      redraw();
    });
    qrBox.querySelector('input').addEventListener('change', function (ev) {
      prefs.qr = ev.target.checked;
      redraw();
    });
    fontSelect.addEventListener('change', function () { prefs.font = fontSelect.value; redraw(); });
    scaleDown.addEventListener('click', function () { stepScale(-1); });
    scaleUp.addEventListener('click', function () { stepScale(1); });
    downloadBtn.addEventListener('click', function () { save(); });
    shareBtn.addEventListener('click', function () { share(); });

    document.addEventListener('keydown', function (ev) {
      if (dialog.hidden) return;
      if (ev.key === 'Escape') { ev.preventDefault(); close(); }
      if (ev.key !== 'Tab') return;
      // Keep Tab inside the sheet: a dialog that lets focus wander into the page
      // behind it is a dialog only by appearance.
      var focusable = sheet.querySelectorAll('button, select, [href], input, [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    });
  }

  function syncChips() {
    dialog.querySelectorAll('[data-style]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-style') === prefs.style ? 'true' : 'false');
    });
    dialog.querySelectorAll('[data-format]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-format') === prefs.format ? 'true' : 'false');
    });
    dialog.querySelectorAll('[data-mime]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-mime') === prefs.mime ? 'true' : 'false');
    });
    dialog.querySelectorAll('[data-align]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-align') === prefs.align ? 'true' : 'false');
    });
    dialog.querySelectorAll('[data-case]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-case') === prefs.case ? 'true' : 'false');
    });
    fontSelect.value = prefs.font;
    if (markBox) markBox.querySelector('input').checked = prefs.mark === 'double';
    if (qrBox) {
      var qrIn = qrBox.querySelector('input');
      qrIn.checked = prefs.qr !== false;
      qrIn.disabled = !(current && current.url) || !window.qrcode;
      qrBox.title = !window.qrcode ? 'QR library not loaded'
        : !(current && current.url) ? 'This quote has no web link to encode' : '';
    }
    inkInput.value = prefs.ink || autoColors.ink;
    bgInput.value = prefs.bg || autoColors.bg;
    scaleOut.textContent = (prefs.nudge > 0 ? '+' : prefs.nudge < 0 ? '\u2212' : '') + Math.abs(prefs.nudge) + ' px';
    scaleDown.disabled = prefs.nudge <= NUDGE_MIN;
    // The card can refuse to grow: a quote already filling its column has nowhere
    // to put bigger type. Saying so (a disabled + with a reason) beats a button
    // that answers every click with the card it already had.
    scaleUp.disabled = prefs.nudge >= NUDGE_MAX || lastAtMax;
    scaleUp.title = lastAtMax && prefs.nudge < NUDGE_MAX
      ? 'This quote already fills the card, so its type cannot go bigger'
      : 'Bigger quote text, 2 px a step';
    borderOnInput.checked = prefs.borderOn;
    borderColorInput.value = prefs.borderInk || autoColors.border;
    borderOut.textContent = prefs.border + ' px';
    insetOut.textContent = prefs.borderInset + ' px';
    // Switched off, there is nothing for the width, colour or inset to change,
    // so they say why instead of responding to clicks invisibly.
    var noBorder = !prefs.borderOn;
    borderDown.disabled = noBorder || prefs.border <= BORDER_MIN;
    borderUp.disabled = noBorder || prefs.border >= BORDER_MAX;
    borderColorInput.disabled = noBorder;
    insetDown.disabled = noBorder || prefs.borderInset <= 0;
    insetUp.disabled = noBorder || prefs.borderInset >= INSET_MAX;
    insetDown.title = noBorder ? 'Switch the border on first' : 'Border closer to the edge, 4 px';
    insetUp.title = noBorder ? 'Switch the border on first' : 'Border further from the edge, 4 px';
    typeEdgeSet.hidden = prefs.style !== 'editorial';
    spineInput.value = prefs.spine || autoColors.spine;
    spineOut.textContent = prefs.spineW + ' px';
    spineDown.disabled = prefs.spineW <= 0;
    spineUp.disabled = prefs.spineW >= SPINE_MAX;
    var fmt = FORMATS.filter(function (f) { return f.id === prefs.format; })[0];
    var mime = MIME.filter(function (m) { return m.id === prefs.mime; })[0];
    if (mimeNote && fmt) mimeNote.textContent = fmt.W + ' × ' + fmt.H + ' px · ' + (mime ? mime.note : '');
    shareBtn.hidden = !canShareFiles();
  }

  // Two pixels of type a click, ten either way: enough to tune a stubborn quote,
  // not enough to break the card.
  // A pixel count moved one step and kept inside its range.
  function stepPx(which, dir, step, min, max) {
    var next = Math.min(max, Math.max(min, prefs[which] + dir * step));
    if (next === prefs[which]) return;
    prefs[which] = next;
    syncChips();
    redraw();
  }

  function stepScale(dir) {
    var next = Math.min(NUDGE_MAX, Math.max(NUDGE_MIN, prefs.nudge + dir * NUDGE_STEP));
    if (next === prefs.nudge) return;
    prefs.nudge = next;
    syncChips();
    redraw();
  }

  function formatNow() {
    return FORMATS.filter(function (f) { return f.id === prefs.format; })[0] || FORMATS[0];
  }

  function fontNow() {
    return FONTS.filter(function (f) { return f.id === prefs.font; })[0] || FONTS[0];
  }

  // Text-case transforms for the quote on the card. Only the quote text is
  // affected -- author, book and brand keep their own casing.
  function applyCase(text, mode) {
    var s = String(text || '');
    switch (mode) {
      case 'lower': return s.toLowerCase();
      case 'upper': return s.toUpperCase();
      case 'title': return s.replace(/\w\S*/g, function (w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); });
      case 'sentence': return s.toLowerCase().replace(/(^|[.!?\u2026]+\s+)([a-z\u00E0-\u024F])/g, function (m, sep, c) { return sep + c.toUpperCase(); });
      case 'reverse': return s.replace(/[\s\S]/g, function (c) {
        var up = c.toUpperCase(), low = c.toLowerCase();
        if (up === low) return c; // digits, punctuation, caseless scripts
        return c === up ? low : up;
      });
      default: return s;
    }
  }

  function loadCover(src) {
    if (coverFor === src) return Promise.resolve(coverImage);
    return new Promise(function (resolve) {
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () { coverImage = img; coverFor = src; resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = src;
    });
  }

  // A script card sets its attribution in Matangi rather than in the script face
  // (see cardengine.js), so that face has to be resident before the card is
  // drawn -- otherwise the author line is measured in the fallback and lands a
  // pixel or two off, and the first paint flashes a system sans.
  var ATTR_FACE = 'Card Matangi';

  function faceReady(font) {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var jobs = [
      document.fonts.load(font.weight + ' 40px "' + font.canvas + '"'),
      document.fonts.load('600 40px "' + font.canvas + '"')
    ];
    if (font.category === 'script') jobs.push(document.fonts.load('300 40px "' + ATTR_FACE + '"'));
    return Promise.all(jobs).catch(function () { return null; });
  }

  function redraw() {
    if (!current) return;
    var token = ++drawToken;
    var fmt = formatNow();
    var font = fontNow();
    canvas.width = fmt.W;
    canvas.height = fmt.H;
    ctx.clearRect(0, 0, fmt.W, fmt.H);
    ctx.fillStyle = '#ece2d4';
    ctx.fillRect(0, 0, fmt.W, fmt.H);
    status.textContent = 'Preparing…';
    downloadBtn.disabled = true;

    Promise.all([loadCover(current.cover), faceReady(font)]).then(function (results) {
      if (token !== drawToken) return;              // a newer choice is already coming
      var img = results[0];
      if (!img) {
        status.textContent = 'This quote has no cover image, so a card cannot be drawn for it.';
        return;
      }
      var result = engine.drawCard(ctx, {
        W: fmt.W,
        H: fmt.H,
        style: prefs.style,
        font: font.canvas,
        weight: font.weight,
        category: font.category,
        quote: applyCase(current.quote, prefs.case),
        author: current.author,
        book: current.book,
        brand: current.brand,
        url: current.url,
        img: img,
        lineHeight: font.category === 'script' ? 1.42 : (font.category === 'mono' ? 1.3 : 1.36),
        sizeScale: font.category === 'script' ? 1.12 : (font.category === 'mono' ? 0.94 : 1),
        align: prefs.align,
        mark: prefs.mark,
        quoteNudge: prefs.nudge,
        ink: prefs.ink || undefined,
        bg: prefs.bg || undefined,
        border: prefs.borderOn ? prefs.border : 0,
        borderInset: prefs.borderInset,
        borderInk: prefs.borderInk || undefined,
        spine: prefs.spine || undefined,
        spineW: prefs.spineW
      });
      // Item 60: a scannable QR plate in the bottom-right corner, in the card's
      // own colours when the quote carries a site link.
      if (prefs.qr !== false && current.url) drawQR(ctx, current.url, fmt.W, fmt.H);
      // Remember what "automatic" resolved to, so switching a picker back to
      // it does not jump to an unrelated colour.
      if (result.inkHex) autoColors.ink = result.inkHex;
      if (result.bgHex) autoColors.bg = result.bgHex;
      if (result.spineHex) autoColors.spine = result.spineHex;
      if (result.borderHex) autoColors.border = result.borderHex;
      // Put the size it actually set on screen: "set at 42 px" is what makes a
      // 2 px step legible, and it shows when a bigger card is simply not possible.
      lastAtMax = !!result.sizeAtMax;
      scaleOut.title = 'Set at ' + result.quoteSize + ' px';
      scaleHint.textContent = 'Set at ' + result.quoteSize + ' px · ' +
        (lastAtMax ? 'the largest the card holds for this quote' : '2 px a step, up to 10 either way');
      syncChips();
      status.textContent = '';
      downloadBtn.disabled = false;
      savePrefs();
    });
  }

  function toBlob() {
    var mime = MIME.filter(function (m) { return m.id === prefs.mime; })[0] || MIME[0];
    return new Promise(function (resolve) {
      canvas.toBlob(function (blob) { resolve({ blob: blob, mime: mime }); }, mime.id, mime.quality);
    });
  }

  function filename(mime) {
    var stem = (current && current.book ? current.book : 'quote')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'quote';
    return stem + '-quote-card.' + mime.ext;
  }

  function save() {
    downloadBtn.disabled = true;
    status.textContent = 'Preparing file…';
    toBlob().then(function (out) {
      if (!out.blob) {
        status.textContent = 'This browser could not make a ' + out.mime.label + ' file. Try JPG.';
        downloadBtn.disabled = false;
        return;
      }
      var file = new File([out.blob], filename(out.mime), { type: out.mime.id });
      var url = URL.createObjectURL(out.blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
      status.textContent = out.mime.label + ' saved — ' + file.name + ' (' + Math.round(out.blob.size / 1024) + ' KB).';
      downloadBtn.disabled = false;
    });
  }

  function canShareFiles() {
    return !!(navigator.canShare && window.File);
  }

  function share() {
    toBlob().then(function (out) {
      if (!out.blob) return;
      var file = new File([out.blob], filename(out.mime), { type: out.mime.id });
      if (!navigator.canShare || !navigator.canShare({ files: [file] })) {
        status.textContent = 'This browser has no share sheet here — use Download.';
        return;
      }
      navigator.share({ files: [file], title: 'A quote', text: current.quote }).catch(function (err) {
        if (!err || err.name !== 'AbortError') status.textContent = 'Sharing failed — use Download instead.';
      });
    });
  }

  // QR link (item 60). qrcode-generator (MIT) gives the module grid; the plate
  // behind it stays white with black modules so every phone can scan it, on
  // any card colour. A bare domain such as the site's own gets https://.
  function qrText(url) {
    var s = String(url || '').trim();
    if (!s) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
    return s.slice(0, 300);
  }
  function drawQR(g, url, W, H) {
    var text = qrText(url);
    if (!text || !window.qrcode) return;
    var qr = null;
    try {
      // typeNumber 0 is auto in qrcode-generator 1.4; fall back to a fixed size
      // for an older copy that does not know it.
      try { qr = window.qrcode(0, 'L'); qr.addData(text); qr.make(); }
      catch (e1) {
        for (var t = 2; t <= 10 && !qr; t++) {
          try {
            var q2 = window.qrcode(t, 'L');
            q2.addData(text);
            q2.make();
            qr = q2;
          } catch (e2) { qr = null; }
        }
      }
    } catch (e) { qr = null; }
    if (!qr) return;
    var n = qr.getModuleCount();
    var pad = 4;                       // quiet zone, in modules
    var total = n + pad * 2;
    var cell = Math.max(2, Math.floor(Math.min(W, H) * 0.155 / total));
    var full = cell * total;
    var margin = Math.round(Math.min(W, H) * 0.045);
    var x = W - margin - full;
    var y = H - margin - full;
    var r = Math.round(cell * 2.4);
    g.save();
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + full, y, x + full, y + full, r);
    g.arcTo(x + full, y + full, x, y + full, r);
    g.arcTo(x, y + full, x, y, r);
    g.arcTo(x, y, x + full, y, r);
    g.closePath();
    g.fillStyle = '#FFFFFF';
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.22)';
    g.lineWidth = Math.max(1, Math.round(cell * 0.4));
    g.stroke();
    g.fillStyle = '#000000';
    for (var row = 0; row < n; row++) {
      for (var col = 0; col < n; col++) {
        if (qr.isDark(row, col)) {
          g.fillRect(x + (col + pad) * cell, y + (row + pad) * cell, cell, cell);
        }
      }
    }
    g.restore();
  }

  function open(opts) {
    if (!dialog) build();
    // Every card starts on the cover's own colours, whatever was picked last.
    prefs.ink = '';
    prefs.bg = '';
    prefs.spine = '';
    prefs.borderInk = '';
    current = {
      quote: String(opts.quote || '').trim(),
      author: opts.author || '',
      book: opts.book || '',
      cover: opts.cover || '',
      brand: opts.brand || '',
      url: opts.url || ''
    };
    // A cover from another origin taints the canvas and makes toBlob fail, so the
    // maker refuses up front rather than producing a blank download at the end.
    if (!current.cover) {
      status.textContent = '';
    }
    lastFocus = document.activeElement;
    lastAtMax = false;            // until this quote has been drawn
    scaleHint.textContent = '';
    dialog.hidden = false;
    document.documentElement.classList.add('qm-open');
    syncChips();
    redraw();
    var first = dialog.querySelector('[data-style][aria-pressed="true"]') || dialog.querySelector('.qm-close');
    if (first && first.focus) first.focus();
  }

  function close() {
    if (!dialog) return;
    dialog.hidden = true;
    document.documentElement.classList.remove('qm-open');
    drawToken += 1;               // cancel any draw still in flight
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  window.QuoteCardMaker = { open: open, close: close };
})();
