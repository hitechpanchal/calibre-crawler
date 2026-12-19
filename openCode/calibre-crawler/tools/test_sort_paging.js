#!/usr/bin/env node
/*
 * tools/test_sort_paging.js - test harness for the library sort/paging race.
 *
 * It lifts the app's own sort handler, infinite-scroll callback and runSearch()
 * out of index.html, runs them against a small fake DOM and a controllable
 * /api/search, and checks that:
 *   - a sort change resets the list and starts a fresh search;
 *   - the scroll sentinel never extends a list while a reset search is busy
 *     or when the list is empty (the old "page two of 81 onward" bug);
 *   - a stale search response never paints over a newer one.
 *
 * Run:  node tools/test_sort_paging.js
 */

const fs = require("fs");
const path = require("path");
const assert = require("assert");

const INDEX = path.resolve(__dirname, "..", "index.html");
const src = fs.readFileSync(INDEX, "utf8");

/* ------------------------------------------------------------- slicing --- */

function matchBrace(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'" || c === "`") {
      const q = c;
      i++;
      while (i < s.length) {
        if (s[i] === "\\") { i += 2; continue; }
        if (s[i] === q) break;
        i++;
      }
      continue;
    }
    if (c === "/" && s[i + 1] === "/") {
      while (i < s.length && s[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && s[i + 1] === "*") {
      const end = s.indexOf("*/", i + 2);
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

function sliceArrowAfter(anchor) {
  const pos = src.indexOf(anchor);
  if (pos < 0) throw new Error("anchor not found: " + anchor);
  const arrow = src.indexOf("(e) =>", pos);
  if (arrow < 0) throw new Error("arrow not found after: " + anchor);
  return src.slice(arrow, matchBrace(src, src.indexOf("{", arrow)) + 1);
}

function sliceObserverCallback() {
  const anchor = "new IntersectionObserver((entries) =>";
  const pos = src.indexOf(anchor);
  if (pos < 0) throw new Error("IntersectionObserver callback not found");
  const brace = src.indexOf("{", pos);
  return src.slice(pos + "new IntersectionObserver(".length,
                   matchBrace(src, brace) + 1);
}

function sliceFunction(name) {
  const start = src.indexOf("async function " + name + "(");
  if (start < 0) throw new Error("function not found: " + name);
  const head = src.indexOf("(", start);
  const brace = src.indexOf("{", src.indexOf(")", head));
  return src.slice(start, matchBrace(src, brace) + 1);
}

function sliceLineStartsWith(prefix) {
  const pos = src.indexOf(prefix);
  if (pos < 0) throw new Error("line not found: " + prefix);
  const end = src.indexOf("\n", pos);
  return src.slice(pos, end < 0 ? undefined : end);
}

function makeScope(real) {
  return new Proxy(real, {
    has: () => true,
    get: (t, p) => (p === Symbol.unscopables ? undefined : t[p]),
  });
}

function fakeEl(extra) {
  return Object.assign({
    innerHTML: "", textContent: "",
    classList: { add() {}, remove() {}, contains: () => false },
    setAttribute() {}, focus() {}, blur() {},
  }, extra || {});
}

function makeSearchEnv() {
  const state = { offset: 0, total: 0 };
  const elements = {
    results: fakeEl(),
    rows: fakeEl(),
    counts: fakeEl(),
  };
  const rendered = [];
  const deferreds = [];
  const scopes = {
    AbortController, Promise, Error, Set, Map, Object, Array, String, Number,
    JSON, Math, Date,
    state,
    searchGen: 0,
    searchBusy: false,
    inflight: null,
    $: (id) => elements[id] || (elements[id] = fakeEl()),
    api: () => {
      let resolve, reject;
      const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
      const d = { promise, resolve, reject };
      deferreds.push(d);
      return promise;
    },
    queryParams: () => ({ toString: () => "q=" }),
    runFacets: () => {},
    syncURL: () => {},
    renderChips: () => {},
    renderFacets: () => {},
    renderRows: (books, reset) => rendered.push({ books, reset }),
    toast: () => {},
    num: (n) => String(n),
    saveUiSoon: () => {},
  };
  return { scopes, elements, rendered, deferreds, state };
}

function compile(expr, scopes) {
  return new Function("scope", `with (scope) { return (${expr}); }`)(makeScope(scopes));
}

/* --------------------------------------------------------------- tests --- */

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log("ok - " + name);
}

/* 1. The sort handler resets the list and starts a fresh search. */
check("sort change resets order and starts a reset search", () => {
  const handlerSrc = sliceArrowAfter('$("sort").addEventListener("change"');
  const calls = [];
  const elements = {
    order: fakeEl(),
    sort: fakeEl(),
  };
  const scopes = {
    state: { sort: "title", order: "asc" },
    $: (id) => (elements[id] || (elements[id] = fakeEl())),
    DESC_SORTS: new Set(["added", "pubdate", "size", "lastread", "rating"]),
    naturalOrder: (sort) => (scopes.DESC_SORTS.has(sort) ? "desc" : "asc"),
    runSearch: (reset) => calls.push(reset),
  };
  const handler = compile(handlerSrc, scopes);
  handler({ target: { value: "added" } });
  assert.strictEqual(scopes.state.sort, "added");
  assert.strictEqual(scopes.state.order, "desc");
  assert.deepStrictEqual(calls, [true]);
});

/* 2. The infinite-scroll sentinel respects busy and empty lists. */
check("infinite scroll does not extend a busy or empty list", () => {
  const cbSrc = sliceObserverCallback();
  const calls = [];
  const rows = fakeEl({ children: [1] });
  const scopes = {
    searchBusy: true,
    state: { offset: 80, limit: 80, total: 10000 },
    $: (id) => (id === "rows" ? rows : fakeEl()),
    runSearch: (reset) => calls.push(reset),
  };
  const cb = compile(cbSrc, scopes);

  // Busy reset search: the cleared rows make the sentinel visible, but it
  // must not start a page load.
  cb([{ isIntersecting: true }]);
  assert.deepStrictEqual(calls, [], "no page load while search is busy");
  assert.strictEqual(scopes.state.offset, 80);

  // An empty list (first paint not yet in) must not load page two.
  scopes.searchBusy = false;
  rows.children = [];
  cb([{ isIntersecting: true }]);
  assert.deepStrictEqual(calls, [], "no page load while the list is empty");

  // A list on screen loads the next page when the sentinel is seen.
  rows.children = [1];
  cb([{ isIntersecting: true }]);
  assert.deepStrictEqual(calls, [false]);
  assert.strictEqual(scopes.state.offset, 160);

  // Past the end there is nothing to load.
  calls.length = 0;
  scopes.state.offset = 9920;
  cb([{ isIntersecting: true }]);
  assert.deepStrictEqual(calls, [], "no page load after the last book");
});

/* 3. A stale search response never paints over a newer one. */
(async () => {
  const runSrc = sliceFunction("runSearch");
  const env = makeSearchEnv();
  const runSearch = compile(runSrc, env.scopes);
  env.elements.rows.innerHTML = "old rows";

  // First search (the old sort) is in flight.
  const p1 = runSearch(true);
  assert.strictEqual(env.scopes.searchGen, 1);
  assert.strictEqual(env.scopes.searchBusy, true);
  assert.strictEqual(env.state.offset, 0);

  // A sort change starts a second search and aborts the first.
  const p2 = runSearch(true);
  assert.strictEqual(env.scopes.searchGen, 2);

  // The old response arrives late. It must be ignored.
  env.deferreds[0].resolve({ total: 1000, books: [{ key: "old" }],
                             facets: null, took_ms: 5 });
  await p1;
  assert.strictEqual(env.rendered.length, 0, "stale response is dropped");
  assert.strictEqual(env.scopes.searchBusy, true,
    "a stale response must not end the newer search");

  // The new response paints the fresh list once.
  env.deferreds[1].resolve({ total: 50, books: [{ key: "new" }],
                             facets: null, took_ms: 6 });
  await p2;
  assert.strictEqual(env.rendered.length, 1, "fresh response paints once");
  assert.strictEqual(env.rendered[0].reset, true);
  assert.deepStrictEqual(env.rendered[0].books, [{ key: "new" }]);
  assert.strictEqual(env.state.total, 50);
  assert.strictEqual(env.scopes.searchBusy, false);

  console.log(`\n${passed + 1} checks passed`);
})().catch((err) => {
  console.error("FAIL:", err.message);
  process.exit(1);
});
