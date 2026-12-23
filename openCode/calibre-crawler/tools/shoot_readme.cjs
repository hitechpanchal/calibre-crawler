#!/usr/bin/env node
// Regenerate the README screenshots in Documentation/screenshots/git/.
//
//   node tools/shoot_readme.cjs
//   node tools/shoot_readme.cjs --url http://127.0.0.1:8765 --chrome <path> --out <dir>
//
// What it does: finds Chrome, Edge, Brave or Chromium, starts it headless with a
// throwaway profile (so your own settings and state are not touched), opens the
// running app at 1440 x 900 and saves seven PNGs:
//
//   library.png     library page with a book selected (details panel, Status row)
//   covers.png      Covers view (grid of covers with title, author and progress)
//   stats.png       Statistics overlay ("Library at a glance")
//   reader.png      reader on the first EPUB book with real prose
//   lookup.png      dictionary popup with the Wiktionary and Wikipedia cards
//   palette.png     command palette (Ctrl+Shift+P)
//   quote-card.png  quote card maker on Wide 16:9 with the QR code
//
// Needs Node 22+ (built-in WebSocket and fetch), a Chromium-based browser, and
// the server running (python server.py). The server must be reachable, and the
// lookup card needs internet the first time (or a warm server cache).
//
// The script is read-only for the app: the fresh profile turns auto-save of
// looked-up words off before the lookup, the test paragraph is removed, and the
// dictionary popup and quote card are closed again.

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
function opt(name, fallback) {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
}
const BASE = opt('url', 'http://127.0.0.1:8765').replace(/\/+$/, '');
const OUT = path.resolve(opt('out', path.join(ROOT, 'Documentation', 'screenshots', 'git')));
const WIDTH = 1440;
const HEIGHT = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fail(message) {
  console.error('Error: ' + message);
  process.exit(1);
}

function findBrowser() {
  const given = opt('chrome', process.env.CHROME || '');
  if (given) {
    if (!fs.existsSync(given)) fail('browser not found: ' + given);
    return given;
  }
  const cands = [];
  if (process.platform === 'win32') {
    const pf = process.env['ProgramFiles'] || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env['LOCALAPPDATA'] || '';
    cands.push(
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf86, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      path.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'));
    for (const p of cands) if (p && fs.existsSync(p)) return p;
  } else if (process.platform === 'darwin') {
    cands.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      '/Applications/Chromium.app/Contents/MacOS/Chromium');
    for (const p of cands) if (fs.existsSync(p)) return p;
  } else {
    for (const name of ['google-chrome', 'google-chrome-stable', 'chromium',
      'chromium-browser', 'microsoft-edge', 'brave-browser']) {
      const r = spawnSync('which', [name], { encoding: 'utf8' });
      if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
    }
  }
  fail('no Chrome, Edge, Brave or Chromium found. Pass --chrome <path> or set CHROME.');
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

async function api(pathname, body) {
  let res;
  try {
    res = await fetch(BASE + pathname, body ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    } : undefined);
  } catch (e) {
    fail('cannot reach the app at ' + BASE + ' - start it with "python server.py" first');
  }
  if (!res.ok) throw new Error(pathname + ' answered ' + res.status);
  return res.json();
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let seq = 0;
    const pending = new Map();
    ws.onopen = () => resolve({
      send(method, params = {}) {
        return new Promise((res, rej) => {
          const id = ++seq;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });
      },
      close() { try { ws.close(); } catch (e) { /* already closed */ } },
    });
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) p.rej(new Error(m.error.message || 'CDP error'));
        else p.res(m.result);
      }
    };
    ws.onerror = () => reject(new Error('could not connect to the browser'));
  });
}

