#!/usr/bin/env node
/*
 * tools/check_keys.js - run the app's *own* key handlers against synthetic
 * keydowns, so tools/check_help.py checks behaviour instead of text.
 *
 * The handlers are lifted out of js/reader-main.js and index.html as source,
 * evaluated against a small fake DOM, and fed one KeyboardEvent-like object at
 * a time. A key "works" when the handler actually does something: it calls one
 * of the app's functions, calls preventDefault/stopPropagation, or changes the
 * page state. A key that merely appears in the source does nothing here.
 *
 * It reads a job from argv[2] and prints JSON:
 *
 *   { reader: { <context>: [{label, event}, ...] }, library: [...] }
 *   -> { results: [{label, context, handled, calls}], errors: [...] }
 *
 * Contexts: main, focus, flash, vocab, keys, find, pdf, spritz, library.
 */

"use strict";

const fs = require("fs");
const path = require("path");

const HERE = path.resolve(__dirname, "..");
const READER_JS = path.join(HERE, "js", "reader-main.js");
const INDEX = path.join(HERE, "index.html");

/* ------------------------------------------------------------- slicing --- */

function matchBrace(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === "`") {
      const q = c;
      i++;
      while (i < src.length) {
        if (src[i] === "\\") { i += 2; continue; }
        if (src[i] === q) break;
        i++;
      }
      continue;
    }
    if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      if (end < 0) break;
      i = end + 1;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (!depth) return i;
    }
  }
  throw new Error("unbalanced braces");
}

function sliceFunction(src, name) {
  const start = src.indexOf("function " + name + "(");
  if (start < 0) throw new Error("function not found: " + name);
  return src.slice(start, matchBrace(src, src.indexOf("{", start)) + 1);
}

function sliceConstObject(src, name) {
  const start = src.indexOf("const " + name + " = {");
  if (start < 0) throw new Error("const not found: " + name);
  const open = src.indexOf("{", start);
  return src.slice(start, matchBrace(src, open) + 1) + ";";
}

function sliceHandler(src, anchor, marker) {
  const pos = src.indexOf(anchor);
  if (pos < 0) throw new Error("anchor not found: " + anchor);
  const at = src.lastIndexOf(marker, pos);
  if (at < 0) throw new Error("handler not found before: " + anchor);
  const arrow = src.indexOf("(e) =>", at);
  if (arrow < 0 || arrow > pos) throw new Error("arrow not found: " + anchor);
  return src.slice(arrow, matchBrace(src, src.indexOf("{", arrow)) + 1);
}

/* --------------------------------------------------------------- scope --- */

function makeLoose(base, calls) {
  const cache = new Map();
  const stubFor = (name) => {
    if (cache.has(name)) return cache.get(name);
    const f = new Proxy(function () {}, {
      get(t, p) {
        if (p === Symbol.toPrimitive) return () => 0;
        if (p === "then") return undefined;
        return stubFor(name + "." + String(p));
      },
      apply() {
        calls.push(name);
        return stubFor(name + "()");
      },
    });
    cache.set(name, f);
    return f;
  };
  return new Proxy(base, {
    get: (t, p) => {
      if (p === Symbol.toPrimitive) return () => 0;
      if (p in t) return t[p];
      return stubFor(String(p));
    },
  });
}

function makeScope(real, calls) {
  const loose = makeLoose(real, calls);
  return new Proxy(loose, {
    has: () => true,
    get: (t, p) => {
      if (p === Symbol.unscopables) return undefined;
      return t[p];
    },
  });
}

function makeEvent(spec) {
  const e = {
    key: spec.key,
    ctrlKey: !!spec.ctrl,
    shiftKey: !!spec.shift,
    altKey: !!spec.alt,
    metaKey: !!spec.meta,
    target: { tagName: "BODY", closest: () => null },
    prevented: 0,
    stopped: 0,
    preventDefault() { this.prevented++; },
    stopPropagation() { this.stopped++; },
  };
  return e;
}

/* --------------------------------------------------------- fake DOM ------ */

function makeReaderEnv(overlays) {
  const elems = new Map();
  const el = (id) => {
    if (!elems.has(id)) {
      elems.set(id, {
        id,
        value: "300",
        textContent: "",
        hidden: true,
        style: {},
        dataset: {},
        classList: {
          _s: new Set(),
          contains(c) { return overlays.includes(id) && c === "on"; },
          add(c) { this._s.add(c); },
          remove(c) { this._s.delete(c); },
          toggle(c) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); },
        },
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
        focus() {}, blur() {}, setAttribute() {},
        remove() {},
      });
    }
    return elems.get(id);
  };
  const document = {
    activeElement: { tagName: "BODY" },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    body: { classList: { add() {}, remove() {} } },
    documentElement: { style: { setProperty() {}, removeProperty() {} } },
  };
  return { $: el, document };
}

const GLOBALS = {
  Math, String, Number, Object, Array, JSON, RegExp, Date, Set, Map, Boolean,
  Error, parseInt, parseFloat, isNaN, console, setTimeout, clearTimeout,
};

/* ------------------------------------------------------------ handlers --- */

