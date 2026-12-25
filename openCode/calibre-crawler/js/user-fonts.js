/* User fonts: import font files from this computer and keep them offline.
 *
 * The files live in IndexedDB on this computer (store "fonts" in database
 * "crawlerUserFonts"), not in the app folder and not on a server. The library
 * and the reader share the same store. No font file is sent anywhere.
 */
(function () {
  "use strict";
  const DB_NAME = "crawlerUserFonts";
  const STORE = "fonts";
  const MAX_BYTES = 20 * 1024 * 1024;
  const TYPES = {
    ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2",
  };
  const fonts = [];
  const faces = new Map();
  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("Font storage is not available in this browser."));
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Could not open font storage."));
    });
    return dbPromise;
  }

  async function dbAll() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbPut(rec) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  async function dbDelete(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  function slug(s) {
    return String(s || "font").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "font";
  }

  function list() {
    return fonts.map((f) => ({ id: f.id, name: f.name, family: f.family }));
  }

  function find(id) {
    return fonts.find((f) => f.id === id) || null;
  }

  function stack(id, fallback) {
    const f = find(id);
    if (!f) return fallback || "inherit";
    return '"' + f.family.replace(/["\\]/g, "") + '", ' + (fallback || "system-ui, sans-serif");
  }

  function emit() {
    try { window.dispatchEvent(new CustomEvent("ccuserfonts")); } catch (e) {}
  }

  async function install(rec) {
    if (faces.has(rec.id)) return true;
    try {
      if (!window.FontFace || !document.fonts) return false;
      const face = new FontFace(rec.family, rec.data);
      await face.load();
      document.fonts.add(face);
      faces.set(rec.id, face);
      return true;
    } catch (e) {
      return false;
    }
  }

  async function init() {
    let recs = [];
    try { recs = await dbAll(); } catch (e) {}
    for (const rec of recs) {
      if (!rec || !rec.id || !rec.name || !rec.data || !rec.family) continue;
      if (fonts.some((f) => f.id === rec.id)) continue;
      if (!(await install(rec))) continue;
      fonts.push({ id: rec.id, name: rec.name, family: rec.family });
    }
    return list();
  }

  async function addFiles(fileList) {
    const out = { added: [], errors: [] };
    const files = Array.from(fileList || []);
    for (const file of files) {
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      if (!TYPES[ext]) {
        out.errors.push(file.name + ": use TTF, OTF, WOFF or WOFF2.");
        continue;
      }
      if (file.size > MAX_BYTES) {
        out.errors.push(file.name + ": larger than 20 MB.");
        continue;
      }
      let data;
      try { data = await file.arrayBuffer(); } catch (e) {
        out.errors.push(file.name + ": could not read the file.");
        continue;
      }
      const base = file.name.replace(/\.[^.]+$/, "").replace(/_+/g, " ")
        .replace(/\s+/g, " ").trim().slice(0, 60) || "Font";
      const slugBase = slug(base);
      let n = 1;
      let id = "user-" + slugBase;
      while (fonts.some((f) => f.id === id)) {
        n++;
        id = "user-" + slugBase + "-" + n;
      }
      const name = n > 1 ? base + " " + n : base;
      const family = "CCUser-" + slugBase + (n > 1 ? "-" + n : "");
      const rec = { id, name, family, data, size: file.size };
      if (!(await install(rec))) {
        out.errors.push(file.name + ": not a usable font file.");
        continue;
      }
      try { await dbPut(rec); } catch (e) {}
      fonts.push({ id, name, family });
      out.added.push({ id, name, family });
    }
    if (out.added.length) emit();
    return out;
  }

  async function remove(id) {
    const at = fonts.findIndex((f) => f.id === id);
    if (at < 0) return false;
    fonts.splice(at, 1);
    const face = faces.get(id);
    if (face) {
      try { document.fonts.delete(face); } catch (e) {}
      faces.delete(id);
    }
    try { await dbDelete(id); } catch (e) {}
    emit();
    return true;
  }

  const ready = init();

  window.CCUserFonts = { ready, list, find, stack, addFiles, remove };
})();