async function evaluate(c, expression) {
  const r = await c.send('Runtime.evaluate', {
    expression, awaitPromise: true, returnByValue: true,
  });
  if (r.exceptionDetails) {
    throw new Error('page script failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
  }
  return r.result && r.result.value;
}

async function openPage(port, url, disableAutoSave) {
  const res = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
  const target = await res.json();
  const c = await connect(target.webSocketDebuggerUrl);
  await c.send('Page.enable');
  await c.send('Emulation.setDeviceMetricsOverride', {
    width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false,
  });
  // Keep the throwaway browser from writing the app's saved UI state back to
  // the server: view switches, panel toggles and the like stay in this run.
  await c.send('Page.addScriptToEvaluateOnNewDocument', {
    source: "(function(){var isUi=function(u){return /\\/api\\/ui(?:\\?|$)/.test(String(u||''));};" +
      "var orig=window.fetch;window.fetch=function(input,init){" +
      "try{var u=typeof input==='string'?input:(input&&input.url)||'';" +
      "var m=((init&&init.method)||'GET').toUpperCase();" +
      "if(isUi(u)&&m!=='GET'){return Promise.resolve(new Response('{}',{status:200,headers:{'Content-Type':'application/json'}}));}}" +
      "catch(e){}return orig.apply(this,arguments);};" +
      "if(navigator.sendBeacon){var sb=navigator.sendBeacon.bind(navigator);" +
      "navigator.sendBeacon=function(u,d){if(isUi(u))return true;return sb(u,d);};}})();",
  });
  if (disableAutoSave) {
    // Fresh profile only: keep dictionary lookups out of the reader's own state.
    await c.send('Page.addScriptToEvaluateOnNewDocument', {
      source: "try{var p=JSON.parse(localStorage.getItem('crawlerReaderPrefs')||'{}');" +
        "p.autoSaveVocab=false;localStorage.setItem('crawlerReaderPrefs',JSON.stringify(p));}catch(e){}",
    });
  }
  await c.send('Page.navigate', { url });
  return { target, c };
}

async function closePage(port, page) {
  page.c.close();
  try { await fetch(`http://127.0.0.1:${port}/json/close/${page.target.id}`); } catch (e) { /* gone */ }
}

async function shot(c, name) {
  const r = await c.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = path.join(OUT, name);
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
  const kb = Math.round(fs.statSync(file).size / 1024);
  console.log('  saved ' + path.relative(ROOT, file) + ' (' + kb + ' KB)');
}

async function waitFor(c, expression, ms = 15000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      if (await evaluate(c, expression)) return true;
    } catch (e) { /* page not ready yet */ }
    await sleep(250);
  }
  return false;
}