function readerSources() {
  const src = fs.readFileSync(READER_JS, "utf8");
  const prelude = [
    sliceConstObject(src, "DEFAULT_KEYS"),
    sliceFunction(src, "keyList"),
    sliceFunction(src, "keyMap"),
    sliceFunction(src, "hit"),
    sliceFunction(src, "keyCombo"),
  ].join("\n");
  const keys = new Function("prefs",
    prelude + "\nreturn {hit, keyCombo, keyMap, defaults: DEFAULT_KEYS};")(
    () => ({})
  );
  return {
    keys,
    handlers: {
      main: sliceHandler(src, 'hit("help", e)', 'document.addEventListener("keydown"'),
      keys: sliceHandler(src, "bump(1)", 'document.addEventListener("keydown"'),
      find: sliceHandler(src, 'findStep(e.shiftKey ? -1 : 1)', '$("findq").addEventListener("keydown"'),
      pdf: sliceHandler(src, "pdfGoto(PDF.doc.numPages)", 'document.addEventListener("keydown"'),
      spritz: sliceHandler(src, '25 * (e.key === "ArrowUp" ? 1 : -1)',
        'document.addEventListener("keydown"'),
    },
  };
}

function librarySource() {
  const src = fs.readFileSync(INDEX, "utf8");
  return sliceHandler(src, 'openBook(state.selected, "folder")',
    'document.addEventListener("keydown"');
}

/* ---------------------------------------------------------------- runs --- */

function runReader(ctx, spec, sources) {
  const { handlers, keys } = sources;
  const overlays = ctx === "flash" ? ["study"] : ctx === "vocab" ? ["vstudy"]
    : ctx === "spritz" ? ["spritzmodal"] : [];
  const env = makeReaderEnv(overlays);
  const calls = [];
  const pdf = ctx === "pdf" ? { doc: { numPages: 10 }, entries: new Map() } : null;
  const win = {
    __focusModeOn: ctx === "focus",
    getSelection: () => ({ toString: () => "" }),
  };
  const real = Object.assign({}, GLOBALS, {
    prefs: () => ({}),
    hit: keys.hit,
    keyCombo: keys.keyCombo,
    keyMap: keys.keyMap,
    $: env.$,
    document: env.document,
    window: makeLoose(win, calls),
    capBtn: null,
    page: null,
    PDF: pdf,
    M: { chapters: [{}, {}] },
    cur: 1,
  });
  const scope = makeScope(real, calls);
  const handlerName = {
    main: "main", focus: "main", flash: "main", vocab: "main",
    keys: "keys", find: "find", pdf: "pdf", spritz: "spritz",
  }[ctx];
  const handler = new Function("scope", `with (scope) { return (${handlers[handlerName]}); }`)(scope);
  const ev = makeEvent(spec);
  handler(ev);
  return { calls, ev };
}

function runLibrary(spec, handlerSrc) {
  const calls = [];
  const rows = [
    { dataset: { key: "lib:1" }, classList: { remove() {}, add() {} }, scrollIntoView() {} },
    { dataset: { key: "lib:2" }, classList: { remove() {}, add() {} }, scrollIntoView() {} },
  ];
  const state = { selected: "lib:1" };
  const document = {
    activeElement: { tagName: "BODY" },
    querySelectorAll: (sel) => (String(sel).includes(".row") ? rows : []),
    addEventListener() {},
  };
  const elems = new Map();
  const $ = (id) => {
    if (!elems.has(id)) {
      elems.set(id, {
        id, style: {}, hidden: true,
        classList: { add() {}, remove() {}, contains: () => false },
        setAttribute() {}, focus() {}, blur() {},
      });
    }
    return elems.get(id);
  };
  const qInput = {
    focus() { calls.push("search.focus"); },
    select() { calls.push("search.select"); },
    blur() { calls.push("search.blur"); },
  };
  const real = Object.assign({}, GLOBALS, { state, document, $, qInput });
  const scope = makeScope(real, calls);
  const handler = new Function("scope", `with (scope) { return (${handlerSrc}); }`)(scope);
  const ev = makeEvent(spec);
  const before = state.selected;
  handler(ev);
  return { calls, ev, changed: state.selected !== before };
}

/* ---------------------------------------------------------------- main --- */

function main() {
  const job = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const out = { results: [], errors: [] };
  let sources;
  try {
    sources = readerSources();
  } catch (err) {
    out.errors.push("reader: " + err.message);
    sources = null;
  }
  if (sources) {
    for (const [ctx, specs] of Object.entries(job.reader || {})) {
      for (const spec of specs) {
        try {
          const r = runReader(ctx, spec.event, sources);
          out.results.push({
            label: spec.label, context: ctx,
            handled: r.calls.length > 0 || r.ev.prevented > 0 || r.ev.stopped > 0,
            calls: r.calls.slice(0, 4),
          });
        } catch (err) {
          out.errors.push(`${ctx} ${spec.label}: ${err.message}`);
        }
      }
    }
  }
  if (sources) {
    out.combos = [];
    for (const spec of job.map || []) {
      try {
        out.combos.push({ label: spec.label,
          combo: sources.keys.keyCombo(makeEvent(spec.event)) });
      } catch (err) {
        out.errors.push(`combo ${spec.label}: ${err.message}`);
      }
    }
    out.defaults = sources.keys.defaults;
  }
  try {
    const libHandler = librarySource();
    for (const spec of job.library || []) {
      const r = runLibrary(spec.event, libHandler);
      out.results.push({
        label: spec.label, context: "library",
        handled: r.calls.length > 0 || r.ev.prevented > 0 || r.ev.stopped > 0 || r.changed,
        calls: r.calls.slice(0, 4),
      });
    }
  } catch (err) {
    out.errors.push("library: " + err.message);
  }
  process.stdout.write(JSON.stringify(out));
}

main();