async function main() {
  if (typeof WebSocket !== 'function' || typeof fetch !== 'function') {
    fail('Node 22 or newer is needed (WebSocket and fetch are built in).');
  }
  // Fail early with a clear message when the app is not running.
  try {
    const res = await fetch(BASE + '/');
    if (!res.ok) fail('the app at ' + BASE + ' answered ' + res.status);
  } catch (e) {
    fail('cannot reach the app at ' + BASE + ' - start it with "python server.py" first');
  }
  const browser = findBrowser();
  fs.mkdirSync(OUT, { recursive: true });

  // Pick books from the live library so the script works on any machine.
  const found = await api('/api/search?limit=200&facets=0');
  const books = found.books || [];
  const epub = books.find((b) => (b.formats || []).includes('EPUB') && b.key) || books[0];
  if (!epub) fail('no books found - add a Calibre library first');
  const authorAll = books.filter((b) => (b.formats || []).includes('EPUB') && b.key)
    .slice(0, 6);
  if (!authorAll.length) authorAll.push(epub);

  const port = await freePort();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-shots-'));
  console.log('Starting ' + path.basename(browser) + ' headless on port ' + port + '...');
  const proc = spawn(browser, [
    '--headless=new', '--remote-debugging-port=' + port,
    '--user-data-dir=' + profile,
    '--window-size=' + WIDTH + ',' + HEIGHT,
    '--hide-scrollbars', '--force-device-scale-factor=1',
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--mute-audio', 'about:blank',
  ], { stdio: 'ignore' });
  proc.on('error', (e) => fail('could not start the browser: ' + e.message));
  let stopping = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    try { await fetch(`http://127.0.0.1:${port}/json/close/`); } catch (e) { /* ignore */ }
    try {
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        proc.kill('SIGTERM');
        await sleep(600);
        proc.kill('SIGKILL');
      }
    } catch (e) { /* already closed */ }
    await sleep(600);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* temp folder */ }
  }
  process.on('SIGINT', () => { stop().then(() => process.exit(130)); });

  try {
    const version = await (async () => {
      const until = Date.now() + 20000;
      while (Date.now() < until) {
        try {
          const r = await fetch(`http://127.0.0.1:${port}/json/version`);
          if (r.ok) return r.json();
        } catch (e) { /* not up yet */ }
        await sleep(250);
      }
      return null;
    })();
    if (!version) fail('the browser did not start - try another --chrome path');
    console.log('Browser ready. Saving to ' + path.relative(ROOT, OUT));

    // 1. Library: select a book so the details panel is shown too.
    {
      const page = await openPage(port, BASE + '/', false);
      await waitFor(page.c, "document.querySelectorAll('#rows .row, #rows .covercard').length > 0");
      await sleep(800);
      await evaluate(page.c, `(async()=>{
        const rows=[...document.querySelectorAll('#rows .row, #rows .covercard')];
        const r=rows[2]||rows[0]; if(r) r.click();
        await new Promise(r=>setTimeout(r,1400)); return true; })()`);
      await shot(page.c, 'library.png');
      await closePage(port, page);
    }

    // 1b. Covers view, then the Statistics overlay on a fresh library page
    // (nothing selected, so the whole grid is in view).
    {
      const page = await openPage(port, BASE + '/', false);
      await waitFor(page.c, "document.querySelectorAll('#rows .row, #rows .covercard').length > 0");
      await sleep(600);
      await evaluate(page.c, `(async()=>{
        const b=document.querySelector('[data-booksview="grid"]');
        if(b) b.click();
        await new Promise(r=>setTimeout(r,1600));\r
        return document.querySelectorAll('#rows .covercard').length; })()`);
      // Wait for a few cover images so the grid is not a set of empty frames.
      await waitFor(page.c,
        "[...document.querySelectorAll('#rows .covercard img')].filter(i=>i.complete && i.naturalWidth>0).length >= 6", 12000);
      await sleep(700);
      await shot(page.c, 'covers.png');
      await evaluate(page.c, "(()=>{ const b=document.getElementById('statsBtn'); if(b) b.click(); return true; })()");
      // The totals scan every library, so wait until the note stops saying
      // "Reading the libraries…" (or shows an error) before the shot.
      const statsOk = await waitFor(page.c, `(()=>{
        const s=document.getElementById('stats');
        const n=document.getElementById('statsNote');
        const b=document.getElementById('statsBody');
        if(!s || s.style.display === 'none' || !n) return false;
        const note=(n.textContent||'').trim();
        return note !== 'Reading the libraries…' &&
          ((b && b.innerText.trim().length > 40) || !/across/.test(note)); })()`, 30000);
      if (!statsOk) console.warn('  note: the Statistics card did not fill in time');
      await sleep(500);
      await shot(page.c, 'stats.png');
      await closePage(port, page);
    }

    // 2-5. Reader, then lookup popup, palette and quote card on the same page.
    // The first chapter of an EPUB can be a cover, a title page or a table of
    // contents, so the page is turned on (ArrowDown) until a chapter with real
    // prose is in view (two long paragraphs and no table); if a book refuses to
    // open, the next EPUB in the list is tried.
    const PROSE = "(()=>{ const pg=document.getElementById('page'); if(!pg) return false; " +
      "const long=[...pg.querySelectorAll('p')].filter(p=>(p.innerText||'').trim().length>=100).length; " +
      "return long>=2 && pg.querySelectorAll('table').length===0 && " +
      "(pg.innerText||'').trim().length>400; })()";
    const page = await openPage(port, 'about:blank', true);
    let chosen = null;
    for (const cand of authorAll) {
      const candUrl = BASE + '/reader?key=' + encodeURIComponent(cand.key) + '&c=1';
      await page.c.send('Page.navigate', { url: candUrl });
      const hasPage = await waitFor(page.c, "document.getElementById('page') !== null", 20000);
      if (!hasPage) continue;
      for (let step = 0; step < 14; step++) {
        await sleep(1100);
        if (await evaluate(page.c, PROSE)) { chosen = cand; break; }
        await evaluate(page.c,
          "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); true");
      }
      if (chosen) break;
    }
    if (!chosen) fail('could not find an EPUB book with readable prose - open one in the reader first');
    console.log('  reader book: ' + (chosen.title || chosen.key));
    const coverUrl = BASE + '/cover/' + encodeURIComponent(chosen.key);
    const author = (chosen.authors || []).join(', ');
    const bookTitle = chosen.title || '';
    // Open the side panel (key S) on the Contents tab so the shot shows both.
    const side = await evaluate(page.c, `(async()=>{
      const root=document.documentElement;
      if(root.dataset.side !== 'shown') {
        document.dispatchEvent(new KeyboardEvent('keydown',{key:'s',bubbles:true}));
        await new Promise(r=>setTimeout(r,800));
      }
      const b=document.querySelector('[data-tab="toc"]');
      if(b && !b.classList.contains('on')) b.click();
      await new Promise(r=>setTimeout(r,900));
      return root.dataset.side; })()`);
    if (side !== 'shown') console.warn('  note: the side panel did not open - the shot shows the page only');
    await sleep(800);
    await evaluate(page.c, "(()=>{ const d=document.getElementById('dict'); if(d) d.classList.remove('on'); return true; })()");
    await shot(page.c, 'reader.png');

    // Take a real paragraph as the quote for the card (fall back to a fixed one).
    const readable = await evaluate(page.c, `(()=>{
      const ps=[...document.querySelectorAll('#page p')];
      for (const p of ps) {
        const t=(p.innerText||'').replace(/\\s+/g,' ').trim();
        if (t.length>=90 && t.length<=240) return t;
      }
      return 'A reader lives a thousand lives before he dies.';
    })()` );

    // Dictionary lookup: a test paragraph with a word that has both cards.
    await evaluate(page.c, `(async()=>{
      const page=document.getElementById('page');
      const p=document.createElement('p'); p.id='shotp';
      p.textContent='He looked at her with quiet serendipity in his eyes. Then he left the room.';
      page.appendChild(p);
      const t=p.firstChild; const i=p.textContent.indexOf('serendipity');
      const r=document.createRange(); r.setStart(t,i); r.setEnd(t,i+11);
      const sel=window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
      p.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
      await new Promise(r=>setTimeout(r,3200));
      const host=document.getElementById('dcards');
      if(host && !host.querySelector('.dcard')) await new Promise(r=>setTimeout(r,2500));
      return true; })()`);
    const cardsOk = await evaluate(page.c,
      "(()=>{ const h=document.getElementById('dcards'); return !!(h && h.querySelectorAll('.dcard').length >= 2); })()");
    if (!cardsOk) console.warn('  note: the Wiktionary/Wikipedia cards did not load (offline?) - the popup shows the links only');
    await shot(page.c, 'lookup.png');
    await evaluate(page.c, `(()=>{
      const p=document.getElementById('shotp'); if(p) p.remove();
      const d=document.getElementById('dict'); if(d) d.classList.remove('on');
      const b=document.getElementById('dbody'); if(b) b.innerHTML='';
      const s=window.getSelection(); if(s) s.removeAllRanges();
      return true; })()`);

    // Command palette.
    await evaluate(page.c, `(async()=>{
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'P',ctrlKey:true,shiftKey:true,bubbles:true}));
      await new Promise(r=>setTimeout(r,350)); return true; })()`);
    await shot(page.c, 'palette.png');
    await evaluate(page.c, `(()=>{
      const q=document.getElementById('cmdq');
      if(q) q.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      return true; })()`);

    // Quote card: Wide 16:9 with the QR link on the card.
    await evaluate(page.c, `(async()=>{
      window.QuoteCardMaker.open({
        quote: ${JSON.stringify(readable)},
        author: ${JSON.stringify(author)},
        book: ${JSON.stringify(bookTitle)},
        cover: ${JSON.stringify(coverUrl)},
        brand: 'THE OPINIONATED OWL',
        url: 'theopinionatedowl.netlify.app'
      });
      await new Promise(r=>setTimeout(r,2800));
      const dlg=document.querySelector('.qm');
      const wide=dlg && dlg.querySelector('[data-format="wide"]');
      if(wide) wide.click();
      await new Promise(r=>setTimeout(r,2800));
      return true; })()`);
    await shot(page.c, 'quote-card.png');
    await closePage(port, page);
    console.log('Done: 7 screenshots refreshed.');
  } finally {
    await stop();
  }
}

main().catch(async (e) => {
  console.error('Error: ' + (e && e.message ? e.message : e));
  process.exit(1);
});
