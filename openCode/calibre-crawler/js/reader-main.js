
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const page = $("page");
  const scroller = $("scroller");
  const QS = new URLSearchParams(location.search);
  const KEY = QS.get("key") || "";
  const ENC = encodeURIComponent(KEY);
  const BFMT = (QS.get("bfmt") || "").toUpperCase();
  const FQ = ENC + (BFMT ? "&bfmt=" + encodeURIComponent(BFMT) : "");
  const PREFS = "crawlerReaderPrefs";
  const HL = ["yellow", "green", "blue", "pink"];

  // The reader restores its own place from reader-state.json; the browser's own
  // scroll restoration would land on top of it and leave the status bar lying.
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  let M = null;
  let st = { annotations: [], notes: [], cards: [], last: {},
             summary: { overview: "", chapters: [] } };
  let cur = 1;
  let spread = false, turning = false, ttsQuietTurn = false;
  // Focus mode's auto-read pace, shared because a chapter change re-arms it.
  let autoWpm = 0;
  let live = [];             // [{ann, range}] for the current chapter
  let pending = null;        // Range waiting for a highlight / note
  let pendingBand = false;   // the range is in the page translation, not the book
  let annPopup = null;       // annotation shown in #annpop
  let saveTimer = 0;

  /* ------------------------------ reading presets -------------------- */
  // Built-in label sets come from /api/reader/presets. The last good copy
  // is kept in localStorage so labels still resolve offline.
  let PRESETS = [];
  let PRESET_DEFAULT_ID = "standard";
  const PRESETS_KEY = "crawlerReadingPresets-v2";
  function readCachedPresets() {
    try {
      let raw = JSON.parse(localStorage.getItem(PRESETS_KEY) || "null");
      if (!(raw && Array.isArray(raw.presets) && raw.presets.length)) {
        // First load after the key change: reuse the previous cache (if any)
        // so labels still resolve offline; the online fetch overwrites it.
        raw = JSON.parse(localStorage.getItem("crawlerReadingPresets") || "null");
      }
      if (raw && Array.isArray(raw.presets) && raw.presets.length) {
        PRESETS = raw.presets;
        PRESET_DEFAULT_ID = raw.default || "standard";
      }
    } catch (e) {}
    try { localStorage.removeItem("crawlerReadingPresets"); } catch (e) {}
    if (!PRESETS.length) PRESETS = [{ id: "standard", name: "Standard", categories: [] }];
  }
  async function loadPresets() {
    readCachedPresets();
    try {
      const res = await fetch("/api/reader/presets");
      if (!res.ok) return;
      const data = await res.json();
      if (data && Array.isArray(data.presets) && data.presets.length) {
        PRESETS = data.presets;
        PRESET_DEFAULT_ID = data.default || "standard";
        try {
          localStorage.setItem(PRESETS_KEY,
            JSON.stringify({ presets: PRESETS, default: PRESET_DEFAULT_ID }));
        } catch (e) {}
      }
    } catch (e) {}
  }
  function presetList() {
    return PRESETS.length ? PRESETS : [{ id: "standard", name: "Standard", categories: [] }];
  }
  function presetById(id) {
    return presetList().find((p) => p.id === id) || null;
  }
  function currentPresetId() {
    const sid = st && st.preset;
    if (sid && presetById(sid)) return sid;
    const pid = prefs().preset;
    if (pid && presetById(pid)) return pid;
    if (presetById(PRESET_DEFAULT_ID)) return PRESET_DEFAULT_ID;
    return presetList()[0].id;
  }
  function labelKey(presetId, catId, labelId) {
    return [presetId, catId, labelId].join("|");
  }
  function parseLabelKey(value) {
    const parts = String(value || "").split("|");
    return parts.length === 3 && parts[0] && parts[1] && parts[2]
      ? { preset: parts[0], cat: parts[1], label: parts[2] } : null;
  }
  function labelInfo(presetId, catId, labelId) {
    const preset = presetById(presetId) || presetById(currentPresetId());
    if (!preset) return null;
    const cat = (preset.categories || []).find((c) => c.id === catId) || null;
    const label = cat ? (cat.labels || []).find((l) => l.id === labelId) || null : null;
    if (!cat && !label) return null;
    return {
      preset: preset.id,
      cat: catId,
      label: labelId,
      categoryName: cat ? cat.name : catId,
      labelName: label ? label.name : labelId,
      color: label && label.color ? label.color : "yellow",
      style: cat && cat.style ? cat.style : "highlight",
      tag: cat && cat.tag ? cat.tag : "",
    };
  }
  function resolveAnnLabel(ann) {
    const cat = String((ann && ann.cat) || "");
    const label = String((ann && ann.label) || "");
    if (!cat && !label) return null;
    const pid = (ann && ann.preset) || (st && st.preset) || currentPresetId();
    return labelInfo(pid, cat, label) || {
      preset: pid, cat: cat, label: label, categoryName: cat, labelName: label,
      color: (ann && ann.color) || "yellow", style: hlStyleOf(ann), tag: "",
    };
  }
  function labelOptionsHtml(presetId, selected) {
    const preset = presetById(presetId);
    if (!preset || !(preset.categories || []).length) return "";
    return (preset.categories || []).map((c) => {
      const opts = (c.labels || []).map((l) => {
        const val = labelKey(preset.id, c.id, l.id);
        return `<option value="${esc(val)}"${val === selected ? " selected" : ""}>` +
          `${esc(c.name)} · ${esc(l.name)}</option>`;
      }).join("");
      return opts ? `<optgroup label="${esc(c.name)}">${opts}</optgroup>` : "";
    }).join("");
  }
  function swatchHtml(color) {
    return `<i class="swatch${isHex(color) ? "" : " sw-" + esc(color || "yellow")}"` +
      `${isHex(color) ? ` style="background:${esc(color)}"` : ""}></i>`;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function markToggle(el, on, onTitle, offTitle) {
    el.classList.toggle("on", on);
    el.setAttribute("aria-pressed", on ? "true" : "false");
    el.title = on ? onTitle : offTitle;
  }

  let toastSeq = 0;
  function toast(msg) {
    const t = $("toast");
    toastSeq++;
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("on"), 2600);
  }

  // A delete can be taken back. The toast holds one button and the record
  // waits in memory, so one wrong click does not cost a highlight you wrote.
  function toastUndo(msg, label, run, ms) {
    const t = $("toast");
    if (!t) { toast(msg); return; }
    const mine = ++toastSeq;
    clearTimeout(toast._t);
    t.innerHTML = '<span>' + esc(msg) + '</span> ' +
      '<button type="button" class="undobtn">' + esc(label) + '</button>';
    t.classList.add("on");
    const end = () => {
      if (toastSeq !== mine) return;
      t.classList.remove("on");
      clearTimeout(toast._t);
      toast._t = setTimeout(() => { if (toastSeq === mine) t.innerHTML = ""; }, 260);
    };
    const btn = t.querySelector(".undobtn");
    if (btn) btn.addEventListener("click", () => {
      if (toastSeq !== mine) return;
      end();
      run();
    });
    toast._t = setTimeout(end, ms || 10000);
  }

  async function api(url, body) {
    const opt = body === undefined ? {} : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    };
    const res = await fetch(url, opt);
    let data = {};
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error(data.error || ("request failed (" + res.status + ")"));
    return data;
  }

  /* ------------------------------ preferences ------------------------ */
    function prefs() {
    try { return JSON.parse(localStorage.getItem(PREFS)) || {}; } catch (e) { return {}; }
  }
  function breezeOn() { try { return !!(prefs().breeze); } catch (e) { return false; } }
  function creativeReadingOn() { try { return !!(prefs().creativeReading); } catch (e) { return false; } }

  /* ------------------------ active reading mode badges -----------------
     Small pulsing icons in the lower-left corner show each mode that is
     on. Click an icon to turn that mode off. */
  let modeBadgeReady = false;
  function syncModeBadge() {
    const box = $("modebadge");
    if (!box) return;
    if (!modeBadgeReady) {
      modeBadgeReady = true;
      box.addEventListener("click", (e) => {
        const b = e.target.closest(".mbadge");
        if (!b) return;
        const mode = b.dataset.mode;
        if (mode === "breeze") {
          const t = $("breezeToggle");
          if (t) { t.checked = false; t.dispatchEvent(new Event("change", { bubbles: true })); }
        } else if (mode === "focus") {
          if (window.__toggleFocusMode) window.__toggleFocusMode(false);
        } else if (mode === "autoscroll") {
          try { setAuto(false); } catch (err) {}
        } else if (mode === "tts") {
          try { stopSpeak(); } catch (err) {}
        } else if (mode === "autoturn") {
          const p = prefs(); p.autoTurn = 0; savePrefs(p);
          try { syncSetPanel(p); } catch (err) {}
        } else if (mode === "guides") {
          const c = $("guideLines");
          if (c) { c.checked = false; c.dispatchEvent(new Event("change", { bubbles: true })); }
          else { const p = prefs(); p.guideLines = false; savePrefs(p);
            try { placeGuides(); } catch (err) {} }
        } else if (mode === "creative") {
          const t = $("creativeReadingToggle");
          if (t) { t.checked = false; t.dispatchEvent(new Event("change", { bubbles: true })); }
          else { const p = prefs(); p.creativeReading = false; savePrefs(p); closeDandelion(); }
        }
        syncModeBadge();
      });
    }
    const pdf = document.documentElement.classList.contains("pdfmode");
    const active = {
      breeze: !pdf && breezeOn(),
      focus: !pdf && (!!window.__focusModeOn ||
        document.documentElement.classList.contains("focusmode")),
      autoscroll: !pdf && document.body.classList.contains("auto-on"),
      tts: !pdf && document.body.classList.contains("tts-on"),
      autoturn: !pdf && (Number(prefs().autoTurn) || 0) > 0,
      guides: !pdf && !!prefs().guideLines,
      creative: !pdf && creativeReadingOn(),
    };
    let any = false;
    box.querySelectorAll(".mbadge").forEach((b) => {
      const on = !!active[b.dataset.mode];
      b.hidden = !on;
      if (on) any = true;
    });
    box.hidden = !any;
  }
  const CEFR_LEVEL = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 };
  let cefrWords = {};
  let cefrLoad = null;
  // Load the local CEFR word list once. Levels go from A1 (easiest) to C2.
  function loadCefrWords() {
    if (cefrLoad) return cefrLoad;
    cefrLoad = fetch("/js/cefr-words.json")
      .then((res) => {
        if (!res.ok) throw new Error("CEFR word list");
        return res.json();
      })
      .then((data) => {
        const map = {};
        const common = [];
        const levels = (data && data.levels) || {};
        Object.keys(CEFR_LEVEL).forEach((name) => {
          const group = levels[name] || {};
          Object.keys(group).forEach((w) => {
            const key = String(w).toLowerCase();
            map[key] = [CEFR_LEVEL[name], String(group[w] || "")];
            if (CEFR_LEVEL[name] <= 3) common.push(key);
          });
        });
        cefrWords = map;
        window.__EN_FREQ = common;
        // Common words: never highlighted by Breeze Reading.
        const commonSet = new Set();
        (data && Array.isArray(data.common) ? data.common : common).forEach((w) => commonSet.add(String(w).toLowerCase()));
        window.__BREEZE_COMMON = commonSet;
        return map;
      })
      .catch(() => cefrWords);
    return cefrLoad;
  }
  function wordInfo(w) { return cefrWords[w]; }
  // Irregular base forms (went -> go, children -> child) and the common regular
  // endings, so an inflected word finds the level and meaning of its base.
  const IRREGULAR_BASE = {
    was: "be", were: "be", been: "be", is: "be", are: "be", am: "be",
    went: "go", gone: "go", goes: "go", said: "say", made: "make",
    took: "take", taken: "take", came: "come", saw: "see", seen: "see",
    knew: "know", known: "know", thought: "think", found: "find",
    told: "tell", became: "become", left: "leave", felt: "feel",
    brought: "bring", began: "begin", begun: "begin", kept: "keep",
    held: "hold", wrote: "write", written: "write", stood: "stand",
    heard: "hear", meant: "mean", met: "meet", ran: "run", paid: "pay",
    sat: "sit", spoke: "speak", spoken: "speak", led: "lead",
    grew: "grow", grown: "grow", lost: "lose", fell: "fall",
    fallen: "fall", sent: "send", built: "build", understood: "understand",
    drew: "draw", drawn: "draw", broke: "break", broken: "break",
    spent: "spend", rose: "rise", risen: "rise", drove: "drive",
    driven: "drive", bought: "buy", wore: "wear", worn: "wear",
    chose: "choose", chosen: "choose", sought: "seek", threw: "throw",
    thrown: "throw", caught: "catch", dealt: "deal", won: "win",
    forgot: "forget", forgotten: "forget", sold: "sell", fought: "fight",
    taught: "teach", ate: "eat", eaten: "eat", drank: "drink",
    drunk: "drink", sang: "sing", sung: "sing", swam: "swim", swum: "swim",
    gave: "give", given: "give", men: "man", women: "woman",
    children: "child", feet: "foot", teeth: "tooth", mice: "mouse",
    geese: "goose", better: "good", best: "good", worse: "bad",
    worst: "bad", further: "far", furthest: "far"
  };
  const baseInfoCache = new Map();
  function baseCandidates(w) {
    const out = [];
    const add = (s) => {
      if (s && s.length >= 3 && s !== w && !out.includes(s)) out.push(s);
    };
    const irr = IRREGULAR_BASE[w];
    if (irr && irr !== w && !out.includes(irr)) out.push(irr);
    if (w.endsWith("ies") && w.length > 4) add(w.slice(0, -3) + "y");
    if (w.endsWith("ied") && w.length > 4) add(w.slice(0, -3) + "y");
    if (w.endsWith("ily") && w.length > 5) add(w.slice(0, -3) + "y");
    if (w.endsWith("ier") && w.length > 5) add(w.slice(0, -3) + "y");
    if (w.endsWith("iest") && w.length > 6) add(w.slice(0, -4) + "y");
    if (w.endsWith("es") && w.length > 4) {
      add(w.slice(0, -2)); add(w.slice(0, -1));
    } else if (w.endsWith("s") && w.length > 3) add(w.slice(0, -1));
    if (w.endsWith("ed") && w.length > 4) {
      const s = w.slice(0, -2); add(s); add(s + "e");
      if (s.length > 3 && s[s.length - 1] === s[s.length - 2]) add(s.slice(0, -1));
    }
    if (w.endsWith("ing") && w.length > 5) {
      const s = w.slice(0, -3); add(s); add(s + "e");
      if (s.length > 3 && s[s.length - 1] === s[s.length - 2]) add(s.slice(0, -1));
    }
    if (w.endsWith("er") && w.length > 4) {
      const s = w.slice(0, -2); add(s); add(s + "e");
      if (s.length > 3 && s[s.length - 1] === s[s.length - 2]) add(s.slice(0, -1));
    }
    if (w.endsWith("est") && w.length > 5) {
      const s = w.slice(0, -3); add(s); add(s + "e");
      if (s.length > 3 && s[s.length - 1] === s[s.length - 2]) add(s.slice(0, -1));
    }
    if (w.endsWith("ly") && w.length > 5) {
      const s = w.slice(0, -2); if (s.length >= 4) add(s);
    }
    if (w.endsWith("ness") && w.length > 6) {
      const s = w.slice(0, -4); if (s.length >= 4) add(s);
    }
    return out;
  }
  function lookupWord(w) {
    const hit = wordInfo(w);
    if (hit && hit[1]) return hit;
    if (baseInfoCache.has(w)) return baseInfoCache.get(w);
    let found = hit || null;
    for (const b of baseCandidates(w)) {
      const info = wordInfo(b);
      if (info && info[1]) { found = info; break; }
      if (!found && info) found = info;
    }
    baseInfoCache.set(w, found);
    return found;
  }
  // The panel saves B1/B2/C1/C2. Older saves used 1 (Light), 2 (Medium),
  // 3 (Heavy); map them to C1, B2 and B1.
  function breezeLevelName() {
    let raw;
    try { raw = prefs().breezeLevel; } catch (e) { raw = ""; }
    if (typeof raw === "string") {
      const up = raw.toUpperCase();
      if (CEFR_LEVEL[up]) return up;
    }
    const n = Number(raw);
    if (n === 1) return "C1";
    if (n === 2) return "B2";
    if (n === 3) return "B1";
    if (n === 4) return "B2";
    if (n === 5) return "C1";
    if (n === 6) return "C2";
    return "B2";
  }
  function breezeMinLevel() {
    return CEFR_LEVEL[breezeLevelName()] || 4;
  }
  // Word levels stay the same (B1/B2/C1/C2). IELTS labels are an approximate
  // mapping from CEFR: Band 5+ = B1+, Band 6+ = B2+, Band 7+ = C1+,
  // Band 8.5+ = C2 only.
  const BREEZE_SCALE_TEXT = {
    cefr: {
      label: "Hints for CEFR",
      title: "Choose which CEFR word levels get a hint",
      levels: {
        B1: "B1 and above (more hints)",
        B2: "B2 and above",
        C1: "C1 and above (fewer hints)",
        C2: "C2 only",
      },
      note: "Uses the local CEFR and frequency word lists plus base forms. " +
        "Unlisted rare words get a fetched meaning. Words below the chosen " +
        "level stay plain.",
    },
    ielts: {
      label: "Hints for IELTS",
      title: "Choose which IELTS band levels get a hint",
      levels: {
        B1: "Band 5 and above (more hints)",
        B2: "Band 6 and above",
        C1: "Band 7 and above",
        C2: "Band 8.5 and above (fewest hints)",
      },
      note: "IELTS bands are an approximate mapping from the CEFR levels " +
        "used by the word lists: Band 5+ ≈ B1+, Band 6+ ≈ B2+, Band 7+ ≈ " +
        "C1+, Band 8.5+ ≈ C2 only. IELTS has no official word list. Uses the " +
        "local word lists plus base forms; words below the chosen band stay " +
        "plain.",
    },
  };
  function breezeScale() {
    try { return prefs().breezeScale === "ielts" ? "ielts" : "cefr"; }
    catch (e) { return "cefr"; }
  }
  function syncBreezeScaleUI() {
    const mode = breezeScale();
    const cfg = BREEZE_SCALE_TEXT[mode];
    const scaleSel = $("breezeScale");
    if (scaleSel && document.activeElement !== scaleSel) scaleSel.value = mode;
    const levelSel = $("breezeLevel");
    if (levelSel) {
      levelSel.querySelectorAll("option").forEach((o) => {
        if (cfg.levels[o.value]) o.textContent = cfg.levels[o.value];
      });
      levelSel.title = cfg.title;
    }
    const label = $("breezeLevelLabel");
    if (label) label.textContent = cfg.label;
    const note = $("breezeNote");
    if (note) note.textContent = cfg.note;
    const row = label && label.closest("label");
    if (row) row.title = cfg.title;
  }
  const TTS_VOICES = {
    edge: [
      ["en-US-AriaNeural", "Aria (Female)", "en-US"],
      ["en-US-GuyNeural", "Guy (Male)", "en-US"],
      ["en-US-JennyNeural", "Jenny (Female)", "en-US"],
      ["en-US-EmmaNeural", "Emma (Female)", "en-US"],
      ["en-GB-SoniaNeural", "Sonia (Female)", "en-GB"],
      ["en-GB-RyanNeural", "Ryan (Male)", "en-GB"],
      ["en-IN-NeerjaNeural", "Neerja (Female)", "en-IN"],
      ["en-IN-PrabhatNeural", "Prabhat (Male)", "en-IN"],
      ["hi-IN-SwaraNeural", "Swara (Female)", "hi-IN"],
      ["hi-IN-MadhurNeural", "Madhur (Male)", "hi-IN"]
    ],
    kokoro: [
      ["af_heart", "Heart (Female)", "English (US)"],
      ["af_bella", "Bella (Female)", "English (US)"],
      ["af_sarah", "Sarah (Female)", "English (US)"],
      ["af_nicole", "Nicole (Female)", "English (US)"],
      ["am_adam", "Adam (Male)", "English (US)"],
      ["am_michael", "Michael (Male)", "English (US)"],
      ["bf_emma", "Emma (Female)", "English (UK)"],
      ["bm_george", "George (Male)", "English (UK)"]
    ],
    azure: [
      ["en-US-AriaNeural", "Aria (Female)", "en-US"],
      ["en-US-GuyNeural", "Guy (Male)", "en-US"],
      ["en-US-JennyNeural", "Jenny (Female)", "en-US"],
      ["en-US-DavisNeural", "Davis (Male)", "en-US"],
      ["en-GB-SoniaNeural", "Sonia (Female)", "en-GB"],
      ["en-GB-RyanNeural", "Ryan (Male)", "en-GB"],
      ["en-IN-NeerjaNeural", "Neerja (Female)", "en-IN"],
      ["en-IN-PrabhatNeural", "Prabhat (Male)", "en-IN"],
      ["hi-IN-SwaraNeural", "Swara (Female)", "hi-IN"],
      ["hi-IN-MadhurNeural", "Madhur (Male)", "hi-IN"]
    ],
    piper: [
      ["en_US-lessac-medium", "Lessac (Medium)", "English (United States)"],
      ["en_US-amy-medium", "Amy (Medium)", "English (United States)"],
      ["en_US-ryan-medium", "Ryan (Medium)", "English (United States)"],
      ["en_GB-alba-medium", "Alba (Medium)", "English (United Kingdom)"],
      ["hi_IN-pratham-medium", "Pratham (Medium)", "Hindi (India)"]
    ],
    browser: [["", "Automatic", ""]]
  };
  const ttsVoiceCache = {};
  const ttsVoiceFetch = {};
  const TTS_DEFAULT_VOICES = {
    edge: "en-US-AriaNeural",
    kokoro: "af_heart",
    azure: "en-US-AriaNeural",
    piper: "en_US-lessac-medium",
    browser: "",
  };
  function ttsVoiceKey(engine) { return "ttsvoice_" + engine; }
  function ttsVoiceOptions(engine) {
    if (engine === "browser") {
      const list = window.speechSynthesis ? speechSynthesis.getVoices() : [];
      const out = [["", "Automatic", ""]];
      const sorted = list.slice().sort((a, b) =>
        String(a.lang || "").localeCompare(String(b.lang || "")) ||
        String(a.name || "").localeCompare(String(b.name || "")));
      for (const v of sorted) {
        out.push([v.name, v.name + (v.lang ? " (" + v.lang + ")" : ""), v.lang || "Other"]);
      }
      return out;
    }
    return ttsVoiceCache[engine] || TTS_VOICES[engine] || TTS_VOICES.edge;
  }
  function ensureTtsVoices(engine) {
    if (engine === "browser") {
      try { if (window.speechSynthesis) speechSynthesis.getVoices(); } catch (e) {}
      return Promise.resolve();
    }
    if (ttsVoiceCache[engine]) return Promise.resolve();
    if (ttsVoiceFetch[engine]) return ttsVoiceFetch[engine];
    const req = fetch("/api/reader/tts/voices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ engine: engine }),
    }).then((r) => r.json()).then((j) => {
      if (j && Array.isArray(j.voices) && j.voices.length) {
        ttsVoiceCache[engine] = j.voices.map((v) =>
          [String(v.v || ""), String(v.n || v.v || ""), String(v.g || "")]);
      }
    }).catch(() => {}).finally(() => {
      ttsVoiceFetch[engine] = null;
      syncTtsVoiceOptions();
    });
    ttsVoiceFetch[engine] = req;
    return req;
  }
  function syncTtsVoiceOptions(p) {
    const sel = $("ttsvoice");
    if (!sel) return;
    const q = p || prefs();
    const engine = ["edge", "kokoro", "azure", "piper", "browser"].includes(q.ttsengine)
      ? q.ttsengine : "edge";
    const opts = ttsVoiceOptions(engine);
    const key = engine + "::" + opts.map((o) => o[0] + "=" + o[1] + "=" + (o[2] || "")).join("|");
    if (sel.dataset.opts !== key) {
      sel.textContent = "";
      const frag = document.createDocumentFragment();
      let groupName = null, group = null;
      for (const [value, label, grp] of opts) {
        let holder = frag;
        if (grp) {
          if (!group || groupName !== grp) {
            group = document.createElement("optgroup");
            group.label = grp;
            frag.appendChild(group);
            groupName = grp;
          }
          holder = group;
        } else {
          group = null;
          groupName = null;
        }
        const opt = document.createElement("option");
        opt.value = value;
        opt.textContent = label;
        holder.appendChild(opt);
      }
      sel.appendChild(frag);
      sel.dataset.opts = key;
    }
    const wanted = q[ttsVoiceKey(engine)] || TTS_DEFAULT_VOICES[engine] || opts[0][0];
    const current = opts.some((o) => o[0] === wanted) ? wanted : opts[0][0];
    sel.value = current;
  }
  const APP_THEMES = {
    light: { name: "Light", glyph: "☀", group: "Classic", colors: ["#EAEDED", "#FF9900", "#0F1111"] },
    dark: { name: "Dark", glyph: "☾", group: "Classic", colors: ["#0F1111", "#FF9900", "#E7E9EC"] },
    hitech: { name: "Hitech", glyph: "◐", group: "Classic", colors: ["#F6F3EC", "#4C648D", "#252A30"] },
    "hitech-dark": { name: "Hitech Night", glyph: "◑", group: "Classic", colors: ["#15191F", "#B5C6E7", "#F0EEE7"] },
    "pure-white": { name: "Pure White", glyph: "☀", group: "Light", colors: ["#EEEEEE", "#010203", "#010203"] },
    zen: { name: "Zen", glyph: "☀", group: "Light", colors: ["#F4F1EA", "#8FA3A3", "#4A4A4A"] },
    "solarized-light": { name: "Solarized Light", glyph: "☀", group: "Light", colors: ["#FDF6E3", "#268BD2", "#586E75"] },
    "forest-light": { name: "Forest", glyph: "☀", group: "Light", colors: ["#F1F3F0", "#7BA28A", "#2D3E30"] },
    "github-light": { name: "GitHub Light", glyph: "☀", group: "Light", colors: ["#DDDDDD", "#0366D6", "#24292E"] },
    "quiet-light": { name: "Quiet", glyph: "☀", group: "Light", colors: ["#F5F5F5", "#705697", "#333333"] },
    "kimbie-light": { name: "Kimbie", glyph: "☀", group: "Light", colors: ["#FBEBD4", "#F06431", "#84613D"] },
    "monokai-light": { name: "Monokai Light", glyph: "☀", group: "Light", colors: ["#FAFAFA", "#66D9EF", "#272822"] },
    "red-light": { name: "Red Light", glyph: "☀", group: "Light", colors: ["#FFFAFA", "#FF4500", "#7D0000"] },
    "earthy-forest-light": { name: "Forest Mist", glyph: "☀", group: "Light", colors: ["#F4F3EF", "#588157", "#344E41"] },
    coffee: { name: "Coffee", glyph: "☀", group: "Light", colors: ["#F5EBE0", "#7F5539", "#503A2B"] },
    "pure-black": { name: "Pure Black", glyph: "☾", group: "Dark", colors: ["#010203", "#EEEEEE", "#EEEEEE"] },
    monokai: { name: "Monokai Dark", glyph: "☾", group: "Dark", colors: ["#272822", "#A6E22E", "#F8F8F2"] },
    "solarized-dark": { name: "Solarized Dark", glyph: "☾", group: "Dark", colors: ["#002B36", "#268BD2", "#839496"] },
    cyberpunk: { name: "Cyberneon", glyph: "☾", group: "Dark", colors: ["#0D0221", "#00F0FF", "#00F0FF"] },
    "github-dark": { name: "GitHub Dark", glyph: "☾", group: "Dark", colors: ["#0D1117", "#58A6FF", "#C9D1D9"] },
    "one-dark-pro": { name: "One Dark", glyph: "☾", group: "Dark", colors: ["#282C34", "#61AFEF", "#ABB2BF"] },
    dracula: { name: "Dracula", glyph: "☾", group: "Dark", colors: ["#282A36", "#BD93F9", "#F8F8F2"] },
    "night-owl": { name: "Night Owl", glyph: "☾", group: "Dark", colors: ["#011627", "#82AAFF", "#D6DEEB"] },
    cobalt2: { name: "Cobalt2", glyph: "☾", group: "Dark", colors: ["#193549", "#0088FF", "#DDDDDD"] },
    "molten-lava": { name: "Molten Lava", glyph: "☾", group: "Dark", colors: ["#003049", "#669BBC", "#FDF0D5"] },
    "earthy-forest": { name: "Earthy Forest", glyph: "☾", group: "Dark", colors: ["#344E41", "#A3B18A", "#DAD7CD"] },
      "nord": { name: "Nord Dark", glyph: "☾", group: "Dark", colors: ["#2E3440", "#81A1C1", "#D8DEE9"], font: "Roboto, \"Segoe UI\", Arial, sans-serif" },
    "tokyo-night": { name: "Tokyo Night", glyph: "☾", group: "Dark", colors: ["#1A1B26", "#7DCFFF", "#C0CAF5"], font: "Noto Sans, \"Segoe UI\", Arial, sans-serif" },
    "gruvbox": { name: "Gruvbox Dark", glyph: "☾", group: "Dark", colors: ["#282828", "#83A598", "#EBDBB2"], font: "Georgia, serif" },
    "catppuccin-mocha": { name: "Catppuccin Dark", glyph: "☾", group: "Dark", colors: ["#1E1E2E", "#89DCEB", "#CDD6F4"], font: "Inter, \"Segoe UI\", Arial, sans-serif" },
    "rose-pine": { name: "Rose Pine Dark", glyph: "☾", group: "Dark", colors: ["#191724", "#9CCFD8", "#E0DEF4"], font: "\"Playfair Display\", Georgia, serif" },
    "material-dark": { name: "Material", glyph: "☾", group: "Dark", colors: ["#263238", "#80CBC4", "#ECEFF1"], font: "Roboto, \"Segoe UI\", Arial, sans-serif" },
    "catppuccin-latte": { name: "Catppuccin Light", glyph: "☀", group: "Light", colors: ["#EFF1F5", "#179299", "#4C4F69"], font: "Inter, \"Segoe UI\", Arial, sans-serif" },
    "rose-pine-dawn": { name: "Rose Pine Light", glyph: "☀", group: "Light", colors: ["#FAF4ED", "#56949F", "#575279"], font: "\"Playfair Display\", Georgia, serif" },
    "gruvbox-light": { name: "Gruvbox Light", glyph: "☀", group: "Light", colors: ["#FBF1C7", "#076678", "#3C3836"], font: "Georgia, serif" },
    "ayu-light": { name: "Ayu", glyph: "☀", group: "Light", colors: ["#FAFAFA", "#55B4D4", "#575F66"], font: "Roboto, \"Segoe UI\", Arial, sans-serif" },
    "nord-light": { name: "Nord Light", glyph: "☀", group: "Light", colors: ["#ECEFF4", "#81A1C1", "#2E3440"], font: "Noto Sans, \"Segoe UI\", Arial, sans-serif" },
    "apricot-avalanche-light": { name: "Apricot Avalanche", glyph: "☀", group: "Light", colors: ['#DCC7AA', '#F7882F', '#6B7A8F'], font: "\"Source Serif 4\",Georgia,serif" },
    "apricot-avalanche-dark": { name: "Apricot Avalanche Dark", glyph: "☾", group: "Dark", colors: ['#6B7A8F', '#F7C331', '#DCC7AA'], font: "\"Roboto\",sans-serif" },
    "photographic-memory-light": { name: "Photographic Memory", glyph: "☀", group: "Light", colors: ['#F7F7F7', '#09868B', '#3D7C47'], font: "\"Merriweather\",Georgia,serif" },
    "photographic-memory-dark": { name: "Photographic Memory Dark", glyph: "☾", group: "Dark", colors: ['#3D7C47', '#76C1D4', '#F7F7F7'], font: "\"Noto Sans\",sans-serif" },
    "extra-snug-light": { name: "Extra Snug", glyph: "☀", group: "Light", colors: ['#C9AF98', '#ED8A63', '#3A4660'], font: "\"Cormorant Garamond\",Georgia,serif" },
    "extra-snug-dark": { name: "Extra Snug Dark", glyph: "☾", group: "Dark", colors: ['#3A4660', '#ED8A63', '#C9AF98'], font: "\"Ubuntu\",sans-serif" },

    "deep-blue-tan-light": { name: "Deep Blue Tan", glyph: "☀", group: "Light", colors: ['#e1b382', '#2d545e', '#12343b'], font: "Georgia, serif" },
    "deep-blue-tan-dark": { name: "Deep Blue Tan Dark", glyph: "☾", group: "Dark", colors: ['#12343b', '#e1b382', '#e1b382'], font: "Roboto, sans-serif" },
    "tan-pink-red-light": { name: "Tan Pink Red", glyph: "☀", group: "Light", colors: ['#fff5d7', '#ff5e6c', '#301008'], font: "Georgia, serif" },
    "tan-pink-red-dark": { name: "Tan Pink Red Dark", glyph: "☾", group: "Dark", colors: ['#301008', '#ff5e6c', '#fff5d7'], font: "Roboto, sans-serif" },
    "intellectual-nonchalance-light": { name: "Intellectual Nonchalance", glyph: "☀", group: "Light", colors: ['#e1e8f0', '#9068be', '#333333'], font: "Georgia, serif" },
    "intellectual-nonchalance-dark": { name: "Intellectual Nonchalance Dark", glyph: "☾", group: "Dark", colors: ['#333333', '#9068be', '#e1e8f0'], font: "Roboto, sans-serif" },
    "dark-horse-light": { name: "Dark Horse", glyph: "☀", group: "Light", colors: ['#d4d4dc', '#feda6a', '#1d1e22'], font: "Georgia, serif" },
    "dark-horse-dark": { name: "Dark Horse Dark", glyph: "☾", group: "Dark", colors: ['#1d1e22', '#feda6a', '#d4d4dc'], font: "Roboto, sans-serif" },
    "precious-metals-light": { name: "Precious Metals", glyph: "☀", group: "Light", colors: ['#d1bfa7', '#bd8c7d', '#49494b'], font: "Georgia, serif" },
    "precious-metals-dark": { name: "Precious Metals Dark", glyph: "☾", group: "Dark", colors: ['#49494b', '#bd8c7d', '#d1bfa7'], font: "Roboto, sans-serif" },
    "electric-blue-cleo-light": { name: "Electric Blue Cleo", glyph: "☀", group: "Light", colors: ['#fee36e', '#373e98', '#2a2a2a'], font: "Georgia, serif" },
    "electric-blue-cleo-dark": { name: "Electric Blue Cleo Dark", glyph: "☾", group: "Dark", colors: ['#2a2a2a', '#373e98', '#fee36e'], font: "Roboto, sans-serif" },
    "sorbet-mamma-light": { name: "Sorbet Mamma", glyph: "☀", group: "Light", colors: ['#f4d8ae', '#dc7027', '#301008'], font: "Georgia, serif" },
    "sorbet-mamma-dark": { name: "Sorbet Mamma Dark", glyph: "☾", group: "Dark", colors: ['#301008', '#dc7027', '#f4d8ae'], font: "Roboto, sans-serif" },
    "jewel-tones-light": { name: "Jewel Tones", glyph: "☀", group: "Light", colors: ['#b999be', '#2F5C8F', '#14365d'], font: "Georgia, serif" },
    "jewel-tones-dark": { name: "Jewel Tones Dark", glyph: "☾", group: "Dark", colors: ['#14365d', '#d85c27', '#b999be'], font: "Roboto, sans-serif" },
    "bright-power-light": { name: "Bright Power", glyph: "☀", group: "Light", colors: ['#fff685', '#ff1d58', '#0049B7'], font: "Georgia, serif" },
    "bright-power-dark": { name: "Bright Power Dark", glyph: "☾", group: "Dark", colors: ['#0049B7', '#ff1d58', '#fff685'], font: "Roboto, sans-serif" },
    "strong-contrast-light": { name: "Strong Contrast", glyph: "☀", group: "Light", colors: ['#fbe3e8', '#1561ad', '#333333'], font: "Georgia, serif" },
    "strong-contrast-dark": { name: "Strong Contrast Dark", glyph: "☾", group: "Dark", colors: ['#1561ad', '#fc5226', '#fbe3e8'], font: "Roboto, sans-serif" },
    "classic-red-gold-light": { name: "Classic Red Gold", glyph: "☀", group: "Light", colors: ['#c7af6b', '#ff3a22', '#a4893d'], font: "Georgia, serif" },
    "classic-red-gold-dark": { name: "Classic Red Gold Dark", glyph: "☾", group: "Dark", colors: ['#a4893d', '#ff3a22', '#c7af6b'], font: "Roboto, sans-serif" },
    "metallic-blue-light": { name: "Metallic Blue", glyph: "☀", group: "Light", colors: ['#d9d9d9', '#0f2862', '#091f36'], font: "Georgia, serif" },
    "metallic-blue-dark": { name: "Metallic Blue Dark", glyph: "☾", group: "Dark", colors: ['#091f36', '#9e363a', '#4f5f76'], font: "Roboto, sans-serif" },

  };
  const THEME_GROUPS = ["Classic", "Light", "Dark"];
  // Themes you made in the library are kept in the same saved list there
  // (`crawlerCustomThemes`). Their token names match the reader's `--app-*`
  // names one for one, so the reader can paint them itself.
  const CUSTOM_APP_KEY = "crawlerCustomThemes";
  let customAppIds = [];
  function customAppList() {
    try {
      const list = JSON.parse(localStorage.getItem(CUSTOM_APP_KEY) || "[]");
      return Array.isArray(list) ? list.filter((t) =>
        t && /^custom-[a-z0-9-]{1,60}$/.test(String(t.id || "")) &&
        t.vars && t.vars["--bg"] && t.vars["--text"]) : [];
    } catch (e) { return []; }
  }
  // A library theme's own part tokens paint the same part here.
  const CUSTOM_APP_ALIASES = {
    "--top-bg": "--app-head-bg", "--top-text": "--app-head-text",
    "--top-dim": "--app-head-dim",
    // Part tokens that the reader paints with its own names, so the library
    // theme's side panel and footer also paint the reader's side panel and
    // status bar. A reader theme still wins: its rules are more specific.
    "--aside-bg": "--r-side-bg", "--aside-text": "--r-side-text",
    "--aside-dim": "--r-side-dim",
    "--foot-bg": "--r-foot-bg", "--foot-text": "--r-foot-text",
    "--foot-dim": "--r-foot-dim",
  };
  function customAppCss(vars) {
    const out = [];
    Object.keys(vars || {}).forEach((k) => {
      const v = String(vars[k] == null ? "" : vars[k]).trim();
      if (!/^--[a-z0-9-]+$/i.test(k) || !v || /[;{}]/.test(v)) return;
      if (k === "--ui" || k === "--serif") return;
      out.push("--app-" + k.slice(2) + ":" + v);
      if (CUSTOM_APP_ALIASES[k]) out.push(CUSTOM_APP_ALIASES[k] + ":" + v);
    });
    return out.join(";");
  }
  function adoptCustomAppThemes() {
    const list = customAppList();
    customAppIds.forEach((id) => {
      if (!list.some((t) => t.id === id)) delete APP_THEMES[id];
    });
    list.forEach((t) => {
      APP_THEMES[t.id] = {
        name: String(t.name || "My theme").trim().slice(0, 60) || "My theme",
        glyph: "✦", group: "Custom", custom: true,
        colors: [t.vars["--bg"], t.vars["--accent"] || t.vars["--text"],
          t.vars["--text"]],
        font: t.vars["--ui"],
      };
    });
    customAppIds = list.map((t) => t.id);
    const at = THEME_GROUPS.indexOf("Custom");
    if (list.length && at < 0) THEME_GROUPS.push("Custom");
    if (!list.length && at >= 0) THEME_GROUPS.splice(at, 1);
    let st = document.getElementById("customAppThemeCss");
    if (!st) {
      st = document.createElement("style");
      st.id = "customAppThemeCss";
      document.head.appendChild(st);
    }
    st.textContent = list.map((t) =>
      `html[data-apptheme="${t.id}"]{${customAppCss(t.vars)}}`).join("\n");
    if (window.__refreshAppThemeGrid) window.__refreshAppThemeGrid();
  }
  // The reader keeps its own app theme: choosing one here must not repaint the
  // library, and the reader's choice is saved per user through /api/ui.
  const APP_THEME_KEY = "crawlerReaderTheme";
  function applyAppTheme(id, store) {
    id = String(id || "").replace(/^kairo-dark$/, "hitech-dark")
      .replace(/^kairo$/, "hitech");
    if (!APP_THEMES[id]) id = "light";
    document.documentElement.dataset.apptheme = id;
    const tf = APP_THEMES[id] && APP_THEMES[id].font;
    if (tf) document.documentElement.style.setProperty("--app-ui", tf);
    else document.documentElement.style.removeProperty("--app-ui");
    if (store) {
      try { localStorage.setItem(APP_THEME_KEY, id); } catch (e) {}
      // Saved per user too, so a refresh (or the library page) gets it back.
      try {
        fetch("/api/ui", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ section: "reader", state: readerUiState() }),
        }).catch(() => {});
      } catch (e) {}
    }
    const grid = $("appthemegrid");
    if (grid) {
      grid.querySelectorAll("[data-apptheme]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.apptheme === id)));
    }
  }
  function applyAppThemeFromStore() {
    let t = "";
    try { t = localStorage.getItem(APP_THEME_KEY) || ""; } catch (e) {}
    applyAppTheme(t || "light");
  }

  // The saved per-user state is authoritative when it has a theme; localStorage
  // is only the instant paint while this request is still in flight.
  async function loadSavedAppTheme() {
    try {
      const d = await fetch("/api/ui").then((r) => r.json());
      const saved = d.state || {};
      // The library's own themes arrive with the shared state, so the reader
      // can show and use them under Custom.
      const lib = saved.library;
      if (lib && Array.isArray(lib.customThemes)) {
        try {
          localStorage.setItem(CUSTOM_APP_KEY, JSON.stringify(lib.customThemes));
        } catch (e) {}
        adoptCustomAppThemes();
      }
      const id = (saved.reader && saved.reader.theme) || "";
      // Store it: applyPrefs() re-reads the browser copy later on.
      if (id && APP_THEMES[id]) applyAppTheme(id, true);
      // Reader themes saved for this user come back when this browser has
      // none of its own yet.
      const mine = saved.reader && saved.reader.customThemes;
      if (Array.isArray(mine) && mine.length && !rthemes().length) {
        persistRThemes(mine);
      }
      const prof = saved.reader && saved.reader.profiles;
      if (Array.isArray(prof) && prof.length && !profiles().length) {
        persistProfiles(prof.map(cleanProfile).filter(Boolean));
      }
    } catch (e) { /* the stored local choice stays */ }
  }
  /* ------------------------ reader custom themes --------------------- */
  // The reading page has its own colours: the sheet (paper and ink) and the
  // chrome around it. A reader theme sets both, and it is saved apart from the
  // library's themes, so the two pages keep their own look.
  const RTHEMES_KEY = "crawlerReaderCustomThemes";
  const RTHEME_DRAFT = "__rtdraft";
  const RTHEME_TOKENS = {
    paper: "--paper", ink: "--ink",
    "head-bg": "--app-head-bg", "head-text": "--app-head-text",
    "head-dim": "--app-head-dim",
    "side-bg": "--r-side-bg", "side-text": "--r-side-text",
    "side-dim": "--r-side-dim",
    "foot-bg": "--r-foot-bg", "foot-dim": "--r-foot-dim",
    "btn-bg": "--app-btn-bg", "btn-ink": "--app-btn-ink",
    line: "--app-line",
    accent: "--app-accent", link: "--app-link",
  };
  const RTHEME_SECTIONS = [
    { title: "Reading page", note: "the sheet the book text sits on",
      fields: [["paper", "Background"], ["ink", "Text"]] },
    { title: "Top bar",
      fields: [["head-bg", "Background"], ["head-text", "Text"],
               ["head-dim", "Muted text"]] },
    { title: "Side panel",
      fields: [["side-bg", "Background"], ["side-text", "Text"],
               ["side-dim", "Muted text"]] },
    { title: "Status bar",
      fields: [["foot-bg", "Background"], ["foot-dim", "Muted text"]] },
    { title: "Buttons and borders",
      fields: [["btn-bg", "Button"], ["btn-ink", "Button text"],
               ["line", "Borders"]] },
    { title: "Highlight and links",
      fields: [["accent", "Highlight"], ["link", "Links"]] },
  ];
  const RTHEME_FIELDS = RTHEME_SECTIONS
    .reduce((all, sec) => all.concat(sec.fields), []);
  let rthemeEdit = null;
  let rthemeOriginal = "";
  let rthemeBase = {};
  const RTHEME_PRESETS = {
    "AMOLED": {
      paper: "#000000", ink: "#e6e6e6",
      "head-bg": "#0a0a0a", "head-text": "#ffffff", "head-dim": "#a0a0a0",
      "side-bg": "#0a0a0a", "side-text": "#e6e6e6", "side-dim": "#a0a0a0",
      "foot-bg": "#0a0a0a", "foot-dim": "#a0a0a0",
      "btn-bg": "#ffffff", "btn-ink": "#000000",
      line: "#2a2a2a", accent: "#ff9900", link: "#5ab0ff"
    },
    "Sepia": {
      paper: "#f4ecd8", ink: "#3b2f2f",
      "head-bg": "#3b2f2f", "head-text": "#f4ecd8", "head-dim": "#c9b89a",
      "side-bg": "#efe3c8", "side-text": "#3b2f2f", "side-dim": "#7a6a55",
      "foot-bg": "#efe3c8", "foot-dim": "#7a6a55",
      "btn-bg": "#8b6f47", "btn-ink": "#f4ecd8",
      line: "#c9b89a", accent: "#8b4513", link: "#5a3e2b"
    },
    "Forest": {
      paper: "#e8f0e8", ink: "#1f3320",
      "head-bg": "#2d4a2e", "head-text": "#e8f0e8", "head-dim": "#a3c1a4",
      "side-bg": "#dde9dd", "side-text": "#1f3320", "side-dim": "#5a7a5b",
      "foot-bg": "#dde9dd", "foot-dim": "#5a7a5b",
      "btn-bg": "#3a6b3c", "btn-ink": "#ffffff",
      line: "#a3c1a4", accent: "#2e7d32", link: "#1b5e20"
    },
    "Ocean": {
      paper: "#e8f1f8", ink: "#1a2b3c",
      "head-bg": "#1a3a5c", "head-text": "#e8f1f8", "head-dim": "#9bb6d4",
      "side-bg": "#dde8f3", "side-text": "#1a2b3c", "side-dim": "#5a7a9e",
      "foot-bg": "#dde8f3", "foot-dim": "#5a7a9e",
      "btn-bg": "#2a6fa8", "btn-ink": "#ffffff",
      line: "#9bb6d4", accent: "#1976d2", link: "#0d47a1"
    },
    "Sunset": {
      paper: "#fdf0e6", ink: "#3a2418",
      "head-bg": "#7a3b1e", "head-text": "#fdf0e6", "head-dim": "#e0a07a",
      "side-bg": "#f7e3d3", "side-text": "#3a2418", "side-dim": "#8a5a3a",
      "foot-bg": "#f7e3d3", "foot-dim": "#8a5a3a",
      "btn-bg": "#d96a2b", "btn-ink": "#ffffff",
      line: "#e0a07a", accent: "#e65100", link: "#bf360c"
    },
    "Nord": {
      paper: "#eceff4", ink: "#2e3440",
      "head-bg": "#2e3440", "head-text": "#eceff4", "head-dim": "#d8dee9",
      "side-bg": "#e5e9f0", "side-text": "#2e3440", "side-dim": "#4c566a",
      "foot-bg": "#e5e9f0", "foot-dim": "#4c566a",
      "btn-bg": "#5e81ac", "btn-ink": "#eceff4",
      line: "#d8dee9", accent: "#88c0d0", link: "#5e81ac"
    }
  };

  function rClean(v) {
    v = String(v == null ? "" : v).trim();
    return /[;{}]/.test(v) ? "" : v.slice(0, 80);
  }
  function rHex(v) {
    v = String(v || "").trim();
    if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(v)) {
      return "#" + v.slice(1).split("").map((c) => c + c).join("").toLowerCase();
    }
    return "";
  }
  function cleanRTheme(raw) {
    if (!raw || typeof raw !== "object") return null;
    const id = String(raw.id || "");
    if (!/^custom-[a-z0-9-]{1,60}$/.test(id)) return null;
    const vars = {};
    Object.entries(raw.vars || {}).forEach(([k, v]) => {
      if (!RTHEME_TOKENS[k]) return;
      const val = rClean(v);
      if (val) vars[k] = val;
    });
    const name = String(raw.name || "").trim().slice(0, 60) || "My reader theme";
    return { id, name, vars };
  }
  function rthemes() {
    try {
      const list = JSON.parse(localStorage.getItem(RTHEMES_KEY) || "[]");
      return Array.isArray(list) ? list.map(cleanRTheme).filter(Boolean) : [];
    } catch (e) { return []; }
  }
  function rThemeById(id) { return rthemes().find((t) => t.id === id) || null; }
  function rthemeCss(vars) {
    return Object.keys(RTHEME_TOKENS)
      .filter((k) => rClean(vars[k]))
      .map((k) => RTHEME_TOKENS[k] + ":" + rClean(vars[k])).join(";");
  }
  function installRThemeCss() {
    let st = document.getElementById("rthemeCss");
    if (!st) {
      st = document.createElement("style");
      st.id = "rthemeCss";
      document.head.appendChild(st);
    }
    st.textContent = rthemes().map((t) =>
      `html[data-rtheme="${t.id}"][data-rtheme]{${rthemeCss(t.vars)}}`).join("\n");
  }
  function readerUiState() {
    return { theme: document.documentElement.dataset.apptheme || "light",
             customThemes: rthemes(), profiles: profiles() };
  }
  function saveReaderUi() {
    try {
      fetch("/api/ui", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "reader", state: readerUiState() }),
      }).catch(() => {});
    } catch (e) {}
  }
  function persistRThemes(list) {
    try { localStorage.setItem(RTHEMES_KEY, JSON.stringify(list || [])); } catch (e) {}
    installRThemeCss();
    syncRThemeSelect();
    saveReaderUi();
  }
  function syncRThemeSelect() {
    const sel = $("rthemesel");
    if (!sel) return;
    const want = prefs().rtheme || "";
    sel.textContent = "";
    sel.appendChild(mk("option", { value: "",
      textContent: "None (app theme colours)" }));
    rthemes().forEach((t) =>
      sel.appendChild(mk("option", { value: t.id, textContent: t.name })));
    sel.value = rThemeById(want) ? want : "";
  }
  function cssNow(name, fallback) {
    const v = getComputedStyle(document.documentElement)
      .getPropertyValue(name).trim();
    return rHex(v) || rHex(fallback);
  }
  function rthemeMakerVars() {
    const vars = { ...rthemeBase };
    RTHEME_FIELDS.forEach(([k]) => {
      const inp = $("rtcol-" + k);
      if (inp && inp.value) vars[k] = inp.value;
    });
    return vars;
  }
  // Contrast safety for a reader theme: the pairs the page really puts
  // together are measured with WCAG 2.1 ratios. The maker shows a live report
  // and asks before saving a theme with low-contrast text.
  const RTHEME_CONTRAST_PAIRS = [
    ["paper", "ink", "Reading text"],
    ["head-bg", "head-text", "Top bar text"],
    ["head-bg", "head-dim", "Top bar muted text"],
    ["side-bg", "side-text", "Side panel text"],
    ["side-bg", "side-dim", "Side panel muted text"],
    ["foot-bg", "foot-dim", "Status bar text"],
    ["btn-bg", "btn-ink", "Button text"],
    ["paper", "link", "Links on the page"],
  ];
  function relLuminance(hex) {
    const h = rHex(hex);
    if (!h) return null;
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrastRatio(a, b) {
    const la = relLuminance(a), lb = relLuminance(b);
    if (la === null || lb === null) return null;
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  function rthemeContrastIssues(vars) {
    const low = [];
    RTHEME_CONTRAST_PAIRS.forEach(([fk, bk, label]) => {
      const ratio = contrastRatio(vars[fk], vars[bk]);
      if (ratio !== null && ratio < 4.5) {
        low.push({ label, ratio: Math.round(ratio * 10) / 10 });
      }
    });
    return low;
  }
  function paintContrastReport(vars) {
    const box = $("rtmcontrast");
    if (!box) return;
    const low = rthemeContrastIssues(vars);
    box.classList.toggle("ok", !low.length);
    box.classList.toggle("warn", !!low.length);
    if (!low.length) {
      box.innerHTML = "<b>Contrast check:</b> all text meets WCAG AA (4.5:1).";
    } else {
      box.innerHTML = "<b>Contrast check:</b> low contrast (below 4.5:1): " +
        low.map((x) => `${esc(x.label)} (${x.ratio}:1)`).join(", ") +
        ". Pick a lighter or darker colour to fix it.";
    }
  }
  function previewRTheme() {
    const vars = rthemeMakerVars();
    let st = document.getElementById("rthemeDraftCss");
    if (!st) {
      st = document.createElement("style");
      st.id = "rthemeDraftCss";
      document.head.appendChild(st);
    }
    st.textContent =
      `html[data-rtheme="${RTHEME_DRAFT}"][data-rtheme]{${rthemeCss(vars)}}`;
    document.documentElement.dataset.rtheme = RTHEME_DRAFT;
    paintContrastReport(vars);
  }
  function buildRThemeMaker() {
    if ($("rtmaker")) return;
    const wrap = mk("div", { id: "rtmaker", hidden: true });
    const card = mk("div", { className: "rtmcard" });
    const nameRow = mk("label", { className: "rtmname" });
    nameRow.append(mk("span", { textContent: "Theme name" }),
      mk("input", { id: "rtmname", type: "text", maxLength: 60,
        placeholder: "My reader theme" }));
    const cards = mk("div", { id: "rtmcolors", className: "rtmcolors" });
    RTHEME_SECTIONS.forEach((sec) => {
      const c = mk("div", { className: "tmsec" });
      c.appendChild(mk("h3", { textContent: sec.title }));
      if (sec.note) c.appendChild(mk("p", { className: "tmnote", textContent: sec.note }));
      sec.fields.forEach(([key, label]) => {
        const row = mk("label", { className: "tmcolor" });
        const inp = mk("input", { type: "color", id: "rtcol-" + key });
        inp.addEventListener("input", previewRTheme);
        row.append(inp, mk("span", { textContent: label }));
        c.appendChild(row);
      });
      cards.appendChild(c);
    });
    const foot = mk("div", { className: "rtmfoot" });
    const del = mk("button", { type: "button", className: "ghost", id: "rtmdelete",
      textContent: "Delete" });
    const cancel = mk("button", { type: "button", className: "ghost", id: "rtmcancel",
      textContent: "Cancel" });
    const save = mk("button", { type: "button", id: "rtmsave",
      textContent: "Save theme" });
    const exp = mk("button", { type: "button", className: "ghost", id: "rtmexport",
      textContent: "Export .mrthemes" });
    foot.append(del, exp, mk("span", { className: "rtmgrow" }), cancel, save);
    const presetRow = mk("div", { className: "rtmpresets" });
    presetRow.appendChild(mk("span", { className: "rtmpresetlabel",
      textContent: "Quick presets" }));
    Object.keys(RTHEME_PRESETS).forEach((name) => {
      const b = mk("button", { type: "button", className: "ghost rtmpreset",
        textContent: name });
      b.addEventListener("click", () => applyRThemePreset(name));
      presetRow.appendChild(b);
    });
    const contrastBox = mk("div", { id: "rtmcontrast", className: "rtmcontrast",
      "aria-live": "polite" });
    card.append(mk("h2", { textContent: "Reader theme" }),
      mk("p", { className: "rtmnote", textContent: "Each card is one part of " +
        "the reading page. Pick its colours, then save it under My themes." }),
      nameRow, presetRow, cards, contrastBox, foot);
    wrap.appendChild(card);
    wrap.addEventListener("click", (e) => { if (e.target === wrap) closeRThemeMaker(true); });
    del.addEventListener("click", deleteRTheme);
    exp.addEventListener("click", exportRTheme);
    cancel.addEventListener("click", () => closeRThemeMaker(true));
    save.addEventListener("click", saveRTheme);
    document.body.appendChild(wrap);
  }
  function openRThemeMaker() {
    buildRThemeMaker();
    const cur = document.documentElement.dataset.rtheme || "";
    rthemeOriginal = cur === RTHEME_DRAFT ? "" : cur;
    const edit = rThemeById(rthemeOriginal);
    rthemeEdit = edit ? edit.id : null;
    if (edit) {
      rthemeBase = { ...edit.vars };
      $("rtmname").value = edit.name;
    } else {
      rthemeBase = {
        paper: cssNow("--paper", "#ffffff") || "#ffffff",
        ink: cssNow("--ink", "#1a1a1a") || "#1a1a1a",
        "head-bg": cssNow("--app-head-bg", "#131921") || "#131921",
        "head-text": cssNow("--app-head-text", "#ffffff") || "#ffffff",
        "head-dim": cssNow("--app-head-dim", "#c6cbd1") || "#c6cbd1",
        "side-bg": cssNow("--r-side-bg") || cssNow("--app-panel", "#ffffff") || "#ffffff",
        "side-text": cssNow("--r-side-text") || cssNow("--app-text", "#111111") || "#111111",
        "side-dim": cssNow("--r-side-dim") || cssNow("--app-muted", "#565959") || "#565959",
        "foot-bg": cssNow("--r-foot-bg") || cssNow("--app-panel", "#ffffff") || "#ffffff",
        "foot-dim": cssNow("--r-foot-dim") || cssNow("--app-dim", "#767676") || "#767676",
        "btn-bg": cssNow("--app-btn-bg", "#ffd814") || "#ffd814",
        "btn-ink": cssNow("--app-btn-ink", "#111111") || "#111111",
        line: cssNow("--app-line", "#d5d9d9") || "#d5d9d9",
        accent: cssNow("--app-accent", "#ff9900") || "#ff9900",
        link: cssNow("--app-link", "#007185") || "#007185",
      };
      $("rtmname").value = "My reader theme";
    }
    RTHEME_FIELDS.forEach(([k]) => {
      const inp = $("rtcol-" + k);
      if (inp) inp.value = rHex(rthemeBase[k]) || "#000000";
    });
    $("rtmdelete").hidden = !rthemeEdit;
    $("rtmaker").hidden = false;
    previewRTheme();
    setTimeout(() => $("rtmname").focus(), 0);
  }
  function applyRThemePreset(name) {
    const preset = RTHEME_PRESETS[name];
    if (!preset) return;
    rthemeBase = { ...preset };
    RTHEME_FIELDS.forEach(([k]) => {
      const inp = $("rtcol-" + k);
      if (inp) inp.value = rHex(rthemeBase[k]) || "#000000";
    });
    const nm = $("rtmname");
    if (nm && (!nm.value || nm.value === "My reader theme"))
      nm.value = name;
    previewRTheme();
    toast("Preset applied: " + name + ". Save to keep it.");
  }
  function closeRThemeMaker(restore) {
    const box = $("rtmaker");
    if (box) box.hidden = true;
    const st = document.getElementById("rthemeDraftCss");
    if (st) st.textContent = "";
    if (restore) document.documentElement.dataset.rtheme = rthemeOriginal || "";
    rthemeEdit = null;
  }
  function saveRTheme() {
    const name = ($("rtmname").value || "").trim();
    if (!name) {
      toast("Give the theme a name first.");
      $("rtmname").focus();
      return;
    }
    const low = rthemeContrastIssues(rthemeMakerVars());
    if (low.length && !confirm("This theme has low-contrast text: " +
        low.map((x) => x.label + " (" + x.ratio + ":1)").join(", ") +
        ". Save it anyway?")) return;
    const list = rthemes();
    let id = rthemeEdit;
    if (!id) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "").slice(0, 24) || "theme";
      id = "custom-" + slug;
      let n = 1;
      while (list.some((t) => t.id === id)) id = "custom-" + slug + "-" + (++n);
    }
    const next = list.filter((t) => t.id !== id);
    next.push({ id, name, vars: rthemeMakerVars() });
    persistRThemes(next);
    const p = prefs();
    p.rtheme = id;
    savePrefs(p);
    applyPrefs();
    closeRThemeMaker(false);
    toast("Saved reader theme: " + name);
  }
  async function exportRTheme() {
    const vars = rthemeMakerVars();
    const name = ($("rtmname").value || "").trim() || "Calibre Crawler Theme";
    const p = prefs();
    const align = String(p.align || "").toLowerCase();
    const payload = {
      name, paper: vars.paper, ink: vars.ink,
      size: Number(p.size) || 19,
      lineSpace: Math.max(0, Math.min(20,
        Math.round(((Number(p.lh) || 1.6) - 1) * 10))),
      paragraphSpace: Math.max(0, Math.min(40,
        Math.round((Number(p.ps) || 0.8) * 10))),
      padx: Math.max(0, Math.min(300, Math.round((Number(p.padx) || 0) / 2))),
      pady: Math.max(0, Math.min(300, Math.round((Number(p.pady) || 0) / 2))),
      justified: /just|both/.test(align),
      bold: String(p.fw || "").toLowerCase() === "bold" || Number(p.fw) >= 600,
      italic: false, underline: false,
      antialias: p.antialias !== false, fontName: "",
    };
    try {
      const res = await fetch("/api/reader/theme-export", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("server refused");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = (name.replace(/[^\w .-]+/g, "_") || "theme") + ".mrthemes";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast("Theme exported for Moon+ Reader");
    } catch (e) {
      toast("Could not export the theme");
    }
  }
  function deleteRTheme() {
    if (!rthemeEdit) return;
    if (!confirm("Delete this saved reader theme?")) return;
    persistRThemes(rthemes().filter((t) => t.id !== rthemeEdit));
    const p = prefs();
    if (p.rtheme === rthemeEdit) { p.rtheme = ""; savePrefs(p); }
    closeRThemeMaker(false);
    applyPrefs();
    toast("Reader theme deleted");
  }

  const THEMES_KEY = "crawlerReaderThemes";
  function savedThemes() {
    try { return JSON.parse(localStorage.getItem(THEMES_KEY)) || []; } catch (e) { return []; }
  }
  function persistThemes(list) {
    try { localStorage.setItem(THEMES_KEY, JSON.stringify(list || [])); } catch (e) {}
  }

  function savePrefs(p) {
    try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch (e) {}
    scheduleBookPrefsSync(p);
    try { syncModeBadge(); } catch (e) {}
  }

  /* ------------------------------ profiles ----------------------------
     A profile is a named bundle of the reading preferences (look, text,
     layout, shortcuts), saved apart from the book so it can be switched
     from the header. Stored in localStorage and kept in /api/ui like the
     other reader-side settings. */
  const PROFILES_KEY = "crawlerProfiles";
  function cleanProfile(raw) {
    if (!raw || typeof raw !== "object") return null;
    const id = String(raw.id || "");
    if (!/^pf-[a-z0-9-]{1,60}$/.test(id)) return null;
    const name = String(raw.name || "").trim().slice(0, 60);
    if (!name) return null;
    const p = raw.prefs && typeof raw.prefs === "object" ? raw.prefs : {};
    const prefs = {};
    Object.keys(p).forEach((k) => {
      const v = p[k];
      const ok = typeof v === "string" || typeof v === "number" ||
        typeof v === "boolean" || (v && typeof v === "object");
      if (ok && k.length <= 40) prefs[k] = v;
    });
    return { id, name, prefs };
  }
  function profiles() {
    try {
      const list = JSON.parse(localStorage.getItem(PROFILES_KEY) || "[]");
      return Array.isArray(list) ? list.map(cleanProfile).filter(Boolean) : [];
    } catch (e) { return []; }
  }
  function persistProfiles(list) {
    try { localStorage.setItem(PROFILES_KEY, JSON.stringify(list || [])); } catch (e) {}
    saveReaderUi();
    renderProfiles();
  }
  function profileById(id) { return profiles().find((x) => x.id === id) || null; }
  function renderProfiles() {
    const box = $("profilepanel");
    if (!box) return;
    box.textContent = "";
    box.appendChild(mk("div", { className: "pftitle", textContent: "Profiles" }));
    const list = profiles();
    if (!list.length) {
      box.appendChild(mk("div", { className: "pfempty",
        textContent: "No profiles yet. Save the current settings as one below." }));
    } else {
      list.forEach((pf) => {
        const row = mk("div", { className: "pfrow" });
        row.append(mk("span", { className: "pfname", textContent: pf.name,
          title: pf.name }));
        const apply = mk("button", { type: "button", textContent: "Apply",
          title: "Switch to this profile" });
        apply.addEventListener("click", () => applyProfile(pf.id));
        const del = mk("button", { type: "button", textContent: "Delete",
          title: "Delete this profile" });
        del.addEventListener("click", () => deleteProfile(pf.id));
        row.append(apply, del);
        box.appendChild(row);
      });
    }
    const form = mk("div", { className: "pfnew" });
    const inp = mk("input", { type: "text", id: "profilename",
      maxLength: 60, placeholder: "Profile name", autocomplete: "off",
      "aria-label": "New profile name" });
    const save = mk("button", { type: "button", textContent: "Save current" });
    const doSave = () => {
      const name = String(inp.value || "").trim();
      if (!name) { inp.focus(); return; }
      const list2 = profiles();
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "").slice(0, 24) || "profile";
      let id = "pf-" + slug;
      let n = 1;
      while (list2.some((x) => x.id === id)) id = "pf-" + slug + "-" + (++n);
      list2.push({ id, name, prefs: prefs() });
      persistProfiles(list2);
      toast("Profile saved: " + name);
    };
    save.addEventListener("click", doSave);
    inp.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      doSave();
    });
    form.append(inp, save);
    box.appendChild(form);
  }
  function applyProfile(id) {
    const pf = profileById(id);
    if (!pf) return;
    const merged = Object.assign({}, prefs(), pf.prefs);
    savePrefs(merged);
    applyPrefs();
    toast("Profile: " + pf.name);
    const box = $("profilepanel");
    if (box) box.hidden = true;
    const btn = $("profilebtn");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }
  function deleteProfile(id) {
    const pf = profileById(id);
    if (!pf) return;
    if (!confirm("Delete the profile \"" + pf.name + "\"?")) return;
    persistProfiles(profiles().filter((x) => x.id !== id));
    toast("Profile deleted");
  }
  let _prefsSyncTimer = 0;
  let bookPrefsReady = false;
  function scheduleBookPrefsSync(p) {
    // Before the manifest arrives the browser copy is global; writing it now
    // would overwrite this book's saved settings with another book's look.
    if (!KEY || !bookPrefsReady) return;
    clearTimeout(_prefsSyncTimer);
    _prefsSyncTimer = setTimeout(() => {
      if (!p || !Object.keys(p).length) return;
      api("/api/reader/prefs", { key: KEY, prefs: p }).catch(() => {});
    }, 600);
  }

  /* ------------------------------ reading font ----------------------- */
  // Everything the Font menu offers. "book" hands the typography back to the
  // book itself - the face its own CSS asks for, or the browser default when
  // it asks for none - and every other entry overrides it. The first block of
  // these ships in vendor/, so they render on any computer; Bookerly, Calibre
  // and Minion are proprietary, so those stacks use an installed copy and fall
  // back to the closest bundled face.
  const FONTS = [
    { id: "book", label: "Book's own font", stack: "inherit" },
    { id: "literata", label: "Literata",
      stack: "Literata, Georgia, serif" },
    { id: "bookerly", label: "Bookerly",
      stack: "Bookerly, Literata, Georgia, serif" },
    { id: "merriweather", label: "Merriweather",
      stack: "Merriweather, Georgia, serif" },
    { id: "garamond", label: "Garamond",
      stack: "Garamond, 'EB Garamond', 'Adobe Garamond Pro', Georgia, serif" },
    { id: "caslon", label: "Libre Caslon Text",
      stack: "'Libre Caslon Text', 'Adobe Caslon Pro', Georgia, serif" },
    { id: "minion", label: "Minion",
      stack: "'Minion Pro', Minion, 'Palatino Linotype', Georgia, serif" },
    { id: "source-serif", label: "Source Serif",
      stack: "'Source Serif 4', 'Source Serif Pro', Georgia, serif" },
    { id: "noto-serif", label: "Noto Serif",
      stack: "'Noto Serif', Georgia, serif" },
    { id: "cormorant", label: "Cormorant",
      stack: "'Cormorant Garamond', Cormorant, Garamond, serif" },
    { id: "spectral", label: "Spectral",
      stack: "Spectral, Georgia, serif" },
    { id: "newsreader", label: "Newsreader",
      stack: "Newsreader, Georgia, serif" },
    { id: "libre-baskerville", label: "Libre Baskerville",
      stack: "'Libre Baskerville', Georgia, serif" },
    { id: "instrument", label: "Instrument Serif",
      stack: "'Instrument Serif', Georgia, serif" },
    { id: "georgia", label: "Georgia",
      stack: "Georgia, 'Iowan Old Style', serif" },
    { id: "palatino", label: "Palatino",
      stack: "'Palatino Linotype', 'Book Antiqua', Palatino, serif" },
    { id: "roboto", label: "Roboto",
      stack: "Roboto, 'Segoe UI', Arial, sans-serif" },
    { id: "noto-sans", label: "Noto Sans",
      stack: "'Noto Sans', 'Segoe UI', Arial, sans-serif" },
    { id: "inter", label: "Inter",
      stack: "Inter, 'Segoe UI', Arial, sans-serif" },
    { id: "poppins", label: "Poppins",
      stack: "Poppins, 'Segoe UI', Arial, sans-serif" },
    { id: "ubuntu", label: "Ubuntu",
      stack: "Ubuntu, 'Trebuchet MS', Arial, sans-serif" },
    { id: "calibre", label: "Calibre",
      stack: "Calibre, 'Segoe UI', Arial, sans-serif" },
    { id: "montserrat", label: "Montserrat",
      stack: "Montserrat, 'Segoe UI', Arial, sans-serif" },
    { id: "source-mono", label: "Source Mono",
      stack: "'Source Code Pro', Consolas, monospace" },
    { id: "plex-mono", label: "IBM Plex Mono",
      stack: "'IBM Plex Mono', Consolas, monospace" },
    { id: "space-mono", label: "Space Mono",
      stack: "'Space Mono', Consolas, monospace" },
    { id: "jetbrains-mono", label: "JetBrains Mono",
      stack: "'JetBrains Mono', Consolas, monospace" },
        { id: "courier", label: "Courier Prime",
      stack: "'Courier Prime', 'Courier New', monospace" },
    { id: "opendyslexic", label: "OpenDyslexic (accessibility)",
      stack: "'OpenDyslexic', sans-serif" },
    { id: "atkinson", label: "Atkinson Hyperlegible (accessibility)",
      stack: "'Atkinson Hyperlegible', sans-serif" },
    { id: "accessible-dfa", label: "AccessibleDfA (accessibility)",
      stack: "'AccessibleDfA', sans-serif" },
    { id: "ia-writer-duo", label: "iA Writer Duo (accessibility)",
      stack: "'iA Writer Duo', 'iA Writer Duospace', monospace" },
    { id: "lexend", label: "Lexend (accessibility)",
      stack: "'Lexend', sans-serif" },
  ];
  // Readers saved before the menu existed chose serif or sans.
  const FONT_ALIAS = { serif: "georgia", sans: "inter" };
     const FONT_DEFAULT = "book";

  /* Imported fonts from js/user-fonts.js. Their ids start with "user-". */
  function userFont(id) {
    if (!window.CCUserFonts || typeof id !== "string" || !id.startsWith("user-")) return null;
    return window.CCUserFonts.find(id);
  }
  function fontId(v) {
    if (typeof v === "string" && FONTS.some((f) => f.id === v)) return v;
    if (userFont(v)) return v;
    if (FONT_ALIAS[v]) return FONT_ALIAS[v];
    return FONT_DEFAULT;
  }
  function fontStack(id) {
    if (userFont(id)) return window.CCUserFonts.stack(id, "Georgia, serif");
    const f = FONTS.find((x) => x.id === id) || FONTS[0];
    return f.stack;
  }
  function buildFontSelect() {
    const sel = $("face");
    if (!sel) return;
    const prev = sel.value;
    sel.textContent = "";
    FONTS.forEach((f) => {
      const o = document.createElement("option");
      o.value = f.id;
      o.textContent = f.label;
      sel.append(o);
    });
    if (window.CCUserFonts) {
      window.CCUserFonts.list().forEach((f) => {
        const o = document.createElement("option");
        o.value = f.id;
        o.textContent = f.name + " (imported)";
        sel.append(o);
      });
    }
    if (prev) sel.value = prev;
  }
  buildFontSelect();

  function refreshFontTools() {
    const sel = $("fontremove");
    if (!sel) return;
    const prev = sel.value;
    const lib = window.CCUserFonts ? window.CCUserFonts.list() : [];
    sel.textContent = "";
    const none = document.createElement("option");
    none.value = "";
    none.textContent = lib.length ? "Pick a font" : "No imported fonts";
    sel.append(none);
    lib.forEach((f) => {
      const o = document.createElement("option");
      o.value = f.id;
      o.textContent = f.name;
      sel.append(o);
    });
    sel.value = lib.some((f) => f.id === prev) ? prev : "";
    sel.disabled = !lib.length;
    const btn = $("fontremovebtn");
    if (btn) btn.disabled = !lib.length;
  }

  function fontToolsRow() {
    const row = mk("div", { className: "setrow" });
    row.append(mk("span", { textContent: "Your fonts" }));
    const box = mk("span", { className: "fonttools" });
    const file = mk("input", { type: "file", id: "fontfile", hidden: true,
      multiple: true,
      accept: ".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2" });
    const imp = mk("button", { type: "button", id: "fontimport",
      textContent: "Import…",
      title: "Import a font file from this computer (TTF, OTF, WOFF or WOFF2)" });
    const sel = mk("select", { id: "fontremove",
      title: "An imported font to remove" });
    const rem = mk("button", { type: "button", id: "fontremovebtn",
      textContent: "Remove", title: "Remove the chosen imported font" });
    box.append(sel, rem, imp, file);
    row.append(box);
    imp.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      if (!window.CCUserFonts) return;
      const res = await window.CCUserFonts.addFiles(file.files);
      file.value = "";
      if (res.added.length) {
        const last = res.added[res.added.length - 1];
        const p = prefs();
        p.font = last.id;
        delete p.face;
        savePrefs(p);
        applyPrefs();
        toast("Imported " + (res.added.length === 1
          ? last.name : res.added.length + " fonts") + ".");
      }
      if (res.errors.length) toast(res.errors[0]);
    });
    rem.addEventListener("click", async () => {
      const id = sel.value;
      if (!id || !window.CCUserFonts) return;
      const name = (window.CCUserFonts.find(id) || {}).name || "Font";
      await window.CCUserFonts.remove(id);
      const p = prefs();
      if (p.font === id) {
        p.font = FONT_DEFAULT;
        delete p.face;
        savePrefs(p);
      }
      applyPrefs();
      toast("Removed " + name + ".");
    });
    refreshFontTools();
    return row;
  }

  if (window.CCUserFonts) {
    window.CCUserFonts.ready.then(() => {
      buildFontSelect();
      refreshFontTools();
      applyPrefs();
    });
    window.addEventListener("ccuserfonts", () => {
      buildFontSelect();
      refreshFontTools();
      applyPrefs();
    });
  }

  // Page background: a texture (a light CSS pattern) or an image the reader
  // uploads, plus an overlay colour with its own transparency. The tint sits
  // under the text and blends into the image, so the words stay legible.
  const TEXTURES = {
    paper: "repeating-linear-gradient(0deg, rgba(0,0,0,.035) 0 1px, transparent 1px 3px)," +
      "repeating-linear-gradient(90deg, rgba(0,0,0,.02) 0 1px, transparent 1px 3px)",
    linen: "repeating-linear-gradient(45deg, rgba(0,0,0,.045) 0 2px, transparent 2px 4px)," +
      "repeating-linear-gradient(-45deg, rgba(0,0,0,.045) 0 2px, transparent 2px 4px)",
    grain: "radial-gradient(rgba(0,0,0,.05) 1px, transparent 1px)",
    leather: "radial-gradient(circle at 30% 20%, rgba(255,255,255,.06), transparent 60%)," +
      "repeating-radial-gradient(circle at 70% 60%, rgba(0,0,0,.05) 0 2px, transparent 2px 6px)",
    fiber: "repeating-linear-gradient(115deg, rgba(0,0,0,.03) 0 1px, transparent 1px 5px)",
  };
  function pageBgRgb() {
    // The texture fades toward the reading page, not the chrome, so a page
    // colour chosen under Page colours still shows through the texture.
    const cs = getComputedStyle(document.documentElement);
    const v = (cs.getPropertyValue("--paper") || cs.getPropertyValue("--bg")).trim();
    const m = /^#([0-9a-f]{6})$/i.exec(v);
    if (!m) return [255, 255, 255];
    return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16),
            parseInt(m[1].slice(4, 6), 16)];
  }
  // Paint only the overlay tint. The colour input fires continuously while the
  // system picker is open, and a full applyPrefs() (layout, panels, side bar,
  // texture) on every event made the picker crawl.
  function paintOverlayTint(p) {
    const op = Math.min(100, Math.max(0, Number(p.overlayOpacity) || 0));
    const hex = p.overlayColor;
    const tint = $("textint");
    if (!tint) return;
    if (hex && /^#[0-9a-f]{6}$/i.test(hex) && op > 0) {
      tint.style.background = hex;
      tint.style.opacity = String(op / 100);
      tint.style.mixBlendMode = p.overlayBlend || "overlay";
      tint.classList.add("on");
    } else {
      tint.classList.remove("on");
      tint.style.background = "";
      tint.style.opacity = "0";
    }
  }
  // The colour input and opacity slider are dragged, so keep their events
  // cheap: repaint the tint now, coalesce writes to storage until the drag
  // pauses. change (picker closed / slider released) flushes immediately.
  let overlayPending = null;
  let overlayTimer = 0;
  // Keep the three overlay values in memory while dragging: prefs() parses
  // the whole preference blob, which can include a large uploaded background
  // image data URL, and doing that on every colour tick was the slow part.
  let overlayState = null;
  function overlayLiveState() {
    if (!overlayState) {
      const p = prefs();
      overlayState = { overlayColor: p.overlayColor,
        overlayOpacity: p.overlayOpacity, overlayBlend: p.overlayBlend };
    }
    return overlayState;
  }
  function queueOverlayPrefs(patch) {
    Object.assign(overlayLiveState(), patch);
    paintOverlayTint(overlayState);
    overlayPending = Object.assign(overlayPending || {}, patch);
    clearTimeout(overlayTimer);
    overlayTimer = setTimeout(flushOverlayPrefs, 300);
  }
  function flushOverlayPrefs() {
    clearTimeout(overlayTimer);
    overlayTimer = 0;
    if (!overlayPending) return;
    const patch = overlayPending;
    overlayPending = null;
    const q = prefs();
    Object.assign(q, patch);
    savePrefs(q);
  }

  // Page colours are an optional override on top of the theme and feel: an
  // empty value removes the inline property so the theme's own --paper/--ink
  // apply again.
  function applyPageColors(p) {
    const root = document.documentElement.style;
    const bg = isHex(p.pageBgColor) ? p.pageBgColor : "";
    const ink = isHex(p.pageTextColor) ? p.pageTextColor : "";
    if (bg) root.setProperty("--paper", bg); else root.removeProperty("--paper");
    if (ink) root.setProperty("--ink", ink); else root.removeProperty("--ink");
  }
  // The texture is painted on the reading pane, not on #page, so every page
  // of the book (and the gutters between two pages) shows it. Transparency
  // fades it toward the theme background, and the overlay tint sits on top.
  function applyThemeBackground(p) {
    overlayState = { overlayColor: p.overlayColor,
      overlayOpacity: p.overlayOpacity, overlayBlend: p.overlayBlend };
    const sc = $("scroller");
    if (!sc) return;
    const custom = p.bgTexture === "custom";
    const key = p.bgTexture && TEXTURES[p.bgTexture] ? p.bgTexture : "";
    const img = custom ? (p.bgImage || "") : "";
    const pattern = key ? TEXTURES[key] : "";
    let src = "";
    if (img) src = 'url("' + img.replace(/"/g, "%22") + '")';
    else if (pattern) src = pattern;
    const fade = Math.min(100, Math.max(0,
      p.bgOpacity === undefined ? 100 : Number(p.bgOpacity) || 0)) / 100;
    const layers = [];
    const [r, g, b] = pageBgRgb();
    if (src) {
      const a = 1 - fade;
      layers.push("linear-gradient(rgba(" + r + "," + g + "," + b + "," + a +
        "),rgba(" + r + "," + g + "," + b + "," + a + "))");
      layers.push(src);
      sc.style.backgroundImage = layers.join(", ");
      // An image is tiled at its own size, never stretched, so it covers
      // the whole pane seamlessly and every page shows the same pattern.
      sc.style.backgroundSize = (img || key !== "grain") ? "auto" : "4px 4px";
      sc.style.backgroundRepeat = "repeat";
      sc.style.backgroundPosition = "center";
      // Blend the texture with the page colour instead of covering it. The
      // first value belongs to the fade layer, the rest to the texture's own
      // gradients (extra values are ignored).
      const blend = p.bgBlend || "overlay";
      sc.style.backgroundBlendMode = ["normal", blend, blend, blend, blend, blend].join(", ");
    } else {
      sc.style.backgroundImage = "";
      sc.style.backgroundSize = "";
      sc.style.backgroundRepeat = "";
      sc.style.backgroundPosition = "";
      sc.style.backgroundBlendMode = "";
    }
    sc.classList.toggle("hastx", !!src);
    // Colour overlay: a tint laid over the whole pane, blended with the
    // CSS mix-blend-mode the reader picks (overlay by default).
    paintOverlayTint(p);
  }

  // The reader's own CSS for this book, added after the book's styles so it
  // can change the page view. It is saved per book with the other settings.
  let customCssEl = null;
  function applyCustomCss() {
    if (!customCssEl) {
      customCssEl = document.createElement("style");
      customCssEl.id = "customcssel";
      document.head.appendChild(customCssEl);
    }
    customCssEl.textContent = String(prefs().customCss || "");
  }

  // Dialogue highlight (item 52): quoted speech in the page text is wrapped
  // in a span.cc-dlg once per chapter, and the style sheet paints quotes and
  // italics from html[data-dlg]. The words do not change, so selection,
  // lookup and read aloud keep working.
  const DLG_RE = /“[^”\n]{2,600}”|«[^»\n]{2,600}»|"[^"\n]{2,600}"/g;
  function wrapDialogue(on) {
    if (!page) return;
    page.querySelectorAll("span.cc-dlg").forEach((sp) => {
      const par = sp.parentNode;
      if (!par) return;
      par.replaceChild(document.createTextNode(sp.textContent), sp);
    });
    page.normalize();
    if (on) {
      const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT, null);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach((t) => {
        const text = t.nodeValue || "";
        if (text.indexOf("“") < 0 && text.indexOf("«") < 0 &&
            text.indexOf('"') < 0) return;
        const parent = t.parentElement;
        if (parent && parent.closest("script,style,svg,textarea,code,pre,.cc-dlg"))
          return;
        DLG_RE.lastIndex = 0;
        let m, last = 0, frag = null;
        while ((m = DLG_RE.exec(text))) {
          if (!frag) frag = document.createDocumentFragment();
          if (m.index > last) frag.append(text.slice(last, m.index));
          const sp = document.createElement("span");
          sp.className = "cc-dlg";
          sp.textContent = m[0];
          frag.append(sp);
          last = m.index + m[0].length;
        }
        if (!frag) return;
        if (last < text.length) frag.append(text.slice(last));
        if (t.parentNode) t.parentNode.replaceChild(frag, t);
      });
    }
    page.dataset.dlgWrapped = on ? "1" : "";
  }
  function applyDialogue(p) {
    const on = p.dialogue === true;
    const style = ["bg", "color", "bold"].includes(p.dialogueStyle)
      ? p.dialogueStyle : "bg";
    document.documentElement.dataset.dlg = on ? style : "";
    if (!page || page.classList.contains("empty")) return;
    const want = on ? "1" : "";
    if ((page.dataset.dlgWrapped || "") === want) return;
    try {
      wrapDialogue(on);
      if (st && st.annotations && st.annotations.length) applyHighlights();
    } catch (e) {}
  }

  function breezeTransformText(textNode, rare) {
    const text = textNode.data;
    // Words of 4+ letters. A capital first letter is allowed so that
    // sentence-start words are not missed. A word next to an apostrophe
    // (didn't, wasn't, rock'n'roll, O'Brien) is skipped, so a contraction
    // is never cut into a marked word part.
    const re = /(?<![A-Za-z'\u2018\u2019\u02bc\u2032\u00b4])([A-Za-z][a-z]{3,})(?![A-Za-z'\u2018\u2019\u02bc\u2032\u00b4])/g;
    let m, last = 0, changed = false;
    const frag = document.createDocumentFragment();
    const minLevel = breezeMinLevel();
    while ((m = re.exec(text)) !== null) {
      const word = m[1];
      const lower = word.toLowerCase();
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      // Try the word, then its base form. A word that is in no list is rare:
      // give it the top level and fetch a meaning when it is shown.
      // Skip common words entirely so only harder words get a hint.
      if (window.__BREEZE_COMMON && window.__BREEZE_COMMON.has(lower)) {
        frag.appendChild(document.createTextNode(m[0]));
        last = m.index + m[0].length;
        continue;
      }
      const info = lookupWord(lower) || [6, ""];
      if (info[0] < minLevel) {
        frag.appendChild(document.createTextNode(m[0]));
      } else {
        changed = true;
        const def = info[1] || "";
        if (!def) rare.add(lower);
        const span = document.createElement("span");
        span.className = "breeze-w";
        span.dataset.w = lower;
        span.textContent = word;
        span.title = def || "";
        span.dataset.state = def ? "ready" : "pending";
        frag.appendChild(span);
      }
      last = m.index + m[0].length;
    }
    if (!changed) return null;
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    return frag;
  }

  function applyBreeze() {
    if (!breezeOn() || !page) return;
    if (page.querySelector("span.breeze-w")) return; // already done
    const rare = new Set();
    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT, (n) => {
      const p = n.parentNode;
      if (!p) return NodeFilter.FILTER_REJECT;
      if (p.closest && p.closest("span.breeze-w")) return NodeFilter.FILTER_REJECT;
      const tag = (p.nodeName || "").toLowerCase();
      if (tag === "script" || tag === "style") return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) {
      const frag = breezeTransformText(n, rare);
      if (frag) n.parentNode.replaceChild(frag, n);
    }
    if (rare.size) fetchBreezeDefs([...rare]);
  }

  // Remove the hint spans but keep the text as it was. Used when the Breeze
  // level or toggle changes, so the page does not have to be loaded again.
  function unwrapBreeze() {
    if (!page) return;
    const spans = [...page.querySelectorAll("span.breeze-w")];
    const parents = new Set();
    spans.forEach((span) => {
      const parent = span.parentNode;
      if (!parent) return;
      while (span.firstChild) parent.insertBefore(span.firstChild, span);
      parent.removeChild(span);
      parents.add(parent);
    });
    parents.forEach((p) => { try { p.normalize(); } catch (e) {} });
  }

  // Update Breeze hints on the page that is already open. Keep the scroll
  // position exact: a level change must not reload the chapter or restore an
  // old saved place.
  function refreshBreeze() {
    if (!page || PDF) return;
    const top = scroller ? scroller.scrollTop : 0;
    const left = scroller ? scroller.scrollLeft : 0;
    unwrapBreeze();
    if (breezeOn()) applyBreeze();
    try { applyHighlights(true); } catch (e) {}
    if (scroller) scroller.scrollTo({ top, left, behavior: "instant" });
    updatePos();
    savePosition(true);
  }

  async function fetchBreezeDefs(words) {
    if (!words || !words.length || !breezeOn()) return;
    words = words.filter((w) => {
      const info = lookupWord(w);
      return !(info && info[1]);
    });
    if (!words.length) return;
    const chunkSize = 40;
    for (let i = 0; i < words.length; i += chunkSize) {
      if (!breezeOn()) return;
      const chunk = words.slice(i, i + chunkSize);
      try {
        const res = await fetch("/api/dict/batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ words: chunk }),
        });
        const data = await res.json().catch(() => ({}));
        const defs = (data && data.defs) || {};
        for (const w of chunk) {
          const def = defs[w];
          const short = def ? String(def).trim() : "";
          if (short) {
            const info = wordInfo(w);
            if (info) info[1] = short;
            else cefrWords[w] = [6, short];
          } else {
            // No definition: do not leave an underline with an empty tooltip.
            if (page) page.querySelectorAll('span.breeze-w[data-w="' + w + '"]')
              .forEach((span) => {
                const parent = span.parentNode;
                if (!parent) return;
                while (span.firstChild) parent.insertBefore(span.firstChild, span);
                parent.removeChild(span);
                try { parent.normalize(); } catch (e) {}
              });
          }
          document.querySelectorAll('span.breeze-w[data-w="' + w + '"]')
            .forEach((span) => {
              span.title = short || "";
              span.dataset.state = short ? "ready" : "none";
            });
        }
      } catch (e) {
        // Offline or failed: remove spans that still have no meaning.
        for (const w of chunk) {
          if (page) page.querySelectorAll('span.breeze-w[data-w="' + w + '"]')
            .forEach((span) => {
              const parent = span.parentNode;
              if (!parent) return;
              while (span.firstChild) parent.insertBefore(span.firstChild, span);
              parent.removeChild(span);
              try { parent.normalize(); } catch (e2) {}
            });
        }
      }
    }
  }

  function applyPrefs() {
    const p = prefs();
    const breezeSel = $("breezeLevel");
    if (breezeSel) breezeSel.value = breezeLevelName();
    try { syncBreezeScaleUI(); } catch (e) {}
    // Curl is written as an explicit choice, so "has the reader picked a turn
    // style?" is true and reduced motion no longer skips the flip by default.
         if (!("anim" in p)) { p.anim = "off"; savePrefs(p); }
    if (!("fw" in p)) { p.fw = "400"; savePrefs(p); }
    if (!("antialias" in p)) { p.antialias = true; savePrefs(p); }
    if (!("glyphs" in p)) { p.glyphs = false; savePrefs(p); }
    if (!("turnspeed" in p)) { p.turnspeed = "slow"; savePrefs(p); }
    if (!("fadedir" in p)) { p.fadedir = "side"; savePrefs(p); }
    const size = Math.min(32, Math.max(14, p.size || 19));
    const theme = ["light", "sepia", "dark"].includes(p.theme) ? p.theme : "light";
    const font = fontId(p.font || p.face);
    document.documentElement.dataset.theme = theme;
    applyAppThemeFromStore();
    // A saved reader theme adds its own colours over the base page theme.
    installRThemeCss();
    document.documentElement.dataset.rtheme =
      (p.rtheme && rThemeById(p.rtheme)) ? p.rtheme : "";
    document.documentElement.style.setProperty("--fs", size + "px");
    document.documentElement.style.setProperty("--reading-font", fontStack(font));
    // "book" hands the page back to the book's own typography: the override
    // is gated on this attribute, so set it to "book" for that choice and to
    // the chosen id otherwise (any value other than "book" enables it).
    document.documentElement.dataset.font = font;
    $("theme").value = theme;
    const rthemesel = $("rthemesel");
    if (rthemesel) rthemesel.value = document.documentElement.dataset.rtheme || "";
    $("face").value = font;
    const feel = ["classic", "play", "ibooks", "paper", "eink"].includes(p.feel)
      ? p.feel : "classic";
    // Older saves had the feel name but kept their old inline leading, which
    // made every feel look the same. Adopt the preset once.
    if (bookPrefsReady && p.feelApplied !== feel) {
      applyFeelPreset(p, feel);
      savePrefs(p);
    }
    document.documentElement.dataset.feel = feel;
    $("feel").value = feel;
    applyPageColors(p);
    const align = ["default", "left", "center", "justify", "right"].includes(p.align)
      ? p.align : "default";
    document.documentElement.dataset.align = align;
    // E-ink mode (item 59): one attribute turns off motion and swaps the
    // palette for black ink on white paper (see reader.html).
    document.documentElement.dataset.eink = p.eink === true ? "1" : "0";
    $("align").value = align;
    applyCols();
    document.documentElement.dataset.sidepos = p.sidePos === "right" ? "right" : "left";
    // The pin outranks the remembered "was it shown" flag: changing a colour,
    // the font or the theme must not close a panel the reader pinned open.
    if (!isPinned()) setSide(p.side !== false);
    applyPin();
    syncSideHover();
    applyLook(p);
    applyThemeBackground(p);
    applyWidth();
    applyCustomCss();
    applyDialogue(p);
    applySpritzStyle();
    syncSetPanel(p);
    if (window.__applyHeaderPin) window.__applyHeaderPin();
    if (window.__focusModeOn) {
      if (window.__clearFocusMarks) window.__clearFocusMarks();
      if (window.__updateFocusMarks) window.__updateFocusMarks();
    }
    const ub = window.__focusUnitBtn;
    if (ub) ub.textContent = "Unit: " + (prefs().focusUnit || "paragraph");
    // A setting changes the page's type, so the band that copies it has to
    // draw again. The text is cached, so this costs no network.
    if (window.__ptRefresh) window.__ptRefresh();
    if ($("scard") || $("vcard")) applyCardStyle();
    try { syncModeBadge(); } catch (e) {}
  }

  /* ------------------------------ look: spacing, light, fold --------- */
  const FOLDCOLORS = { red: "#C8452F", gold: "#C48A2E", teal: "#2F8A87",
                       plum: "#7B4B94" };
  const FOLD_DEFAULT = "#C8452F";
  function isHex(v) {
    return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
  }
  // A stored fold colour is a preset key or any #rrggbb from the picker.
  function foldColor(v) {
    if (isHex(v)) return v;
    return FOLDCOLORS[v] || FOLD_DEFAULT;
  }
  // A highlight wears a preset name or any #rrggbb. The presets are the same
  // four the selection bar shows, so the blink matches its dot.
  const HLCOLORS = { yellow: "#FFD84D", green: "#8FDD8F",
                     blue: "#8FC0F5", pink: "#F5A6C8" };
  function hlColor(v) {
    if (isHex(v)) return v;
    return HLCOLORS[v] || HLCOLORS.yellow;
  }
  const DEFAULT_SIZE = 19;
  // Every reading action is rebindable. `help` ships with both forms of `?`:
  // on most layouts it needs Shift, on some it does not.
  const DEFAULT_KEYS = {
    up: ["Shift+="], down: ["Shift+-"], theme: ["Shift+D"],
    auto: ["A"], listen: ["L"], side: ["S"], focus: ["F"],
    fold: ["B"], unit: ["U"], nextUnit: ["N"], prevUnit: ["P"],
    slow: ["["], fast: ["]"], ttsSlow: ["["], ttsFast: ["]"],
    help: ["?", "Shift+?"],
    hl: ["H"], note: ["Shift+N"], card: ["C"], define: ["D"],
  };

  // A shortcut can hold several combinations. Older builds stored one string,
  // so anything that is not an array is wrapped on the way out.
  function keyList(value) {
    if (Array.isArray(value)) return value.filter(Boolean);
    return value ? [value] : [];
  }

  function keyMap() {
    const saved = prefs().keys || {};
    const out = {};
    Object.keys(DEFAULT_KEYS).forEach((k) => {
      out[k] = saved[k] === undefined ? keyList(DEFAULT_KEYS[k])
                                      : keyList(saved[k]);
    });
    return out;
  }

  // Does this keydown match one of an action's saved combinations?
  function hit(action, e) {
    const list = keyMap()[action] || [];
    return list.length ? list.includes(keyCombo(e)) : false;
  }

  function cssVar(name, value) {
    if (value === undefined || value === null || value === "") {
      document.documentElement.style.removeProperty(name);
    } else {
      document.documentElement.style.setProperty(name, value);
    }
  }

  // ComfortLight PRO. Manual is the slider. Auto is the reader's older stepped
  // curve, restored as it was: gentle by day, warmer through the late afternoon
  // and early morning, candlelight from 7 pm to 7 am.
  function blueLevel(p) {
    if (p.blueauto) {
      const h = new Date().getHours();
      return h >= 19 || h < 7 ? 55 : h >= 16 || h < 9 ? 30 : 10;
    }
    return Math.min(100, Math.max(0, Number(p.blue) || 0));
  }
  function brightLevel(p) {
    const v = p.bright === undefined ? 100 : Number(p.bright);
    return Math.min(100, Math.max(20, Number.isFinite(v) ? v : 100));
  }
  // The header popover and the reading panel are two doors to the same prefs,
  // so whichever one changed, both show the same numbers.
  function syncLightPop(p) {
    const bright = brightLevel(p), warm = blueLevel(p);
    const b = $("pbright"), w = $("pwarmth"), auto = $("pauto");
    if (b && document.activeElement !== b) b.value = String(bright);
    if (w) {
      if (document.activeElement !== w) w.value = String(warm);
      w.disabled = !!p.blueauto;
      w.title = p.blueauto ? "Locked: the filter follows the time of day"
        : "Warm tint over the page, easier on the eyes at night";
    }
    if ($("pbrightval")) $("pbrightval").textContent = bright + "%";
    if ($("pwarmthval")) {
      $("pwarmthval").textContent = warm + "%" + (p.blueauto ? " auto" : "");
    }
    if (auto) auto.checked = !!p.blueauto;
  }

  function placeTints() {
    const sc = $("scroller");
    if (!sc) return;
    const r = sc.getBoundingClientRect();
    ["veil", "bluetint", "textint", "dimtint"].forEach((id) => {
      const el = $(id);
      if (!el) return;
      el.style.left = r.left + "px";
      el.style.top = r.top + "px";
      el.style.width = Math.max(0, r.width) + "px";
      el.style.height = Math.max(0, r.height) + "px";
    });
    placeGuides();
    placeRuler();
  }

  // Reading ruler (item 51): a clear band over the reading pane with the rest
  // dimmed. The band follows the pointer; height and colour come from prefs.
  let rulerY = null;
  function placeRuler() {
    const box = $("rulerbox"), band = $("rulerband"), sc = $("scroller");
    if (!box || !band || !sc) return;
    const p = prefs();
    const on = p.ruler === true;
    box.classList.toggle("on", on);
    if (!on) return;
    const r = sc.getBoundingClientRect();
    box.style.left = r.left + "px";
    box.style.top = r.top + "px";
    box.style.width = Math.max(0, r.width) + "px";
    box.style.height = Math.max(0, r.height) + "px";
    const h = Math.min(140, Math.max(24, Math.round(Number(p.rulerThickness) || 44)));
    const color = isHex(p.rulerColor) ? p.rulerColor : "#FF9900";
    band.style.height = h + "px";
    band.style.setProperty("--rulerc", color);
    const y = rulerY === null ? Math.round(r.height / 2 - h / 2)
      : Math.round(rulerY - h / 2);
    band.style.top = Math.max(0, Math.min(Math.max(0, r.height - h), y)) + "px";
  }
  document.addEventListener("mousemove", (e) => {
    const box = $("rulerbox"), sc = $("scroller");
    if (!box || !sc || !box.classList.contains("on")) return;
    const r = sc.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right ||
        e.clientY < r.top || e.clientY > r.bottom) return;
    rulerY = e.clientY - r.top;
    placeRuler();
  }, { passive: true });

  // The perception expander frames the text column with two vertical lines,
  // inset from the page edge so the eye keeps to a comfortable width.
  function placeGuides() {
    const g = $("guides");
    if (!g) return;
    const on = !!prefs().guideLines;
    g.hidden = !on;
    if (!on) return;
    const pdfview = $("pdfview");
    const target = (PDF && pdfview && !pdfview.hidden) ? pdfview : page;
    const sc = $("scroller");
    if (!target || !sc) return;
    const r = target.getBoundingClientRect();
    const sr = sc.getBoundingClientRect();
    const left = Math.max(sr.left, r.left);
    const right = Math.min(sr.right, r.right);
    const width = Math.max(0, right - left);
    if (width < 80) { g.hidden = true; return; }
    const inset = Math.round(width * (width > 900 ? 0.2 : 0.12));
    g.style.left = (left + inset) + "px";
    g.style.width = Math.max(0, width - inset * 2) + "px";
  }

  // In pages mode the columns live on the scroll box, so a fixed sheet width
  // becomes side padding there and the turn stays column-aligned.
  function applyWidth() {
    const p = prefs();
    const one = (Number(p.cols) || 1) === 1;
    // A4 is the default sheet, and a page width only describes a single page:
    // two or three abreast share the pane evenly.
    const width = !one ? "comfort"
      : p.width === "fill" ? "fill" : p.width === "comfort" ? "comfort" : "a4";
    cssVar("--measure", width === "a4" ? "794px"
      : width === "fill" ? "none" : "");
    const sc = $("scroller");
    if (sc) {
      // The shelf is not a sheet, so the A4 centring never insets it.
      const sheet = width === "a4" && page.classList.contains("spread") &&
        !page.classList.contains("empty");
      // The pane's width is only known after layout, so measure it on the
      // next frame; otherwise the first open shows no centring until a toggle
      // forces a re-measure.
      requestAnimationFrame(() => {
        const wide = sc.getBoundingClientRect().width;
        const side = sheet ? Math.max(26, Math.round((wide - 794) / 2)) : 0;
        sc.style.borderLeftWidth = side ? side + "px" : "";
        sc.style.borderRightWidth = side ? side + "px" : "";
        placeTints();
      });
    }
    const wsel = $("width");
    if (wsel) wsel.disabled = !one;
    const wrow = $("widthrow");
    if (wrow) wrow.classList.toggle("off", !one);
    placeTints();
  }

  // The side padding is the page's own margin and every paged layout takes
  // it, the open book included: the A4 sheet keeps it inside its 794 px, and
  // two or three pages abreast keep it as the book's own margin, 30 px by
  // default. It has nowhere to go on a continuous page, which owns the whole
  // pane and scrolls, so the slider reads 0 and is locked there alone.
  function sidePadLocked(p) {
    return (p.flow === "scroll" ? "scroll" : "pages") === "scroll";
  }

  // A feel is a reading preset, not just a palette: its leading, paragraph
  // spacing and measure have to reach the page too. The inline --lh/--ps
  // values otherwise beat the feel stylesheet.
  const FEEL_PRESETS = {
    classic: { lh: 1.78, ps: 1.0 },
    play: { lh: 1.95, ps: 1.15 },
    ibooks: { lh: 1.88, ps: 1.05 },
    paper: { lh: 1.88, ps: 1.1 },
    eink: { lh: 1.78, ps: 1.05 },
  };
  function applyFeelPreset(p, feel) {
    const preset = FEEL_PRESETS[feel] || FEEL_PRESETS.classic;
    p.feel = feel in FEEL_PRESETS ? feel : "classic";
    p.lh = preset.lh;
    p.ps = preset.ps;
    p.width = "comfort";
    p.feelApplied = p.feel;
  }
  function applyLook(p) {
    cssVar("--lh", p.lh ? String(p.lh) : "");
    cssVar("--ps", p.ps === undefined || p.ps === null ? "" : p.ps + "em");
    cssVar("--indent", p.indent ? p.indent + "em" : "");
    cssVar("--foldc", foldColor(p.foldcolor));
    // Pane padding: blank means the stylesheet's own comfortable default;
    // an explicit 0 is honoured, so the slider never lies.
    cssVar("--padx", sidePadLocked(p) ? "0px"
      : (p.padx === undefined ? "" : p.padx + "px"));
    cssVar("--pady", p.pady === undefined ? "" : p.pady + "px");
    cssVar("--padb", p.padb === undefined ? "" : p.padb + "px");
    // Auto mode owns the filter, so the strength slider is locked.
    document.documentElement.dataset.hyphen = p.hyphen ? "on" : "off";
    cssVar("--fw", (p.fw === "700" ? "700" : "400"));
    document.documentElement.dataset.antialias = p.antialias ? "on" : "off";
    document.documentElement.dataset.glyphs = p.glyphs ? "on" : "off";
    const lvl = blueLevel(p);
    const tint = $("bluetint");
    if (tint) {
      tint.classList.toggle("on", lvl > 0);
      tint.style.opacity = String(Math.round(lvl / 100 * 0.6 * 100) / 100);
    }
    // Brightness darkens the reading pane; 100% is the page as it is.
    const dim = $("dimtint");
    if (dim) {
      const bright = brightLevel(p);
      dim.style.opacity = String(Math.round((100 - bright) * 0.85) / 100);
    }
    syncLightPop(p);
    const veil = $("veil");
    if (veil) veil.classList.toggle("on",
      document.documentElement.dataset.theme === "sepia");
    placeTints();
    paintKeys();
    paintFold();
  }

  // One dropdown at a time: the settings, text and page layout panels all
  // open on the right edge, so opening one closes the others.
  function closeOtherPanels(keep) {
    [     ["#settings", "settings", "setbtn"],
     ["#profilewrap", "profilepanel", "profilebtn"],
     ["#themewrap", "themepanel", "themebtn"],
     ["#appthemewrap", "appthemepanel", "appthemebtn"],
     ["#textset", "textsetmenu", "textbtn"],
     ["#pageset", "pagesetmenu", "pagebtn"],
     ["#ttswrap", "ttsmenu", "listen"],
     ["#findwrap", "findpanel", "findbtn"],
     ["#lightwrap", "lightpop", "lightbtn"],
     ["#breezeset", "breezemenu", "breezeBtn"]].forEach(([wrap, menu, btn]) => {
      if (keep === wrap) return;
      const box = $(menu);
      if (box && !box.hidden) {
        box.hidden = true;
        $(btn).setAttribute("aria-expanded", "false");
      }
    });
  }

  function closeBreezePanel() {
    const box = $("breezemenu");
    if (!box || box.hidden) return;
    box.hidden = true;
    const btn = $("breezeBtn");
    if (btn) btn.setAttribute("aria-expanded", "false");
  }

  // Keep the Breeze panel on screen. On a narrow window its 340px width would
  // run past the left edge under the toolbar button, so pin it inside the
  // viewport and just below the header.
  function placeBreezeMenu() {
    const box = $("breezemenu");
    const btn = $("breezeBtn");
    if (!box || box.hidden || !btn) return;
    box.style.position = "";
    box.style.left = "";
    box.style.right = "";
    box.style.top = "";
    const vw = document.documentElement.clientWidth || window.innerWidth || 0;
    const r = btn.getBoundingClientRect();
    const w = box.getBoundingClientRect().width || 340;
    let left = r.right - w;
    if (left < 8) left = r.left;
    if (left < 8 || left + w > vw - 8) left = Math.max(8, Math.round((vw - w) / 2));
    if (left + w > vw - 8) left = Math.max(8, vw - 8 - w);
    const narrow = vw <= 600;
    const moved = Math.abs(left - (r.right - w)) > 1;
    if (narrow || moved) {
      const head = document.querySelector("header");
      const hb = head ? head.getBoundingClientRect().bottom : r.bottom;
      const top = Math.max(r.bottom, hb) + 6;
      box.style.position = "fixed";
      box.style.left = Math.round(left) + "px";
      box.style.right = "auto";
      box.style.top = Math.round(top) + "px";
    }
  }

  function syncSetPanel(p) {
    const live = (id) => $(id) && document.activeElement !== $(id);
    const set = (id, value) => { if (live(id)) $(id).value = value; };
    const chk = (id, value) => { if ($(id)) $(id).checked = !!value; };
    const txt = (id, value) => { if ($(id)) $(id).textContent = value; };
    const size = Math.min(32, Math.max(14, p.size || 19));
    const lh = Number(p.lh || 1.8);
    const ps = p.ps === undefined || p.ps === null ? 1 : Number(p.ps);
    const indent = Number(p.indent || 0);
    set("size", String(size));
    set("lh", String(lh));
    set("ps", String(ps));
    set("indent", String(indent));
    set("wstep", p.wstep || "line");
    set("ascroll", (p.ascroll === "page" || p.ascroll === "pixel") ? p.ascroll : "line");
    const asLvl = Math.min(30, Math.max(1, Number(p.autospeed) || 4));
    set("autospeed", String(asLvl));
    txt("autospeedval", String(asLvl));
    const turnSec = Math.min(120, Math.max(0,
      Math.round((Number(p.autoTurn) || 0) / 10) * 10));
    set("autoTurn", String(turnSec));
    txt("autoTurnval", turnSec ? turnSec + " s" : "Off");
    const sesMin = Math.min(120, Math.max(5,
      Math.round(Number(p.sessionMin) || 25)));
    set("sessionMin", String(sesMin));
    txt("sessionMinval", sesMin + " min");
    set("anim", (["slide", "fade", "flip"].includes(p.anim)) ? p.anim : "off");
    set("fadedir", p.fadedir || "side");
    set("turnspeed", p.turnspeed || "normal");
    set("speedstyle", p.speedstyle === "swift" ? "swift" : "spritz");
    set("swiftbg", swiftBG(p));
    set("ttsengine", (["edge", "kokoro", "azure", "piper", "browser"].includes(p.ttsengine)
      ? p.ttsengine : "edge"));
    syncTtsVoiceOptions(p);
    syncTtsSpeedUI();
    set("bgTexture", p.bgTexture === "custom" ? "custom"
      : (TEXTURES[p.bgTexture] ? p.bgTexture : ""));
    if ($("bgimagerow")) $("bgimagerow").hidden = p.bgTexture !== "custom";
    if ($("bgimagegalleryrow"))
      $("bgimagegalleryrow").hidden = p.bgTexture !== "custom";
    const gal = $("bgimagegallery");
    if (gal) gal.querySelectorAll(".bgthumb").forEach((b) =>
      b.classList.toggle("on", b.dataset.url === (p.bgImage || "")));
    set("bgOpacity", String(p.bgOpacity === undefined ? 100
      : Math.min(100, Math.max(0, Number(p.bgOpacity) || 0))));
    txt("bgOpacityval", (p.bgOpacity === undefined ? 100
      : Math.min(100, Math.max(0, Number(p.bgOpacity) || 0))) + "%");
    set("bgBlend", p.bgBlend || "overlay");
    set("progressMode", (["page", "percent", "both"].includes(p.progressMode)
      ? p.progressMode : "both"));
    set("sidePos", p.sidePos === "right" ? "right" : "left");
    chk("sideHover", p.sideHover !== false);
    const ovop = Math.min(100, Math.max(0, Number(p.overlayOpacity) || 0));
    set("overlayOpacity", String(ovop));
    txt("overlayOpacityval", ovop + "%");
    set("overlayBlend", p.overlayBlend || "overlay");
    if ($("overlaycolor") && document.activeElement !== $("overlaycolor")) {
      $("overlaycolor").value = isHex(p.overlayColor) ? p.overlayColor : "#000000";
    }
    const paper = getComputedStyle(document.documentElement)
      .getPropertyValue("--paper").trim();
    const ink = getComputedStyle(document.documentElement)
      .getPropertyValue("--ink").trim();
    if ($("pagebgcolor") && document.activeElement !== $("pagebgcolor")) {
      $("pagebgcolor").value = isHex(p.pageBgColor) ? p.pageBgColor
        : (isHex(paper) ? paper : "#ffffff");
    }
    if ($("pagetextcolor") && document.activeElement !== $("pagetextcolor")) {
      $("pagetextcolor").value = isHex(p.pageTextColor) ? p.pageTextColor
        : (isHex(ink) ? ink : "#1a1a1a");
    }
    const fc = p.foldcolor || "red";
    const foldCustom = !FOLDCOLORS[fc];
    set("foldcolor", foldCustom ? "custom" : fc);
    if ($("foldcrow")) $("foldcrow").hidden = !foldCustom;
    if ($("foldc") && document.activeElement !== $("foldc")) {
      $("foldc").value = foldColor(foldCustom ? fc : p.foldc);
    }
    chk("hyphen", p.hyphen);
    set("fw", String(p.fw || "400"));
    chk("antialias", p.antialias);
    chk("glyphs", p.glyphs);
    chk("guideLines", p.guideLines);
    chk("ruler", p.ruler === true);
    const rth = Math.min(140, Math.max(24,
      Math.round(Number(p.rulerThickness) || 44)));
    set("rulerthickness", String(rth));
    txt("rulerthicknessval", rth + "px");
    if ($("rulercolor") && document.activeElement !== $("rulercolor")) {
      $("rulercolor").value = isHex(p.rulerColor) ? p.rulerColor : "#FF9900";
    }
    chk("dialogue", p.dialogue === true);
    set("dialoguestyle", ["bg", "color", "bold"].includes(p.dialogueStyle)
      ? p.dialogueStyle : "bg");
    chk("autosavevocab", p.autoSaveVocab === true);
    set("websearches", String(p.webSearches || ""));
    chk("einkmode", p.eink === true);
    set("width", p.width === "fill" ? "fill" : p.width === "comfort"
      ? "comfort" : "a4");
    // Untouched sliders show the padding this layout uses, not a bare 0:
    // every paged layout keeps its 30 px margins (the open book too), and
    // only a continuous page shows 0, because it has none.
    const spreadNow = page.classList.contains("spread");
    const dxLock = sidePadLocked(p);
    const dx = dxLock ? 0 : (p.padx === undefined ? 30 : p.padx);
    const dy = p.pady === undefined ? (spreadNow ? 22 : 44) : p.pady;
    const db = p.padb === undefined ? (spreadNow ? 22 : 140) : p.padb;
    set("padx", String(dx));
    set("pady", String(dy));
    set("padb", String(db));
    if ($("padx")) $("padx").disabled = dxLock;
    if ($("padxrow")) $("padxrow").classList.toggle("off", dxLock);
    txt("padxval", dx + "px");
    txt("padyval", dy + "px");
    txt("padbval", db + "px");
    txt("sizeval", size + "px");
    txt("lhval", lh.toFixed(2));
    txt("psval", ps === 0 ? "none" : ps.toFixed(1) + "em");
    txt("indentval", indent === 0 ? "none" : indent.toFixed(2) + "em");
    document.querySelectorAll("[data-fmtrow]").forEach((r) => {
      r.hidden = !($("bookfmt") && $("bookfmt").options.length);
    });
  }

  /* ------------------------------ settings panel --------------------- */
  function mk(tag, props, kids) {
    const n = document.createElement(tag);
    if (props) Object.assign(n, props);
    (kids || []).forEach((k) => n.append(k));
    return n;
  }

  function setRow(label, control, hint) {
    const sp = mk("span", null, [document.createTextNode(label)]);
    const n = mk("label", { className: "setrow", title: hint || "" }, [sp, control]);
    return n;
  }

  function rangeRow(label, id, min, max, step, hint) {
    const sp = mk("span");
    sp.append(document.createTextNode(label), mk("b", { id: id + "val" }));
    const inp = mk("input", { type: "range", id, min: String(min),
                              max: String(max), step: String(step) });
    inp.title = hint || "";
    return mk("label", { className: "setrow", title: hint || "" }, [sp, inp]);
  }

  function checkRow(label, id, hint) {
    return setRow(label, mk("input", { type: "checkbox", id, title: hint || "" }), hint);
  }

  function pickRow(label, id, options, hint) {
    const s = mk("select", { id, title: hint || "" },
      options.map(([v, t]) => mk("option", { value: v, textContent: t })));
    return setRow(label, s, hint);
  }

  function heading(text, first) {
    return mk("div", { className: "setsec" + (first ? " first" : ""),
                       textContent: text });
  }

  function buildAppThemePanel() {
    const box = $("appthemepanel");
    if (!box || box.dataset.built) return;
    box.dataset.built = "1";
    box.append(heading("UI theme", true));
    const groupFilter = mk("div", { className: "themegroupfilter", id: "appthemegroupfilter" });
    let activeGroup = (APP_THEMES[document.documentElement.dataset.apptheme] || {}).group || THEME_GROUPS[0];
    const search = mk("input", { type: "search", id: "appthemesearch",
      className: "themesearch", placeholder: "Search UI themes",
      autocomplete: "off", "aria-label": "Search UI themes" });
    const grid = mk("div", { id: "appthemegrid", className: "themegrid" });
    box.append(groupFilter, search, grid);
    function renderGroupFilter() {
      if (!THEME_GROUPS.includes(activeGroup)) activeGroup = THEME_GROUPS[0];
      groupFilter.textContent = "";
      THEME_GROUPS.forEach((g) => {
        const b = mk("button", { type: "button", className: "themegroupbtn" + (g === activeGroup ? " active" : ""),
          textContent: g });
        b.addEventListener("click", () => { activeGroup = g; renderGroupFilter(); render(search.value); });
        groupFilter.appendChild(b);
      });
    }
    const render = (filter) => {
      filter = String(filter || "").trim().toLowerCase();
      grid.textContent = "";
      THEME_GROUPS.forEach((group) => {
        if (group !== activeGroup) return;
        const ids = Object.keys(APP_THEMES).filter((id) =>
          APP_THEMES[id].group === group &&
          (!filter || APP_THEMES[id].name.toLowerCase().includes(filter)));
        if (!ids.length) return;
        grid.appendChild(mk("div", { className: "themegroup", textContent: group }));
        ids.forEach((id) => {
          const t = APP_THEMES[id];
          const btn = mk("button", { type: "button", className: "themebtn", title: t.name });
          btn.dataset.apptheme = id;
          btn.setAttribute("aria-pressed",
            String(document.documentElement.dataset.apptheme === id));
          const sw = mk("span", { className: "themeswatch" });
          t.colors.forEach((c) => {
            const i = mk("i");
            i.style.background = c;
            sw.appendChild(i);
          });
          btn.append(sw, mk("span", { className: "themename", textContent: t.name }));
          btn.addEventListener("click", () => {
            applyAppTheme(id, true);
            toast("UI theme: " + t.name);
          });
          grid.appendChild(btn);
        });
      });
      if (!grid.children.length) {
        grid.appendChild(mk("div", { className: "themeempty",
          textContent: "No theme matches that search." }));
      }
    };
    renderGroupFilter();
    search.addEventListener("input", () => render(search.value));
    render("");
    window.__refreshAppThemeGrid = () => { renderGroupFilter(); render(search.value); };
  }

  function buildSettings() {
    const box = $("settings");
    if (!box || box.dataset.built) return;
    box.dataset.built = "1";
    const add = (n) => box.append(n);
    // The book's look (feel, page colour and the whole page background) lives
    // behind its own Theme button, so this panel keeps to the reading text.
    const themeBox = $("themepanel");
    const addTheme = (n) => { if (themeBox) themeBox.append(n); };
    addTheme(heading("Theme", true));
    addTheme(setRow("Feel", $("feel"),
      "Classic, Play Books, iBooks or Paper (grey pictures on a warm sheet)"));
    addTheme(setRow("Theme", $("theme"), "Light, sepia or dark page"));
    addTheme(checkRow("E-ink mode", "einkmode",
      "One switch: no motion, no shadows, black ink on white paper"));
    // A reader theme of your own paints both the page and the chrome around
    // it. It is kept here, apart from the library's app themes.
    addTheme(heading("My themes"));
    const rsel = mk("select", { id: "rthemesel", title: "A reader theme you made" });
    addTheme(setRow("Reader theme", rsel,
      "A theme you made here, or the app theme's own colours"));
    const rrow = mk("div", { className: "setrow",
      style: "justify-content:flex-end;gap:6px" });
    const rNew = mk("button", { type: "button", className: "rtbtn",
      textContent: "New theme…" });
    const rEdit = mk("button", { type: "button", className: "rtbtn",
      textContent: "Edit" });
    const rDel = mk("button", { type: "button", className: "rtbtn",
      textContent: "Delete" });
    rNew.addEventListener("click", () => {
      const p = prefs();
      p.rtheme = "";
      savePrefs(p);
      applyPrefs();
      openRThemeMaker();
    });
    rEdit.addEventListener("click", () => {
      const id = rsel.value;
      if (!id || !rThemeById(id)) { toast("Pick a saved theme first."); return; }
      const p = prefs();
      p.rtheme = id;
      savePrefs(p);
      applyPrefs();
      openRThemeMaker();
    });
    rDel.addEventListener("click", () => {
      const id = rsel.value;
      if (!id) { toast("Pick a saved theme first."); return; }
      if (!confirm("Delete this saved reader theme?")) return;
      persistRThemes(rthemes().filter((t) => t.id !== id));
      const p = prefs();
      if (p.rtheme === id) { p.rtheme = ""; savePrefs(p); }
      applyPrefs();
      toast("Reader theme deleted");
    });
    rrow.append(rNew, rEdit, rDel);
    addTheme(rrow);
    rsel.addEventListener("change", () => {
      const p = prefs();
      p.rtheme = rsel.value;
      savePrefs(p);
      applyPrefs();
      const t = rThemeById(rsel.value);
      toast(t ? "Reader theme: " + t.name : "Reader theme off");
    });
    syncRThemeSelect();
    // Optional page colours on top of the theme. Empty values mean "use the
    // theme's own paper and ink", so Reset removes the overrides.
    addTheme(heading("Page colours"));
    const p0 = prefs();
    const paperNow = getComputedStyle(document.documentElement)
      .getPropertyValue("--paper").trim();
    const inkNow = getComputedStyle(document.documentElement)
      .getPropertyValue("--ink").trim();
    const bgColor = mk("input", { type: "color", id: "pagebgcolor",
      value: isHex(p0.pageBgColor) ? p0.pageBgColor
        : (isHex(paperNow) ? paperNow : "#ffffff"),
      title: "Background colour of the reading page" });
    const inkColor = mk("input", { type: "color", id: "pagetextcolor",
      value: isHex(p0.pageTextColor) ? p0.pageTextColor
        : (isHex(inkNow) ? inkNow : "#1a1a1a"),
      title: "Font colour of the reading page" });
    const colourRow = (label, input, hint) => setRow(label, input, hint);
    addTheme(colourRow("Background colour", bgColor,
      "Overrides the theme's page background"));
    addTheme(colourRow("Text colour", inkColor,
      "Overrides the theme's reading text colour"));
    bgColor.addEventListener("input", () => {
      const p = prefs(); p.pageBgColor = bgColor.value;
      savePrefs(p); applyPageColors(p); applyThemeBackground(p);
    });
    inkColor.addEventListener("input", () => {
      const p = prefs(); p.pageTextColor = inkColor.value;
      savePrefs(p); applyPageColors(p);
    });
    const resetColours = mk("button", { type: "button", className: "keybtn",
      textContent: "Reset colours" });
    resetColours.dataset.reset = "1";
    resetColours.addEventListener("click", () => {
      const p = prefs();
      p.pageBgColor = ""; p.pageTextColor = "";
      savePrefs(p); applyPrefs();
    });
    const colourResetRow = mk("div", { className: "setrow",
      style: "justify-content:flex-end" }, [resetColours]);
    addTheme(colourResetRow);

    const pagemenu = $("pagesetmenu");
    const addPage = (n) => { if (pagemenu) pagemenu.append(n); };
    if (pagemenu) {
      addPage(heading("Page layout", true));
      addPage(setRow("Layout", $("flow"), "Page by page, or one long scroll"));
      addPage(setRow("Pages side by side", $("cols"),
        "How many pages sit next to each other"));
      addPage(pickRow("Side panel", "sidePos", [["left", "Left"],
        ["right", "Right"]], "Which edge the contents and marks panel uses"));
      addPage(checkRow("Reopen side panel on edge hover", "sideHover",
        "When off, hiding the panel keeps it hidden until the toolbar button"));
      const widthRow = pickRow("Page width", "width", [["a4", "A4 sheet"],
        ["comfort", "Reader default"], ["fill", "Edge to edge"]],
        "Width of a single page: a centred sheet or the whole pane");
      widthRow.id = "widthrow";
      addPage(widthRow);
      const padxRow = rangeRow("Side padding", "padx", 0, 400, 2,
        "Blank space left and right of a single page (0–400 px, 30 px by " +
        "default); the open book and a scrolling page have none");
      padxRow.id = "padxrow";
      addPage(padxRow);
      addPage(rangeRow("Top padding", "pady", 0, 120, 2,
        "Blank space above the page"));
      addPage(rangeRow("Bottom padding", "padb", 0, 200, 2,
        "Blank space below the page"));
      addPage(setRow("Alignment", $("align"), "Text alignment"));
      addPage(pickRow("Progress display", "progressMode",
        [["page", "Page number"], ["percent", "Percentage"], ["both", "Both"]],
        "How reading progress shows in the status bar"));
    }

    const textmenu = $("textsetmenu");
    const addText = (n) => { if (textmenu) textmenu.append(n); };
    if (textmenu) {
      addText(heading("Text", true));
      addText(setRow("Font", $("face"), "Reading font"));
      addText(fontToolsRow());
      addText(rangeRow("Size", "size", 14, 32, 1, "Text size (Shift + / -)"));
      // A− / A+ live with the other text controls, not in the header: they do
      // the same thing as the Size slider and belong beside it.
      const sizerow = mk("div", { className: "sizerow" });
      [["smaller", "A−", "Smaller text (Shift + −)", -1],
       ["bigger", "A+", "Bigger text (Shift + =)", 1]].forEach(([id, face, tip, delta]) => {
        const b = mk("button", { type: "button", id, className: "sizebtn",
                                 title: tip, textContent: face });
        b.addEventListener("click", () => bump(delta));
        sizerow.append(b);
      });
      addText(sizerow);
      addText(rangeRow("Line spacing", "lh", 1.3, 2.4, 0.05, "Space between lines"));
      addText(rangeRow("Paragraph spacing", "ps", 0, 2, 0.1, "Space between paragraphs"));
      addText(rangeRow("First-line indent", "indent", 0, 3, 0.25, "Indent the first line"));
      addText(checkRow("Hyphenation", "hyphen", "Break long words at the line end"));
      addText(pickRow("Font weight", "fw", [["400", "Normal"], ["700", "Bold"]], "Weight of the reading text"));
      addText(checkRow("Smooth text (antialiasing)", "antialias", "Softer letter edges on screen"));
      addText(checkRow("Ligatures & glyphs", "glyphs", "Join letters like fi, fl and use fancy glyphs"));
      addText(checkRow("Perception expander (guide lines)", "guideLines",
        "Two vertical guide lines frame the text column"));
      addText(heading("Reading ruler"));
      addText(checkRow("Reading ruler", "ruler",
        "A clear band follows the pointer; the other lines are dimmed"));
      addText(rangeRow("Ruler thickness", "rulerthickness", 24, 140, 4,
        "Height of the clear band"));
      const rcolrow = mk("label", { className: "setrow",
        title: "Colour of the ruler edges" });
      rcolrow.append(mk("span", { textContent: "Ruler colour" }),
        mk("input", { type: "color", id: "rulercolor", value: "#FF9900",
                      title: "Ruler colour" }));
      addText(rcolrow);
      addText(heading("Dialogue highlight"));
      addText(checkRow("Highlight quoted speech", "dialogue",
        "Quoted speech and italic text get a background, a colour or bold"));
      addText(pickRow("Dialogue style", "dialoguestyle",
        [["bg", "Background"], ["color", "Text colour"], ["bold", "Bold"]],
        "How quoted speech is marked"));
      addText(heading("Custom CSS"));
      const cssWrap = mk("div", { className: "customcssrow" });
      const cssTa = mk("textarea", {
        id: "customcss", rows: 4, spellcheck: false,
        placeholder: "Your CSS for the page, e.g. p { text-indent: 1.5em; }",
        title: "Custom CSS for this book; use #page to target the book page",
      });
      cssTa.value = String(prefs().customCss || "");
      const cssBtns = mk("div", { className: "sizerow" });
      const cssApply = mk("button", { type: "button", className: "keybtn",
        textContent: "Apply CSS", title: "Apply this CSS to the book page" });
      const cssClear = mk("button", { type: "button", className: "keybtn",
        textContent: "Clear CSS", title: "Remove the custom CSS" });
      // The keyboard customizer repaints every .keybtn without data-reset as
      // a shortcut button; these two are plain actions.
      cssApply.dataset.reset = "1";
      cssClear.dataset.reset = "1";
      cssApply.addEventListener("click", () => {
        const q = prefs(); q.customCss = cssTa.value; savePrefs(q);
        applyCustomCss();
        if (window.__ptRefresh) window.__ptRefresh();
        toast("Custom CSS applied.");
      });
      cssClear.addEventListener("click", () => {
        cssTa.value = "";
        const q = prefs(); q.customCss = ""; savePrefs(q);
        applyCustomCss();
        if (window.__ptRefresh) window.__ptRefresh();
        toast("Custom CSS cleared.");
      });
      cssBtns.append(cssApply, cssClear);
      cssWrap.append(cssTa, cssBtns);
      addText(cssWrap);
      const rr = document.createElement("div");
      rr.className = "setrow"; rr.style.justifyContent = "flex-end";
      const rb = document.createElement("button");
      rb.className = "keybtn"; rb.type = "button"; rb.textContent = "Reset size";
      rb.dataset.reset = "1";
      rb.addEventListener("click", () => resetSize());
      // One button for the whole panel: font, size and every spacing control.
      const rall = document.createElement("button");
      rall.className = "keybtn"; rall.type = "button"; rall.textContent = "Reset text";
      rall.dataset.reset = "1";
      rall.title = "Font, size, spacing, indent and hyphenation back to defaults";
      rall.addEventListener("click", () => resetText());
      rr.append(rb, rall); textmenu.append(rr);
    }

    // Light lives behind the sun in the header (brightness, ComfortLight,
    // Auto and Bedtime), not in here: one place for the screen itself.

        // Named bundles of the whole look: font, size, spacing, feel, theme, etc.
    // Stored locally so a reader can switch between "day", "night", "focus"...
    addTheme(heading("Themes"));
    const themeSel = mk("select", { id: "themesel" });
        const refreshThemes = () => {
      themeSel.textContent = "";
      themeSel.append(mk("option", { value: "", textContent: "— saved themes —" }));
      savedThemes().forEach((t, i) => {
        if (!t || !t.name) return;
        themeSel.append(mk("option", { value: String(i), textContent: t.name }));
      });
      updateThemeButtons();
    };
    const updateThemeButtons = () => {
      const has = themeSel.value !== "" &&
        savedThemes().some((_, i) => String(i) === themeSel.value);
      applyThemeBtn.disabled = !has;
      delThemeBtn.disabled = !has;
    };
        themeSel.addEventListener("change", updateThemeButtons);

    addTheme(setRow("Saved theme", themeSel, "Apply a named bundle of the look"));
    const themeBtns = mk("div", { className: "sizerow" });
    const applyThemeBtn = mk("button", { type: "button", className: "keybtn",
      textContent: "Apply" });
    const saveThemeBtn = mk("button", { type: "button", className: "keybtn",
      textContent: "Save current" });
    const delThemeBtn = mk("button", { type: "button", className: "keybtn",
      textContent: "Delete" });
    [applyThemeBtn, saveThemeBtn, delThemeBtn].forEach((b) => { b.dataset.reset = "1"; });
        applyThemeBtn.addEventListener("click", () => {
      const idx = themeSel.value;
      if (idx === "") { toast("Choose a saved theme."); return; }
      const i = Number(idx);
      const list = savedThemes();
      if (!Number.isInteger(i) || i < 0 || i >= list.length) {
        toast("Choose a saved theme.");
        refreshThemes(); themeSel.value = ""; return;
      }
      const t = list[i];
      if (!t || !t.prefs || typeof t.prefs !== "object") {
        toast("That theme has no settings."); return;
      }
      try {
        const p = Object.assign({}, prefs(), t.prefs);
        savePrefs(p);
        applyPrefs();
        toast("Theme applied: " + (t.name || ""));
      } catch (e) { toast("Could not apply theme."); }
    });
        saveThemeBtn.addEventListener("click", () => {
      const name = (prompt("Name this theme:") || "").trim();
      if (!name) { toast("Theme name is required."); return; }
      if (name.length > 40) { toast("Theme name is too long."); return; }
      const list = savedThemes();
      const existing = list.findIndex((t) => t && t.name === name);
      const snapshot = prefs();
      if (existing >= 0) {
        list[existing].prefs = snapshot;
        persistThemes(list);
        refreshThemes();
        themeSel.value = String(existing);
        updateThemeButtons();
        toast("Updated theme: " + name);
      } else {
        list.push({ name: name, prefs: snapshot });
        persistThemes(list);
        refreshThemes();
        themeSel.value = String(list.length - 1);
        updateThemeButtons();
        toast("Saved theme: " + name);
      }
    });
        delThemeBtn.addEventListener("click", () => {
      const idx = themeSel.value;
      if (idx === "") { toast("Choose a saved theme."); return; }
      const i = Number(idx);
      const list = savedThemes();
      if (!Number.isInteger(i) || i < 0 || i >= list.length) {
        toast("Choose a saved theme.");
        refreshThemes(); themeSel.value = ""; return;
      }
      const name = (list[i] || {}).name;
      list.splice(i, 1);
      persistThemes(list);
      refreshThemes();
      themeSel.value = "";
      updateThemeButtons();
      toast("Deleted theme: " + (name || ""));
    });
    refreshThemes();
    themeBtns.append(applyThemeBtn, saveThemeBtn, delThemeBtn);
    addTheme(themeBtns);

    // Page background, as the Moon+ theme maker has: a texture behind the
    // text, an uploaded image, and an overlay colour with its own transparency.
    addTheme(heading("Page background"));
    addTheme(pickRow("Texture", "bgTexture", [["", "None"], ["paper", "Paper"],
      ["linen", "Linen"], ["grain", "Grain"], ["leather", "Leather"],
      ["fiber", "Fibre"], ["custom", "Custom image…"]],
      "A light texture behind the reading text"));
    addTheme(rangeRow("Texture transparency", "bgOpacity", 0, 100, 1,
      "How much of the theme background shows through the texture (0–100%)"));
    addTheme(pickRow("Texture blend", "bgBlend", [["overlay", "Overlay"],
      ["multiply", "Multiply"], ["soft-light", "Soft light"], ["screen", "Screen"],
      ["luminosity", "Luminosity"], ["normal", "Normal"]],
      "How the texture mixes with the page colour"));
    const bgRow = mk("div", { className: "setrow", id: "bgimagerow",
      style: "flex-wrap:wrap;gap:6px" });
    bgRow.append(mk("span", { textContent: "Image" }));
    const bgFile = mk("input", { type: "file", id: "bgfile", accept: "image/*",
      title: "Upload a background image", style: "max-width:150px" });
    const bgUrl = mk("input", { type: "url", id: "bgurl", placeholder: "Image URL",
      style: "width:110px" });
    const bgSet = mk("button", { type: "button", className: "keybtn", textContent: "Set" });
    const bgClear = mk("button", { type: "button", className: "keybtn", textContent: "Clear" });
    bgSet.dataset.reset = "1";
    bgClear.dataset.reset = "1";
    bgRow.append(bgFile, bgUrl, bgSet, bgClear);
    addTheme(bgRow);
    // Existing images live in user/theme-images; show them instead of making
    // the reader remember opaque hashed filenames.
    const bgGalleryRow = mk("div", { className: "setrow", id: "bgimagegalleryrow",
      style: "flex-direction:column;align-items:stretch;gap:6px" });
    bgGalleryRow.append(mk("span", { textContent: "Saved images" }));
    const bgGallery = mk("div", { id: "bgimagegallery" });
    bgGalleryRow.append(bgGallery);
    addTheme(bgGalleryRow);
    async function loadBgGallery() {
      if (!bgGallery) return;
      bgGallery.textContent = "";
      try {
        const res = await fetch("/api/reader/theme-images");
        const data = await res.json().catch(() => ({}));
        const images = Array.isArray(data.images) ? data.images : [];
        if (!images.length) {
          bgGallery.append(mk("div", { className: "noteempty",
            textContent: "No saved images yet — upload one above." }));
          return;
        }
        const current = prefs().bgImage || "";
        images.forEach((img) => {
          const b = mk("button", { type: "button", className: "bgthumb",
            title: img.name });
          b.setAttribute("aria-label", "Use saved background image");
          b.dataset.url = img.url;
          b.classList.toggle("on", img.url === current);
          b.append(mk("img", { src: img.url, alt: "Saved background",
            loading: "lazy" }));
          b.addEventListener("click", () => {
            const p = prefs();
            p.bgImage = img.url;
            p.bgTexture = "custom";
            savePrefs(p); applyPrefs();
            bgUrl.value = img.url;
            bgGallery.querySelectorAll(".bgthumb").forEach((x) =>
              x.classList.toggle("on", x === b));
            toast("Background image selected.");
          });
          const del = mk("button", { type: "button", className: "bgthumbdel",
            textContent: "×", title: "Delete " + img.name });
          del.setAttribute("aria-label", "Delete saved background image");
          del.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            if (!confirm("Delete this saved background image?")) return;
            try {
              const res = await fetch("/api/reader/theme-image-delete", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: img.name })
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data.error || "delete failed");
              const p = prefs();
              if (p.bgImage === img.url) {
                p.bgImage = ""; p.bgTexture = "";
                bgUrl.value = ""; savePrefs(p); applyPrefs();
              }
              toast("Background image deleted.");
              loadBgGallery();
            } catch (e) {
              toast("Could not delete the image: " + (e.message || e));
            }
          });
          const wrap = mk("div", { className: "bgthumbwrap" });
          wrap.append(b, del);
          bgGallery.append(wrap);
        });
      } catch (e) {
        bgGallery.append(mk("div", { className: "noteempty",
          textContent: "Could not read saved images." }));
      }
    }
    loadBgGallery();
    bgFile.addEventListener("change", async () => {
      const f = bgFile.files && bgFile.files[0];
      if (!f) return;
      // The chosen file is copied into the user folder, so moving or deleting
      // the original picture later does not break the theme.
      try {
        const ext = (/\.([a-z0-9]+)$/i.exec(f.name) || [])[1] || "img";
        const res = await fetch("/api/reader/theme-image?ext=" +
          encodeURIComponent(ext), { method: "POST",
          headers: { "Content-Type": f.type || "application/octet-stream" },
          body: await f.arrayBuffer() });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.url) throw new Error(data.error || "upload failed");
        const p = prefs();
        p.bgImage = data.url;
        p.bgTexture = "custom";
        savePrefs(p); applyPrefs();
        bgUrl.value = data.url;
        loadBgGallery();
        toast("Background image copied to the user folder.");
      } catch (e) {
        toast("Could not copy the image: " + (e.message || e));
      }
      bgFile.value = "";
    });
    bgSet.addEventListener("click", () => {
      const v = (bgUrl.value || "").trim();
      const p = prefs();
      p.bgImage = v;
      if (v) p.bgTexture = "custom";
      savePrefs(p); applyPrefs();
      toast(v ? "Background image set." : "Background image cleared.");
    });
    bgClear.addEventListener("click", () => {
      const p = prefs();
      p.bgImage = ""; p.bgTexture = "";
      savePrefs(p); applyPrefs();
      toast("Background cleared.");
    });
    const ovRow = mk("div", { className: "setrow" });
    ovRow.append(mk("span", { textContent: "Overlay colour" }));
    const ovColor = mk("input", { type: "color", id: "overlaycolor",
      value: prefs().overlayColor || "#000000", title: "Tint laid over the page" });
    ovColor.addEventListener("input", () => {
      queueOverlayPrefs({ overlayColor: ovColor.value });
    });
    ovColor.addEventListener("change", flushOverlayPrefs);
    ovRow.append(ovColor);
    addTheme(ovRow);
    addTheme(rangeRow("Overlay opacity", "overlayOpacity", 0, 100, 1,
      "How strong the overlay tint is (0–100%)"));
    addTheme(pickRow("Overlay blend", "overlayBlend", [["normal", "Normal"],
      ["multiply", "Multiply"], ["screen", "Screen"], ["overlay", "Overlay"],
      ["darken", "Darken"], ["lighten", "Lighten"],
      ["color-dodge", "Color dodge"], ["color-burn", "Color burn"],
      ["hard-light", "Hard light"], ["soft-light", "Soft light"],
      ["difference", "Difference"], ["exclusion", "Exclusion"],
      ["hue", "Hue"], ["saturation", "Saturation"], ["color", "Colour"],
      ["luminosity", "Luminosity"]],
      "How the tint blends into the page (CSS mix-blend-mode)"));

    add(heading("Motion & scrolling"));
    add(pickRow("Page turn", "anim", [["slide", "Slide"], ["fade", "Fade"],
      ["flip", "Page flip (3D)"], ["off", "None"]],
      "A slide, a fade, a 3D page flip or no movement"));
    add(pickRow("Fade/slide from", "fadedir", [["side", "Side"], ["top", "Top"]],
      "Direction the page fades or slides from"));
    add(pickRow("Turn speed", "turnspeed", [["slow", "Slow"], ["normal", "Normal"],
      ["fast", "Fast"]], "Speed of page turns"));
    add(rangeRow("Auto-scroll speed", "autospeed", 1, 30, 1,
      "How fast auto-scroll moves (1 slow – 30 fast)"));
    add(pickRow("Auto-scroll moves by", "ascroll", [["line", "Line"],
      ["page", "Page"], ["pixel", "Pixels"]],
      "How auto-scroll advances: line by line, page by page or pixel by pixel"));
    add(pickRow("Wheel moves by", "wstep", [["line", "Line"], ["page", "Page"],
      ["pixel", "Pixels"]], "What one wheel notch scrolls"));

    add(heading("Speed reading"));
    add(pickRow("Speed reader", "speedstyle", [["spritz", "Spritz"],
      ["swift", "Swift"]], "The look of the one-word speed reader"));
    add(pickRow("Swift background", "swiftbg", [["dark", "Dark"],
      ["light", "Light"], ["hitech", "Hi-tech"],
      ["hitechblack", "Hi-tech black"]],
      "The surface the Swift speed reader sits on"));
    add(rangeRow("Auto page turn", "autoTurn", 0, 120, 10,
      "Turn to the next page after this many seconds; 0 is off"));

    add(heading("Reading session"));
    add(rangeRow("Session length", "sessionMin", 5, 120, 5,
      "Ring an alarm after this many minutes"));
    const sesRow = mk("div", { className: "setrow",
      style: "justify-content:flex-end;gap:6px" });
    const sesStart = mk("button", { type: "button", id: "sessionstart",
      className: "keybtn", textContent: "Start session" });
    const sesStop = mk("button", { type: "button", id: "sessionstop",
      className: "keybtn", textContent: "Stop session" });
    sesStart.dataset.reset = "1";
    sesStop.dataset.reset = "1";
    sesStart.addEventListener("click", () => startSession());
    sesStop.addEventListener("click", () => stopSession(true));
    sesRow.append(sesStart, sesStop);
    add(sesRow);

    add(heading("Bookmark fold"));
    add(pickRow("Fold colour", "foldcolor", [["red", "Red"], ["gold", "Gold"],
      ["teal", "Teal"], ["plum", "Plum"], ["custom", "Custom…"]],
      "Colour of the folded page corner"));
    const fcrow = setRow("Custom colour",
      mk("input", { type: "color", id: "foldc", title: "Pick any colour" }),
      "Pick any colour for the fold");
    fcrow.id = "foldcrow";
    fcrow.hidden = true;
    add(fcrow);

    add(heading("Dictionary & web search"));
    add(checkRow("Auto-save looked-up words", "autosavevocab",
      "Save each looked-up word and the sentence where it was found to Vocabulary"));
    const wsRow = mk("div", { className: "customcssrow" });
    wsRow.append(mk("textarea", {
      id: "websearches", rows: 3, spellcheck: false,
      placeholder: "Wiktionary | https://en.wiktionary.org/wiki/%WORD%",
      title: "One search per line: Name | URL. Use %WORD% for the word.",
    }));
    add(wsRow);
    add(mk("div", { className: "setrow",
      style: "font-size:11px;color:var(--muted)",
      textContent: "One per line: Name | URL with %WORD%. They show as cards in the lookup popup." }));
    const fmt = setRow("Format", $("bookfmt"), "Which file of this book you are reading");
    fmt.dataset.fmtrow = "1";
    fmt.hidden = true;
    add(heading("This book"));
    add(fmt);

    add(heading("Keyboard"));
    // One compact row per action: the current combinations sit next to the
    // label and a small + adds another.
    Object.keys(DEFAULT_KEYS).forEach((k) => {
      const row = mk("div", { className: "keyrow" });
      row.append(mk("span", { className: "keylabel", textContent: keyLabel(k) }));
      const chips = mk("div", { className: "keychips" });
      chips.dataset.keychips = k;
      const b = mk("button", { className: "keybtn keyadd", type: "button",
        title: "Click, then press the keys you want" });
      b.dataset.key = k;
      b.addEventListener("click", () => startCapture(b));
      row.append(chips, b);
      add(row);
    });
    const krow = mk("div", { className: "setrow" });
    krow.style.justifyContent = "flex-end";
    const krst = mk("button", { className: "keybtn", type: "button",
      textContent: "Reset shortcuts" });
    krst.dataset.reset = "1";
    krst.addEventListener("click", resetKeys);
    krow.append(krst);
    add(krow);

    const live = (id, key, cast) => {
      const node = $(id);
      if (!node) return;
      node.addEventListener("input", () => {
        const q = prefs();
        q[key] = cast(node.value);
        savePrefs(q);
        applyPrefs();
      });
    };
    live("size", "size", Number);
    live("lh", "lh", Number);
    live("ps", "ps", Number);
    live("indent", "indent", Number);
    live("padx", "padx", Number);
    live("pady", "pady", Number);
    live("padb", "padb", Number);
    live("autospeed", "autospeed", Number);
    live("autoTurn", "autoTurn", Number);
    live("sessionMin", "sessionMin", Number);
    const flag = (id, key) => {
      const node = $(id);
      if (!node) return;
      node.addEventListener("change", () => {
        const q = prefs();
        q[key] = node.checked;
        savePrefs(q);
        applyPrefs();
      });
    };
    flag("hyphen", "hyphen");
    flag("antialias", "antialias");
    flag("glyphs", "glyphs");
    flag("guideLines", "guideLines");
    flag("ruler", "ruler");
    flag("dialogue", "dialogue");
    flag("autosavevocab", "autoSaveVocab");
    flag("einkmode", "eink");
    live("rulerthickness", "rulerThickness", Number);
    live("websearches", "webSearches", String);
    const rcol = $("rulercolor");
    if (rcol) rcol.addEventListener("input", () => {
      const q = prefs();
      q.rulerColor = rcol.value;
      savePrefs(q);
      applyPrefs();
    });
    const pick = (id, key) => {
      const node = $(id);
      if (!node) return;
      node.addEventListener("change", () => {
        const save = () => {
          const q = prefs();
          q[key] = node.value;
          if (id === "wstep" && node.value !== "page" &&
              (q.flow === "scroll" ? "scroll" : "pages") === "pages") {
            q.flow = "scroll";
            savePrefs(q);
            applyPrefs();
            toast("Wheel by " + (node.value === "line" ? "line" : "pixels") +
              " uses the Continuous layout.");
            return;
          }
          savePrefs(q);
          applyPrefs();
        };
        // A page width reflows the chapter, and the wheel line/pixel modes
        // switch to the continuous layout, so the place is kept across both.
        const wheelFlow = id === "wstep" && node.value !== "page" &&
          (prefs().flow === "scroll" ? "scroll" : "pages") === "pages";
        if (id === "width" || wheelFlow) keepPlaceThrough(save); else save();
      });
    };
    pick("anim", "anim");
    pick("fw", "fw");
    pick("dialoguestyle", "dialogueStyle");
    pick("fadedir", "fadedir");
    pick("turnspeed", "turnspeed");
    pick("wstep", "wstep");
    pick("ascroll", "ascroll");
    const ascEl = $("ascroll");
    if (ascEl) ascEl.addEventListener("change", () => {
      autoNextPage = 0;
      autoAcc = 0;
      if (autoOn) applyAutoLayout();
      syncAutoBar();
    });
    const aspdEl = $("autospeed");
    if (aspdEl) aspdEl.addEventListener("input", () => { if (autoOn) syncAutoBar(); });
    pick("width", "width");
    pick("speedstyle", "speedstyle");
    pick("swiftbg", "swiftbg");
    pick("bgTexture", "bgTexture");
    pick("bgBlend", "bgBlend");
    pick("sidePos", "sidePos");
    pick("progressMode", "progressMode");
    const pmSel = $("progressMode");
    if (pmSel) pmSel.addEventListener("change", () => updatePos());
    flag("sideHover", "sideHover");
    live("bgOpacity", "bgOpacity", Number);
    if ($("bgTexture")) $("bgTexture").addEventListener("change", () => {
      if ($("bgimagerow")) $("bgimagerow").hidden = $("bgTexture").value !== "custom";
      if ($("bgimagegalleryrow"))
        $("bgimagegalleryrow").hidden = $("bgTexture").value !== "custom";
    });
    if ($("overlayOpacity")) {
      const ov = $("overlayOpacity");
      ov.addEventListener("input", () => {
        const v = $("overlayOpacityval");
        if (v) v.textContent = ov.value + "%";
        queueOverlayPrefs({ overlayOpacity: Number(ov.value) });
      });
      ov.addEventListener("change", flushOverlayPrefs);
    }
    pick("overlayBlend", "overlayBlend");
    const fsel = $("foldcolor"), fpick = $("foldc");
    if (fsel) fsel.addEventListener("change", () => {
      const q = prefs();
      q.foldcolor = fsel.value === "custom" ? (q.foldc || FOLD_DEFAULT)
                                             : fsel.value;
      savePrefs(q);
      applyPrefs();
      if (fsel.value === "custom" && fpick) fpick.focus();
    });
    if (fpick) fpick.addEventListener("input", () => {
      const q = prefs();
      q.foldc = fpick.value;
      q.foldcolor = fpick.value;
      savePrefs(q);
      applyPrefs();
    });
    paintKeys();
  }

  /* ------------------------------ keyboard map ----------------------- */
  let capBtn = null;

  function keyCombo(e) {
    let k = e.key;
    if (k === "+") k = "=";
    // Shift and the minus key report "_" on most layouts, so the saved
    // "Shift+-" combination only ever matched a synthetic event without them.
    if (k === "_") k = "-";
    if (k === " ") k = "Space";
    if (k.length === 1) k = k.toUpperCase();
    const mods = [];
    if (e.ctrlKey) mods.push("Ctrl");
    if (e.altKey) mods.push("Alt");
    if (e.shiftKey) mods.push("Shift");
    if (e.metaKey) mods.push("Meta");
    return mods.length ? mods.join("+") + "+" + k : k;
  }

  function keyPretty(combo) {
    return String(combo || "").replace(/\bShift\+/, "Shift + ")
      .replace(/\bCtrl\+/, "Ctrl + ").replace(/\bAlt\+/, "Alt + ")
      .replace(/\bMeta\+/, "Meta + ");
  }

  function paintKeys() {
    const kb = keyMap();
    document.querySelectorAll(".keybtn").forEach((b) => {
      if (b.dataset.reset !== undefined) return;
      const list = kb[b.dataset.key] || [];
      b.textContent = b === capBtn ? "press keys…" : "+";
      b.title = list.length ? list.join(", ") + "\nClick to add another combination"
                            : "Click, then press the keys you want";
      b.classList.toggle("live", b === capBtn);
    });
    paintKeyChips();
  }

  // The removable list of combinations under each shortcut button.
  function paintKeyChips() {
    const kb = keyMap();
    document.querySelectorAll("[data-keychips]").forEach((box) => {
      const key = box.dataset.keychips;
      const list = kb[key] || [];
      box.innerHTML = "";
      if (!list.length) {
        const none = document.createElement("span");
        none.className = "keynone";
        none.textContent = "no shortcut";
        box.append(none);
        return;
      }
      list.forEach((combo, i) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "keychip";
        chip.title = "Remove " + combo;
        chip.textContent = keyPretty(combo) + "  ×";
        chip.addEventListener("click", () => removeKey(key, i));
        box.append(chip);
      });
    });
  }

  function addKey(key, combo) {
    const q = prefs();
    const kb = keyMap();
    const list = kb[key] || [];
    if (list.includes(combo)) { toast("That combination is already set"); return; }
    const clash = Object.keys(kb).find((k) => k !== key && kb[k].includes(combo));
    if (clash) { toast("Already used for " + keyLabel(clash)); return; }
    q.keys = Object.assign({}, q.keys || {}, { [key]: list.concat([combo]) });
    savePrefs(q);
    paintKeys();
    toast("Shortcut added");
  }

  function removeKey(key, index) {
    const q = prefs();
    const list = keyMap()[key] || [];
    list.splice(index, 1);
    q.keys = Object.assign({}, q.keys || {}, { [key]: list });
    savePrefs(q);
    paintKeys();
  }

  function resetKeys() {
    const q = prefs();
    delete q.keys;
    savePrefs(q);
    paintKeys();
    toast("Shortcuts reset");
  }

  function keyLabel(key) {
    return {
      up: "Bigger text", down: "Smaller text", theme: "Dark / light",
      auto: "Auto-read", listen: "Listen", side: "Side panel",
      focus: "Focus mode", fold: "Add a fold", unit: "Cycle focus unit",
      nextUnit: "Next focus unit", prevUnit: "Previous focus unit",
      slow: "Auto-read slower", fast: "Auto-read faster",
      ttsSlow: "Read aloud slower", ttsFast: "Read aloud faster",
      help: "Help overlay",
      hl: "Highlight selection", note: "Note on selection",
      card: "Card from selection", define: "Define selection",
    }[key] || key;
  }

  function resetSize() {
    const p = prefs();
    p.size = DEFAULT_SIZE;
    savePrefs(p);
    applyPrefs();
    toast("Text size back to " + DEFAULT_SIZE + " px");
  }

  // The master reset of the Text panel: every control in it goes back to the
  // values the reader ships with (Literata 19 px, 1.8 line spacing, 1 em
  // paragraph spacing, no indent, hyphenation on).
  function resetText() {
    const p = prefs();
    p.font = FONT_DEFAULT;
    delete p.face;
    p.size = DEFAULT_SIZE;
    p.lh = 1.8;
    p.ps = 1;
    p.indent = 0;
    p.hyphen = true;
    p.fw = "400";
    p.antialias = true;
    p.glyphs = false;
    savePrefs(p);
    applyPrefs();
    toast("Text settings reset");
  }

  function startCapture(btn) {
    capBtn = capBtn === btn ? null : btn;
    paintKeys();
  }

  function toggleTheme() {
    const p = prefs();
    p.theme = p.theme === "dark" ? "light" : "dark";
    savePrefs(p);
    applyPrefs();
    toast(p.theme === "dark" ? "Dark theme" : "Light theme");
  }

    /* ------------------------------ rabbit-ear folds (bookmarks) ------- */
  const FOLDS_KEY = "crawler.folds." + ENC;
  function loadFolds() {
    try {
      const v = JSON.parse(localStorage.getItem(FOLDS_KEY));
      if (Array.isArray(v)) return v;
    } catch (e) {}
    try {
      const old = JSON.parse(localStorage.getItem("crawler.fold." + ENC));
      if (old) { const arr = [old]; saveFolds(arr, arr);
        localStorage.removeItem("crawler.fold." + ENC); return arr; }
    } catch (e) {}
    return [];
  }
  // A fold belongs to the book, not to one browser. The list is saved with
  // the highlights and notes on the server, and the browser copy below stays
  // only as a fast first paint. Without this, a second browser (or a cleared
  // profile) opened the same book with no corners folded.
  // Only this browser's own changes go up: the folds it made or recoloured,
  // and the ids it took away. A whole list from a stale browser would put back
  // a corner the other one removed, so the two cannot wipe each other.
  let foldPushTimer = 0;
  let foldTouch = new Map();
  let foldRemove = new Set();
  function flushFolds() {
    if (!KEY) return;
    const touch = Array.from(foldTouch.values());
    const remove = Array.from(foldRemove);
    foldTouch = new Map();
    foldRemove = new Set();
    if (!touch.length && !remove.length) return;
    api("/api/reader/folds", { key: KEY, folds: touch, remove: remove })
      .catch(() => {});
  }
  function pushFolds(changed, remove) {
    if (!KEY) return;
    (changed || []).forEach((f) => {
      if (f && f.id) foldTouch.set(f.id, f);
    });
    (remove || []).forEach((id) => {
      foldRemove.add(id);
      foldTouch.delete(id);
    });
    clearTimeout(foldPushTimer);
    foldPushTimer = setTimeout(flushFolds, 500);
  }
  // `changed` holds the folds this browser just made or recoloured, and
  // `remove` the ids it just unfolded.
  function saveFolds(arr, changed, remove) {
    const list = arr || [];
    try { localStorage.setItem(FOLDS_KEY, JSON.stringify(list)); } catch (e) {}
    pushFolds(changed, remove);
  }
  // Called once when the book opens. The book record wins, because it is the
  // list every browser sees; the first time, this browser's own list goes up.
  function adoptServerFolds(remote) {
    let local = [];
    try { local = JSON.parse(localStorage.getItem(FOLDS_KEY)) || []; } catch (e) {}
    if (Array.isArray(remote) && remote.length) {
      try {
        localStorage.setItem(FOLDS_KEY, JSON.stringify(remote));
      } catch (e) {}
      return;
    }
    if (Array.isArray(local) && local.length) pushFolds(local);
  }

  function foldPage() {
    const g = colGeom();
    const span = Math.max(1, g.pitch * g.count);
    return Math.floor((scroller.scrollLeft - g.pad) / span + 0.5) + 1;
  }
  // The words at the top of the page on screen, as a fold names itself. The
  // preview and the fold's anchor come from the same spot, so the entry in the
  // panel always describes the page the reader actually folded. Capture at
  // least 10 words (up to 12) so a short first line cannot leave a near-empty
  // fold entry: walk forward through the following text nodes when needed.
  function pageSnippet() {
    const TARGET = 12;
    const MIN = 10;
    try {
      const vis = firstVisibleTextNode();
      if (vis && vis.node && vis.node.data) {
        const words = [];
        const collect = (node, start) => {
          const data = (node && node.data) ? String(node.data) : "";
          const parts = data.slice(Math.max(0, start || 0)).split(/\s+/).filter(Boolean);
          for (let i = 0; i < parts.length && words.length < TARGET; i++) words.push(parts[i]);
        };
        collect(vis.node, vis.off);
        // Walk the text nodes that follow the first visible one, so a short
        // opening line is completed to at least MIN words.
        if (words.length < MIN) {
          let found = false;
          const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = walker.nextNode())) {
            if (!found) { if (n === vis.node) found = true; continue; }
            if (!n || !n.data || !String(n.data).trim()) continue;
            collect(n, 0);
            if (words.length >= TARGET) break;
          }
        }
        if (words.length) return words.slice(0, TARGET).join(" ");
      }
    } catch (e) {}
    try {
      const t = (page && page.innerText ? page.innerText : (page.textContent || ""))
        .replace(/\s+/g, " ").trim();
      const all = t.split(" ").filter(Boolean);
      const take = Math.min(TARGET, Math.max(MIN, Math.min(all.length, TARGET)));
      return all.slice(0, take).join(" ");
    } catch (e) { return ""; }
  }

  /* ------------------------------ fold colour ------------------------ */
  // A fold can take its own colour, so two folds in one book can be told apart
  // (a red one for a passage, a gold one for a quote). Right-click the ear to
  // choose; a touch screen has no right button, so a long press does the same.
  function foldHere() {
    return loadFolds().find((f) => foldIsHere(f)) || null;
  }

  function openFoldMenu() {
    const menu = $("foldmenu");
    if (!menu) return;
    // Colouring a page that is not folded yet folds it too, so the colour has
    // something to sit on.
    if (!foldHere()) addFold();
    const f = foldHere();
    const now = f ? f.color : (prefs().foldcolor || "red");
    menu.querySelectorAll(".fm[data-fc]").forEach((b) =>
      b.classList.toggle("on", b.dataset.fc === now));
    // The picker shares its slot with the four presets: it lights up when the
    // fold already wears a colour of its own, so the palette shows which of the
    // five the fold is using.
    const custom = menu.querySelector(".fmcustom");
    if (custom) custom.classList.toggle("on", !FOLDCOLORS[now] && isHex(now));
    const pick = $("fmcustom");
    if (pick) pick.value = isHex(now) ? now : foldColor(now);
    menu.classList.add("on");
  }

  function closeFoldMenu() {
    const menu = $("foldmenu");
    if (menu) menu.classList.remove("on");
  }

  // `quiet` is for the picker's live preview: it repaints the ear on every
  // colour the native dialog reports, without a toast for each one.
  function setFoldColor(value, quiet) {
    const f = foldHere();
    const p = prefs();
    p.foldcolor = value;
    savePrefs(p);
    if (f) {
      const list = loadFolds();
      const hit = list.find((x) => x.id === f.id);
      if (hit) { hit.color = value; saveFolds(list, [hit]); }
      if (!quiet) toast("Fold colour changed.");
    } else if (!quiet) {
      toast("New folds will use this colour.");
    }
    applyPrefs();
    paintFold();
  }

  function paintFold() {
    const btn = $("fold"); if (!btn) return;
    const usable = !!M && !M.native;
    btn.classList.toggle("show", usable);
    const list = loadFolds();
    // Which fold (if any) is under the reader is decided by the words it was
    // made on, not by a scroll fraction: a panel, a font size or a column
    // change moves every fraction in the chapter, but not the text.
    const at = list.find((f) => foldIsHere(f));
    const here = !!at;
    // The ear is painted in the colour of the fold under it, falling back to
    // the colour new folds are given.
    cssVar("--foldc", foldColor(at ? at.color : prefs().foldcolor));
    btn.classList.toggle("here", here);
    btn.classList.toggle("away", usable && list.length > 0 && !here);
    btn.hidden = !usable;
    // Sit on the page's own top-right corner, not the scroller's: the column
    // is inset from the scroller on every side, and an ear floating in the grey
    // gutter does not read as a folded page.
    const pr = page.getBoundingClientRect();
    const sr = scroller.getBoundingClientRect();
    const shell = document.querySelector(".shell");
    const shr = shell ? shell.getBoundingClientRect() : sr;
    // In a paged spread the sheet is many screens wide, so its own right edge
    // runs off-screen after the first turn and the ear went with it — leaving
    // it foldable only at the chapter's first page. The ear belongs on the
    // corner of the page on screen, wherever in the chapter the reader paused.
    // Measure to the shell, not the scroller: a right-side panel insets the
    // scroller, and the ear has to stay on the page's corner in front of it.
    let right = shr.right - pr.right;
    if (spread) {
      right = (shr.right - sr.right) +
        (parseFloat(getComputedStyle(scroller).paddingRight) || 0);
    }
    btn.style.right = Math.max(0, Math.round(right)) + "px";
    // Keep the ear flush with the top of the reading area rather than inset by
    // the scroller's top padding, so it sits on the corner itself.
    btn.style.top = "0px";
    btn.title = here ? "Folded here — click to unfold"
      : "Click the corner to fold this page";
    const chip = $("foldinfo");
    if (chip) {
      chip.hidden = list.length === 0;
      chip.textContent = list.length ? "folds · " + list.length : "";
    }
    renderBookmarks();
    renderProgressMarks();
  }

  function addFold() {
    const list = loadFolds();
    // Record the page exactly as the reader sees it: the words at the top of
    // the visible page become the fold's anchor. The anchor is what lets the
    // fold be found again after a change of font, columns or panel width, so
    // the view is not moved here.
    const ratio = scrollRatio();
    const idx = list.findIndex((f) => foldIsHere(f));
    if (idx >= 0) {
      const gone = list[idx].id;
      list.splice(idx, 1);
      saveFolds(list, null, [gone]);
      toast("Fold removed");
    } else {
      const made = { id: Date.now(), c: cur, r: ratio,
        p: spread ? foldPage() : 1, sl: scroller.scrollLeft,
        color: prefs().foldcolor || "red",
        created: Date.now(), preview: pageSnippet(), anchor: positionAnchor() };
      list.push(made);
      saveFolds(list, [made]);
      renderProgressMarks();
      toast("Corner folded · " + bookPct() + "% of the book");
    }
    paintFold();
  }

  function removeFold(id) {
    saveFolds(loadFolds().filter((f) => f.id !== id), null, [id]);
    renderProgressMarks();
    paintFold(); toast("Bookmark removed");
  }

  // The page a fold's words sit on now, counted the same way the reader counts
  // pages, so it can be compared with the page on screen. -1 when the anchor
  // cannot be resolved (another chapter, or the words have gone).
  function foldPageIndex(f) {
    const a = f && f.anchor;
    if (!a || !Array.isArray(a.path) || !a.path.length) return -1;
    const node = nodeAt(a.path);
    if (!node || node.nodeType !== 3) return -1;
    const at = Math.max(0, Math.min(Number(a.offset) || 0, node.data.length));
    const probe = String(a.text || "");
    if (probe && node.data.slice(at, at + probe.length) !== probe) return -1;
    try {
      const rr = charRect(node, at);
      if (!rr) return -1;
      if (spread) {
        const g = colGeom();
        const span = Math.max(1, g.pitch * g.count);
        const pr = page.getBoundingClientRect();
        // The same arithmetic applyRestore uses to choose the page, so the
        // answer here and the page Go lands on can never disagree.
        return Math.floor((rr.left - pr.left - g.pad) / span + 0.01);
      }
      // Continuous mode has no pages: the fold is "here" while its words are
      // on screen.
      const sc = scroller.getBoundingClientRect();
      return (rr.bottom > sc.top + 1 && rr.top < sc.bottom - 1) ? 0 : -1;
    } catch (e) { return -1; }
  }

  // Is this fold the one under the reader right now?
  function foldIsHere(f) {
    if (!M || PDF || f.c !== cur) return false;
    const k = foldPageIndex(f);
    if (k >= 0) return spread ? k === pageIndex() : true;
    // A fold from an older build carries no anchor: fall back to the fraction
    // it was saved with so it can still be coloured or removed.
    const cur0 = scrollRatio();
    if (!spread) return Math.abs(f.r - cur0) < 0.02;
    let snap = cur0;
    try {
      const g = colGeom();
      const span = Math.max(1, g.pitch * g.count);
      const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
      const k2 = Math.round((scroller.scrollLeft - g.pad) / span);
      snap = (g.pad + k2 * span) / Math.max(1, max);
    } catch (e) {}
    return Math.abs(f.r - snap) < 0.02;
  }

  // The first 5-6 words a fold is anchored on, read live from the book so an
  // entry saved before the offset fix still describes the right page.
  function anchorWords(f) {
    const a = f && f.anchor;
    if (!a || !Array.isArray(a.path) || !a.path.length) return "";
    const node = nodeAt(a.path);
    if (!node || node.nodeType !== 3) return "";
    const at = Math.max(0, Math.min(Number(a.offset) || 0, node.data.length));
    const probe = String(a.text || "");
    if (probe && node.data.slice(at, at + probe.length) !== probe) return "";
    // One text node can stop at the end of a sentence, so read on through the
    // page until the entry has its 12 words.
    let text = node.data.slice(at);
    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
    walker.currentNode = node;
    let next;
    while (flatText(text).split(" ").filter(Boolean).length < 12 &&
           (next = walker.nextNode())) {
      text += " " + next.data;
    }
    return flatText(text).split(" ").filter(Boolean).slice(0, 12).join(" ");
  }

  function previewOf(f) {
    // The live words win over the stored preview: a fold saved before the
    // offset fix would otherwise keep naming the page before its own.
    const live = f.c === cur ? anchorWords(f) : "";
    return live || f.preview || "";
  }

  // A fold pins the exact words on the page it was made on (a text anchor),
  // not a scroll offset. Returning to it re-reads those words wherever they
  // now sit, so a change of font size, column count, page layout or panel
  // width cannot move it.
  function restoreFoldAt(f) {
    beginRestore(f.anchor, f.r, true);
    applyCols();
    applyRestore();
    requestAnimationFrame(() => { applyCols(); applyRestore(); });
    setTimeout(settleRestore, 300);
    setTimeout(settleRestore, 800);
    setTimeout(settleRestore, 1500);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(settleRestore).catch(() => {});
    }
    page.querySelectorAll("img").forEach((img) => {
      if (img.complete) return;
      img.addEventListener("load", settleRestore, { once: true });
      img.addEventListener("error", settleRestore, { once: true });
    });
    updatePos();
  }

  // The fold panel names a place in words; Go shows it. The words the entry
  // previews blink in the eye's own colour for ten seconds, so the reader can
  // see the exact spot instead of taking a page boundary on trust.
  const FLASH_NAME = "crawler-foldflash";
  let flashTimer = 0;
  function stopFoldFlash() {
    clearInterval(flashTimer); flashTimer = 0;
    try {
      if (window.CSS && CSS.highlights) CSS.highlights.delete(FLASH_NAME);
    } catch (e) {}
  }
  // Any range can blink in a colour: a fold's preview words and the words of
  // a highlight it opens use the same blink.
  function blinkRange(range, color) {
    if (!window.CSS || !CSS.highlights || !window.Highlight || !range) return;
    stopFoldFlash();
    if (page) page.style.setProperty("--foldflash", color);
    // Half a second lit, half a second dark, for ten seconds.
    const began = Date.now();
    let lit = true;
    const paint = () => {
      try {
        if (lit) CSS.highlights.set(FLASH_NAME, new Highlight(range));
        else CSS.highlights.delete(FLASH_NAME);
      } catch (e) { stopFoldFlash(); }
    };
    paint();
    flashTimer = setInterval(() => {
      if (Date.now() - began >= 10000) { stopFoldFlash(); return; }
      lit = !lit;
      paint();
    }, 500);
  }

  function flashFold(f) {
    if (!window.CSS || !CSS.highlights || !window.Highlight) return;
    // With Breeze on, hint spans split the page text into new nodes, so the
    // saved node path may no longer point at the fold's words. Match the
    // preview words on the page first; fall back to the saved path.
    let range = null;
    const words = previewOf(f);
    if (words) {
      try { range = rangeForQuote(words); } catch (e) { range = null; }
    }
    if (!range) {
      const a = f && f.anchor;
      if (!a || !Array.isArray(a.path) || !a.path.length) return;
      const node = nodeAt(a.path);
      if (!node || node.nodeType !== 3) return;
      const start = Math.max(0, Math.min(Number(a.offset) || 0, node.data.length));
      // The same 5-6 words the panel prints for this fold, so the flash marks
      // exactly what the entry names.
      const rest = node.data.slice(start);
      const m = rest.match(/^(?:\s*\S+){1,6}/);
      let end = start + (m ? m[0].length : Math.min(32, rest.length));
      if (end <= start) end = Math.min(node.data.length, start + 1);
      try {
        range = document.createRange();
        range.setStart(node, start);
        range.setEnd(node, end);
      } catch (e) { return; }
    }
    blinkRange(range, foldColor(f && f.color));
  }

  function gotoFold(id) {
    const f = loadFolds().find((x) => x.id === id);
    if (!f) return;
    const runGo = () => {
      if (f.c !== cur) {
        openChapter(f.c, false);
        setTimeout(() => {
          restoreFoldAt(f);
          setTimeout(() => flashFold(f), 450);
        }, 400);
      } else {
        restoreFoldAt(f);
        setTimeout(() => flashFold(f), 200);
      }
    };
    // Locating the words re-measures the page, so the anchor is right at any
    // pane width. An unpinned panel closes first so the reading area is clean;
    // a pinned one stays where the reader put it.
    if (!isPinned() && document.documentElement.dataset.side === "shown") {
      try { setSide(false); } catch (e) {}
      setTimeout(runGo, 220);
    } else {
      runGo();
    }
    toast("Back to your fold");
  }

  function renderBookmarks() {
    const el = $("bookmarklist");
    if (!el) return;
    const list = loadFolds();
    const fc = $("foldcount");
    if (fc) fc.textContent = list.length ? "(" + list.length + ")" : "";
    if (!list.length) {
      el.innerHTML = '<div class="noteempty">No folds yet — hover a page corner.</div>';
      return;
    }
    el.innerHTML = list.map((f, i) =>
      '<div class="markcard"><div class="head"><span class="swatch" style="background:' +
      foldColor(f.color) + '"></span>' +
      '<b><button class="foldnum" data-foldgo="' + f.id + '" title="Go to this fold">#' +
      (i + 1) + '</button> Fold · ' + bookPct(f.c, f.r) + '% of the book' +
      '</b></div>' +
      (previewOf(f) ? '<div class="foldpreview">' + esc(previewOf(f)) + '</div>' : '') +
      '<div class="foot"><button class="rm" data-foldgo="' + f.id +
      '">Go</button><button class="rm" data-rmfold="' + f.id +
      '">remove</button></div></div>').join("");
    // Not data-goto: that name belongs to the contents list, and the document
    // handler read a fold's timestamp id as a chapter number, so "Go" on a
    // bookmark opened the last chapter instead of the fold.
    el.querySelectorAll("[data-foldgo]").forEach((b) =>
      b.addEventListener("click", () => gotoFold(Number(b.dataset.foldgo))));
    el.querySelectorAll("[data-rmfold]").forEach((b) =>
      b.addEventListener("click", () => removeFold(Number(b.dataset.rmfold))));
  }
  function bump(delta) {
    const p = prefs();
    p.size = Math.min(32, Math.max(14, (p.size || 19) + delta));
    savePrefs(p);
    const keepPlace = holdPlace();
    applyPrefs();
    if (keepPlace) releasePlace();
  }

  /* ------------------------------ contents --------------------------- */
  function currentTitle() {
    if (!M) return "";
    if (PDF) return "Page " + PDF.num;
    const hit = M.chapters.find((c) => c.n === cur);
    return hit ? hit.title : "";
  }

  // How much of the contents is open. "auto" keeps the part being read open
  // and the rest folded away; "all" and "collapse" are the two buttons; a
  // number is "open down to this level". A branch folded by hand wins over the
  // mode until it is unfolded again.
  const TOC_KEY = "crawler.toc." + ENC;
  let tocState = null;
  function tocLoad() {
    if (tocState) return tocState;
    tocState = { mode: "auto", paths: {} };
    try {
      const v = JSON.parse(localStorage.getItem(TOC_KEY));
      if (Array.isArray(v)) {
        // Older builds stored only the parts that had been folded away.
        v.forEach((p) => { tocState.paths[String(p)] = 0; });
      } else if (v && typeof v === "object") {
        if (typeof v.mode === "string") tocState.mode = v.mode;
        if (v.paths && typeof v.paths === "object") {
          Object.keys(v.paths).forEach((p) => {
            tocState.paths[p] = v.paths[p] ? 1 : 0;
          });
        }
      }
    } catch (e) {}
    return tocState;
  }
  function tocSave() {
    try { localStorage.setItem(TOC_KEY, JSON.stringify(tocLoad())); } catch (e) {}
  }
  function tocDepth(path) {
    return String(path).split(".").length - 1;
  }
  // The caret position for one branch: the reader's own choice first, then the
  // mode, and in "auto" only the branch that holds the chapter on screen.
  function tocOpen(path, holdsKids) {
    const s = tocLoad();
    const known = s.paths[path];
    if (known === 1) return true;
    if (known === 0) return false;
    if (s.mode === "all") return true;
    if (s.mode === "collapse") return false;
    if (/^\d+$/.test(s.mode)) return tocDepth(path) < Number(s.mode);
    return !!holdsKids;
  }
  function tocSetMode(mode) {
    const s = tocLoad();
    s.mode = mode;
    s.paths = {};            // the mode now speaks for every branch
    tocSave();
    tocApply();
  }
  // Apply the mode to the tree already on screen, so the pane does not jump
  // back to the top on every button press.
  function tocApply() {
    const pane = $("tocpane");
    if (!pane) return;
    pane.querySelectorAll(".tocnode[data-node]").forEach((node) => {
      node.classList.toggle("closed",
        !tocOpen(node.dataset.node, node.dataset.holds === "1"));
    });
    const sel = pane.querySelector("[data-toclevel]");
    if (sel) sel.value = tocLoad().mode;
  }
  // The toolbar only earns its row when the book nests its contents.
  function tocFinish(box) {
    const tools = box.querySelector(".toctools");
    if (tools) tools.hidden = !box.querySelector(".tocnode");
    // Most of the list is folded away now, so bring the branch that holds the
    // chapter on screen into view — once the new rows have a size.
    requestAnimationFrame(tocReveal);
    setTimeout(tocReveal, 80);
  }

  // Scroll the contents so the current chapter sits in the middle of the pane.
  // Reads rather than scrollIntoView: that would also scroll the page behind.
  function tocReveal() {
    const pane = $("tocpane");
    if (!pane || pane.hidden) return;
    const on = pane.querySelector(".tocitem.on");
    if (!on) return;
    let box = pane;
    while (box && box !== document.body) {
      const oy = getComputedStyle(box).overflowY;
      if ((oy === "auto" || oy === "scroll") &&
          box.scrollHeight > box.clientHeight + 4) break;
      box = box.parentElement;
    }
    if (!box || box === document.body) return;
    const br = box.getBoundingClientRect();
    const rr = on.getBoundingClientRect();
    if (!rr.height) return;
    const top = box.scrollTop + (rr.top - br.top) -
      (box.clientHeight - rr.height) / 2;
    box.scrollTop = Math.max(0,
      Math.min(box.scrollHeight - box.clientHeight, Math.round(top)));
  }
  function tocTools() {
    const mode = tocLoad().mode;
    const opt = (v, label) =>
      `<option value="${v}"${mode === v ? " selected" : ""}>${label}</option>`;
    return '<div class="toctools">' +
      '<button type="button" data-toc="collapse" title="Fold every part away">Collapse</button>' +
      '<button type="button" data-toc="expand" title="Open every part">Expand</button>' +
      '<select data-toclevel title="How deep the contents open">' +
      opt("auto", "Current only") + opt("collapse", "Collapsed") +
      opt("1", "Level 1") + opt("2", "Level 2") + opt("3", "Level 3") +
      opt("all", "All levels") +
      '</select></div>';
  }

  // One row per entry in the book's own contents. Only entries with something
  // inside them get a caret, and only the caret folds: the number still jumps.
  let tocActivePath = null;
  let tocActiveN = cur;
  let tocActiveFor = null;
  function tocRow(n, label, depth, path, kids, frag, active) {
    const caret = path && kids
      ? `<span class="twist" data-twist="${path}" aria-hidden="true"></span>`
      : `<span class="twist off"></span>`;
    const fragAttr = frag ? ` data-frag="${esc(frag)}"` : "";
    const pathAttr = path ? ` data-tocpath="${esc(path)}"` : "";
    return `<button class="tocitem d${Math.min(depth, 2)}` +
      `${active ? " on" : ""}" data-goto="${n}"${fragAttr}${pathAttr}>` +
      `${caret}<span>${esc(label)}</span></button>`;
  }

  // A part heading has no page of its own, so the whole row folds it.
  function tocHead(label, depth, path, kids) {
    const caret = kids ? `<span class="twist"></span>` : `<span class="twist off"></span>`;
    const tw = kids ? ` data-twist="${path}"` : "";
    return `<div class="tochead d${Math.min(depth, 2)}"${tw}>` +
      `${caret}<span>${esc(label)}</span></div>`;
  }

  function toggleTocNode(path) {
    const node = $("tocpane").querySelector(`.tocnode[data-node="${path}"]`);
    if (!node) return;
    const shut = !node.classList.contains("closed");
    node.classList.toggle("closed", shut);
    const s = tocLoad();
    s.paths[path] = shut ? 0 : 1;
    tocSave();
  }

  function renderToc() {
    if (tocActiveFor !== M || tocActiveN !== cur) {
      const findPath = (items, prefix) => {
        for (let i = 0; i < (items || []).length; i++) {
          const it = items[i];
          const p = prefix ? prefix + "." + i : String(i);
          if (it && it.n === cur) return p;
          const r = findPath(it && it.children, p);
          if (r) return r;
        }
        return null;
      };
      tocActivePath = (M && Array.isArray(M.toc)) ? findPath(M.toc, "") : null;
      tocActiveN = cur;
      tocActiveFor = M;
    }
    const box = $("tocpane");
    if (!M || !M.chapters.length) {
      box.innerHTML = tocTools() +
        '<div class="noteempty">No chapter list for this book.</div>';
      tocFinish(box);
      return;
    }
    const toc = Array.isArray(M.toc) ? M.toc : [];
    // No nav and no NCX: the book wrote no contents, so list the spine files.
    if (!toc.length) {
      box.innerHTML = tocTools() +
        M.chapters.map((c) => tocRow(c.n, c.title, 0, null, 0, null,
          tocActiveN === c.n && tocActivePath === null)).join("");
      tocFinish(box);
      return;
    }
    // The book's own entries, in its own order and nesting. Entries with no
    // spine file of their own (a Part heading, a link into another file) are
    // printed as headings rather than turned into jumps that cannot land.
    const holds = (items) => items.some((it) => it.n === cur || holds(it.children || []));
    const walk = (items, depth, prefix) => items.map((it, i) => {
      const path = prefix ? prefix + "." + i : String(i);
      const kids = it.children || [];
      const row = it.n
        ? tocRow(it.n, it.label || ("Chapter " + it.n), depth, path, kids.length, it.frag,
            path === tocActivePath)
        : (it.label ? tocHead(it.label, depth, path, kids.length) : "");
      if (!kids.length) return row;
      // Only where the reader is opens by itself — the part that holds the
      // chapter, the chapter itself (so its own sections show) — and every
      // other part stays folded away until they ask for it.
      const mine = it.n === cur || holds(kids);
      const open = tocOpen(path, mine);
      return `<div class="tocnode${open ? "" : " closed"}" data-node="${path}"` +
        `${mine ? ' data-holds="1"' : ""}>` + row +
        `<div class="tocchildren">${walk(kids, depth + 1, path)}</div></div>`;
    }).join("");
    // The book's own entries only. Chapters the contents skip are not listed
    // here (the reader asked to hide that section); the page turns and the
    // progress bar still reach them.
    const tree = walk(toc, 0, "");
    box.innerHTML = tocTools() + tree;
    tocFinish(box);
  }

  function syncPresetPicker() {
    const sel = $("presetpick");
    const hint = $("presethint");
    if (!sel) return;
    const opts = presetList().map((p) =>
      `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
    if (sel.dataset.opts !== opts) {
      sel.innerHTML = opts;
      sel.dataset.opts = opts;
    }
    const cur = currentPresetId();
    sel.value = cur;
    const p = presetById(cur);
    if (hint) {
      hint.textContent = p && (p.categories || []).length
        ? "Labels: " + p.categories.map((c) => c.name).join(", ") + "."
        : "No labels in this preset. Choose a labeled preset in Marks and notes to add labels.";
    }
  }
  function setBookPreset(id) {
    const p = presetById(id) ? id : currentPresetId();
    st.preset = p;
    const pr = prefs();
    pr.preset = p;
    savePrefs(pr);
    renderMarks();
    const prst = presetById(p);
    toast("Reading preset: " + (prst ? prst.name : p));
  }

  /* ------------------------------ preset editor ---------------------- */
  // Custom presets are kept on the server in user/reading-presets.json, so
  // exports and the library search resolve their label names as well.
  let peDraft = null;
  let peBaseId = null;

  function peClone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function peDraftNew() {
    return { id: "", name: "", categories: [
      { id: "", name: "", style: "highlight", tag: "",
        labels: [{ id: "", name: "", color: "yellow" }] },
    ] };
  }
  function peStorePresets(list) {
    if (!Array.isArray(list) || !list.length) return;
    PRESETS = list;
    try {
      localStorage.setItem(PRESETS_KEY,
        JSON.stringify({ presets: PRESETS, default: PRESET_DEFAULT_ID }));
    } catch (e) {}
  }
  function pePayload(list) {
    return list.filter((p) => p.custom).map((p) => ({
      id: p.id, name: p.name,
      categories: (p.categories || []).map((c) => ({
        id: c.id, name: c.name, style: c.style, tag: c.tag || "",
        labels: (c.labels || []).map((l) => ({
          id: l.id, name: l.name, color: l.color || "yellow",
        })),
      })),
    }));
  }
  function renderPresetEditor() {
    const body = $("pebody");
    if (!body) return;
    const title = $("petitle"), sub = $("pesub"), acts = $("penew");
    if (!peDraft) {
      if (title) title.textContent = "Reading presets";
      if (sub) sub.textContent = "Make your own categories, labels, colours and tags. " +
                 "Custom presets are saved on this computer and appear in every book. " +
        "Built-in presets cannot be changed.";
      if (acts) acts.hidden = false;
      const customs = presetList().filter((p) => p.custom);
      const builtins = presetList().filter((p) => !p.custom);
      const cats = (p) => (p.categories || []).length
        ? p.categories.map((c) => c.name).join(", ") : "No labels";
      let html = '<div class="pehead">Your presets</div><div class="pelist">';
      html += customs.length ? customs.map((p) =>
        `<div class="perow"><div class="peinfo"><b>${esc(p.name)}</b>` +
        `<span>${esc(cats(p))}</span></div>` +
        `<button type="button" data-peedit="${esc(p.id)}">Edit</button>` +
        `<button type="button" class="rm" data-pedel="${esc(p.id)}">Delete</button></div>`
      ).join("") : '<div class="noteempty">No custom presets yet. ' +
        'Click <b>+ New preset</b> to make one.</div>';
      html += '</div><div class="pehead">Built-in presets</div><div class="pelist">';
      html += builtins.map((p) =>
        `<div class="perow"><div class="peinfo"><b>${esc(p.name)}</b>` +
        `<span>${esc(cats(p))}</span></div>` +
        (p.id !== "standard"
          ? `<button type="button" data-pecopy="${esc(p.id)}" title="Start a custom preset from this one">Copy</button>`
          : "") + `</div>`
      ).join("");
      html += '</div>';
      body.innerHTML = html;
      return;
    }
    if (title) title.textContent = peBaseId ? "Edit preset" : "New preset";
    if (sub) sub.textContent = "Give the preset a name, then add categories. " +
      "Each category has a tag (up to 3 characters), a style, and labels with colours.";
    if (acts) acts.hidden = true;
    let html = '<label class="pelabel" for="pename">Preset name</label>' +
      `<input id="pename" class="peinput" maxlength="40" autocomplete="off" ` +
      `placeholder="For example: Research" value="${esc(peDraft.name)}">`;
    (peDraft.categories || []).forEach((c, ci) => {
      const style = c.style || "highlight";
      html += `<div class="pecat"><div class="pecathead"><b>Category ${ci + 1}</b>` +
        (peDraft.categories.length > 1
          ? `<button type="button" class="rm" data-permcat="${ci}">Remove category</button>`
          : "") + `</div>` +
        '<div class="perow3">' +
        `<div><label class="pelabel">Name</label><input class="peinput" maxlength="40" ` +
        `data-pefield="name" data-ci="${ci}" placeholder="Category name" value="${esc(c.name)}"></div>` +
        `<div><label class="pelabel">Tag</label><input class="peinput" maxlength="3" ` +
        `data-pefield="tag" data-ci="${ci}" placeholder="!" value="${esc(c.tag || "")}"></div>` +
        `<div><label class="pelabel">Style</label><select class="peinput" ` +
        `data-pefield="style" data-ci="${ci}">` +
        ["highlight", "underline", "squiggly"].map((s) =>
          `<option value="${s}"${style === s ? " selected" : ""}>` +
          `${s[0].toUpperCase() + s.slice(1)}</option>`).join("") +
        `</select></div></div>`;
      (c.labels || []).forEach((l, li) => {
        const hex = isHex(l.color);
        const col = hex ? "custom" : (l.color || "yellow");
        html += '<div class="pelabelrow">' +
          `<input class="peinput" maxlength="40" data-pefield="lname" ` +
          `data-ci="${ci}" data-li="${li}" placeholder="Label name" value="${esc(l.name)}">` +
          `<select class="peinput" data-pefield="lcolor" data-ci="${ci}" data-li="${li}">` +
          ["yellow", "green", "blue", "pink", "custom"].map((v) =>
            `<option value="${v}"${col === v ? " selected" : ""}>` +
            `${v === "custom" ? "Custom colour" : v[0].toUpperCase() + v.slice(1)}</option>`).join("") +
          `</select>` +
          (hex ? `<input type="color" class="pehex" data-pefield="lhex" ` +
            `data-ci="${ci}" data-li="${li}" title="Pick any colour" ` +
            `value="${esc(l.color)}">` : "") +
          ((c.labels || []).length > 1
            ? `<button type="button" class="rm perx" data-permlabel="${ci}:${li}" ` +
              `title="Remove this label">×</button>`
            : "") + `</div>`;
      });
      html += `<button type="button" class="peadd" data-peaddlabel="${ci}">+ Label</button></div>`;
    });
    html += '<div class="pefoot"><button type="button" class="peadd" id="peaddcat">' +
      '+ Category</button></div>' +
      '<div class="acts"><button type="button" id="peback">Back</button>' +
      '<button type="button" id="pesave" class="primary">Save preset</button></div>';
    body.innerHTML = html;
  }
  function openPresetEditor() {
    const dlg = $("preseteditor");
    if (!dlg) return;
    peDraft = null; peBaseId = null;
    renderPresetEditor();
    dlg.classList.add("on");
  }
  function closePresetEditor() {
    const dlg = $("preseteditor");
    if (dlg) dlg.classList.remove("on");
    peDraft = null; peBaseId = null;
  }
  function peStartNew(template) {
    if (template) {
      peDraft = peClone(template);
      peDraft.id = "";
      peDraft.name = (template.name + " copy").slice(0, 40);
      delete peDraft.custom;
      peBaseId = "";
    } else {
      peDraft = peDraftNew();
      peBaseId = "";
    }
    renderPresetEditor();
    setTimeout(() => { const el = $("pename"); if (el) el.focus(); }, 30);
  }
  async function peSavePreset() {
    if (!peDraft) return;
    const name = (peDraft.name || "").trim();
    if (!name) { toast("Give the preset a name first."); return; }
    for (const c of (peDraft.categories || [])) {
      if (!(c.name || "").trim()) { toast("Give every category a name."); return; }
      if (!(c.labels || []).length) { toast("Add at least one label to each category."); return; }
      for (const l of c.labels) {
        if (!(l.name || "").trim()) { toast("Give every label a name."); return; }
      }
    }
    if (!(peDraft.categories || []).length) { toast("Add at least one category."); return; }
    const draft = peClone(peDraft);
    draft.name = name;
    draft.categories.forEach((c) => {
      c.name = c.name.trim(); c.tag = (c.tag || "").trim();
      c.labels.forEach((l) => { l.name = l.name.trim(); });
    });
    const customs = pePayload(presetList());
    const at = peBaseId ? customs.findIndex((p) => p.id === peBaseId) : -1;
    if (at >= 0) customs[at] = draft;
    else customs.push(draft);
    try {
      const data = await api("/api/reader/presets", { presets: customs });
      peStorePresets(data.presets);
      peDraft = null; peBaseId = null;
      renderMarks();
      renderPresetEditor();
      toast("Preset saved.");
    } catch (err) { toast(err.message); }
  }
  async function peDeletePreset(id) {
    const p = presetById(id);
    if (!p || !p.custom) return;
    if (!confirm('Delete the preset "' + p.name + '"? Highlights keep their saved label ids, but the names disappear.')) return;
    const customs = pePayload(presetList()).filter((x) => x.id !== id);
    try {
      const data = await api("/api/reader/presets", { presets: customs });
      peStorePresets(data.presets);
      renderMarks();
      renderPresetEditor();
      toast("Preset deleted.");
    } catch (err) { toast(err.message); }
  }
  function wirePresetEditor() {
    const dlg = $("preseteditor");
    const body = $("pebody");
    if (!dlg || !body) return;
    $("presetedit").onclick = openPresetEditor;
    $("penew").onclick = () => peStartNew(null);
    $("peclose").onclick = closePresetEditor;
    dlg.addEventListener("click", (e) => { if (e.target === dlg) closePresetEditor(); });
    dlg.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); closePresetEditor(); }
    });
    body.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const d = btn.dataset;
      if (d.peedit) {
        const p = presetById(d.peedit);
        if (p && p.custom) {
          peDraft = peClone(p); delete peDraft.custom;
          peBaseId = p.id; renderPresetEditor();
        }
      } else if (d.pedel) {
        peDeletePreset(d.pedel);
      } else if (d.pecopy) {
        const p = presetById(d.pecopy);
        if (p) peStartNew(p);
      } else if (d.peaddlabel !== undefined) {
        const c = peDraft.categories[Number(d.peaddlabel)];
        if (c) { c.labels.push({ id: "", name: "", color: "yellow" }); renderPresetEditor(); }
      } else if (d.permlabel !== undefined) {
        const [ci, li] = d.permlabel.split(":").map(Number);
        const c = peDraft.categories[ci];
        if (c && c.labels.length > 1) { c.labels.splice(li, 1); renderPresetEditor(); }
      } else if (d.permcat !== undefined) {
        const ci = Number(d.permcat);
        if (peDraft.categories.length > 1) { peDraft.categories.splice(ci, 1); renderPresetEditor(); }
      } else if (btn.id === "peaddcat") {
        peDraft.categories.push({ id: "", name: "", style: "highlight", tag: "",
          labels: [{ id: "", name: "", color: "yellow" }] });
        renderPresetEditor();
      } else if (btn.id === "peback") {
        peDraft = null; peBaseId = null; renderPresetEditor();
      } else if (btn.id === "pesave") {
        peSavePreset();
      }
    });
    body.addEventListener("input", (e) => {
      const el = e.target;
      if (el.id === "pename") { if (peDraft) peDraft.name = el.value; return; }
      const d = el.dataset;
      if (!peDraft || !d || !d.pefield) return;
      const ci = Number(d.ci);
      const c = peDraft.categories[ci];
      if (!c) return;
      if (d.pefield === "name") c.name = el.value;
      else if (d.pefield === "tag") c.tag = el.value;
      else if (d.pefield === "lname") { const l = c.labels[Number(d.li)]; if (l) l.name = el.value; }
      else if (d.pefield === "lhex") { const l = c.labels[Number(d.li)]; if (l) l.color = el.value; }
    });
    body.addEventListener("change", (e) => {
      const el = e.target;
      const d = el.dataset;
      if (!peDraft || !d || !d.pefield) return;
      const ci = Number(d.ci);
      const c = peDraft.categories[ci];
      if (!c) return;
      if (d.pefield === "style") c.style = el.value;
      else if (d.pefield === "lcolor") {
        const l = c.labels[Number(d.li)];
        if (!l) return;
        if (el.value === "custom") { l.color = "#ff9900"; renderPresetEditor(); }
        else l.color = el.value;
      }
    });
  }
  wirePresetEditor();

  function renderMarks() {
    renderBookmarks();
    renderProgressMarks();
    renderCards();
    renderVocab();
    renderQuotes();
    renderSummary();
    syncPresetPicker();
    const allAnns = st.annotations;
    const allNotes = st.notes;
    const mq = (($("marksearch") && $("marksearch").value) || "").trim().toLowerCase();
    const fsel = $("markfilter");
    const activePreset = currentPresetId();
    const groups = new Map();
    const addGroup = (pid) => {
      if (groups.has(pid)) return;
      const preset = presetById(pid);
      if (!preset || !(preset.categories || []).length) return;
      groups.set(pid, preset);
    };
    addGroup(activePreset);
    allAnns.forEach((a) => {
      if (a.cat || a.label) addGroup(a.preset || (st && st.preset) || activePreset);
    });
    if (fsel) {
      const keep = fsel.value || "";
      const opts = ['<option value="">All labels</option>',
        '<option value="__none__">No label</option>'];
      groups.forEach((preset) => {
        const items = [];
        (preset.categories || []).forEach((c) => {
          (c.labels || []).forEach((l) => {
            const key = labelKey(preset.id, c.id, l.id);
            items.push(`<option value="${esc(key)}">${esc(c.name)} · ${esc(l.name)}</option>`);
          });
        });
        if (items.length) {
          opts.push(`<optgroup label="${esc(preset.name)}">${items.join("")}</optgroup>`);
        }
      });
      const html = opts.join("");
      if (fsel.dataset.opts !== html) {
        fsel.innerHTML = html;
        fsel.dataset.opts = html;
      }
      const has = keep && [...fsel.options].some((o) => o.value === keep);
      fsel.value = has ? keep : "";
    }
    const filter = fsel ? fsel.value : "";
    const labelOf = (a) => resolveAnnLabel(a);
    const hit = (parts) => !mq || parts.join(" ").toLowerCase().includes(mq);
    const inFilter = (a) => {
      if (!filter) return true;
      const info = labelOf(a);
      if (filter === "__none__") return !info;
      if (!info) return false;
      return labelKey(info.preset, info.cat, info.label) === filter;
    };
    const anns = allAnns.filter((a) => {
      if (!inFilter(a)) return false;
      if (!mq) return true;
      const info = labelOf(a);
      return hit([a.quote || "", a.note || "", a.chapter_title || "",
        "Chapter " + a.chapter, a.cat || "", a.label || "",
        info ? info.categoryName : "", info ? info.labelName : ""]);
    });
    const notes = mq ? allNotes.filter((n) => hit([n.text || "",
      n.chapter_title || ""])) : allNotes;
    $("markcount").textContent = allAnns.length ? "(" + allAnns.length + ")" : "";
    const list = $("annlist");
    if (!allAnns.length) {
      list.innerHTML = '<div class="noteempty">Select text to highlight it, add a note, ' +
        "or look a word up.</div>";
    } else if (!anns.length) {
      list.innerHTML = '<div class="noteempty">No highlights match that search or filter.</div>';
    } else {
      list.innerHTML = anns.map((a) => {
        const info = labelOf(a);
        const badge = info ? `<div class="lblbadge">${swatchHtml(info.color)}` +
          `${info.tag ? `<span class="lbltag">${esc(info.tag)}</span>` : ""}` +
          `${esc(info.categoryName || info.cat)}` +
          `${info.labelName ? " · " + esc(info.labelName) : ""}</div>` : "";
        return `
        <div class="markcard" data-ann="${esc(a.id)}" data-jump="${esc(a.id)}">
          ${badge}
          <div class="q">${a.quote ? esc(a.quote) : "<em>no quote</em>"}</div>
          ${a.note ? `<div class="n">${esc(a.note)}</div>` : ""}
          <div class="foot">
            <span>${swatchHtml(a.color)}${esc(a.chapter_title || ("Chapter " + a.chapter))}</span>
            <span>
              <button data-jump="${esc(a.id)}" title="Go to this highlight">open</button>
              <button class="rm" data-rmann="${esc(a.id)}" title="Delete this highlight">delete</button>
            </span>
          </div>
        </div>`;
      }).join("");
    }
    const nb = $("notelist");
    if (!allNotes.length) {
      nb.innerHTML = '<div class="noteempty">No book notes yet.</div>';
    } else if (!notes.length) {
      nb.innerHTML = '<div class="noteempty">No notes match that search.</div>';
    } else {
      nb.innerHTML = notes.map((n) => `
      <div class="markcard">
        <div class="n" style="color:var(--text)">${esc(n.text)}</div>
        <div class="foot">
          <span>${esc(n.chapter_title || "")}</span>
          <button class="rm" data-rmnote="${esc(n.id)}">delete</button>
        </div>
      </div>`).join("");
    }
    document.querySelectorAll("[data-exp]").forEach((a) => {
      a.href = "/api/reader/export?key=" + ENC + "&fmt=" + a.dataset.exp;
    });
    document.querySelectorAll("[data-cards]").forEach((a) => {
      a.href = "/api/reader/export?key=" + ENC + "&fmt=" + a.dataset.cards;
    });
  }

  /* ------------------------------ spread / scrolling ----------------- */
  function scrollRatio() {
    if (spread) {
      const span = Math.max(1, scroller.scrollWidth - scroller.clientWidth);
      return Math.min(1, Math.max(0, scroller.scrollLeft / span));
    }
    const span = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
    return Math.min(1, Math.max(0, scroller.scrollTop / span));
  }

  function setScroll(ratio) {
    const r = Math.min(1, Math.max(0, ratio || 0));
    if (spread) {
      const g = colGeom();
      const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
      const span = Math.max(1, g.pitch * g.count);
      const k = Math.round((r * max - pageOriginX() - g.pad) / span);
      scroller.scrollTo({ left: Math.min(max, Math.max(0,
        pageOriginX() + g.pad + k * span)), behavior: "instant" });
    } else {
      const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      scroller.scrollTo({ top: r * max, behavior: "instant" });
    }
  }

  function applyCols() {
    const p = prefs();
    const cols = Math.min(3, Math.max(1, Number(p.cols) || 1));
    const mode = p.flow === "scroll" ? "scroll" : "pages";
    const focusOn = !!(window.__focusModeOn || p.focusMode);
    // Focus mode is always single-column.
    spread = !focusOn && !page.classList.contains("empty") && mode === "pages" && scroller.clientWidth >= 320;
    document.documentElement.style.setProperty("--cols", spread ? cols : 1);
    page.classList.toggle("spread", spread);
    scroller.classList.toggle("spread", spread);
    // After a layout change the horizontal scroll can land between two pages
    // (half of one, half of the next). Snap back to the nearest page edge once
    // the new column geometry has been laid out.
    if (spread) {
      requestAnimationFrame(() => {
        try {
          const g = colGeom();
          const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
          const span = Math.max(1, g.pitch * g.count);
          const k = Math.round((scroller.scrollLeft - pageOriginX() - g.pad) / span);
          scroller.scrollTo({ left: Math.min(max, Math.max(0,
            pageOriginX() + g.pad + k * span)), behavior: "instant" });
          updatePos();
        } catch (e) {}
      });
    }
    $("cols").value = String(cols);
    $("cols").disabled = mode !== "pages" || !!(M && M.native);
    $("flow").value = mode;
    // The pane's padding and a sheet's width both depend on this mode, and the
    // panel shows the padding the current layout really uses.
    applyWidth();
    syncSetPanel(prefs());
  }

  function setCols(value) {
    const keep = holdPlace(true);
    const p = prefs();
    p.cols = Math.min(3, Math.max(1, Number(value) || 1));
    savePrefs(p);
    // Full pass, not just the columns: the padding and page width controls
    // depend on how many pages are abreast.
    applyPrefs();
    if (keep) releasePlace();
  }

  function setFlow(value) {
    const keep = holdPlace(true);
    const p = prefs();
    p.flow = value === "scroll" ? "scroll" : "pages";
    savePrefs(p);
    // Full pass: the side-padding lock is decided by the layout, so its CSS
    // variable has to be recomputed too.
    applyPrefs();
    if (keep) releasePlace();
  }

  /* Column geometry, so a screen holds exactly the pages chosen. */
  function colGeom() {
    const cs = getComputedStyle(page);
    const gap = parseFloat(cs.columnGap) || 46;
    const padL = parseFloat(cs.paddingLeft) || 0;
    const padR = parseFloat(cs.paddingRight) || 0;
    const count = Math.max(1, Number(getComputedStyle(document.documentElement)
      .getPropertyValue("--cols")) || 1);
    // The page turns by one screen, so the columns have to fill the box the
    // reader can see: the content box, not the border box.
    const inner = Math.max(140, page.clientWidth - padL - padR);
    const colW = Math.max(60, (inner - gap * (count - 1)) / count);
    // The sheet carries half a column gap of padding on each side, which is
    // margin *inside* a page: pages still begin at the sheet's own edges, so
    // every scroll landmark is a whole number of screens and `pad` is 0. The
    // padding only narrows the columns, which keeps the two margins equal.
    return { gap, pad: 0, count, colW, pitch: colW + gap };
  }

  // The sheet is inset in the pane, so the page box's left edge is not the
  // scroll box's zero (and the inset moves when a panel shows). Every page
  // index and every page jump has to work from that edge, or it is off by the
  // inset — which is a whole page once the columns get wide.
  function pageOriginX() {
    const pr = page.getBoundingClientRect();
    const sc = scroller.getBoundingClientRect();
    const cs = getComputedStyle(scroller);
    // The paper margins are borders on the scroll box: they shift the pane but
    // not the scroll content, so the origin is the padding box's left edge.
    const edge = sc.left + (parseFloat(cs.borderLeftWidth) || 0) +
      (parseFloat(cs.paddingLeft) || 0);
    return pr.left - edge + scroller.scrollLeft;
  }

  function pageIndex() {
    const g = colGeom();
    return Math.max(0, Math.round((scroller.scrollLeft - pageOriginX() - g.pad) /
      (g.pitch * g.count)));
  }

  function goPage(k) {

    const dir = k >= pageIndex() ? 1 : -1;
    const g = colGeom();
    const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    const left = Math.max(0, Math.min(max,
      pageOriginX() + g.pad + k * g.pitch * g.count));
    const before = scroller.scrollLeft;
    scroller.scrollTo({ left: left, behavior: "instant" });
    updatePos();
    turn(dir, left, ttsQuietTurn);
    // Count only a real forward move: a jump on the same page or a step
    // clamped at the chapter end is not a page turn.
    if (left > before + 2) recPage(recPageWords());
    // A turn from the keys or the band is a new page for the translation too.
    if (pageTransOn) ptFollow();
    savePosition();
  }

  /* ------------------------------ turning the page --------------------
     The new page scrolls in first, then copies of the old one lie on top in
     slices, each swinging about its own hinge and carrying its back over to
     land where it belongs:
       one column  - the page turns at the reading pane's outer edge;
       two columns - the right page turns over the spine onto the left one,
                     which stays put until the turning sheet's back lands;
       three       - the rightmost page turns onto the middle, the middle
                     follows onto the left, and the left page curls away
                     last (the reverse order for a backward turn).
     Returns true when it is doing the turn, so goPage can skip the fallback. */

  // Multiplier applied to every page-turn duration (curl/flip/slide/fade).
  function turnSpeedMul() {
    const s = prefs().turnspeed || "normal";
    return s === "slow" ? 1.8 : s === "fast" ? 0.7 : 1;
  }

  function turn(dir, restoreLeft, quiet) {
    const raw = quiet ? "off" : prefs().anim;
    const anim = ["slide", "fade", "flip"].includes(raw) ? raw : "off";
    if (anim === "off") { turning = false; return; }
    const top = (prefs().fadedir || "side") === "top";
    const mul = turnSpeedMul();
    turning = true;
    let cls;
    if (anim === "slide") {
      cls = dir < 0 ? (top ? "turn-back-top" : "turn-back")
                    : (top ? "turn-in-top" : "turn-in");
    } else if (anim === "flip") {
      cls = dir < 0 ? (top ? "flip-back-top" : "flip-back")
                    : (top ? "flip-in-top" : "flip-in");
    } else {
      cls = top ? "fade-top" : "fade-side";
    }
    page.classList.remove("turn-in", "turn-back", "turn-in-top", "turn-back-top",
      "fade", "fade-side", "fade-top", "flip-in", "flip-back",
      "flip-in-top", "flip-back-top");
    void page.offsetWidth;
    const base = (anim === "slide" ? 0.4 : anim === "flip" ? 0.5 : 0.55);
    page.style.animationDuration = (base * mul) + "s";
    page.classList.add(cls);
    setTimeout(() => { page.classList.remove(cls); page.style.animationDuration = "";
      void page.offsetWidth;
      if (restoreLeft != null) { try { scroller.scrollTo({ left: restoreLeft, behavior: "instant" }); } catch (e) {} }
      turning = false; },
      Math.round(base * mul * 1000) + 60);
  }

  function pageStep(dir) {
    if (spread) step(dir);
    else scroller.scrollBy({ top: dir * scroller.clientHeight * 0.9,
                             behavior: "smooth" });
  }

  // The plate on the tab rail follows the tab in use, so a switch slides one
  // highlight rather than painting a new one under each tab.
  function placeTabMark() {
    const rail = document.querySelector(".tabs");
    const mark = $("tabmark");
    if (!rail || !mark) return;
    const on = rail.querySelector("button[data-tab].on");
    if (!on) { mark.style.opacity = "0"; return; }
    mark.style.opacity = "1";
    mark.style.height = on.offsetHeight + "px";
    mark.style.transform = "translateY(" + on.offsetTop + "px)";
  }

  /* A layout change must not move the reader's place -------------------
     The panel's width, the font size and the column count all reflow the
     chapter, and a scroll position means nothing after a reflow. The words at
     the top of the visible page are remembered and put back afterwards, with
     the same anchor machinery a refresh restore uses. */
  let keepAnchor = null, keepRatio = 0, keepTimers = [];
  function holdPlace(force) {
    keepTimers.forEach(clearTimeout);
    keepTimers = [];
    keepAnchor = null;
    if (!M || PDF || !scroller || !page) return false;
    if (page.classList.contains("empty")) return false;
    // A fresh capture outranks a restore still in flight: dragging a layout
    // control fires many changes and each has to start from what is on screen.
    if (restoringPos) {
      if (!force) return false;
      restoringPos = false;
      clearTimeout(restoreEndTimer);
    }
    keepAnchor = positionAnchor();
    keepRatio = scrollRatio();
    return !!keepAnchor;
  }
  function releasePlace() {
    if (!keepAnchor) return false;
    beginRestore(keepAnchor, keepRatio, true);
    applyRestore();
    requestAnimationFrame(applyRestore);
    // The panel's own animation and the browser's reflow both finish late, so
    // the place is re-applied for a moment rather than once.
    keepTimers = [140, 420, 900, 1600].map((ms) => setTimeout(settleRestore, ms));
    keepTimers.push(setTimeout(() => { keepAnchor = null; keepTimers = []; }, 2400));
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(settleRestore).catch(() => {});
    }
    return true;
  }

  // A page setting reflows the chapter, and a scroll offset means nothing after
  // that. Remember the words on screen, apply the setting, then put them back:
  // this is what keeps a fold made in one page setting open in the next.
  function keepPlaceThrough(fn) {
    const keep = holdPlace(true);
    fn();
    if (keep) releasePlace();
  }

  let sideHideTimer = null;
  function clearSideTimer() { if (sideHideTimer) { clearTimeout(sideHideTimer); sideHideTimer = null; } }
  function isPinned() { return !!(prefs().sidePinned); }
  function scheduleSideHide() {
    clearSideTimer();
    if (isPinned()) return;
    sideHideTimer = setTimeout(() => { if (!isPinned()) setSide(false); }, 5000);
  }
  function syncSideHover() {
    const strip = $("sidehover");
    if (!strip) return;
    // The pin stops the panel from closing on its own; it must not take away
    // the only way back when it is closed anyway (S, or Go on a fold), so the
    // strip follows what is on screen rather than the pin.
    strip.hidden = (document.documentElement.dataset.side === "shown") ||
      prefs().sideHover === false;
  }
  function applyPin() {
    const btn = $("sidepin");
    if (!btn) return;
    const pinned = isPinned();
    btn.classList.toggle("on", pinned);
    btn.setAttribute("aria-pressed", pinned ? "true" : "false");
    btn.title = pinned ? "Unpin side panel" : "Pin side panel";
    if (pinned) { clearSideTimer(); setSide(true); }
    syncSideHover();
  }
  function setSide(show) {
    // Showing or hiding the panel changes the pane's width, which reflows the
    // whole chapter: every page boundary moves, so the first line on screen
    // would change under the reader. Remember the words at the top of the page
    // first, and put the reader back on them once the layout has settled.
    const sideChanged =
      (document.documentElement.dataset.side === "shown") !== !!show;
    const keepPlace = sideChanged && holdPlace();
    document.documentElement.dataset.side = show ? "shown" : "hidden";
    const _sideEl = $("side");
    if (_sideEl) { _sideEl.hidden = false; _sideEl.classList.remove("open"); }
    const _collapseBtn = $("sidecollapse");
    if (_collapseBtn) {
      const _open = !!show;
      _collapseBtn.title = _open ? "Collapse side panel" : "Expand side panel";
      _collapseBtn.setAttribute("aria-label",
        _open ? "Collapse side panel" : "Expand side panel");
      _collapseBtn.setAttribute("aria-expanded", _open ? "true" : "false");
    }
    const p = prefs();
    p.side = show;
    savePrefs(p);
    const _sb = $("sidebtn");
    if (_sb) {
      _sb.title = show ? "Hide contents and marks (S)" : "Show contents and marks (S)";
      _sb.setAttribute("aria-pressed", show ? "true" : "false");
    }
    placeTints();
    // The pane's width changes when the panel shows/hides, so the A4 sheet
    // and the column count have to be recomputed or they stay stale. Layout
    // settles a frame or two later, so recompute (and re-snap) again.
    applyCols();
    requestAnimationFrame(() => { applyCols(); paintFold(); tocReveal(); });
    setTimeout(() => { applyCols(); paintFold(); tocReveal(); }, 80);
    setTimeout(() => { applyCols(); paintFold(); tocReveal(); placeTints(); }, 320);
    paintFold();
    if (!isPinned() && show) scheduleSideHide(); else clearSideTimer();
    syncSideHover();
    if (keepPlace) releasePlace();
  }

  function step(dir) {
    if (!M) return;
    if (PDF) { pdfStep(dir); return; }
    if (turning) return;
    if (spread) {
      const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
      if (dir > 0) {
        if (scroller.scrollLeft < max - 2) { goPage(pageIndex() + 1); return; }
        if (M && cur < M.chapters.length) { openChapter(cur + 1, false); return; }
        toast("End of book."); return;
      }
      if (dir < 0) {
        if (scroller.scrollLeft > 2) { goPage(pageIndex() - 1); return; }
        if (M && cur > 1) { openChapter(cur - 1, { atEnd: true }); return; }
        toast("Start of book."); return;
      }
      return;
    }
    // Continuous (scroll) mode: page by screenful.
    const stepPx = Math.max(120, scroller.clientHeight * 0.9);
    if (dir > 0) {
      const m = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      if (scroller.scrollTop < m - 4) { scroller.scrollBy({ top: stepPx, behavior: "smooth" }); return; }
      if (M && cur < M.chapters.length) { openChapter(cur + 1, false); return; }
      toast("End of book."); return;
    }
    if (dir < 0) {
      if (scroller.scrollTop > 4) { scroller.scrollBy({ top: -stepPx, behavior: "smooth" }); return; }
      if (M && cur > 1) { openChapter(cur - 1, { atEnd: true }); return; }
      toast("Start of book."); return;
    }
  }

  /* ------------------------------ the book's CSS --------------------- */
  let bookCss = "", bookCssEl = null, chapCssEl = null, linkCssEl = null;

  async function loadBookCss() {
    if (!M || !M.style_url) return;
    let text = "";
    try {
      const res = await fetch(M.style_url +
        (BFMT ? "&bfmt=" + encodeURIComponent(BFMT) : ""));
      text = await res.text();
      if (res.ok && text) offlinePut(OFFLINE_MANIFEST, "css|" + manifestCacheKey(),
        { css: text, savedAt: Date.now() });
    } catch (e) {
      // Offline: use the stylesheet saved with the book, when there is one.
      const row = await offlineGet(OFFLINE_MANIFEST, "css|" + manifestCacheKey());
      text = (row && row.css) || "";
    }
    bookCss = text;
    if (!bookCss.trim()) return;
    if (!bookCssEl) {
      bookCssEl = document.createElement("style");
      bookCssEl.id = "bookcss";
      document.head.insertBefore(bookCssEl, document.head.firstChild);
    }
    bookCssEl.textContent = bookCss;
  }

  let chapCssText = "";
  function applyChapterCss(css) {
    chapCssText = css || "";
    if (!chapCssEl) {
      chapCssEl = document.createElement("style");
      chapCssEl.id = "chapcss";
      document.head.insertBefore(chapCssEl, document.head.firstChild);
    }
    chapCssEl.textContent = chapCssText;
  }

  /* ------------------------------ offline chapters ------------------- */
  // The chapter you are reading is kept in the browser (IndexedDB), so the
  // reader can show it when the server or the network is gone. The book's
  // manifest and stylesheet are saved there too, so the page can start.
  const OFFLINE_DB = "crawler-offline";
  const OFFLINE_STORE = "chapters";
  const OFFLINE_MANIFEST = "manifests";
  const OFFLINE_MAX = 600;
  let offlineDbPromise = null;
  let offlineNoticeShown = false;

  function offlineDb() {
    if (offlineDbPromise) return offlineDbPromise;
    offlineDbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error("no indexedDB")); return; }
      const req = indexedDB.open(OFFLINE_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(OFFLINE_STORE)) db.createObjectStore(OFFLINE_STORE);
        if (!db.objectStoreNames.contains(OFFLINE_MANIFEST)) db.createObjectStore(OFFLINE_MANIFEST);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("indexedDB failed"));
    }).catch((err) => { offlineDbPromise = null; throw err; });
    return offlineDbPromise;
  }

  function offlineGet(store, key) {
    return offlineDb().then((db) => new Promise((resolve) => {
      const tx = db.transaction(store, "readonly");
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    })).catch(() => null);
  }

  function offlinePut(store, key, value) {
    return offlineDb().then((db) => new Promise((resolve) => {
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    })).catch(() => false);
  }

  // Keep the chapter store small: drop the oldest saved chapters first.
  function offlinePrune() {
    return offlineDb().then((db) => new Promise((resolve) => {
      const tx = db.transaction(OFFLINE_STORE, "readwrite");
      const store = tx.objectStore(OFFLINE_STORE);
      const keysReq = store.getAllKeys();
      const valsReq = store.getAll();
      let keys = null, vals = null;
      const prune = () => {
        if (!keys || !vals) return;
        if (keys.length <= OFFLINE_MAX) return;
        const rows = keys.map((k, i) => ({ k: k, t: (vals[i] && vals[i].savedAt) || 0 }));
        rows.sort((a, b) => a.t - b.t);
        rows.slice(0, rows.length - OFFLINE_MAX).forEach((r) => store.delete(r.k));
      };
      keysReq.onsuccess = () => { keys = keysReq.result || []; prune(); };
      valsReq.onsuccess = () => { vals = valsReq.result || []; prune(); };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    })).catch(() => {});
  }

  function manifestCacheKey() { return KEY + "|" + (BFMT || ""); }
  function chapterCacheKey(n) { return KEY + "|" + (BFMT || "") + "|" + n; }

  function cacheManifest(data) {
    offlinePut(OFFLINE_MANIFEST, manifestCacheKey(),
      { data: data, state: st || null, savedAt: Date.now() });
  }

  async function savedManifest() {
    const row = await offlineGet(OFFLINE_MANIFEST, manifestCacheKey());
    return row && row.data ? row : null;
  }

  function cacheChapter(n, data) {
    const row = { title: data.title || "", html: data.html || "",
      css: data.css || "", body_class: data.body_class || "",
      savedAt: Date.now() };
    offlinePut(OFFLINE_STORE, chapterCacheKey(n), row).then((ok) => {
      if (ok) offlinePrune();
    });
  }

  async function savedChapter(n) {
    const row = await offlineGet(OFFLINE_STORE, chapterCacheKey(n));
    return row && row.html != null ? row : null;
  }

  function noteOffline() {
    if (offlineNoticeShown) return;
    offlineNoticeShown = true;
    toast("Offline: reading the saved copy of this book.");
  }

  // Fetch a chapter from the server and keep it; when the server cannot be
  // reached (or the network is gone), use the saved copy instead.
  async function fetchChapter(n) {
    try {
      const res = await fetch("/api/reader/chapter?key=" + FQ + "&n=" + n);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const saved = await savedChapter(n);
        if (saved) { noteOffline(); return { data: saved, offline: true }; }
        return { error: data.error || "Could not load that chapter." };
      }
      if (data && data.html != null) cacheChapter(n, data);
      return { data: data, offline: false };
    } catch (e) {
      const saved = await savedChapter(n);
      if (saved) { noteOffline(); return { data: saved, offline: true }; }
      return { error: "Could not reach Calibre Crawler, and this chapter is not saved." };
    }
  }

  /* ------------------------------ chapters --------------------------- */
  let loadingChapter = false;
  let pendingChapter = null;
  let pendingChapterTimer = 0;
  let pendingChapterTries = 0;
  // A click during a turn is a real request, so it waits for the current
  // turn to settle and then opens instead of being dropped.
  function schedulePendingChapter() {
    clearTimeout(pendingChapterTimer);
    pendingChapterTimer = setTimeout(flushPendingChapter, 160);
  }
  function flushPendingChapter() {
    if (!pendingChapter) return;
    if (!M) { pendingChapter = null; return; }
    if (turning || loadingChapter) {
      if (++pendingChapterTries > 20) {
        pendingChapter = null; pendingChapterTries = 0; return;
      }
      schedulePendingChapter();
      return;
    }
    const q = pendingChapter;
    pendingChapter = null;
    pendingChapterTries = 0;
    openChapter(q.n, q.opts);
  }
  async function openChapter(n, opts) {
    if (!M) return;
    if (turning || loadingChapter) {
      pendingChapter = { n: n, opts: opts };
      schedulePendingChapter();
      return;
    }
    loadingChapter = true;
    clearFind();
    // A translation stays on across a chapter change: the new chapter keeps
    // its own blocks, and the band is redrawn once the sheet has painted.
    const keepTrans = pageTransOn;
    if (!keepTrans) closePageTrans();
    const restore = typeof opts === "boolean" ? opts : !!(opts && opts.restore);
    const toEnd = !!(opts && typeof opts === "object" && opts.atEnd);
    n = Math.max(1, Math.min(M.chapters.length, n));
    closeBars();
    closeFootnote();
    const got = await fetchChapter(n);
    if (!got.data) {
      loadingChapter = false;
      toast(got.error || "Could not load that chapter.");
      return;
    }
    const data = got.data;
    const from = cur;
    cur = n;
    if (cur !== from) {
      // Keep a chapter-wise mind map in step with the page.
      try {
        const mpane = $("mindmappane");
        const mscope = $("mindmapscope");
        if (mpane && !mpane.hidden && mscope && mscope.value === "chapter") {
          mindSel = "";
          refreshMindMap();
        }
      } catch (e) {}
    }
    const savedLast = restore && st.last && Number(st.last.chapter) === n &&
      Number(st.last.offset) > 0 ? st.last : null;
    const saved = savedLast ? Number(savedLast.offset) : 0;
    // Everything that makes the new page, so the flip can snapshot it.
    let _focusEdge = null;
    const paint = () => {
      _focusEdge = window.__focusPendingEdge;
      page.classList.remove("empty");
      [...page.classList].forEach((c) => { if (c !== "spread") page.classList.remove(c); });
      if (data.body_class) {
        data.body_class.split(" ").filter(Boolean).forEach((c) => page.classList.add(c));
      }
      page.innerHTML = data.html;
      page.dataset.dlgWrapped = "";
      page.classList.toggle("coverpage", /(^|\b)cover(\b|$)/i.test(String(data.title || "").trim()));
      applyChapterCss(data.css);
      page.querySelectorAll("img[data-epub]").forEach((img) => {
        img.src = "/api/reader/asset?key=" + FQ + "&p=" +
          encodeURIComponent(img.dataset.epub);
        img.removeAttribute("data-epub");
        img.onerror = () => img.remove();
      });
      page.querySelectorAll("a[href^='#c']").forEach((a) => {
        a.dataset.jumpChapter = a.getAttribute("href").slice(2);
      });
            applyDialogue(prefs());
      applyBreeze();
      applyHighlights();
      anchorLooseHighlights();
      anchorLooseFolds();
      try { if (window.__applyFocusBookmark) window.__applyFocusBookmark(); } catch (e) {}
      renderToc();
      updatePos();
      if (window.__focusModeOn && window.__wrapFocusWords) window.__wrapFocusWords();
      if (window.__focusModeOn && window.__updateFocusMarks) window.__updateFocusMarks();
      if (window.__focusModeOn && !page.querySelector(".focus-current") && window.__focusFirst) window.__focusFirst();
      if (window.__focusModeOn && window.__focusPendingEdge) {
        const edge = window.__focusPendingEdge;
        window.__focusPendingEdge = null;
        _focusEdge = edge;
        if (edge === "first") { if (window.__focusFirst) window.__focusFirst(); }
        else { if (window.__focusLast) window.__focusLast(); }
        if (window.__focusModeOn && autoWpm && window.__scheduleAuto) window.__scheduleAuto();
      }
      try {
        history.replaceState(null, "", "?key=" + ENC + "&c=" + n +
          (BFMT ? "&bfmt=" + encodeURIComponent(BFMT) : ""));
      } catch (e) {}
    };
    paint();
    // A place saved from Moon+ Reader carries the words of the place, not a
    // node path. Find those words on the painted page so the restore lands on
    // them, even after a change of font or columns.
    if (savedLast && !savedLast.anchor && savedLast.words) {
      const atWords = anchorAtWords(savedLast.words);
      if (atWords) savedLast.anchor = atWords;
    }
    const target = (_focusEdge === "first") ? 0
      : (_focusEdge === "last") ? 1
      : (toEnd ? 1 : saved);
    // Restore from the saved text, not only from a fraction of the chapter:
    // half a chapter before its images and webfonts load is not the same
    // place once they do, which is what made a refresh drift. Re-apply for a
    // moment while the page settles, and stop as soon as the reader moves.
    beginRestore(savedLast && savedLast.anchor, target, target > 0);
    if (restoringPos) {
      requestAnimationFrame(() => { applyCols(); applyRestore(); });
      setTimeout(settleRestore, 300);
      setTimeout(settleRestore, 800);
      setTimeout(settleRestore, 1500);
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(settleRestore).catch(() => {});
      }
      // An image above the saved line pushes it down as it decodes.
      page.querySelectorAll("img").forEach((img) => {
        if (img.complete) return;
        img.addEventListener("load", settleRestore, { once: true });
        img.addEventListener("error", settleRestore, { once: true });
      });
    }
    // A change of chapter is the same turn engine: in a spread the page at the
    // spine swings over and the other half stays; in one column the whole
    // sheet swings at the outer edge. The sheet carries the old chapter.
    // Flip/blinds removed: just the plain turn (or none).
    turn(n >= from ? 1 : -1);
    if (keepTrans) setTimeout(() => {
      if (pageTransOn) { placePageTrans(); drawPageTrans(); }
    }, 450);
    setTimeout(() => { loadingChapter = false; flushPendingChapter(); }, 120);
  }

  // How far through the whole book, not through the chapter and not per page.
  // Every chapter is weighted by its own size, so the 5% a title page takes up
  // is 5% of a title page and not 5% of the book. The exact value keeps the
  // progress markers linear; bookPct() rounds it for the text and fill bar.
  function bookPctExact(c, r) {
    const ch = (M && M.chapters) || [];
    if (!ch.length) return 0;
    const curCh = Number(c == null ? cur : c) || 1;
    const raw = (r == null ? scrollRatio() : Number(r));
    const ratio = Math.min(1, Math.max(0, Number.isFinite(raw) ? raw : 0));
    const sizes = ch.map((cc) => Number(cc.chars) || 0);
    const all = sizes.reduce((a, b) => a + b, 0);
    if (!all) return Math.min(100, Math.max(0,
      ((curCh - 1 + ratio) / ch.length) * 100));
    let before = 0;
    for (let i = 0; i < curCh - 1 && i < sizes.length; i++) before += sizes[i];
    const here = sizes[curCh - 1] || 0;
    return Math.min(100, Math.max(0,
      ((before + here * ratio) / all) * 100));
  }
  function bookPct(c, r) {
    return Math.round(bookPctExact(c, r));
  }

  const annRatioCache = new Map();
  const annChapterPending = new Set();
  const annChapterFetch = new Map();
  function annRatioKey(a, c) {
    return KEY + "|" + (BFMT || "") + "|" + c + "|" + (a.id || "") + "|" +
      JSON.stringify(a.start || null);
  }
  function ratioFromPos(start, root, totalChars) {
    if (!root || !start || !Array.isArray(start.path)) return null;
    try {
      let n = root;
      for (let i = 0; i < start.path.length; i++) {
        if (!n) return null;
        n = n.childNodes[start.path[i]];
      }
      if (!n) return null;
      const before = charAtPoint(root, n, Math.max(0, Number(start.offset) || 0));
      const total = totalChars || (root.textContent || "").length;
      return total ? Math.min(1, Math.max(0, before / total)) : 0;
    } catch (e) { return null; }
  }
  function loadChapterHtml(n) {
    const ck = KEY + "|" + (BFMT || "") + "|" + n;
    if (!annChapterFetch.has(ck)) {
      annChapterFetch.set(ck, fetchChapter(n)
        .then((got) => (got.data && got.data.html) || null));
    }
    return annChapterFetch.get(ck);
  }
  function cacheChapterRatios(html, c) {
    if (!st) return;
    let root = null;
    let total = 0;
    if (html) {
      root = document.createElement("div");
      root.innerHTML = html;
      total = (root.textContent || "").length;
    }
    (st.annotations || []).forEach((a) => {
      if (a.kind !== "highlight" || Number(a.chapter) !== c) return;
      if (!a.start || typeof a.start === "number") return;
      const key = annRatioKey(a, c);
      if (annRatioCache.has(key)) return;
      const r = root ? ratioFromPos(a.start, root, total) : null;
      annRatioCache.set(key, r == null ? 0 : r);
    });
  }
  function epubAnnRatio(a, c) {
    const chars = Number((M.chapters[c - 1] || {}).chars) || 0;
    if (a.start == null) return 0;
    if (typeof a.start === "number") {
      return chars ? Math.min(1, Math.max(0, a.start / chars)) : 0;
    }
    const key = annRatioKey(a, c);
    if (annRatioCache.has(key)) return annRatioCache.get(key);
    if (c === cur && page) {
      const live = ratioFromPos(a.start, page, (page.textContent || "").length);
      if (live != null) {
        annRatioCache.set(key, live);
        return live;
      }
    }
    const ck = KEY + "|" + (BFMT || "") + "|" + c;
    if (KEY && !annChapterPending.has(ck)) {
      annChapterPending.add(ck);
      const book = M;
      loadChapterHtml(c).then((html) => {
        if (M === book) cacheChapterRatios(html, c);
        annChapterPending.delete(ck);
        if (M === book) renderProgressMarks();
      });
    }
    return 0;
  }
  function renderProgressMarks() {
    const box = $("progmarks");
    if (!box || !M) return;
    box.innerHTML = "";
    const ch = (M && M.chapters) || [];
    if (!ch.length) return;
    // Exact positions on the bar: no collision shift, so a marker stays on the
    // same linear scale as the fill bar and the position text.
    const markPct = (raw) => Math.min(100, Math.max(0, Number(raw) || 0));
    const pctText = (pct) => {
      const n = Math.round(pct * 10) / 10;
      return (Number.isInteger(n) ? String(n) : n.toFixed(1)) + "%";
    };
    // Folds first.
    const folds = (typeof loadFolds === "function") ? loadFolds() : [];
    folds.forEach((f) => {
      const pct = markPct(bookPctExact(f.c, f.r));
      const d = document.createElement("span");
      d.className = "pm";
      d.style.left = pct + "%";
      d.style.background = (typeof foldColor === "function") ? foldColor(f.color) : "var(--accent)";
      d.title = "Fold · " + pctText(pct);
      d.addEventListener("click", (e) => { e.stopPropagation(); if (typeof gotoFold === "function") gotoFold(Number(f.id)); });
      box.appendChild(d);
    });
    // Highlights.
    const isPdf = !!(window.PDF && PDF.doc);
    if (isPdf) {
      const total = (PDF.doc && PDF.doc.numPages) ? PDF.doc.numPages : 1;
      (st.annotations || []).forEach((a) => {
        if (a.kind !== "highlight") return;
        const page = Number(a.page) || Number(a.chapter) || 0;
        if (!page || page < 1 || page > total) return;
        const pct = markPct((page / total) * 100);
        const d = document.createElement("span");
        d.className = "pm";
        d.style.left = pct + "%";
        if (a.color && typeof isHex === "function" && isHex(a.color)) d.style.background = a.color;
        else d.style.background = "var(--accent)";
        d.title = (a.quote || "Highlight") + " · " + pctText(pct);
        d.addEventListener("click", (e) => {
          e.stopPropagation();
          if (typeof pdfGoto === "function") pdfGoto(page);
        });
        box.appendChild(d);
      });
    } else {
      (st.annotations || []).forEach((a) => {
        if (a.kind !== "highlight") return;
        const c = Number(a.chapter);
        if (!c || c < 1 || c > ch.length) return;
        const rr = epubAnnRatio(a, c);
        const pct = markPct(bookPctExact(c, rr));
        const d = document.createElement("span");
        d.className = "pm";
        d.style.left = pct + "%";
        if (a.color && typeof isHex === "function" && isHex(a.color)) d.style.background = a.color;
        else d.style.background = "var(--accent)";
        d.title = (a.quote || "Highlight") + " · " + pctText(pct);
        d.addEventListener("click", async (e) => {
          e.stopPropagation();
          if (c !== cur && typeof openChapter === "function") await openChapter(c, false);
          const ann = (st.annotations || []).find((x) => x.id === a.id);
          if (ann && typeof jumpToAnn === "function") jumpToAnn(ann);
        });
        box.appendChild(d);
      });
    }
  }

  function updatePos() {
    const total = M && M.chapters.length ? M.chapters.length : 0;
    const ratio = total ? scrollRatio() : 0;
    const pct = total ? Math.min(100, bookPct()) : 0;
    if ($("pos")) $("pos").textContent = total ? cur + " / " + total + " · " + pct + "%" : "—";
    if ($("sfill")) $("sfill").style.width = pct + "%";
    // Estimate a page number from the book's size: about 300 words per page.
    // If the book carries a page count in its metadata, use that instead.
    let pageText = "";
    if (total) {
      const chars = (M.chapters || []).reduce((a, c) => a + (Number(c.chars) || 0), 0);
      const metaPages = M && M.pages ? Number(M.pages) : 0;
      const pages = metaPages > 0 ? metaPages
        : Math.max(1, Math.round(chars / 1650));
      const curPage = Math.max(1, Math.min(pages,
        Math.round(pages * (pct / 100)) || 1));
      const mode = (["page", "percent", "both"].includes(prefs().progressMode)
        ? prefs().progressMode : "both");
      const pagePart = "p. " + curPage + " / " + pages;
      const pctPart = pct + "%";
      if (mode === "page") pageText = pagePart;
      else if (mode === "percent") pageText = pctPart;
      else pageText = pagePart + " · " + pctPart;
    }
    if ($("stpage")) $("stpage").textContent = total ? pageText : "";
    paintFold();
    if (typeof placeGuides === "function") placeGuides();
  }

  /* ------------------------------ restoring the place ----------------
     The place used to be only a fraction of the chapter's height. That
     fraction points at different words as soon as images, webfonts or a
     change of columns make the chapter taller, which is why a refresh or a
     reopen landed a little away from where the reader left it. The position
     now carries the text it was saved on, and the restore follows that text
     while the page is still settling. */
  let restoringPos = false;
  let restoreAnchor = null;
  let restoreRatio = 0;
  let restoreEndTimer = 0;

  function beginRestore(anchor, ratio, active) {
    restoreAnchor = active && anchor && Array.isArray(anchor.path) &&
      anchor.path.length ? anchor : null;
    restoreRatio = Math.min(1, Math.max(0, Number(ratio) || 0));
    restoringPos = !!active;
    clearTimeout(restoreEndTimer);
    if (!restoringPos) {
      // Not restoring a saved place: just put a new chapter at its start.
      requestAnimationFrame(() => { applyCols(); applyRestore(); });
      return;
    }
    restoreEndTimer = setTimeout(endRestore, 4000);
  }

  function settleRestore() {
    if (!restoringPos) return;
    applyCols();
    applyRestore();
  }

  function endRestore() {
    clearTimeout(restoreEndTimer);
    if (!restoringPos) return;
    restoringPos = false;
    applyRestore();
    savePosition(true);
  }

  function caretSpot(x, y) {
    try {
      if (document.caretPositionFromPoint) {
        const p = document.caretPositionFromPoint(x, y);
        if (p && p.offsetNode) return { node: p.offsetNode, off: p.offset };
      } else if (document.caretRangeFromPoint) {
        const r = document.caretRangeFromPoint(x, y);
        if (r && r.startContainer) {
          return { node: r.startContainer, off: r.startOffset };
        }
      }
    } catch (e) {}
    return null;
  }

  // The first line of text still visible at the top edge. The caret API
  // answers at once over text; the walk only covers the padding between the
  // pane and the first line, or a browser without the caret API.
  function visibleLineSpot() {
    const sc = readingBox();
    const pr = page.getBoundingClientRect();
    const xs = [pr.left + 8, pr.left + 46, (pr.left + pr.right) / 2];
    const ys = [sc.top + 2, sc.top + 12, sc.top + 28, sc.top + 48];
    for (let i = 0; i < ys.length; i++) {
      for (let j = 0; j < xs.length; j++) {
        const x = Math.min(Math.max(xs[j], sc.left + 1), sc.right - 2);
        const y = Math.min(Math.max(ys[i], sc.top + 1), sc.bottom - 2);
        const spot = caretSpot(x, y);
        if (spot && page.contains(spot.node)) return spot;
      }
    }
    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT, null);
    let node, seen = 0;
    while ((node = walker.nextNode()) && seen++ < 4000) {
      if (!node.data || !node.data.trim()) continue;
      const r = document.createRange();
      r.selectNodeContents(node);
      const rects = r.getClientRects();
      for (let k = 0; k < rects.length; k++) {
        const rr = rects[k];
        if (rr.width < 1 || rr.height < 1) continue;
        if (rr.bottom <= sc.top + 1) continue;
        if (rr.top > sc.bottom) return null;
        const spot = caretSpot(Math.min(rr.left + 2, sc.right - 2),
          Math.min(rr.top + Math.min(4, rr.height / 2), sc.bottom - 2));
        if (spot && page.contains(spot.node)) return spot;
        return { node: node, off: 0 };
      }
    }
    return null;
  }

  // The box the reader can actually see: the scroll box's content area. Its
  // paper margins are borders, so the border box is wider than the page and a
  // column sitting under a margin used to count as visible — which anchored
  // folds on the page before the one on screen.
  function readingBox() {
    const r = scroller.getBoundingClientRect();
    const cs = getComputedStyle(scroller);
    const left = r.left + (parseFloat(cs.borderLeftWidth) || 0) +
      (parseFloat(cs.paddingLeft) || 0);
    const top = r.top + (parseFloat(cs.borderTopWidth) || 0) +
      (parseFloat(cs.paddingTop) || 0);
    return { left: left, top: top, right: left + scroller.clientWidth,
             bottom: top + scroller.clientHeight };
  }

  // The text at the top of the reading pane: what the place is pinned to.
  // Find the first text node whose rect actually intersects the scroller's
  // viewport. caretRangeFromPoint can snap to off-screen text (e.g. the
  // chapter heading) in spread mode, which made folds/anchors land on the wrong
  // page.
  function firstVisibleTextNode() {
    try {
      const sc = readingBox();
      const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!node.data || !node.data.trim()) continue;
        const r = document.createRange();
        r.selectNodeContents(node);
        const rects = r.getClientRects();
        for (let k = 0; k < rects.length; k++) {
          const rr = rects[k];
          if (rr.width < 1 || rr.height < 1) continue;
          if (rr.right <= sc.left || rr.left >= sc.right) continue;
          if (rr.bottom <= sc.top || rr.top >= sc.bottom) continue;
          // A paragraph broken over a page boundary has its rects starting on
          // the page before: offset 0 of that text is words the reader has
          // already turned past. Anchor the words at the start of this line.
          return { node, off: offsetOfLine(node, rects, k), rect: rr };
        }
      }
    } catch (e) {}
    return null;
  }

  function positionAnchor() {
    if (!page || !scroller) return null;
    const vis = firstVisibleTextNode();
    let node = vis ? vis.node : null;
    let off = vis ? vis.off : 0;
    if (!node) {
      const spot = visibleLineSpot();
      if (!spot) return null;
      node = spot.node; off = spot.off;
    }
    if (!node || !page.contains(node)) return null;
    if (node.nodeType !== 3) {
      const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
      node = w.nextNode();
      off = 0;
      if (!node) return null;
    }
    const sc = readingBox();
    const at = Math.max(0, Math.min(Number(off) || 0, node.data.length));
    const pos = posOf(node, at);
    if (!pos) return null;
    pos.text = node.data.slice(at, at + 32);
    let dy = 0;
    try {
      const rr = (vis && vis.rect) || charRect(node, at);
      if (rr) dy = rr.top - sc.top;
    } catch (e) {}
    pos.dy = dy;
    return pos;
  }

  function applyRestore() {
    if (!M || PDF || !scroller) return;
    if (restoreAnchor) {
      const node = nodeAt(restoreAnchor.path);
      if (node && node.nodeType === 3) {
        try {
          const at = Math.max(0,
            Math.min(Number(restoreAnchor.offset) || 0, node.data.length));
          // The text is the check that this path still points at the same
          // words; if the chapter or layout changed, use the fraction.
          const probe = String(restoreAnchor.text || "");
          if (!probe || node.data.slice(at, at + probe.length) === probe) {
            const rr = charRect(node, at);
            const sc = readingBox();
            if (rr && (rr.top || rr.left || rr.width)) {
              if (spread) {
                // The saved place was the first column of a page. Reflow can
                // change how many columns the chapter has, so find the page
                // that now holds that text instead of trusting a fraction.
                const g = colGeom();
                const span = Math.max(1, g.pitch * g.count);
                const pr = page.getBoundingClientRect();
                const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
                const k = Math.floor((rr.left - pr.left - g.pad) / span + 0.01);
                scroller.scrollTo({ left: Math.min(max, Math.max(0,
                  pageOriginX() + g.pad + k * span)), behavior: "instant" });
              } else {
                scroller.scrollTo({ top: scroller.scrollTop + rr.top - sc.top -
                  (Number(restoreAnchor.dy) || 0), behavior: "instant" });
              }
              updatePos();
              return;
            }
          }
        } catch (e) {}
      }
    }
    setScroll(restoreRatio);
    updatePos();
  }

  function savePosition(now) {
    if (!M) return;
    if (PDF) { pdfSavePage(); return; }
    if (M.native) return;
    // Never write the place back while it is still being restored.
    if (restoringPos) return;
    clearTimeout(saveTimer);
    const send = () => {
      if (restoringPos) return;
      const offset = scrollRatio();
      const anchor = positionAnchor();
      const last = { chapter: cur, offset: offset };
      if (anchor) last.anchor = anchor;
      st.last = last;
      try {
        fetch("/api/reader/position", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: KEY, chapter: cur, offset: offset,
                                 total: M.chapters.length, anchor: anchor,
                                 percent: bookPct() / 100 }),
          keepalive: true,
        }).catch(() => {});
      } catch (e) {}
    };
    if (now) send(); else saveTimer = setTimeout(send, 900);
  }

  /* ------------------------------ links in the book ------------------ */
  let linkN = 0;

  function closeLink() { $("linkpop").classList.remove("on"); }

  async function openLink(n, frag) {
    if (!n) return;
    const pop = $("linkpop");
    const body = $("linkpage");
    linkN = n;
    $("ltitle").textContent = "Chapter " + n;
    body.innerHTML = '<p class="msg">Loading…</p>';
    pop.classList.add("on");
    try {
      const got = await fetchChapter(n);
      if (!got.data) throw new Error(got.error || "Could not open that link.");
      const data = got.data;
      $("ltitle").textContent = data.title || ("Chapter " + n);
      body.innerHTML = data.html;
      body.querySelectorAll("img[data-epub]").forEach((img) => {
        img.src = "/api/reader/asset?key=" + ENC + "&p=" +
          encodeURIComponent(img.dataset.epub);
        img.removeAttribute("data-epub");
        img.onerror = () => img.remove();
      });
      body.querySelectorAll("a[href^='#c']").forEach((a) => {
        a.dataset.jumpChapter = a.getAttribute("href").slice(2);
      });
      if (!linkCssEl) {
        linkCssEl = document.createElement("style");
        linkCssEl.id = "linkcss";
        document.head.insertBefore(linkCssEl, document.head.firstChild);
      }
      // our generated CSS is scoped to #page; retarget it at the popup
      linkCssEl.textContent = (bookCss + "\n" + (data.css || ""))
        .replace(/#page\b/g, "#linkpage");
      if (frag) {
        const target = body.querySelector('[id="' + CSS.escape(frag) + '"]') ||
          body.querySelector('[name="' + CSS.escape(frag) + '"]');
        if (target) target.scrollIntoView({ block: "start" });
      }
    } catch (e) {
      body.innerHTML = '<p class="msg">' + esc(e.message) + "</p>";
    }
  }

  /* ------------------------------ footnotes -------------------------- */
  // A footnote link opens its note in a small popup at the link, so the page
  // and the reading place stay. A note in another chapter is fetched and only
  // the target element is shown; a link that is not a footnote keeps the big
  // chapter sheet (openLink).
  let fnSeq = 0;
  let fnLink = null;
  function closeFootnote() {
    const pop = $("fnpop");
    if (pop) pop.classList.remove("on");
    fnLink = null;
    fnSeq++;
  }
  function fnPlace(anchor) {
    const pop = $("fnpop");
    if (!pop || !pop.classList.contains("on")) return;
    const pr = pop.getBoundingClientRect();
    const r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
    const vw = window.innerWidth, vh = window.innerHeight, m = 12, gap = 8;
    let left = r ? r.left : (vw - pr.width) / 2;
    let top = r ? r.bottom + gap : 80;
    left = Math.max(m, Math.min(vw - pr.width - m, left));
    if (r && top + pr.height > vh - m) {
      const up = r.top - pr.height - gap;
      top = up >= m ? up : Math.max(m, vh - pr.height - m);
    } else {
      top = Math.max(m, Math.min(vh - pr.height - m, top));
    }
    pop.style.left = Math.round(left) + "px";
    pop.style.top = Math.round(top) + "px";
  }
  function isFootnoteLink(a) {
    if (!a) return false;
    if (a.dataset.noteref) return true;
    const href = a.getAttribute("href") || "";
    const frag = (a.dataset.frag || (href.charAt(0) === "#" ? href.slice(1) : ""))
      .replace(/^#/, "");
    const text = (a.textContent || "").replace(/\s+/g, " ").trim();
    const marks = (a.className || "") + " " + (a.getAttribute("role") || "");
    if (/noteref|footnote|endnote|fnref/i.test(marks)) return true;
    if (!frag) return false;
    if (a.closest("sup") && text.length <= 12) return true;
    if (/^(fn|note|endnote|footnote|nt|en|noteref|fnref|ref)[-_]?[0-9a-z]*$/i.test(frag) &&
        text.length <= 16) return true;
    if (text.length <= 8 &&
        /^[\[\(]?\s*[\d*†‡§¶]+(\s*[-–,]\s*\d+)*\s*[\]\)]?$/.test(text)) return true;
    return false;
  }
  // The element that holds the note words for a fragment. An empty anchor
  // that only marks the spot hands back the block around it or its next
  // sibling, where the text really is.
  function fnNodeFrom(root, frag) {
    if (!root || !frag) return null;
    let el = null;
    try {
      el = root.querySelector('[id="' + CSS.escape(frag) + '"], [name="' + CSS.escape(frag) + '"]');
    } catch (e) { el = null; }
    if (!el) return null;
    let node = el;
    const words = (el.textContent || "").replace(/[\s\u2190-\u2193\u21a9\u21d0\uFE0E]/g, "");
    if (!words) {
      const blocks = ["LI", "P", "ASIDE", "DIV", "SECTION", "DD", "TD",
                      "BLOCKQUOTE", "FIGCAPTION"];
      let par = el.parentElement;
      while (par && par !== root && !blocks.includes(par.tagName)) {
        par = par.parentElement;
      }
      if (par && par !== root && (par.textContent || "").trim()) node = par;
      else if (el.nextElementSibling && (el.nextElementSibling.textContent || "").trim()) {
        node = el.nextElementSibling;
      }
    }
    const copy = node.cloneNode(true);
    // A second copy of the id would clash with the one on the page.
    copy.removeAttribute("id");
    copy.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
    return copy;
  }
  async function showFootnote(n, frag, anchor) {
    const pop = $("fnpop"), body = $("fnbody");
    if (!pop || !body || !frag) return;
    closeBars();
    fnLink = anchor;
    const mine = ++fnSeq;
    $("fntitle").textContent = "Note";
    body.innerHTML = '<p class="msg">Loading note…</p>';
    pop.classList.add("on");
    fnPlace(anchor);
    let root = null;
    if (Number(n) === Number(cur)) {
      root = page;
    } else {
      try {
        const got = await fetchChapter(Number(n));
        if (mine !== fnSeq) return;
        if (!got.data) throw new Error(got.error || "Could not open that note.");
        const tmp = document.createElement("div");
        tmp.innerHTML = got.data.html || "";
        tmp.querySelectorAll("img[data-epub]").forEach((img) => img.remove());
        root = tmp;
      } catch (err) {
        if (mine !== fnSeq) return;
        body.innerHTML = '<p class="msg">' + esc(err.message || "Could not open that note.") + "</p>";
        fnPlace(anchor);
        return;
      }
    }
    const note = fnNodeFrom(root, frag);
    if (!note) {
      // No such note here: the full chapter sheet can still show the place.
      if (Number(n) !== Number(cur)) { closeFootnote(); openLink(Number(n), frag); return; }
      body.innerHTML = '<p class="msg">This link has no note text here.</p>';
      fnPlace(anchor);
      return;
    }
    body.innerHTML = "";
    body.append(note);
    fnPlace(anchor);
  }

  /* ------------------------------ translation ------------------------ */
  const LANGS = [["hi", "Hindi"], ["mr", "Marathi"], ["gu", "Gujarati"],
    ["bn", "Bengali"], ["ta", "Tamil"], ["te", "Telugu"], ["kn", "Kannada"],
    ["ml", "Malayalam"], ["pa", "Punjabi"], ["ur", "Urdu"], ["es", "Spanish"],
    ["fr", "French"], ["de", "German"], ["pt", "Portuguese"], ["ar", "Arabic"],
    ["zh-CN", "Chinese"], ["ja", "Japanese"], ["ru", "Russian"], ["en", "English"]];

  function googleUrl(text, lang) {
    return "https://translate.google.com/?sl=auto&tl=" + encodeURIComponent(lang) +
      "&text=" + encodeURIComponent(text.slice(0, 1500)) + "&op=translate";
  }

  async function showTranslate(text) {
    const box = $("dict");
    const p = prefs();
    const lang = LANGS.some((l) => l[0] === p.lang) ? p.lang : "hi";
    const opts = LANGS.map(([v, label]) =>
      `<option value="${v}"${v === lang ? " selected" : ""}>${label}</option>`).join("");
    box.innerHTML = `<div class="dhead"><b>Translate</b>
        <select id="tlang" title="Translate into">${opts}</select>
        <button id="dclose" title="Close">×</button></div>
      <div id="dbody"><div class="tr-src">${esc(text)}</div>
        <p class="msg">Translating…</p></div>`;
    box.classList.add("on");
    $("dclose").onclick = hideDict;
    $("tlang").onchange = (e) => {
      const q = prefs(); q.lang = e.target.value; savePrefs(q);
      showTranslate(text);
    };
    try {
      const res = await fetch("/api/reader/translate?q=" +
        encodeURIComponent(text.slice(0, 1800)) + "&tl=" + encodeURIComponent(lang));
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Google Translate did not answer.");
      const body = $("dbody");
      if (!body) return;
      body.innerHTML = `<div class="tr-src">${esc(text)}</div>
        <div class="tr-out">${esc(data.text)}</div>
        <a class="wd" target="_blank" rel="noopener"
          href="${esc(googleUrl(text, lang))}">Open in Google Translate ↗</a>`;
      // The word asks, the translation answers - a language card, not a
      // dictionary one.
      dictSaveButton(String(text).replace(/\s+/g, " ").trim(), data.text,
        { kind: "translation", lang: lang });
    } catch (e) {
      const body = $("dbody");
      if (!body) return;
      body.innerHTML = `<p class="msg">${esc(e.message)}</p>
        <a class="wd" target="_blank" rel="noopener"
          href="${esc(googleUrl(text, lang))}">Try Google Translate in a new tab ↗</a>`;
    }
  }

  /* ---------------------- translate the page in view ------------------ */
  // The reading pane paints one page of the chapter. A caret at the two
  // corners of that pane gives exactly the text in view, so the translation
  // never touches the toolbar, the side panel or the rest of the chapter.
  let pageTransText = "";
  let pageTransOn = false;
  let ptMode = "page";      // "page" = full page, "sent" = bilingual sentences
  let ptHide = false;       // translations hidden by the eye button
  let ptTimer = 0;
  let ptToken = 0;
  let ptFrag = null;      // the page in view, cloned, pictures and all
  let ptCssEl = null;
  const ptCache = new Map();

  // Every block translated for this book is kept on disk, so a page turn, a
  // column change or a theme change redraws the band from the cache instead
  // of calling Google again for words you already saw. It also keeps working
  // after a short network drop. The list is capped: the oldest entry goes.
  const PT_STORE = "crawler.pt." + ENC;
  const PT_MAX = 400;
  let ptStore = null;

  function ptLoad() {
    if (ptStore) return ptStore;
    try {
      const v = JSON.parse(localStorage.getItem(PT_STORE));
      ptStore = v && typeof v === "object" && !Array.isArray(v) ? v : {};
    } catch (e) { ptStore = {}; }
    return ptStore;
  }

  function ptSaveStore() {
    try {
      const keys = Object.keys(ptStore);
      if (keys.length > PT_MAX) {
        keys.sort((a, b) => (ptStore[a].t || 0) - (ptStore[b].t || 0));
        keys.slice(0, keys.length - PT_MAX).forEach((k) => { delete ptStore[k]; });
      }
      localStorage.setItem(PT_STORE, JSON.stringify(ptStore));
    } catch (e) {
      // A full disk is not worth a broken page: start the list again.
      try { localStorage.removeItem(PT_STORE); } catch (e2) {}
      ptStore = {};
    }
  }

  // The text itself is too long to use as a key, so the key is a hash and the
  // length. Two different blocks would have to agree on both to clash.
  function ptHash(text) {
    let h = 5381;
    for (let i = 0; i < text.length; i++) {
      h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
    }
    return h.toString(36) + ":" + text.length.toString(36);
  }

  function ptStoreKey(lang, text) {
    return lang + ":" + (cur || 1) + ":" + ptHash(text);
  }

  function caretAt(x, y) {
    if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
    const p = document.caretPositionFromPoint
      && document.caretPositionFromPoint(x, y);
    if (!p) return null;
    const r = document.createRange();
    r.setStart(p.offsetNode, p.offset);
    return r;
  }

  // The part of the page that is in view: the clip of the scroll box and the
  // sheet, minus a small inset, so the toolbar and the side panel never get
  // into the translation.
  function pageClip() {
    const sc = $("scroller");
    const page = $("page");
    if (!sc || !page) return null;
    const r = sc.getBoundingClientRect();
    const pr = page.getBoundingClientRect();
    // The sheet's own box is only the first screen of a paged chapter: the
    // next pages are columns that overflow it to the right. Clamping the clip
    // to that box gave no clip at all after the first turn, which is why the
    // band said "No text in view" on every page but the first. The pane is the
    // real boundary; the rest of the page sits inside it.
    const cs = getComputedStyle(sc);
    const borderL = parseFloat(cs.borderLeftWidth) || 0;
    const borderR = parseFloat(cs.borderRightWidth) || 0;
    const padL = parseFloat(cs.paddingLeft) || 0;
    const padR = parseFloat(cs.paddingRight) || 0;
    const left = r.left + borderL + padL + 4;
    const right = r.right - borderR - padR - 4;
    // The top and foot stay with the sheet, so a page that ends above the pane
    // does not hand back text that is not on screen.
    const top = Math.max(r.top, pr.top) + 6;
    const bottom = Math.min(r.bottom, pr.bottom) - 6;
    if (right <= left || bottom <= top) return null;
    return { left: left, right: right, top: top, bottom: bottom };
  }

  // The band sits over the page, so the two caret probes would land in the
  // translation itself. Hide it for the probes, then show it again.
  function pageRange() {
    const ov = $("pagetrans");
    const wasOn = !!(ov && ov.classList.contains("on"));
    if (wasOn) ov.style.visibility = "hidden";
    try {
      return pageRangeFromCaret();
    } finally {
      if (wasOn) ov.style.visibility = "";
    }
  }

  function pageRangeFromCaret() {
    const c = pageClip();
    if (!c) return null;
    const start = caretAt(c.left, c.top);
    let end = null;
    // The foot of a page is often blank; walk up to the last line of text.
    for (let dy = 0; dy < 200 && !end; dy += 20) {
      end = caretAt(c.right, c.bottom - dy);
    }
    if (start && end) {
      const range = document.createRange();
      try {
        range.setStart(start.startContainer, start.startOffset);
        range.setEnd(end.startContainer, end.startOffset);
        if (range.toString().trim()) return range;
      } catch (e) { /* the probes missed - use the boxes */ }
    }
    return pageRangeFromRects();
  }

  // A caret probe can land outside the sheet (a blank foot, a turn in
  // flight), or both probes can fall on the same node. Then take the text
  // boxes that sit in the clip: the first one starts the page, the last one
  // ends it.
  function pageRangeFromRects() {
    const c = pageClip();
    const page = $("page");
    if (!c || !page) return null;
    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
    let first = null;
    let last = null;
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || !node.nodeValue.trim()) continue;
      const probe = document.createRange();
      probe.selectNodeContents(node);
      for (const r of probe.getClientRects()) {
        if (!r.width && !r.height) continue;
        if (r.right <= c.left || r.left >= c.right) continue;
        if (r.bottom <= c.top || r.top >= c.bottom) continue;
        if (!first) first = node;
        last = node;
      }
    }
    if (!first || !last) return null;
    const range = document.createRange();
    range.setStart(first, 0);
    range.setEnd(last, last.nodeValue.length);
    return range;
  }

  // Every block on the page, in reading order, one entry each: a paragraph,
  // a heading, a list item, a quote, a table cell. The translator gets each
  // block on its own, so the page keeps its shape instead of coming back as
  // one paragraph.
  const PT_BLOCK = "p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,dd,dt,td,th,figcaption";

  // The type a block shows on the page. A cloned node is not rendered, so its
  // computed style means nothing; these come from the live block.
  const PT_COPY = ["font-family", "font-size", "font-style", "font-variant",
    "font-weight", "line-height", "letter-spacing", "word-spacing",
    "text-align", "text-indent", "text-transform", "white-space",
    "margin-top", "margin-right", "margin-bottom", "margin-left",
    "padding-top", "padding-bottom", "padding-left", "padding-right",
    "border-left-width", "border-left-style", "border-left-color", "color"];

  function blockStyle(el) {
    const cs = getComputedStyle(el);
    return PT_COPY.map((k) => k + ":" + cs.getPropertyValue(k)).join(";");
  }

  // The inline parts of a block: a bold word, an italic word, a link. The
  // outermost one of each is a group, and the text nodes inside it share its
  // words. A block with nothing inline in it needs no plan.
  const PT_INLINE = "a,b,strong,em,i,u,s,span,sup,sub,small,mark,cite,q,code,abbr,ins,del,font";

  function ptPlan(el) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const parts = [];
    const groups = new Map();
    let n;
    while ((n = walk.nextNode())) {
      if (!n.nodeValue) continue;
      let top = null;
      for (let p = n.parentElement; p && p !== el; p = p.parentElement) {
        if (p.matches && p.matches(PT_INLINE)) top = p;
      }
      let part;
      if (top) {
        part = groups.get(top);
        if (!part) {
          part = { kind: "g", el: top, idx: groups.size, nodes: [] };
          groups.set(top, part);
          parts.push(part);
        }
      } else {
        const prev = parts[parts.length - 1];
        if (prev && prev.kind === "p") {
          part = prev;
        } else {
          part = { kind: "p", nodes: [] };
          parts.push(part);
        }
      }
      part.nodes.push(n);
    }
    if (!groups.size) return null;
    // The same words, with each inline part inside its own marker.
    const marked = parts.map((part) => {
      const body = part.nodes.map((nd) => nd.nodeValue).join("");
      return part.kind === "g"
        ? "<x" + part.idx + ">" + body + "</x" + part.idx + ">"
        : body;
    }).join("");
    return { parts: parts, marked: marked };
  }

  function pageBlocks() {
    const range = pageRange();
    ptFrag = null;
    if (!range) return [];
    const page = $("page");
    // The page is cloned whole, so the band can show it as it is: pictures,
    // tables, rules and spacing stay, and only the words are swapped.
    const frag = range.cloneContents();
    ptFrag = frag;
    const found = [];
    for (const el of frag.querySelectorAll(PT_BLOCK)) {
      let nested = false;
      let anc = el.parentElement;
      while (anc && anc !== frag) {
        if (anc.matches && anc.matches(PT_BLOCK)) { nested = true; break; }
        anc = anc.parentElement;
      }
      if (nested) continue;
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (!text) continue;
      const tag = el.tagName.toLowerCase();
      let list = "";
      if (tag === "li") {
        const par = el.parentElement;
        list = par && par.tagName === "OL" ? "ol" : "ul";
      }
      found.push({ el: el, tag: tag, text: text, list: list });
    }
    // The live blocks the range touches, in the same order, carry the type the
    // page shows. Pair them by position; if the counts differ (a range that
    // starts or ends inside a block), the classes still carry the book's CSS.
    const live = [];
    if (page) {
      for (const el of page.querySelectorAll(PT_BLOCK)) {
        if (!range.intersectsNode(el)) continue;
        let nested = false;
        let anc = el.parentElement;
        while (anc && anc !== page) {
          if (anc.matches && anc.matches(PT_BLOCK)) { nested = true; break; }
          anc = anc.parentElement;
        }
        if (!nested) live.push(el);
      }
    }
    // A block whose visible text is empty never reaches the clone list, so the
    // counts can differ by one. Pair by position when they match, and fall
    // back to the first live block that holds the same words.
    const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
    const blocks = found.map((b, i) => {
      let src = live.length === found.length ? live[i] : null;
      if (!src) {
        const probe = norm(b.text).slice(0, 24);
        src = live.find((el) => norm(el.textContent).includes(probe)) || null;
      }
      // The inline parts go to Google inside markers, so the answer says
      // which words belong to the bold word, the italic word or the link.
      const plan = ptPlan(b.el);
      return {
        tag: b.tag, text: b.text, list: b.list,
        cls: b.el.getAttribute("class") || "",
        sty: src ? blockStyle(src) : "",
        src: src, el: b.el, plan: plan, mark: plan ? plan.marked : "",
      };
    });
    if (!blocks.length) {
      const text = (frag.textContent || "").replace(/\s+/g, " ").trim();
      if (text) blocks.push({ tag: "p", text: text, list: "", cls: "", sty: "" });
    }
    return blocks;
  }

  // The server takes 4000 characters at a time, so a very long block goes in
  // pieces and comes back joined. Every answer is kept for the session: a page
  // turns back to the same words, and the second look is instant.
  async function ptOne(text, lang) {
    if (text.length > 3800) {
      const parts = [];
      let rest = text;
      while (rest.length > 3800) {
        let cut = rest.lastIndexOf(" ", 3800);
        if (cut < 1000) cut = 3800;
        parts.push(rest.slice(0, cut));
        rest = rest.slice(cut).replace(/^\s+/, "");
      }
      if (rest) parts.push(rest);
      const out = [];
      for (const part of parts) out.push(await ptOne(part, lang));
      return out.join(" ");
    }
    const key = lang + "\u0000" + text;
    if (ptCache.has(key)) return ptCache.get(key);
    const store = ptLoad();
    const saved = ptStoreKey(lang, text);
    if (store[saved] && typeof store[saved].x === "string") {
      if (ptCache.size > 600) ptCache.clear();
      ptCache.set(key, store[saved].x);
      return store[saved].x;
    }
    const res = await fetch("/api/reader/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text, lang: lang }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Google Translate did not answer.");
    const out = String(data.text || text);
    if (ptCache.size > 600) ptCache.clear();
    ptCache.set(key, out);
    store[saved] = { x: out, t: Date.now() };
    ptSaveStore();
    return out;
  }

  async function translateBlocks(blocks, lang) {
    const out = blocks.map((b) => b.text);
    let i = 0;
    let fail = null;
    const work = async () => {
      while (i < blocks.length) {
        const k = i++;
        // A long block goes to Google in pieces, and a piece can cut a
        // marker in two: then the plain words go, and the plan is skipped.
        const src = blocks[k].mark && blocks[k].mark.length <= 3700
          ? blocks[k].mark : blocks[k].text;
        try { out[k] = await ptOne(src, lang); }
        catch (e) { fail = fail || e; }
      }
    };
    // Four at a time: a page is a few blocks, and Google likes a steady rate.
    await Promise.all([work(), work(), work(), work()]);
    return { texts: out, fail: fail };
  }

  // The chapter's CSS is written for #page. The band shows a copy of the page,
  // so the same rules are repeated for #ptbody: pictures, tables, rules and
  // spacing then keep the shape they have in the book.
  function ptApplyCss() {
    const custom = String(prefs().customCss || "")
      .replace(/#page(?![A-Za-z0-9_-])/g, "#ptbody");
    const css = (((bookCss || "") + "\n" + (chapCssText || "") + "\n" + custom))
      .replace(/#page(?![A-Za-z0-9_-])/g, "#ptbody");
    if (!ptCssEl) {
      ptCssEl = document.createElement("style");
      ptCssEl.id = "ptcss";
      document.head.insertBefore(ptCssEl, document.head.firstChild);
    }
    ptCssEl.textContent = css;
  }

  function ptWords(text) {
    return String(text || "").trim().split(/\s+/).filter(Boolean);
  }

  const PT_INLINE_TAG = /<\/?x\d+>/g;

  // Markers stay in the answer only if Google kept them in order. Anything
  // else (a lost tag, a moved tag) drops the plan and the words are shared
  // out by length, which still keeps the block in one piece.
  function ptFill(plan, text) {
    const groups = plan.parts.filter((p) => p.kind === "g");
    const marks = [];
    let cur = 0;
    for (const g of groups) {
      const open = "<x" + g.idx + ">";
      const close = "</x" + g.idx + ">";
      const a = text.indexOf(open, cur);
      const b = a < 0 ? -1 : text.indexOf(close, a + open.length);
      if (a < 0 || b < 0) return false;
      marks.push({ g: g, a: a, body: text.slice(a + open.length, b) });
      cur = b + close.length;
    }
    // The words outside the marked parts go to the plain runs between them.
    let from = 0;
    for (const part of plan.parts) {
      const mark = part.kind === "g" ? marks.find((m) => m.g === part) : null;
      if (mark) {
        ptSpread(part.nodes, ptClean(mark.body));
        from = mark.a + ("<x" + part.idx + ">").length + mark.body.length
          + ("</x" + part.idx + ">").length;
        continue;
      }
      const nextMark = marks.find((m) => m.a >= from);
      const end = nextMark ? nextMark.a : text.length;
      ptSpread(part.nodes, ptClean(text.slice(from, end)));
      from = end;
    }
    return true;
  }

  function ptClean(text) {
    return String(text || "").replace(PT_INLINE_TAG, " ");
  }

  // Share the words of one run over the text places it came from, in the same
  // amount, so every place keeps the width of the words it held.
  function ptSpread(nodes, text) {
    const words = ptWords(text);
    const weights = nodes.map((nd) => ptWords(nd.nodeValue).length);
    const total = weights.reduce((a, b) => a + b, 0);
    // Nothing to share it out by: the first place takes it all.
    if (!total) {
      nodes[0].nodeValue = words.join(" ");
      for (let i = 1; i < nodes.length; i++) nodes[i].nodeValue = "";
      return;
    }
    const last = weights.reduce((best, w, i) => (w > weights[best] ? i : best), 0);
    let at = 0;
    nodes.forEach((nd, i) => {
      const orig = nd.nodeValue || "";
      let body = "";
      if (at < words.length) {
        if (i === last) {
          body = words.slice(at).join(" ");
          at = words.length;
        } else {
          let take = Math.round(words.length * weights[i] / total);
          // A part that held words gets at least one of the new words.
          if (weights[i] && take < 1) take = 1;
          take = Math.min(take, words.length - at);
          body = take ? words.slice(at, at + take).join(" ") : "";
          at += take;
        }
      }
      // The space between two parts stays where the book had one, so two
      // parts never run one word into the next.
      const lead = /^\s/.test(orig) ? " " : "";
      const trail = /\s$/.test(orig) ? " " : "";
      nd.nodeValue = lead + body + trail;
    });
  }

  // The words change, the block stays. The inline parts of a block (a bold
  // word, an italic word, a link) go to Google inside markers, so the answer
  // says which words belong to which part. The emphasis and the link then sit
  // under their own words, and the pictures and line breaks never move.
  function ptSetText(el, text, plan) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n;
    while ((n = walk.nextNode())) nodes.push(n);
    if (!nodes.length) {
      el.appendChild(document.createTextNode(ptClean(text)));
      return;
    }
    if (plan && ptFill(plan, text)) return;
    ptSpread(nodes, ptClean(text));
  }

  // The translation wears the page's own shape: the cloned page goes in whole,
  // and each block keeps its pictures and layout while its words are swapped.
  // The old way built the band from the text alone, so every image vanished.
  function renderPageTrans(blocks, texts) {
    const body = $("ptbody");
    if (!body) return;
    body.textContent = "";
    const frag = ptFrag;
    ptFrag = null;
    if (frag && blocks.length && blocks.every((b) => b.el)) {
      body.appendChild(frag);
      blocks.forEach((b, k) => {
        if (b.cls) b.el.className = b.cls;
        if (b.sty) b.el.setAttribute("style", b.sty);
        ptSetText(b.el, texts[k], b.plan);
        // The block it came from, so a highlight made here can mark the book.
        b.el._ptBlock = b;
      });
    } else {
      // A page with no blocks at all: fall back to plain paragraphs.
      let list = null;
      blocks.forEach((b, k) => {
        let el;
        if (b.tag === "li") {
          if (!list || list.tagName.toLowerCase() !== b.list) {
            list = document.createElement(b.list || "ul");
            body.appendChild(list);
          }
          el = document.createElement("li");
          list.appendChild(el);
        } else {
          list = null;
          const flat = /^(td|th|dd|dt|figcaption)$/.test(b.tag);
          el = document.createElement(flat ? "p" : b.tag);
          body.appendChild(el);
        }
        el.textContent = ptClean(texts[k]);
        if (b.cls) el.className = b.cls;
        if (b.sty) el.setAttribute("style", b.sty);
        el._ptBlock = b;
      });
    }
    if (!body.childNodes.length) {
      body.innerHTML = '<p class="pt-msg">No text to show.</p>';
    }
    body.scrollTop = 0;
  }

  /* ------------------- bilingual sentence-by-sentence mode ------------- */
  // The same page, but each sentence carries its translation right under it.
  // The band already holds a copy of the page, so its shape, page turns and
  // cache stay the same; only the wording splits by sentence here.
  const BS_ABBR = /^(?:dr|mr|mrs|ms|jr|sr|st|prof|vs|etc|no|fig|ch|vol|pp|p|a\.m|p\.m|u\.s|u\.k|inc|ltd|co|rev|gen|col|lt|sgt|capt|ed|eds|approx|dept|est|tel|ext|cf|al|resp)$/i;

  // Sentence ends in the raw text of a block: . ! ? … and dots that go with
  // them, with closing quotes kept with the sentence. A short form (Dr.,
  // Mr., p.), an initial (J.) and a decimal (3.14) do not end a sentence, and
  // an ellipsis in mid-sentence only ends it when a capital, digit or quote
  // follows.
  function bsRanges(raw) {
    const s = String(raw || "");
    const out = [];
    const closes = "\"'”’»)]}";
    let start = 0;
    let i = 0;
    const push = (a, b) => {
      while (a < b && /\s/.test(s[a])) a++;
      while (b > a && /\s/.test(s[b - 1])) b--;
      if (b > a) out.push({ a: a, b: b });
    };
    while (i < s.length) {
      const c = s[i];
      if (c !== "." && c !== "!" && c !== "?" && c !== "…") { i++; continue; }
      let j = i + 1;
      while (j < s.length && /[.!?…]/.test(s[j])) j++;
      while (j < s.length && (closes.includes(s[j]) || s[j] === "…")) j++;
      if (j < s.length && !/\s/.test(s[j])) { i = j; continue; }
      if (c === ".") {
        const head = s.slice(0, i).match(/[A-Za-z.]+$/);
        const tok = head ? head[0] : "";
        if (tok && BS_ABBR.test(tok)) { i = j; continue; }
        if (/^[A-Za-z]\.(?:\s|$)/.test(s.slice(j))) { i = j; continue; }
        if (/^[A-Z]$/.test(tok) && /^\s*["“'‘(\[]?[A-Z]/.test(s.slice(j))) {
          i = j;
          continue;
        }
        if (i > 0 && /\d/.test(s[i - 1]) && /\d/.test(s[i + 1] || "")) {
          i = j;
          continue;
        }
      }
      let k = j;
      while (k < s.length && /\s/.test(s[k])) k++;
      if (k >= s.length) { i = j; continue; }
      const run = s.slice(i, j).replace(/["'”’»)\]}]+$/, "");
      const next = s[k];
      if ((run.includes("…") || run === "..." || run === "..") &&
          !/[A-Z0-9"“'‘(\[]/.test(next)) { i = j; continue; }
      push(start, j);
      start = k;
      i = k;
    }
    push(start, s.length);
    return out;
  }

  // A character offset of the block's raw text, as a node and an offset.
  function bsPoint(list, off, end) {
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (end ? (off > t.s && off <= t.e) : (off >= t.s && off < t.e)) {
        return [t.n, off - t.s];
      }
    }
    return null;
  }

  // Split one block into sentence pairs inside the cloned page. Each original
  // sentence is cut out with its own bold, italic or link, so the book's marks
  // stay on the words they belong to; the translation goes in a span right
  // under the sentence.
  function bsPairs(el, raw, made) {
    const ranges = bsRanges(raw);
    if (!ranges.length) return;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const list = [];
    let acc = 0;
    let nd;
    while ((nd = walk.nextNode())) {
      const len = nd.nodeValue.length;
      if (len) list.push({ n: nd, s: acc, e: acc + len });
      acc += len;
    }
    if (!list.length) return;
    const sents = [];
    ranges.forEach((r) => {
      const a = bsPoint(list, r.a, false);
      const b = bsPoint(list, r.b, true);
      if (!a || !b) return;
      const rg = document.createRange();
      try { rg.setStart(a[0], a[1]); rg.setEnd(b[0], b[1]); }
      catch (e) { return; }
      const src = rg.toString().replace(/\s+/g, " ").trim();
      if (!src) return;
      sents.push({ frag: rg.cloneContents(), src: src });
    });
    if (!sents.length) return;
    el.textContent = "";
    sents.forEach((snt) => {
      const pair = document.createElement("span");
      pair.className = "bs-pair";
      const src = document.createElement("span");
      src.className = "bs-src";
      src.appendChild(snt.frag);
      const tr = document.createElement("span");
      tr.className = "bs-tr";
      tr.textContent = "Translating…";
      const rm = document.createElement("span");
      rm.className = "bs-rm";
      pair.appendChild(src);
      pair.appendChild(tr);
      pair.appendChild(rm);
      el.appendChild(pair);
      el.appendChild(document.createTextNode(" "));
      made.push({ src: snt.src, tr: tr, rm: rm });
    });
  }

  // Only the innermost blocks hold sentences: a quote or a list item with a
  // paragraph inside is a box around that paragraph, not a block of its own.
  function bsBlocks(frag) {
    const list = [];
    for (const el of frag.querySelectorAll(PT_BLOCK)) {
      if (el.querySelector(PT_BLOCK)) continue;
      const tag = el.tagName.toLowerCase();
      if (tag === "pre") continue;
      const raw = el.textContent || "";
      if (!raw.trim()) continue;
      list.push({ el: el, tag: tag, raw: raw });
    }
    return list;
  }

  // Transliteration comes back with the translation in the same request, so
  // there is no second call. A Latin-script target has none, and the line is
  // left out then.
  const ptTrCache = new Map();

  async function ptOneTr(text, lang) {
    if (text.length > 3800) {
      return { x: await ptOne(text, lang), r: "" };
    }
    const key = lang + "\u0000" + text;
    if (ptTrCache.has(key)) return ptTrCache.get(key);
    const store = ptLoad();
    const saved = ptStoreKey(lang, text);
    const ent = store[saved];
    if (ent && typeof ent.x === "string" && typeof ent.r === "string") {
      const val = { x: ent.x, r: ent.r };
      if (ptTrCache.size > 600) ptTrCache.clear();
      ptTrCache.set(key, val);
      return val;
    }
    const res = await fetch("/api/reader/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text, lang: lang }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Google Translate did not answer.");
    const val = { x: String(data.text || text), r: String(data.translit || "") };
    if (ptTrCache.size > 600) ptTrCache.clear();
    ptTrCache.set(key, val);
    store[saved] = { x: val.x, r: val.r, t: Date.now() };
    ptSaveStore();
    return val;
  }

  // One request per sentence, four at a time, the same cache as the page mode.
  // A sentence that fails keeps its mark and retries on the next view.
  function bsFill(made, lang, token) {
    let i = 0;
    const work = async () => {
      while (i < made.length) {
        const k = i++;
        const item = made[k];
        try {
          const out = await ptOneTr(item.src, lang);
          if (token !== ptToken) return;
          item.tr.textContent = out.x;
          const rm = out.r.trim();
          item.rm.textContent = rm && rm.toLowerCase() !== out.x.trim().toLowerCase()
            ? rm : "";
        } catch (e) {
          if (token !== ptToken) return;
          item.tr.textContent = "Translation failed";
          item.tr.classList.add("bs-err");
          item.tr.title = e.message || "Translation failed.";
        }
      }
    };
    Promise.all([work(), work(), work(), work()]).catch(() => {});
  }

  function drawBilingual(lang, token) {
    const body = $("ptbody");
    if (!body) return;
    const frag = ptFrag;
    ptFrag = null;
    body.textContent = "";
    body.classList.toggle("pt-hide-tr", ptHide);
    // The blocks are found before the copy moves into the band: appending a
    // fragment empties it, and then there would be nothing left to split.
    const list = frag ? bsBlocks(frag) : [];
    if (frag) body.appendChild(frag);
    const made = [];
    list.forEach((b) => { bsPairs(b.el, b.raw, made); });
    if (!made.length) {
      body.innerHTML = '<p class="pt-msg">No text to show.</p>';
    }
    body.scrollTop = 0;
    if (made.length) bsFill(made, lang, token);
  }

  // The band's own controls: the mode buttons, the title and the eye button
  // that hides or shows every translation in the bilingual view.
  function setPtChrome() {
    const title = $("pttitle");
    if (title) title.textContent = ptMode === "sent" ? "Bilingual sentences" : "Page translation";
    const pageBtn = $("ptmodepage");
    const sentBtn = $("ptmodesent");
    if (pageBtn) pageBtn.setAttribute("aria-pressed", ptMode === "page" ? "true" : "false");
    if (sentBtn) sentBtn.setAttribute("aria-pressed", ptMode === "sent" ? "true" : "false");
    const eye = $("pteye");
    if (eye) {
      const shown = ptMode === "sent" && !ptHide;
      eye.hidden = ptMode !== "sent";
      eye.setAttribute("aria-pressed", shown ? "true" : "false");
      const label = shown ? "Hide all translations" : "Show all translations";
      eye.title = label;
      eye.setAttribute("aria-label", label);
    }
    const body = $("ptbody");
    if (body) body.classList.toggle("pt-hide-tr", ptMode === "sent" && ptHide);
  }

  function ptReturnFocus() {
    const band = $("ptbody");
    if (!band) return;
    try { band.focus({ preventScroll: true }); } catch (e) { band.focus(); }
  }

  function setPtMode(mode) {
    ptMode = mode === "sent" ? "sent" : "page";
    const p = prefs();
    p.ptmode = ptMode;
    savePrefs(p);
    setPtChrome();
    drawPageTrans();
  }

  async function drawPageTrans() {
    const ov = $("pagetrans");
    const body = $("ptbody");
    if (!ov || !body || !pageTransOn) return;
    const p = prefs();
    const lang = LANGS.some((l) => l[0] === p.lang) ? p.lang : "hi";
    ptApplyCss();
    const blocks = pageBlocks();
    const token = ++ptToken;
    if (!blocks.length) {
      body.innerHTML = '<p class="pt-msg">No text in view.</p>';
      return;
    }
    pageTransText = blocks.map((b) => b.text).join("\n\n");
    // The page's own body classes (a Calibre style sheet, a font, alignment)
    // move to the band, so the chapter's CSS reaches the translation.
    const pg = $("page");
    if (pg) {
      const keep = Array.from(pg.classList).filter((c) =>
        c !== "spread" && c !== "empty" && c !== "coverpage" &&
        !c.startsWith("turn-") && !c.startsWith("fade-"));
      body.className = "pt-body" + (keep.length ? " " + keep.join(" ") : "");
      // The sheet's own type and margins, for the words that have no block of
      // their own and for the space around them. Every reader setting writes
      // these on the page, so the band follows each one.
      const pc = getComputedStyle(pg);
      ["font-family", "font-size", "font-weight", "font-style",
        "line-height", "letter-spacing", "word-spacing", "color",
        "text-align", "padding-top", "padding-right", "padding-bottom",
        "padding-left", "column-count", "column-gap"].forEach((k) => {
        const v = pc.getPropertyValue(k);
        if (v) body.style.setProperty(k, v);
      });
      // A spread uses the whole pane, so the band does too. The page's own
      // column count then fills it the way the chapter does.
      const cc = parseInt(pc.getPropertyValue("column-count"), 10);
      body.style.maxWidth = cc > 1 ? "none" : "";
    }
    if (ptMode === "sent") { drawBilingual(lang, token); return; }
    body.innerHTML = '<p class="pt-msg">Translating…</p>';
    const got = await translateBlocks(blocks, lang);
    if (token !== ptToken) return;   // a newer page has the floor
    renderPageTrans(blocks, got.texts);
    if (got.fail) toast(got.fail.message);
  }

  // The page turns, the translation follows it: a short pause, then the new
  // page's own blocks. That is what keeps the reading going page after page.
  function ptFollow() {
    if (!pageTransOn) return;
    clearTimeout(ptTimer);
    ptTimer = setTimeout(() => {
      if (!pageTransOn) return;
      placePageTrans();
      drawPageTrans();
    }, 650);
  }

  // The band is a copy of the page, so it must follow a changed setting: line
  // spacing, paragraph spacing, font, size, margins and colour all come from
  // the live page each time it draws. A short wait lets a slider finish.
  let ptRestyleTimer = 0;
  window.__ptRefresh = () => {
    if (!pageTransOn) return;
    clearTimeout(ptRestyleTimer);
    ptRestyleTimer = setTimeout(() => {
      if (!pageTransOn) return;
      placePageTrans();
      drawPageTrans();
    }, 260);
  };

  function closePageTrans() {
    pageTransOn = false;
    ptToken++;
    clearTimeout(ptTimer);
    const ov = $("pagetrans");
    if (ov) { ov.hidden = true; ov.classList.remove("on"); }
    const body = $("ptbody");
    if (body) body.textContent = "";
    pageTransText = "";
  }

  function placePageTrans() {
    const ov = $("pagetrans");
    const sc = $("scroller");
    if (!ov || !sc) return;
    const r = sc.getBoundingClientRect();
    ov.style.left = r.left + "px";
    ov.style.top = r.top + "px";
    ov.style.width = r.width + "px";
    ov.style.height = r.height + "px";
  }

  function showPageTrans() {
    const ov = $("pagetrans");
    if (!ov) return;
    if (!pageBlocks().length) { toast("No text in view to translate."); return; }
    pageTransOn = true;
    const p = prefs();
    ptMode = p.ptmode === "sent" ? "sent" : "page";
    ptHide = false;
    const lang = LANGS.some((l) => l[0] === p.lang) ? p.lang : "hi";
    $("ptlang").innerHTML = LANGS.map(([v, label]) =>
      '<option value="' + v + '"' + (v === lang ? " selected" : "") + ">" +
      label + "</option>").join("");
    placePageTrans();
    ov.hidden = false;
    ov.classList.add("on");
    setPtChrome();
    // The band takes the keyboard. Without this the button that opened it
    // keeps focus, so Space pressed that button again and the page did not
    // turn. The translation is not a control: it only needs the keys.
    const band = $("ptbody");
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (band) {
      band.setAttribute("tabindex", "-1");
      try { band.focus({ preventScroll: true }); } catch (e) { band.focus(); }
    }
    drawPageTrans();
  }

  const transBtn = $("transpagebtn");
  if (transBtn) transBtn.onclick = showPageTrans;
  const ptLang = $("ptlang");
  if (ptLang) ptLang.onchange = (e) => {
    const p = prefs(); p.lang = e.target.value; savePrefs(p);
    drawPageTrans();
    // Back to the band, so Space turns the page again after a language pick.
    e.target.blur();
    const band = $("ptbody");
    if (band) band.focus({ preventScroll: true });
  };
  const ptEye = $("pteye");
  if (ptEye) ptEye.onclick = () => {
    ptHide = !ptHide;
    setPtChrome();
    ptEye.blur();
    ptReturnFocus();
  };
  const ptModePage = $("ptmodepage");
  if (ptModePage) ptModePage.onclick = () => {
    setPtMode("page");
    ptModePage.blur();
    ptReturnFocus();
  };
  const ptModeSent = $("ptmodesent");
  if (ptModeSent) ptModeSent.onclick = () => {
    setPtMode("sent");
    ptModeSent.blur();
    ptReturnFocus();
  };
  const ptClose = $("ptclose");
  if (ptClose) ptClose.onclick = closePageTrans;
  window.addEventListener("resize", () => {
    if (!pageTransOn) return;
    placePageTrans();
    ptFollow();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("pagetrans") && !$("pagetrans").hidden) {
      closePageTrans();
    }
  });
  const scrollerTrans = $("scroller");
  if (scrollerTrans) {
    // A key turn, the toolbar's own page buttons and the wheel all move the
    // scroll box: wait for it to settle, then translate the page it stopped on.
    scrollerTrans.addEventListener("scroll", () => { if (pageTransOn) ptFollow(); },
      { passive: true });
  }

  // The band is not a reader of its own. The wheel turns the page under it
  // once the translation no longer scrolls, and a click at either edge turns
  // it the way the reading pane does. The keys already work, because the
  // reader listens for them on the document.
  let ptWheelLock = 0;
  let ptEdgeTurn = null;
  const ptOv = $("pagetrans");
  if (ptOv) {
    // A key press inside the band still belongs to the reader, and the page
    // turns as it does in the pane. Space is the one key a focused control
    // would eat, so the band keeps it for a page turn.
    ptOv.addEventListener("keydown", (e) => {
      const el = e.target;
      const inControl = el && el.closest && el.closest("button,input,textarea,select,a");
      if (inControl || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === " ") { e.preventDefault(); step(1); }
    });
    ptOv.addEventListener("wheel", (e) => {
      if (!pageTransOn) return;
      const body = $("ptbody");
      const down = (e.deltaY || e.deltaX) > 0;
      const max = body ? body.scrollHeight - body.clientHeight : 0;
      const atEnd = down ? (body.scrollTop >= max - 2)
        : (body.scrollTop <= 2);
      if (max > 2 && !atEnd) return;   // the translation itself scrolls
      const now = Date.now();
      e.preventDefault();
      if (now < ptWheelLock) return;
      ptWheelLock = now + 420;
      step(down ? 1 : -1);
    }, { passive: false });

    ptOv.addEventListener("click", (e) => {
      if (!pageTransOn) return;
      if (e.target.closest("a,button,input,textarea,select")) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      if (e.detail > 1) { clearTimeout(ptEdgeTurn); ptEdgeTurn = null; return; }
      const r = scrollerTrans.getBoundingClientRect();
      if (!r.width) return;
      const frac = (e.clientX - r.left) / r.width;
      const dir = frac < 0.12 ? -1 : frac > 0.88 ? 1 : 0;
      if (!dir) return;
      clearTimeout(ptEdgeTurn);
      ptEdgeTurn = setTimeout(() => { ptEdgeTurn = null; step(dir); }, 280);
    });
  }

  /* ------------------------------ highlights ------------------------- */
  // The character offset where line `k` of a text node begins. The node's rects
  // are its lines in reading order, so "this character is at or after line k"
  // rises once and can be searched by halves. No caret API: a caret at the top
  // of a line snaps to the end of the line above it, which put a fold a line
  // (and sometimes a page) away from the words it was made on.
  function offsetOfLine(node, rects, k) {
    const n = node.data.length;
    if (!n) return 0;
    const lineOf = (at) => {
      let q = null;
      try {
        const r = document.createRange();
        r.setStart(node, at);
        r.setEnd(node, Math.min(n, at + 1));
        q = r.getBoundingClientRect();
      } catch (e) { return -1; }
      if (!q || (!q.width && !q.top && !q.left)) return -1;
      for (let i = 0; i < rects.length; i++) {
        const f = rects[i];
        if (q.top >= f.top - 1 && q.bottom <= f.bottom + 1 && q.left >= f.left - 2) {
          return i;
        }
      }
      // A space at a line break sits between the two lines: treat it as the
      // line it was written on.
      for (let i = rects.length - 1; i >= 0; i--) {
        if (rects[i].top <= q.top + 1) return i;
      }
      return 0;
    };
    let lo = 0, hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (lineOf(mid) < k) lo = mid + 1; else hi = mid;
    }
    return Math.min(lo, n);
  }

  // A caret (collapsed range) at the start of a text fragment reports the end
  // of the fragment before it — in a multi-column page that is a whole column
  // away, which is how a fold used to land on the page before its own. Measure
  // the first character of the fragment instead: that is the box on screen.
  function charRect(node, at) {
    if (!node || node.nodeType !== 3) return null;
    const n = node.data.length;
    if (!n) return null;
    const a = Math.max(0, Math.min(Number(at) || 0, n - 1));
    try {
      const r = document.createRange();
      r.setStart(node, a);
      r.setEnd(node, Math.min(n, a + 1));
      const rr = r.getBoundingClientRect();
      if (rr && (rr.width || rr.top || rr.left)) return rr;
    } catch (e) {}
    return null;
  }

  function nodeAt(path) {
    let n = page;
    for (let i = 0; i < path.length; i++) {
      if (!n) return null;
      n = n.childNodes[path[i]];
    }
    return n;
  }

  function pathOf(node) {
    const path = [];
    let n = node;
    while (n && n !== page) {
      const parent = n.parentNode;
      if (!parent) return null;
      path.unshift(Array.prototype.indexOf.call(parent.childNodes, n));
      n = parent;
    }
    return n === page ? path : null;
  }

  function posOf(node, offset) {
    const path = node === page ? [] : pathOf(node);
    if (!path) return null;
    return { path: path, offset: offset };
  }

  function resolveRange(start, end) {
    try {
      const a = nodeAt(start.path);
      const b = nodeAt(end.path);
      if (!a || !b) return null;
      const aMax = a.nodeType === 3 ? a.data.length : a.childNodes.length;
      const bMax = b.nodeType === 3 ? b.data.length : b.childNodes.length;
      const r = document.createRange();
      r.setStart(a, Math.min(start.offset, aMax));
      r.setEnd(b, Math.min(end.offset, bMax));
      return r;
    } catch (e) {
      return null;
    }
  }

  // A highlight's colour is one of the four presets or any #rrggbb the reader
  // picked. The presets are stylesheet rules; a colour of their own gets a rule
  // written here, because ::highlight() names cannot be made up on the fly.
  function hlStyleOf(a) {
    return a && a.style === "underline" ? "underline"
      : a && a.style === "squiggly" ? "squiggly" : "highlight";
  }
  function hlName(color, style) {
    let base;
    if (HL.includes(color)) base = "crawler-" + color;
    else if (isHex(color)) base = "crawler-hl-" + color.slice(1).toLowerCase();
    else return null;
    if (style === "underline") return base + "-u";
    if (style === "squiggly") return base + "-s";
    return base;
  }
  function hexToRgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  let hlCustomUsed = [];
  function applyHighlights(preferQuote) {
    // PDF page highlights do not use CSS ::highlight ranges; they are boxes
    // painted over each page, so they are refreshed here as well.
    pdfPaintHighlights();
    live = [];
    st.annotations.forEach((a) => {
      if (a.kind !== "highlight" || a.chapter !== cur) return;
      // Breeze hint spans change the text nodes, so old paths can point at
      // other words. While Breeze is on, find highlights by their quote.
      let range = ((preferQuote || breezeOn()) && a.quote) ? rangeForQuote(a.quote) : null;
      if ((!range || range.collapsed) && a.start && a.end) {
        range = resolveRange(a.start, a.end);
      }
      if (!range || range.collapsed) range = rangeForQuote(a.quote);
      if (!range || range.collapsed) return;
      live.push({ ann: a, range: range });
    });
    if (!window.CSS || !CSS.highlights || !window.Highlight) return;
    HL.forEach((c) => {
      CSS.highlights.delete("crawler-" + c);
      CSS.highlights.delete("crawler-" + c + "-u");
      CSS.highlights.delete("crawler-" + c + "-s");
    });
    hlCustomUsed.forEach((n) => CSS.highlights.delete(n));
    hlCustomUsed = [];
    const groups = {};
    live.forEach(({ ann: a, range: range }) => {
      const name = hlName(a.color, hlStyleOf(a));
      if (!name) return;
      (groups[name] || (groups[name] = [])).push(range);
    });
    const presetNames = HL.flatMap((c) => ["crawler-" + c, "crawler-" + c + "-u", "crawler-" + c + "-s"]);
    const custom = Object.keys(groups).filter((n) => !presetNames.includes(n));
    let sheet = document.getElementById("hlcustomcss");
    if (custom.length) {
      if (!sheet) {
        sheet = document.createElement("style");
        sheet.id = "hlcustomcss";
        document.head.appendChild(sheet);
      }
      sheet.textContent = custom.map((n) => {
        let base = n; let style = "highlight";
        if (base.endsWith("-u")) { base = base.slice(0, -2); style = "underline"; }
        else if (base.endsWith("-s")) { base = base.slice(0, -2); style = "squiggly"; }
        const hex = "#" + base.slice("crawler-hl-".length);
        if (style === "highlight") {
          return `::highlight(${n}){background-color:${hexToRgba(hex, 0.5)};color:inherit}`;
        }
        const kind = style === "underline" ? "solid" : "wavy";
        return `::highlight(${n}){background-color:transparent;text-decoration-line:underline;` +
          `text-decoration-style:${kind};text-decoration-color:${hexToRgba(hex, 0.95)};` +
          `text-decoration-thickness:2px}`;
      }).join("\n");
    } else if (sheet) {
      sheet.textContent = "";
    }
    Object.keys(groups).forEach((n) => {
      CSS.highlights.set(n, new Highlight(...groups[n]));
    });
    hlCustomUsed = custom;
  }

  // A highlight imported from Moon+ has its words but no place on the page:
  // the place is a node path, and those exist only once a chapter is drawn.
  // Find the words here, keep the paths, and the mark paints from now on.
  function pageTextIndex() {
    const chars = [], nodes = [], at = [];
    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const data = node.data;
      for (let i = 0; i < data.length; i++) {
        if (/\s/.test(data[i])) {
          if (chars.length && chars[chars.length - 1] !== " ") {
            chars.push(" "); nodes.push(node); at.push(i);
          }
        } else {
          chars.push(data[i]); nodes.push(node); at.push(i);
        }
      }
    }
    return { str: chars.join(""), nodes: nodes, at: at };
  }

  function flatText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function rangeForQuote(quote) {
    const want = flatText(quote);
    if (want.length < 3) return null;
    const idx = pageTextIndex();
    if (!idx.str) return null;
    const hit = idx.str.toLowerCase().indexOf(want.toLowerCase());
    if (hit < 0) return null;
    const last = hit + want.length - 1;
    const a = idx.nodes[hit], b = idx.nodes[last];
    if (!a || !b) return null;
    try {
      const r = document.createRange();
      r.setStart(a, Math.min(idx.at[hit], a.data.length));
      r.setEnd(b, Math.min(idx.at[last] + 1, b.data.length));
      return r.collapsed ? null : r;
    } catch (e) { return null; }
  }

  async function anchorLooseHighlights() {
    const loose = (st.annotations || []).filter((a) =>
      a.kind === "highlight" && a.chapter === cur && a.quote &&
      (!a.start || !a.end));
    if (!loose.length) return;
    let saved = 0;
    for (const ann of loose) {
      const range = rangeForQuote(ann.quote);
      if (!range) continue;
      const start = posOf(range.startContainer, range.startOffset);
      const end = posOf(range.endContainer, range.endOffset);
      if (!start || !end) continue;
      try {
        const data = await api("/api/reader/annotation",
          { key: KEY, op: "update", id: ann.id, patch: { start: start, end: end } });
        st = data.state; renderProgressMarks();
        saved++;
      } catch (e) { /* the next visit tries again */ }
    }
    if (saved) { applyHighlights(); renderMarks(); }
  }

  // A fold brought in from Moon+ Reader carries the words of its page but no
  // place in the markup, because that place only exists in a browser. The
  // first time its chapter is shown the words are found on the page and the
  // fold is saved with an anchor, so a change of font or columns keeps it true.
  function anchorAtWords(words) {
    const want = flatText(words);
    if (want.length < 4) return null;
    const idx = pageTextIndex();
    if (!idx.str) return null;
    // Try the full phrase first, then shorter prefixes: Moon+ words can carry
    // a trailing difference (a smart quote, an extra space) that breaks an
    // exact match, so a shorter prefix still lands on the right line.
    const parts = want.split(/\s+/).filter(Boolean);
    const candidates = [want];
    if (parts.length > 6) candidates.push(parts.slice(0, 6).join(" "));
    if (parts.length > 4) candidates.push(parts.slice(0, 4).join(" "));
    if (parts.length > 2) candidates.push(parts.slice(0, 2).join(" "));
    for (let c = 0; c < candidates.length; c++) {
      const cand = candidates[c];
      if (!cand || cand.length < 4) continue;
      const hit = idx.str.toLowerCase().indexOf(cand.toLowerCase());
      if (hit < 0) continue;
      const node = idx.nodes[hit];
      if (!node || !node.data) continue;
      const at = Math.min(idx.at[hit], node.data.length);
      const pos = posOf(node, at);
      if (!pos) continue;
      pos.text = node.data.slice(at, at + 32);
      // No vertical hint: the words themselves place the fold. A hint measured
      // here would describe the whole chapter, not the page the corner names.
      pos.dy = 0;
      return pos;
    }
    // Last resort: match ignoring all whitespace and punctuation, so a
    // difference in spacing or a quote mark cannot defeat the anchor.
    const normNeedle = want.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (normNeedle.length < 6) return null;
    const normChars = [];
    const normMap = [];
    for (let i = 0; i < idx.str.length; i++) {
      const ch = idx.str[i];
      if (/[a-z0-9]/i.test(ch)) { normChars.push(ch.toLowerCase()); normMap.push(i); }
    }
    const normHay = normChars.join("");
    const nhit = normHay.indexOf(normNeedle.slice(0, Math.min(normNeedle.length, 48)));
    if (nhit < 0) return null;
    const origIdx = normMap[nhit];
    const node = idx.nodes[origIdx];
    if (!node || !node.data) return null;
    const at = Math.min(idx.at[origIdx], node.data.length);
    const pos = posOf(node, at);
    if (!pos) return null;
    pos.text = node.data.slice(at, at + 32);
    pos.dy = 0;
    return pos;
  }

  function anchorLooseFolds() {
    const list = loadFolds();
    const done = [];
    for (const f of list) {
      if (!f || f.c !== cur || f.anchor) continue;
      const at = anchorAtWords(f.preview);
      if (!at) continue;
      f.anchor = at;
      done.push(f);
    }
    if (!done.length) return;
    saveFolds(list, done);
    paintFold();
  }

  let findState = { q: "", results: [], curMark: -1 };
  let savedFindPos = null;
  function findMode() { return ($("findmode") && $("findmode").value) || "contains"; }
  function findCase() { const el = $("findcase"); return !!(el && el.checked); }
  function findScope() { return ($("findscope") && $("findscope").value) || "book"; }
  function previewNode(text, q, mode, cs) {
    const box = document.createElement("span");
    box.className = "fpsnippet";
    const ranges = findRanges(text, q, mode, cs)
      .sort((a, b) => a.start - b.start);
    let pos = 0;
    for (const r of ranges) {
      if (r.start < pos) continue;
      if (r.start > pos) box.appendChild(document.createTextNode(text.slice(pos, r.start)));
      const mark = document.createElement("mark");
      mark.className = "find-hit";
      mark.textContent = text.slice(r.start, r.end);
      box.appendChild(mark);
      pos = r.end;
    }
    box.appendChild(document.createTextNode(text.slice(pos)));
    return box;
  }

  async function openFindResult(n, idx, q) {
    await openChapter(n, false);
    await new Promise((r) => setTimeout(r, 120));
    highlightFind(q || findState.q);
    const marks = findMarks();
    if (!marks.length) return;
    const at = Math.max(0, Math.min(Number(idx) || 0, marks.length - 1));
    marks.forEach((m) => m.classList.remove("cur"));
    marks[at].classList.add("cur");
    marks[at].scrollIntoView({ block: "center" });
    if ($("findstatus")) $("findstatus").textContent = (at + 1) + "/" + marks.length;
  }

  function renderSearchResults(results, q) {
    const list = $("searchlist");
    const fp = $("findlist");
    if (!list && !fp) return;
    if (list) list.innerHTML = "";
    if (fp) fp.innerHTML = "";
    const sc = $("searchcount");
    const fc = $("findcount");
    if (!results || !results.length) {
      if (list) list.innerHTML = '<div class="noteempty">No matches.</div>';
      if (fp) fp.innerHTML = '<div class="fpempty">No matches.</div>';
      if (sc) sc.textContent = "";
      if (fc) fc.textContent = "";
      return;
    }
    const total = results.reduce((a, r) => a + (r.count || 0), 0);
    if (sc) sc.textContent = total;
    if (fc) fc.textContent = total ? total + (total === 1 ? " match" : " matches") : "";
    const mode = findState.mode || findMode();
    const cs = findState.cs === undefined ? findCase() : findState.cs;
    for (const r of results) {
      const title = r.title || ("Chapter " + r.n);
      if (list) {
        const row = document.createElement("div");
        row.className = "searchrow";
        row.style.cssText = "padding:8px 10px;border-bottom:1px solid var(--line);cursor:pointer";
        row.innerHTML = '<div style="font-weight:600;font-size:13px">' + esc(title) +
          ' <span style="color:var(--dim);font-weight:400">(' + (r.count || 0) + ')</span></div>' +
          '<div style="font-size:12px;color:var(--muted);margin-top:2px">' + esc(r.snippet || "") + '</div>';
        row.addEventListener("click", () => openFindResult(r.n, 0, q));
        list.appendChild(row);
      }
      if (!fp) continue;
      const snippets = Array.isArray(r.snippets) && r.snippets.length
        ? r.snippets : (r.snippet ? [r.snippet] : []);
      if (!snippets.length) continue;
      const group = document.createElement("div");
      group.className = "fpgroup";
      group.textContent = title + "  ·  " + (r.count || snippets.length);
      fp.appendChild(group);
      snippets.forEach((snippet, idx) => {
        const row = document.createElement("div");
        row.className = "fprow";
        const num = document.createElement("span");
        num.className = "fpidx";
        num.textContent = String(idx + 1);
        row.appendChild(num);
        row.appendChild(previewNode(snippet, q, mode, cs));
        row.addEventListener("click", () => openFindResult(r.n, idx, q));
        fp.appendChild(row);
      });
    }
  }

  function clearFind() {
    page.querySelectorAll("mark.find-hit").forEach((m) => {
      m.replaceWith(document.createTextNode(m.textContent));
    });
    findState.curMark = -1;
  }

  function escapeRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function normMap(s, caseSensitive) {
    const map = [];
    let out = "";
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (/\s/.test(ch)) continue;
      if (/[^\p{L}\p{N}]/u.test(ch)) continue;
      let c = ch;
      if (!caseSensitive) {
        c = c.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      }
      out += c;
      map.push(i);
    }
    return { out, map };
  }
  function findRanges(text, q, mode, caseSensitive) {
    const ranges = [];
    if (!q) return ranges;
    if (mode === "regex") {
      let re;
      try { re = new RegExp(q, (caseSensitive ? "" : "i") + "g"); } catch (e) { return ranges; }
      let m;
      while ((m = re.exec(text)) !== null) {
        if (m[0].length === 0) { re.lastIndex++; continue; }
        ranges.push({ start: m.index, end: m.index + m[0].length });
      }
      return ranges;
    }
    if (caseSensitive && (mode === "contains" || mode === "words")) {
      // exact matching
      if (mode === "contains") {
        let idx = text.indexOf(q);
        while (idx !== -1) { ranges.push({ start: idx, end: idx + q.length }); idx = text.indexOf(q, idx + 1); }
        return ranges;
      }
      // whole words via regex boundaries
      let re = new RegExp("(?<![\\p{L}\\p{N}])" + escapeRegex(q) + "(?![\\p{L}\\p{N}])", "gu");
      // case-sensitive: no i flag
      re = new RegExp("(?<![\\p{L}\\p{N}])" + escapeRegex(q) + "(?![\\p{L}\\p{N}])", "g");
      let m;
      while ((m = re.exec(text)) !== null) {
        if (m[0].length === 0) { re.lastIndex++; continue; }
        ranges.push({ start: m.index, end: m.index + m[0].length });
      }
      return ranges;
    }
    // non-case-sensitive normalized matching
    const H = normMap(text, false);
    const N = normMap(q, false);
    const needle = N.out;
    if (!needle) return ranges;
    if (mode === "contains") {
      let pos = 0;
      while (true) {
        const i = H.out.indexOf(needle, pos);
        if (i === -1) break;
        const startOrig = H.map[i];
        const endOrig = H.map[i + needle.length - 1] + 1;
        ranges.push({ start: startOrig, end: endOrig });
        pos = i + 1;
      }
      return ranges;
    }
    if (mode === "words") {
      let pos = 0;
      while (true) {
        const i = H.out.indexOf(needle, pos);
        if (i === -1) break;
        const startOrig = H.map[i];
        const endOrig = H.map[i + needle.length - 1];
        const beforeOk = (startOrig === 0) || !/[\p{L}\p{N}]/u.test(text[startOrig - 1]);
        const afterOk = (endOrig === text.length - 1) || !/[\p{L}\p{N}]/u.test(text[endOrig + 1]);
        if (beforeOk && afterOk) {
          ranges.push({ start: startOrig, end: endOrig + 1 });
        }
        pos = i + 1;
      }
      return ranges;
    }
    if (mode === "nearby") {
      // split query into words + optional trailing number distance
      const parts = q.trim().split(/\s+/);
      let dist = 60;
      let words = parts.slice();
      if (parts.length > 1 && /^\d+$/.test(parts[parts.length - 1])) {
        dist = parseInt(parts[parts.length - 1], 10);
        words = parts.slice(0, -1);
      }
      if (words.length < 2) {
        // fall back to contains for single word
        return findRanges(text, q, "contains", caseSensitive);
      }
      // find ranges for each word (normalized, case-insensitive)
      const wordRanges = words.map((w) => findRanges(text, w, "words", false));
      // flatten all ranges
      const all = [];
      wordRanges.forEach((rs, wi) => rs.forEach((r) => all.push({ ...r, word: wi })));
      // cluster: for each range, if any other word range within dist, keep
      const kept = new Set();
      for (let i = 0; i < all.length; i++) {
        for (let j = 0; j < all.length; j++) {
          if (i === j) continue;
          if (all[i].word === all[j].word) continue;
          const a = (all[i].start + all[i].end) / 2;
          const b = (all[j].start + all[j].end) / 2;
          if (Math.abs(a - b) <= dist) { kept.add(i); kept.add(j); }
        }
      }
      kept.forEach((i) => ranges.push({ start: all[i].start, end: all[i].end }));
      // dedup
      const seen = new Set();
      const uniq = [];
      for (const r of ranges) { const k = r.start + ":" + r.end; if (seen.has(k)) continue; seen.add(k); uniq.push(r); }
      return uniq;
    }
    return ranges;
  }
  function highlightFind(q) {
    clearFind();
    if (!q) return 0;
    const mode = findMode();
    const cs = findCase();
    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let count = 0;
    for (const node of nodes) {
      const text = node.nodeValue;
      const rs = findRanges(text, q, mode, cs);
      if (!rs.length) continue;
      // sort & merge
      rs.sort((a,b) => a.start - b.start);
      const frag = document.createDocumentFragment();
      let pos = 0;
      for (const r of rs) {
        if (r.start < pos) continue;
        frag.appendChild(document.createTextNode(text.slice(pos, r.start)));
        const mark = document.createElement("mark");
        mark.className = "find-hit";
        mark.textContent = text.slice(r.start, r.end);
        frag.appendChild(mark);
        pos = r.end;
        count++;
      }
      frag.appendChild(document.createTextNode(text.slice(pos)));
      if (node.parentNode) node.parentNode.replaceChild(frag, node);
    }
    return count;
  }

  function findMarks() { return Array.from(page.querySelectorAll("mark.find-hit")); }

  async function findStep(dir) {
    if (PDF) return pdfFindStep(dir);
    const q = (($("findq").value || "")).trim();
    if (!q) { clearFind(); return; }
    const mode = findMode();
    const cs = findCase();
    const scope = findScope();
    // save reading position on first search
    if (!savedFindPos) savedFindPos = { chapter: cur, scroll: scrollRatio() };
    if (findState.q !== q || findState.mode !== mode || findState.cs !== cs || findState.scope !== scope) {
      if (scope === "chapter") {
        findState = { q, mode, cs, scope, results: [{ n: cur, title: "", count: 0 }], curMark: -1 };
      } else {
        const res = await fetch("/api/reader/search?key=" + FQ + "&q=" + encodeURIComponent(q) +
          "&mode=" + encodeURIComponent(mode) + "&case=" + (cs ? "1" : "0"));
                const data = await res.json().catch(() => ({ results: [] }));
        findState = { q, mode, cs, scope, results: data.results || [], curMark: -1 };
        renderSearchResults(findState.results, q);
      }
      if (scope === "chapter") renderSearchResults([{ n: cur, title: "Current chapter", count: findMarks().length || 0, snippet: "" }], q);
      if (!findState.results.length) { toast("No matches in this book."); $("findstatus").textContent = "0"; return; }
    }
    const results = findState.results;
    const marks = findMarks();
    if (marks.length) {
      // mark current
      let curIdx = -1;
      const top = scroller.scrollTop;
      for (let i = 0; i < marks.length; i++) {
        if (marks[i].offsetTop <= top + 8) curIdx = i;
        else break;
      }
      const nextIdx = curIdx + dir;
      if (nextIdx >= 0 && nextIdx < marks.length) {
        marks.forEach((m) => m.classList.remove("cur"));
        marks[nextIdx].classList.add("cur");
        marks[nextIdx].scrollIntoView({ block: "center" });
        $("findstatus").textContent = (nextIdx + 1) + "/" + marks.length;
        return;
      }
    }
    // move to another chapter (or re-highlight current)
    let targetChapter = null;
    if (scope === "chapter") {
      targetChapter = cur;
    } else if (dir > 0) {
      const next = results.find((r) => r.n > cur);
      targetChapter = next ? next.n : results[0].n;
    } else {
      const prev = [...results].reverse().find((r) => r.n < cur);
      targetChapter = prev ? prev.n : results[results.length - 1].n;
    }
    if (targetChapter !== cur) await openChapter(targetChapter, false);
    // wait for paint
    await new Promise((r) => setTimeout(r, 60));
    const c = highlightFind(q);
    const m2 = findMarks();
    if (m2.length) {
      const idx = dir > 0 ? 0 : m2.length - 1;
      m2.forEach((m) => m.classList.remove("cur"));
      m2[idx].classList.add("cur");
      m2[idx].scrollIntoView({ block: "center" });
      $("findstatus").textContent = (idx + 1) + "/" + m2.length;
    } else {
      $("findstatus").textContent = "0";
    }
    // total matches across book
    const total = results.reduce((a, r) => a + (r.count || 0), 0);
    if (total) $("findstatus").textContent = $("findstatus").textContent + "  (" + total + " total)";
  }

  function hitTest(x, y) {
    let caret = null;
    try {
      if (document.caretRangeFromPoint) {
        caret = document.caretRangeFromPoint(x, y);
      } else if (document.caretPositionFromPoint) {
        const p = document.caretPositionFromPoint(x, y);
        if (p) {
          caret = document.createRange();
          caret.setStart(p.offsetNode, p.offset);
        }
      }
    } catch (e) { return null; }
    if (!caret) return null;
    for (const item of live) {
      try {
        if (item.range.compareBoundaryPoints(Range.START_TO_START, caret) <= 0 &&
            item.range.compareBoundaryPoints(Range.END_TO_END, caret) >= 0) {
          return item;
        }
      } catch (e) {}
    }
    return null;
  }

  // A selection in the translated page holds translated words, which are not
  // in the book. Each translated block remembers the page block it came from,
  // so the same part of that block can be marked in the book.
  function bandBlock(node) {
    let el = node && node.nodeType === 3 ? node.parentElement : node;
    while (el && !el._ptBlock) el = el.parentElement;
    return el && el._ptBlock && el._ptBlock.src ? el : null;
  }

  function pointAtChar(root, index) {
    let left = Math.max(0, index);
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n, last = null;
    while ((n = walk.nextNode())) {
      if (left <= n.data.length) return { node: n, offset: left };
      left -= n.data.length;
      last = n;
    }
    return last ? { node: last, offset: last.data.length } : null;
  }

  function charAtPoint(root, node, offset) {
    try {
      const r = document.createRange();
      r.selectNodeContents(root);
      r.setEnd(node, offset);
      return r.toString().length;
    } catch (e) { return 0; }
  }

  function bandToPageRange(range) {
    const sEl = bandBlock(range.startContainer);
    if (!sEl) return null;
    const eEl = bandBlock(range.endContainer) || sEl;
    const sSrc = sEl._ptBlock.src;
    const eSrc = eEl._ptBlock.src || sSrc;
    const sLen = (sEl.textContent || "").length || 1;
    const eLen = (eEl.textContent || "").length || 1;
    const sAt = charAtPoint(sEl, range.startContainer, range.startOffset);
    const eAt = charAtPoint(eEl, range.endContainer, range.endOffset);
    const a = pointAtChar(sSrc,
      Math.round(sAt / sLen * (sSrc.textContent || "").length));
    const bTry = Math.round(eAt / eLen * (eSrc.textContent || "").length);
    const same = sSrc === eSrc;
    const b = pointAtChar(eSrc, same ? Math.max(bTry, 1) : bTry);
    if (!a || !b) return null;
    try {
      const out = document.createRange();
      out.setStart(a.node, a.offset);
      out.setEnd(b.node, b.offset);
      if (out.collapsed) {
        out.setEnd(b.node, Math.min(b.node.data.length, b.offset + 1));
      }
      return out.collapsed ? null : out;
    } catch (e) { return null; }
  }

  let hlStyle = "highlight";   // the style the colour dots apply: highlight, underline, squiggly

  async function addHighlight(color, note, style, lab) {
    if (pendingPdf) return pdfAddHighlight(color, note, style, lab);
    if (!pending) return;
    // The bar in the band is the same bar. Here the selection is turned into
    // the book's words first, because a mark can only live in the page.
    if (pendingBand) {
      const mapped = bandToPageRange(pending);
      if (!mapped) { toast("That selection cannot be anchored."); return; }
      pending = mapped;
      pendingBand = false;
    }
    const quote = pending.toString().replace(/\s+/g, " ").trim();
    if (!quote) { toast("Select some text first."); return; }
    const info = lab && lab.cat && lab.label ? lab : null;
    const ann = {
      kind: "highlight",
      color: info && info.color ? info.color : color,
      style: (info && info.style) ||
        ((style === "underline" || style === "squiggly") ? style : "highlight"),
      cat: info ? info.cat : "", label: info ? info.label : "",
      preset: info ? info.preset : "",
      chapter: cur, chapter_title: currentTitle(),
      quote: quote.slice(0, 2000), note: note || "",
      start: posOf(pending.startContainer, pending.startOffset),
      end: posOf(pending.endContainer, pending.endOffset),
    };
    if (!ann.start || !ann.end) { toast("That selection cannot be anchored."); return; }
    try {
      const data = await api("/api/reader/annotation", { key: KEY, op: "add", ann: ann });
      st = data.state; renderProgressMarks();
      applyHighlights();
      renderMarks();
      window.getSelection().removeAllRanges();
      closeBars();
      toast(note ? "Highlight and note saved." : "Highlight saved.");
    } catch (e) {
      toast(e.message);
    }
  }

  async function updateAnn(id, patch) {
    try {
      const data = await api("/api/reader/annotation", { key: KEY, op: "update", id: id, patch: patch });
      st = data.state; renderProgressMarks();
      applyHighlights();
      renderMarks();
      closeBars();
    } catch (e) { toast(e.message); }
  }

  async function removeAnn(id) {
    const gone = ((st && st.annotations) || []).find((a) => a.id === id);
    try {
      const data = await api("/api/reader/annotation", { key: KEY, op: "delete", id: id });
      st = data.state; renderProgressMarks();
      applyHighlights();
      renderMarks();
      closeBars();
      if (gone) toastUndo("Highlight removed.", "Undo", () => restoreAnn(gone));
      else toast("Highlight removed.");
    } catch (e) { toast(e.message); }
  }

  async function restoreAnn(ann) {
    try {
      const data = await api("/api/reader/annotation",
        { key: KEY, op: "add", ann: ann });
      st = data.state; renderProgressMarks();
      applyHighlights();
      renderMarks();
      toast("Highlight is back.");
    } catch (e) { toast(e.message); }
  }

  async function removeNote(id) {
    const gone = ((st && st.notes) || []).find((n) => n.id === id);
    try {
      const data = await api("/api/reader/note", { key: KEY, op: "delete", id: id });
      st = data.state; renderProgressMarks();
      renderMarks();
      if (gone) toastUndo("Note removed.", "Undo", () => restoreNote(gone));
      else toast("Note removed.");
    } catch (e) { toast(e.message); }
  }

  async function restoreNote(note) {
    try {
      const data = await api("/api/reader/note",
        { key: KEY, op: "add", note: note });
      st = data.state; renderProgressMarks();
      renderMarks();
      toast("Note is back.");
    } catch (e) { toast(e.message); }
  }

  /* ------------------------------ popovers --------------------------- */
  function place(el, x, y, above) {
    el.classList.add("on");
    const r = el.getBoundingClientRect();
    let left = Math.min(window.innerWidth - r.width - 10, Math.max(10, x - r.width / 2));
    let top = above ? y - r.height - 12 : y + 16;
    if (top < 64) top = y + 18;
    if (top + r.height > window.innerHeight - 10) top = Math.max(64, window.innerHeight - r.height - 12);
    el.style.left = left + "px";
    el.style.top = top + "px";
  }

  function closeBars() {
    $("selbar").classList.remove("on");
    $("annpop").classList.remove("on");
    annPopup = null;
    pending = null;
    pendingBand = false;
    pendingPdf = null;
  }

  // `band` marks a selection inside the page translation. Those words are a
  // translation, not the book's text, so a highlight or a note cannot point at
  // them; every action that works on a copy of the words still applies.
  function showSelBar(range, band) {
    pending = range.cloneRange();
    pendingBand = !!band;
    const rect = range.getBoundingClientRect();
    const bar = $("selbar");
    const styleBtn = (id, title, svg) =>
      `<button class="abtn" data-hls="${id}" aria-pressed="${hlStyle === id}" ` +
      `title="${title}" aria-label="${title} style">${svg}</button>`;
    bar.innerHTML =
      styleBtn("highlight", "Highlight",
        '<svg viewBox="0 0 24 24"><path d="M5 19h14"/><path d="M8 15l7-7 3 3-7 7H8z"/></svg>') +
      styleBtn("underline", "Underline",
        '<svg viewBox="0 0 24 24"><path d="M7 4v7a5 5 0 0010 0V4"/><path d="M5 20h14"/></svg>') +
      styleBtn("squiggly", "Squiggly",
        '<svg viewBox="0 0 24 24"><path d="M4 16c2-3 4 3 6 0s4 3 6 0 3 2 4 0"/><path d="M6 6h12"/></svg>') +
      selbarLabelHtml() +
      HL.map((c) => `<button class="dot" data-c="${c}" title="Highlight ${c}"></button>`).join("") +
      '<label class="dot custom" title="Highlight in any colour">' +
        '<input type="color" id="hlcustom" value="#FFD84D" ' +
          'aria-label="Pick a highlight colour"></label>' +
      '<button class="abtn" data-do="note" title="Highlight and write a note" aria-label="Note">' +
        '<svg viewBox="0 0 24 24"><path d="M12 20h8"/>' +
        '<path d="M16.8 3.7a2 2 0 012.8 2.8L7.5 18.6 3 20l1.4-4.5L16.8 3.7z"/></svg></button>' +
      '<button class="abtn" data-do="quote" title="Keep this passage as a quote" aria-label="Quote">' +
        '<svg viewBox="0 0 24 24"><path d="M9 7H5a2 2 0 00-2 2v4a2 2 0 002 2h2v1a2 2 0 01-2 2"/>' +
        '<path d="M19 7h-4a2 2 0 00-2 2v4a2 2 0 002 2h2v1a2 2 0 01-2 2"/></svg></button>' +
      '<button class="abtn" data-do="card" title="Make a flashcard from this passage" aria-label="Card">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true">' +
        '<g transform="rotate(10 14.5 12)">' +
          '<rect x="8" y="4" width="12" height="16" rx="2"/>' +
        '</g>' +
        '<g transform="rotate(-10 10 12)">' +
          '<rect x="4" y="4" width="12" height="16" rx="2"/>' +
          '<path d="M10.5 7.5L7.8 12h3.1l-1.2 4 4.5-5h-3.1z"/>' +
        '</g></svg></button>' +
      '<button class="abtn" data-do="define" title="Look this word up" aria-label="Define">' +
        '<svg viewBox="0 0 24 24"><path d="M12 6.5C10.4 5 8.3 4.4 6 4.4v14.2c2.3 0 4.4.6 6 2.1 1.6-1.5 3.7-2.1 6-2.1V4.4c-2.3 0-4.4.6-6 2.1z"/>' +
        '<path d="M12 6.5v14.2"/></svg></button>' +
      '<button class="abtn" data-do="speak" title="Hear how this is pronounced" aria-label="Listen">' +
        '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4V5z"/>' +
        '<path d="M15.5 8.6a4.6 4.6 0 010 6.8"/>' +
        '<path d="M18.4 6a8.4 8.4 0 010 12"/></svg></button>' +
      '<button class="abtn" data-do="translate" title="Translate with Google" aria-label="Translate">' +
        '<svg viewBox="0 0 24 24"><path d="M3.5 5.5h8"/><path d="M7.5 3.5v2"/>' +
        '<path d="M4 5.5c.6 4.6 3.6 7.6 7 9"/>' +
        '<path d="M11.5 5.5c-.6 4.6-3.4 7.8-7.5 9.6"/>' +
        '<path d="M13 20.5l4.2-10 4.2 10"/><path d="M14.6 16.8h5.3"/></svg></button>' +
      '<button class="abtn" data-do="copy" title="Copy the text" aria-label="Copy">' +
        '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/>' +
        '<path d="M5 15V6a2 2 0 012-2h8"/></svg></button>';
    place(bar, rect.left + rect.width / 2, rect.top, true);
    // The picker reports the colour when it closes; that is the highlight.
    const hp = $("hlcustom");
    if (hp) hp.addEventListener("change", () => {
      // The bar stays open while the style buttons are used; the picker only
      // reports a colour when it closes.
      addHighlight(hp.value, "", hlStyle);
    });
  }

  function selbarLabelHtml() {
    const cur = presetById(currentPresetId());
    const has = !!(cur && (cur.categories || []).length);
    const title = has ? "Save this highlight with a category and label"
      : "Choose a labeled preset in Marks and notes to use labels";
    return `<select id="sellabel" class="sellabel" aria-label="Category and label" ` +
      `title="${esc(title)}"${has ? "" : " disabled"}>` +
      `<option value="">Label…</option>` +
      `${has ? labelOptionsHtml(cur.id, "") : ""}</select>`;
  }

  function showAnnPop(item, x, y) {
    // The popover's buttons look the annotation up by id; keeping the whole
    // object here made Remove/Edit note silently do nothing.
    annPopup = item.ann && item.ann.id;
    const info = resolveAnnLabel(item.ann);
    const editPreset = (item.ann.preset && presetById(item.ann.preset))
      ? item.ann.preset : currentPresetId();
    const selected = (item.ann.cat && item.ann.label && editPreset)
      ? labelKey(editPreset, item.ann.cat, item.ann.label) : "";
    const labelOpts = labelOptionsHtml(editPreset, selected);
    const pop = $("annpop");
    pop.innerHTML = `
      <div class="q">${esc(item.ann.quote || "")}</div>
      ${item.ann.note ? `<div class="n">${esc(item.ann.note)}</div>` : ""}
      <div class="annlabel">
        ${info ? `${swatchHtml(info.color)}<span><b>${esc(info.categoryName || info.cat)}</b>` +
          `${info.labelName ? " · " + esc(info.labelName) : ""}</span>`
          : "<span>No label</span>"}
      </div>
      <select id="annlabel" class="annlabelpick" aria-label="Category and label"${labelOpts ? "" : " disabled"}>
        <option value="">No label</option>${labelOpts}
      </select>
      <div class="row">
        ${["highlight", "underline", "squiggly"].map((s) =>
          `<button class="abtn" data-astyle="${s}" aria-pressed="${hlStyleOf(item.ann) === s}" ` +
          `title="${s === "highlight" ? "Highlight" : s === "underline" ? "Underline" : "Squiggly"} style">` +
          `${s === "highlight" ? "Highlight" : s === "underline" ? "Underline" : "Squiggly"}</button>`).join("")}
      </div>
      <div class="row">
        <button class="abtn primary" data-ado="note">${item.ann.note ? "Edit note" : "Add note"}</button>
        ${info ? '<button class="abtn" data-ado="clearlabel" title="Remove this label">Clear label</button>' : ""}
        <button class="abtn" data-ado="define" title="Look this word up">
          <svg viewBox="0 0 24 24" style="width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round"><path d="M12 6.5C10.4 5 8.3 4.4 6 4.4v14.2c2.3 0 4.4.6 6 2.1 1.6-1.5 3.7-2.1 6-2.1V4.4c-2.3 0-4.4.6-6 2.1z"/><path d="M12 6.5v14.2"/></svg>Define</button>
        <button class="abtn" data-ado="delete" title="Remove this highlight">
          <svg viewBox="0 0 24 24" style="width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round"><path d="M4 7h16"/><path d="M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2"/><path d="M6 7l1 13h10l1-13"/></svg>Remove</button>
      </div>`;
    $("selbar").classList.remove("on");
    place(pop, x, y, false);
  }

  function hideDict() { $("dict").classList.remove("on"); }

  // A definition or a translation, kept as a vocabulary card: the word is the
  // question and this text is the answer. The card goes to the Words section,
  // which is its own deck - the book's flashcards are something else.
  function dictSaveButton(word, meaning, extra) {
    const box = $("dict");
    if (!box || !word || !meaning) return;
    const btn = document.createElement("button");
    btn.id = "dsave";
    btn.className = "abtn";
    btn.title = "Save this word and its meaning to Vocabulary";
    btn.textContent = "+ Vocabulary";
    btn.onclick = () => saveVocab({
      word: word, meaning: meaning,
      kind: (extra && extra.kind) || "definition",
      lang: (extra && extra.lang) || "",
      pos: (extra && extra.pos) || "",
      phonetic: (extra && extra.phonetic) || "",
      sentence: (extra && extra.sentence) || "",
    });
    box.append(btn);
  }

  /* ------------------------------ notes modal ------------------------ */
  function askNote(title, value, subtitle, placeholder) {
    return new Promise((resolve) => {
      const modal = $("modal");
      $("mtitle").textContent = title;
      const mchap = $("mchap");
      if (mchap) mchap.hidden = true;
      const sub = $("msub");
      sub.textContent = subtitle || "";
      sub.style.display = subtitle ? "block" : "none";
      const cm = $("cmodes");
      if (cm) cm.hidden = true;
      const ta = $("mtext");
      ta.value = value || "";
      ta.placeholder = placeholder || "Write a note…";
      modal.classList.add("on");
      setTimeout(() => ta.focus(), 30);
      const done = (val) => {
        modal.classList.remove("on");
        $("msave").onclick = null;
        $("mcancel").onclick = null;
        modal.onclick = null;
        document.removeEventListener("keydown", onKey);
        resolve(val);
      };
      const onKey = (e) => {
        if (e.key === "Escape") { e.preventDefault(); done(null); }
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); done(ta.value); }
      };
      $("msave").onclick = () => done(ta.value);
      $("mcancel").onclick = () => done(null);
      modal.onclick = (e) => { if (e.target === modal) done(null); };
      document.addEventListener("keydown", onKey);
    });
  }

  /* ------------------------------ summary notebook ------------------- */
  // The notebook holds what another AI chat wrote: one block per chapter and
  // one short whole-book block. The text is stored as pasted, so the download
  // keeps the Markdown headings the model wrote.
  function summaryChapters() {
    const sm = (st && st.summary) || {};
    return (sm.chapters || []).slice().sort((a, b) =>
      (Number(a.chapter) - Number(b.chapter)) ||
      String(a.created || "").localeCompare(String(b.created || "")));
  }

  function renderSummary() {
    const list = $("sumlist");
    if (!list) return;
    const sm = (st && st.summary) || { overview: "", chapters: [] };
    const chapters = summaryChapters();
    const count = $("sumcount");
    if (count) count.textContent = chapters.length ? "(" + chapters.length + ")" : "";
    const ov = $("sumoverview");
    if (ov) {
      ov.innerHTML = sm.overview && sm.overview.trim()
        ? '<div class="sumtext">' + esc(sm.overview) + "</div>"
        : '<div class="sumempty">No whole-book summary yet.</div>';
    }
    list.innerHTML = chapters.length ? chapters.map((c) => `
      <div class="markcard" data-sumid="${esc(c.id)}">
        <div class="head"><b>${esc(c.chapter_title || ("Chapter " + c.chapter))}</b></div>
        <div class="sumtext">${esc(c.text)}</div>
        <div class="foot">
          <span>${esc(String(c.updated || c.created || "").slice(0, 10))}</span>
          <span>
            <button class="rm" data-editsum="${esc(c.id)}" title="Edit this summary">edit</button>
            <button class="rm" data-rmsum="${esc(c.id)}" title="Delete this summary">delete</button>
          </span>
        </div>
      </div>`).join("")
      : '<div class="noteempty">No chapter summaries yet. Paste one from your AI chat.</div>';
    document.querySelectorAll("[data-sum]").forEach((a) => {
      a.href = "/api/reader/export?key=" + ENC + "&fmt=" + a.dataset.sum;
    });
    const sumView = $("sumview");
    if (sumView) {
      sumView.href = "/api/reader/export?key=" + ENC
        + "&fmt=summary-html&inline=1";
    }
    fillSummaryHtml();
  }

  // The notebook page shows a summary as formatted text. The panel asks the
  // same endpoint for the same HTML (the server's `md_to_html`) and swaps it
  // in, so both places read the same. The plain text is the first paint and
  // the fallback while the request is in flight; the answers are kept until a
  // summary changes.
  let sumHtml = { sig: "", summary: null, dataFiles: null };
  let sumToken = 0;

  function renderSummaryDataFiles(files) {
    const box = $("sumdatafiles");
    if (!box) return;
    const list = (files || []).filter((f) => f && (f.kind === "chapter_summarizer" || f.renderable));
    if (!list.length) {
      box.innerHTML = "";
      return;
    }
    const items = list.map((f) => {
      const base = f.renderable ? "/data-view/" : "/data/";
      const href = base + ENC + "/" + String(f.path || "").split("/").map(encodeURIComponent).join("/");
      const badge = f.kind === "chapter_summarizer" ? "Chapter Summarizer · " : "";
      const kb = f.size ? (f.size >= 1024 ? Math.round(f.size / 1024) + " KB" : f.size + " B") : "";
      return `<div class="markcard">` +
        `<div class="head"><a href="${esc(href)}" target="_blank" rel="noopener" title="${esc(f.path)}"><b>${esc(f.name || f.path)}</b></a></div>` +
        `<div class="foot"><span>${esc(badge + kb)}</span><span><a href="${esc(href)}" target="_blank" rel="noopener">open ↗</a></span></div>` +
        `</div>`;
    }).join("");
    box.innerHTML = '<div class="sidehead"><span>Book data files</span></div>' + items;
  }

  function sumSignature(sm) {
    return JSON.stringify([sm.overview || "",
      (sm.chapters || []).map((c) =>
        [c.id, c.chapter, c.updated || c.created || "", c.text])]);
  }

  function paintSummaryHtml(sm) {
    const ov = $("sumoverview");
    if (ov && sm.overview && String(sm.overview).trim()) {
      const box = ov.querySelector(".sumtext");
      if (box) box.innerHTML = sm.overview_html || esc(sm.overview);
    }
    const list = $("sumlist");
    if (!list) return;
    const byId = {};
    (sm.chapters || []).forEach((c) => { byId[String(c.id)] = c; });
    list.querySelectorAll(".markcard[data-sumid]").forEach((card) => {
      const c = byId[card.dataset.sumid];
      const box = card.querySelector(".sumtext");
      if (c && box && c.html) box.innerHTML = c.html;
    });
  }

  async function fillSummaryHtml() {
    const sm = (st && st.summary) || { overview: "", chapters: [] };
    const sig = sumSignature(sm);
    if (sumHtml.sig === sig && sumHtml.dataFiles !== null) {
      if (sumHtml.summary) paintSummaryHtml(sumHtml.summary);
      renderSummaryDataFiles(sumHtml.dataFiles);
      return;
    }
    const token = ++sumToken;
    let data = null;
    let dataFiles = [];
    try {
      const res = await fetch("/api/reader/notebook?key=" + ENC);
      const got = await res.json().catch(() => ({}));
      if (res.ok) {
        data = got.summary || null;
        dataFiles = got.data_files || [];
      }
    } catch (e) { data = null; }
    if (token !== sumToken) return;
    if (st && st.summary && sumSignature(st.summary) !== sig) return;
    sumHtml = { sig: sig, summary: data, dataFiles: dataFiles };
    if (data) paintSummaryHtml(data);
    renderSummaryDataFiles(dataFiles);
  }

  // One dialog for a paste and its chapter, so the summary lands in book order
  // and you never type a chapter name the contents list already knows.
  function askSummary(existing) {
    return new Promise((resolve) => {
      const modal = $("modal");
      const editing = !!(existing && existing.id);
      $("mtitle").textContent = editing ? "Edit summary" : "Chapter summary";
      const sub = $("msub");
      sub.textContent = editing
        ? "Change the text or the chapter."
        : "Paste the summary from your AI chat, then pick the chapter.";
      sub.style.display = "block";
      const sel = $("mchap");
      const chapters = (M && M.chapters && M.chapters.length)
        ? M.chapters
        : [{ n: cur || 1, title: currentTitle() || "Untitled chapter" }];
      sel.innerHTML = chapters.map((c) =>
        `<option value="${esc(c.n)}">${esc(c.title || ("Chapter " + c.n))}</option>`).join("");
      const want = existing && existing.chapter ? existing.chapter : (cur || 1);
      sel.value = String(want);
      if (sel.selectedIndex < 0) sel.selectedIndex = 0;
      sel.hidden = false;
      const ta = $("mtext");
      ta.value = (existing && existing.text) || "";
      ta.placeholder = "Paste the chapter summary here…";
      modal.classList.add("on");
      setTimeout(() => ta.focus(), 30);
      const collect = () => ({
        text: ta.value,
        chapter: Number(sel.value) || 1,
        chapter_title: sel.options[sel.selectedIndex]
          ? sel.options[sel.selectedIndex].textContent : "",
      });
      const done = (val) => {
        modal.classList.remove("on");
        sel.hidden = true;
        $("msave").onclick = null;
        $("mcancel").onclick = null;
        modal.onclick = null;
        document.removeEventListener("keydown", onKey);
        resolve(val);
      };
      const onKey = (e) => {
        if (e.key === "Escape") { e.preventDefault(); done(null); }
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault(); done(collect());
        }
      };
      $("msave").onclick = () => done(collect());
      $("mcancel").onclick = () => done(null);
      modal.onclick = (e) => { if (e.target === modal) done(null); };
      document.addEventListener("keydown", onKey);
    });
  }

  async function saveSummary(body, replaced) {
    try {
      const data = await api("/api/reader/summary", {
        key: KEY, op: "chapter", summary: body,
      });
      st = data.state; renderProgressMarks();
      renderMarks();
      toast(replaced ? "Summary replaced."
        : (body.id ? "Summary updated." : "Summary saved."));
    } catch (err) { toast(err.message); }
  }

  /* ------------------------------ dictionary ------------------------- */

  // The selection bar owns every action on a selection; the keyboard presses
  // its buttons rather than re-implementing highlight, note, card and lookup.
  function selAction(what) {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
    const r = sel.getRangeAt(0);
    const ptBody = $("ptbody");
    const inBand = !!(ptBody && pageTransOn && ptBody.contains(r.commonAncestorContainer));
    if (!page || !(page.contains(r.commonAncestorContainer) || inBand)) return false;
    if (!String(sel).trim()) return false;
    showSelBar(r, inBand);
    const bar = $("selbar");
    // The highlight dots carry the colours, so the first one is the default
    // rather than a colour name repeated here.
    const btn = what === "highlight"
      ? bar.querySelector(".dot[data-c]")
      : bar.querySelector('[data-do="' + what + '"]');
    if (!btn) { closeBars(); return false; }
    btn.click();
    return true;
  }

  // The sentence a looked-up word sits in, for the vocabulary card (item 57).
  function sentenceAt(whole, needle) {
    const text = String(whole || "").replace(/\s+/g, " ").trim();
    if (!text) return "";
    const n = String(needle || "").replace(/\s+/g, " ").trim();
    const parts = text.match(/[^.!?…]+[.!?…]+["'”’)\]]*\s*|[^.!?…]+$/g) || [text];
    const hit = n ? parts.find((p) => p.indexOf(n) >= 0) : null;
    return (hit || text).replace(/\s+/g, " ").trim().slice(0, 500);
  }
  const SENT_BLOCKS = "p,li,blockquote,dd,dt,td,th,h1,h2,h3,h4,h5,h6,figcaption,div";
  function sentenceFromRange(range, fallbackText) {
    const needle = String(fallbackText || (range ? range.toString() : ""))
      .replace(/\s+/g, " ").trim();
    if (!range || !page) return "";
    const node = range.startContainer;
    const el = node && node.nodeType === 3 ? node.parentElement : node;
    const block = el && el.closest ? el.closest(SENT_BLOCKS) : null;
    if (!block || !page.contains(block)) return "";
    return sentenceAt(block.textContent || "", needle);
  }
  function sentenceFromQuote(quote) {
    const needle = flatText(quote);
    if (!needle || !page) return "";
    for (const b of page.querySelectorAll(SENT_BLOCKS)) {
      const t = (b.textContent || "").replace(/\s+/g, " ").trim();
      if (t.indexOf(needle) < 0) continue;
      return sentenceAt(t, needle);
    }
    return "";
  }

  // Web cards in the lookup popup (item 58): Wiktionary and Wikipedia summaries
  // from the server, plus the reader's own web searches (%WORD% URLs).
  function webSearchList() {
    const out = [];
    String(prefs().webSearches || "").split(/\r?\n/).forEach((line) => {
      const s = line.trim();
      if (!s) return;
      let name = "", url = "";
      const bar = s.indexOf("|");
      const eq = s.indexOf("=");
      let cut = -1;
      if (bar > 0) cut = bar;
      else if (eq > 0 && !/^https?$/i.test(s.slice(0, eq).trim())) cut = eq;
      if (cut > 0) { name = s.slice(0, cut).trim(); url = s.slice(cut + 1).trim(); }
      else url = s;
      if (!/^https?:\/\//i.test(url) || url.indexOf("%WORD%") < 0) return;
      if (!name) {
        try { name = new URL(url.replace("%WORD%", "x")).hostname.replace(/^www\./, ""); }
        catch (e) { name = "Search"; }
      }
      out.push({ name: name.slice(0, 40), url: url.slice(0, 500) });
    });
    return out;
  }
  function dictCardLink(url, label) {
    return `<a target="_blank" rel="noopener" href="${esc(url)}">${esc(label)} ↗</a>`;
  }
  async function loadDictCards(word) {
    const body = $("dbody");
    if (!body) return;
    let host = $("dcards");
    if (!host || !body.contains(host)) {
      host = document.createElement("div");
      host.id = "dcards";
      body.appendChild(host);
    }
    const w = encodeURIComponent(word);
    const wiktUrl = "https://en.wiktionary.org/wiki/" + w;
    const wikiUrl = "https://en.wikipedia.org/wiki/" + w;
    const searches = webSearchList();
    const linksHtml = searches.length
      ? '<div class="dlinks"><span>Web search</span>' + searches.map((s) =>
          `<a target="_blank" rel="noopener" href="${esc(s.url.replace(/%WORD%/g, w))}">${esc(s.name)} ↗</a>`).join("") + "</div>"
      : "";
    const draw = (wiki, wikt) => {
      if (!host.isConnected) return;
      let wt = '<p class="msg">No Wiktionary entry here.</p>';
      if (wikt && wikt.length) {
        wt = wikt.map((e) => (e.pos ? `<div class="pos">${esc(e.pos)}</div>` : "") +
          "<ul>" + e.defs.map((d) => `<li>${esc(d)}</li>`).join("") + "</ul>").join("");
      }
      let wp = '<p class="msg">No Wikipedia page here.</p>';
      if (wiki && (wiki.extract || wiki.title)) {
        wp = (wiki.thumb ? `<img src="${esc(wiki.thumb)}" alt="" loading="lazy">` : "") +
          (wiki.extract ? `<div>${esc(wiki.extract)}</div>` : "");
      }
      host.innerHTML =
        '<div class="dcard"><div class="dcard-h"><b>Wiktionary</b>' +
        dictCardLink(wiktUrl, "Open") + '</div><div class="dcard-b">' + wt + "</div></div>" +
        '<div class="dcard"><div class="dcard-h"><b>Wikipedia</b>' +
        dictCardLink((wiki && wiki.url) || wikiUrl, "Open") + '</div><div class="dcard-b">' + wp + "</div></div>" +
        linksHtml;
    };
    host.innerHTML = '<div class="dcard-b"><p class="msg">Loading web cards…</p></div>' + linksHtml;
    try {
      const res = await fetch("/api/dict/cards?word=" + w);
      const data = await res.json().catch(() => ({}));
      if (res.ok && (data.wikipedia || data.wiktionary || data.cached || data.offline)) {
        draw(data.wikipedia || null, data.wiktionary || null);
      } else {
        draw(null, null);
      }
    } catch (e) {
      draw(null, null);
    }
  }

  function renderWordNetSection(clean, wnRes) {
    if (!wnRes) return "";
    const rec = wnRes.record || {};
    const senses = Array.isArray(rec.s) ? rec.s : [];
    const out = [];
    out.push('<div class="wn">');
    out.push('<div class="wn-title">WordNet (offline)</div>');
    senses.forEach((sn, si) => {
      const pos = sn[0] || "";
      const def = sn[1] || "";
      const members = Array.isArray(sn[2]) ? sn[2] : [];
      const ex = sn[3];
      const alts = [];
      const seen = new Set();
      for (const m of members) {
        const k = String(m).toLowerCase();
        if (k === wnRes.word || k === String(clean).toLowerCase()) continue;
        if (seen.has(k)) continue; seen.add(k); alts.push(String(m));
      }
      out.push(`<div class="pos" style="color:${DAND_COLORS[si % DAND_COLORS.length]}">${esc(pos)}</div>`);
      if (def) out.push(`<div class="wn-def">${esc(def)}</div>`);
      if (ex) out.push(`<div class="eg">“${esc(ex)}”</div>`);
      if (alts.length) out.push(`<div class="wn-syns"><b>Synonyms:</b> ${alts.map((a) => esc(a)).join(", ")}</div>`);
    });
    const ants = Array.isArray(rec.a) ? rec.a : [];
    if (ants.length) out.push(`<div class="wn-ants"><b>Opposites:</b> ${ants.map((a) => esc(a)).join(", ")}</div>`);
    out.push('</div>');
    return out.join("");
  }

  async function lookup(word, sentence) {
    const clean = String(word || "").replace(/^[^A-Za-z]+|[^A-Za-z'’-]+$/g, "")
      .replace(/[’]/g, "'").slice(0, 60);
    if (!clean) { toast("Select a word to look up."); return; }
    const ctx = String(sentence || "").replace(/\s+/g, " ").trim().slice(0, 600);
    const box = $("dict");
    box.innerHTML = `<div class="dhead"><input id="dword" class="dword" type="text"
      value="${esc(clean)}" spellcheck="false" aria-label="Word to look up" />
      <button id="dgo" class="dgo" title="Look up this word">↵</button>
      <button id="dclose" title="Close">×</button></div>
      <div id="dbody"><p class="msg">Looking it up…</p></div>`;
    box.classList.add("on");
    const wordInput = $("dword");
    const doLookup = () => {
      const w = String(wordInput && wordInput.value || "").trim();
      if (w) lookup(w, ctx);
    };
    if (wordInput) {
      wordInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); doLookup(); }
        if (e.key === "Escape") { e.preventDefault(); hideDict(); }
      });
    }
    const goBtn = $("dgo");
    if (goBtn) goBtn.onclick = doLookup;
    $("dclose").onclick = hideDict;

    // The server keeps the only cache, on this machine, so a word looked up
    // once works offline and the browser never talks to a dictionary site.
    // The local WordNet thesaurus is the offline base; the cached dictionary
    // and translation stay as extra information.
    const wnRes = await thesLookup(clean).catch(() => null);
    let entries = null;
    try {
      const res = await fetch("/api/dict?word=" + encodeURIComponent(clean));
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.entries)) entries = data.entries;
      else if (res.status === 404) entries = [];
    } catch (e) {
      entries = null;
    }
    const body = $("dbody");
    if (!body) return;
    const wnHtml = renderWordNetSection(clean, wnRes);
    if (entries === null && !wnRes) {
      body.innerHTML = `<p class="msg">Could not reach the dictionary (no internet?).</p>
        <a class="wd" target="_blank" rel="noopener"
          href="https://en.wiktionary.org/wiki/${encodeURIComponent(clean)}">Look “${esc(clean)}” up on Wiktionary ↗</a>`;
      loadDictCards(clean);
      return;
    }
    if (!entries || !entries.length) {
      if (wnHtml) {
        body.innerHTML = wnHtml +
          `<p class="msg">No cached dictionary entry for “${esc(clean)}”.</p>` +
          `<a class="wd" target="_blank" rel="noopener"
          href="https://en.wiktionary.org/wiki/${encodeURIComponent(clean)}">Try Wiktionary ↗</a>`;
        loadDictCards(clean);
        return;
      }
      body.innerHTML = `<p class="msg">No English entry for “${esc(clean)}”.</p>
        <a class="wd" target="_blank" rel="noopener"
          href="https://en.wiktionary.org/wiki/${encodeURIComponent(clean)}">Try Wiktionary ↗</a>`;
      loadDictCards(clean);
      return;
    }
    const first = entries[0] || {};
    const parts = [];
    if (wnHtml) parts.push(wnHtml);
    if (wnHtml && entries && entries.length) parts.push(`<div class="pos" style="margin-top:6px">Dictionary (cached)</div>`);
    const phon = first.phonetic || (first.phonetics || []).map((p) => p.text).filter(Boolean)[0] || "";
    if (phon) parts.push(`<div class="word">${esc(phon)}</div>`);
    let count = 0;
    // What the vocabulary card's answer will be: the first sense or two.
    const senses = [];
    let pos = "";
    for (const entry of entries.slice(0, 3)) {
      for (const m of (entry.meanings || []).slice(0, 4)) {
        if (count++ > 12) break;
        if (m.partOfSpeech && !pos) pos = m.partOfSpeech;
        for (const d of (m.definitions || []).slice(0, 4)) {
          if (senses.length < 2 && d.definition) senses.push(d.definition);
        }
        parts.push(`<div class="pos">${esc(m.partOfSpeech || "")}</div>`);
        parts.push("<ol>" + (m.definitions || []).slice(0, 4).map((d) =>
          `<li>${esc(d.definition)}${d.example ? `<div class="eg">“${esc(d.example)}”</div>` : ""}</li>`
        ).join("") + "</ol>");
      }
    }
    parts.push(`<a class="wd" target="_blank" rel="noopener"
      href="https://www.merriam-webster.com/dictionary/${encodeURIComponent(clean)}">More on Merriam-Webster ↗</a>`);
    body.innerHTML = parts.join("");
    const meaning = senses.join(" / ");
    dictSaveButton(clean, meaning, { pos: pos, phonetic: phon, sentence: ctx });
    // Auto-save (item 57): every lookup goes to Vocabulary with its sentence
    // unless the reader turned the switch off.
    if (meaning && prefs().autoSaveVocab === true) {
      saveVocab({ word: clean, meaning: meaning, kind: "definition",
        pos: pos || "", phonetic: phon || "", sentence: ctx });
    }
    loadDictCards(clean);
  }

  /* ------------------------------ events ----------------------------- */
  document.addEventListener("mouseup", (e) => {
    if (e.target.closest("#selbar") || e.target.closest("#annpop") ||
        e.target.closest("#dict") || e.target.closest("#modal") ||
        e.target.closest("header") || e.target.closest("aside")) return;
    setTimeout(() => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.rangeCount) {
        const r = sel.getRangeAt(0);
        // The translation is selectable too. It sits outside the page, so the
        // page check below would drop it and no menu would appear.
        const ptBody = $("ptbody");
        const inBand = !!(ptBody && pageTransOn && ptBody.contains(r.commonAncestorContainer));
        if (!inBand && !page.contains(r.commonAncestorContainer)) return;
        const hit = inBand ? null : hitTest(e.clientX, e.clientY);
        if (hit && r.collapsed) {
          showAnnPop(hit, e.clientX, e.clientY);
          blinkRange(hit.range, hlColor(hit.ann.color));
          return;
        }
        if (!String(sel).trim()) return;
        showSelBar(r, inBand);
        return;
      }
      if (page.contains(e.target)) {
        const hit = hitTest(e.clientX, e.clientY);
        if (hit) {
          showAnnPop(hit, e.clientX, e.clientY);
          blinkRange(hit.range, hlColor(hit.ann.color));
          return;
        }
        closeBars();
      }
    }, 0);
  });

  document.addEventListener("dblclick", (e) => {
    const ptBody = $("ptbody");
    const inBand = !!(ptBody && pageTransOn && ptBody.contains(e.target));
    if (!inBand && !page.contains(e.target)) return;
    const sel = window.getSelection();
    const word = sel ? String(sel).trim() : "";
    if (word && /^[A-Za-z][A-Za-z'’-]*$/.test(word)) {
      const r = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
      const sent = sentenceFromRange(r, word);
      setTimeout(() => lookup(word, sent), 10);
    }
  });

  // A highlight's home is its exact words, not the top of its chapter. The
  // chapter paints asynchronously, so wait for the mark to exist, put its page
  // in view (a spread needs a page, a scroll needs a scroll), then place the
  // card beside the words where they now sit.
  function jumpToAnn(ann) {
    let tries = 0;
    const align = (range) => {
      const pane = scroller.getBoundingClientRect();
      const rect = range.getBoundingClientRect();
      if (spread) {
        const g = colGeom();
        const k = Math.max(0, Math.floor((rect.left - pane.left + scroller.scrollLeft -
          pageOriginX()) / (g.pitch * g.count) + 0.02));
        if (k !== pageIndex()) goPage(k);
      } else {
        scroller.scrollTop = Math.max(0, scroller.scrollTop + rect.top - pane.top -
          pane.height * 0.3);
      }
    };
    const go = () => {
      const item = live.find((x) => x.ann.id === ann.id);
      if (!item) {
        if (++tries > 30) { toast("That highlight is not in this chapter."); return; }
        setTimeout(go, 100);
        return;
      }
      // Use the quote's current place on the page; this stays right when
      // Breeze hint spans change the text nodes.
      let range = null;
      if (ann.quote) { try { range = rangeForQuote(ann.quote); } catch (e) { range = null; } }
      if (!range) range = item.range;
      align(range);
      setTimeout(() => {
        align(range);
        const now = range.getBoundingClientRect();
        showAnnPop(item, Math.min(window.innerWidth - 40, now.left + 60),
          Math.max(120, now.top));
        // The words blink in their own highlight colour, as a fold's do.
        blinkRange(range, hlColor(ann.color));
      }, 320);
    };
    go();
  }

  $("selbar").addEventListener("click", async (e) => {
    const hls = e.target.closest("[data-hls]");
    if (hls) {
      hlStyle = hls.dataset.hls;
      $("selbar").querySelectorAll("[data-hls]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.hls === hlStyle)));
      return;
    }
    const dot = e.target.closest("[data-c]");
    if (dot) { await addHighlight(dot.dataset.c, "", hlStyle); return; }
    const btn = e.target.closest("[data-do]");
    if (!btn) return;
    const what = btn.dataset.do;
    if (what === "copy") {
      try { await navigator.clipboard.writeText(pending ? pending.toString() : ""); toast("Copied."); }
      catch (err) { toast("Could not copy."); }
      return;
    }
    if (what === "speak") {
      const text = pending ? pending.toString() : "";
      closeBars();
      speakText(text, stopSpeak);
      return;
    }
    if (what === "define") {
      const text = pending ? pending.toString() : "";
      const sent = sentenceFromRange(pending, text);
      closeBars();
      lookup(text, sent);
      return;
    }
    if (what === "translate") {
      const text = pending ? pending.toString() : "";
      closeBars();
      showTranslate(text);
      return;
    }
    if (what === "quote") {
      const text = pending ? pending.toString().replace(/\s+/g, " ").trim() : "";
      closeBars();
      openQuoteDialog({ text: text });
      return;
    }
    if (what === "note") {
      const quote = pending ? pending.toString().replace(/\s+/g, " ").trim() : "";
      const note = await askNote("Highlight note", "", quote, "What do you want to remember?");
      if (note && note.trim()) await addHighlight("yellow", note.trim(), hlStyle);
      return;
    }
    if (what === "card") {
      const front = pending ? pending.toString().replace(/\s+/g, " ").trim() : "";
      closeBars();
      makeCard(front);
    }
  });

  $("selbar").addEventListener("change", async (e) => {
    if (!e.target || e.target.id !== "sellabel") return;
    const pick = parseLabelKey(e.target.value);
    if (!pick) return;
    const info = labelInfo(pick.preset, pick.cat, pick.label);
    if (!info) { toast("That label is not in this preset."); return; }
    await addHighlight(info.color, "", info.style, info);
  });

  $("annpop").addEventListener("click", async (e) => {
    const sbtn = e.target.closest("[data-astyle]");
    if (sbtn && annPopup) {
      const ann0 = st.annotations.find((a) => a.id === annPopup);
      if (!ann0) { closeBars(); return; }
      await updateAnn(ann0.id, { style: sbtn.dataset.astyle });
      toast("Highlight style changed.");
      return;
    }
    const btn = e.target.closest("[data-ado]");
    if (!btn || !annPopup) return;
    const ann = st.annotations.find((a) => a.id === annPopup);
    if (!ann) { closeBars(); return; }
    if (btn.dataset.ado === "clearlabel") {
      await updateAnn(ann.id, { cat: "", label: "", preset: "" });
      toast("Label cleared.");
      return;
    }
    if (btn.dataset.ado === "define") {
      lookup(ann.quote || "", sentenceFromQuote(ann.quote || ""));
      return;
    }
    if (btn.dataset.ado === "delete") {
      await removeAnn(ann.id);
      return;
    }
    const note = await askNote(ann.note ? "Edit note" : "Add note", ann.note || "",
      ann.quote || "", "What do you want to remember?");
    if (note !== null) await updateAnn(ann.id, { note: note.trim() });
  });

  $("annpop").addEventListener("change", async (e) => {
    if (!e.target || e.target.id !== "annlabel" || !annPopup) return;
    const ann = st.annotations.find((a) => a.id === annPopup);
    if (!ann) { closeBars(); return; }
    const pick = parseLabelKey(e.target.value);
    if (!pick) {
      await updateAnn(ann.id, { cat: "", label: "", preset: "" });
      toast("Label cleared.");
      return;
    }
    const info = labelInfo(pick.preset, pick.cat, pick.label);
    if (!info) { toast("That label is not in this preset."); return; }
    await updateAnn(ann.id, { cat: info.cat, label: info.label, preset: info.preset,
      color: info.color, style: info.style });
    toast("Label updated.");
  });

  $("modal").addEventListener("click", (e) => {
    if (e.target === $("modal")) $("modal").classList.remove("on");
  });
  $("mcancel").addEventListener("click", () => $("modal").classList.remove("on"));

  document.addEventListener("click", async (e) => {
    const pickFmt = e.target.closest("[data-bfmt]");
    if (pickFmt) {
      location.href = "/reader?key=" + ENC + "&bfmt=" +
        encodeURIComponent(pickFmt.dataset.bfmt);
      return;
    }
    if (!e.target.closest("#expwrap") && $("expmenu")) {
      $("expmenu").hidden = true;
      $("expbtn").setAttribute("aria-expanded", "false");
    }
    if (!e.target.closest("#lightwrap") && $("lightpop")) {
      $("lightpop").hidden = true;
      $("lightbtn").setAttribute("aria-expanded", "false");
    }
    // A Define click lives in #selbar/#annpop; do not close the panel that
    // click just opened.
    if (!e.target.closest("#dict") && !e.target.closest("#selbar") &&
        !e.target.closest("#annpop")) hideDict();

    // The caret in the contents folds a part away; the number still jumps.
    const twist = e.target.closest("[data-twist]");
    if (twist) {
      toggleTocNode(twist.dataset.twist);
      return;
    }
    const goto = e.target.closest("[data-goto]");
    if (goto) {
      const n = Number(goto.dataset.goto);
      const wantRestore = n === cur;
      openChapter(n, wantRestore);
      if (window.innerWidth <= 820) $("side").classList.remove("open");
      return;
    }
    const rmAnn = e.target.closest("[data-rmann]");
    if (rmAnn) { removeAnn(rmAnn.dataset.rmann); return; }
    const jump = e.target.closest("[data-jump]");
    if (jump) {
      const ann = st.annotations.find((a) => a.id === jump.dataset.jump);
      if (!ann) return;
      if (PDF) { await pdfGoto(Number(ann.page) || 1, ann.id); return; }
      if (ann.chapter !== cur) await openChapter(ann.chapter, false);
      setTimeout(() => jumpToAnn(ann), 150);
      return;
    }
    const ansAllBtn = e.target.closest("[data-ansall]");
    if (ansAllBtn) { toggleAllAnswers(ansAllBtn.dataset.ansall); return; }
    const ansBtn = e.target.closest("[data-anstoggle]");
    if (ansBtn) { toggleAnswer(ansBtn); return; }
    const editCardQ = e.target.closest("[data-cardq]");
    if (editCardQ) { editCardFront(editCardQ.dataset.cardq); return; }
    const editCardBtn = e.target.closest("[data-card]");
    if (editCardBtn) { editCard(editCardBtn.dataset.card); return; }
    const rmCardBtn = e.target.closest("[data-rmcard]");
    if (rmCardBtn) { removeCard(rmCardBtn.dataset.rmcard); return; }
    const rmVocabBtn = e.target.closest("[data-rmvocab]");
    if (rmVocabBtn) { removeVocab(rmVocabBtn.dataset.rmvocab); return; }
    const toMasterBtn = e.target.closest("[data-tomaster]");
    if (toMasterBtn) { copyToMaster(toMasterBtn.dataset.tomaster); return; }
    const toMasterQuote = e.target.closest("[data-tomasterquote]");
    if (toMasterQuote) { copyQuoteToMaster(toMasterQuote.dataset.tomasterquote); return; }
    const editQuote = e.target.closest("[data-editquote]");
    if (editQuote) {
      const q = quotesList().find((it) => it.id === editQuote.dataset.editquote);
      if (q) openQuoteDialog(q);
      return;
    }
    const rmQuote = e.target.closest("[data-rmquote]");
    if (rmQuote) { removeQuote(rmQuote.dataset.rmquote); return; }
    const rmNote = e.target.closest("[data-rmnote]");
    if (rmNote) { removeNote(rmNote.dataset.rmnote); return; }
    const editZettel = e.target.closest("[data-editzettel]");
    if (editZettel) {
      const z = zettelsCache.find((it) => it.id === editZettel.dataset.editzettel);
      if (z) openZettelDialog(z);
      return;
    }
    const rmZettel = e.target.closest("[data-rmzettel]");
    if (rmZettel) { removeZettel(rmZettel.dataset.rmzettel); return; }

    const tab = e.target.closest("[data-tab]");
    if (tab) {
      if (document.documentElement.dataset.side !== "shown") setSide(true);
      document.querySelectorAll("[data-tab]").forEach((b) =>
        b.classList.toggle("on", b === tab));
            $("tocpane").hidden = tab.dataset.tab !== "toc";
      if (!$("tocpane").hidden) { requestAnimationFrame(tocReveal); setTimeout(tocReveal, 60); }
      $("searchpane").hidden = tab.dataset.tab !== "search";
      $("markspane").hidden = tab.dataset.tab !== "marks";
      $("foldspane").hidden = tab.dataset.tab !== "folds";
      $("cardspane").hidden = tab.dataset.tab !== "cards";
      $("vocabpane").hidden = tab.dataset.tab !== "vocab";
      $("summarypane").hidden = tab.dataset.tab !== "summary";
      $("quotespane").hidden = tab.dataset.tab !== "quotes";
      $("zettelspane").hidden = tab.dataset.tab !== "zettel";
      if (tab.dataset.tab === "zettel") refreshZettels();
      $("mindmappane").hidden = tab.dataset.tab !== "mindmap";
      if (tab.dataset.tab === "mindmap") refreshMindMap();
      placeTabMark();
      return;
    }
    if (e.target.closest("#addnote")) {
      const text = await askNote("Book note", "", currentTitle(),
        "A thought, a question, a page to return to…");
      if (!text || !text.trim()) return;
      try {
        const data = await api("/api/reader/note", {
          key: KEY, op: "add",
          note: { text: text.trim(), chapter: cur, chapter_title: currentTitle() },
        });
        st = data.state; renderProgressMarks();
        renderMarks();
        document.querySelector('[data-tab="marks"]').click();
        toast("Note saved.");
      } catch (err) { toast(err.message); }
      return;
    }
    if (e.target.closest("#addsum")) {
      const got = await askSummary(null);
      if (!got || !got.text.trim()) return;
      // One block per chapter: a second summary for the same chapter asks
      // first, then replaces the text in the block that is already there.
      const same = summaryChapters().find(
        (c) => Number(c.chapter) === Number(got.chapter));
      if (same && !confirm("Chapter " + got.chapter +
          " already has a summary. Replace it?")) return;
      await saveSummary(same ? { ...got, id: same.id } : got, !!same);
      document.querySelector('[data-tab="summary"]').click();
      return;
    }
    if (e.target.closest("#sumedit")) {
      const sm = (st && st.summary) || {};
      const text = await askNote("Whole-book summary", sm.overview || "", currentTitle(),
        "Paste the whole-book summary here…");
      if (text == null) return;
      try {
        const data = await api("/api/reader/summary", {
          key: KEY, op: "overview", text: text,
        });
        st = data.state; renderProgressMarks();
        renderMarks();
        toast("Whole-book summary saved.");
      } catch (err) { toast(err.message); }
      return;
    }
    const editSumBtn = e.target.closest("[data-editsum]");
    if (editSumBtn) {
      const item = summaryChapters().find((c) => c.id === editSumBtn.dataset.editsum);
      if (!item) return;
      const got = await askSummary(item);
      if (!got || !got.text.trim()) return;
      const other = summaryChapters().find(
        (c) => c.id !== item.id && Number(c.chapter) === Number(got.chapter));
      if (other && !confirm("Chapter " + got.chapter +
          " already has a summary. Replace it?")) return;
      await saveSummary({ ...got, id: item.id }, !!other);
      return;
    }
    const rmSumBtn = e.target.closest("[data-rmsum]");
    if (rmSumBtn) {
      // Pasted text has no other copy: a delete asks first.
      const gone = summaryChapters().find(
        (c) => String(c.id) === rmSumBtn.dataset.rmsum);
      const name = gone ? (gone.chapter_title || ("Chapter " + gone.chapter))
        : "this summary";
      if (!confirm("Delete the summary of " + name +
          "? This cannot be undone.")) return;
      try {
        const data = await api("/api/reader/summary", {
          key: KEY, op: "chapter-delete", id: rmSumBtn.dataset.rmsum,
        });
        st = data.state; renderProgressMarks();
        renderMarks();
        toast("Summary removed.");
      } catch (err) { toast(err.message); }
      return;
    }
    if (e.target.closest("#expbtn") && $("expmenu")) {
      const menu = $("expmenu");
      menu.hidden = !menu.hidden;
      $("expbtn").setAttribute("aria-expanded", menu.hidden ? "false" : "true");
      return;
    }
    if (e.target.closest("#lightbtn") && $("lightpop")) {
      const pop = $("lightpop");
      const opening = pop.hidden;
      pop.hidden = !pop.hidden;
      $("lightbtn").setAttribute("aria-expanded", pop.hidden ? "false" : "true");
      if (!pop.hidden) {
        syncLightPop(prefs());
        closeOtherPanels("#lightwrap");
      }
      return;
    }
    if (e.target.closest("#dclose")) { hideDict(); return; }

    // Footnote links open the note in a small popup at the link, so the
    // reader keeps the page, the reading place and the translation band.
    const fnA = e.target.closest(
      "#page a[href], #linkpage a[href], #ptbody a[href]");
    if (fnA && isFootnoteLink(fnA)) {
      const href = fnA.getAttribute("href") || "";
      if (href.charAt(0) === "#" && !/^#c\d+$/.test(href)) {
        e.preventDefault();
        showFootnote(cur, href.slice(1), fnA);
        return;
      }
      if (/^#c\d+$/.test(href) && fnA.dataset.frag) {
        e.preventDefault();
        const n = Number(fnA.dataset.jumpChapter || href.slice(2));
        if (n) showFootnote(n, fnA.dataset.frag, fnA);
        return;
      }
    } else if ($("fnpop").classList.contains("on") &&
               !e.target.closest("#fnpop")) {
      closeFootnote();
    }
    if (fnA && isFootnoteLink(fnA)) return;

    // A web link is outside the book: it opens in a new tab, so the reader
    // keeps the page, the reading place and the translation band.
    const web = e.target.closest(
      "#page a[href], #linkpage a[href], #ptbody a[href]");
    if (web) {
      const href = web.getAttribute("href") || "";
      if (/^(https?:|mailto:|\/\/)/i.test(href)) {
        e.preventDefault();
        window.open(web.href, "_blank", "noopener,noreferrer");
        return;
      }
    }

    // The translation band holds a copy of the same page, so a footnote link
    // there must open the same panel as it does in the page.
    const a = e.target.closest(
      "#page a[href^='#c'], #linkpage a[href^='#c'], #ptbody a[href^='#c']");
    if (a) {
      e.preventDefault();
      const n = Number(a.dataset.jumpChapter || a.getAttribute("href").slice(2));
      if (n) openLink(n, a.dataset.frag || "");
      return;
    }
  });

  $("prev").onclick = () => step(-1);
  $("next").onclick = () => step(1);
  const findInputs = ["findq","findmode","findcase","findscope"];
  const onFindChange = () => { findState.q = ""; findState.results = []; findState.curMark = -1; };
  $("findq").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      findStep(e.shiftKey ? -1 : 1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      clearFind();
      $("findq").value = "";
      $("findstatus").textContent = "";
    }
  });
  findInputs.forEach((id) => { const el = $(id); if (el) el.addEventListener("change", onFindChange); });
  $("findnext").onclick = () => findStep(1);
  $("findprev").onclick = () => findStep(-1);
  $("findclear").onclick = () => { clearFind(); $("findq").value = ""; $("findstatus").textContent = ""; savedFindPos = null; };
  const scb = $("searchclearbtn"); if (scb) scb.onclick = () => { const sl = $("searchlist"); if (sl) sl.innerHTML = ""; const scc = $("searchcount"); if (scc) scc.textContent = ""; };
  const markSearch = $("marksearch");
  if (markSearch) markSearch.addEventListener("input", () => renderMarks());
  const markFilter = $("markfilter");
  if (markFilter) markFilter.addEventListener("change", () => renderMarks());
  const presetPick = $("presetpick");
  if (presetPick) presetPick.addEventListener("change", () => setBookPreset(presetPick.value));
  $("findhome").onclick = () => { if (savedFindPos) { openChapter(savedFindPos.chapter, true); setTimeout(() => setScroll(savedFindPos.scroll), 400); savedFindPos = null; toast("Returned to reading position."); } };
  // Re-run highlight when mode/case changes while a query is active
  ["findmode","findcase"].forEach((id) => { const el = $(id); if (el) el.addEventListener("change", () => { const q = ($( "findq").value||"").trim(); if (q) { clearFind(); highlightFind(q); const m = findMarks(); if (m.length) m[0].scrollIntoView({block:"center"}); } }); });
  $("theme").onchange = (e) => {
    const p = prefs(); p.theme = e.target.value; savePrefs(p); applyPrefs();
  };
  $("face").onchange = (e) => {
    const p = prefs(); p.font = e.target.value; delete p.face;
    savePrefs(p); applyPrefs();
  };
  $("cols").onchange = (e) => setCols(e.target.value);
  $("align").onchange = (e) => {
    const p = prefs(); p.align = e.target.value; savePrefs(p); applyPrefs();
  };
  $("flow").onchange = (e) => setFlow(e.target.value);
  $("autobtn").onclick = () => setAuto(!autoOn);
  $("listen").onclick = () => toggleTtsMenu();
  ["wheel", "mousedown", "touchstart"].forEach((ev) =>
    scroller.addEventListener(ev, () => { if (autoOn) setAuto(false); }, { passive: true }));
  $("scard").onclick = () => flipCard();
  $("snext").onclick = () => studyStep(1);
  $("sprev").onclick = () => studyStep(-1);
  $("sshuffle").onclick = () => {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    idx = 0; showCard();
  };
  $("sclose").onclick = () => $("study").classList.remove("on");
  $("studybtn").onclick = () => openStudy();
  if ($("cardreviewbtn")) $("cardreviewbtn").onclick = () => openCardReview();
  if ($("scagain")) $("scagain").onclick = () => gradeCard("again");
  if ($("schard")) $("schard").onclick = () => gradeCard("hard");
  if ($("scgood")) $("scgood").onclick = () => gradeCard("good");
  $("newcard").onclick = () => makeCard("");
  ["cardlist", "vocablist"].forEach((id) => {
    const box = $(id);
    if (!box) return;
    box.addEventListener("change", (e) => {
      const c = e.target.closest("[data-bulksel]");
      if (!c) return;
      const kind = c.dataset.bulksel;
      const sel = kind === "card" ? selCards : selVocab;
      if (c.checked) sel.add(c.dataset.id); else sel.delete(c.dataset.id);
      paintBulk(kind);
    });
  });
  if ($("cardSelAll")) $("cardSelAll").addEventListener("change", (e) => selectAllBulk("card", e.target.checked));
  if ($("vocabSelAll")) $("vocabSelAll").addEventListener("change", (e) => selectAllBulk("vocab", e.target.checked));
  if ($("cardDelSel")) $("cardDelSel").onclick = () => bulkDelete("card");
  if ($("vocabDelSel")) $("vocabDelSel").onclick = () => bulkDelete("vocab");
  $("bookfmt").onchange = (e) => {
    location.href = "/reader?key=" + ENC + "&bfmt=" +
      encodeURIComponent(e.target.value);
  };
  $("feel").onchange = (e) => {
    const p = prefs();
    applyFeelPreset(p, e.target.value);
    savePrefs(p);
    applyPrefs();
  };
  // Screen light. Brightness repaints the overlay only; the ComfortLight
  // slider takes the wheel from Auto, exactly as the e-reader's does.
  $("pbright").oninput = (e) => {
    const p = prefs();
    p.bright = Number(e.target.value);
    savePrefs(p);
    applyLook(p);
  };
  $("pwarmth").oninput = (e) => {
    const p = prefs();
    p.blue = Number(e.target.value);
    p.blueauto = false;
    savePrefs(p);
    applyPrefs();
  };
  $("pauto").onchange = (e) => {
    const p = prefs();
    p.blueauto = e.target.checked;
    savePrefs(p);
    applyPrefs();
  };
  // A contents row navigates from the row itself: the click opens the entry
  // on the first press and never reaches the page-wide click handler.
  const tocPane = $("tocpane");
  if (tocPane) {
    tocPane.addEventListener("click", (e) => {
      const tool = e.target.closest("[data-toc]");
      if (tool) {
        e.stopPropagation();
        tocSetMode(tool.dataset.toc === "expand" ? "all" : "collapse");
        return;
      }
      const tw = e.target.closest("[data-twist]");
      if (tw) {
        e.stopPropagation();
        toggleTocNode(tw.dataset.twist);
        return;
      }
      const go = e.target.closest("[data-goto]");
      if (!go) return;
      e.stopPropagation();
      const n = Number(go.dataset.goto);
      const frag = go.dataset.frag;
      tocActiveN = n;
      tocActivePath = go.dataset.tocpath || null;
      tocActiveFor = M;
      const finish = () => {
        try { renderToc(); } catch (e) {}
        if (frag) {
          let el = null;
          try { el = document.getElementById(frag); } catch (e) {}
          if (!el) {
            try { el = document.getElementById(decodeURIComponent(frag)); } catch (e) {}
          }
          if (!el) {
            try { el = document.querySelector('[id="' + frag.replace(/"/g, '\\"') + '"]'); } catch (e) {}
          }
          if (el) el.scrollIntoView({ block: "start" });
        }
        if (window.innerWidth <= 820) $("side").classList.remove("open");
      };
      if (frag && n === cur) {
        finish();
      } else if (frag) {
        openChapter(n, false).then(finish).catch(finish);
      } else {
        openChapter(n, n === cur);
        if (window.innerWidth <= 820) $("side").classList.remove("open");
      }
    });
  }
  if (tocPane) {
    tocPane.addEventListener("change", (e) => {
      const sel = e.target.closest("[data-toclevel]");
      if (!sel) return;
      e.stopPropagation();
      tocSetMode(sel.value);
    });
  }
  const sidepin = $("sidepin");
  if (sidepin) sidepin.onclick = () => {
    const p = prefs(); p.sidePinned = !p.sidePinned; savePrefs(p);
    applyPin();
    if (!p.sidePinned) scheduleSideHide();
  };
  const sidehover = $("sidehover");
  if (sidehover) sidehover.addEventListener("mouseenter", () => {
    if (window.__focusModeOn || prefs().sideHover === false) return;
    if (!isPinned() && document.documentElement.dataset.side !== "shown") setSide(true);
  });
  const sidebtn = $("sidebtn");
  if (sidebtn) sidebtn.onclick = () => setSide($("side").hidden);
  const sideEl = $("side");
  if (sideEl) {
    sideEl.addEventListener("mouseenter", () => {
      if (window.__focusModeOn) return;
      if (document.documentElement.dataset.side === "shown" && !isPinned()) {
        clearSideTimer(); scheduleSideHide();
      }
    });
    sideEl.addEventListener("mousemove", () => {
      if (window.__focusModeOn) return;
      if (document.documentElement.dataset.side === "shown" && !isPinned()) {
        clearSideTimer(); scheduleSideHide();
      }
    });
    sideEl.addEventListener("mouseleave", () => {
      if (document.documentElement.dataset.side === "shown" && !isPinned()) {
        scheduleSideHide();
      }
    });
  }
  const sidecollapse = $("sidecollapse");
  if (sidecollapse) sidecollapse.onclick = () =>
    setSide(document.documentElement.dataset.side !== "shown");
  $("lclose").onclick = closeLink;
  $("lgoto").onclick = () => {
    const n = linkN;
    closeLink();
    openChapter(n, false);
  };
  $("linkpop").addEventListener("mousedown", (e) => {
    if (e.target === $("linkpop")) closeLink();
  });
  $("fnclose").onclick = closeFootnote;

  scroller.addEventListener("scroll", () => {
    if (M && M.chapters.length) updatePos();
    closeBars();
    savePosition(false);
  }, { passive: true });

  // The reader moving is what ends a restore: the restore's own scrolls must
  // not count, or the place would be saved before it was put back.
  function stopRestore() {
    clearTimeout(restoreEndTimer);
    restoringPos = false;
  }
  ["wheel", "pointerdown", "touchstart"].forEach((ev) => {
    scroller.addEventListener(ev, stopRestore, { passive: true });
  });
  document.addEventListener("keydown", stopRestore, true);

  // the wheel scrolls the text; at the end of a chapter it moves on
  let wheelLock = 0;
  function wheelLineH() {
    const cs = getComputedStyle(page);
    const lh = parseFloat(cs.lineHeight);
    return lh > 0 ? lh : (parseFloat(cs.fontSize) || 19) * 1.7;
  }
  scroller.addEventListener("wheel", (e) => {
    if (!M || M.native) return;
    const now = Date.now();
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    const down = delta > 0;
    const wstep = prefs().wstep || "line";
    if (spread) {
      // Line and pixel modes need vertical scrolling. A paged layout uses
      // horizontal columns, so switch to the continuous page instead of
      // creeping sideways; the next notch scrolls by line or pixel.
      if (wstep !== "page") {
        e.preventDefault();
        if (now < wheelLock) return;
        wheelLock = now + 700;
        const p = prefs();
        p.flow = "scroll";
        savePrefs(p);
        keepPlaceThrough(applyPrefs);
        toast("Wheel by " + (wstep === "line" ? "line" : "pixels") +
          " uses the Continuous layout.");
        return;
      }
      if (now < wheelLock) { e.preventDefault(); return; }
      const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
      if (down && scroller.scrollLeft >= max - 2 && cur < M.chapters.length) {
        e.preventDefault(); wheelLock = now + 750;
        openChapter(cur + 1, false);
        return;
      }
      if (!down && scroller.scrollLeft <= 2 && cur > 1) {
        e.preventDefault(); wheelLock = now + 750;
        openChapter(cur - 1, { atEnd: true });
        return;
      }
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        if (!e.deltaY) return;
        wheelLock = now + 420;
        goPage(pageIndex() + (e.deltaY > 0 ? 1 : -1));
      }
      return;
    }
    // Continuous scroll mode: one notch moves by line, page or pixel.
    e.preventDefault();
    if (now < wheelLock) return;
    const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    if (down && scroller.scrollTop >= max - 2 && cur < M.chapters.length) {
      wheelLock = now + 700;
      openChapter(cur + 1, false);
      return;
    }
    if (!down && scroller.scrollTop <= 2 && cur > 1) {
      wheelLock = now + 700;
      openChapter(cur - 1, { atEnd: true });
      return;
    }
    const amount = wstep === "page" ? scroller.clientHeight * 0.92
      : wstep === "pixel" ? 70 : wheelLineH() * 3;
    scroller.scrollTop = Math.min(max, Math.max(0,
      scroller.scrollTop + (down ? 1 : -1) * amount));
  }, { passive: false });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) savePosition(true);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("mindmapmodal").classList.contains("on")) {
      collapseMindMap();
      return;
    }
    if (e.key === "Escape" && $("donatedlg").classList.contains("on")) {
      if (window.__donateClose) window.__donateClose();
      return;
    }
    if (e.key === "Escape" && $("helpmodal").classList.contains("on")) {
      if (window.__helpClose) window.__helpClose();
      return;
    }
    if (e.key === "Escape" && window.__focusModeOn) {
      if (window.__toggleFocusMode) window.__toggleFocusMode(false);
      return;
    }
    if (e.key === "Escape") {
      closeBars();
      hideDict();
      closeLink();
      closeFootnote();
      closeFoldMenu();
      if ($("expmenu")) $("expmenu").hidden = true;
      $("study").classList.remove("on");
      if (speaking) stopSpeak();
      if (autoOn) setAuto(false);
    }
    const studyOpen = $("study").classList.contains("on");
    if (studyOpen) {
      if (e.key === "Escape") { $("study").classList.remove("on"); return; }
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); flipCard(); return; }
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); studyStep(1); return; }
      if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); studyStep(-1); return; }
      if (cardReviewMode) {
        const gk = e.key.toLowerCase();
        if (gk === "1" || gk === "a") { e.preventDefault(); gradeCard("again"); return; }
        if (gk === "2" || gk === "h") { e.preventDefault(); gradeCard("hard"); return; }
        if (gk === "3" || gk === "g") { e.preventDefault(); gradeCard("good"); return; }
      }
      return;
    }
    const vocabOpen = $("vstudy").classList.contains("on");
    if (vocabOpen) {
      if (e.key === "Escape") { stopVocabSpeech(); $("vstudy").classList.remove("on"); return; }
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); flipVocab(); return; }
            if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); vocabStep(1); return; }
      if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); vocabStep(-1); return; }
      const gk = e.key.toLowerCase();
      if (gk === "1" || gk === "a") { e.preventDefault(); gradeVocab("again"); return; }
      if (gk === "2" || gk === "h") { e.preventDefault(); gradeVocab("hard"); return; }
      if (gk === "3" || gk === "g") { e.preventDefault(); gradeVocab("good"); return; }
      return;
    }
    // An overlay owns the keyboard while it is up. The speed reader is the
    // reason this is explicit: it listens for Space to play and pause, and both
    // handlers sit on document, so without this the page turned underneath
    // first and Space did two things at once.
    const overlay = ["spritzmodal", "moonmodal", "vstudy", "helpmodal", "mindmapmodal", "donatedlg"].some((id) => {
      const el = $(id);
      return el && el.classList.contains("on");
    }) || !!document.querySelector(".qm:not([hidden])");
    const typing = overlay ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) ||
      $("modal").classList.contains("on") ||
      $("linkpop").classList.contains("on") ||
      $("fmtpick").classList.contains("on");
    // `?` (Shift+/ on most layouts) opens the Help overlay, and closes it again
    // when it is already up. The combination is rebindable like the rest.
    const editing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
    if (!editing && hit("help", e)) {
      const help = $("helpmodal");
      if (help) {
        e.preventDefault();
        if (help.classList.contains("on")) { if (window.__helpClose) window.__helpClose(); }
        else if (window.__helpOpen) window.__helpOpen();
      }
      return;
    }
    if (typing) return;
    // Read aloud owns Space while it is on: pause or continue it instead of
    // turning the page or moving auto-scroll.
    if (speaking && e.key === " " && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      toggleTtsPause();
      return;
    }
    // While auto-scroll runs: Space pauses or continues, Up and Down change
    // the speed. Esc exits (handled above).
    if (autoOn) {
      if (e.key === " " && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        toggleAutoPause();
        return;
      }
      if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.altKey &&
          !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        e.preventDefault();
        setAutoLevel(autoLevel() + (e.key === "ArrowUp" ? 1 : -1));
        return;
      }
    }
    if (window.__focusModeOn) {
      if (hit("fold", e)) {
        e.preventDefault();
        if (window.__addFold) window.__addFold();
        return;
      }
      if (hit("unit", e)) {
        e.preventDefault();
        const order = ["paragraph", "sentence", "line", "word"];
        const cur = prefs().focusUnit || "paragraph";
        const next = order[(order.indexOf(cur) + 1) % order.length];
        if (window.__setFocusUnit) window.__setFocusUnit(next);
        return;
      }
            // Space (with or without Shift) pauses/resumes focus reading.
      if (e.key === " " && !e.altKey && !e.ctrlKey) {
        e.preventDefault();
        if (window.__toggleFocusPause) window.__toggleFocusPause();
        return;
      }
      // Ctrl+Up / Ctrl+Down adjust the number of words grouped in focus mode.
      if (e.ctrlKey && !e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        try {
        const cur = (window.__focusWordCount ? window.__focusWordCount() : 1);
        const next = (e.key === "ArrowUp") ? Math.min(10, cur + 1) : Math.max(1, cur - 1);
        const q = prefs();
        q.focusWordCount = next;
        savePrefs(q);
        try { window.__focusPinUntil = 0; } catch (e) {}
        applyPrefs();
        if (window.__syncWcBtn) window.__syncWcBtn();
        try {
          if (window.__focusModeOn && window.__updateFocusMarks) window.__updateFocusMarks();
          const curEl = page && page.querySelector('.fw.focus-current');
          if (curEl && window.__applyFocusHighlight && window.__focusUnit) window.__applyFocusHighlight(curEl, window.__focusUnit());
        } catch (e) {}
        toast("Words grouped: " + next);
        return;
        } catch (e) {}
      }
      // Shift+Up / Shift+Down adjust the auto-read WPM in focus mode.
      if (e.shiftKey && !e.altKey && !e.ctrlKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        if (window.__adjustAutoWpm) window.__adjustAutoWpm(e.key === "ArrowUp" ? 5 : -5);
        return;
      }
      if (hit("nextUnit", e)) {
        e.preventDefault(); if (window.__focusStep) window.__focusStep(1); return;
      }
      if (hit("prevUnit", e)) {
        e.preventDefault(); if (window.__focusStep) window.__focusStep(-1); return;
      }
      if (hit("slow", e)) {
        e.preventDefault();
        const cb = window.__autoEnableCheckbox;
        const sl = window.__autoWpmSlider;
        if (cb && !cb.checked) { cb.checked = true; cb.dispatchEvent(new Event("change")); }
        if (sl) { sl.value = Math.max(0, Number(sl.value) - 5); sl.dispatchEvent(new Event("input")); }
        return;
      }
      if (hit("fast", e)) {
        e.preventDefault();
        const cb = window.__autoEnableCheckbox;
        const sl = window.__autoWpmSlider;
        if (cb && !cb.checked) { cb.checked = true; cb.dispatchEvent(new Event("change")); }
        if (sl) { sl.value = Math.min(100, Number(sl.value) + 5); sl.dispatchEvent(new Event("input")); }
        return;
      }
      if ((e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === " " || e.key === "PageDown") && !e.altKey && !e.ctrlKey) {
        e.preventDefault();
        if (window.__focusStep) window.__focusStep(1);
        return;
      }
      if ((e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") && !e.altKey && !e.ctrlKey) {
        e.preventDefault();
        if (window.__focusStep) window.__focusStep(-1);
        return;
      }
    }
    if (e.key === "ArrowLeft" && !e.altKey && !e.ctrlKey) { e.preventDefault(); step(-1); return; }
    if (e.key === "ArrowRight" && !e.altKey && !e.ctrlKey) { e.preventDefault(); step(1); return; }
    if (e.key === "ArrowUp" && !e.altKey && !e.ctrlKey) {
      e.preventDefault();
      if (PDF) pdfStep(-1);
      else if (M && M.chapters && M.chapters.length > 1) openChapter(cur - 1, false);
      else step(-1);
      return;
    }
    if (e.key === "ArrowDown" && !e.altKey && !e.ctrlKey) {
      e.preventDefault();
      if (PDF) pdfStep(1);
      else if (M && M.chapters && M.chapters.length > 1) openChapter(cur + 1, false);
      else step(1);
      return;
    }
    if (e.key === "PageUp" && !e.altKey && !e.ctrlKey) { e.preventDefault(); step(-1); return; }
    if (e.key === "PageDown" && !e.altKey && !e.ctrlKey) { e.preventDefault(); step(1); return; }
    if (e.key === "Home" && !e.altKey && !e.ctrlKey) {
      e.preventDefault(); openChapter(1, false); return;
    }
    if (e.key === "End" && !e.altKey && !e.ctrlKey) {
      e.preventDefault();
      if (M && M.chapters.length) openChapter(M.chapters.length, { atEnd: true });
      return;
    }
    if (e.key === " " && !e.altKey && !e.ctrlKey) {
      if (window.getSelection().toString().trim()) return;
      e.preventDefault(); step(1); return;
    }
    // Bare letters only: with Ctrl held these are browser commands (Ctrl+F is
    // the browser's find, Ctrl+A selects the page), and they must not fire the
    // reading shortcuts listed in Help.
    const plain = !e.altKey && !e.ctrlKey && !e.metaKey;
    // Keys for the selection. They come after the focus-mode block, so N/P keep
    // their focus meaning while focus reading is on.
    if (plain) {
      if (hit("hl", e) && selAction("highlight")) { e.preventDefault(); return; }
      if (hit("note", e) && selAction("note")) { e.preventDefault(); return; }
      if (hit("card", e) && selAction("card")) { e.preventDefault(); return; }
      if (hit("define", e) && selAction("define")) { e.preventDefault(); return; }
    }
    if (plain && hit("auto", e)) { setAuto(!autoOn); return; }
    if (plain && hit("listen", e)) { toggleListen(); return; }
    // Read aloud speed: [ slower, ] faster. In focus mode the same keys
    // change the focus auto-read pace instead (handled above).
    if (plain && hit("ttsSlow", e)) {
      e.preventDefault(); setTtsSpeed(ttsSpeed() - 0.05); return;
    }
    if (plain && hit("ttsFast", e)) {
      e.preventDefault(); setTtsSpeed(ttsSpeed() + 0.05); return;
    }
    if (plain && hit("side", e)) {
      const shown = !!(document.documentElement && document.documentElement.dataset &&
        document.documentElement.dataset.side === "shown");
      setSide(!shown); return;
    }
    if (plain && hit("focus", e)) { if (window.__toggleFocusMode) window.__toggleFocusMode(); return; }
  });

  // Reading record: active minutes and pages turned, sent in small batches.
  let recSeconds = 0;
  let recPages = 0;
  let recWords = 0;
  let recTick = 0;
  let recTimer = 0;
  // Words on the page that was just read: the sheet's text split over the
  // number of screens the chapter holds. Used for words-per-minute.
  function recPageWords() {
    try {
      if (!page || !scroller) return 0;
      const cw = Math.max(1, scroller.clientWidth || 1);
      const screens = Math.max(1, Math.round((scroller.scrollWidth || cw) / cw));
      const txt = (page.textContent || "").replace(/\s+/g, " ").trim();
      if (!txt) return 0;
      return Math.round(txt.split(" ").length / screens);
    } catch (e) { return 0; }
  }
  function recTitle() {
    try {
      if (typeof M !== "undefined" && M && M.title) return String(M.title);
      const bt = $("btitle");
      if (bt && bt.textContent && bt.textContent !== "Untitled") return bt.textContent.trim();
    } catch (e) {}
    return String(document.title || "").replace(/ · Calibre Crawler$/, "");
  }
  function recFlush(keepalive) {
    if (!KEY || (recSeconds < 5 && recPages <= 0)) return;
    const seconds = Math.round(recSeconds);
    const pages = recPages;
    const words = Math.round(recWords);
    recSeconds = 0; recPages = 0; recWords = 0;
    try {
      fetch("/api/reading-record", {
        method: "POST", keepalive: !!keepalive,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seconds, pages, words, key: KEY, title: recTitle() }),
      }).catch(() => {});
    } catch (e) {}
  }
  function recStart() {
    if (recTimer) return;
    recTick = Date.now();
    recTimer = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(120, Math.max(0, (now - recTick) / 1000));
      recTick = now;
      if (document.visibilityState === "visible" && M) recSeconds += dt;
      if (recSeconds >= 60 || recPages >= 5) recFlush(false);
    }, 15000);
  }
  function recPage(words) {
    recPages += 1;
    if (words > 0) recWords += words;
    if (recPages >= 5) recFlush(false);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) recFlush(false);
    else recTick = Date.now();
  });

  // Tell the library page that this reader window is going away, so it
  // reloads the Continue reading shelf. Safe to call more than once.
  function tellLibraryClosed() {
    try {
      if (typeof BroadcastChannel === "function") {
        const ch = new BroadcastChannel("crawler-reading");
        ch.postMessage({ type: "reader-closed", key: KEY });
        ch.close();
      }
    } catch (e) {}
  }

  window.addEventListener("beforeunload", () => {
    recFlush(true); savePosition(true); tellLibraryClosed();
  });

  // Let the book file go when this page goes: a held EPUB cannot be edited or
  // replaced in Calibre until this process closes it.
  window.addEventListener("pagehide", () => {
    if (!KEY) return;
    recFlush(true);
    try { localStorage.setItem("crawlerMoonExportNote", "1"); } catch (e) {}
    // Send the current place with the close call: the server saves it and
    // then writes it into Moon+ Reader's .po file, so Moon+ resumes there.
    const body = { key: KEY };
    try {
      if (M && !PDF && !M.native && !restoringPos) {
        body.chapter = cur;
        body.offset = scrollRatio();
        body.anchor = positionAnchor();
        body.total = M.chapters.length;
        body.percent = bookPct() / 100;
      }
    } catch (e) {}
    try {
      fetch("/api/reader/close", {
        method: "POST", keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch (e) {}
    tellLibraryClosed();
  });

  /* ------------------------------ auto-hide cursor ---------------------- */
  (function () {
    let cursorTimer = null;
    function showCursor() {
      document.body.classList.remove("cursor-hidden");
      if (cursorTimer) clearTimeout(cursorTimer);
      cursorTimer = setTimeout(() => {
        const ae = document.activeElement;
        if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
        document.body.classList.add("cursor-hidden");
      }, 3000);
    }
    document.addEventListener("mousemove", showCursor, { passive: true });
    document.addEventListener("mousedown", showCursor, { passive: true });
    document.addEventListener("keydown", showCursor, { passive: true });
    document.addEventListener("touchstart", showCursor, { passive: true });
    showCursor();
  })();

  /* ------------------------------ header auto-hide / pin --------------- */
  (function () {
    let headerHideTimer = null;
    let headerHovering = false;
    const header = () => document.querySelector("header");
    function headerPinnedNow() { return !!(prefs().pinbar); }
    function applyGone() {
      const h = header(); if (!h) return;
      if (h.classList.contains("faded") && !headerPinnedNow()) {
        h.classList.add("gone");
        if (typeof placeTints === "function") placeTints();
      }
    }
    function applyHeaderPin() {
      const pinned = headerPinnedNow();
      const btn = $("pinbarbtn");
      if (btn) { btn.classList.toggle("on", pinned);
        btn.setAttribute("aria-pressed", pinned ? "true" : "false"); }
      const h = header(); if (!h) return;
      if (pinned) {
        h.classList.remove("gone"); h.classList.remove("faded");
        if (headerHideTimer) { clearTimeout(headerHideTimer); headerHideTimer = null; }
            } else {
        scheduleHide();
      }
    }

    // Focus mode (iA Writer style): hide the chrome and dim everything but
    // the passage currently in the centre of the page.
    let focusModeOn = false;
    window.__focusModeOn = false;
    let focusPaused = false;
    let focusPinUntil = 0;
    let autoTimer = null;
    let currentFocusEl = null;
    let autoCountdownTimer = null;
    let autoCountdownEnd = 0;
    let cursorHideTimer = null;
    let focusRaf = 0;
    window.__focusRaf = () => focusRaf;
    function clearFocusMarks() {
      if (!page) return;
      page.querySelectorAll(".focus-current,.focus-dim").forEach((el) => {
        el.classList.remove("focus-current", "focus-dim");
      });
    }
    function focusUnit() { return (prefs().focusUnit || "paragraph"); }
    function focusWordCount() {
      const n = Number(prefs().focusWordCount || 1);
      return Math.max(1, Math.min(10, isNaN(n) ? 1 : n));
    }
    // Group consecutive Word-unit tokens into chunks of up to N words, but never
    // crossing a sentence boundary (sid changes after . ! ?). Each group is a
    // {start, end} index range into the spans array.
    function wordGroups(spans) {
      const N = focusWordCount();
      const groups = [];
      let i = 0;
      while (i < spans.length) {
        const startSid = spans[i].dataset.sid;
        let end = i;
        const maxEnd = Math.min(spans.length - 1, i + N - 1);
        for (let j = i; j <= maxEnd; j++) {
          end = j;
          if (spans[j].dataset.sid !== startSid) { end = j - 1; break; }
          if (/[.!?]["')\]]*$/.test(spans[j].textContent || "")) break;
        }
        if (end < i) end = i;
        groups.push({ start: i, end: end });
        i = end + 1;
      }
      return groups;
    }
    function wrapFocusWords() {
      if (!page) return;
      if (page.dataset.focusWrapped && !page.querySelector(".fw")) delete page.dataset.focusWrapped;
      if (page.dataset.focusWrapped) return;
      const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT, null);
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      let sid = 0;
      nodes.forEach((textNode) => {
        const text = textNode.nodeValue;
        if (!text || !text.trim()) return;
        const frag = document.createDocumentFragment();
        const tokens = text.split(/(\s+)/);
        tokens.forEach((tok) => {
          if (!tok) return;
          if (/^\s+$/.test(tok)) {
            frag.appendChild(document.createTextNode(tok));
            return;
          }
          const span = document.createElement("span");
          span.className = "fw";
          span.dataset.sid = String(sid);
          span.textContent = tok;
          frag.appendChild(span);
          if (/[.!?]["')\]]*$/.test(tok)) sid++;
        });
        if (textNode.parentNode) textNode.parentNode.replaceChild(frag, textNode);
      });
      page.dataset.focusWrapped = "1";
    }
    function updateFocusMarks() {
      if (!window.__focusModeOn || !page || !scroller) return;
      if (Date.now() < focusPinUntil) return;
      const unit = focusUnit();
      const sr = scroller.getBoundingClientRect();
      const center = sr.top + sr.height / 2;
      if (unit === "paragraph") {
        const blocks = Array.from(page.querySelectorAll(
          "p,h1,h2,h3,h4,h5,h6,li,blockquote,div"));
        const textBlocks = blocks.filter((el) =>
          (el.textContent || "").trim().length > 0);
        let best = null, bestDist = Infinity;
        textBlocks.forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) return;
          const mid = r.top + r.height / 2;
          const d = Math.abs(mid - center);
          if (d < bestDist) { bestDist = d; best = el; }
        });
        blocks.forEach((el) => {
          el.classList.remove("focus-current", "focus-dim");
          const hasText = (el.textContent || "").trim().length > 0;
          if (!hasText) return;
          el.classList.add(el === best ? "focus-current" : "focus-dim");
        });
        return;
      }
      wrapFocusWords();
      const spans = Array.from(page.querySelectorAll(".fw"));
      if (!spans.length) return;
      let best = null, bestDist = Infinity;
      spans.forEach((sp) => {
        const r = sp.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        const mid = r.top + r.height / 2;
        const d = Math.abs(mid - center);
        if (d < bestDist) { bestDist = d; best = sp; }
      });
      if (!best) return;
      const bestTop = Math.round(best.getBoundingClientRect().top);
      const bestSid = best.dataset.sid;
      const bestIndex = Math.max(0, spans.indexOf(best));
      // Highlight up to N words from bestIndex, capped at the sentence boundary
      // (sid change) — O(N), not O(n), so this stays cheap on scroll.
      let gStart = bestIndex, gEnd = bestIndex;
      const N = focusWordCount();
      const startSid = spans[bestIndex].dataset.sid;
      for (let j = bestIndex + 1; j < Math.min(spans.length, bestIndex + N); j++) {
        if (spans[j].dataset.sid !== startSid) break;
        if (/[.!?]["')\]]*$/.test(spans[j - 1].textContent || "")) break;
        gEnd = j;
      }
      spans.forEach((sp, i) => {
        sp.classList.remove("focus-current", "focus-dim");
        let keep = false;
        if (unit === "word") keep = (i >= gStart && i <= gEnd);
        else if (unit === "sentence") keep = (sp.dataset.sid === bestSid);
        else if (unit === "line") keep = (Math.round(sp.getBoundingClientRect().top) === bestTop);
        sp.classList.add(keep ? "focus-current" : "focus-dim");
      });
    }
    function applyFocusHighlight(target, unit) {
      if (!page) return;
      currentFocusEl = target;
      page.querySelectorAll(".focus-current,.focus-dim").forEach((el) => {
        el.classList.remove("focus-current", "focus-dim");
      });
      if (unit === "paragraph") {
        const blocks = Array.from(page.querySelectorAll(
          "p,h1,h2,h3,h4,h5,h6,li,blockquote,div"));
        blocks.forEach((b) => {
          const hasText = (b.textContent || "").trim().length > 0;
          if (!hasText) return;
          b.classList.add(b === target ? "focus-current" : "focus-dim");
        });
        return;
      }
      wrapFocusWords();
      const spans = Array.from(page.querySelectorAll(".fw"));
      let keep = new Set();
      if (unit === "word") {
        const idx = Math.max(0, spans.indexOf(target));
        const N = focusWordCount();
        const startSid = spans[idx].dataset.sid;
        let end = idx;
        for (let j = idx + 1; j < Math.min(spans.length, idx + N); j++) {
          if (spans[j].dataset.sid !== startSid) break;
          if (/[.!?]["')\]]*$/.test(spans[j - 1].textContent || "")) break;
          end = j;
        }
        for (let i = idx; i <= end; i++) keep.add(spans[i]);
      } else if (unit === "sentence") {
        spans.forEach((s) => { if (s.dataset.sid === target.dataset.sid) keep.add(s); });
      } else if (unit === "line") {
        const top = Math.round(target.getBoundingClientRect().top);
        spans.forEach((s) => { if (Math.round(s.getBoundingClientRect().top) === top) keep.add(s); });
      }
      spans.forEach((s) => {
        s.classList.add(keep.has(s) ? "focus-current" : "focus-dim");
      });
    }
    function focusTargets() {
      const unit = focusUnit();
      let targets = [];
      if (unit === "paragraph") {
        const blocks = Array.from(page.querySelectorAll(
          "p,h1,h2,h3,h4,h5,h6,li,blockquote,div"));
        targets = blocks.filter((el) => (el.textContent || "").trim().length > 0);
      } else {
        wrapFocusWords();
        const spans = Array.from(page.querySelectorAll(".fw"));
        if (unit === "word") targets = spans;
        else if (unit === "sentence") {
          const seen = new Set();
          spans.forEach((sp) => {
            if (!seen.has(sp.dataset.sid)) { seen.add(sp.dataset.sid); targets.push(sp); }
          });
        } else if (unit === "line") {
          const seen = new Set();
          spans.forEach((sp) => {
            const top = Math.round(sp.getBoundingClientRect().top);
            if (!seen.has(top)) { seen.add(top); targets.push(sp); }
          });
        }
      }
      return targets;
    }
        function focusFirst() {
      if (!page || !scroller) return;
      const targets = focusTargets();
      if (!targets.length) return;
      scroller.scrollTop = 0;
      applyFocusHighlight(targets[0], focusUnit());
      focusPinUntil = Date.now() + 400;
      if (window.__focusModeOn && autoWpm) scheduleAuto();
    }
    function focusStartFromSelection() {
      try {
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount || !sel.toString().trim()) return false;
        const range = sel.getRangeAt(0);
        const rect = (function () { try { return range.getBoundingClientRect(); } catch (e) { return null; } })();
        const startEl = (range.startContainer && range.startContainer.nodeType === 3)
          ? range.startContainer.parentElement : range.startContainer;
        const targets = focusTargets();
        if (!targets.length) return false;
        let target = null;
        let el = startEl;
        while (el && el !== page) {
          if (targets.indexOf(el) >= 0) { target = el; break; }
          el = el.parentElement;
        }
        if (!target) {
          const center = (rect && rect.height) ? (rect.top + rect.height / 2)
            : (scroller.getBoundingClientRect().top + scroller.clientHeight / 2);
          let best = 0, bestDist = Infinity;
          targets.forEach((t, i) => {
            const r = t.getBoundingClientRect();
            const mid = r.top + r.height / 2;
            const d = Math.abs(mid - center);
            if (d < bestDist) { bestDist = d; best = i; }
          });
          target = targets[best];
        }
        if (!target) return false;
        try { target.scrollIntoView({ block: "center", behavior: "instant" }); } catch (e) {}
        applyFocusHighlight(target, focusUnit());
        focusPinUntil = Date.now() + 400;
        try { sel.removeAllRanges(); } catch (e) {}
        try { toast("Starting focus from your selection"); } catch (e) {}
        return true;
      } catch (e) { return false; }
    }
    const FOCUS_BLOCKS = "p,h1,h2,h3,h4,h5,h6,li,blockquote,div";
    function focusBlockOf(el) {
      while (el && el !== page) {
        if (el.matches && el.matches(FOCUS_BLOCKS)) return el;
        el = el.parentElement;
      }
      return null;
    }
    function focusBlockPath(block) {
      const out = [];
      let node = block;
      while (node && node !== page && node.parentNode) {
        out.unshift(Array.prototype.indexOf.call(node.parentNode.children, node));
        node = node.parentNode;
      }
      return out;
    }
    function focusOffsetIn(block, node) {
      try {
        const r = document.createRange();
        r.selectNodeContents(block);
        r.setEndBefore(node);
        return r.toString().length;
      } catch (e) { return 0; }
    }
    function focusRangeAt(block, start, length) {
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, null);
      let pos = 0, startNode = null, startOff = 0, endNode = null, endOff = 0, n;
      while ((n = walker.nextNode())) {
        const next = pos + n.nodeValue.length;
        if (!startNode && start >= pos && start <= next) {
          startNode = n; startOff = start - pos;
        }
        if (startNode && start + length >= pos && start + length <= next) {
          endNode = n; endOff = start + length - pos;
          break;
        }
        pos = next;
      }
      if (!startNode || !endNode) return null;
      const r = document.createRange();
      r.setStart(startNode, startOff);
      r.setEnd(endNode, endOff);
      return r;
    }
    function clearFocusBookmark() {
      try {
        if (window.CSS && CSS.highlights) CSS.highlights.delete("crawler-focus-bookmark");
      } catch (e) {}
      try { page.querySelectorAll('.focus-bookmark').forEach((e) => e.classList.remove('focus-bookmark')); } catch (e) {}
    }
    function saveFocusBookmark() {
      if (!currentFocusEl || !page) return;
      const block = focusBlockOf(currentFocusEl) || currentFocusEl;
      if (!block) return;
      const full = block.textContent || "";
      const at = currentFocusEl === block ? 0 : focusOffsetIn(block, currentFocusEl);
      const text = (currentFocusEl.textContent || "").slice(0, 600);
      const length = Math.max(1, Math.min(text.length, Math.max(1, full.length - at)));
      try {
        localStorage.setItem('crawlerFocusBookmark', JSON.stringify({
          chapter: cur, tag: block.tagName, path: focusBlockPath(block),
          block: full.slice(0, 8000), offset: at, length: length,
          text: text.slice(0, 200)
        }));
      } catch (e) {}
      applyFocusBookmark();
    }
    function applyFocusBookmark() {
      clearFocusBookmark();
      try {
        const raw = localStorage.getItem('crawlerFocusBookmark');
        if (!raw) return;
        const m = JSON.parse(raw);
        if (!m || Number(m.chapter) !== Number(cur)) return;
        let block = null;
        // The saved block path stays stable even when focus mode temporarily
        // wraps words in spans, so try it first.
        if (Array.isArray(m.path) && m.path.length) {
          let node = page;
          for (const idx of m.path) {
            if (!node || !node.children || idx < 0 || idx >= node.children.length) { node = null; break; }
            node = node.children[idx];
          }
          if (node && node !== page && node.matches && node.matches(FOCUS_BLOCKS)) block = node;
        }
        if (!block && m.text) {
          const blockText = String(m.block || "");
          const snippet = String(m.text || "").trim();
          let best = null;
          for (const el of page.querySelectorAll(FOCUS_BLOCKS)) {
            const t = el.textContent || "";
            if (!t) continue;
            const hit = (blockText && t.includes(blockText)) || (snippet && t.includes(snippet));
            if (hit && (!best || t.length < (best.textContent || "").length)) best = el;
          }
          block = best;
        }
        if (!block) return;
        let start = Number(m.offset) || 0;
        let length = Math.max(1, Number(m.length) || String(m.text || "").length);
        const full = block.textContent || "";
        const probe = String(m.text || "").slice(0, 40);
        if (start < 0 || start + length > full.length ||
            (probe && !full.slice(start, start + probe.length).startsWith(probe))) {
          const pos = probe ? full.indexOf(probe) : -1;
          if (pos < 0) return;
          start = pos;
          length = Math.max(1, String(m.text || "").length);
        }
        const range = focusRangeAt(block, start, length);
        if (range && window.CSS && CSS.highlights) {
          CSS.highlights.set("crawler-focus-bookmark", new Highlight(range));
        } else {
          block.classList.add('focus-bookmark');
        }
        try {
          setTimeout(() => {
            const r = range ? range.getBoundingClientRect() : block.getBoundingClientRect();
            if (r && (r.top < 0 || r.bottom > innerHeight)) {
              scroller.scrollTop += r.top - scroller.clientHeight / 2;
            }
          }, 350);
        } catch (e) {}
      } catch (e) {}
    }
    // Leaving focus mode: put the red bookmark word at the top of the page so
    // the reader picks up on the word they were on, not a page earlier.
    function placeAtFocusBookmark() {
      try {
        const raw = localStorage.getItem('crawlerFocusBookmark');
        if (!raw) return false;
        const m = JSON.parse(raw);
        if (!m || Number(m.chapter) !== Number(cur)) return false;
        let block = null;
        if (Array.isArray(m.path) && m.path.length) {
          let node = page;
          for (const idx of m.path) {
            if (!node || !node.children || idx < 0 || idx >= node.children.length) { node = null; break; }
            node = node.children[idx];
          }
          if (node && node !== page && node.matches && node.matches(FOCUS_BLOCKS)) block = node;
        }
        if (!block && m.text) {
          const blockText = String(m.block || "");
          const snippet = String(m.text || "").trim();
          let best = null;
          for (const el of page.querySelectorAll(FOCUS_BLOCKS)) {
            const t = el.textContent || "";
            if (!t) continue;
            const hit = (blockText && t.includes(blockText)) || (snippet && t.includes(snippet));
            if (hit && (!best || t.length < (best.textContent || "").length)) best = el;
          }
          block = best;
        }
        if (!block) return false;
        let start = Number(m.offset) || 0;
        let length = Math.max(1, Number(m.length) || String(m.text || "").length);
        const full = block.textContent || "";
        const probe = String(m.text || "").slice(0, 40);
        if (start < 0 || start + length > full.length ||
            (probe && !full.slice(start, start + probe.length).startsWith(probe))) {
          const pos = probe ? full.indexOf(probe) : -1;
          if (pos < 0) return false;
          start = pos;
          length = Math.max(1, String(m.text || "").length);
        }
        const range = focusRangeAt(block, start, Math.min(length, 500));
        if (!range) return false;
        const rr = range.getBoundingClientRect();
        const sc = scroller.getBoundingClientRect();
        if (!rr || (!rr.top && !rr.left && !rr.width)) return false;
        if (spread) {
          // The bookmarked word opens the page that holds it.
          const g = colGeom();
          const span = Math.max(1, g.pitch * g.count);
          const pr = page.getBoundingClientRect();
          const max = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
          const k = Math.floor((rr.left - pr.left - g.pad) / span);
          scroller.scrollLeft = Math.min(max, Math.max(0, g.pad + k * span));
        } else {
          scroller.scrollTop += rr.top - sc.top - 6;
        }
        updatePos();
        return true;
      } catch (e) { return false; }
    }
    function focusRestore(ratio) {
      if (!page || !scroller) return;
      const targets = focusTargets();
      if (!targets.length) return;
      const max = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      scroller.scrollTop = Math.min(max, Math.max(0, (ratio || 0) * max));
      const sr = scroller.getBoundingClientRect();
      // Start from the first word (or unit) in the current view, not the one
      // nearest the middle of the screen.
      const topEdge = sr.top + 4;
      let best = -1;
      for (let i = 0; i < targets.length; i++) {
        const r = targets[i].getBoundingClientRect();
        if (r.bottom > topEdge && r.top < sr.bottom) { best = i; break; }
      }
      if (best < 0) {
        let bestDist = Infinity;
        const center = sr.top + sr.height / 2;
        targets.forEach((t, i) => {
          const r = t.getBoundingClientRect();
          const mid = r.top + r.height / 2;
          const d = Math.abs(mid - center);
          if (d < bestDist) { bestDist = d; best = i; }
        });
      }
      if (targets[best]) applyFocusHighlight(targets[best], focusUnit());
      focusPinUntil = Date.now() + 400;
      if (window.__focusModeOn && autoWpm) scheduleAuto();
    }
    // Click a word in focus mode to start from it.
    function focusPickAt(x, y) {
      if (!window.__focusModeOn || !page) return false;
      const targets = focusTargets();
      if (!targets.length) return false;
      const unit = focusUnit();
      let target = null;
      const el = document.elementFromPoint(x, y);
      if (el && page.contains(el)) {
        if (el.closest && el.closest("a,button,input,select,textarea,img,svg")) return false;
        if (unit === "paragraph") target = focusBlockOf(el);
        else {
          const fw = el.closest ? el.closest(".fw") : null;
          if (fw && targets.indexOf(fw) >= 0) target = fw;
        }
      }
      if (!target) {
        let best = null, bestDist = Infinity;
        targets.forEach((t) => {
          const r = t.getBoundingClientRect();
          const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
          const d = inside ? 0 : Math.abs((r.top + r.bottom) / 2 - y);
          if (d < bestDist) { bestDist = d; best = t; }
        });
        target = best;
      }
      if (!target) return false;
      applyFocusHighlight(target, unit);
      focusPinUntil = Date.now() + 400;
      if (window.__focusModeOn && autoWpm) scheduleAuto();
      return true;
    }
    page.addEventListener("click", (e) => {
      if (!window.__focusModeOn) return;
      if (window.getSelection && window.getSelection().toString().trim()) return;
      if (e.button !== undefined && e.button !== 0) return;
      focusPickAt(e.clientX, e.clientY);
    });
    function focusLast() {
      if (!page || !scroller) return;
      const targets = focusTargets();
      if (!targets.length) return;
      scroller.scrollTop = scroller.scrollHeight;
      applyFocusHighlight(targets[targets.length - 1], focusUnit());
      focusPinUntil = Date.now() + 400;
      if (window.__focusModeOn && autoWpm) scheduleAuto();
    }
    function focusStep(dir) {
      if (!window.__focusModeOn || !page || !scroller) return;
      const unit = focusUnit();
      const targets = focusTargets();
      if (!targets.length) {
        try { step(dir); } catch (e) {}
        return;
      }
      // Find current index: prefer the element currently highlighted.
      let curIdx = -1;
      if (unit === "paragraph") {
        curIdx = targets.findIndex((t) => t.classList.contains("focus-current"));
      } else if (unit === "word") {
        curIdx = targets.findIndex((t) => t.classList.contains("focus-current"));
      } else {
        // sentence/line: target is representative span; find the group containing a highlighted span
        const highlighted = page.querySelector(".fw.focus-current");
        if (highlighted) {
          if (unit === "sentence") {
            curIdx = targets.findIndex((t) => t.dataset.sid === highlighted.dataset.sid);
          } else if (unit === "line") {
            const top = Math.round(highlighted.getBoundingClientRect().top);
            curIdx = targets.findIndex((t) => Math.round(t.getBoundingClientRect().top) === top);
          }
        }
      }
      if (curIdx < 0) {
        const sr = scroller.getBoundingClientRect();
        const center = sr.top + sr.height / 2;
        let bestDist = Infinity;
        targets.forEach((t, i) => {
          const r = t.getBoundingClientRect();
          const mid = r.top + r.height / 2;
          const d = Math.abs(mid - center);
          if (d < bestDist) { bestDist = d; curIdx = i; }
        });
      }
      if (curIdx < 0) curIdx = 0;
      let nextIdx;
      if (unit === "word") {
        const groups = wordGroups(targets);
        let gIdx = groups.findIndex((g) => curIdx >= g.start && curIdx <= g.end);
        if (gIdx < 0) gIdx = 0;
        const nextG = gIdx + (dir > 0 ? 1 : -1);
        if (nextG < 0 || nextG >= groups.length) {
          window.__focusPendingEdge = (dir > 0) ? "first" : "last";
          try { step(dir); } catch (e) {}
          return;
        }
        nextIdx = groups[nextG].start;
      } else {
        nextIdx = curIdx + (dir > 0 ? 1 : -1);
      }
      if (nextIdx < 0 || nextIdx >= targets.length) {
        // Reached the edge of this page: turn the page instead.
        window.__focusPendingEdge = (dir > 0) ? "first" : "last";
        try { step(dir); } catch (e) {}
        return;
      }
      if (nextIdx === curIdx) return;
      const target = targets[nextIdx];
      const sr = scroller.getBoundingClientRect();
      const center = sr.top + sr.height / 2;
      const tr = target.getBoundingClientRect();
      const targetMid = tr.top + tr.height / 2;
      const delta = targetMid - center;
      if (Math.abs(delta) > 4) scroller.scrollTop += delta;
      applyFocusHighlight(target, unit);
      focusPinUntil = Date.now() + 400;
      if (window.__focusModeOn && autoWpm) scheduleAuto();
    }
    function wordCountOf(el) {
      if (!el) return 1;
      const t = (el.textContent || "").trim();
      if (!t) return 1;
      return Math.max(1, t.split(/\s+/).length);
    }
    function autoWordCount() {
      const el = currentFocusEl;
      if (!el) return 1;
      const unit = focusUnit();
      if (unit === 'paragraph') return wordCountOf(el);
      if (unit === 'word') {
        try {
          const spans = Array.from(page.querySelectorAll('.fw'));
          const idx = Math.max(0, spans.indexOf(currentFocusEl));
          const N = focusWordCount();
          const startSid = spans[idx].dataset.sid;
          let end = idx;
          for (let j = idx + 1; j < Math.min(spans.length, idx + N); j++) {
            if (spans[j].dataset.sid !== startSid) break;
            if (/[.!?]["')\]]*$/.test(spans[j - 1].textContent || "")) break;
            end = j;
          }
          return Math.max(1, end - idx + 1);
        } catch (e) { return focusWordCount(); }
      }
      const spans = Array.from(page.querySelectorAll('.fw'));
      const keyOf = (s) => unit === 'sentence' ? s.dataset.sid
        : Math.round(s.getBoundingClientRect().top);
      const k = keyOf(el);
      const group = spans.filter((s) => keyOf(s) === k);
      const n = group.reduce((sum, s) => sum + wordCountOf(s), 0);
      return Math.max(1, n);
    }
    function scheduleAuto() {
      if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
      if (autoCountdownTimer) { clearInterval(autoCountdownTimer); autoCountdownTimer = null; }
      if (!autoWpm || !window.__focusModeOn) {
        const cd = document.getElementById('autocountdown');
        if (cd) cd.textContent = '--';
        return;
      }
      if (focusPaused) {
        const cd = document.getElementById('autocountdown');
        if (cd) cd.textContent = 'paused';
        return;
      }
            const wc = autoWordCount();
      let delay = Math.min(300000, Math.max(300, (wc / autoWpm) * 60000));
      // Gentle pause at sentence boundaries to avoid a sudden speed-up.
      try {
        const t = (currentFocusEl && currentFocusEl.textContent) || "";
        if (/[.!?]["')\]]*\s*$/.test(t.trim())) delay = Math.min(300000, delay + 250);
      } catch (e) {}
      autoCountdownEnd = Date.now() + delay;
      const cd = document.getElementById('autocountdown');
      if (cd) cd.textContent = (delay / 1000).toFixed(1) + 's';
      autoCountdownTimer = setInterval(() => {
        const rem = autoCountdownEnd - Date.now();
        const c = document.getElementById('autocountdown');
        if (!c) return;
        if (rem <= 0) { c.textContent = '0.0s'; return; }
        c.textContent = (rem / 1000).toFixed(1) + 's';
      }, 100);
      autoTimer = setTimeout(() => {
        if (!window.__focusModeOn || focusPaused) return;
        if (window.__focusStep) window.__focusStep(1);
      }, delay);
    }
    function stopAuto() {
      if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
      if (autoCountdownTimer) { clearInterval(autoCountdownTimer); autoCountdownTimer = null; }
      const cd = document.getElementById('autocountdown');
      if (cd) cd.textContent = '--';
    }
    function resetCursorHide() {
      if (!window.__focusModeOn) return;
      document.documentElement.classList.remove('hidecursor');
      if (cursorHideTimer) clearTimeout(cursorHideTimer);
      cursorHideTimer = setTimeout(() => {
        if (window.__focusModeOn) document.documentElement.classList.add('hidecursor');
      }, 10000);
    }
    function updatePauseBtn() {
      const b = document.getElementById("pausefocusbtn");
      if (!b) return;
      b.textContent = focusPaused ? "Resume" : "Pause";
            b.title = focusPaused
        ? "Resume focus reading (Space)"
        : "Pause focus reading (Space)";
      b.classList.toggle("paused", focusPaused);
    }
    function toggleFocusPause(force) {
      if (!window.__focusModeOn) return;
      const next = (force === undefined) ? !focusPaused : !!force;
      if (next === focusPaused) return;
      focusPaused = next;
      updatePauseBtn();
      if (next) {
        stopAuto();
        const cd = document.getElementById('autocountdown');
        if (cd) cd.textContent = 'paused';
        toast("Focus reading paused — Space to resume");
      } else {
        scheduleAuto();
        toast("Focus reading resumed");
      }
    }
    window.__toggleFocusPause = toggleFocusPause;
    function toggleFocusMode(force) {
      const next = (force === undefined) ? !focusModeOn : !!force;
      focusModeOn = next;
      window.__focusModeOn = next;
      focusPaused = false;
      updatePauseBtn();
      document.documentElement.classList.toggle("focusmode", next);
      try { window.__syncWcBtn && window.__syncWcBtn(); } catch (e) {}
      const btn = $("focusbtn");
      if (btn) {
        btn.classList.toggle("on", next);
        btn.setAttribute("aria-pressed", next ? "true" : "false");
      }
            let savedRatio = null;
      if (!next) { try { savedRatio = scrollRatio(); window.__lastFocusRatio = savedRatio; } catch (e) { savedRatio = null; } }
            if (next) {
        try { clearFocusBookmark(); } catch (e) {}
        try { localStorage.removeItem('crawlerFocusBookmark'); } catch (e) {}
        scroller.addEventListener("scroll", updateFocusMarks, { passive: true });
        window.addEventListener("resize", updateFocusMarks);
                window.__pendingFocusRatio = (window.__lastFocusRatio != null) ? window.__lastFocusRatio : scrollRatio();
        resetCursorHide();
        autoWpm = (function(){ try { return prefs().focusWpm || 0; } catch(e){ return 0; } })();
        const cb = window.__autoEnableCheckbox;
        const sl = window.__autoWpmSlider;
        if (cb) cb.checked = autoWpm > 0;
        if (sl) {
          sl.disabled = false;
          sl.value = (autoWpm <= 0) ? sliderFromWpm(120) : sliderFromWpm(autoWpm);
        }
                const lb = document.getElementById('autofoclabel');
        if (lb) lb.textContent = autoWpm > 0 ? (autoWpm + ' wpm') : 'Off';
        // Do not start reading until the user presses Space.
        focusPaused = true;
        updatePauseBtn();
      } else {
        scroller.removeEventListener("scroll", updateFocusMarks);
        window.removeEventListener("resize", updateFocusMarks);
                // Mark the current focus position in red so it can be found in normal mode.
        // Persist it so it survives a browser refresh, and clear it as soon as
        // focus reading starts again.
        try { saveFocusBookmark(); } catch (e) {}
        clearFocusMarks();
        stopAuto();
        document.documentElement.classList.remove('hidecursor');
        if (cursorHideTimer) { clearTimeout(cursorHideTimer); cursorHideTimer = null; }
      }
      try { savePrefs(Object.assign({}, prefs(), { focusMode: next })); } catch (e) {}
      try { applyCols(); } catch (e) {}
      if (next) {
        let startedFromSelection = false;
        try { startedFromSelection = focusStartFromSelection(); } catch (e) { startedFromSelection = false; }
        if (!startedFromSelection) {
          try {
            const r = (window.__pendingFocusRatio != null) ? window.__pendingFocusRatio : scrollRatio();
            focusRestore(r);
          } catch (e) {}
        }
        window.__pendingFocusRatio = null;
      }
      if (!next) {
        try {
          // Start the page at the red bookmark word; if that word cannot be
          // found, fall back to the place focus mode was left from.
          const place = () => {
            let done = false;
            try { done = placeAtFocusBookmark(); } catch (e) { done = false; }
            if (!done && savedRatio != null) {
              try { setScroll(savedRatio); updatePos(); } catch (e) {}
            }
          };
          requestAnimationFrame(place);
          setTimeout(() => { place(); try { savePosition(true); } catch (e) {} }, 350);
        } catch (e) {}
      }
      toast(next ? "Focus mode on" : "Focus mode off");
    }
    const focusBtn = $("focusbtn");
    if (focusBtn) focusBtn.addEventListener("click", () => toggleFocusMode());
    window.__clearFocusMarks = clearFocusMarks;
    // Floating exit button so the chrome can always be recovered.
    const _fbStyle = document.createElement("style");
    _fbStyle.textContent = ".focus-bookmark{color:#CC0000 !important;font-weight:700;background:rgba(204,0,0,.08);border-radius:2px;}" +
      "::highlight(crawler-focus-bookmark){color:#CC0000;background:rgba(204,0,0,.14);}";
    document.head.appendChild(_fbStyle);
    const exitBtn = document.createElement("button");
    exitBtn.id = "exitfocus";
    exitBtn.type = "button";
    exitBtn.textContent = "Exit focus";
    exitBtn.title = "Exit focus mode (F or Esc)";
    exitBtn.addEventListener("click", () => window.__toggleFocusMode(false));
    document.body.appendChild(exitBtn);
    const pauseBtn = document.createElement("button");
    pauseBtn.id = "pausefocusbtn";
    pauseBtn.type = "button";
    pauseBtn.textContent = "Pause";
    pauseBtn.title = "Pause focus reading (Space)";
    pauseBtn.addEventListener("click", () => window.__toggleFocusPause());
    document.body.appendChild(pauseBtn);
    const unitBtn = document.createElement("button");
    unitBtn.id = "focusunitbtn";
    unitBtn.type = "button";
    unitBtn.textContent = "Unit: " + (prefs().focusUnit || "paragraph");
    unitBtn.title = "Cycle focus unit (U)";
    unitBtn.addEventListener("click", () => {
      const order = ["paragraph", "sentence", "line", "word"];
      const cur = prefs().focusUnit || "paragraph";
      const next = order[(order.indexOf(cur) + 1) % order.length];
      window.__setFocusUnit(next);
      unitBtn.textContent = "Unit: " + next;
      try { window.__syncWcBtn && window.__syncWcBtn(); } catch (e) {}
    });
    document.body.appendChild(unitBtn);
    window.__focusUnitBtn = unitBtn;
    const wcBtn = document.createElement("button");
    wcBtn.id = "focuswcountbtn";
    wcBtn.type = "button";
    wcBtn.textContent = "Words: " + (prefs().focusWordCount || 1);
    wcBtn.title = "Words lit at once in Focus mode (click to change)";
    const syncWcBtn = () => {
      const n = focusWordCount();
      wcBtn.textContent = "Words: " + n;
      const sel = $("focuswcount");
      if (sel) sel.value = String(n);
      // show only in focus mode and only when unit is Word
      const show = !!window.__focusModeOn && focusUnit() === "word";
      wcBtn.style.display = show ? "block" : "none";
    };
    wcBtn.addEventListener("click", () => {
      const cur = focusWordCount();
      const next = (cur >= 10) ? 1 : cur + 1;
      const q = prefs();
      q.focusWordCount = next;
      savePrefs(q);
      focusPinUntil = 0;
      applyPrefs();
      syncWcBtn();
      // Re-apply the focus highlight so the new chunk size takes effect now.
      try {
        if (window.__focusModeOn && window.__updateFocusMarks) window.__updateFocusMarks();
        const cur = page && page.querySelector('.fw.focus-current');
        if (cur && window.__applyFocusHighlight) window.__applyFocusHighlight(cur, focusUnit());
      } catch (e) {}
    });
    window.__syncWcBtn = syncWcBtn;
    window.__focusWordCount = focusWordCount;
    window.__focusUnit = focusUnit;
    document.body.appendChild(wcBtn);
    const autoPanel = document.createElement("div");
    autoPanel.id = "autofocuspanel";
    autoPanel.innerHTML =
      '<div class="afp-row afp-sliderrow">' +
      '<input type="range" id="autofocslider" min="0" max="100" step="1" value="0" orient="vertical" title="Slide up to speed up"/>' +
      '<span id="autofoclabel" class="afp-val">Off</span></div>' +
      '<div class="afp-check"><input type="checkbox" id="autoenable" title="Auto read"/></div>' +
      '<div class="afp-label">Auto read</div>' +
      '<div class="afp-count" id="autocountdown">--</div>' +
      '<button id="calibbtn" type="button">Calibrate</button>';
    document.body.appendChild(autoPanel);
    const slider = autoPanel.querySelector("#autofocslider");
    const label = autoPanel.querySelector("#autofoclabel");
    const checkbox = autoPanel.querySelector("#autoenable");
    function wpmFromSlider(v) {
      v = Number(v) || 0;
      if (v <= 0) return 0;
      const t = v / 100;
      const minW = 10, maxW = 1200;
      return Math.round(minW * Math.pow(maxW / minW, t));
    }
    function sliderFromWpm(w) {
      if (!w || w <= 0) return 0;
      const minW = 10, maxW = 1200;
      const t = Math.log(w / minW) / Math.log(maxW / minW);
      return Math.round(Math.max(0, Math.min(100, t * 100)));
    }
    function updateAutoLabel() {
      if (!checkbox.checked) { label.textContent = 'Off'; return; }
      const wpm = wpmFromSlider(slider.value);
      if (wpm <= 0) label.textContent = 'Off';
      else label.textContent = wpm + ' wpm';
    }
    function applyAutoState() {
      if (checkbox.checked) {
        slider.disabled = false;
        let wpm = wpmFromSlider(slider.value);
        if (wpm <= 0) { slider.value = sliderFromWpm(120); wpm = 120; }
        try { const p = prefs(); p.focusWpm = wpm; savePrefs(p); } catch (e) {}
        autoWpm = wpm;
      } else {
        slider.disabled = false;
        autoWpm = 0;
        try { const p = prefs(); p.focusWpm = 0; savePrefs(p); } catch (e) {}
        stopAuto();
      }
      updateAutoLabel();
      if (checkbox.checked) scheduleAuto();
      else stopAuto();
    }
    checkbox.addEventListener("change", applyAutoState);
    slider.addEventListener("input", () => {
      if (!checkbox.checked) checkbox.checked = true;
      const wpm = wpmFromSlider(slider.value);
      try { const p = prefs(); p.focusWpm = wpm; savePrefs(p); } catch (e) {}
      autoWpm = wpm;
      updateAutoLabel();
      scheduleAuto();
    });
    autoWpm = (function(){ try { return prefs().focusWpm || 0; } catch(e){ return 0; } })();
    if (autoWpm > 0) {
      checkbox.checked = true;
      slider.value = sliderFromWpm(autoWpm);
      slider.disabled = false;
    } else {
      checkbox.checked = false;
      slider.value = sliderFromWpm(120);
      slider.disabled = true;
    }
    updateAutoLabel();
        window.__autoWpmSlider = slider;
    window.__autoEnableCheckbox = checkbox;
    window.__adjustAutoWpm = function (delta) {
      const cb = window.__autoEnableCheckbox;
      const sl = window.__autoWpmSlider;
      if (cb && !cb.checked) cb.checked = true;
      if (!sl) return;
      const from = window.__wpmFromSlider || function (v) { return Number(v); };
      const to = window.__sliderFromWpm || function (w) { return w; };
      const cur = (typeof autoWpm === "number" && autoWpm > 0) ? autoWpm : from(sl.value);
      const next = Math.max(10, Math.min(1200, cur + (delta || 0)));
      autoWpm = next;
      try { const p = prefs(); p.focusWpm = next; savePrefs(p); } catch (e) {}
      sl.disabled = false;
      sl.value = to(next);
      const lb = document.getElementById("autofoclabel");
      if (lb) lb.textContent = next + " wpm";
      if (cb) cb.checked = true;
      scheduleAuto();
      toast("Auto read: " + next + " wpm");
    };
    window.__wpmFromSlider = wpmFromSlider;
    window.__sliderFromWpm = sliderFromWpm;
    // Calibration modal
    const calibModal = document.createElement('div');
    calibModal.id = 'calibmodal';
        const sample = 'Between the two blocks of my building on the estate there was a little green. It was crap. But it was fantastic. It was our Wembley, our Old Trafford. When you played football there you had to avoid the trees and make sure you did not twist your ankle in any of the holes in the ground. We did not have the sort of nice goals with nets that kids have today. One goal was a tree; the other would be someone jumper. Sometimes we played three or four a side. Sometimes it was fifteen a side. It all depended who was around. I did not like playing with kids my age because I found their games childish. I preferred playing football with the older boys. Normally they would have said I was too young, but they respected me because I was good at football and let me join in.';
    const wordCount = sample.trim().split(/\s+/).length;
    calibModal.innerHTML = '<div id="calibbox"><h3>Calibrate reading speed</h3>' +
      '<div class="calibbtns" style="justify-content:space-between;align-items:center;">' +
      '<button id="calibstart" style="background:#00CC00;color:#fff;border:none;padding:6px 14px;border-radius:6px;cursor:pointer;font-weight:600;">Start</button>' +
      '<button id="calibclose" style="background:transparent;border:none;font-size:20px;line-height:1;cursor:pointer;color:#333;padding:0 6px;">&#10005;</button></div>' +
      '<div id="caliblibrow" hidden style="margin-bottom:6px;font-size:12px;color:#333;">' +
      '<label for="caliblibsel">Library</label> ' +
      '<select id="caliblibsel" style="padding:2px 4px;max-width:260px;"></select></div>' +
      '<div id="caliblib" style="font-size:12px;color:#666;margin-bottom:6px;"></div>' +
      '<p>Sample passage (' + wordCount + ' words). Read at your normal pace.</p>' +
      '<div class="calibtext">' + sample + '</div>' +
      '<div class="calibbtns" style="justify-content:flex-end;"><button id="calibstop" disabled style="background:#CC0000;color:#fff;border:none;padding:6px 14px;border-radius:6px;cursor:pointer;font-weight:600;opacity:.5;">Stop</button></div>' +
      '<div id="calibresult" style="margin-top:10px;font-weight:600;"></div></div>';
    document.body.appendChild(calibModal);
    let calibStart = 0;
    const calibStartBtn = calibModal.querySelector('#calibstart');
    const calibStopBtn = calibModal.querySelector('#calibstop');
    const calibCloseBtn = calibModal.querySelector('#calibclose');
    const calibResult = calibModal.querySelector('#calibresult');
    const calibLibRow = calibModal.querySelector('#caliblibrow');
    const calibLibSel = calibModal.querySelector('#caliblibsel');
    let calibLibs = null;
    let calibActiveKey = '*';
    // The libraries the search page knows about, read once. With only one
    // library there is nothing to pick, so the row stays hidden.
    async function fillCalibLibs() {
      // Re-read the registry on every open, so a library added in Calibre or
      // in settings shows up without reloading the page.
      try {
        const st = await (await fetch('/api/state')).json();
        calibLibs = (st.libraries || []).map((l) => ({ key: l.key, name: l.name }));
        calibActiveKey = st.active || '*';
      } catch (e) {
        if (!calibLibs) calibLibs = [];
      }
      if (calibLibs.length <= 1) { calibLibRow.hidden = true; return; }
      const prev = calibLibSel.value;
      calibLibSel.innerHTML = '';
      calibLibs.forEach((l) => {
        const opt = document.createElement('option');
        opt.value = l.key;
        opt.textContent = l.name || l.key;
        calibLibSel.appendChild(opt);
      });
      const def = prev || (typeof calibActiveKey === 'string' &&
        calibLibs.some((l) => l.key === calibActiveKey) ? calibActiveKey : '');
      if (def) calibLibSel.value = def;
      calibLibRow.hidden = false;
    }
    calibStartBtn.addEventListener('click', () => {
      calibStart = Date.now();
      calibStartBtn.disabled = true;
      calibStartBtn.style.background = '#0000CC';
      calibStopBtn.disabled = false;
      calibStopBtn.style.background = '#CC0000';
      calibStopBtn.style.opacity = '1';
      calibResult.textContent = 'Reading...';
    });
    calibStopBtn.addEventListener('click', () => {
      if (!calibStart) return;
      const wc = Number(calibModal.dataset.wordCount) || wordCount;
      const elapsed = (Date.now() - calibStart) / 1000;
      const wpm = Math.round((wc / elapsed) * 60);
      calibResult.textContent = 'You read ' + wc + ' words in ' + elapsed.toFixed(1) + 's = ' + wpm + ' wpm.';
      calibStartBtn.disabled = false;
      calibStartBtn.style.background = '#00CC00';
      calibStopBtn.disabled = true;
      calibStopBtn.style.background = '#312A20';
      calibStopBtn.style.opacity = '.5';
      calibStart = 0;
      // apply wpm to slider WITHOUT auto-starting; user restarts manually
      const cb = document.getElementById('autoenable');
      const sl = document.getElementById('autofocslider');
      if (cb && sl) {
        const clamped = Math.max(10, Math.min(1200, wpm));
        sl.value = sliderFromWpm(clamped);
        // persist value but keep stopped
        try { const p = prefs(); p.focusWpm = clamped; savePrefs(p); } catch (e) {}
        autoWpm = 0;
        if (cb.checked) { cb.checked = false; }
        sl.disabled = true;
        const lbl = document.getElementById('autofoclabel');
        if (lbl) lbl.textContent = clamped + ' wpm (stopped)';
        stopAuto();
      }
    });
    calibCloseBtn.addEventListener('click', () => { calibModal.classList.remove('on'); });
    let calibLoadToken = 0;
    // The passage follows the library picker: choosing a library re-samples the
    // book before it is shown, so the calibration only uses that library.
    async function loadCalibSample() {
      const token = ++calibLoadToken;
      calibResult.textContent = 'Loading sample...';
      let sample = null; let wc = 0;
      try {
        const calibPick = calibLibRow.hidden ? '' : calibLibSel.value;
        const rb = await fetch('/api/reader/random-book' +
          (calibPick ? '?lib=' + encodeURIComponent(calibPick) : ''));
        const rbd = await rb.json();
        const calibLib = calibModal.querySelector('#caliblib');
        if (token !== calibLoadToken) return;
        if (calibLib) calibLib.innerHTML = (rbd.library ? 'From <b>' + (rbd.library) + '</b>' : '') +
          (rbd.title ? (rbd.library ? ' — ' : 'From ') + '<i>' + (rbd.title) + '</i>' : '');
        if (rb.ok && rbd.key) {
          const man = await fetch('/api/reader/manifest?key=' + encodeURIComponent(rbd.key));
          const mand = await man.json();
          const chapters = (mand && mand.chapters) || [];
          if (chapters.length) {
            const pick = chapters[Math.floor(Math.random() * chapters.length)];
            const res = await fetch('/api/reader/chapter?key=' + encodeURIComponent(rbd.key) + '&n=' + pick.n);
            const data = await res.json();
            if (res.ok && data.html) {
              const tmp = document.createElement('div');
              tmp.innerHTML = data.html;
              const text = (tmp.textContent || '').replace(/\s+/g, ' ').trim();
              const words = text.split(/\s+/);
              if (words.length >= 80) {
                const wordStart = Math.floor(Math.random() * Math.max(1, words.length - 600));
                let charOff = 0;
                for (let i = 0; i < wordStart; i++) charOff += words[i].length + 1;
                const re = /[.!?]\s+/g;
                re.lastIndex = charOff;
                const m = re.exec(text);
                let wi = wordStart;
                if (m) {
                  const afterPunct = m.index + m[0].length;
                  wi = text.slice(0, afterPunct).trim().split(/\s+/).length;
                }
                sample = words.slice(wi, wi + 600).join(' ');
              }
            }
          }
        }
              } catch (e) {}
      if (token !== calibLoadToken) return;
      if (!sample) {
        sample = 'Between the two blocks of my building on the estate there was a little green. It was crap. But it was fantastic. It was our Wembley, our Old Trafford. When you played football there you had to avoid the trees and make sure you did not twist your ankle in any of the holes in the ground. We did not have the sort of nice goals with nets that kids have today. One goal was a tree; the other would be someone jumper. Sometimes we played three or four a side. Sometimes it was fifteen a side. It all depended who was around. I did not like playing with kids my age because I found their games childish. I preferred playing football with the older boys. Normally they would have said I was too young, but they respected me because I was good at football and let me join in.';
      }
      wc = sample.trim().split(/\s+/).length;
      calibModal.querySelector('.calibtext').textContent = sample;
      calibModal.querySelector('p').textContent = 'Sample passage (' + wc + ' words). Read at your normal pace.';
      calibResult.textContent = '';
      calibModal.dataset.wordCount = String(wc);
    }
    const openCalib = async () => {
      if (typeof stopAuto === 'function') stopAuto();
      calibModal.classList.add('on');
      await fillCalibLibs();
      await loadCalibSample();
    };
    calibLibSel.addEventListener('change', () => {
      if (calibModal.classList.contains('on')) loadCalibSample();
    });
    window.__openCalib = openCalib;
    document.getElementById('calibbtn').addEventListener('click', openCalib);
    const calibOpenBtn = document.getElementById('calibopenbtn');
    if (calibOpenBtn) calibOpenBtn.addEventListener('click', openCalib);
    document.addEventListener('mousemove', resetCursorHide, { passive: true });
    document.addEventListener('mousedown', resetCursorHide, { passive: true });
    document.addEventListener('keydown', resetCursorHide, { passive: true });
    window.__toggleFocusMode = toggleFocusMode;
    window.__updateFocusMarks = updateFocusMarks;
                   window.__focusStep = focusStep;
      window.__scheduleAuto = scheduleAuto;
    window.__focusFirst = focusFirst;
    window.__focusLast = focusLast;
    window.__applyFocusHighlight = applyFocusHighlight;
    window.__applyFocusBookmark = applyFocusBookmark;
                   window.__step = step;
    window.__addFold = addFold;
    window.__setFocusUnit = (u) => { try { const p = prefs(); p.focusUnit = u; savePrefs(p); applyPrefs(); if (window.__syncWcBtn) window.__syncWcBtn(); } catch (e) {} };
    window.__wrapFocusWords = wrapFocusWords;

    // A popover hanging below the bar is still the bar. Hiding it while one is
    // open pulled the light sliders out from under the pointer mid-drag, and the
    // settings panel and the export menu with them.
    function headerMenuOpen() {
      return ["lightpop", "settings", "expmenu", "savedMenu", "saveForm",
              "moremenu"].some((id) => {
        const el = $(id);
        return !!el && !el.hidden;
      });
    }
    function scheduleHide() {
      if (headerPinnedNow()) return;
      if (headerHideTimer) clearTimeout(headerHideTimer);
      headerHideTimer = setTimeout(() => {
        if (headerHovering || headerPinnedNow() || headerMenuOpen()) return;
        const h = header(); if (!h) return;
        h.classList.remove("gone");
        void h.offsetWidth;
        h.classList.add("faded");
        if (typeof placeTints === "function") placeTints();
        setTimeout(applyGone, 320);
      }, 2600);
    }
    function showHeader() {
      if (headerPinnedNow()) return;
      const h = header(); if (!h) return;
      h.classList.remove("gone");
      void h.offsetWidth;
      h.classList.remove("faded");
      if (typeof placeTints === "function") placeTints();
      if (headerHideTimer) clearTimeout(headerHideTimer);
      scheduleHide();
    }
    document.addEventListener("mousemove", (e) => {
      if (window.__focusModeOn) return;
      if (e.clientY < 72) { headerHovering = true; showHeader(); }
      else {
        headerHovering = false;
        if (!headerMenuOpen()) scheduleHide();
      }
    }, { passive: true });
    const btn = $("pinbarbtn");
    if (btn) btn.addEventListener("click", () => {
      const p = prefs();
      p.pinbar = !p.pinbar;
      savePrefs(p);
      applyHeaderPin();
      toast(p.pinbar ? "Menu bar pinned" : "Menu bar auto-hides");
    });
        window.__applyHeaderPin = applyHeaderPin;
    applyHeaderPin();
    const helpBtn = $("helpbtn");
    const helpModal = $("helpmodal");
    const helpClose = $("helpclose");
    // Help navigation: click a section name, jump to it; the list marks the
    // section in view while the sheet scrolls.
    let helpLinks = [], helpSheet = null, helpNavBusy = 0;
    function syncHelpNav() {
      if (!helpSheet || !helpLinks.length) return;
      const top = helpSheet.getBoundingClientRect().top + 72;
      let cur = helpLinks[0];
      helpLinks.forEach((a) => {
        const sec = helpModal.querySelector(a.getAttribute("href"));
        if (sec && sec.getBoundingClientRect().top <= top) cur = a;
      });
      helpLinks.forEach((a) => a.classList.toggle("on", a === cur));
    }
    function buildHelpNav() {
      if (!helpModal) return;
      helpSheet = helpModal.querySelector(".sheet");
      helpLinks = [...helpModal.querySelectorAll(".help-nav a")];
      helpLinks.forEach((a) => {
        a.addEventListener("click", (e) => {
          const sec = helpModal.querySelector(a.getAttribute("href"));
          if (!sec) return;
          e.preventDefault();
          helpNavBusy = Date.now() + 500;
          helpLinks.forEach((x) => x.classList.toggle("on", x === a));
          sec.scrollIntoView({ block: "start", behavior: "smooth" });
        });
      });
      if (helpSheet) helpSheet.addEventListener("scroll", () => {
        if (Date.now() > helpNavBusy) syncHelpNav();
      }, { passive: true });
    }
    // One open/close pair for the button, the `?` key and Escape, so the focus
    // always goes into the sheet and comes back to whatever opened it.
    let helpOpener = null;
    function helpFocusables() {
      return [...helpModal.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter((el) => !el.disabled && el.offsetParent !== null);
    }
    function openHelp() {
      if (!helpModal || helpModal.classList.contains("on")) return;
      helpOpener = document.activeElement;
      helpModal.hidden = false;
      helpModal.classList.add("on");
      const sheet = helpModal.querySelector(".sheet");
      if (sheet) sheet.scrollTop = 0;
      syncHelpNav();
      if (helpClose) helpClose.focus();
    }
    function closeHelp() {
      if (!helpModal || !helpModal.classList.contains("on")) return;
      helpModal.classList.remove("on");
      helpModal.hidden = true;
      const back = helpOpener;
      helpOpener = null;
      // Focus goes back where it came from, but never to something inside the
      // sheet that is now hidden.
      if (back && back.focus && !helpModal.contains(back) && document.contains(back)) {
        back.focus();
      }
    }
    window.__helpOpen = openHelp;
    window.__helpClose = closeHelp;
    if (helpModal) helpModal.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return;
      const items = helpFocusables();
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    });
    const guideBtn = $("guidebtn");
    if (guideBtn) guideBtn.addEventListener("click", () => window.open("/guide", "_blank", "noopener"));
    const donateBtn = $("donatebtn"), donateDlg = $("donatedlg"), donateClose = $("donateclose");
    let donateOpener = null;
    function openDonate() {
      if (!donateDlg || donateDlg.classList.contains("on")) return;
      donateOpener = document.activeElement;
      donateDlg.hidden = false;
      donateDlg.classList.add("on");
      if (donateClose) donateClose.focus();
    }
    function closeDonate() {
      if (!donateDlg || !donateDlg.classList.contains("on")) return;
      donateDlg.classList.remove("on");
      donateDlg.hidden = true;
      if (donateOpener && donateOpener.focus && document.contains(donateOpener)) donateOpener.focus();
      donateOpener = null;
    }
    window.__donateClose = closeDonate;
    if (donateBtn && donateDlg) donateBtn.addEventListener("click", openDonate);
    if (donateClose && donateDlg) donateClose.addEventListener("click", closeDonate);
    if (donateDlg) donateDlg.addEventListener("click", (e) => { if (e.target === donateDlg) closeDonate(); });
    if (helpBtn && helpModal) helpBtn.addEventListener("click", openHelp);
    if (helpClose && helpModal) helpClose.addEventListener("click", closeHelp);
    if (helpModal) helpModal.addEventListener("click", (e) => { if (e.target === helpModal) closeHelp(); });
    // Help navigation: the left section list jumps inside the sheet without
    // changing the page URL, and follows the section in view.
    buildHelpNav();
    if (!headerPinnedNow()) scheduleHide();
  })();

  /* ------------------------------ status bar clock --------------------- */
  (function () {
    function tick() {
      const el = $("sttime");
      if (!el) return;
      const d = new Date();
      el.textContent = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    }
    tick();
    setInterval(tick, 1000);
  })();

  /* ------------------------------ read aloud -------------------------- */
  let speaking = 0, speakSeq = 0;
  let speakAudio = null, speakUrl = "";
  let ttsPaused = false, ttsWaiters = [];
  let ttsClickNode = null, ttsLastAdvance = -1;
  let ttsCurIndex = null, ttsCurChar = 0;
  let ttsSleepTimer = 0, ttsSleepAt = 0, ttsSleepChapter = 0;
  const speakCtrls = new Set();

  // Sleep timer and pause-per-sentence settings for read aloud.
  function ttsSleepMode() {
    const v = String(prefs().ttssleep || "off");
    return ["off", "5", "10", "15", "30", "60", "chapter"].includes(v) ? v : "off";
  }
  function ttsPauseEvery() { return prefs().ttspauseevery === true; }
  function syncTtsSleepUI() {
    const sel = $("ttssleep");
    if (sel) sel.value = ttsSleepMode();
    const cb = $("ttspauseevery");
    if (cb) cb.checked = ttsPauseEvery();
  }
  function clearTtsSleep() {
    clearInterval(ttsSleepTimer);
    ttsSleepTimer = 0;
    ttsSleepAt = 0;
    ttsSleepChapter = 0;
  }
  function startTtsSleep() {
    clearTtsSleep();
    const mode = ttsSleepMode();
    if (mode === "off") return;
    if (mode === "chapter") {
      ttsSleepChapter = cur;
    } else {
      ttsSleepAt = Date.now() + Number(mode) * 60000;
    }
    ttsSleepTimer = setInterval(ttsSleepTick, 500);
  }
  function ttsSleepTick() {
    if (!speaking) { clearTtsSleep(); syncTtsBar(); return; }
    if (ttsSleepChapter) {
      if (cur !== ttsSleepChapter) {
        clearTtsSleep();
        stopSpeak();
        toast("Sleep timer: read aloud stopped at the chapter end.");
        return;
      }
    } else if (ttsSleepAt && Date.now() >= ttsSleepAt) {
      clearTtsSleep();
      stopSpeak();
      toast("Sleep timer: read aloud stopped.");
      return;
    }
    syncTtsBar();
  }
  function ttsSleepRemain() {
    return (speaking && ttsSleepAt) ? Math.max(0, ttsSleepAt - Date.now()) : 0;
  }

  function ttsEngine() {
    const e = prefs().ttsengine;
    return ["edge", "kokoro", "azure", "piper", "browser"].includes(e) ? e : "edge";
  }
  function ttsEngineLabel() {
    const e = ttsEngine();
    return e === "kokoro" ? "Kokoro" : e === "azure" ? "Azure TTS"
      : e === "piper" ? "Piper" : e === "browser" ? "Browser voice" : "Edge TTS";
  }
  function ttsVoiceFor(engine) {
    const opts = ttsVoiceOptions(engine);
    const v = prefs()[ttsVoiceKey(engine)] || TTS_DEFAULT_VOICES[engine] || "";
    if (opts.some((o) => o[0] === v)) return v;
    return opts[0][0];
  }
  function ttsSpeed() {
    const s = Number(prefs().ttsspeed);
    return isFinite(s) ? Math.max(0.5, Math.min(2.0, s)) : 1;
  }
  function syncTtsSpeedUI() {
    const el = $("ttsspeed"), lab = $("ttsspeedval");
    const s = ttsSpeed();
    if (el) el.value = String(s);
    if (lab) lab.textContent = Number(s.toFixed(2)) + "×";
  }
  // The audio was made at one speed. Playback rate scales it to the speed
  // the slider shows now, so a change is heard at once, without a re-fetch.
  function ttsPlaybackRate(chunkSpeed, want) {
    return Math.max(0.25, Math.min(4, want / (chunkSpeed || 1)));
  }
  function applyTtsLiveSpeed(want) {
    const w = Math.max(0.5, Math.min(2.0, Number(want) || 1));
    if (speakAudio && speakAudio._ttsSpeed) {
      try { speakAudio.playbackRate = ttsPlaybackRate(speakAudio._ttsSpeed, w); } catch (e) {}
    }
  }
  function setTtsSpeed(want, quiet) {
    const p = prefs();
    const v = Math.max(0.5, Math.min(2.0, Math.round((Number(want) || 1) * 100) / 100));
    p.ttsspeed = v;
    savePrefs(p);
    syncTtsSpeedUI();
    applyTtsLiveSpeed(v);
    if (speaking && !ttsPaused && ttsEngine() === "browser" && ttsCurIndex) {
      startReadAloud(ttsCurIndex, ttsCurChar, true);
    }
    if (!quiet) toast("Read aloud speed " + Number(v.toFixed(2)) + "×");
    return v;
  }
  function toggleTtsMenu(force) {
    const menu = $("ttsmenu"), btn = $("listen");
    if (!menu || !btn) return;
    const show = force === undefined ? menu.hidden : !!force;
    menu.hidden = !show;
    btn.setAttribute("aria-expanded", show ? "true" : "false");
    if (show) {
      closeOtherPanels("#ttswrap");
      syncTtsVoiceOptions();
      syncTtsSpeedUI();
      syncTtsGapUI();
      syncTtsSleepUI();
      ensureTtsVoices(ttsEngine());
      syncTtsBar();
    }
  }
  function waitTtsResume() {
    if (!ttsPaused) return Promise.resolve();
    return new Promise((resolve) => ttsWaiters.push(resolve));
  }
  function syncTtsBar() {
    const bar = $("ttsbar");
    const on = !!speaking;
    if (bar) {
      bar.hidden = !on;
      bar.classList.toggle("paused", on && ttsPaused);
      const meta = $("ttsmeta");
      if (meta) meta.textContent = ttsEngineLabel();
      const state = $("ttsstate");
      if (state) {
        let label = ttsPaused ? "Paused" : "Read aloud";
        const rem = ttsSleepRemain();
        if (rem > 0) {
          const sec = Math.ceil(rem / 1000);
          label += " · " + Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
        }
        state.textContent = label;
      }
      const play = $("ttplay");
      if (play) {
        play.textContent = ttsPaused ? "▶" : "⏸";
        play.title = ttsPaused ? "Continue read aloud" : "Pause read aloud";
        play.setAttribute("aria-label", ttsPaused ? "Continue" : "Pause");
      }
    }
    document.body.classList.toggle("tts-on", on);
    try { syncModeBadge(); } catch (e) {}
    const go = $("ttsgo");
    if (go) go.textContent = on ? "Stop read aloud" : "Read aloud";
  }
  function toggleTtsPause() {
    if (!speaking) return;
    ttsPaused = !ttsPaused;
    if (ttsPaused) {
      if (speakAudio) { try { speakAudio.pause(); } catch (e) {} }
      try { if (window.speechSynthesis) speechSynthesis.pause(); } catch (e) {}
    } else {
      if (speakAudio) { try { speakAudio.play().catch(() => {}); } catch (e) {} }
      try { if (window.speechSynthesis) speechSynthesis.resume(); } catch (e) {}
      const ws = ttsWaiters;
      ttsWaiters = [];
      ws.forEach((r) => r());
    }
    syncTtsBar();
    toast(ttsPaused ? "Read aloud paused" : "Read aloud on");
  }

  // Chrome lists its voices a moment after the page loads. An empty list is not
  // a failure: the utterance still speaks in `lang`, just in the default voice.
  function voiceFor() {
    const list = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    const want = prefs()[ttsVoiceKey("browser")] || "";
    if (want) {
      const hit = list.find((v) => v.name === want);
      if (hit) return hit;
    }
    return list.find((v) => /^en([-_]|$)/i.test(v.lang || "")) || list[0] || null;
  }

  function cancelSpeech() {
    ttsPaused = false;
    const ws = ttsWaiters;
    ttsWaiters = [];
    ws.forEach((r) => r());
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
    if (speakAudio) {
      try { speakAudio.pause(); } catch (e) {}
      speakAudio = null;
    }
    if (speakUrl) {
      try { URL.revokeObjectURL(speakUrl); } catch (e) {}
      speakUrl = "";
    }
    speakCtrls.forEach((c) => { try { c.abort(); } catch (e) {} });
    speakCtrls.clear();
  }

  function stopSpeak() {
    speakSeq++;
    speaking = 0;
    clearTtsSleep();
    ttsCurIndex = null;
    clearSpoken();
    cancelSpeech();
    syncTtsBar();
    markToggle($("listen"), false, "Read aloud (L)", "Read aloud (L)");
  }

  // The page's words flattened with every run of whitespace as one space, so a
  // character offset in the spoken text points back at the text node that holds
  // it - which is how the spoken word gets its Range.
  // Block tags start a new paragraph for read aloud. The break is stored as an
  // offset into the flat text so the page text itself stays unchanged.
  const PAGE_BLOCK_TAGS = /^(P|DIV|LI|UL|OL|BLOCKQUOTE|H[1-6]|PRE|SECTION|ARTICLE|ASIDE|HEADER|FOOTER|FIGURE|FIGCAPTION|TABLE|TR|TD|TH|DT|DD|HR|MAIN|NAV)$/;

  function pageBlockOf(node) {
    let el = node.parentElement;
    while (el && el !== page) {
      if (PAGE_BLOCK_TAGS.test(el.tagName)) return el;
      el = el.parentElement;
    }
    return page;
  }

  function pageWords() {
    const chars = [];
    const out = [];
    const breaks = [];
    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let node, space = true, lastBlock = null, pendingBreak = false;
    while ((node = walker.nextNode())) {
      if (node.nodeType === 1) {
        if (node.tagName === "BR") pendingBreak = true;
        continue;
      }
      const data = node.data;
      const block = pageBlockOf(node);
      if (out.length && (pendingBreak || (lastBlock && block !== lastBlock))) {
        if (!space) {
          out.push(" ");
          chars.push({ node: node, offset: 0 });
          space = true;
        }
        breaks.push(out.length);
      }
      pendingBreak = false;
      lastBlock = block;
      for (let i = 0; i < data.length; i++) {
        if (/\s/.test(data.charAt(i))) {
          if (space) continue;
          out.push(" ");
          chars.push({ node: node, offset: i });
          space = true;
        } else {
          out.push(data.charAt(i));
          chars.push({ node: node, offset: i });
          space = false;
        }
      }
    }
    if (out.length && out[out.length - 1] === " ") { out.pop(); chars.pop(); }
    return { text: out.join(""), chars: chars, breaks: breaks };
  }

  // The spoken word is painted with the Custom Highlight API: the page's own
  // text stays untouched, so highlights and notes keep their places.
  function paintSpoken(index, start, end) {
    if (!window.CSS || !CSS.highlights || typeof Highlight !== "function") return;
    const a = index.chars[start], b = index.chars[end - 1];
    if (!a || !b) return;
    const range = document.createRange();
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset + 1);
    CSS.highlights.set("crawler-speaking", new Highlight(range));
  }

  function clearSpoken() {
    try {
      if (window.CSS && CSS.highlights) CSS.highlights.delete("crawler-speaking");
    } catch (e) {}
  }

  function wordsFor(clean) {
    const words = [];
    for (const m of clean.matchAll(/\S+/g)) words.push([m.index, m.index + m[0].length]);
    return words;
  }

  function wordAt(words, pos) {
    let lo = 0, hi = words.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (pos < words[mid][0]) hi = mid - 1;
      else if (pos >= words[mid][1]) lo = mid + 1;
      else return words[mid];
    }
    return null;
  }

  function caretAt(x, y) {
    let node = null, offset = 0;
    try {
      if (document.caretPositionFromPoint) {
        const p = document.caretPositionFromPoint(x, y);
        if (p) { node = p.offsetNode; offset = p.offset; }
      } else if (document.caretRangeFromPoint) {
        const r = document.caretRangeFromPoint(x, y);
        if (r) { node = r.startContainer; offset = r.startOffset; }
      }
    } catch (e) {}
    if (!node || node.nodeType !== 3) return null;
    if (!page.contains(node)) return null;
    return { node: node, offset: offset };
  }

  function charIndexForNode(index, node, offset) {
    let best = -1, bestOff = Infinity;
    for (let i = 0; i < index.chars.length; i++) {
      const c = index.chars[i];
      if (c.node === node && c.offset >= offset && c.offset < bestOff) {
        bestOff = c.offset;
        best = i;
      }
    }
    if (best < 0) {
      for (let i = 0; i < index.chars.length; i++) {
        if (index.chars[i].node === node) { best = i; break; }
      }
    }
    return best;
  }

  function wordStartAt(index, pos) {
    const t = index.text;
    if (!t) return 0;
    let s = Math.max(0, Math.min(t.length - 1, pos));
    while (s > 0 && /\S/.test(t.charAt(s - 1))) s--;
    while (s < t.length && /\s/.test(t.charAt(s))) s++;
    return s;
  }

  // The visible reading box: the scrollport, without the paper borders. The
  // scroller's own box includes the border padding, and a page waiting to the
  // right can sit inside that border area while it is still clipped from view.
  function ttsViewBox() {
    const r = scroller.getBoundingClientRect();
    const left = r.left + (scroller.clientLeft || 0);
    const top = r.top + (scroller.clientTop || 0);
    const width = scroller.clientWidth || r.width;
    const height = scroller.clientHeight || r.height;
    return { left: left, top: top, right: left + width, bottom: top + height,
      width: width, height: height };
  }

  // True when the word at [start, end) has a box inside the reading pane right
  // now. Used to pick a start word and to ignore a stale click after a scroll.
  function wordInView(index, start, end) {
    const a = index.chars[start], b = index.chars[end - 1];
    if (!a || !b) return false;
    const sr = ttsViewBox();
    if (!sr.width || !sr.height) return false;
    try {
      const range = document.createRange();
      range.setStart(a.node, a.offset);
      range.setEnd(b.node, b.offset + 1);
      const r = range.getBoundingClientRect();
      return r.width > 0 && r.height > 0 &&
        r.right > sr.left && r.left < sr.right &&
        r.bottom > sr.top && r.top < sr.bottom;
    } catch (e) { return false; }
  }

  function wordAtStart(index, pos) {
    const t = index.text;
    const s = wordStartAt(index, pos);
    let e = s;
    while (e < t.length && /\S/.test(t.charAt(e))) e++;
    return [s, e];
  }

  // First word of the first line in the current view. TTS starts there, not at
  // chapter start and not at a hidden word above or beside the view. Words are
  // measured in reading order; whole text nodes outside the view are skipped
  // so a long chapter stays fast.
  function firstVisibleChar(index) {
    const sr = ttsViewBox();
    if (!sr.width || !sr.height) return 0;
    const top = sr.top + 1, bottom = sr.bottom - 1;
    const left = sr.left + 1, right = sr.right - 1;
    const range = document.createRange();
    // A start word must be fully inside the view: a line cut off at the top
    // edge is still readable, but starting on it would scroll the page up.
    const inView = (r) => r && r.width > 0 && r.height > 0 &&
      r.top >= top && r.bottom <= bottom && r.right > left && r.left < right;
    const nodeInView = (node) => {
      try {
        range.selectNodeContents(node);
        const list = range.getClientRects();
        for (let j = 0; j < list.length; j++) if (inView(list[j])) return true;
      } catch (e) {}
      return false;
    };
    const seen = new Map();
    let curNode = null, ok = false;
    for (const w of wordsFor(index.text)) {
      const a = index.chars[w[0]];
      if (!a) continue;
      if (a.node !== curNode) {
        curNode = a.node;
        if (!seen.has(curNode)) seen.set(curNode, nodeInView(curNode));
        ok = seen.get(curNode);
      }
      if (!ok) {
        const b = index.chars[w[1] - 1];
        if (!b || b.node === a.node) continue;
        if (!seen.has(b.node)) seen.set(b.node, nodeInView(b.node));
        if (!seen.get(b.node)) continue;
      }
      const wr = ttsWordRect(index, w[0], w[1]);
      if (wr && inView(wr)) return w[0];
    }
    return 0;
  }

  function ttsWordRect(index, start, end) {
    const a = index.chars[start];
    const b = index.chars[Math.min(index.chars.length - 1, Math.max(start, end - 1))] || a;
    if (!a || !b) return null;
    try {
      const range = document.createRange();
      range.setStart(a.node, a.offset);
      range.setEnd(b.node, b.offset + 1);
      const r = range.getBoundingClientRect();
      return r && r.width > 0 && r.height > 0 ? r : null;
    } catch (e) { return null; }
  }

  // Keep the spoken word on screen. In page layout this turns the page; in
  // continuous layout it scrolls one screen ahead. The page turns when the last
  // word on it is spoken, so the next page is already on screen when its audio
  // starts. A turn from read aloud skips the turn animation so the change is
  // seen at once.
  function ttsFollow(index, start, end) {
    if (!index || start < 0 || !index.chars[start] || start === ttsLastAdvance) return;
    const r = ttsWordRect(index, start, end);
    if (!r) return;
    const sr = ttsViewBox();
    if (!sr.width || !sr.height) return;
    if (spread) {
      const t = index.text;
      let ns = end;
      while (ns < t.length && /\s/.test(t.charAt(ns))) ns++;
      let ne = ns;
      while (ne < t.length && /\S/.test(t.charAt(ne))) ne++;
      const next = ne > ns ? ttsWordRect(index, ns, ne) : null;
      const past = r.left > sr.right - 24 || r.right < sr.left + 8;
      const ahead = next && next.left > sr.right - 2;
      if (past || ahead) {
        ttsLastAdvance = start;
        ttsQuietTurn = true;
        try { step(1); } finally { ttsQuietTurn = false; }
      }
      return;
    }
    if (r.bottom > sr.bottom - 24) {
      ttsLastAdvance = start;
      scroller.scrollBy({ top: scroller.clientHeight * 0.82, behavior: "smooth" });
    } else if (r.bottom < sr.top + 4) {
      ttsLastAdvance = start;
      scroller.scrollBy({ top: -scroller.clientHeight * 0.82, behavior: "smooth" });
    }
  }

  // Default pauses between sentence pieces in ms. The reader can tune these in
  // the Read aloud menu; prefs hold the chosen values.
  const TTS_GAP_DEFAULTS = { sentence: 150, dash: 350, paragraph: 650 };
  const TTS_GAP_KEYS = {
    sentence: "ttsgap_sentence",
    dash: "ttsgap_dash",
    paragraph: "ttsgap_para",
  };

  function ttsGap(kind) {
    const def = TTS_GAP_DEFAULTS[kind];
    if (def === undefined) return 0;
    let v;
    try { v = Number(prefs()[TTS_GAP_KEYS[kind]]); } catch (e) { v = NaN; }
    return isFinite(v) ? Math.max(0, Math.min(2000, Math.round(v))) : def;
  }

  function syncTtsGapUI() {
    for (const kind of ["sentence", "dash", "paragraph"]) {
      const el = $("ttsgap-" + kind), lab = $("ttsgap-" + kind + "-val");
      const ms = ttsGap(kind);
      if (el) el.value = String(ms);
      if (lab) lab.textContent = ms + " ms";
    }
  }

  function setTtsGap(kind, want) {
    const key = TTS_GAP_KEYS[kind];
    if (!key) return;
    const v = Math.max(0, Math.min(2000, Math.round((Number(want) || 0) / 50) * 50));
    const p = prefs();
    p[key] = v;
    savePrefs(p);
    syncTtsGapUI();
  }

  // Keep a full stop when an expanded abbreviation ends its sentence, so the
  // next sentence still starts a new piece with a pause.
  function ttsStopEnds(s) {
    return (m, text) => {
      const after = text.slice(m.index + m[0].length);
      return /^\s*(?:$|[A-Z"\u201c\u2018(\[])/.test(after) ? s + "." : s;
    };
  }

  function ttsStreetOrSaint(m, text) {
    const after = text.slice(m.index + m[0].length);
    const before = text.slice(0, m.index).match(/([A-Za-z]+)\s+$/);
    if (/^\s*(?:$|[a-z"\u201d\u2019.,;:!?])/.test(after)) return "Street";
    if (before && /^[A-Z][a-z]/.test(before[1])) {
      return "Street" + (/^\s+[A-Z]/.test(after) ? "." : "");
    }
    return "Saint";
  }

  function ttsDotted(m, text) {
    const base = m[1] + " " + m[2];
    const after = text.slice(m.index + m[0].length);
    return /^\s*(?:$|[A-Z"\u201c\u2018(\[])/.test(after) ? base + "." : base;
  }

  // Day-to-day abbreviations that TTS engines read with a false full stop or
  // say wrong. Only the speech text is changed; the page text stays the same.
  // Each rule is [regex, replacement]. Longer forms come before shorter ones.
  const TTS_ABBREV = [
    [/\bPh\.\s?D\./gi, ttsStopEnds("P H D")],
    [/\bM\.\s?D\./g, ttsStopEnds("M D")],
    [/\bD\.D\.S\./g, ttsStopEnds("D D S")],
    [/\bB\.\s?Sc\./g, ttsStopEnds("B Sc")],
    [/\bM\.\s?Sc\./g, ttsStopEnds("M Sc")],
    [/\bU\.S\.A\./g, ttsStopEnds("U S A")],
    [/\bU\.S\./g, ttsStopEnds("U S")],
    [/\bU\.K\./g, ttsStopEnds("U K")],
    [/\bU\.N\./g, ttsStopEnds("U N")],
    [/\bE\.U\./g, ttsStopEnds("E U")],
    [/\bB\.C\./g, ttsStopEnds("B C")],
    [/\bA\.D\./g, ttsStopEnds("A D")],
    [/\bD\.C\./g, ttsStopEnds("D C")],
    [/\ba\.k\.a\./gi, "also known as"],
    [/\ba\.m\./gi, ttsStopEnds("A M")],
    [/\bp\.m\./gi, ttsStopEnds("P M")],
    [/\be\.g\./gi, ttsStopEnds("for example")],
    [/\bi\.e\./gi, ttsStopEnds("that is")],
    [/\bet al\./gi, ttsStopEnds("et al")],
    [/\betc\./gi, ttsStopEnds("et cetera")],
    [/\bvs\./gi, ttsStopEnds("versus")],
    [/\bMr\./g, "Mister"],
    [/\bMrs\./g, "Missus"],
    [/\bMs\./g, "Miss"],
    [/\bDr\./g, "Doctor"],
    [/\bProf\./g, "Professor"],
    [/\bRev\./g, "Reverend"],
    [/\bHon\./g, "Honorable"],
    [/\bCapt\./g, "Captain"],
    [/\bCpt\./g, "Captain"],
    [/\bCol\./g, "Colonel"],
    [/\bGen\./g, "General"],
    [/\bLt\./g, "Lieutenant"],
    [/\bSgt\./g, "Sergeant"],
    [/\bGov\./g, "Governor"],
    [/\bSen\./g, "Senator"],
    [/\bRep\./g, "Representative"],
    [/\bPres\./g, "President"],
    [/\bSupt\./g, "Superintendent"],
    [/\bInsp\./g, "Inspector"],
    [/\bDet\./g, "Detective"],
    [/\bFr\./g, "Father"],
    [/\bJr\./g, ttsStopEnds("Junior")],
    [/\bSr\./g, ttsStopEnds("Senior")],
    [/\bEsq\./g, ttsStopEnds("Esquire")],
    [/\bInc\./g, ttsStopEnds("Incorporated")],
    [/\bLtd\./g, ttsStopEnds("Limited")],
    [/\bCorp\./g, ttsStopEnds("Corporation")],
    [/\bBros\./g, ttsStopEnds("Brothers")],
    [/\bCo\./g, ttsStopEnds("Company")],
    [/\bAve\./g, ttsStopEnds("Avenue")],
    [/\bBlvd\./g, ttsStopEnds("Boulevard")],
    [/\bRd\./g, ttsStopEnds("Road")],
    [/\bLn\./g, ttsStopEnds("Lane")],
    [/\bCt\./g, ttsStopEnds("Court")],
    [/\bPl\./g, ttsStopEnds("Place")],
    [/\bSq\./g, ttsStopEnds("Square")],
    [/\bMt\./g, "Mount"],
    [/\bFt\./g, "Fort"],
    [/\bSt\.(?=\s+(?:Louis|Paul|Petersburg|Augustine|Patrick|Mary|John|Joseph|James|George|Michael|Francis|Thomas|Anne|Anthony|Andrew|Nicholas|Helena|Charles|Clair|Croix|Lucia|Vincent|Lawrence|Stephen|Martin|Peter)\b)/g, "Saint"],
    [/\bSt\./g, ttsStreetOrSaint],
    [/\bapprox\./gi, ttsStopEnds("approximately")],
    [/\bdept\./gi, ttsStopEnds("department")],
    [/\best\./gi, ttsStopEnds("established")],
    [/\bmisc\./gi, ttsStopEnds("miscellaneous")],
    [/\bFig\./g, ttsStopEnds("Figure")],
    [/\bfig\./g, ttsStopEnds("figure")],
    [/\bNo\.(?=\s*\d)/g, "Number"],
    [/\bJan\./g, ttsStopEnds("January")],
    [/\bFeb\./g, ttsStopEnds("February")],
    [/\bMar\./g, ttsStopEnds("March")],
    [/\bApr\./g, ttsStopEnds("April")],
    [/\bJun\./g, ttsStopEnds("June")],
    [/\bJul\./g, ttsStopEnds("July")],
    [/\bAug\./g, ttsStopEnds("August")],
    [/\bSept?\./g, ttsStopEnds("September")],
    [/\bOct\./g, ttsStopEnds("October")],
    [/\bNov\./g, ttsStopEnds("November")],
    [/\bDec\./g, ttsStopEnds("December")],
    [/\bMon\./g, ttsStopEnds("Monday")],
    [/\bTues?\./g, ttsStopEnds("Tuesday")],
    [/\bWed\./g, ttsStopEnds("Wednesday")],
    [/\bThur?s?\./g, ttsStopEnds("Thursday")],
    [/\bFri\./g, ttsStopEnds("Friday")],
    [/\bSat\./g, ttsStopEnds("Saturday")],
    [/\bSun\./g, ttsStopEnds("Sunday")],
    [/\b([A-Z])\.(?:\s+[A-Z]\.)+/g, (m) => m[0].replace(/\./g, " ").replace(/\s+/g, " ").trim()],
    [/\b([A-Z])\.([A-Z])\./g, ttsDotted],
  ];

  // Stretched sounds and interjections that engines spell letter by letter.
  // The target spellings were checked with Piper's phonemizer, so "hmm",
  // "ohh", "ahh", "uh", "um" and "shush" come out as sounds, not letters.
  const TTS_SOUNDS = [
    // "Oh-h-h", "Hm-m-m", "Ah-h": join the drawn-out tail to the word.
    [/\b([A-Za-z]+)((?:[-\u2010\u2011\u2013\u2014'\u2019][A-Za-z](?![A-Za-z]))+)\b/g, (m) => {
      const base = m[1];
      const parts = m[2].match(/[A-Za-z]/g) || [];
      const tail = base.charAt(base.length - 1).toLowerCase();
      if (!parts.length || !parts.every((c) => c.toLowerCase() === tail)) return m[0];
      return base + parts.join("");
    }],
    // Runs of the same letter over two add nothing for speech and can make
    // engines spell a word. Two letters keep the drawl: "Nooooo" -> "Noo".
    [/([A-Za-z])\1{2,}/g, (m) => m[1] + m[1]],
    // Humming and murmurs. Piper spells "hm", "hmnn", "mmm" and "mhm".
    [/\bh+m+n*\b/gi, "hmm"],
    [/\bm{2,}\b/gi, "hmm"],
    [/\bmhm+\b/gi, "hmm-hmm"],
    // Short sounds that are spelled when written with extra letters.
    [/\buh+\b/gi, "uh"],
    [/\bum+\b/gi, "um"],
    [/\bshh?\b/gi, "shush"],
  ];

  // Rewrite one paragraph for speech and keep a map from each new character
  // back to its place in the page text, so highlights stay on the right word.
  function speechRewrite(raw) {
    let text = raw;
    let origin = [];
    for (let i = 0; i < raw.length; i++) origin.push(i);
    for (const rule of TTS_ABBREV.concat(TTS_SOUNDS)) {
      const re = rule[0], repl = rule[1];
      re.lastIndex = 0;
      const outText = [];
      const outMap = [];
      let last = 0, m, changed = false;
      while ((m = re.exec(text))) {
        const hit = m[0];
        if (!hit.length) { re.lastIndex++; continue; }
        changed = true;
        for (let i = last; i < m.index; i++) { outText.push(text.charAt(i)); outMap.push(origin[i]); }
        const rep = typeof repl === "function" ? String(repl(m, text)) : repl;
        const hl = hit.length;
        for (let j = 0; j < rep.length; j++) {
          outText.push(rep.charAt(j));
          // Spread the new letters over the old span so its first and last
          // letter map to the real first and last letter of the page word.
          const at = rep.length > 1 ? Math.round((j * (hl - 1)) / (rep.length - 1)) : 0;
          outMap.push(origin[m.index + Math.min(hl - 1, at)]);
        }
        last = m.index + hl;
      }
      if (!changed) continue;
      for (let i = last; i < text.length; i++) { outText.push(text.charAt(i)); outMap.push(origin[i]); }
      text = outText.join("");
      origin = outMap;
    }
    return { text: text, origin: origin };
  }

  // Split one paragraph of speech text into small requests: one per sentence,
  // at dashes, and at spaces when a sentence is over ~320 characters. Each
  // chunk keeps its range in the page text and the pause to wait after it.
  function speechChunks(text, origin, base, gaps) {
    const units = [];
    const add = (a, b, gap, stop) => {
      while (a < b && /\s/.test(text.charAt(a))) a++;
      while (b > a && /\s/.test(text.charAt(b - 1))) b--;
      if (b > a) units.push({ a: a, b: b, gap: gap, stop: !!stop });
    };
    const re = /([.!?]+["'”’)\]]*)\s+|\s*(?:—|–|--)\s*|\s+-\s+/g;
    let pos = 0, m;
    while ((m = re.exec(text))) {
      if (m[1] !== undefined) {
        // "A. Smith" and "J. K. Rowling" are names, not sentence ends.
        const before = text.slice(0, m.index);
        if (m[1] === "." && /(?:^|[\s"'(\[])[A-Z]$/.test(before) && !/[A-Z]\s+[A-Z]$/.test(before)) continue;
        add(pos, m.index + m[1].length, gaps.sentence, true);
      } else {
        add(pos, m.index, gaps.dash, false);
      }
      pos = m.index + m[0].length;
    }
    add(pos, text.length, 0);
    const chunks = [];
    for (const u of units) {
      let a = u.a, b = u.b, gap = u.gap;
      const stop = !!u.stop;
      while (b - a > 320) {
        let cut = text.lastIndexOf(" ", a + 300);
        if (cut <= a + 100) cut = text.indexOf(" ", a + 300);
        if (cut <= a) cut = a + 300;
        if (cut >= b) break;
        chunks.push({ a: a, b: cut, gap: 0, stop: false });
        a = cut;
        while (a < b && /\s/.test(text.charAt(a))) a++;
      }
      if (b > a) chunks.push({ a: a, b: b, gap: gap, stop: stop });
    }
    return chunks.map((c) => {
      const map = [];
      for (let i = c.a; i < c.b; i++) map.push(base + origin[i]);
      return {
        start: map[0],
        end: map[map.length - 1] + 1,
        text: text.slice(c.a, c.b),
        gap: c.gap,
        stop: !!c.stop,
        map: map,
      };
    });
  }

  function splitSpeech(clean, breaks) {
    const gaps = { sentence: ttsGap("sentence"), dash: ttsGap("dash"), paragraph: ttsGap("paragraph") };
    const cuts = [0];
    for (const b of (breaks || [])) {
      const at = Number(b);
      if (at > cuts[cuts.length - 1] && at < clean.length) cuts.push(at);
    }
    cuts.push(clean.length);
    const out = [];
    for (let i = 0; i < cuts.length - 1; i++) {
      const raw = clean.slice(cuts[i], cuts[i + 1]);
      if (!raw.trim()) continue;
      const rw = speechRewrite(raw);
      const part = speechChunks(rw.text, rw.origin, cuts[i], gaps);
      if (!part.length) continue;
      part[part.length - 1].gap = gaps.paragraph;
      part[part.length - 1].stop = true;
      out.push(...part);
    }
    return out;
  }

  function speakBrowser(clean, seq, onDone, spoken) {
    const voice = voiceFor();
    const parts = clean.match(/[^.!?]{1,220}([.!?]+|$)/g) || [clean.slice(0, 220)];
    const words = wordsFor(clean);
    const finish = () => {
      if (seq !== speakSeq) return;
      speaking = 0;
      ttsPaused = false;
      syncTtsBar();
      if (typeof spoken === "function") spoken(-1, -1);
      if (typeof onDone === "function") onDone();
    };
    // Chrome drops an utterance queued in the same task as cancel(), so the
    // speech starts on the next tick and the engine is woken first.
    setTimeout(() => {
      if (seq !== speakSeq) return;
      let at = 0;
      const next = (i) => {
        if (seq !== speakSeq) return;
        if (i >= parts.length) { finish(); return; }
        const part = parts[i];
        const phrase = part.trim();
        if (!phrase) { next(i + 1); return; }
        const from = clean.indexOf(phrase, at);
        if (from >= 0) at = from + phrase.length;
        const last = i === parts.length - 1;
        const u = new SpeechSynthesisUtterance(phrase);
        u.lang = voice ? voice.lang : "en-US";
        if (voice) u.voice = voice;
        u.rate = ttsSpeed();
        let ticks = [];
        const clear = () => { ticks.forEach(clearTimeout); ticks = []; };
        u.onend = () => {
          clear();
          if (seq !== speakSeq) return;
          if (!last && ttsPauseEvery()) {
            ttsPaused = true;
            syncTtsBar();
            waitTtsResume().then(() => {
              if (seq !== speakSeq) return;
              ttsPaused = false;
              syncTtsBar();
              next(i + 1);
            });
          } else {
            next(i + 1);
          }
        };
        if (last) u.onerror = u.onend;
        if (typeof spoken === "function" && from >= 0) {
          // Word boundaries are not dependable in every engine, so the sentence
          // drives a ticker until - or unless - its own boundaries arrive.
          let edged = false;
          const mark = (s, e) => { if (seq === speakSeq) spoken(s, e); };
          u.onstart = () => {
            let wait = 0;
            for (let k = 0; k < words.length; k++) {
              const [s, e] = words[k];
              if (s < from) continue;
              if (s >= from + phrase.length) break;
              ticks.push(setTimeout(() => { if (!edged) mark(s, e); }, wait));
              wait += Math.max(220, (e - s + 1) * 55);
            }
          };
          u.onboundary = (ev) => {
            if (ev.charIndex === undefined) return;
            edged = true;
            clear();
            const hit = wordAt(words, from + ev.charIndex);
            if (hit) mark(hit[0], hit[1]);
          };
        }
        speechSynthesis.speak(u);
      };
      next(0);
      try { speechSynthesis.resume(); } catch (e) {}
    }, 80);
  }

  function waitTtsGap(ms, seq) {
    return new Promise((resolve) => {
      const end = Date.now() + ms;
      const tick = () => {
        if (seq !== speakSeq || Date.now() >= end) { resolve(); return; }
        setTimeout(tick, Math.min(50, Math.max(1, end - Date.now())));
      };
      setTimeout(tick, Math.min(50, ms));
    });
  }

  async function speakServer(engine, clean, seq, onDone, spoken, breaks) {
    const chunks = splitSpeech(clean, breaks);
    const words = wordsFor(clean);
    const voice = ttsVoiceFor(engine);
    const finish = () => {
      if (seq !== speakSeq) return;
      speaking = 0;
      ttsCurIndex = null;
      ttsPaused = false;
      syncTtsBar();
      if (typeof spoken === "function") spoken(-1, -1);
      if (typeof onDone === "function") onDone();
    };
    const fail = (err) => {
      if (seq !== speakSeq) return;
      toast((err && err.message) ? err.message : "Read aloud failed.");
      finish();
    };
    const fetchChunk = async (chunk) => {
      const speed = ttsSpeed();
      const ctrl = new AbortController();
      speakCtrls.add(ctrl);
      try {
        const res = await fetch("/api/reader/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ engine: engine, text: chunk.text, voice: voice, speed: speed }),
          signal: ctrl.signal,
        });
        if (!res.ok) {
          let msg = "Read aloud failed (" + res.status + ").";
          try { const j = await res.json(); if (j && j.error) msg = j.error; } catch (e) {}
          throw new Error(msg);
        }
        let timing = null;
        const th = res.headers.get("X-TTS-Timing");
        if (th) {
          try {
            const raw = atob(th);
            const bytes = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
            timing = JSON.parse(new TextDecoder().decode(bytes));
          } catch (e) { timing = null; }
        }
        return { blob: await res.blob(), timing: timing, speed: speed };
      } catch (err) {
        if (err && err.name === "AbortError") throw err;
        // One quiet retry: a short network drop should not stop the reading.
        const res2 = await fetch("/api/reader/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ engine: engine, text: chunk.text, voice: voice, speed: speed }),
        });
        if (!res2.ok) {
          let msg = "Read aloud failed (" + res2.status + ").";
          try { const j = await res2.json(); if (j && j.error) msg = j.error; } catch (e) {}
          throw new Error(msg);
        }
        let timing = null;
        const th = res2.headers.get("X-TTS-Timing");
        if (th) {
          try {
            const raw = atob(th);
            const bytes = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
            timing = JSON.parse(new TextDecoder().decode(bytes));
          } catch (e) { timing = null; }
        }
        return { blob: await res2.blob(), timing: timing, speed: speed };
      } finally {
        speakCtrls.delete(ctrl);
      }
    };
    const playChunk = (blob, chunk, timing, chunkSpeed) => new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.preload = "auto";
      audio._ttsSpeed = chunkSpeed || 1;
      audio.preservesPitch = true;
      audio.webkitPreservesPitch = true;
      audio.mozPreservesPitch = true;
      try { audio.playbackRate = ttsPlaybackRate(audio._ttsSpeed, ttsSpeed()); } catch (e) {}
      speakAudio = audio;
      speakUrl = url;
      let raf = 0, done = false;
      const cleanup = () => {
        cancelAnimationFrame(raf);
        raf = 0;
        if (speakAudio === audio) speakAudio = null;
        if (speakUrl === url) speakUrl = "";
        try { URL.revokeObjectURL(url); } catch (e) {}
      };
      const ok = () => { if (done) return; done = true; cleanup(); resolve(); };
      const bad = (err) => { if (done) return; done = true; cleanup(); reject(err); };
      audio.onended = ok;
      audio.onerror = () => bad(new Error("The speech audio could not play."));
      // Edge names every word with its start time and length, so the highlight
      // can follow the audio exactly instead of running late.
      let timed = null;
      if (Array.isArray(timing) && timing.length) {
        const list = [];
        const t = chunk.text;
        let search = 0;
        for (const w of timing) {
          const word = String(w.w || "").trim();
          if (!word) continue;
          let at = t.indexOf(word, search);
          if (at < 0) at = t.toLowerCase().indexOf(word.toLowerCase(), search);
          if (at < 0) continue;
          const sPos = (chunk.map && chunk.map[at] !== undefined) ? chunk.map[at] : chunk.start + at;
          const eAt = at + word.length - 1;
          const ePos = (chunk.map && chunk.map[eAt] !== undefined) ? chunk.map[eAt] + 1 : chunk.start + at + word.length;
          list.push({
            t: Number(w.t) || 0,
            d: Math.max(0.05, Number(w.d) || 0.2),
            s: sPos,
            e: ePos,
          });
          search = at + word.length;
        }
        if (list.length >= Math.max(1, timing.length * 0.6)) timed = list;
      }
      const tick = () => {
        if (done || seq !== speakSeq || typeof spoken !== "function") return;
        const now = Number(audio.currentTime) || 0;
        if (timed) {
          let active = timed[0];
          for (let j = 0; j < timed.length; j++) {
            if (now + 0.02 >= timed[j].t) active = timed[j];
            else break;
          }
          if (active) spoken(active.s, active.e);
          return;
        }
        const dur = Number(audio.duration);
        if (!isFinite(dur) || dur <= 0) return;
        const frac = Math.min(1, Math.max(0, (now + 0.04) / dur));
        const pos = chunk.start + frac * (chunk.end - chunk.start);
        const hit = wordAt(words, pos);
        if (hit) spoken(hit[0], hit[1]);
      };
      const loop = () => {
        if (done) return;
        tick();
        raf = requestAnimationFrame(loop);
      };
      audio.onloadedmetadata = () => { if (!raf && !done) raf = requestAnimationFrame(loop); };
      const startPlay = () => {
        if (done || seq !== speakSeq) return;
        audio.play().then(() => {
          if (!raf && !done) raf = requestAnimationFrame(loop);
        }).catch((err) => bad(err));
      };
      if (ttsPaused) waitTtsResume().then(startPlay);
      else startPlay();
    });
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
    try {
      let next = fetchChunk(chunks[0]);
      next.catch(() => {});
      for (let i = 0; i < chunks.length; i++) {
        const got = await next;
        if (seq !== speakSeq) return;
        next = i + 1 < chunks.length ? fetchChunk(chunks[i + 1]) : null;
        if (next) next.catch(() => {});
        await playChunk(got.blob, chunks[i], got.timing, got.speed);
        if (seq !== speakSeq) return;
        // Pause after each sentence when the reader asked for it; the bar's
        // play button continues with the next sentence.
        if (chunks[i].stop && i + 1 < chunks.length && ttsPauseEvery()) {
          ttsPaused = true;
          syncTtsBar();
          await waitTtsResume();
          if (seq !== speakSeq) return;
          ttsPaused = false;
          syncTtsBar();
        }
        const gap = chunks[i].gap || 0;
        if (gap > 0 && i + 1 < chunks.length) await waitTtsGap(gap, seq);
      }
      finish();
    } catch (err) {
      if (seq !== speakSeq) return;
      fail(err);
    }
  }

  // `spoken(start, end)` paints the word being read; -1 clears it. Dictionary
  // pronunciations pass no `spoken`, so only read-aloud marks the page.
  function speakText(text, onDone, spoken, breaks) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) { toast("Select some text first."); return; }
    const engine = ttsEngine();
    if (engine === "browser" && !("speechSynthesis" in window)) {
      toast("This browser cannot read aloud.");
      return;
    }
    const seq = ++speakSeq;
    cancelSpeech();
    speaking = 1;
    ttsPaused = false;
    syncTtsBar();
    if (engine === "browser") speakBrowser(clean, seq, onDone, spoken);
    else speakServer(engine, clean, seq, onDone, spoken, breaks);
  }

  function startReadAloud(index, fromChar, keepMenu) {
    const text = index.text.slice(fromChar);
    if (!text.trim()) { toast("Nothing to read from here."); return; }
    ttsLastAdvance = -1;
    ttsCurIndex = index;
    ttsCurChar = fromChar;
    if (!keepMenu) toggleTtsMenu(false);
    markToggle($("listen"), true, "Stop read aloud (L)", "Read aloud (L)");
    const relBreaks = (index.breaks || []).map((b) => b - fromChar).filter((b) => b > 0);
    speakText(text, stopSpeak, (start, end) => {
      if (start < 0) { clearSpoken(); return; }
      const s = fromChar + start, e = fromChar + end;
      ttsCurChar = s;
      paintSpoken(index, s, e);
      ttsFollow(index, s, e);
    }, relBreaks);
  }

  // Jump to the start of the next or previous sentence or paragraph while
  // reading aloud. The page text is searched, so it works with every engine.
  function ttsBounds(index, unit) {
    const t = index.text || "";
    const out = [0];
    if (unit === "paragraph") {
      (index.breaks || []).forEach((b) => {
        const n = Number(b);
        if (n > 0 && n < t.length) out.push(n);
      });
    } else {
      const re = /[.!?…]+["'”’)\]]*\s+/g;
      let m;
      while ((m = re.exec(t))) {
        const at = m.index + m[0].length;
        if (at > 0 && at < t.length) out.push(at);
      }
    }
    out.push(t.length);
    return out;
  }
  function ttsJump(dir, unit) {
    if (!speaking || !ttsCurIndex) return false;
    const index = ttsCurIndex;
    const bounds = ttsBounds(index, unit);
    const at = Math.max(0, Math.min(index.text.length, ttsCurChar || 0));
    let target = -1;
    if (dir > 0) {
      for (const b of bounds) { if (b > at + 1) { target = b; break; } }
    } else {
      for (let i = bounds.length - 1; i >= 0; i--) {
        if (bounds[i] < at - 5) { target = bounds[i]; break; }
      }
      if (target < 0) target = 0;
    }
    if (target < 0 || target >= index.text.length) return false;
    startReadAloud(index, wordStartAt(index, target), true);
    return true;
  }

  function toggleListen() {
    if (speaking) { stopSpeak(); return; }
    if (!M || M.native) { toast("Open a book first."); return; }
    // Auto-scroll and read aloud both move the page. Stop auto-scroll first so
    // the page stays still while the speech follows the text.
    if (autoOn) setAuto(false);
    const index = pageWords();
    if (!index.text.trim()) { toast("Nothing to read on this page."); return; }
    let from = -1;
    if (ttsClickNode) {
      const at = charIndexForNode(index, ttsClickNode.node, ttsClickNode.offset);
      ttsClickNode = null;
      // Use a clicked word only while it is still on screen, so a click from
      // before a scroll or page turn does not start the reading somewhere else.
      if (at >= 0) {
        const w = wordAtStart(index, at);
        if (wordInView(index, w[0], w[1])) from = w[0];
      }
    }
    if (from < 0) from = firstVisibleChar(index);
    from = wordStartAt(index, from);
    startReadAloud(index, from);
    startTtsSleep();
  }

  // Click a word: before reading it sets the start point; while reading it
  // jumps to that word.
  page.addEventListener("click", (e) => {
    if (window.__focusModeOn) return;
    if (e.target && e.target.closest &&
        e.target.closest("a,button,input,select,textarea,img,svg,mark,.notemark")) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;
    if (e.button !== undefined && e.button !== 0) return;
    const sr = scroller.getBoundingClientRect();
    if (sr.width) {
      const frac = (e.clientX - sr.left) / sr.width;
      if (frac < 0.12 || frac > 0.88) return;
    }
    const at = caretAt(e.clientX, e.clientY);
    if (!at) return;
    if (speaking) {
      const index = pageWords();
      const ci = charIndexForNode(index, at.node, at.offset);
      if (ci < 0) return;
      startReadAloud(index, wordStartAt(index, ci));
    } else {
      ttsClickNode = at;
    }
  });

  const ttPlay = $("ttplay");
  if (ttPlay) ttPlay.onclick = () => toggleTtsPause();
  const ttExit = $("ttsexit");
  if (ttExit) ttExit.onclick = () => stopSpeak();
  const ttsMenuBtn = $("listen");
  if (ttsMenuBtn) ttsMenuBtn.onclick = (e) => {
    e.stopPropagation();
    toggleTtsMenu();
  };
  const ttsGo = $("ttsgo");
  if (ttsGo) ttsGo.onclick = () => { toggleListen(); syncTtsBar(); };
  const ttsEngineSel = $("ttsengine");
  if (ttsEngineSel) ttsEngineSel.addEventListener("change", () => {
    const p = prefs();
    p.ttsengine = ttsEngineSel.value;
    savePrefs(p);
    syncTtsVoiceOptions();
    ensureTtsVoices(p.ttsengine);
    syncTtsBar();
  });
  const ttsVoiceSel = $("ttsvoice");
  if (ttsVoiceSel) ttsVoiceSel.addEventListener("change", () => {
    const p = prefs();
    p[ttsVoiceKey(ttsEngine())] = ttsVoiceSel.value;
    savePrefs(p);
  });
  const ttsSpeedEl = $("ttsspeed");
  if (ttsSpeedEl) {
    ttsSpeedEl.addEventListener("input", () => {
      const lab = $("ttsspeedval");
      const s = Number(ttsSpeedEl.value) || 1;
      if (lab) lab.textContent = Number(Number(s.toFixed(2)) + "×");
      // Server audio changes rate at once. A browser voice has to restart
      // from the current word, so that waits for the slider release.
      applyTtsLiveSpeed(s);
    });
    ttsSpeedEl.addEventListener("change", () => {
      setTtsSpeed(ttsSpeedEl.value, true);
    });
  }
  if (window.speechSynthesis && speechSynthesis.addEventListener) {
    speechSynthesis.addEventListener("voiceschanged", () => {
      if (ttsEngine() === "browser") syncTtsVoiceOptions();
    });
  }
  ensureTtsVoices(ttsEngine());
  syncTtsSpeedUI();
  syncTtsGapUI();
  document.querySelectorAll(".ttsgap").forEach((el) => {
    const kind = el.dataset.gap;
    el.addEventListener("input", () => {
      const lab = $("ttsgap-" + kind + "-val");
      if (lab) lab.textContent = Math.round(Number(el.value) || 0) + " ms";
    });
    el.addEventListener("change", () => setTtsGap(kind, el.value));
  });
  const ttsSleepSel = $("ttssleep");
  if (ttsSleepSel) ttsSleepSel.addEventListener("change", () => {
    const p = prefs();
    p.ttssleep = ttsSleepSel.value;
    savePrefs(p);
    if (speaking) startTtsSleep(); else clearTtsSleep();
    syncTtsBar();
    const label = ttsSleepSel.options[ttsSleepSel.selectedIndex]
      ? ttsSleepSel.options[ttsSleepSel.selectedIndex].textContent : "";
    toast(ttsSleepSel.value === "off" ? "Sleep timer off" : "Sleep timer: " + label);
  });
  const ttsPauseEveryEl = $("ttspauseevery");
  if (ttsPauseEveryEl) ttsPauseEveryEl.addEventListener("change", () => {
    const p = prefs();
    p.ttspauseevery = ttsPauseEveryEl.checked;
    savePrefs(p);
    toast(ttsPauseEveryEl.checked
      ? "Read aloud pauses after each sentence." : "Read aloud reads on.");
  });
  syncTtsSleepUI();
  // Ctrl+] and Ctrl+[ jump to the next or previous sentence while reading;
  // with Shift they jump by paragraph.
  document.addEventListener("keydown", (e) => {
    if (!speaking || !e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code !== "BracketLeft" && e.code !== "BracketRight") return;
    const tgt = e.target;
    if (tgt && tgt.closest && tgt.closest("input,textarea,select,[contenteditable]")) return;
    const unit = e.shiftKey ? "paragraph" : "sentence";
    if (ttsJump(e.code === "BracketRight" ? 1 : -1, unit)) e.preventDefault();
  });
  document.addEventListener("mousedown", (e) => {
    const wrap = $("ttswrap");
    if (!wrap || !wrap.contains(e.target)) {
      const m = $("ttsmenu");
      if (m && !m.hidden) {
        m.hidden = true;
        if (ttsMenuBtn) ttsMenuBtn.setAttribute("aria-expanded", "false");
      }
    }
  });

  /* ------------------------------ auto-scroll ------------------------- */
  let autoOn = false, autoTimer = 0, autoNextPage = 0;
  let autoPaused = false, autoAcc = 0, autoSavedFlow = null;

  function autoMode() {
    const m = prefs().ascroll;
    return (m === "page" || m === "pixel") ? m : "line";
  }
  // (speed level 1-30; see autoTick and autoPageMs)
  function autoLevel() {
    const n = Number(prefs().autospeed);
    return Math.min(30, Math.max(1, Number.isFinite(n) && n > 0 ? Math.round(n) : 4));
  }
  function autoModeLabel(m) {
    return m === "page" ? "Page" : m === "pixel" ? "Pixels" : "Line";
  }
  function autoLinePx() {
    const cs = getComputedStyle(page);
    const lh = parseFloat(cs.lineHeight);
    return lh > 0 ? lh : (parseFloat(cs.fontSize) || 19) * 1.7;
  }
  function syncAutoBar() {
    const bar = $("autobar");
    const btn = $("autobtn");
    if (btn) markToggle(btn, autoOn,
      "Auto-scroll is on - Space pause, Esc exit",
      "Auto-scroll this page (A)");
    document.body.classList.toggle("auto-on", autoOn);
    try { syncModeBadge(); } catch (e) {}
    if (!bar) return;
    bar.hidden = !autoOn;
    bar.classList.toggle("paused", autoOn && autoPaused);
    const mode = autoMode(), lvl = autoLevel();
    const meta = $("abmeta");
    if (meta) meta.textContent = autoModeLabel(mode) + " · " + lvl;
    const state = $("abstate");
    if (state) state.textContent = autoPaused ? "Paused" : "Auto-scroll";
    const modeBtn = $("abmode");
    if (modeBtn) modeBtn.textContent = autoModeLabel(mode);
    const play = $("abplay");
    if (play) {
      play.textContent = autoPaused ? "▶" : "⏸";
      play.setAttribute("aria-label", autoPaused ? "Continue" : "Pause");
      play.title = autoPaused ? "Continue (Space)" : "Pause (Space)";
    }
  }
  function setAutoLevel(v) {
    const p = prefs();
    p.autospeed = Math.min(30, Math.max(1, Math.round(v)));
    savePrefs(p);
    syncSetPanel(p);
    syncAutoBar();
    toast("Auto-scroll speed: " + p.autospeed);
  }
  function setAutoMode(m) {
    const p = prefs();
    p.ascroll = (m === "page" || m === "pixel") ? m : "line";
    savePrefs(p);
    syncSetPanel(p);
    autoNextPage = 0;
    autoAcc = 0;
    if (autoOn) applyAutoLayout();
    syncAutoBar();
    toast("Auto-scroll moves by: " + autoModeLabel(p.ascroll));
  }
  function toggleAutoPause() {
    if (!autoOn) return;
    autoPaused = !autoPaused;
    syncAutoBar();
    toast(autoPaused ? "Auto-scroll paused" : "Auto-scroll on");
  }
  // Line and pixel modes need a vertical scroll. A paged layout uses columns,
  // so auto-scroll switches to the continuous page and puts the reader's
  // layout back when it stops.
  function applyAutoLayout() {
    const mode = autoMode();
    if (autoOn && mode !== "page" && spread) {
      if (!autoSavedFlow) autoSavedFlow = "pages";
      setFlow("scroll");
    } else if (autoOn && mode === "page" && autoSavedFlow) {
      const back = autoSavedFlow;
      autoSavedFlow = null;
      if (prefs().flow === "scroll") setFlow(back);
    }
  }
  function setAuto(on) {
    const want = !!on && !!M && !M.native;
    if (!want) {
      if (!autoOn) { syncAutoBar(); return; }
      autoOn = false;
      autoPaused = false;
      autoAcc = 0;
      clearInterval(autoTimer);
      scroller.style.scrollBehavior = "";
      if (autoSavedFlow) {
        const back = autoSavedFlow;
        autoSavedFlow = null;
        if (prefs().flow === "scroll") setFlow(back);
      }
      syncAutoBar();
      return;
    }
    autoOn = true;
    autoPaused = false;
    autoAcc = 0;
    autoNextPage = 0;
    applyAutoLayout();
    // smooth scrolling would cancel every 40 ms nudge; drive it directly
    scroller.style.scrollBehavior = "auto";
    clearInterval(autoTimer);
    autoTimer = setInterval(autoTick, 40);
    syncAutoBar();
    toast("Auto-scroll on · " + autoModeLabel(autoMode()) + " · speed " +
      autoLevel() + " (Space pauses, Esc exits)");
  }
  function autoNextChapter() {
    if (cur < M.chapters.length) {
      autoAcc = 0;
      autoNextPage = 0;
      openChapter(cur + 1, false);
      return true;
    }
    setAuto(false);
    toast("That is the end of the book.");
    return false;
  }
  function autoPageMs() {
    const lvl = autoLevel();
    if (lvl <= 10) return Math.max(1500, 8000 - lvl * 600);
    return Math.max(350, 2000 - (lvl - 10) * 80);
  }
  function autoTick() {
    if (!autoOn || !M || autoPaused) return;
    const mode = autoMode();
    const level = autoLevel();
    if (spread) {
      if (mode !== "page") applyAutoLayout();
      if (spread) {
        // Could not switch layout: keep turning pages.
        const now = Date.now();
        if (now < autoNextPage) return;
        autoNextPage = now + autoPageMs();
        step(1);
        return;
      }
    }
    const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    if (mode === "page") {
      const now = Date.now();
      if (scroller.scrollTop >= max - 1) { autoNextChapter(); return; }
      if (now < autoNextPage) return;
      autoNextPage = now + autoPageMs();
      scroller.scrollTop = Math.min(max,
        scroller.scrollTop + scroller.clientHeight * 0.92);
      return;
    }
    if (scroller.scrollTop >= max - 1) {
      autoNextChapter();
      return;
    }
    const pxPerSec = mode === "pixel"
      ? level * 12
      : autoLinePx() * (level * 2) / 60;
    autoAcc += pxPerSec * 0.04;
    const whole = Math.floor(autoAcc);
    if (whole >= 1) {
      autoAcc -= whole;
      scroller.scrollTop = Math.min(max, scroller.scrollTop + whole);
    }
  }
  const abSlow = $("abslow");
  if (abSlow) abSlow.onclick = () => setAutoLevel(autoLevel() - 1);
  const abFast = $("abfast");
  if (abFast) abFast.onclick = () => setAutoLevel(autoLevel() + 1);
  const abPlay = $("abplay");
  if (abPlay) abPlay.onclick = () => toggleAutoPause();
  const abMode = $("abmode");
  if (abMode) abMode.onclick = () => {
    const order = ["line", "page", "pixel"];
    setAutoMode(order[(order.indexOf(autoMode()) + 1) % order.length]);
  };
  const abExit = $("abexit");
  if (abExit) abExit.onclick = () => setAuto(false);



  /* ------------------------------ flashcards -------------------------- */
  let deck = [], idx = 0;

  function cards() {
    return st.cards || [];
  }

  // Bulk selection for the side panel: tick cards or words, then delete them
  // in one go. The sets stay in memory for this visit and are pruned when
  // their item is gone.
  const selCards = new Set(), selVocab = new Set();
  function paintBulk(kind) {
    const ids = (kind === "card" ? cards() : vocab()).map((x) => x.id);
    const sel = kind === "card" ? selCards : selVocab;
    [...sel].forEach((id) => { if (!ids.includes(id)) sel.delete(id); });
    const bar = $(kind + "Bulk");
    const del = $(kind + "DelSel");
    const all = $(kind + "SelAll");
    const cnt = $(kind + "SelCount");
    if (bar) bar.hidden = !ids.length;
    if (del) del.disabled = !sel.size;
    if (cnt) cnt.textContent = sel.size ? sel.size + " selected" : "";
    if (all) {
      all.checked = ids.length > 0 && ids.every((id) => sel.has(id));
      all.indeterminate = sel.size > 0 && !all.checked;
    }
  }
  async function bulkDelete(kind) {
    const sel = kind === "card" ? selCards : selVocab;
    if (!sel.size) return;
    const noun = kind === "card" ? "card" : "word";
    if (!confirm("Delete " + sel.size + " " + noun + (sel.size === 1 ? "" : "s") +
        "? This cannot be undone.")) return;
    const ids = [...sel];
    let done = 0;
    try {
      for (const id of ids) {
        const data = await api("/api/reader/" + kind,
          { key: KEY, op: "delete", id: id });
        st = data.state; renderProgressMarks();
        done++;
      }
    } catch (err) { toast(err.message); }
    sel.clear();
    renderMarks();
    if (done) toast(done + " " + noun + (done === 1 ? "" : "s") + " deleted");
  }
  function selectAllBulk(kind, on) {
    const ids = (kind === "card" ? cards() : vocab()).map((x) => x.id);
    const sel = kind === "card" ? selCards : selVocab;
    sel.clear();
    if (on) ids.forEach((id) => sel.add(id));
    const box = $(kind === "card" ? "cardlist" : "vocablist");
    if (box) box.querySelectorAll("[data-bulksel]").forEach((c) => { c.checked = on; });
    paintBulk(kind);
  }

  // Answers in the side panel lists (flashcards, vocabulary, master list)
  // can be folded per card, or all at once from the heading button. The
  // state lives in memory for this page, keyed by kind and card id; a new
  // card starts with its answer hidden.
  const ansOpen = { card: {}, vocab: {}, master: {} };

  function ansShown(kind, id) { return ansOpen[kind][id] === true; }

  function ansCaret(kind, id) {
    const on = ansShown(kind, id);
    const label = on ? "Hide answer" : "Show answer";
    return `<button class="ansbtn" type="button" data-anstoggle="${kind}:${esc(id)}"` +
      ` aria-expanded="${on}" title="${label}" aria-label="${label}">` +
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`;
  }

  function ansHiddenAttr(kind, id) { return ansShown(kind, id) ? "" : " hidden"; }

  function setAnsBtn(btn, on) {
    const label = on ? "Hide answer" : "Show answer";
    btn.setAttribute("aria-expanded", String(on));
    btn.title = label;
    btn.setAttribute("aria-label", label);
    const card = btn.closest(".markcard");
    const body = card && card.querySelector(".n");
    if (body) body.hidden = !on;
  }

  function setAnsAllLabel(kind) {
    const btns = [...document.querySelectorAll(`[data-anstoggle^="${kind}:"]`)];
    const all = btns.length > 0 && btns.every((b) => b.getAttribute("aria-expanded") === "true");
    const g = document.querySelector(`[data-ansall="${kind}"]`);
    if (!g) return;
    const tip = all ? "Hide all answers in this list" : "Show all answers in this list";
    g.title = tip;
    g.setAttribute("aria-label", tip);
    g.setAttribute("aria-pressed", String(all));
  }

  function toggleAnswer(btn) {
    const raw = btn.dataset.anstoggle || "";
    const i = raw.indexOf(":");
    if (i < 0) return;
    const kind = raw.slice(0, i), id = raw.slice(i + 1);
    const on = btn.getAttribute("aria-expanded") !== "true";
    if (!ansOpen[kind]) ansOpen[kind] = {};
    ansOpen[kind][id] = on;
    setAnsBtn(btn, on);
    setAnsAllLabel(kind);
  }

  function toggleAllAnswers(kind) {
    const btns = [...document.querySelectorAll(`[data-anstoggle^="${kind}:"]`)];
    if (!btns.length) return;
    const all = btns.every((b) => b.getAttribute("aria-expanded") === "true");
    const on = !all;
    if (!ansOpen[kind]) ansOpen[kind] = {};
    btns.forEach((b) => {
      const raw = b.dataset.anstoggle || "";
      const i = raw.indexOf(":");
      if (i < 0) return;
      ansOpen[kind][raw.slice(i + 1)] = on;
      setAnsBtn(b, on);
    });
    setAnsAllLabel(kind);
  }

  function renderCards() {
    const list = cards();
    $("cardcount").textContent = list.length ? "(" + list.length + ")" : "";
    $("studybtn").disabled = !list.length;
    $("cardlist").innerHTML = list.length
      ? list.map((c) => `<div class="markcard">
          <input type="checkbox" class="bulkchk" data-bulksel="card" data-id="${esc(c.id)}"${selCards.has(c.id) ? " checked" : ""} aria-label="Select this card">
          <div class="qrow">${ansCaret("card", c.id)}<div class="q">${esc(c.front)}</div></div>
          <div class="n"${ansHiddenAttr("card", c.id)}>${c.back ? esc(c.back) : "<em>No answer yet</em>"}</div>
          <div class="foot">
            <button data-cardq="${esc(c.id)}" title="Change the question">Question</button>
            <button data-card="${esc(c.id)}" title="Edit the answer">Answer</button>
            <button class="rm" data-rmcard="${esc(c.id)}" title="Delete this card">Delete</button>
          </div>
        </div>`).join("")
      : '<div class="noteempty">Select a passage, press Card, then write the question for the front.</div>';
    paintBulk("card");
    setAnsAllLabel("card");
  }

  // A card made from a selection asks which side the words take. The
  // selected text is the answer by default: a passage is usually what the
  // card should teach, and the reader writes the question in the box.
  function askCardSide(quote) {
    return new Promise((resolve) => {
      const modal = $("modal");
      const modes = $("cmodes");
      $("mtitle").textContent = "New flashcard";
      const mchap = $("mchap");
      if (mchap) mchap.hidden = true;
      const sub = $("msub");
      sub.textContent = quote;
      sub.style.display = "block";
      const ta = $("mtext");
      ta.value = "";
      const side = () => modes.querySelector("input:checked").value;
      const setSide = () => {
        ta.placeholder = side() === "back"
          ? "Write the question for the front"
          : "Write the answer for the back";
      };
      modes.querySelector('input[value="back"]').checked = true;
      modes.hidden = false;
      modes.onchange = setSide;
      setSide();
      modal.classList.add("on");
      setTimeout(() => ta.focus(), 30);
      const done = (val) => {
        modal.classList.remove("on");
        modes.hidden = true;
        modes.onchange = null;
        $("msave").onclick = null;
        $("mcancel").onclick = null;
        modal.onclick = null;
        document.removeEventListener("keydown", onKey);
        resolve(val);
      };
      const onKey = (e) => {
        if (e.key === "Escape") { e.preventDefault(); done(null); }
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          done({ text: ta.value, side: side() });
        }
      };
      $("msave").onclick = () => done({ text: ta.value, side: side() });
      $("mcancel").onclick = () => done(null);
      modal.onclick = (e) => { if (e.target === modal) done(null); };
      document.addEventListener("keydown", onKey);
    });
  }

  async function saveCard(front, back) {
    try {
      const data = await api("/api/reader/card", { key: KEY, op: "add", card: {
        front: front, back: back, chapter: cur, chapter_title: currentTitle() } });
      st = data.state; renderProgressMarks();
      renderMarks();
      toast("Card added.");
    } catch (err) { toast(err.message); }
  }

  async function makeCard(quoteText) {
    const quote = String(quoteText || "").replace(/\s+/g, " ").trim();
    if (!quote) {
      const asked = await askNote("New flashcard", "",
        "The front — a passage, term or question", "What should the card ask?");
      if (asked === null) return;
      const front = asked.replace(/\s+/g, " ").trim();
      if (!front) { toast("A card needs a front."); return; }
      const back = await askNote("Card answer", "", front.slice(0, 160),
        "What should the back say?");
      if (back === null) return;
      await saveCard(front, back.trim());
      return;
    }
    const picked = await askCardSide(quote);
    if (!picked) return;
    const other = String(picked.text || "").trim();
    if (!other) {
      toast(picked.side === "back" ? "A card needs a question." : "A card needs an answer.");
      return;
    }
    await saveCard(picked.side === "back" ? other : quote,
      picked.side === "back" ? quote : other);
  }

  async function editCardFront(id) {
    const card = cards().find((c) => c.id === id);
    if (!card) return;
    const front = await askNote("Card question", card.front, currentTitle(),
      "What should this card ask?");
    if (front === null || !front.trim()) return;
    try {
      const data = await api("/api/reader/card",
        { key: KEY, op: "update", id: id, patch: { front: front.trim() } });
      st = data.state; renderProgressMarks();
      renderMarks();
    } catch (err) { toast(err.message); }
  }

  async function editCard(id) {
    const card = cards().find((c) => c.id === id);
    if (!card) return;
    const back = await askNote("Card answer", card.back || "", card.front.slice(0, 160),
      "What should the back say?");
    if (back === null) return;
    try {
      const data = await api("/api/reader/card",
        { key: KEY, op: "update", id: id, patch: { back: back.trim() } });
      st = data.state; renderProgressMarks();
      renderMarks();
    } catch (err) { toast(err.message); }
  }

  async function removeCard(id) {
    const gone = cards().find((c) => c.id === id);
    try {
      const data = await api("/api/reader/card", { key: KEY, op: "delete", id: id });
      st = data.state; renderProgressMarks();
      renderMarks();
      if (gone) toastUndo("Card deleted.", "Undo", () => restoreCard(gone));
      else toast("Card deleted.");
    } catch (err) { toast(err.message); }
  }

  async function restoreCard(card) {
    try {
      const data = await api("/api/reader/card",
        { key: KEY, op: "add", card: card });
      st = data.state; renderProgressMarks();
      renderMarks();
      toast("Card is back.");
    } catch (err) { toast(err.message); }
  }

  let cardReviewMode = false;
  function openStudy() {
    cardReviewMode = false;
    deck = cards().slice();
    if (!deck.length) { toast("Make a card first, then study it."); return; }
    idx = 0;
    placeCardSet("study", "scard");
    $("study").classList.add("on");
    const g = $("scardgrade"); if (g) g.style.display = "none";
    showCard();
  }
  function openCardReview() {
    const today = new Date().toISOString().slice(0, 10);
    const due = cards().filter((c) => !c.due || c.due <= today);
    if (!cards().length) { toast("Make a card first, then review it."); return; }
    if (!due.length) { toast("No cards due right now."); return; }
    cardReviewMode = true;
    deck = due.slice();
    idx = 0;
    placeCardSet("study", "scard");
    $("study").classList.add("on");
    const g = $("scardgrade"); if (g) g.style.display = "flex";
    showCard();
  }
  async function gradeCard(grade) {
    const c = deck[idx];
    if (!c) return;
    try {
      const data = await api("/api/reader/card",
        { key: KEY, op: "review", id: c.id, grade: grade });
      st = data.state; renderProgressMarks();
      renderMarks();
    } catch (err) { toast(err.message); return; }
    deck.splice(idx, 1);
    if (!deck.length) {
      toast("All due cards reviewed.");
      $("study").classList.remove("on");
      return;
    }
    if (idx >= deck.length) idx = 0;
    showCard();
  }

  function showCard() {
    const c = deck[idx] || { front: "", back: "" };
    $("sfront").textContent = c.front;
    $("sback").textContent = c.back || "No answer yet — press Edit answer in the Cards tab.";
    $("scount").textContent = deck.length ? (idx + 1) + " / " + deck.length : "";
    $("scard").classList.remove("flipped");
    applyCardStyle();
  }

  function flipCard() { $("scard").classList.toggle("flipped"); }

  const CARD_THEMES = [
    ["classic", "Classic"], ["dark", "Dark"], ["ocean", "Ocean"],
    ["sunset", "Sunset"], ["forest", "Forest"], ["amber", "Amber"],
    ["rose", "Rose"],
  ];
  const CARD_FONTS = [
    ["serif", "Serif (Georgia)", "Georgia, 'Times New Roman', serif"],
    ["sans", "Sans (system)", "system-ui, -apple-system, 'Segoe UI', sans-serif"],
    ["literata", "Literata", "Literata, Georgia, serif"],
    ["merriweather", "Merriweather", "Merriweather, Georgia, serif"],
    ["source", "Source Serif", "'Source Serif 4', Georgia, serif"],
    ["mono", "Mono", "'JetBrains Mono', 'Courier New', monospace"],
    ["poppins", "Poppins", "Poppins, system-ui, sans-serif"],
  ];
  function cardPick(v, list, def) {
    return list.some((x) => x[0] === v) ? v : def;
  }
  function cardTheme() { return cardPick(prefs().cardTheme, CARD_THEMES, "classic"); }
  function cardFontQ() { return cardPick(prefs().cardFontQ, CARD_FONTS, "serif"); }
  function cardFontA() { return cardPick(prefs().cardFontA, CARD_FONTS, "sans"); }
  function fontStackCard(id, fallback) {
    const hit = CARD_FONTS.find((f) => f[0] === id);
    return hit ? hit[2] : fallback;
  }
  function applyCardStyle() {
    const theme = cardTheme();
    const fq = fontStackCard(cardFontQ(), "var(--serif)");
    const fa = fontStackCard(cardFontA(), "var(--ui)");
    ["scard", "vcard"].forEach((id) => {
      const card = $(id);
      if (!card) return;
      card.dataset.cardtheme = theme;
      card.style.setProperty("--card-font-q", fq);
      card.style.setProperty("--card-font-a", fa);
    });
    [["cardtheme", theme], ["cardfontq", cardFontQ()], ["cardfonta", cardFontA()]]
      .forEach(([id, val]) => {
        const sel = $(id);
        if (sel && document.activeElement !== sel) sel.value = val;
      });
  }
  function buildCardSet() {
    const fill = (id, list) => {
      const sel = $(id);
      if (!sel) return null;
      if (!sel.options.length) {
        list.forEach(([v, t]) => sel.add(new Option(t, v)));
      }
      return sel;
    };
    const onPick = (id, key) => {
      const sel = $(id);
      if (sel) sel.onchange = () => {
        const q = prefs(); q[key] = sel.value; savePrefs(q); applyCardStyle();
      };
    };
    fill("cardtheme", CARD_THEMES);
    fill("cardfontq", CARD_FONTS);
    fill("cardfonta", CARD_FONTS);
    onPick("cardtheme", "cardTheme");
    onPick("cardfontq", "cardFontQ");
    onPick("cardfonta", "cardFontA");
    applyCardStyle();
  }
  // One set of theme and font controls serves both study screens. The row is
  // moved into whichever overlay opens.
  function placeCardSet(overlayId, cardId) {
    const set = $("cardset"), sheet = $(overlayId).querySelector(".sheet");
    if (set && sheet && set.parentNode !== sheet) sheet.insertBefore(set, $(cardId));
    buildCardSet();
  }

  function studyStep(d) {
    if (!deck.length) return;
    idx = (idx + d + deck.length) % deck.length;
    showCard();
  }

  /* ------------------------------ vocabulary ------------------------- */
  // Words worth keeping. Its own list, its own tab and its own review: a
  // vocabulary card asks "what does this word mean" - a flashcard asks about a
  // passage from the book. Keeping them apart is the point.
  let vdeck = [], vidx = 0, vstudyMaster = false;
  let vocabSpeechOn = false;

  function stopVocabSpeech() {
    if (!vocabSpeechOn) return;
    vocabSpeechOn = false;
    if (speaking) stopSpeak();
  }

  function listenVocab() {
    const v = vdeck[vidx];
    const word = v && String(v.word || "").trim();
    if (!word) return;
    if (vocabSpeechOn && speaking) { stopVocabSpeech(); return; }
    stopVocabSpeech();
    vocabSpeechOn = true;
    speakText(word, () => { vocabSpeechOn = false; stopSpeak(); });
    if (!speaking) vocabSpeechOn = false;
  }

  function vocab() { return st.vocab || []; }

  // The master list is fetched once on open so the book's list knows which
  // words it already holds. null means "not loaded yet" (or offline): then
  // every word keeps its + Master button.
  let masterKeys = null;

  function vocabKey(v) {
    return String(v.word || "").toLowerCase() + "|" +
      (v.kind || "definition") + "|" + (v.lang || "");
  }

  function setMasterKeys(list) {
    masterKeys = new Set((Array.isArray(list) ? list : [])
      .filter((v) => v && v.word).map(vocabKey));
  }

  function langName(code) {
    const hit = LANGS.find((l) => l[0] === code);
    return hit ? hit[1] : (code || "");
  }

  function renderVocab() {
    const list = vocab();
    $("vocabcount").textContent = list.length ? "(" + list.length + ")" : "";
    // The pane heading shows this book's count, like the master heading does.
    const headCount = $("vocabheadcount");
    if (headCount) headCount.textContent = list.length ? "(" + list.length + ")" : "";
    $("vstudybtn").disabled = !list.length;
    // Newest first: the word just saved is the one at the top.
    $("vocablist").innerHTML = list.length
      ? list.slice().reverse().map((v) => `<div class="markcard">
          <input type="checkbox" class="bulkchk" data-bulksel="vocab" data-id="${esc(v.id)}"${selVocab.has(v.id) ? " checked" : ""} aria-label="Select this word">
          <div class="qrow">${ansCaret("vocab", v.id)}<div class="q">${esc(v.word)}${v.pos ? " · " + esc(v.pos) : ""}</div></div>
          <div class="n"${ansHiddenAttr("vocab", v.id)}>${esc(v.meaning)}${v.sentence ? `<div class="ctx">“${esc(v.sentence)}”</div>` : ""}</div>
          <div class="foot">
            <span class="kind">${v.kind === "translation"
              ? "translation" + (v.lang ? " · " + esc(langName(v.lang)) : "")
              : "definition"}</span>
            <span class="acts">
              ${masterKeys && masterKeys.has(vocabKey(v)) ? "" : `<button class="add" data-tomaster="${esc(v.id)}" title="Copy this word into the master list">+ Master</button>`}
              <button class="rm" data-rmvocab="${esc(v.id)}" title="Delete this word">Delete</button>
            </span>
          </div>
        </div>`).join("")
      : '<div class="noteempty">Double-click a word in the book, then press “+ Vocabulary” in its definition. Or translate a selection and save that.</div>';
    document.querySelectorAll("[data-vocab]").forEach((a) => {
      a.href = "/api/reader/export?key=" + ENC + "&fmt=" + a.dataset.vocab;
    });
    document.querySelectorAll("[data-mastervocab]").forEach((a) => {
      a.href = "/api/reader/export-master?fmt=" + a.dataset.mastervocab;
    });
    paintBulk("vocab");
    setAnsAllLabel("vocab");
  }

  function renderMasterVocab(list) {
    const arr = Array.isArray(list) ? list : [];
    setMasterKeys(arr);
    renderVocab();
    const el = $("mastervocabcount");
    if (el) el.textContent = arr.length ? "(" + arr.length + ")" : "";
    const mbtn = $("mvstudybtn");
    if (mbtn) mbtn.disabled = !arr.length;
    const box = $("mastervocablist");
    if (!box) return;
    box.innerHTML = arr.length
      ? arr.slice().reverse().map((v) => `<div class="markcard">
          <div class="qrow">${ansCaret("master", v.id)}<div class="q">${esc(v.word)}${v.pos ? " · " + esc(v.pos) : ""}</div></div>
          <div class="n"${ansHiddenAttr("master", v.id)}>${esc(v.meaning)}${v.sentence ? `<div class="ctx">“${esc(v.sentence)}”</div>` : ""}</div>
          <div class="foot">
            <span class="kind">${v.kind === "translation"
              ? "translation" + (v.lang ? " · " + esc(langName(v.lang)) : "")
              : "definition"}${v.book ? " · " + esc(v.book) : ""}</span>
            <button class="rm" data-rmmastervocab="${esc(v.id)}" title="Delete this word">Delete</button>
          </div>
        </div>`).join("")
      : '<div class="noteempty">Words saved from any book collect here.</div>';
    box.querySelectorAll("[data-rmmastervocab]").forEach((b) => {
      b.onclick = () => removeMasterVocab(b.dataset.rmmastervocab);
    });
    setAnsAllLabel("master");
  }

  let vocabOpen = false;

  // The book's own words start folded, like the master drawer; the caret
  // opens them when the reader asks.
  function toggleVocab() {
    vocabOpen = !vocabOpen;
    $("vocabwrap").hidden = !vocabOpen;
    const btn = $("vocabtoggle");
    btn.setAttribute("aria-expanded", String(vocabOpen));
    btn.title = vocabOpen ? "Hide this book's vocabulary" : "Show this book's vocabulary";
  }

  let masterLoaded = false, masterOpen = false;

  // The master list is only fetched the first time it is opened.
  function toggleMaster() {
    masterOpen = !masterOpen;
    $("masterwrap").hidden = !masterOpen;
    $("mastertoggle").setAttribute("aria-expanded", String(masterOpen));
    if (masterOpen && !masterLoaded) {
      masterLoaded = true;
      loadMasterVocab();
    }
  }

  async function loadMasterVocab() {
    try {
      const data = await fetch("/api/reader/master-vocab").then((r) => r.json());
      renderMasterVocab(data.vocab || []);
    } catch (e) {}
  }

  // Copying, not moving: the book keeps its word either way.
  async function copyToMaster(id) {
    try {
      const data = await api("/api/reader/master-vocab", { op: "from-book",
        key: KEY, id: id,
        book: (typeof M !== "undefined" && M && M.title) ? M.title : "" });
      masterLoaded = true;
      renderMasterVocab(data.vocab || []);
      const copied = data.copied || {};
      toast(copied.added ? "Copied to the master list."
        : "Already in the master list.");
    } catch (err) { toast(err.message); }
  }

  async function copyAllToMaster() {
    if (!vocab().length) { toast("This book has no words yet."); return; }
    try {
      const data = await api("/api/reader/master-vocab", { op: "from-book",
        key: KEY,
        book: (typeof M !== "undefined" && M && M.title) ? M.title : "" });
      masterLoaded = true;
      renderMasterVocab(data.vocab || []);
      const copied = data.copied || {};
      toast(copied.added
        ? copied.added + " word" + (copied.added === 1 ? "" : "s") +
          " copied to the master list."
        : "Every word is already in the master list.");
    } catch (err) { toast(err.message); }
  }

  async function removeMasterVocab(id) {
    try {
      const data = await api("/api/reader/master-vocab",
        { op: "delete", id: id });
      renderMasterVocab(data.vocab || []);
      toast("Word removed from master list.");
    } catch (err) { toast(err.message); }
  }

  async function saveVocab(card) {
    const word = String(card.word || "").replace(/\s+/g, " ").trim();
    const meaning = String(card.meaning || "").trim();
    if (!word || !meaning) { toast("Nothing to save."); return; }
    try {
      const data = await api("/api/reader/vocab", { key: KEY, op: "add", card: {
        word: word, meaning: meaning, kind: card.kind || "definition",
        lang: card.lang || "", pos: card.pos || "",
        phonetic: card.phonetic || "",
        sentence: String(card.sentence || "").slice(0, 600),
        book: (typeof M !== "undefined" && M && M.title) ? M.title : "",
        chapter: cur, chapter_title: currentTitle() } });
      st = data.state; renderProgressMarks();
      renderMarks();
      toast(data.card && data.card.duplicate
        ? "Already in Vocabulary - meaning updated."
        : "Saved to Vocabulary.");
    } catch (err) { toast(err.message); }
  }

  async function newVocab() {
    const word = await askNote("New word", "", "Vocabulary", "The word or phrase");
    if (word === null || !word.trim()) return;
    const meaning = await askNote("Meaning", "", word.trim().slice(0, 160),
      "What does it mean?");
    if (meaning === null) return;
    saveVocab({ word: word, meaning: meaning, kind: "definition" });
  }

  async function removeVocab(id) {
    const gone = vocab().find((v) => v.id === id);
    try {
      const data = await api("/api/reader/vocab",
        { key: KEY, op: "delete", id: id });
      st = data.state; renderProgressMarks();
      renderMarks();
      if (gone) toastUndo("Word removed.", "Undo", () => restoreVocab(gone));
      else toast("Word removed.");
    } catch (err) { toast(err.message); }
  }

  async function restoreVocab(word) {
    try {
      const data = await api("/api/reader/vocab",
        { key: KEY, op: "add", card: word });
      st = data.state; renderProgressMarks();
      renderMarks();
      toast("Word is back.");
    } catch (err) { toast(err.message); }
  }

  function openVocabStudy() {
    const today = new Date().toISOString().slice(0, 10);
    const due = vocab().filter((v) => !v.due || v.due <= today);
    if (!vocab().length) { toast("Save a word first, then review it."); return; }
    if (!due.length) { toast("No words due right now."); return; }
    vdeck = due.slice();
    vstudyMaster = false;
    vidx = 0;
    placeCardSet("vstudy", "vcard");
    $("vstudy").classList.add("on");
    $("vtitle").textContent = "Vocabulary · this book";
    showVocabCard();
  }

  // The master list holds the words saved from every book, so it gets its own
  // review: a word learnt in one book can be revised while reading another.
  async function openMasterVocabStudy() {
    try {
      const data = await fetch("/api/reader/master-vocab").then((r) => r.json());
      const list = Array.isArray(data.vocab) ? data.vocab : [];
      if (!list.length) { toast("Words saved from any book collect here."); return; }
      const today = new Date().toISOString().slice(0, 10);
      const due = list.filter((v) => !v.due || v.due <= today);
      if (!due.length) { toast("No words due right now."); return; }
      vdeck = due.slice();
      vstudyMaster = true;
      vidx = 0;
      placeCardSet("vstudy", "vcard");
      $("vstudy").classList.add("on");
      $("vtitle").textContent = "Vocabulary · all books";
      showVocabCard();
    } catch (e) { toast("Could not load the master list."); }
  }

  function showVocabCard() {
    stopVocabSpeech();
    const v = vdeck[vidx] || { word: "", meaning: "" };
    $("vfront").textContent = v.word;
    $("vback").textContent = v.meaning;
    $("vcount").textContent = vdeck.length ? (vidx + 1) + " / " + vdeck.length : "";
    $("vcard").classList.remove("flipped");
    applyCardStyle();
  }

  function flipVocab() { $("vcard").classList.toggle("flipped"); }

  function vocabStep(d) {
    if (!vdeck.length) return;
    vidx = (vidx + d + vdeck.length) % vdeck.length;
    showVocabCard();
  }

  async function gradeVocab(grade) {
    const v = vdeck[vidx];
    if (!v) return;
    try {
      if (vstudyMaster) {
        const res = await fetch("/api/reader/master-vocab", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ op: "review", id: v.id, grade: grade })
        });
        let data = {};
        try { data = await res.json(); } catch (e) {}
        if (!res.ok) throw new Error(data.error || ("request failed (" + res.status + ")"));
        if (Array.isArray(data.vocab)) renderMasterVocab(data.vocab);
      } else {
        const data = await api("/api/reader/vocab",
          { key: KEY, op: "review", id: v.id, grade: grade });
        st = data.state; renderProgressMarks();
        renderMarks();
      }
    } catch (err) { toast(err.message); return; }
    vdeck.splice(vidx, 1);
    if (!vdeck.length) {
      toast("All due words reviewed.");
      stopVocabSpeech();
      $("vstudy").classList.remove("on");
      return;
    }
    if (vidx >= vdeck.length) vidx = 0;
    showVocabCard();
  }

  /* ------------------------------ quotes ----------------------------- */
  // "Best things said in the book": passages worth keeping, with an optional
  // speaker line. The master list copies quotes from any book, like the
  // master vocabulary list.
  let quoteEditing = null;
  let masterQuotesLoaded = false, masterQuotesOpen = false;

  function quotesList() { return (st && st.quotes) || []; }

  function openQuoteDialog(q) {
    const dlg = $("quotedlg");
    if (!dlg) return;
    quoteEditing = q && q.id ? q.id : null;
    $("qtitle").textContent = quoteEditing ? "Edit quote" : "Keep a quote";
    $("qsub").textContent = currentTitle() || "";
    $("qtext").value = (q && q.text) || "";
    $("qspeaker").value = (q && q.speaker) || "";
    $("qnote").value = (q && q.note) || "";
    dlg.classList.add("on");
    setTimeout(() => $("qtext").focus(), 30);
  }

  function closeQuoteDialog() {
    const dlg = $("quotedlg");
    if (dlg) dlg.classList.remove("on");
    quoteEditing = null;
  }

  async function saveQuoteDialog() {
    const text = $("qtext").value.replace(/[ \t]+/g, " ").trim();
    if (!text) { toast("Write or select some words first."); return; }
    const editing = quoteEditing;
    const body = {
      key: KEY, op: editing ? "update" : "add", id: editing || undefined,
      quote: {
        id: editing || "", text: text,
        speaker: $("qspeaker").value.trim(),
        note: $("qnote").value.trim(),
        chapter: cur, chapter_title: currentTitle(),
        book: (typeof M !== "undefined" && M && M.title) ? M.title : "",
      },
    };
    try {
      const data = await api("/api/reader/quote", body);
      st = data.state; renderProgressMarks();
      closeQuoteDialog();
      renderMarks();
      document.querySelector('[data-tab="quotes"]').click();
      toast(editing ? "Quote updated."
        : (data.quote && data.quote.duplicate ? "Already kept - quote updated." : "Quote kept."));
    } catch (err) { toast(err.message); }
  }

  function renderQuotes() {
    const list = $("quotelist");
    if (!list) return;
    const rows = quotesList();
    const count = $("quotecount");
    if (count) count.textContent = rows.length ? "(" + rows.length + ")" : "";
    list.innerHTML = rows.length
      ? rows.slice().reverse().map((q) => `<div class="markcard quote-card">
          <div class="q">${esc(q.text)}</div>
          ${q.speaker ? `<div class="who">— ${esc(q.speaker)}</div>` : ""}
          ${q.note ? `<div class="n">${esc(q.note)}</div>` : ""}
          <div class="foot">
            <span class="kind">${esc(q.chapter_title || ("Chapter " + q.chapter))}</span>
            <span class="acts">
              <button class="add" data-tomasterquote="${esc(q.id)}" title="Copy this quote into the master list">+ Master</button>
              <button class="rm" data-editquote="${esc(q.id)}" title="Edit this quote">Edit</button>
              <button class="rm" data-rmquote="${esc(q.id)}" title="Delete this quote">Delete</button>
            </span>
          </div>
        </div>`).join("")
      : '<div class="noteempty">Select text in the book and press the quote button in the selection bar to keep the best lines here.</div>';
    document.querySelectorAll("[data-quotes]").forEach((a) => {
      a.href = "/api/reader/export?key=" + ENC + "&fmt=" + a.dataset.quotes;
    });
    document.querySelectorAll("[data-masterquote]").forEach((a) => {
      a.href = "/api/reader/export-master?fmt=" + a.dataset.masterquote;
    });
  }

  function renderMasterQuotes(list) {
    const arr = Array.isArray(list) ? list : [];
    const el = $("masterquotecount");
    if (el) el.textContent = arr.length ? "(" + arr.length + ")" : "";
    const box = $("masterquotelist");
    if (!box) return;
    box.innerHTML = arr.length
      ? arr.slice().reverse().map((q) => {
          const place = [q.book || "", q.chapter_title || ("Chapter " + q.chapter)]
            .filter(Boolean).join(" · ");
          return `<div class="markcard quote-card">
          <div class="q">${esc(q.text)}</div>
          ${q.speaker ? `<div class="who">— ${esc(q.speaker)}</div>` : ""}
          ${q.note ? `<div class="n">${esc(q.note)}</div>` : ""}
          <div class="foot">
            <span class="kind">${esc(place)}</span>
            <button class="rm" data-rmmasterquote="${esc(q.id)}" title="Delete this quote">Delete</button>
          </div>
        </div>`;
        }).join("")
      : '<div class="noteempty">Quotes copied from any book collect here.</div>';
    box.querySelectorAll("[data-rmmasterquote]").forEach((b) => {
      b.onclick = () => removeMasterQuote(b.dataset.rmmasterquote);
    });
  }

  function toggleMasterQuotes() {
    masterQuotesOpen = !masterQuotesOpen;
    $("masterquotewrap").hidden = !masterQuotesOpen;
    $("masterquotetoggle").setAttribute("aria-expanded", String(masterQuotesOpen));
    if (masterQuotesOpen && !masterQuotesLoaded) {
      masterQuotesLoaded = true;
      loadMasterQuotes();
    }
  }

  async function loadMasterQuotes() {
    try {
      const data = await fetch("/api/reader/master-quotes").then((r) => r.json());
      renderMasterQuotes(data.quotes || []);
    } catch (e) {}
  }

  async function copyQuoteToMaster(id) {
    try {
      const data = await api("/api/reader/master-quote", { op: "from-book",
        key: KEY, id: id,
        book: (typeof M !== "undefined" && M && M.title) ? M.title : "" });
      masterQuotesLoaded = true;
      renderMasterQuotes(data.quotes || []);
      const copied = data.copied || {};
      toast(copied.added ? "Copied to the master list."
        : "Already in the master list.");
    } catch (err) { toast(err.message); }
  }

  async function copyAllQuotesToMaster() {
    if (!quotesList().length) { toast("This book has no quotes yet."); return; }
    try {
      const data = await api("/api/reader/master-quote", { op: "from-book",
        key: KEY,
        book: (typeof M !== "undefined" && M && M.title) ? M.title : "" });
      masterQuotesLoaded = true;
      renderMasterQuotes(data.quotes || []);
      const copied = data.copied || {};
      toast(copied.added
        ? copied.added + " quote" + (copied.added === 1 ? "" : "s") +
          " copied to the master list."
        : "Every quote is already in the master list.");
    } catch (err) { toast(err.message); }
  }

  async function removeQuote(id) {
    try {
      const data = await api("/api/reader/quote", { key: KEY, op: "delete", id: id });
      st = data.state; renderProgressMarks();
      renderMarks();
      toast("Quote removed.");
    } catch (err) { toast(err.message); }
  }

  async function removeMasterQuote(id) {
    try {
      const data = await api("/api/reader/master-quote", { op: "delete", id: id });
      renderMasterQuotes(data.quotes || []);
      toast("Quote removed from master list.");
    } catch (err) { toast(err.message); }
  }

  /* ------------------------------ zettels --------------------------- */
  // Zettelkasten: atomic notes kept across all books. Each has an id, a
  // title, a body, tags and links to other zettels; backlinks are computed.
  let zettelEditing = null;

  async function loadZettels() {
    try {
      const data = await fetch("/api/reader/zettels").then((r) => r.json());
      return data.zettels || [];
    } catch (e) { return []; }
  }

  let zettelsCache = [];
  async function refreshZettels() {
    zettelsCache = await loadZettels();
    renderZettels();
  }
  // --- Mind map (Tony Buzan style, saved on the server with the book) ---
  const MM_W = 620, MM_H = 460;
  // 34 crayon / sketchpen shades. The first eight are the old branch colours.
  const MM_COLORS = [
    "#d6453d", "#e07b1f", "#3d8f4a", "#2f6fb5", "#7a4fc4", "#1e8f8f", "#b03a78", "#6b7a1f",
    "#e53935", "#fbc02d", "#8e24aa", "#00acc1", "#43a047", "#fb8c00", "#6d4c41", "#546e7a",
    "#ec407a", "#26a69a", "#7cb342", "#5e35b1", "#ff7043", "#ad1457", "#00897b", "#fdd835",
    "#a1887f", "#3949ab", "#ffb300", "#c0ca33", "#455a64", "#d81b60", "#039be5", "#ffa726",
    "#8d6e63", "#000000",
  ];
  // Templates use Buzan's Basic Ordering Ideas: 5-7 main branches around a
  // central topic, one keyword per branch, then sub-branches.
  const MM_TEMPLATES = [
    { id: "book", name: "Book overview", branches: [
      { label: "CHARACTERS", children: ["Main", "Others"] },
      { label: "THEMES", children: ["Main idea", "Symbols"] },
      { label: "PLOT", children: ["Start", "Turn", "End"] },
      { label: "IDEAS", children: [] },
      { label: "QUESTIONS", children: [] },
      { label: "QUOTES", children: [] },
    ] },
    { id: "chapter", name: "Chapter map", branches: [
      { label: "KEY IDEAS", children: [] },
      { label: "PEOPLE", children: [] },
      { label: "EVENTS", children: [] },
      { label: "EVIDENCE", children: [] },
      { label: "LINKS", children: [] },
      { label: "QUESTIONS", children: [] },
    ] },
    { id: "character", name: "Character study", branches: [
      { label: "TRAITS", children: [] },
      { label: "ACTIONS", children: [] },
      { label: "RELATIONSHIPS", children: [] },
      { label: "MOTIVES", children: [] },
      { label: "CHANGE", children: [] },
      { label: "QUOTES", children: [] },
    ] },
    { id: "theme", name: "Theme study", branches: [
      { label: "MEANING", children: [] },
      { label: "EXAMPLES", children: [] },
      { label: "EVIDENCE", children: [] },
      { label: "OPPOSITES", children: [] },
      { label: "LINKS", children: [] },
      { label: "QUESTIONS", children: [] },
    ] },
    { id: "problem", name: "Problem solving", branches: [
      { label: "FACTS", children: [] },
      { label: "IDEAS", children: [] },
      { label: "PROS", children: [] },
      { label: "CONS", children: [] },
      { label: "SOLUTIONS", children: [] },
      { label: "NEXT STEPS", children: [] },
    ] },
    { id: "event", name: "5W1H (event)", branches: [
      { label: "WHO", children: [] },
      { label: "WHAT", children: [] },
      { label: "WHEN", children: [] },
      { label: "WHERE", children: [] },
      { label: "WHY", children: [] },
      { label: "HOW", children: [] },
    ] },
    { id: "concept", name: "Word or concept", branches: [
      { label: "MEANING", children: [] },
      { label: "EXAMPLES", children: [] },
      { label: "SYNONYMS", children: [] },
      { label: "CONTRASTS", children: [] },
      { label: "MEMORY HOOK", children: [] },
      { label: "QUESTIONS", children: [] },
    ] },
    { id: "blank", name: "Blank map (centre only)", branches: [] },
  ];
  let mindMap = { nodes: [], template: "", title: "", updated: "" };
  let mindSel = "";
  let mindSaveTimer = 0;
  let mindSaveSeq = 0;
  let mindSavePending = Promise.resolve();

  function mindScope() {
    const sel = $("mindmapscope");
    return sel && sel.value === "chapter" ? "c" + cur : "book";
  }
  function mindScopeTitle() {
    const bookTitle = (typeof M !== "undefined" && M && M.title) ? String(M.title) : "";
    if (mindScope() === "book") return bookTitle.slice(0, 200);
    const chapTitle = (typeof currentTitle === "function" && currentTitle()) ? currentTitle() : "";
    return ("Chapter " + cur + (chapTitle ? " · " + chapTitle : "")).slice(0, 200);
  }
  function mindMapKey(scope) {
    const base = "mindmap:" + (typeof KEY !== "undefined" ? KEY : "book");
    const sc = scope || mindScope();
    return sc === "book" ? base : base + ":" + sc;
  }
  function normalizeMindMap(raw) {
    if (Array.isArray(raw)) {
      // Old basic map: a plain list. Keep every node, star-shaped around the first.
      const list = raw.filter((n) => n && typeof n === "object").map((n, i) => ({
        id: String(n.id || ("m" + i)), label: String(n.label || ""),
        x: Number(n.x), y: Number(n.y) }));
      const first = list[0] ? list[0].id : "";
      raw = { nodes: list.map((n, i) => Object.assign({}, n, { parent: i ? first : "" })), template: "" };
    }
    raw = raw && typeof raw === "object" ? raw : {};
    const nodes = (Array.isArray(raw.nodes) ? raw.nodes : []).map((n, i) => ({
      id: String((n && n.id) || ("m" + i)),
      label: String((n && n.label) || "").slice(0, 200),
      x: Number.isFinite(Number(n && n.x)) ? Number(n.x) : MM_W / 2,
      y: Number.isFinite(Number(n && n.y)) ? Number(n.y) : MM_H / 2,
      parent: String((n && n.parent) || ""),
      color: String((n && n.color) || ""),
      shape: ([ "rect", "circle", "ellipse", "underline" ].includes(n && n.shape) ? n.shape : ""),
      collapsed: !!(n && (n.collapsed === true || n.collapsed === 1)),
    })).filter((n) => n.label);
    const br = Number(raw.branch);
    return { nodes: nodes, template: String(raw.template || ""),
             branch: (Number.isFinite(br) && br > 0) ? Math.max(0.4, Math.min(2.4, br)) : 1,
             title: String(raw.title || "").slice(0, 200),
             updated: String(raw.updated || "") };
  }
  function readLocalMindMap(scope) {
    try {
      const sc = scope || mindScope();
      return normalizeMindMap(JSON.parse(localStorage.getItem(mindMapKey(sc)) || "null"));
    } catch (e) { return null; }
  }
  function cacheMindMap(scope) {
    try { localStorage.setItem(mindMapKey(scope), JSON.stringify(mindMap)); } catch (e) {}
  }
  function mindNodeById(id) { return mindMap.nodes.find((n) => n.id === id) || null; }
  function mindRoot() {
    return mindMap.nodes.find((n) => !n.parent || !mindNodeById(n.parent)) || mindMap.nodes[0] || null;
  }
  function mindDepth(n) {
    let d = 0, cur = n, guard = 0;
    while (cur && cur.parent && guard++ < 40) {
      const p = mindNodeById(cur.parent);
      if (!p) break;
      d += 1; cur = p;
    }
    return d;
  }
  function mindHasChildren(n) {
    return !!(n && mindMap.nodes.some((x) => x.parent === n.id));
  }
  // Nodes below no folded branch. A folded node stays visible; its children
  // and everything below them are hidden.
  function mindVisibleNodes() {
    const byId = {};
    mindMap.nodes.forEach((n) => { byId[n.id] = n; });
    const memo = {};
    const shown = (n, guard) => {
      if (memo[n.id] !== undefined) return memo[n.id];
      let ok = true;
      if (guard < 40 && n.parent && byId[n.parent]) {
        const p = byId[n.parent];
        ok = shown(p, guard + 1) && !p.collapsed;
      }
      memo[n.id] = ok;
      return ok;
    };
    return mindMap.nodes.filter((n) => shown(n, 0));
  }
  function mindHiddenCount(id) {
    return Math.max(0, mindSubtreeIds(id).size - 1);
  }
  function mindBadgePos(sz, shape) {
    const half = sz.w / 2, hh = sz.h / 2;
    if (shape === "circle") {
      const r = Math.max(sz.w, sz.h) / 2 + 2;
      return { x: r * 0.72, y: r * 0.72 };
    }
    if (shape === "ellipse") {
      const rx = half + 6, ry = Math.max(hh + 5, 18);
      return { x: rx * 0.72, y: ry * 0.72 };
    }
    if (shape === "underline") return { x: half + 6, y: hh + 3 };
    return { x: half - 4, y: hh - 4 };
  }
  function mindBadgeSvg(count, x, y, font) {
    const w = Math.max(18, 8 + String(count).length * 6.4);
    return '<g transform="translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ')" pointer-events="none">' +
      '<rect x="' + (-w / 2) + '" y="-9" width="' + w + '" height="18" rx="9" fill="#2f6fb5" stroke="#ffffff" stroke-width="1.5"/>' +
      '<text x="0" y="0.5" text-anchor="middle" dominant-baseline="middle" font-family="' + font +
      '" font-size="9.5" font-weight="700" fill="#ffffff">+' + count + '</text></g>';
  }
  function focusMindCanvas() {
    const c = $("mindmapcanvas");
    if (c && c.focus) {
      try { c.focus({ preventScroll: true }); } catch (e) { c.focus(); }
    }
  }
  function mindBranchColor(n) {
    let cur = n, guard = 0;
    while (cur && guard++ < 40) {
      if (cur.color) return cur.color;
      if (!cur.parent) break;
      cur = mindNodeById(cur.parent);
    }
    return MM_COLORS[0];
  }
  function mindNextId() {
    let id;
    do { id = "m" + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36); }
    while (mindNodeById(id));
    return id;
  }
  function serverMindMapFor(scope) {
    const maps = (st && st.mindmaps && typeof st.mindmaps === "object") ? st.mindmaps : null;
    if (maps && maps[scope]) return maps[scope];
    if (scope === "book" && st && st.mindmap && typeof st.mindmap === "object") return st.mindmap;
    return null;
  }
  function refreshMindMap() {
    const sel = $("mindmaptemplate");
    if (sel && sel.options.length <= 1) {
      sel.innerHTML = '<option value="">Template…</option>' +
        MM_TEMPLATES.map((t) => '<option value="' + esc(t.id) + '">' + esc(t.name) + '</option>').join("");
    }
    const scopeSel = $("mindmapscope");
    if (scopeSel) {
      const chOpt = scopeSel.querySelector('option[value="chapter"]');
      if (chOpt) chOpt.textContent = "This chapter (" + cur + ")";
    }
    const scope = mindScope();
    const srv = serverMindMapFor(scope);
    const srvHas = !!(srv && ((srv.nodes && srv.nodes.length) || srv.updated || srv.template));
    const local = readLocalMindMap(scope);
    const localNewer = !!(local && local.nodes.length && local.updated &&
      (!srvHas || local.updated > String((srv && srv.updated) || "")));
    if (srvHas && !localNewer) {
      mindMap = normalizeMindMap(srv);
    } else if (local && local.nodes.length) {
      // Move old localStorage nodes (or newer offline edits) onto the server.
      mindMap = local;
      saveMindMap(true);
    } else {
      mindMap = normalizeMindMap(srv || {});
    }
    if (mindSel && !mindNodeById(mindSel)) mindSel = "";
    cacheMindMap(scope);
    renderMindMap();
  }
  async function saveMindMap(silent) {
    const scope = mindScope();
    const seq = ++mindSaveSeq;
    mindMap.title = mindScopeTitle();
    mindMap.updated = new Date().toISOString().slice(0, 19);
    cacheMindMap(scope);
    const run = (async () => {
      try {
        const data = await api("/api/reader/mindmap", { key: KEY, op: "save", scope: scope, mindmap: mindMap });
        // An older reply must never replace a newer map, or shapes and line
        // widths would jump back to old values after a quick second change.
        if (seq !== mindSaveSeq) return;
        if (data && data.state) st = data.state;
        if (mindScope() === scope) {
          if (data && data.mindmap) mindMap = normalizeMindMap(data.mindmap);
          cacheMindMap(scope);
        }
      } catch (e) {
        if (seq === mindSaveSeq && !silent) toast("Mind map saved on this device only.");
      }
    })();
    mindSavePending = run;
    return run;
  }
  function mindShapeOf(n) {
    const s = n && n.shape;
    return [ "rect", "circle", "ellipse", "underline" ].includes(s) ? s : "rect";
  }
  function mindBranchScale(map) {
    const v = Number(map && map.branch);
    return Number.isFinite(v) && v > 0 ? Math.max(0.4, Math.min(2.4, v)) : 1;
  }
  function mindShapeSvg(shape, sz, fill, fillOp, stroke, sw, extra, lineCol) {
    const half = sz.w / 2, hh = sz.h / 2;
    if (shape === "underline") {
      return '<line x1="' + (-half) + '" y1="' + (hh + 3) + '" x2="' + half + '" y2="' + (hh + 3) +
        '" stroke="' + lineCol + '" stroke-width="4" stroke-linecap="round"/>';
    }
    const attrs = ' fill="' + fill + '" fill-opacity="' + fillOp + '" stroke="' + stroke +
      '" stroke-width="' + sw + '"' + (extra || '');
    if (shape === "circle") {
      return '<circle cx="0" cy="0" r="' + (Math.max(sz.w, sz.h) / 2 + 2) + '"' + attrs + '/>';
    }
    if (shape === "ellipse") {
      return '<ellipse cx="0" cy="0" rx="' + (half + 6) + '" ry="' + Math.max(hh + 5, 18) + '"' + attrs + '/>';
    }
    return '<rect x="' + (-half) + '" y="' + (-hh) + '" width="' + sz.w + '" height="' + sz.h +
      '" rx="6"' + attrs + '/>';
  }
  // Black shapes for the branch mask. A branch is drawn along its full curve
  // between the two node centres and then masked out inside every node shape,
  // so it leaves the parent and meets the child exactly on the visible edge.
  function mindShapeMask(n, sz, shape) {
    const half = sz.w / 2, hh = sz.h / 2;
    const open = '<g transform="translate(' + n.x + ',' + n.y + ')" fill="#000">';
    if (shape === "circle") {
      return open + '<circle r="' + (Math.max(sz.w, sz.h) / 2 + 2) + '"/></g>';
    }
    if (shape === "ellipse") {
      return open + '<ellipse rx="' + (half + 6) + '" ry="' + Math.max(hh + 5, 18) + '"/></g>';
    }
    if (shape === "underline") {
      // Underline has no box. The hole is the text column plus a slab over the
      // whole underline bar (round caps included). Branches join the bar.
      const gw = Math.max(sz.text.length * sz.size * 0.633 / 2 - 0.5, 4);
      const gh = Math.max(3.5, sz.size * 0.4);
      const barTop = hh + 0.5, barBottom = hh + 5.5;
      return open +
        '<rect x="' + (-gw) + '" y="' + (-gh) + '" width="' + (2 * gw) +
        '" height="' + (barBottom + gh) + '"/>' +
        '<rect x="' + (-(half + 2)) + '" y="' + barTop + '" width="' + (sz.w + 4) +
        '" height="' + (barBottom - barTop) + '"/></g>';
    }
    return open + '<rect x="' + (-half) + '" y="' + (-hh) + '" width="' + sz.w +
      '" height="' + sz.h + '" rx="6"/></g>';
  }
  // Where a branch joins a node. Filled shapes join at the centre; the mask
  // then cuts the branch at the shape edge. Underline nodes join their
  // underline bar: the branch ends on the bar end nearest the other node, or
  // on the bar middle when the other node is straight above or below.
  function mindJoinPoint(sz, shape, n, towardX, towardY) {
    if (shape !== "underline") return { x: n.x, y: n.y };
    const half = sz.w / 2, by = n.y + sz.h / 2 + 3;
    const dx = towardX - n.x;
    if (Math.abs(dx) < Math.max(14, half * 0.5)) return { x: n.x, y: by };
    return { x: n.x + (dx < 0 ? -half : half), y: by };
  }
  function mindBranchJoins(p, n, pDepth, nDepth) {
    const psz = mindNodeSize(p, pDepth), nsz = mindNodeSize(n, nDepth);
    const s = mindJoinPoint(psz, mindShapeOf(p), p, n.x, n.y);
    const e = mindJoinPoint(nsz, mindShapeOf(n), n, s.x, s.y);
    return { s: s, e: e };
  }
  function setMindShape(which) {
    const sel = $("mindmapshape");
    const shape = sel && [ "rect", "circle", "ellipse", "underline" ].includes(sel.value) ? sel.value : "rect";
    if (!mindMap.nodes.length) { toast("Add some nodes first."); return; }
    if (which === "selected") {
      const n = mindNodeById(mindSel);
      if (!n) { toast("Select a node first."); return; }
      n.shape = shape;
    } else if (which === "centre") {
      const root = mindRoot();
      if (!root) return;
      root.shape = shape;
    } else {
      mindMap.nodes.forEach((n) => { n.shape = shape; });
    }
    saveMindMap();
    renderMindMap();
  }
  function setMindBranch(value) {
    const v = Number(value);
    if (!Number.isFinite(v)) return;
    mindMap.branch = Math.round(Math.max(0.4, Math.min(2.4, v)) * 10) / 10;
    renderMindMap();
  }
  function mindNodeSize(n, depth) {
    const centre = depth === 0;
    const size = centre ? 15 : (depth === 1 ? 12 : 11);
    const ch = centre ? 9.5 : (depth === 1 ? 7.6 : 6.8);
    let text = centre ? n.label : (depth === 1 ? n.label.toUpperCase() : n.label);
    const maxCh = centre ? 24 : (depth === 1 ? 18 : 20);
    if (text.length > maxCh) text = text.slice(0, maxCh - 1) + "…";
    const maxW = centre ? 260 : 160;
    const w = Math.max(centre ? 110 : 46, Math.min(maxW, text.length * ch + (centre ? 34 : 22)));
    const h = centre ? 44 : (depth === 1 ? 28 : 24);
    return { text: text, w: w, h: h, size: size, centre: centre };
  }
  function renderMindMap() {
    const canvas = $("mindmapcanvas");
    const list = $("mindmaplist");
    const count = $("mindmapcount");
    if (count) count.textContent = mindMap.nodes.length ? "(" + mindMap.nodes.length + ")" : "";
    const shapeSel = $("mindmapshape");
    const shapeNode = mindNodeById(mindSel);
    if (shapeSel && shapeNode) shapeSel.value = mindShapeOf(shapeNode);
    const branchIn = $("mindmapbranch");
    const branchVal = $("mindmapbranchval");
    if (branchIn) branchIn.value = String(mindBranchScale(mindMap));
    if (branchVal) branchVal.textContent = mindBranchScale(mindMap).toFixed(1) + "×";
    const foldBtn = $("mindmapfold");
    if (foldBtn) {
      const fs = mindNodeById(mindSel);
      const fk = mindHasChildren(fs);
      foldBtn.disabled = !fk;
      foldBtn.textContent = (fs && fs.collapsed && fk) ? "Expand branch" : "Collapse branch";
      foldBtn.title = fk
        ? ((fs.collapsed ? "Show the hidden nodes below " : "Hide the nodes below ") +
           '"' + String(fs.label || "").slice(0, 40) + '"')
        : "Select a node that has child nodes";
    }
    const applyBtn = $("mindmapapply");
    const tplSel = $("mindmaptemplate");
    if (applyBtn) applyBtn.disabled = !tplSel || !tplSel.value;
    const colorRow = $("mindmapcolors");
    const colorIn = $("mindmapcolor");
    const selNode = mindNodeById(mindSel);
    if (colorRow) {
      if (!colorRow.children.length) {
        colorRow.innerHTML = MM_COLORS.map((c) =>
          '<button type="button" class="mmsw" data-mmcolor="' + c + '" style="background:' + c +
          '" title="Colour ' + c + '" aria-label="Colour ' + c + '"></button>').join("");
      }
      const cur = selNode ? mindBranchColor(selNode).toLowerCase() : "";
      colorRow.querySelectorAll("[data-mmcolor]").forEach((b) => {
        b.classList.toggle("on", b.dataset.mmcolor.toLowerCase() === cur);
      });
      colorRow.classList.toggle("off", !selNode);
      if (colorIn) {
        colorIn.disabled = !selNode;
        colorIn.value = /^#[0-9a-f]{6}$/i.test(cur) ? cur : "#d6453d";
      }
    }
    if (canvas) {
      if (!mindMap.nodes.length) {
        canvas.innerHTML = '<div class="mmempty">No mind map yet. Pick a template and press Apply, or press + Node to start with the book title.</div>';
      } else {
        const visible = mindVisibleNodes();
        const visIds = new Set(visible.map((n) => n.id));
        const parts = [], branchParts = [], nodeParts = [], maskParts = [];
        parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + MM_W + '" height="' + MM_H + '" viewBox="0 0 ' + MM_W + ' ' + MM_H + '">');
        // Branches first, under the nodes: Bezier limbs that start thick at
        // the parent node and taper thin toward the child node (Buzan's tree
        // branch rule). Each limb runs centre to centre and a mask cuts it off
        // at the visible edge of both nodes, so both joints are fully closed.
        visible.forEach((n) => {
          const p = n.parent ? mindNodeById(n.parent) : null;
          if (!p || !visIds.has(p.id)) return;
          const depth = mindDepth(n);
          const bw = mindBranchScale(mindMap);
          const baseW = (depth === 1 ? 11 : (depth === 2 ? 6 : 3.6)) * bw;
          const tipW = (depth === 1 ? 4 : (depth === 2 ? 2.4 : 1.4)) * bw;
          const col = mindBranchColor(n);
          const join = mindBranchJoins(p, n, mindDepth(p), depth);
          const s = join.s, e = join.e;
          const dx = e.x - s.x, dy = e.y - s.y;
          const dist = Math.hypot(dx, dy) || 1;
          const bow = Math.min(46, dist * 0.22) * (depth % 2 ? 1 : -1);
          const nx = -dy / dist, ny = dx / dist;
          const c1x = s.x + dx / 3 + nx * bow, c1y = s.y + dy / 3 + ny * bow;
          const c2x = s.x + dx * 2 / 3 + nx * bow, c2y = s.y + dy * 2 / 3 + ny * bow;
          const left = [], right = [], steps = 18;
          for (let i = 0; i <= steps; i++) {
            const t = i / steps, mt = 1 - t;
            const x = mt * mt * mt * s.x + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * e.x;
            const y = mt * mt * mt * s.y + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * e.y;
            const tx = 3 * mt * mt * (c1x - s.x) + 6 * mt * t * (c2x - c1x) + 3 * t * t * (e.x - c2x);
            const ty = 3 * mt * mt * (c1y - s.y) + 6 * mt * t * (c2y - c1y) + 3 * t * t * (e.y - c2y);
            const tl = Math.hypot(tx, ty) || 1;
            const half = (baseW + (tipW - baseW) * t) / 2;
            const ox = -ty / tl * half, oy = tx / tl * half;
            left.push((x + ox).toFixed(1) + "," + (y + oy).toFixed(1));
            right.push((x - ox).toFixed(1) + "," + (y - oy).toFixed(1));
          }
          const d = "M" + left.join(" L") + " L" + right.reverse().join(" L") + " Z";
          branchParts.push('<path d="' + d + '" fill="' + col + '" stroke="' + col +
            '" stroke-width="0.6" stroke-linejoin="round" opacity="' + (depth === 1 ? "0.9" : "0.8") + '"/>');
        });
        visible.forEach((n) => {
          const depth = mindDepth(n);
          const sz = mindNodeSize(n, depth);
          const col = mindBranchColor(n);
          const selected = n.id === mindSel;
          const shape = mindShapeOf(n);
          const isUnder = shape === "underline";
          const fill = sz.centre ? (n.color || "#2f6fb5") : col;
          const fillOp = sz.centre ? "1" : (depth === 1 ? "0.9" : "0.16");
          // The editor canvas is always white, so node text is fixed dark or white.
          const ink = isUnder ? "#222222" : ((sz.centre || depth === 1) ? "#ffffff" : "#222222");
          const stroke = sz.centre ? "none" : col;
          const lineCol = (sz.centre && /^#[0-9a-f]{6}$/i.test(n.color || "")) ? n.color : (col);
          const half = sz.w / 2, hh = sz.h / 2;
          maskParts.push(mindShapeMask(n, sz, shape));
          nodeParts.push('<g class="mmnode" data-mmid="' + esc(n.id) + '" transform="translate(' + n.x + ',' + n.y + ')" style="cursor:grab">');
          nodeParts.push('<title>' + esc(n.label) + '</title>');
          nodeParts.push(mindShapeSvg(shape, sz, fill, fillOp, stroke, (selected ? "3" : "1.5"),
            (sz.centre ? '' : ' stroke-opacity="0.85"'), lineCol));
          nodeParts.push('<text x="0" y="1" text-anchor="middle" dominant-baseline="middle" font-family="var(--ui)" font-size="' + sz.size +
            '" font-weight="' + (depth === 0 ? "700" : "600") + '" fill="' + ink + '" pointer-events="none">' + esc(sz.text) + '</text>');
          if (selected) {
            if (shape === "circle") {
              const r = Math.max(sz.w, sz.h) / 2 + 9;
              nodeParts.push('<circle cx="0" cy="0" r="' + r +
                '" fill="none" stroke="#2f6fb5" stroke-width="2" stroke-dasharray="5 4" pointer-events="none"/>');
            } else if (shape === "ellipse") {
              nodeParts.push('<ellipse cx="0" cy="0" rx="' + (half + 13) + '" ry="' + (Math.max(hh + 5, 18) + 7) +
                '" fill="none" stroke="#2f6fb5" stroke-width="2" stroke-dasharray="5 4" pointer-events="none"/>');
            } else {
              nodeParts.push('<rect x="' + (-(half + 7)) + '" y="' + (-(hh + 7)) + '" width="' + (sz.w + 14) +
                '" height="' + (sz.h + 14) + '" rx="10" fill="none" stroke="#2f6fb5" stroke-width="2" stroke-dasharray="5 4" pointer-events="none"/>');
            }
          }
          if (n.collapsed) {
            const hiddenN = mindHiddenCount(n.id);
            if (hiddenN) {
              const bp = mindBadgePos(sz, shape);
              nodeParts.push(mindBadgeSvg(hiddenN, bp.x, bp.y, 'var(--ui)'));
            }
          }
          nodeParts.push('</g>');
        });
        parts.push('<defs><mask id="mmcut" maskUnits="userSpaceOnUse" x="0" y="0" width="' + MM_W + '" height="' + MM_H + '">' +
          '<rect x="0" y="0" width="' + MM_W + '" height="' + MM_H + '" fill="#fff"/>' +
          maskParts.join("") + '</mask></defs>');
        parts.push('<g mask="url(#mmcut)">' + branchParts.join("") + '</g>');
        parts.push(nodeParts.join(""));
        parts.push('</svg>');
        canvas.innerHTML = parts.join("");
        canvas.querySelectorAll(".mmnode").forEach((g) => {
          g.addEventListener("pointerdown", (e) => startMindDrag(e, g.dataset.mmid));
        });
      }
    }
    if (list) {
      if (!mindMap.nodes.length) {
        list.innerHTML = "<div class='empty'>No nodes yet.</div>";
      } else {
        const rows = mindVisibleNodes().slice().sort((a, b) => mindDepth(a) - mindDepth(b));
        list.innerHTML = rows.map((n) => {
          const depth = mindDepth(n);
          const col = mindBranchColor(n);
          const fold = mindHasChildren(n)
            ? '<button type="button" class="mmfold" data-mmfold="' + esc(n.id) + '" title="' +
              (n.collapsed ? "Expand branch" : "Collapse branch") + '" aria-label="' +
              (n.collapsed ? "Expand branch" : "Collapse branch") + '" aria-expanded="' +
              (n.collapsed ? "false" : "true") + '">' + (n.collapsed ? "▸" : "▾") + '</button>'
            : '<span class="mmfoldsp" aria-hidden="true"></span>';
          return `<div class="mmrow${n.id === mindSel ? " sel" : ""}" data-mmsel="${esc(n.id)}" style="margin-left:${depth * 10}px">
            ${fold}
            <span class="mmdot" style="background:${col}"></span>
            <span class="lbl">${esc(n.label)}</span>
            <span class="mmacts">
              <button type="button" data-mmedit="${esc(n.id)}" title="Change this word">Edit</button>
              <button type="button" data-mmdel="${esc(n.id)}" title="Delete this node">Delete</button>
            </span>
          </div>`;
        }).join("");
      }
    }
  }
  function startMindDrag(e, id) {
    if (e.button !== undefined && e.button !== 0) return;
    const n = mindNodeById(id);
    const svg = e.target && e.target.closest ? e.target.closest("svg") : null;
    if (!n || !svg) return;
    e.preventDefault();
    mindSel = id;
    focusMindCanvas();
    const g = Array.from(svg.querySelectorAll(".mmnode")).find((el) => el.dataset.mmid === id);
    const rect = svg.getBoundingClientRect();
    const scale = rect.width ? MM_W / rect.width : 1;
    const sx = e.clientX, sy = e.clientY, ox = n.x, oy = n.y;
    let moved = false;
    function move(ev) {
      const dx = (ev.clientX - sx) * scale, dy = (ev.clientY - sy) * scale;
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
      if (!moved) return;
      n.x = Math.max(24, Math.min(MM_W - 24, ox + dx));
      n.y = Math.max(20, Math.min(MM_H - 20, oy + dy));
      if (g) g.setAttribute("transform", "translate(" + n.x + "," + n.y + ")");
    }
    function up() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      renderMindMap();
      if (moved) saveMindMap();
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }
  function addMindBranchUnder(parent, root, promptText) {
    const label = prompt(promptText || "Branch keyword (one word works best)");
    if (!label || !label.trim()) return;
    const depth = mindDepth(parent) + 1;
    let angle;
    if (parent === root) {
      const mains = mindMap.nodes.filter((n) => n.parent === root.id).length;
      angle = (-Math.PI / 2) + mains * (Math.PI * 2 / 6);
    } else {
      const base = Math.atan2(parent.y - root.y, parent.x - root.x);
      const kids = mindMap.nodes.filter((n) => n.parent === parent.id).length;
      angle = base + (kids % 2 === 0 ? 1 : -1) * (kids === 0 ? 0.35 : 0.55);
    }
    const radius = depth === 1 ? 165 : 88;
    const mains = mindMap.nodes.filter((n) => n.parent === root.id).length;
    const col = depth === 1 ? MM_COLORS[mains % MM_COLORS.length] : mindBranchColor(parent);
    const id = mindNextId();
    // A new child shows up even when its parent branch was folded.
    parent.collapsed = false;
    mindMap.nodes.push({
      id: id, label: label.trim().slice(0, 200),
      x: Math.max(30, Math.min(MM_W - 30, parent.x + Math.cos(angle) * radius)),
      y: Math.max(26, Math.min(MM_H - 26, parent.y + Math.sin(angle) * radius)),
      parent: parent.id, color: col,
    });
    mindSel = id;
    saveMindMap();
    renderMindMap();
    focusMindCanvas();
  }
  function addMindNode() {
    if (!mindMap.nodes.length) {
      const label = prompt("Central topic", (typeof M !== "undefined" && M && M.title) ? M.title : "");
      if (!label || !label.trim()) return;
      const id = mindNextId();
      mindMap = normalizeMindMap({ nodes: [{ id: id, label: label.trim().slice(0, 200),
        x: MM_W / 2, y: MM_H / 2, parent: "", color: "" }], template: "" });
      mindSel = id;
      saveMindMap();
      renderMindMap();
      focusMindCanvas();
      return;
    }
    const root = mindRoot();
    const parent = mindNodeById(mindSel) || root;
    if (!parent || !root) return;
    addMindBranchUnder(parent, root, "Branch keyword (one word works best)");
  }
  // Enter: a sibling branch under the same parent, as in iMindMap 11.
  function addMindSibling() {
    if (!mindMap.nodes.length) { addMindNode(); return; }
    const sel = mindNodeById(mindSel) || mindRoot();
    const parent = sel && sel.parent ? mindNodeById(sel.parent) : null;
    if (!sel || !parent) {
      toast("Select a branch first. The central node has no siblings.");
      return;
    }
    addMindBranchUnder(parent, mindRoot(), "Branch keyword (one word works best)");
  }
  function editMindNode(id) {
    const n = mindNodeById(id);
    if (!n) return;
    const label = prompt("Branch keyword", n.label);
    if (!label || !label.trim()) return;
    n.label = label.trim().slice(0, 200);
    saveMindMap();
    renderMindMap();
    focusMindCanvas();
  }
  // Hide or show every node below one node. The flag is saved with the map.
  function toggleMindFold(id, force) {
    const n = mindNodeById(id || mindSel);
    if (!n) { toast("Select a node first."); return; }
    if (!mindHasChildren(n)) {
      if (force !== false) toast("This node has no branches to collapse.");
      return;
    }
    const next = force === undefined ? !n.collapsed : !!force;
    if (next === !!n.collapsed) return;
    n.collapsed = next;
    if (mindSel && !mindVisibleNodes().some((x) => x.id === mindSel)) mindSel = n.id;
    saveMindMap();
    renderMindMap();
    focusMindCanvas();
  }
  function mindCollapseSelected() {
    const n = mindNodeById(mindSel);
    if (!n) { toast("Select a node first."); return; }
    if (!mindHasChildren(n)) { toast("This node has no branches to collapse."); return; }
    toggleMindFold(n.id, true);
  }
  function mindExpandSelected() {
    const n = mindNodeById(mindSel);
    if (n && n.collapsed) toggleMindFold(n.id, false);
  }
  function setMindColor(color) {
    if (!/^#[0-9a-f]{6}$/i.test(String(color || ""))) return;
    const n = mindNodeById(mindSel);
    if (!n) { toast("Select a node first."); return; }
    const old = mindBranchColor(n);
    const stack = [n];
    const seen = new Set();
    while (stack.length) {
      const cur = stack.pop();
      if (seen.has(cur.id)) continue;
      seen.add(cur.id);
      if (cur === n || mindBranchColor(cur) === old) cur.color = color.toLowerCase();
      mindMap.nodes.forEach((x) => { if (x.parent === cur.id) stack.push(x); });
    }
    saveMindMap();
    renderMindMap();
  }
  // The node itself plus every node below it, at any depth.
  function mindSubtreeIds(id) {
    const ids = new Set([id]);
    const stack = [id];
    while (stack.length) {
      const cur = stack.pop();
      mindMap.nodes.forEach((x) => {
        if (x.parent === cur && !ids.has(x.id)) { ids.add(x.id); stack.push(x.id); }
      });
    }
    return ids;
  }
  function deleteMindNode(id) {
    const n = mindNodeById(id);
    if (!n) return;
    const ids = mindSubtreeIds(id);
    const attached = ids.size - 1;
    const label = '"' + n.label.slice(0, 60) + '"';
    const msg = attached
      ? "Delete " + label + " and its " + attached + (attached === 1 ? " child node" : " child nodes") +
        "? " + (attached === 1 ? "It" : "They") + " will be deleted too."
      : "Delete " + label + "?";
    if (!confirm(msg)) return;
    const parent = mindNodeById(n.parent || "") ? (n.parent || "") : "";
    mindMap.nodes = mindMap.nodes.filter((x) => !ids.has(x.id));
    if (mindSel && ids.has(mindSel)) mindSel = parent;
    saveMindMap();
    renderMindMap();
    focusMindCanvas();
  }
  function applyMindTemplate(tid) {
    const tpl = MM_TEMPLATES.find((t) => t.id === tid);
    if (!tpl) return;
    if (mindMap.nodes.length && !confirm("Replace the current mind map with the “" + tpl.name + "” template?")) return;
    const title = (typeof M !== "undefined" && M && M.title) ? String(M.title) : "Book";
    const chapter = (typeof currentTitle === "function" && currentTitle()) ? currentTitle() : "";
    const centre = (tpl.id === "chapter" && chapter) ? chapter : title;
    const rootId = mindNextId();
    const root = { id: rootId, label: centre.slice(0, 60), x: MM_W / 2, y: MM_H / 2, parent: "", color: "" };
    const nodes = [root];
    const n = tpl.branches.length;
    tpl.branches.forEach((b, i) => {
      const a = (-Math.PI / 2) + (n ? i * (Math.PI * 2 / n) : 0);
      const col = MM_COLORS[i % MM_COLORS.length];
      const bid = mindNextId();
      const branch = {
        id: bid, label: b.label, color: col, parent: rootId,
        x: Math.max(50, Math.min(MM_W - 50, root.x + Math.cos(a) * 185)),
        y: Math.max(30, Math.min(MM_H - 30, root.y + Math.sin(a) * 140)),
      };
      nodes.push(branch);
      const kids = b.children || [];
      kids.forEach((child, j) => {
        const ca = a + (j - (kids.length - 1) / 2) * 0.42;
        nodes.push({
          id: mindNextId(), label: child, color: col, parent: bid,
          x: Math.max(40, Math.min(MM_W - 40, branch.x + Math.cos(ca) * 84)),
          y: Math.max(26, Math.min(MM_H - 26, branch.y + Math.sin(ca) * 84)),
        });
      });
    });
    mindMap = normalizeMindMap({ nodes: nodes, template: tpl.id });
    mindSel = rootId;
    saveMindMap();
    renderMindMap();
  }
  function mindMapTint(hex, t) {
    const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ""));
    if (!m) return "#eef1f5";
    const num = parseInt(m[1], 16);
    const rgb = [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    return "#" + rgb.map((v) => Math.round(v + (255 - v) * t).toString(16).padStart(2, "0")).join("");
  }
  function mindMapExportSvg(map, orient) {
    const pageW = orient === "portrait" ? 877 : 1240;
    const pageH = orient === "portrait" ? 1240 : 877;
    const margin = 44;
    const scale = Math.min((pageW - margin * 2) / MM_W, (pageH - margin * 2) / MM_H);
    const ox = (pageW - MM_W * scale) / 2;
    const oy = (pageH - MM_H * scale) / 2;
    const nodes = map.nodes || [];
    const byId = {};
    nodes.forEach((n) => { byId[n.id] = n; });
    const visible = (() => {
      const memo = {};
      const shown = (n, guard) => {
        if (memo[n.id] !== undefined) return memo[n.id];
        let ok = true;
        if (guard < 40 && n.parent && byId[n.parent]) {
          const p = byId[n.parent];
          ok = shown(p, guard + 1) && !p.collapsed;
        }
        memo[n.id] = ok;
        return ok;
      };
      return nodes.filter((n) => shown(n, 0));
    })();
    const visibleIds = new Set(visible.map((n) => n.id));
    function hiddenBelow(id) {
      const seen = new Set();
      const stack = nodes.filter((x) => x.parent === id).map((x) => x.id);
      while (stack.length) {
        const cur = stack.pop();
        if (seen.has(cur)) continue;
        seen.add(cur);
        nodes.forEach((x) => { if (x.parent === cur) stack.push(x.id); });
      }
      return seen.size;
    }
    function depthOf(n) {
      let d = 0, c = n, g = 0;
      while (c && c.parent && g++ < 40) {
        const p = byId[c.parent];
        if (!p) break;
        d += 1; c = p;
      }
      return d;
    }
    function branchColor(n) {
      let c = n, g = 0;
      while (c && g++ < 40) {
        if (c.color && /^#[0-9a-f]{6}$/i.test(c.color)) return c.color;
        const p = c.parent ? byId[c.parent] : null;
        if (!p) break;
        c = p;
      }
      return MM_COLORS[0];
    }
    const font = "Arial, Helvetica, sans-serif";
    const parts = [], branchParts = [], nodeParts = [], maskParts = [];
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + pageW + '" height="' + pageH +
      '" viewBox="0 0 ' + pageW + ' ' + pageH + '">');
    parts.push('<rect x="0" y="0" width="' + pageW + '" height="' + pageH + '" fill="#ffffff"/>');
    parts.push('<g transform="translate(' + ox.toFixed(2) + ',' + oy.toFixed(2) + ') scale(' + scale.toFixed(4) + ')">');
    visible.forEach((n) => {
      const p = n.parent ? byId[n.parent] : null;
      if (!p || !visibleIds.has(p.id)) return;
      const depth = depthOf(n);
      const bw = mindBranchScale(map);
      const baseW = (depth === 1 ? 11 : (depth === 2 ? 6 : 3.6)) * bw;
      const tipW = (depth === 1 ? 4 : (depth === 2 ? 2.4 : 1.4)) * bw;
      const col = branchColor(n);
      const join = mindBranchJoins(p, n, depthOf(p), depth);
      const s = join.s, e = join.e;
      const dx = e.x - s.x, dy = e.y - s.y;
      const dist = Math.hypot(dx, dy) || 1;
      const bow = Math.min(46, dist * 0.22) * (depth % 2 ? 1 : -1);
      const nx = -dy / dist, ny = dx / dist;
      const c1x = s.x + dx / 3 + nx * bow, c1y = s.y + dy / 3 + ny * bow;
      const c2x = s.x + dx * 2 / 3 + nx * bow, c2y = s.y + dy * 2 / 3 + ny * bow;
      const left = [], right = [], steps = 18;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, mt = 1 - t;
        const x = mt * mt * mt * s.x + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * e.x;
        const y = mt * mt * mt * s.y + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * e.y;
        const tx = 3 * mt * mt * (c1x - s.x) + 6 * mt * t * (c2x - c1x) + 3 * t * t * (e.x - c2x);
        const ty = 3 * mt * mt * (c1y - s.y) + 6 * mt * t * (c2y - c1y) + 3 * t * t * (e.y - c2y);
        const tl = Math.hypot(tx, ty) || 1;
        const half = (baseW + (tipW - baseW) * t) / 2;
        const ex = -ty / tl * half, ey = tx / tl * half;
        left.push((x + ex).toFixed(1) + "," + (y + ey).toFixed(1));
        right.push((x - ex).toFixed(1) + "," + (y - ey).toFixed(1));
      }
      const d = "M" + left.join(" L") + " L" + right.reverse().join(" L") + " Z";
      branchParts.push('<path d="' + d + '" fill="' + col + '" opacity="' + (depth === 1 ? "0.9" : "0.8") + '"/>');
    });
    visible.forEach((n) => {
      const depth = depthOf(n);
      const sz = mindNodeSize(n, depth);
      const col = branchColor(n);
      const isCentre = sz.centre;
      const isMain = depth === 1;
      const shape = mindShapeOf(n);
      const isUnder = shape === "underline";
      const fill = isCentre ? (n.color || "#2f6fb5") : (isMain ? col : mindMapTint(col, 0.84));
      const fillOp = (isCentre || isMain) ? "1" : (isUnder ? "0" : "1");
      const ink = isUnder ? "#222222" : ((isCentre || isMain) ? "#ffffff" : "#222222");
      const stroke = isCentre ? "none" : col;
      const lineCol = (isCentre && /^#[0-9a-f]{6}$/i.test(n.color || "")) ? n.color : col;
      maskParts.push(mindShapeMask(n, sz, shape));
      nodeParts.push('<g transform="translate(' + n.x + ',' + n.y + ')">');
      nodeParts.push(mindShapeSvg(shape, sz, fill, fillOp, stroke, "1.5", "", lineCol));
      nodeParts.push('<text x="0" y="1" text-anchor="middle" dominant-baseline="middle" font-family="' + font +
        '" font-size="' + sz.size + '" font-weight="' + (isCentre ? "700" : "600") + '" fill="' + ink +
        '">' + esc(sz.text) + '</text>');
      if (n.collapsed) {
        const hiddenN = hiddenBelow(n.id);
        if (hiddenN) {
          const bp = mindBadgePos(sz, shape);
          nodeParts.push(mindBadgeSvg(hiddenN, bp.x, bp.y, font));
        }
      }
      nodeParts.push('</g>');
    });
    parts.push('<defs><mask id="mmcutx" maskUnits="userSpaceOnUse" x="0" y="0" width="' + MM_W + '" height="' + MM_H + '">' +
      '<rect x="0" y="0" width="' + MM_W + '" height="' + MM_H + '" fill="#fff"/>' +
      maskParts.join("") + '</mask></defs>');
    parts.push('<g mask="url(#mmcutx)">' + branchParts.join("") + '</g>');
    parts.push(nodeParts.join(""));
    parts.push('</g></svg>');
    return parts.join("");
  }
  function mindMapExportName(map, ext, orient) {
    const raw = (map.title || mindScopeTitle() || "mindmap") + "-" + orient;
    const safe = raw.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "mindmap";
    return safe + "." + ext;
  }
  function downloadMindMapPng(map, orient) {
    const pageW = orient === "portrait" ? 877 : 1240;
    const pageH = orient === "portrait" ? 1240 : 877;
    const svg = mindMapExportSvg(map, orient);
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = pageW * 2;
        canvas.height = pageH * 2;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((out) => {
          URL.revokeObjectURL(url);
          if (!out) { toast("PNG export failed."); return; }
          const a = document.createElement("a");
          a.href = URL.createObjectURL(out);
          a.download = mindMapExportName(map, "png", orient);
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 5000);
          toast("PNG saved.");
        }, "image/png");
      } catch (err) {
        URL.revokeObjectURL(url);
        toast("PNG export failed.");
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast("PNG export failed."); };
    img.src = url;
  }
  function downloadMindMapPdf(scope, orient) {
    const a = document.createElement("a");
    a.href = "/api/reader/export-mindmap?key=" + ENC + "&scope=" + encodeURIComponent(scope) +
      "&fmt=pdf&orient=" + encodeURIComponent(orient);
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  function resetMindMap() {
    if (!mindMap.nodes.length) { toast("This mind map is already empty."); return; }
    const sc = mindScope();
    const label = sc === "book" ? "the whole-book mind map" : "the mind map for chapter " + cur;
    if (!confirm("Reset " + label + " to blank? This deletes every node in it.")) return;
    if (!confirm("Are you sure? This cannot be undone. Press OK to delete every node in " +
        label + ".")) return;
    mindSel = "";
    mindMap = normalizeMindMap({ nodes: [], template: "", title: mindScopeTitle() });
    saveMindMap();
    renderMindMap();
  }
  let mindPopOrigin = null;
  function popOutMindMap() {
    const modal = $("mindmapmodal");
    const pane = $("mindmappane");
    const slot = $("mindmap_pop_slot");
    if (!modal || !pane || !slot) return;
    if (!mindPopOrigin) {
      mindPopOrigin = { parent: pane.parentNode, next: pane.nextSibling };
    }
    slot.appendChild(pane);
    pane.hidden = false;
    pane.classList.add("mm-popped");
    modal.classList.add("on");
    refreshMindMap();
  }
  function collapseMindMap() {
    const modal = $("mindmapmodal");
    const pane = $("mindmappane");
    if (!modal || !pane) return;
    pane.classList.remove("mm-popped");
    if (mindPopOrigin && mindPopOrigin.parent) {
      mindPopOrigin.parent.insertBefore(pane, mindPopOrigin.next);
    }
    modal.classList.remove("on");
    pane.hidden = true;
    renderMindMap();
  }
  document.addEventListener("click", (e) => {
    if (!e.target || !e.target.closest) return;
    const add = e.target.closest("#mindmapadd");
    if (add) { e.preventDefault(); addMindNode(); return; }
    const apply = e.target.closest("#mindmapapply");
    if (apply) {
      e.preventDefault();
      const sel = $("mindmaptemplate");
      if (sel && sel.value) applyMindTemplate(sel.value);
      return;
    }
    if (e.target.closest("#mindmappopout")) { e.preventDefault(); popOutMindMap(); return; }
    if (e.target.closest("#mindmapcollapse")) { e.preventDefault(); collapseMindMap(); return; }
    if (e.target.closest("#mindmapfold")) {
      e.preventDefault();
      const fsn = mindNodeById(mindSel);
      if (fsn && fsn.collapsed) mindExpandSelected(); else mindCollapseSelected();
      return;
    }
    const foldHit = e.target.closest("[data-mmfold]");
    if (foldHit) { e.preventDefault(); toggleMindFold(foldHit.dataset.mmfold); return; }
    if (e.target.closest("#mindmapreset")) { e.preventDefault(); resetMindMap(); return; }
    const shapeBtn = e.target.closest("#mindmapshapesel,#mindmapshapecentre,#mindmapshapeall");
    if (shapeBtn) {
      e.preventDefault();
      setMindShape(shapeBtn.id === "mindmapshapesel" ? "selected" :
        (shapeBtn.id === "mindmapshapecentre" ? "centre" : "all"));
      return;
    }
    if (e.target.closest("#mindmapexport")) {
      e.preventDefault();
      if (!mindMap.nodes.length) { toast("Add some nodes before you export."); return; }
      const fmtSel = $("mindmapexportfmt");
      const orSel = $("mindmaporient");
      const fmt = fmtSel ? fmtSel.value : "png";
      const orient = orSel ? orSel.value : "landscape";
      if (fmt === "pdf") {
        // Let the last save finish first, so the PDF matches the map on screen.
        const scope = mindScope();
        mindSavePending.then(() => downloadMindMapPdf(scope, orient));
      } else {
        downloadMindMapPng(mindMap, orient);
      }
      return;
    }
    if (e.target.closest("#mindmapallpdf")) {
      e.preventDefault();
      const orSel = $("mindmaporient");
      const orient = orSel ? orSel.value : "landscape";
      mindSavePending.then(() => downloadMindMapPdf("all", orient));
      return;
    }
    const sw = e.target.closest("[data-mmcolor]");
    if (sw) { e.preventDefault(); setMindColor(sw.dataset.mmcolor); return; }
    const del = e.target.closest("[data-mmdel]");
    if (del) { e.preventDefault(); deleteMindNode(del.dataset.mmdel); return; }
    const ed = e.target.closest("[data-mmedit]");
    if (ed) { e.preventDefault(); editMindNode(ed.dataset.mmedit); return; }
    const row = e.target.closest("[data-mmsel]");
    if (row) { mindSel = row.dataset.mmsel; renderMindMap(); focusMindCanvas(); }
  });
  document.addEventListener("input", (e) => {
    if (e.target && e.target.id === "mindmapbranch") setMindBranch(e.target.value);
  });
  document.addEventListener("change", (e) => {
    if (e.target && e.target.id === "mindmaptemplate") {
      const b = $("mindmapapply");
      if (b) b.disabled = !e.target.value;
    }
    if (e.target && e.target.id === "mindmapcolor") setMindColor(e.target.value);
    if (e.target && e.target.id === "mindmapshape") {
      if (mindNodeById(mindSel)) setMindShape("selected");
    }
    if (e.target && e.target.id === "mindmapbranch") { setMindBranch(e.target.value); saveMindMap(); }
    if (e.target && e.target.id === "mindmapscope") {
      mindSel = "";
      refreshMindMap();
    }
  });
  function mindMoveSel(id) {
    if (!id) return;
    mindSel = id;
    renderMindMap();
    focusMindCanvas();
  }
  // Keyboard shortcuts for the map, adapted from the iMindMap 11 shortcut sheet:
  // Enter = sibling, Insert / Ctrl+Enter = child, F2 = edit, Delete = delete,
  // arrows = move selection, Shift+Alt+Down = collapse, Shift+Alt+Up = expand.
  document.addEventListener("keydown", (e) => {
    if (e.isComposing || (e.ctrlKey && e.altKey)) return;
    const pane = $("mindmappane");
    if (!pane || pane.hidden) return;
    const modal = $("mindmapmodal");
    const popped = !!(modal && modal.classList.contains("on"));
    const t = e.target;
    if (t && t.closest && t.closest("input,textarea,select,button,a,summary,[contenteditable='true'],.overlay:not(#mindmapmodal),#helpmodal,#dict,#pagetrans,#modal,#calibmodal")) return;
    if (document.querySelector("dialog[open]") || document.querySelector(".overlay.on:not(#mindmapmodal)")) return;
    if (!popped && !pane.contains(document.activeElement)) return;
    const k = e.key, mod = e.ctrlKey || e.metaKey, shift = e.shiftKey, alt = e.altKey;
    const sel = mindNodeById(mindSel);
    const root = mindRoot();
    if (shift && alt && (k === "ArrowDown" || k === "ArrowUp")) {
      e.preventDefault();
      if (k === "ArrowDown") mindCollapseSelected(); else mindExpandSelected();
      return;
    }
    if (mod || alt) {
      if (mod && !shift && !alt && k === "Enter") {
        e.preventDefault();
        if (!mindMap.nodes.length) { addMindNode(); return; }
        const parent = sel || root;
        if (parent && root) addMindBranchUnder(parent, root, "Branch keyword (one word works best)");
      }
      return;
    }
    if (shift) return;
    if (k === "Enter") { e.preventDefault(); addMindSibling(); return; }
    if (k === "Insert") {
      e.preventDefault();
      if (!mindMap.nodes.length) { addMindNode(); return; }
      const parent = sel || root;
      if (parent && root) addMindBranchUnder(parent, root, "Branch keyword (one word works best)");
      return;
    }
    if (k === "F2") {
      if (sel) { e.preventDefault(); editMindNode(sel.id); }
      return;
    }
    if (k === "Delete" || k === "Backspace") {
      e.preventDefault();
      if (sel) deleteMindNode(sel.id); else toast("Select a node first.");
      return;
    }
    if (k === "ArrowLeft") {
      e.preventDefault();
      if (sel && sel.parent) mindMoveSel(sel.parent);
      return;
    }
    if (k === "ArrowRight") {
      e.preventDefault();
      if (!sel) return;
      const kids = mindMap.nodes.filter((x) => x.parent === sel.id);
      if (sel.collapsed && kids.length) { mindExpandSelected(); return; }
      if (kids.length) mindMoveSel(kids[0].id);
      return;
    }
    if (k === "ArrowUp" || k === "ArrowDown") {
      e.preventDefault();
      if (!sel) return;
      if (!sel.parent) {
        const mains = mindMap.nodes.filter((x) => x.parent === sel.id);
        if (mains.length) mindMoveSel((k === "ArrowDown" ? mains[0] : mains[mains.length - 1]).id);
        return;
      }
      const moves = mindMap.nodes.filter((x) => x.parent === sel.parent);
      const i = moves.findIndex((x) => x.id === sel.id);
      const j = i + (k === "ArrowDown" ? 1 : -1);
      if (i >= 0 && j >= 0 && j < moves.length) mindMoveSel(moves[j].id);
      return;
    }
  });
  function renderZettels() {
    const list = $("zettellist");
    if (!list) return;
    const rows = zettelsCache.slice().reverse();
    const count = $("zettelcount");
    if (count) count.textContent = rows.length ? "(" + rows.length + ")" : "";
    list.innerHTML = rows.length
      ? rows.map((z) => {
          const tags = (z.tags || []).map((t) => "#" + esc(t)).join(" ");
          const links = (z.links || []).map((l) => "[[" + esc(l) + "]]").join(" ");
          // backlinks
          const back = zettelsCache.filter((x) => (x.links || []).includes(z.id))
            .map((x) => x.id);
          const place = (z.source && (z.source.book || z.source.chapter_title))
            ? esc([z.source.book, z.source.chapter_title].filter(Boolean).join(" · "))
            : "";
          return `<div class="markcard" data-zettel="${esc(z.id)}">
            <div class="q"><b>${esc(z.title || z.id)}</b></div>
            ${z.body ? `<div class="n">${esc(z.body)}</div>` : ""}
            ${tags ? `<div class="n" style="font-size:12px;opacity:.8">${tags}</div>` : ""}
            ${links ? `<div class="n" style="font-size:12px;opacity:.8">links: ${links}</div>` : ""}
            ${back.length ? `<div class="n" style="font-size:12px;opacity:.8">backlinks: ${back.map((b) => "[[" + esc(b) + "]]").join(" ")}</div>` : ""}
            ${place ? `<div class="foot"><span class="kind">${place}</span></div>` : ""}
            <div class="foot">
              <span class="kind">${esc(z.id)}</span>
              <span class="acts">
                <button class="rm" data-editzettel="${esc(z.id)}" title="Edit">Edit</button>
                <button class="rm" data-rmzettel="${esc(z.id)}" title="Delete">Delete</button>
              </span>
            </div>
          </div>`;
        }).join("")
      : '<div class="noteempty">No zettels yet. Add one idea per note.</div>';
    document.querySelectorAll("[data-zettels]").forEach((a) => {
      a.href = "/api/reader/export-zettels?fmt=" + a.dataset.zettels;
    });
  }

  function openZettelDialog(z) {
    const dlg = $("zetteldlg");
    if (!dlg) return;
    zettelEditing = z && z.id ? z.id : null;
    $("ztitle").textContent = zettelEditing ? "Edit zettel" : "New zettel";
    $("ztitlein").value = (z && z.title) || "";
    $("zbody").value = (z && (z.body || z.text)) || "";
    $("ztags").value = (z && (z.tags || []).join(" ")) || "";
    $("zlinks").value = (z && (z.links || []).join(" ")) || "";
    const src = (z && z.source) || {};
    $("zsub").textContent = src.book ? (src.book + (src.chapter_title ? " · " + src.chapter_title : "")) : "";
    dlg.classList.add("on");
    setTimeout(() => $("ztitlein").focus(), 30);
  }

  function closeZettelDialog() {
    const dlg = $("zetteldlg");
    if (dlg) dlg.classList.remove("on");
    zettelEditing = null;
  }

  async function saveZettelDialog() {
    const title = $("ztitlein").value.trim();
    const body = $("zbody").value.trim();
    if (!title && !body) { toast("Write a title or some text first."); return; }
    const tags = $("ztags").value.trim().split(/\s+/).filter(Boolean);
    const links = $("zlinks").value.trim().split(/\s+/).filter(Boolean);
    const editing = zettelEditing;
    try {
      if (editing) {
        await api("/api/reader/zettel", { op: "update", id: editing,
          patch: { title: title, body: body, tags: tags, links: links } });
      } else {
        await api("/api/reader/zettel", { op: "add",
          zettel: { title: title, body: body, tags: tags, links: links,
            source: currentZettelSource() } });
      }
      await refreshZettels();
      closeZettelDialog();
      toast(editing ? "Zettel updated." : "Zettel saved.");
    } catch (err) { toast(err.message); }
  }

  function currentZettelSource() {
    try {
      return { key: KEY, book: (typeof M !== "undefined" && M && M.title) ? M.title : "",
        chapter: cur, chapter_title: currentTitle() };
    } catch (e) { return {}; }
  }

  async function removeZettel(id) {
    if (!confirm("Delete this zettel?")) return;
    try {
      await api("/api/reader/zettel", { op: "delete", id: id });
      await refreshZettels();
      toast("Zettel deleted.");
    } catch (err) { toast(err.message); }
  }

  /* ------------------------------ start ------------------------------ */
  function fmtNote(f) {
    return {
      EPUB: "Reflowable, keeps the book's own styling",
      AZW3: "Kindle format, unpacked by Calibre",
      MOBI: "Kindle format, unpacked by Calibre",
      PDF: "Fixed pages, text when it can be extracted",
    }[f] || "Readable format";
  }

  function showFormats(list, current) {
    $("fmtlist").innerHTML = list.map((f) => `
      <button class="fmtch" data-bfmt="${esc(f)}">
        <b>${esc(f)}${f === current ? " · recommended" : ""}</b>
        <span>${esc(fmtNote(f))}</span>
      </button>`).join("");
    $("fmtpick").classList.add("on");
  }

  function showShelf() {
    document.title = "Reader · Calibre Crawler";
    page.classList.remove("spread");
    scroller.classList.remove("spread");
    page.classList.add("empty");
    $("pos").textContent = "—";
    page.innerHTML = `<div class="shelf" id="extshelf">
      <h1>Reader</h1>
      <p>Open a book from the library, or any EPUB, MOBI, AZW3 or PDF on this
         computer. Highlights, notes, translation and progress work the same way
         for both.</p>
      <div class="dropzone" id="extdrop"
           style="border:2px dashed var(--line);border-radius:10px;padding:18px 12px;
                  text-align:center;margin-bottom:12px;transition:border-color .15s,background .15s">
        <p style="margin:0 0 4px;font-weight:600">Drop a book here</p>
        <p style="margin:0 0 10px;font-size:12px;color:var(--muted)">
          EPUB, MOBI, AZW3 or PDF — or pick one:</p>
        <div class="extacts" style="justify-content:center">
          <button class="primary" id="extbrowse">Browse…</button>
          <span style="color:var(--muted);font-size:12px">or</span>
          <label class="pick">Choose a file…
            <input type="file" id="extfile" accept=".epub,.mobi,.azw3,.pdf">
          </label>
        </div>
      </div>
      <label class="extrow">Path on this computer
        <input id="extpath" type="text" spellcheck="false"
               placeholder="D:\\Books\\Some book.epub">
      </label>
      <div class="extacts">
        <button id="extopen">Open this path</button>
      </div>
      <p class="msg" id="extmsg"></p>
      <div class="extacts" style="align-items:center;gap:8px">
        <button id="clearimports">Clear imported books</button>
        <span class="msg" id="importmsg"></span>
      </div>
      <p><a href="/">Back to the library</a> · built by
        <a href="https://linktr.ee/hitechpanchal" target="_blank"
           rel="noopener noreferrer">@hitechpanchal</a></p>
    </div>`;
    $("extopen").onclick = openExtPath;
    $("extbrowse").onclick = browseExt;
    $("extpath").addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); openExtPath(); }
    });
    $("extfile").onchange = uploadExt;
    $("clearimports").onclick = clearImports;
    showImports();
    $("extpath").focus();
    wireDropZone();
  }

  async function openExtPath() {
    const path = ($("extpath").value || "").trim();
    const msg = $("extmsg");
    if (!path) { msg.textContent = "Paste the full path of a book first."; return; }
    msg.textContent = "Opening…";
    try {
      const res = await fetch("/api/reader/external", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: path }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not open that file.");
      location.href = "/reader?key=" + encodeURIComponent(data.key);
    } catch (e) {
      msg.textContent = e.message;
    }
  }

  async function uploadExt() {
    const file = $("extfile").files && $("extfile").files[0];
    if (file) await uploadFile(file);
  }

  async function uploadFile(file) {
    const msg = $("extmsg");
    if (!file) return;
    msg.textContent = "Copying " + file.name + "…";
    try {
      const res = await fetch("/api/reader/upload?name=" + encodeURIComponent(file.name), {
        method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "That upload failed.");
      location.href = "/reader?key=" + encodeURIComponent(data.key);
    } catch (e) {
      msg.textContent = e.message;
    }
  }

  // Uploads are the only copies the reader keeps; a book opened by path is
  // read where it lives. Both are offered in one place, so the copies made
  // by the first are shown and can be thrown away without touching originals.
  async function showImports() {
    const msg = $("importmsg");
    if (!msg) return;
    try {
      const res = await fetch("/api/reader/imports");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not read the cache.");
      const mb = (data.bytes / (1024 * 1024)).toFixed(1);
      msg.textContent = data.files
        ? data.files + (data.files === 1 ? " uploaded copy cached" : " uploaded copies cached")
          + " (" + mb + " MB)"
        : "No uploaded copies are cached.";
      $("clearimports").disabled = !data.files;
    } catch (e) {
      msg.textContent = e.message;
    }
  }

  async function clearImports() {
    const msg = $("importmsg");
    const asked = "Delete the cached copies of the books you uploaded? " +
      "Your own files are not touched.";
    if (!confirm(asked)) return;
    msg.textContent = "Clearing…";
    try {
      const res = await fetch("/api/reader/clear-imports", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not clear the cache.");
      toast("Cleared " + (data.files || 0) +
            ((data.files || 0) === 1 ? " imported book." : " imported books."));
      showImports();
    } catch (e) {
      msg.textContent = e.message;
    }
  }

  async function browseExt() {
    const msg = $("extmsg");
    msg.textContent = "Opening the file picker…";
    try {
      const res = await fetch("/api/reader/browse", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const data = await res.json().catch(() => ({}));
      if (data && data.fallback === "upload") {
        msg.textContent = "Native picker unavailable — choose a file to upload.";
        if ($("extfile")) $("extfile").click();
        return;
      }
      if (!res.ok || !data.path) throw new Error(data.error || "No file chosen.");
      $("extpath").value = data.path;
      await openExtPath();
    } catch (e) {
      msg.textContent = e.message;
      // Fall back to the upload picker when the native dialog fails.
      if ($("extfile")) $("extfile").click();
    }
  }

  function wireDropZone() {
    const drop = $("extdrop");
    if (!drop) return;
    const prevent = (e) => { e.preventDefault(); e.stopPropagation(); };
    ["dragenter", "dragover", "dragleave", "drop"].forEach((ev) =>
      drop.addEventListener(ev, prevent, false));
    drop.addEventListener("dragover", () => {
      drop.style.borderColor = "var(--accent)";
      drop.style.background = "var(--accent-soft)";
    });
    drop.addEventListener("dragleave", () => {
      drop.style.borderColor = "var(--line)";
      drop.style.background = "";
    });
    drop.addEventListener("drop", (e) => {
      drop.style.borderColor = "var(--line)";
      drop.style.background = "";
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) uploadFile(files[0]);
    });
    // also accept drops anywhere on the shelf card
    const shelf = $("extshelf");
    if (shelf) {
      ["dragenter", "dragover", "dragleave", "drop"].forEach((ev) =>
        shelf.addEventListener(ev, prevent, false));
      shelf.addEventListener("drop", (e) => {
        const files = e.dataTransfer && e.dataTransfer.files;
        if (files && files.length) uploadFile(files[0]);
      });
    }
  }

  function fail(msg) {
    page.classList.add("empty");
    page.innerHTML = `<h2 style="font:600 17px var(--ui)">Reader</h2>
      <p style="font:14px/1.6 var(--ui)">${esc(msg)}</p>
      <p style="font:14px/1.6 var(--ui)"><a href="/">Back to the library</a></p>`;
    $("pos").textContent = "—";
  }

  /* ============================== PDF pages ==========================
     A real page reader rather than the old reflow-only fallback: PDF.js
     draws the page and its text layer, so the sheet looks like the sheet,
     text can be selected and copied, and highlights, notes and vocabulary
     work the way they do in an EPUB. Reflow stays as an option. */
  const PDF_COLOR = { yellow: "#FFD84D", green: "#8FDD8F", blue: "#8FC0F5", pink: "#F5A6C8" };
  const PDF_LAYOUT_KEY = "crawlerPdfLayout";
  const PDF_ZOOM_KEY = "crawlerPdfZoom";
  const PDF_MODE_KEY = "crawlerPdfMode:" + KEY;
  const PDF_PAGE_KEY = "crawlerPdfPage:" + KEY;
  let PDF = null;            // the open page reader
  let pdfLibMod = null;      // PDF.js, imported once
  let pendingPdf = null;     // a selection waiting for highlight / snapshot
  let pdfFindState = { q: "", pages: [], at: -1 };
  let pdfScrollTimer = 0;

  function pdfStored(key, fallback) {
    try { const v = localStorage.getItem(key); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function pdfStore(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, String(value));
    } catch (e) {}
  }

  // A hidden tab suspends requestAnimationFrame, and PDF.js schedules page
  // drawing on it: a render started while the window is in the background
  // would sit half-finished until the reader looked at it again. Keep the
  // drawing clock running on a timer in that one case.
  const pdfRaf = window.requestAnimationFrame
    ? window.requestAnimationFrame.bind(window) : null;
  window.requestAnimationFrame = function (fn) {
    if (pdfRaf && document.hidden) return setTimeout(() => fn(performance.now()), 16);
    return pdfRaf ? pdfRaf(fn) : setTimeout(() => fn(performance.now()), 16);
  };

  async function pdfEngine() {
    if (!pdfLibMod) {
      pdfLibMod = await import("/vendor/pdfjs/pdf.min.mjs");
      pdfLibMod.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
    }
    return pdfLibMod;
  }

  /* ---------------------------- opening a PDF ----------------------- */
  async function pdfOpenPageView() {
    document.documentElement.classList.add("pdfmode");
    document.documentElement.classList.remove("pdfreflow");
    scroller.classList.add("pdfmode");
    try { syncModeBadge(); } catch (e) {}
    $("pdfbar").hidden = false;
    $("pdfbar").classList.remove("reflowonly");
    $("pdfview").hidden = false;
    page.hidden = true;
    $("pdfview").innerHTML = '<div class="pdfstatus">Opening the PDF…</div>';
    // A book can hold an EPUB and a PDF; the manifest's URL names the book,
    // and bfmt is what selects the PDF file itself.
    const fileUrl = M.file_url +
      (BFMT ? "&bfmt=" + encodeURIComponent(BFMT) : "");
    try {
      const lib = await pdfEngine();
      const task = lib.getDocument({
        url: fileUrl,
        cMapUrl: "/vendor/pdfjs/cmaps/",
        cMapPacked: true,
        standardFontDataUrl: "/vendor/pdfjs/standard_fonts/",
      });
      // Password-protected PDFs: PDF.js asks here. Reason 1 is the first
      // try, reason 2 is a wrong password. Cancel stops the load instead of
      // leaving the opening message on screen.
      task.onPassword = (updatePassword, reason) => {
        const msg = reason === 1
          ? "This PDF is password protected. Enter the password:"
          : "That password was not right. Enter the PDF password again:";
        const pw = window.prompt(msg, "");
        if (pw === null) { task.destroy(); return; }
        updatePassword(pw);
      };
      const doc = await task.promise;
      const savedLayout = pdfStored(PDF_LAYOUT_KEY, "single");
      const savedZoom = pdfStored(PDF_ZOOM_KEY, "fit-page");
      PDF = {
        doc,
        num: 1,
        rot: 0,
        layout: ["single", "facing", "continuous"].includes(savedLayout) ? savedLayout : "single",
        zoom: savedZoom || "fit-page",
        entries: new Map(),
        io: null,
        stage: null,
        token: 0,
        text: new Map(),
      };
      const wanted = Math.max(1, parseInt(pdfStored(PDF_PAGE_KEY, "1"), 10) || 1);
      PDF.num = Math.min(doc.numPages, wanted);
      pdfWirePdfDoc();
      pdfSyncControls();
      await pdfRebuild(PDF.num);
      pdfRenderOutline();
      pdfRenderThumbs();
    } catch (e) {
      const detail = (e && (e.message || e.name)) || "unknown error";
      $("pdfview").innerHTML = '<div class="pdfstatus">This PDF could not be drawn here (' +
        esc(detail) + ').<br><a href="' + esc(fileUrl) +
        '" target="_blank" rel="noopener">Open it in the browser\'s PDF viewer ↗</a>' +
        '<br><br><button id="pdfretry">Try again</button></div>';
      if ($("pdfretry")) $("pdfretry").onclick = () => location.reload();
      const b = $("pdftoview"); if (b) b.disabled = true;
    }
  }

  function pdfWirePdfDoc() {
    const view = $("pdfview");
    if (!view || view._pdfWired) return;
    view._pdfWired = true;
    view.addEventListener("click", (e) => {
      const hit = e.target.closest("[data-ann]");
      if (!hit) return;
      const ann = st.annotations.find((a) => a.id === hit.dataset.ann);
      if (!ann) return;
      showAnnPop({ ann }, e.clientX, e.clientY);
    });
    view.addEventListener("scroll", () => {
      if (!PDF || PDF.layout !== "continuous") return;
      clearTimeout(pdfScrollTimer);
      pdfScrollTimer = setTimeout(() => {
        if (!PDF) return;
        pdfRenderWindow();
        const top = view.getBoundingClientRect().top + 50;
        let best = 1;
        for (const entry of PDF.entries.values()) {
          const r = entry.el.getBoundingClientRect();
          if (r.top <= top && r.bottom >= top) { best = entry.n; break; }
          if (r.top > top) { best = entry.n; break; }
          best = entry.n;
        }
        if (best !== PDF.num) {
          PDF.num = best;
          pdfUpdateChrome();
          pdfSavePage();
        }
      }, 140);
    });
  }

  /* ---------------------------- layout / zoom ----------------------- */
  function pdfScaleFor(baseW, baseH) {
    const view = $("pdfview");
    const availW = Math.max(180, (view ? view.clientWidth : 900) - 48);
    const availH = Math.max(180, (view ? view.clientHeight : 640) - 62);
    const across = PDF.layout === "facing" ? 2 : 1;
    const w = availW / across;
    if (PDF.zoom === "fit-page") {
      return PDF.layout === "continuous" ? w / baseW : Math.min(w / baseW, availH / baseH);
    }
    if (PDF.zoom === "fit-width") return w / baseW;
    if (PDF.zoom === "actual") return 1;
    const pct = parseFloat(PDF.zoom);
    return (isFinite(pct) && pct > 0 ? pct : 100) / 100;
  }

  function pdfMakeFrame(n, base, scale) {
    const width = base.width * scale, height = base.height * scale;
    const el = document.createElement("div");
    el.className = "pdfpage";
    el.dataset.page = String(n);
    el.style.width = width + "px";
    el.style.height = height + "px";
    const canvas = document.createElement("canvas");
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    const textEl = document.createElement("div");
    textEl.className = "textLayer";
    const hlEl = document.createElement("div");
    hlEl.className = "pdfhl";
    el.append(canvas, textEl, hlEl);
    if (PDF.layout === "continuous") {
      const label = document.createElement("div");
      label.className = "pdfpageno";
      label.textContent = "Page " + n;
      el.appendChild(label);
    }
    const entry = { n, el, canvas, textEl, hlEl, base, scale, vp: null, busy: false, done: false };
    el._pdfEntry = entry;
    PDF.entries.set(n, entry);
    return entry;
  }

  // PDF.js 4's TextLayer proved to be a stream that can sit unresolved in a
  // workerd-less page, leaving the sheet drawn but the status bar stuck. The
  // text model is simple enough to place ourselves: one transparent span per
  // run, at the exact spot the PDF puts it, so selection and copy still work.
  async function pdfBuildTextLayer(pageObj, vp, container) {
    const tc = await pageObj.getTextContent();
    const styles = tc.styles || {};
    const frag = document.createDocumentFragment();
    for (const item of tc.items) {
      const str = item.str || "";
      if (!str) continue;
      const st = styles[item.fontName] || {};
      // `vp.transform` already flips PDF's y-up space into screen y-down
      // space, so tx[5] is the baseline measured from the top of the page.
      // Subtracting the font ascent (not the whole em box) puts the span's
      // text exactly where the drawn glyphs are; the old `vp.height - tx[5]`
      // mirrored the layer and made selections land on a different line.
      const tx = pdfLibMod.Util.transform(vp.transform, item.transform);
      const size = Math.hypot(tx[2], tx[3]) || item.height || 10;
      const angle = Math.abs(tx[1]) < 1e-6 ? 0 : Math.atan2(tx[1], tx[0]);
      let ascent = size;
      if (st.ascent) ascent = st.ascent * size;
      else if (st.descent) ascent = (1 + st.descent) * size;
      let left = tx[4];
      let top = tx[5] - ascent;
      if (angle) {
        left += ascent * Math.sin(angle);
        top -= ascent * Math.cos(angle);
      }
      const span = document.createElement("span");
      span.textContent = str;
      span.style.left = left + "px";
      span.style.top = top + "px";
      span.style.fontSize = size + "px";
      span.style.fontFamily = st.fontFamily || "sans-serif";
      if (angle) span.style.transform = "rotate(" + angle + "rad)";
      const target = (item.width || 0) * vp.scale;
      if (target > 1) span.style.width = target + "px";
      frag.appendChild(span);
    }
    container.textContent = "";
    container.appendChild(frag);
  }

  async function pdfBuildLinkLayer(pageObj, vp, entry) {
    if (!entry || !entry.el) return;
    if (entry.linkEl) { try { entry.linkEl.remove(); } catch (e) {} entry.linkEl = null; }
    let annots = [];
    try { annots = await pageObj.getAnnotations({ intent: "display" }); } catch (e) { return; }
    if (!annots || !annots.length) return;
    const layer = document.createElement("div");
    layer.className = "pdfLinkLayer";
    layer.style.position = "absolute";
    layer.style.left = "0";
    layer.style.top = "0";
    layer.style.width = vp.width + "px";
    layer.style.height = vp.height + "px";
    layer.style.pointerEvents = "none";
    let any = false;
    for (const a of annots) {
      if (a.subtype !== "Link") continue;
      const rect = (typeof vp.convertToViewportRectangle === "function")
        ? vp.convertToViewportRectangle(a.rect) : a.rect;
      const x1 = Math.min(rect[0], rect[2]);
      const y1 = Math.min(rect[1], rect[3]);
      const x2 = Math.max(rect[0], rect[2]);
      const y2 = Math.max(rect[1], rect[3]);
      if (x2 - x1 < 2 || y2 - y1 < 2) continue;
      const link = document.createElement("a");
      link.className = "pdfLink";
      link.style.position = "absolute";
      link.style.left = x1 + "px";
      link.style.top = y1 + "px";
      link.style.width = (x2 - x1) + "px";
      link.style.height = (y2 - y1) + "px";
      link.style.pointerEvents = "auto";
      link.style.display = "block";
      if (a.url) {
        link.href = a.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.title = a.url;
      } else if (a.dest != null) {
        link.href = "#";
        link.addEventListener("click", (e) => {
          e.preventDefault();
          pdfGoToDest(a.dest).catch(() => {});
        });
      } else {
        continue;
      }
      layer.appendChild(link);
      any = true;
    }
    if (!any) return;
    entry.el.appendChild(layer);
    entry.linkEl = layer;
  }

  async function pdfGoToDest(dest) {
    if (!PDF || !PDF.doc) return;
    let d = dest;
    try {
      if (typeof dest === "string") {
        d = await PDF.doc.getDestination(dest);
      }
    } catch (e) { d = null; }
    if (!Array.isArray(d) || !d.length) return;
    const ref = d[0];
    let pageIndex = -1;
    try {
      if (ref && typeof ref === "object") {
        pageIndex = await PDF.doc.getPageIndex(ref);
      } else if (typeof ref === "number") {
        pageIndex = ref;
      }
    } catch (e) { pageIndex = -1; }
    if (pageIndex < 0) return;
    const n = pageIndex + 1;
    if (n >= 1 && n <= PDF.doc.numPages) pdfGoto(n, null, true);
  }

  async function pdfRenderEntry(entry) {
    if (!PDF || !entry || entry.busy || entry.done) return;
    entry.busy = true;
    try {
      const pageObj = await PDF.doc.getPage(entry.n);
      const base = pageObj.getViewport({ scale: 1, rotation: PDF.rot });
      const scale = pdfScaleFor(base.width, base.height);
      const vp = pageObj.getViewport({ scale, rotation: PDF.rot });
      entry.base = base; entry.scale = scale; entry.vp = vp;
      entry.el.style.width = vp.width + "px";
      entry.el.style.height = vp.height + "px";
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      entry.canvas.style.width = vp.width + "px";
      entry.canvas.style.height = vp.height + "px";
      entry.canvas.width = Math.max(1, Math.floor(vp.width * dpr));
      entry.canvas.height = Math.max(1, Math.floor(vp.height * dpr));
      const ctx = entry.canvas.getContext("2d", { alpha: false });
      await pageObj.render({
        canvasContext: ctx,
        viewport: vp,
        background: "#ffffff",
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
      }).promise;
      entry.textEl.textContent = "";
      entry.textEl.style.setProperty("--scale-factor", String(vp.scale));
      try { await pdfBuildTextLayer(pageObj, vp, entry.textEl); } catch (e) {}
      try { await pdfBuildLinkLayer(pageObj, vp, entry); } catch (e) {}
      entry.done = true;
      pdfPaintHighlights();
      if (pdfFindState.q) pdfMarkFind(entry.n, pdfFindState.q);
    } catch (e) {
      // A zoom or turn can cancel a draw that was already in progress.
    } finally {
      entry.busy = false;
    }
  }

  function pdfReleaseEntry(entry) {
    if (!entry || !entry.done) return;
    entry.done = false;
    entry.canvas.width = 0;
    entry.canvas.height = 0;
    entry.textEl.textContent = "";
    if (entry.linkEl) { try { entry.linkEl.remove(); } catch (e) {} entry.linkEl = null; }
  }

  // Only the pages around the viewport are drawn, and a page that has been
  // left far behind gives its bitmap back: a 600-page PDF must not keep 600
  // canvases alive. This is explicit rather than an IntersectionObserver,
  // which reported the whole document visible in a background tab.
  function pdfRenderWindow() {
    if (!PDF || PDF.layout !== "continuous" || !PDF.stage) return;
    const view = $("pdfview");
    const top = view.scrollTop - 400;
    const bottom = view.scrollTop + view.clientHeight + 900;
    for (const entry of PDF.entries.values()) {
      // Until the browser has laid the column out every frame sits at 0,
      // which would look like "all pages are on screen". Skip those.
      if (entry.el.offsetHeight < 10) continue;
      const et = entry.el.offsetTop;
      const eb = et + entry.el.offsetHeight;
      if (eb >= top && et <= bottom) {
        if (!entry.done && !entry.busy) pdfRenderEntry(entry);
      } else if (entry.done && (eb < top - 1600 || et > bottom + 1600)) {
        pdfReleaseEntry(entry);
      }
    }
  }

  async function pdfBuildContinuous(token) {
    for (let n = 1; n <= PDF.doc.numPages; n++) {
      const pageObj = await PDF.doc.getPage(n);
      if (token !== PDF.token) return;
      const base = pageObj.getViewport({ scale: 1, rotation: PDF.rot });
      const entry = pdfMakeFrame(n, base, pdfScaleFor(base.width, base.height));
      PDF.stage.appendChild(entry.el);
    }
    pdfPaintHighlights();
    // A first paint once the column exists, then the scroll handler takes over.
    requestAnimationFrame(() => pdfRenderWindow());
    setTimeout(() => pdfRenderWindow(), 160);
  }

  async function pdfRebuild(keepPage) {
    if (!PDF) return;
    const n = Math.max(1, Math.min(PDF.doc.numPages, Number(keepPage) || PDF.num || 1));
    if (PDF.io) { try { PDF.io.disconnect(); } catch (e) {} PDF.io = null; }
    PDF.entries.clear();
    const view = $("pdfview");
    view.innerHTML = "";
    const stage = document.createElement("div");
    stage.id = "pdfstage";
    stage.className = PDF.layout;
    view.appendChild(stage);
    PDF.stage = stage;
    PDF.num = n;
    const token = ++PDF.token;
    if (PDF.layout === "continuous") {
      await pdfBuildContinuous(token);
      if (token !== PDF.token) return;
      pdfUpdateChrome();
      pdfSyncControls();
      const entry = PDF.entries.get(n);
      if (entry) view.scrollTop = Math.max(0, entry.el.offsetTop - 14);
      pdfRenderWindow();
      pdfSavePage();
      return;
    }
    const nums = PDF.layout === "facing"
      ? [n, n + 1 <= PDF.doc.numPages ? n + 1 : 0]
      : [n];
    for (const num of nums) {
      if (!num) continue;
      const pageObj = await PDF.doc.getPage(num);
      if (token !== PDF.token) return;
      const base = pageObj.getViewport({ scale: 1, rotation: PDF.rot });
      const entry = pdfMakeFrame(num, base, pdfScaleFor(base.width, base.height));
      stage.appendChild(entry.el);
      await pdfRenderEntry(entry);
    }
    if (token !== PDF.token) return;
    pdfUpdateChrome();
    pdfSyncControls();
    pdfSavePage();
  }

  async function pdfGoto(n, annId, quiet) {
    if (!PDF) return;
    n = Math.max(1, Math.min(PDF.doc.numPages, Number(n) || 1));
    if (PDF.layout === "continuous") {
      PDF.num = n;
      const entry = PDF.entries.get(n);
      if (entry) {
        const view = $("pdfview");
        view.scrollTop = Math.max(0, entry.el.offsetTop - 14);
        await pdfRenderEntry(entry);
        pdfRenderWindow();
      }
      pdfUpdateChrome();
      pdfSyncControls();
      if (!quiet) pdfSavePage();
    } else if (n === PDF.num && PDF.entries.size) {
      pdfUpdateChrome();
      if (!quiet) pdfSavePage();
    } else {
      await pdfRebuild(n);
    }
    if (annId) setTimeout(() => pdfShowAnn(annId), 100);
  }

  function pdfStep(dir) {
    if (!PDF) return;
    if (PDF.layout === "continuous") {
      const view = $("pdfview");
      const max = Math.max(0, view.scrollHeight - view.clientHeight);
      if (dir > 0 && view.scrollTop < max - 4) recPage();
      view.scrollBy({ top: dir * view.clientHeight * 0.9, behavior: "smooth" });
      return;
    }
    const step = PDF.layout === "facing" ? 2 : 1;
    const next = Math.max(1, Math.min(PDF.doc.numPages, PDF.num + dir * step));
    if (next > PDF.num) recPage();
    pdfGoto(next);
  }

  function pdfSetZoom(value) {
    if (!PDF) return;
    PDF.zoom = String(value);
    pdfStore(PDF_ZOOM_KEY, PDF.zoom);
    const sel = $("pdfzoom");
    if (sel) {
      if (![...sel.options].some((o) => o.value === String(value))) {
        const opt = document.createElement("option");
        opt.value = String(value);
        opt.textContent = value + "%";
        sel.appendChild(opt);
      }
      sel.value = String(value);
    }
    pdfRebuild(PDF.num);
  }

  function pdfZoomStep(factor) {
    if (!PDF) return;
    const entry = PDF.entries.get(PDF.num);
    let scale = 1;
    if (entry && entry.vp) scale = entry.vp.scale;
    else if (entry) scale = pdfScaleFor(entry.base.width, entry.base.height);
    const pct = Math.max(10, Math.min(800, Math.round(scale * 100 * factor)));
    pdfSetZoom(pct);
  }

  function pdfUpdateChrome() {
    if (!PDF) return;
    const total = PDF.doc.numPages || 1;
    const pct = Math.min(100, Math.round((PDF.num / total) * 100));
    if ($("pos")) $("pos").textContent = PDF.num + " / " + total + " · " + pct + "%";
    if ($("sfill")) $("sfill").style.width = pct + "%";
    if ($("stpage")) $("stpage").textContent =
      "Page " + PDF.num + " of " + total + " · " + pct + "% of the PDF";
    const inp = $("pdfpage");
    if (inp) {
      inp.max = String(total);
      if (document.activeElement !== inp) inp.value = String(PDF.num);
    }
    if ($("pdfpagecount")) $("pdfpagecount").textContent = "/ " + total;
    document.querySelectorAll("#pdfthumbs .pdfthumb").forEach((el) => {
      el.classList.toggle("active", parseInt(el.dataset.page, 10) === PDF.num);
    });
    const step = PDF.layout === "facing" ? 2 : 1;
    if ($("pdfprev")) $("pdfprev").disabled = PDF.num <= 1;
    if ($("pdfnext")) $("pdfnext").disabled = PDF.num + step > total;
  }

  function pdfSyncControls() {
    if (!PDF) return;
    const z = $("pdfzoom");
    if (z && [...z.options].some((o) => o.value === PDF.zoom)) z.value = PDF.zoom;
    const l = $("pdflayout");
    if (l) l.value = PDF.layout;
    const b = $("pdftoview");
    if (b) {
      b.dataset.mode = "reflow";
      b.textContent = "Reflow text";
      b.disabled = !!M.native;
      b.title = M.native ? "This PDF has no text layer to reflow"
                         : "Read this PDF as reflowed text";
    }
  }

  function pdfSavePage() {
    if (!PDF) return;
    pdfStore(PDF_PAGE_KEY, String(PDF.num));
    try {
      fetch("/api/reader/position", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: KEY, chapter: PDF.num, offset: 0,
                               total: PDF.doc.numPages,
                               percent: PDF.num / PDF.doc.numPages }),
        keepalive: true,
      });
    } catch (e) {}
  }

  /* ---------------------------- highlights -------------------------- */
  function pdfRotateRect(r, rot) {
    const { x, y, w, h } = r;
    if (rot === 90) return { x: 1 - y - h, y: x, w: h, h: w };
    if (rot === 180) return { x: 1 - x - w, y: 1 - y - h, w, h };
    if (rot === 270) return { x: y, y: 1 - x - w, w: h, h: w };
    return { x, y, w, h };
  }
  function pdfToBaseRect(r, rot) {
    if (rot === 90) return { x: r.y, y: 1 - r.x - r.w, w: r.h, h: r.w };
    if (rot === 180) return pdfRotateRect(r, 180);
    if (rot === 270) return { x: 1 - r.y - r.h, y: r.x, w: r.h, h: r.w };
    return { x: r.x, y: r.y, w: r.w, h: r.h };
  }
  function pdfFromBaseRect(r, rot) { return pdfRotateRect(r, rot); }

  function pdfPaintHighlights() {
    if (!PDF) return;
    for (const entry of PDF.entries.values()) {
      if (!entry.hlEl) continue;
      entry.hlEl.textContent = "";
      for (const ann of st.annotations) {
        if (ann.kind !== "highlight" || !ann.rects || !ann.rects.length) continue;
        if (Number(ann.page) !== entry.n) continue;
        for (const baseRect of ann.rects) {
          const d = pdfFromBaseRect(baseRect, PDF.rot);
          const box = document.createElement("i");
          box.dataset.ann = ann.id;
          box.title = ann.note || ann.quote || "Highlight";
          box.style.left = (d.x * 100) + "%";
          box.style.top = (d.y * 100) + "%";
          box.style.width = (d.w * 100) + "%";
          box.style.height = (d.h * 100) + "%";
          box.style.background = PDF_COLOR[ann.color] || (isHex(ann.color) ? ann.color : PDF_COLOR.yellow);
          entry.hlEl.appendChild(box);
        }
      }
    }
  }

  function pdfShowAnn(id) {
    if (!PDF) return;
    const ann = st.annotations.find((a) => a.id === id);
    if (!ann) return;
    const entry = PDF.entries.get(Number(ann.page));
    const box = entry && entry.hlEl.querySelector('[data-ann="' + id + '"]');
    if (!box) return;
    const r = box.getBoundingClientRect();
    showAnnPop({ ann }, Math.min(window.innerWidth - 30, r.left + r.width / 2),
      Math.max(120, r.top));
    try { box.animate([{ opacity: 0.95 }, { opacity: 0.1 }, { opacity: 0.95 }], { duration: 900 }); }
    catch (e) {}
  }

  function pdfInViewNode(node) {
    if (!node || !PDF) return false;
    const el = node.nodeType === 1 ? node : node.parentElement;
    return !!(el && el.closest && el.closest("#pdfview"));
  }

  function pdfSelectionInfo() {
    if (!PDF) return null;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    if (!pdfInViewNode(range.commonAncestorContainer)) return null;
    const text = sel.toString().replace(/\s+/g, " ").trim();
    if (!text) return null;
    const byPage = new Map();
    let bounds = null;
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      if (!bounds) {
        bounds = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      } else {
        bounds.left = Math.min(bounds.left, r.left);
        bounds.top = Math.min(bounds.top, r.top);
        bounds.right = Math.max(bounds.right, r.right);
        bounds.bottom = Math.max(bounds.bottom, r.bottom);
      }
      for (const entry of PDF.entries.values()) {
        if (!entry.el.isConnected) continue;
        const pr = entry.el.getBoundingClientRect();
        if (r.left >= pr.left - 1 && r.right <= pr.right + 1 &&
            r.top >= pr.top - 1 && r.bottom <= pr.bottom + 1) {
          const display = {
            x: (r.left - pr.left) / pr.width,
            y: (r.top - pr.top) / pr.height,
            w: r.width / pr.width,
            h: r.height / pr.height,
          };
          const list = byPage.get(entry.n) || [];
          list.push(pdfToBaseRect(display, PDF.rot));
          byPage.set(entry.n, list);
          break;
        }
      }
    }
    if (!byPage.size || !bounds) return null;
    return {
      text: text,
      bounds: bounds,
      pages: [...byPage.entries()].map(([n, rects]) => ({ page: n, rects })),
    };
  }

  function pdfSelectionBar() {
    const info = pdfSelectionInfo();
    if (!info) return false;
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return false;
    showSelBar(sel.getRangeAt(0));
    pendingPdf = info;
    const bar = $("selbar");
    if (bar && !bar.querySelector('[data-do="psnap"]')) {
      const btn = document.createElement("button");
      btn.className = "abtn";
      btn.dataset.do = "psnap";
      btn.title = "Copy a snapshot of this passage to the clipboard";
      btn.setAttribute("aria-label", "Snapshot");
      btn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3"/><rect x="8" y="8" width="8" height="8" rx="1"/></svg>';
      bar.appendChild(btn);
    }
    return true;
  }

  async function pdfAddHighlight(color, note, style, lab) {
    const info = pendingPdf;
    if (!info) return;
    const label = lab && lab.cat && lab.label ? lab : null;
    try {
      let state = null;
      for (const piece of info.pages) {
        const data = await api("/api/reader/annotation", {
          key: KEY, op: "add",
          ann: {
            kind: "highlight",
            color: label && label.color ? label.color : color,
            style: (label && label.style) ||
              ((style === "underline" || style === "squiggly") ? style : "highlight"),
            cat: label ? label.cat : "", label: label ? label.label : "",
            preset: label ? label.preset : "",
            chapter: piece.page, chapter_title: "Page " + piece.page,
            quote: info.text.slice(0, 2000), note: note || "",
            page: piece.page, rects: piece.rects,
          },
        });
        state = data.state;
      }
      if (state) st = state;
      pdfPaintHighlights();
      renderMarks();
      window.getSelection().removeAllRanges();
      closeBars();
      toast(note ? "Highlight and note saved." : "Highlight saved.");
    } catch (e) {
      toast(e.message);
    }
  }

  /* ------------------------------ find ------------------------------- */
  async function pdfPageText(n) {
    if (PDF.text.has(n)) return PDF.text.get(n);
    const pageObj = await PDF.doc.getPage(n);
    const tc = await pageObj.getTextContent();
    let out = "";
    for (const item of tc.items) {
      out += item.str || "";
      out += item.hasEOL ? "\n" : " ";
    }
    out = out.replace(/[ \t]+/g, " ").trim();
    PDF.text.set(n, out);
    return out;
  }

  function pdfMarkFind(n, q) {
    const entry = PDF.entries.get(n);
    if (!entry || !entry.textEl || !q) return 0;
    entry.textEl.querySelectorAll("mark.find-hit").forEach((m) => {
      m.replaceWith(document.createTextNode(m.textContent));
    });
    entry.textEl.normalize();
    const ql = q.toLowerCase();
    const walker = document.createTreeWalker(entry.textEl, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let count = 0;
    for (const node of nodes) {
      const text = node.nodeValue || "";
      const low = text.toLowerCase();
      if (low.indexOf(ql) === -1) continue;
      const frag = document.createDocumentFragment();
      let pos = 0, idx = low.indexOf(ql);
      while (idx !== -1) {
        frag.appendChild(document.createTextNode(text.slice(pos, idx)));
        const m = document.createElement("mark");
        m.className = "find-hit";
        m.textContent = text.slice(idx, idx + q.length);
        frag.appendChild(m);
        pos = idx + q.length;
        idx = low.indexOf(ql, pos);
        count++;
      }
      frag.appendChild(document.createTextNode(text.slice(pos)));
      if (node.parentNode) node.parentNode.replaceChild(frag, node);
    }
    return count;
  }

  async function pdfFindStep(dir) {
    const q = (($("findq") && $("findq").value) || "").trim();
    if (!q) return;
    if (pdfFindState.q !== q) {
      pdfFindState = { q, pages: [], at: -1 };
      for (let n = 1; n <= PDF.doc.numPages; n++) {
        const text = await pdfPageText(n);
        const cs = findCase();
        const hay = cs ? text : text.toLowerCase();
        const needle = cs ? q : q.toLowerCase();
        if (hay.includes(needle)) pdfFindState.pages.push(n);
      }
      if (!pdfFindState.pages.length) { toast("No matches in this PDF."); return; }
    }
    if (!pdfFindState.pages.length) return;
    let idx = pdfFindState.pages.indexOf(PDF.num);
    if (idx === -1) idx = dir > 0 ? -1 : pdfFindState.pages.length;
    idx = (idx + dir + pdfFindState.pages.length) % pdfFindState.pages.length;
    const n = pdfFindState.pages[idx];
    await pdfGoto(n);
    const count = pdfMarkFind(n, q);
    toast(count ? count + " match" + (count === 1 ? "" : "es") + " on page " + n + "."
                : "Match on page " + n + ".");
  }

  async function pdfRenderOutline() {
    const pane = $("tocpane");
    if (!pane || !PDF) return;
    let outline = null;
    try { outline = await PDF.doc.getOutline(); } catch (e) {}
    if (!outline || !outline.length) {
      pane.innerHTML = '<div class="noteempty">This PDF has no contents list. Use the page box above.</div>';
      return;
    }
    const rows = [];
    let budget = 400;
    const pageFor = async (dest) => {
      try {
        let d = dest;
        if (typeof d === "string") d = await PDF.doc.getDestination(d);
        if (!Array.isArray(d) || !d.length) return 0;
        const ref = d[0];
        if (typeof ref === "number") return ref + 1;
        if (ref && typeof ref === "object") return (await PDF.doc.getPageIndex(ref)) + 1;
      } catch (e) {}
      return 0;
    };
    const walk = async (items, depth) => {
      for (const item of items) {
        if (budget-- <= 0) return;
        const n = await pageFor(item.dest);
        rows.push('<div class="pdftocrow" style="padding-left:' + (8 + Math.min(4, depth) * 13) + 'px">' +
          (n ? '<button data-pdfgoto="' + n + '" title="Page ' + n + '">' + esc(item.title || ("Page " + n)) + "</button>"
             : '<span>' + esc(item.title || "") + "</span>") + "</div>");
        if (item.items && item.items.length) await walk(item.items, depth + 1);
      }
    };
    await walk(outline, 0);
    pane.innerHTML = rows.join("") || '<div class="noteempty">This PDF has no contents list.</div>';
  }

  async function pdfRenderThumbs() {
    const rail = $("pdfthumbs");
    if (!rail || !PDF) return;
    if (PDF.thumbObs) { try { PDF.thumbObs.disconnect(); } catch (e) {} PDF.thumbObs = null; }
    rail.hidden = false;
    rail.innerHTML = "";
    const total = PDF.doc.numPages || 0;
    for (let n = 1; n <= total; n++) {
      const item = document.createElement("div");
      item.className = "pdfthumb";
      item.dataset.page = String(n);
      item.innerHTML = '<canvas></canvas><span>' + n + '</span>';
      item.onclick = () => { if (PDF) pdfGoto(n); };
      rail.appendChild(item);
    }
    const renderThumb = async (n, canvas) => {
      if (!canvas || canvas.dataset.done) return;
      canvas.dataset.done = "1";
      try {
        const p = await PDF.doc.getPage(n);
        const vp = p.getViewport({ scale: 0.18, rotation: PDF.rot });
        canvas.width = vp.width;
        canvas.height = vp.height;
        const ctx = canvas.getContext("2d");
        await p.render({ canvasContext: ctx, viewport: vp }).promise;
      } catch (e) {}
    };
    const items = Array.from(rail.querySelectorAll(".pdfthumb"));
    items.slice(0, 8).forEach((el) =>
      renderThumb(parseInt(el.dataset.page, 10), el.querySelector("canvas")));
    let scrollTimer = null;
    rail.addEventListener("scroll", () => {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        const rect = rail.getBoundingClientRect();
        items.forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.bottom > rect.top - 240 && r.top < rect.bottom + 240) {
            renderThumb(parseInt(el.dataset.page, 10), el.querySelector("canvas"));
          }
        });
      }, 80);
    }, { passive: true });
    PDF.thumbObs = { disconnect() {} };
    pdfUpdateChrome();
  }

  /* ---------------------------- snapshots --------------------------- */
  function pdfUnion(a, b) {
    if (!a) return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
    return {
      left: Math.min(a.left, b.left), top: Math.min(a.top, b.top),
      right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom),
    };
  }

  async function pdfCopyBlob(blob, what) {
    try {
      if (!navigator.clipboard || !window.ClipboardItem) throw new Error("no clipboard");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      toast(what + " copied to clipboard.");
    } catch (e) {
      try {
        const a = document.createElement("a");
        const url = URL.createObjectURL(blob);
        a.href = url;
        a.download = (M && M.title ? M.title : "page") + "-p" + PDF.num + ".png";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        toast("Clipboard refused the image — saved as a PNG instead.");
      } catch (e2) {
        toast("Could not copy the snapshot.");
      }
    }
  }

  async function pdfCopyRegion(rect) {
    if (!PDF || !rect) return;
    const hits = [];
    for (const entry of PDF.entries.values()) {
      if (!entry.done || !entry.canvas.width || !entry.el.isConnected) continue;
      const r = entry.el.getBoundingClientRect();
      const left = Math.max(rect.left, r.left), top = Math.max(rect.top, r.top);
      const right = Math.min(rect.right, r.right), bottom = Math.min(rect.bottom, r.bottom);
      if (right - left < 1 || bottom - top < 1) continue;
      hits.push({ entry, r, left, top, w: right - left, h: bottom - top });
    }
    if (!hits.length) { toast("Nothing to capture there."); return; }
    let union = null;
    for (const hit of hits) {
      union = pdfUnion(union, { left: hit.left, top: hit.top,
        right: hit.left + hit.w, bottom: hit.top + hit.h });
    }
    const outScale = Math.min(3, Math.max(...hits.map((h) => h.entry.canvas.width / h.r.width)));
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round((union.right - union.left) * outScale));
    out.height = Math.max(1, Math.round((union.bottom - union.top) * outScale));
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    for (const hit of hits) {
      const k = hit.entry.canvas.width / hit.r.width;
      ctx.drawImage(hit.entry.canvas,
        (hit.left - hit.r.left) * k, (hit.top - hit.r.top) * k,
        hit.w * k, hit.h * k,
        (hit.left - union.left) * outScale, (hit.top - union.top) * outScale,
        hit.w * outScale, hit.h * outScale);
    }
    // The highlights belong in the picture, the way they look on the page.
    ctx.globalAlpha = 0.5;
    for (const ann of st.annotations) {
      if (!ann.rects || !ann.rects.length) continue;
      const entry = PDF.entries.get(Number(ann.page));
      if (!entry || !entry.el.isConnected) continue;
      const r = entry.el.getBoundingClientRect();
      for (const baseRect of ann.rects) {
        const d = pdfFromBaseRect(baseRect, PDF.rot);
        const x = r.left + d.x * r.width, y = r.top + d.y * r.height;
        const w = d.w * r.width, h = d.h * r.height;
        const left = Math.max(rect.left, x), top = Math.max(rect.top, y);
        const right = Math.min(rect.right, x + w), bottom = Math.min(rect.bottom, y + h);
        if (right <= left || bottom <= top) continue;
        ctx.fillStyle = PDF_COLOR[ann.color] || (isHex(ann.color) ? ann.color : PDF_COLOR.yellow);
        ctx.fillRect((left - union.left) * outScale, (top - union.top) * outScale,
          (right - left) * outScale, (bottom - top) * outScale);
      }
    }
    ctx.globalAlpha = 1;
    const blob = await new Promise((resolve) => out.toBlob(resolve, "image/png"));
    if (!blob) { toast("Could not make the snapshot."); return; }
    await pdfCopyBlob(blob, hits.length > 1 ? "Snapshot" : "Page snapshot");
  }

  function pdfEndRegion() {
    const ov = $("pdfsnapoverlay");
    if (!ov) return;
    ov.hidden = true;
    $("pdfsnapbox").style.display = "none";
    if (PDF && PDF.snapAC) { try { PDF.snapAC.abort(); } catch (e) {} PDF.snapAC = null; }
    document.documentElement.classList.remove("pdfsnapping");
  }

  function pdfBeginRegion() {
    if (!PDF) return;
    const ov = $("pdfsnapoverlay");
    const box = $("pdfsnapbox");
    if (!ov || !box) return;
    closeBars();
    ov.hidden = false;
    box.style.display = "none";
    document.documentElement.classList.add("pdfsnapping");
    const ac = new AbortController();
    PDF.snapAC = ac;
    let start = null;
    const down = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      start = { x: e.clientX, y: e.clientY };
      box.style.display = "block";
      box.style.left = start.x + "px";
      box.style.top = start.y + "px";
      box.style.width = "0px";
      box.style.height = "0px";
    };
    const move = (e) => {
      if (!start) return;
      const left = Math.min(start.x, e.clientX), top = Math.min(start.y, e.clientY);
      box.style.left = left + "px";
      box.style.top = top + "px";
      box.style.width = Math.abs(e.clientX - start.x) + "px";
      box.style.height = Math.abs(e.clientY - start.y) + "px";
    };
    const up = async (e) => {
      if (!start) return;
      const left = Math.min(start.x, e.clientX), top = Math.min(start.y, e.clientY);
      const w = Math.abs(e.clientX - start.x), h = Math.abs(e.clientY - start.y);
      start = null;
      pdfEndRegion();
      if (w < 6 || h < 6) { toast("Drag a larger rectangle."); return; }
      await pdfCopyRegion({ left, top, right: left + w, bottom: top + h });
    };
    const esc = (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      start = null;
      pdfEndRegion();
    };
    ov.addEventListener("pointerdown", down, { signal: ac.signal });
    window.addEventListener("pointermove", move, { signal: ac.signal });
    window.addEventListener("pointerup", up, { signal: ac.signal });
    window.addEventListener("keydown", esc, { signal: ac.signal, capture: true });
  }

  function pdfSnapshotPage() {
    if (!PDF) return;
    let union = null;
    for (const entry of PDF.entries.values()) {
      if (!entry.done || !entry.el.isConnected) continue;
      const r = entry.el.getBoundingClientRect();
      if (r.width < 2) continue;
      union = pdfUnion(union, { left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
    if (!union) { toast("This page is still drawing — try again in a moment."); return; }
    pdfCopyRegion(union);
  }

  function pdfSnapshotParagraph() {
    if (!pendingPdf) { toast("Select a passage on the page first."); return; }
    const bounds = pendingPdf.bounds;
    closeBars();
    pdfCopyRegion(bounds);
  }

  /* ---------------------------- PDF controls ------------------------ */
  (function pdfChrome() {
    const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
    on("pdfprev", "click", () => pdfStep(-1));
    on("pdfnext", "click", () => pdfStep(1));
    on("pdfpage", "change", () => { if (PDF) pdfGoto(parseInt($("pdfpage").value, 10) || 1); });
    on("pdfpage", "keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); if (PDF) pdfGoto(parseInt($("pdfpage").value, 10) || 1); }
    });
    on("pdfzoomout", "click", () => pdfZoomStep(0.85));
    on("pdfzoomin", "click", () => pdfZoomStep(1.18));
    on("pdfzoom", "change", () => { if (PDF) pdfSetZoom($("pdfzoom").value); });
    on("pdflayout", "change", () => {
      if (!PDF) return;
      PDF.layout = $("pdflayout").value;
      pdfStore(PDF_LAYOUT_KEY, PDF.layout);
      pdfRebuild(PDF.num);
    });
    on("pdfrotate", "click", () => {
      if (!PDF) return;
      PDF.rot = (PDF.rot + 90) % 360;
      pdfRebuild(PDF.num);
    });
    on("pdfcopy", "click", async () => {
      const text = window.getSelection() ? String(window.getSelection()).trim() : "";
      if (!text) { toast("Select some text on the page first."); return; }
      try { await navigator.clipboard.writeText(text); toast("Copied."); }
      catch (e) { toast("Could not copy the text."); }
    });
    on("pdfsnap", "click", (e) => {
      e.stopPropagation();
      const menu = $("pdfsnapmenu");
      if (!menu) return;
      menu.hidden = !menu.hidden;
      $("pdfsnap").setAttribute("aria-expanded", String(!menu.hidden));
    });
    on("pdfsnapmenu", "click", (e) => {
      const btn = e.target.closest("[data-snap]");
      if (!btn) return;
      $("pdfsnapmenu").hidden = true;
      $("pdfsnap").setAttribute("aria-expanded", "false");
      const what = btn.dataset.snap;
      if (what === "region") pdfBeginRegion();
      else if (what === "page") pdfSnapshotPage();
      else pdfSnapshotParagraph();
    });
    on("pdftoview", "click", () => {
      const mode = $("pdftoview").dataset.mode === "page" ? "page" : "reflow";
      pdfStore(PDF_MODE_KEY, mode);
      location.href = "/reader?key=" + ENC +
        (BFMT ? "&bfmt=" + encodeURIComponent(BFMT) : "") + "&view=" + mode;
    });
    on("tocpane", "click", (e) => {
      const btn = e.target.closest("[data-pdfgoto]");
      if (!btn || !PDF) return;
      pdfGoto(parseInt(btn.dataset.pdfgoto, 10) || 1);
      if (window.innerWidth <= 820) $("side").classList.remove("open");
    });
    const selbar = $("selbar");
    if (selbar) selbar.addEventListener("click", (e) => {
      if (!PDF) return;
      if (e.target.closest('[data-do="psnap"]')) pdfSnapshotParagraph();
    });
    document.addEventListener("mousedown", (e) => {
      if (!e.target.closest("#pdfsnapwrap") && $("pdfsnapmenu")) {
        $("pdfsnapmenu").hidden = true;
        $("pdfsnap").setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("mouseup", (e) => {
      if (!PDF) return;
      if (e.target.closest("#selbar,#annpop,#dict,#modal,header,aside,#pdfbar,#pdfsnapoverlay")) return;
      setTimeout(() => {
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed && sel.rangeCount) {
          if (!pdfInViewNode(sel.anchorNode)) return;
          if (!String(sel).trim()) return;
          pdfSelectionBar();
          return;
        }
        if (e.target.closest("#pdfview")) closeBars();
      }, 0);
    });
    document.addEventListener("dblclick", (e) => {
      if (!PDF || !e.target.closest("#pdfview")) return;
      const sel = window.getSelection();
      const word = sel ? String(sel).trim() : "";
      if (word && /^[A-Za-z][A-Za-z'’-]*$/.test(word)) {
        setTimeout(() => lookup(word, word), 10);
      }
    });
    document.addEventListener("keydown", (e) => {
      if (!PDF) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && (e.key === "+" || e.key === "=")) {
        e.preventDefault(); pdfZoomStep(1.18); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "-") {
        e.preventDefault(); pdfZoomStep(0.85); return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "0") {
        e.preventDefault(); pdfSetZoom("fit-page"); return;
      }
      if (e.key === "Home" && !e.altKey && !e.ctrlKey) {
        e.preventDefault(); pdfGoto(1); return;
      }
      if (e.key === "End" && !e.altKey && !e.ctrlKey) {
        e.preventDefault(); pdfGoto(PDF.doc.numPages); return;
      }
    }, true);
  })();

    async function start() {
    await loadCefrWords();
    await loadPresets();
    adoptCustomAppThemes();
    applyPrefs();
    loadSavedAppTheme();
    renderMarks();
    if (!KEY) { showShelf(); return; }
    loadMasterVocab();
    let data = null;
    let offlineBook = null;
    try {
      const res = await fetch("/api/reader/manifest?key=" + ENC +
        (BFMT ? "&bfmt=" + encodeURIComponent(BFMT) : ""));
      data = await res.json().catch(() => ({}));
      if (!res.ok) { fail(data.error || "This book could not be opened."); return; }
    } catch (e) {
      offlineBook = await savedManifest();
      if (!offlineBook) { fail("Could not reach Calibre Crawler."); return; }
    }
    M = data;
    if (offlineBook) {
      // Server or network is gone: use the manifest and state saved on this
      // device, and say so once.
      data = offlineBook.data;
      M = data;
      if (offlineBook.state) st = offlineBook.state;
      noteOffline();
    } else {
      cacheManifest(data);
    }
    st = data.state || st; renderProgressMarks();
    // Folds come back with the book, so another browser sees the same corners.
    adoptServerFolds(st && st.folds);
    // Pick up folds/places added on a phone since the last sync.
    try {
      const miRes = await fetch("/api/reader/moon-import?key=" + ENC);
      const mi = await miRes.json().catch(() => ({}));
      if (mi && mi.state) { st = mi.state; renderProgressMarks(); adoptServerFolds(st && st.folds); }
    } catch (e) {}
    recStart();
    // This book's settings win over the browser-wide copy. On first open the
    // global look is copied to the book so later changes stay book-specific.
    bookPrefsReady = true;
    try {
      const bookPrefs = (st && st.prefs) || {};
      const globalPrefs = prefs();
      const bookPreset = (st && st.preset) || PRESET_DEFAULT_ID;
      if (!bookPrefs || !Object.keys(bookPrefs).length) {
        const defaultFont = data.has_fonts ? "book" : "merriweather";
        const merged = Object.assign({}, globalPrefs, { font: defaultFont, preset: bookPreset });
        delete merged.face;
        savePrefs(merged);
      } else {
        const merged = Object.assign({}, globalPrefs, bookPrefs);
        // The pin is how this browser likes the panel, not a property of the
        // book: a book copy saved while it was unpinned used to unpin it on
        // every open, so the panel started closing itself again.
        merged.sidePinned = !!globalPrefs.sidePinned;
        merged.preset = bookPreset;
        savePrefs(merged);
        // The app theme is one choice for the whole app now, not a property of
        // the book: an older per-book copy must not repaint the shell on open.
      }
    } catch (e) {}
    applyPrefs();
    document.title = (data.title || "Reader") + " · Calibre Crawler";
    $("btitle").textContent = data.title || "Untitled";
    $("bauth").textContent = (data.authors || []).join(", ") +
      (data.library ? " · " + data.library : "") + " · " + (data.format || "");
    const formats = data.formats || [];
    if (formats.length > 1) {
      $("bookfmt").hidden = false;
      $("bookfmt").innerHTML = formats.map((f) =>
        `<option value="${esc(f)}">${esc(f)}</option>`).join("");
      $("bookfmt").value = data.format;
      if (!BFMT) { showFormats(formats, data.format); return; }
    }
    renderToc();
    renderMarks();
    await loadBookCss();

    // PDFs open as pages by default, the way Acrobat shows them. The old
    // reflowed reading remains one click away (and is the only choice for a
    // PDF whose text cannot be trusted); a scan simply has no reflow option.
    if (M.format === "PDF") {
      const asked = (QS.get("view") || "").toLowerCase();
      const saved = pdfStored(PDF_MODE_KEY, "page");
      const wantReflow = asked === "reflow" || (!asked && saved === "reflow");
      if (wantReflow && !M.native && (M.chapters || []).length) {
        pdfStore(PDF_MODE_KEY, "reflow");
        document.documentElement.classList.add("pdfreflow");
        $("pdfbar").hidden = false;
        $("pdfbar").classList.add("reflowonly");
        const b = $("pdftoview");
        if (b) {
          b.dataset.mode = "page";
          b.textContent = "Page view";
          b.disabled = false;
          b.title = "Read this PDF as fixed pages";
        }
      } else {
        pdfStore(PDF_MODE_KEY, "page");
        if (wantReflow && M.native) toast("This PDF is a scan, so it opens as pages.");
        pdfOpenPageView();
        return;
      }
    }

    if (!(M.chapters || []).length) { fail("This book has no readable chapters."); return; }
    const last = st.last && Number(st.last.chapter);
    const at = last && Number(st.last.offset) > 0 ? Number(st.last.offset) : 0;
    openChapter(last || 1, Boolean(last)).then(() => {
      if (at > 0) {
        toast("Back to chapter " + last + ", " + Math.round(at * 100) + "% in");
      }
      showMoonSyncNote(at > 0 ? 2800 : 400);
    });
  }

  // What the Moon+ sync brought in on this launch, said once, then cleared.
  function showMoonSyncNote(delay) {
    const m = (st && st.moon_sync) || {};
    const parts = [];
    if (m.folds) parts.push(m.folds + " new fold" + (m.folds > 1 ? "s" : ""));
    if (m.highlights) {
      parts.push(m.highlights + " new highlight" + (m.highlights > 1 ? "s" : ""));
    }
    if (!parts.length) return;
    setTimeout(() => {
      toast("Moon+ sync: " + parts.join(", "));
      if (m.folds) {
        const fb = document.querySelector('[data-tab="folds"]');
        if (fb) fb.click();
      }
      api("/api/reader/moon-sync", { key: KEY }).catch(() => {});
      delete st.moon_sync;
    }, delay);
  }

  /* ------------------------------ chrome ----------------------------- */
    buildSettings();
    const breezeScaleEl = $("breezeScale");
    if (breezeScaleEl) {
      breezeScaleEl.value = breezeScale();
      breezeScaleEl.addEventListener("change", () => {
        const q = prefs();
        q.breezeScale = breezeScaleEl.value === "ielts" ? "ielts" : "cefr";
        savePrefs(q);
        applyPrefs();
        closeBreezePanel();
      });
    }
    const breezeLevelEl = $("breezeLevel");
    if (breezeLevelEl) {
      breezeLevelEl.value = breezeLevelName();
      breezeLevelEl.addEventListener("change", () => {
        const q = prefs();
        q.breezeLevel = breezeLevelEl.value;
        savePrefs(q);
        applyPrefs();
        closeBreezePanel();
        if (M && cur) refreshBreeze();
      });
    }
    buildAppThemePanel();
    buildCardSet();
  paintKeys();
  syncSetPanel(prefs());
  if (prefs().focusMode && window.__toggleFocusMode) window.__toggleFocusMode(true);

  (function chrome() {
    // Exports live in the Marks, Flashcards and Vocabulary panels; the old
    // toolbar Export menu is gone.
    const cover = $("bcover");
    if (cover && KEY && !KEY.startsWith("ext:")) {
      cover.src = "/cover/" + ENC;
      cover.onload = () => { cover.hidden = false; };
      cover.onerror = () => { cover.hidden = true; };
    }

    const box = $("settings");
    const setbtn = $("setbtn");
          setbtn.addEventListener("click", () => {
      box.hidden = !box.hidden;
      setbtn.setAttribute("aria-expanded", String(!box.hidden));
      if (!box.hidden) {
        closeOtherPanels("#settings");
        syncSetPanel(prefs());
      }
    });

    const profileBox = $("profilepanel");
    const profileBtn = $("profilebtn");
    if (profileBtn && profileBox) {
      profileBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        profileBox.hidden = !profileBox.hidden;
        profileBtn.setAttribute("aria-expanded", String(!profileBox.hidden));
        if (!profileBox.hidden) {
          closeOtherPanels("#profilewrap");
          renderProfiles();
        }
      });
      document.addEventListener("mousedown", (e) => {
        if (!e.target.closest("#profilewrap")) {
          profileBox.hidden = true;
          profileBtn.setAttribute("aria-expanded", "false");
        }
      });
    }

    const themeBox = $("themepanel");
    const themebtn = $("themebtn");
    if (themebtn && themeBox) {
      themebtn.addEventListener("click", (e) => {
        e.stopPropagation();
        themeBox.hidden = !themeBox.hidden;
        themebtn.setAttribute("aria-expanded", String(!themeBox.hidden));
        if (!themeBox.hidden) closeOtherPanels("#themewrap");
      });
      document.addEventListener("mousedown", (e) => {
        if (!e.target.closest("#themewrap")) {
          themeBox.hidden = true;
          themebtn.setAttribute("aria-expanded", "false");
        }
      });
    }

    const findBox = $("findpanel");
    const findBtn = $("findbtn");
    if (findBtn && findBox) {
      findBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        findBox.hidden = !findBox.hidden;
        findBtn.setAttribute("aria-expanded", String(!findBox.hidden));
        if (!findBox.hidden) {
          closeOtherPanels("#findwrap");
          const q = $("findq");
          if (q) setTimeout(() => q.focus(), 0);
        }
      });
      document.addEventListener("mousedown", (e) => {
        if (!e.target.closest("#findwrap")) {
          findBox.hidden = true;
          findBtn.setAttribute("aria-expanded", "false");
        }
      });
    }

    const appThemeBox = $("appthemepanel");
    const appThemeBtn = $("appthemebtn");
    if (appThemeBtn && appThemeBox) {
      appThemeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        appThemeBox.hidden = !appThemeBox.hidden;
        appThemeBtn.setAttribute("aria-expanded", String(!appThemeBox.hidden));
        if (!appThemeBox.hidden) closeOtherPanels("#appthemewrap");
      });
      document.addEventListener("mousedown", (e) => {
        if (!e.target.closest("#appthemewrap")) {
          appThemeBox.hidden = true;
          appThemeBtn.setAttribute("aria-expanded", "false");
        }
      });
    }

    const breezeBtn = $("breezeBtn");
    const breezemenu = $("breezemenu");
    const breezeToggle = $("breezeToggle");
    function syncBreezeBtn() {
      if (!breezeBtn) return;
      const on = breezeOn();
      breezeBtn.classList.toggle("on", on);
      breezeBtn.setAttribute("aria-pressed", on ? "true" : "false");
    }
    if (breezeToggle) {
      breezeToggle.checked = breezeOn();
      breezeToggle.addEventListener("change", () => {
        const p = prefs();
        p.breeze = !!breezeToggle.checked;
        savePrefs(p);
        syncBreezeBtn();
        closeBreezePanel();
        if (M && cur) refreshBreeze();
      });
    }
    const creativeReadingToggle = $("creativeReadingToggle");
    if (creativeReadingToggle) {
      creativeReadingToggle.checked = creativeReadingOn();
      creativeReadingToggle.addEventListener("change", () => {
        const p = prefs();
        p.creativeReading = !!creativeReadingToggle.checked;
        savePrefs(p);
        if (!p.creativeReading) closeDandelion();
        closeBreezePanel();
        try { syncModeBadge(); } catch (e) {}
      });
    }
    try { syncModeBadge(); } catch (e) {}
    if (breezeBtn && breezemenu) {
      breezeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        breezemenu.hidden = !breezemenu.hidden;
        breezeBtn.setAttribute("aria-expanded", String(!breezemenu.hidden));
        if (!breezemenu.hidden) {
          closeOtherPanels("#breezeset");
          placeBreezeMenu();
        }
      });
      window.addEventListener("resize", () => {
        if (!breezemenu.hidden) placeBreezeMenu();
      });
      document.addEventListener("mousedown", (e) => {
        if (!e.target.closest("#breezeset") && !e.target.closest("#breezemenu")) closeBreezePanel();
      });
    }
    syncBreezeBtn();

    const textbtn = $("textbtn");
    const textsetmenu = $("textsetmenu");
    if (textbtn && textsetmenu) {
      textbtn.addEventListener("click", (e) => {
        e.stopPropagation();
        textsetmenu.hidden = !textsetmenu.hidden;
        textbtn.setAttribute("aria-expanded", String(!textsetmenu.hidden));
        if (!textsetmenu.hidden) closeOtherPanels("#textset");
      });
      document.addEventListener("mousedown", (e) => {
        if (!e.target.closest("#textset")) {
          textsetmenu.hidden = true;
          textbtn.setAttribute("aria-expanded", "false");
        }
      });
    }

    const pagebtn = $("pagebtn");
    const pagesetmenu = $("pagesetmenu");
    if (pagebtn && pagesetmenu) {
      pagebtn.addEventListener("click", (e) => {
        e.stopPropagation();
        pagesetmenu.hidden = !pagesetmenu.hidden;
        pagebtn.setAttribute("aria-expanded", String(!pagesetmenu.hidden));
        if (!pagesetmenu.hidden) {
          closeOtherPanels("#pageset");
          syncSetPanel(prefs());
        }
      });
      document.addEventListener("mousedown", (e) => {
        if (!e.target.closest("#pageset")) {
          pagesetmenu.hidden = true;
          pagebtn.setAttribute("aria-expanded", "false");
        }
      });
    }
    document.addEventListener("mousedown", (e) => {
      if (!box.hidden && e.target.closest && !e.target.closest("#setwrap")) {
        box.hidden = true;
        setbtn.setAttribute("aria-expanded", "false");
      }
    });

    // click the outer edges of the text to turn the page
    let edgeTurn = null;
    scroller.addEventListener("click", (e) => {
      if (!M || M.native || PDF) return;
      if (e.target.closest("a,button,input,textarea,mark,img,.notemark")) return;
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return;
      // A second click means a double click, which is "define this word":
      // drop the turn instead of flipping the page out from under it.
      if (e.detail > 1) { clearTimeout(edgeTurn); edgeTurn = null; return; }
      // Zones belong to the visible reading pane, not to the sheet: in a
      // paged chapter the sheet is many screens wide, so its own left edge
      // is only on screen once and every other screen read as "inside".
      const r = scroller.getBoundingClientRect();
      if (!r.width) return;
      const frac = (e.clientX - r.left) / r.width;
      const dir = frac < 0.12 ? -1 : frac > 0.88 ? 1 : 0;
      if (!dir) return;
      // Hold it for the double-click window; a lonesome click still turns.
      clearTimeout(edgeTurn);
      edgeTurn = setTimeout(() => { edgeTurn = null; pageStep(dir); }, 280);
    });
    scroller.addEventListener("dblclick", () => {
      clearTimeout(edgeTurn);
      edgeTurn = null;
    }, true);

    // Right-click the ear to colour the fold under it. A touch screen has no
    // right button, so a long press on the ear does the same. A long press is
    // followed by a click, which must not fold (or unfold) the page as well.
    let foldPressTimer = 0, foldPressFired = false;
    $("fold").addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (!M || M.native || PDF) return;
      openFoldMenu();
    });
    $("fold").addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse") return;
      clearTimeout(foldPressTimer);
      foldPressFired = false;
      foldPressTimer = setTimeout(() => {
        foldPressFired = true;
        openFoldMenu();
      }, 550);
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((ev) =>
      $("fold").addEventListener(ev, () => clearTimeout(foldPressTimer)));

    $("fold").addEventListener("click", () => {
      if (!M || M.native) return;
      if (foldPressFired) { foldPressFired = false; return; }
      closeFoldMenu();
      addFold();
    });

    if ($("foldmenu")) {
      $("foldmenu").addEventListener("click", (e) => {
        const sw = e.target.closest(".fm[data-fc]");
        if (!sw) return;
        setFoldColor(sw.dataset.fc);
        closeFoldMenu();
      });
      const pick = $("fmcustom");
      if (pick) {
        // The dialog reports the colour as it is dragged, so the ear follows the
        // choice; only a closed dialog commits it with a toast.
        pick.addEventListener("input", () => setFoldColor(pick.value, true));
        pick.addEventListener("change", () => {
          setFoldColor(pick.value);
          closeFoldMenu();
        });
      }
    }
    document.addEventListener("click", (e) => {
      if (!$("foldmenu") || !$("foldmenu").classList.contains("on")) return;
      if (e.target.closest("#foldmenu") || e.target.closest("#fold")) return;
      closeFoldMenu();
    });

    const foldinfo = $("foldinfo");
    if (foldinfo) foldinfo.addEventListener("click", () => {
      const f = foldHere();
      if (!f) return;
      gotoFold(f.id);
    });

    // The sheet's side margins are measured from the scroll box: measure now
    // (reading it forces layout) and again next frame, in case the pane was
    // still catching up. The timer keeps it working in a hidden tab, where
    // animation frames do not run.
    window.addEventListener("resize", () => {
      applyCols();
      applyWidth();
      placeTints();
      placeTabMark();
      requestAnimationFrame(() => { applyCols(); applyWidth(); placeTints(); placeTabMark(); });
      setTimeout(() => { applyCols(); placeTints(); placeTabMark(); }, 60);
    });
    setInterval(() => { if (prefs().blueauto) applyLook(prefs()); }, 60000);
    placeTints();
    placeTabMark();
  })();

  document.addEventListener("keydown", (e) => {
    const box = $("settings");
    if (capBtn) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") { capBtn = null; paintKeys(); return; }
      const combo = keyCombo(e);
      // A modifier on its own is not a shortcut; wait for the real key.
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      const key = capBtn.dataset.key;
      capBtn = null;
      addKey(key, combo);
      return;
    }
    if (e.key === "Escape" && box && !box.hidden) {
      box.hidden = true;
      $("setbtn").setAttribute("aria-expanded", "false");
      return;
    }
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const kb = keyMap();
    const combo = keyCombo(e);
    if (kb.up.includes(combo)) { e.preventDefault(); bump(1); return; }
    if (kb.down.includes(combo)) { e.preventDefault(); bump(-1); return; }
    if (kb.theme.includes(combo)) { e.preventDefault(); toggleTheme(); }
  }, true);

  /* ============================== quote maker ===================== */
  // The maker is the Goodreads site's own (vendor/quotecard/, copied unchanged),
  // so a card drawn here is the same card, typeface and branding as there.
  // The maker offers its card faces as @font-face text for the Goodreads page
  // to append (render.js does exactly that there), with URLs relative to that
  // site's root. Here the page is /reader, so those URLs never resolve and
  // every face but Literata and Playfair quietly drew in a system font - the
  // menu looked complete and most of it did nothing. Declaring the same
  // catalogue against the vendor folder fixes all of them at once.
  if (typeof faces === "function") {
    const cardFaces = document.createElement("style");
    cardFaces.id = "cardfaces";
    cardFaces.textContent = faces().replace(
      /url\(fonts\/card\//g, "url(/vendor/quotecard/fonts/card/");
    document.head.append(cardFaces);
  }

  const CARD_BRAND = "THE OPINIONATED OWL";
  const CARD_URL = "theopinionatedowl.netlify.app";

  // The maker's own dialog has the case chips, so the quote is handed over
  // unchanged and the reader picks a case in there.

  // Captured while the selection is still alive, before the maker's dialog
  // takes focus and the browser drops it.
  let quoteText = "";
  function captureQuote() {
    const sel = window.getSelection();
    const picked = sel && !sel.isCollapsed ? sel.toString().trim() : "";
    // Nothing selected: fall back to a whole paragraph rather than a cut that
    // would end mid-word, which is what the card would print.
    let fallback = "";
    const paras = page.querySelectorAll("p");
    for (const p of paras) {
      const t = (p.innerText || "").trim();
      if (t.length >= 80) { fallback = t; break; }
    }
    if (!fallback) fallback = (page.innerText || page.textContent || "").trim().slice(0, 400);
    return picked || fallback;
  }

  // The maker dims the border's own buttons when the border is off, but the two
  // pixel counts keep full strength, which reads as "still live". Tagging its
  // fieldset lets the reader dim the row without editing the maker's files.
  function paintBorderSet() {
    const box = document.getElementById("qm-border-on");
    const set = box && box.closest(".qm-set");
    if (set) set.classList.toggle("qm-border-off", !box.checked);
  }
  document.addEventListener("change", (e) => {
    if (e.target && e.target.id === "qm-border-on") paintBorderSet();
  });

  function openQuote() {
    if (!window.QuoteCardMaker) { toast("The card maker has not loaded yet."); return; }
    const text = (quoteText || "").trim();
    if (!text) { toast("Select some text first."); return; }
    window.QuoteCardMaker.open({
      quote: text,
      author: (M && (M.authors || []).length) ? M.authors.join(", ") : "",
      book: (M && M.title) || "",
      cover: (KEY && !KEY.startsWith("ext:")) ? location.origin + "/cover/" + ENC : "",
      brand: CARD_BRAND,
      url: CARD_URL
    });
    paintBorderSet();
  }

  /* ============================== command palette (item 64) ======= */
  // Ctrl+Shift+P opens a search box over every action and setting the reader
  // has. Actions reuse the same buttons and functions as the panels, so the
  // palette can never drift away from what the toolbar does.
  let cmdPal = null, cmdItems = [], cmdSel = 0;
  function cmdClick(id) {
    const el = $(id);
    if (el) el.click();
  }
  function cmdTab(name) {
    const b = document.querySelector('[data-tab="' + name + '"]');
    if (typeof setSide === "function") setSide(true);
    if (b) b.click();
  }
  function cmdSet(key, value) {
    const p = prefs();
    p[key] = value;
    savePrefs(p);
    applyPrefs();
  }
  function cmdList() {
    const p = prefs();
    const out = [];
    const add = (group, label, hint, run) => out.push({ group, label, hint, run });
    add("Panel", "Contents", "Chapters and sections", () => cmdTab("toc"));
    add("Panel", "Search results", "Find in this book", () => cmdTab("search"));
    add("Panel", "Marks and notes", "Highlights and notes", () => cmdTab("marks"));
    add("Panel", "Folds", "Bookmark folds", () => cmdTab("folds"));
    add("Panel", "Flashcards", "Cards for this book", () => cmdTab("cards"));
    add("Panel", "Vocabulary", "This book's words", () => cmdTab("vocab"));
    add("Panel", "Quotes", "Best things said", () => cmdTab("quotes"));
    add("Panel", "Summary notebook", "Chapter and book summaries", () => cmdTab("summary"));
    add("Settings", "Text settings", "Font, size, spacing, ruler, dialogue", () => cmdClick("textbtn"));
    add("Settings", "Page layout settings", "Layout, columns, width, alignment", () => cmdClick("pagebtn"));
    add("Settings", "Reading settings", "Motion, speed reading, keyboard", () => cmdClick("setbtn"));
    add("Settings", "Theme", "Feel, page colours, reader themes", () => cmdClick("themebtn"));
    add("Settings", "Profiles", "Saved bundles of reading settings", () => cmdClick("profilebtn"));
    add("Tools", "Find in book", "Open the search panel", () => cmdClick("findbtn"));
    add("Tools", "Read aloud", "Open the read aloud menu", () => cmdClick("listen"));
    add("Tools", "Auto-scroll", "Start or stop auto-scroll", () => cmdClick("autobtn"));
    add("Tools", "Focus mode", "Dim everything but the passage", () => cmdClick("focusbtn"));
    add("Tools", "Help", "Features and keyboard shortcuts", () => cmdClick("helpbtn"));
    const nextTheme = { light: "sepia", sepia: "dark", dark: "light" }[
      ["light", "sepia", "dark"].includes(p.theme) ? p.theme : "light"];
    add("Setting", "Page theme: " + nextTheme, "Switch light, sepia or dark", () => {
      cmdSet("theme", nextTheme);
      toast("Page theme: " + nextTheme);
    });
    add("Setting", p.eink === true ? "Turn off E-ink mode" : "Turn on E-ink mode",
      "No motion, black ink on white paper", () => {
        const on = !(prefs().eink === true);
        cmdSet("eink", on);
        toast(on ? "E-ink mode on" : "E-ink mode off");
      });
    add("Setting", p.dialogue ? "Turn off dialogue highlighting" : "Turn on dialogue highlighting",
      "Quoted speech and italics", () => {
        const on = !prefs().dialogue;
        cmdSet("dialogue", on);
        toast(on ? "Dialogue highlighting on" : "Dialogue highlighting off");
      });
    add("Setting", p.ruler ? "Turn off reading ruler" : "Turn on reading ruler",
      "A clear band follows the pointer", () => {
        const on = !prefs().ruler;
        cmdSet("ruler", on);
        toast(on ? "Reading ruler on" : "Reading ruler off");
      });
    add("Setting", p.autoSaveVocab === true
      ? "Turn off auto-save looked-up words" : "Turn on auto-save looked-up words",
      "Save each lookup to Vocabulary with its sentence", () => {
        const on = prefs().autoSaveVocab !== true;
        cmdSet("autoSaveVocab", on);
        toast(on ? "Looked-up words will be saved" : "Looked-up words will not be saved");
      });
    const size = Math.min(32, Math.max(14, Number(p.size) || 19));
    add("Setting", "Bigger text", "Size " + size + " → " + Math.min(32, size + 1),
      () => { cmdSet("size", Math.min(32, size + 1)); toast("Text size: " + Math.min(32, size + 1)); });
    add("Setting", "Smaller text", "Size " + size + " → " + Math.max(14, size - 1),
      () => { cmdSet("size", Math.max(14, size - 1)); toast("Text size: " + Math.max(14, size - 1)); });
    return out;
  }
  function cmdBuild() {
    if (cmdPal) return;
    cmdPal = document.createElement("div");
    cmdPal.id = "cmdpal";
    cmdPal.hidden = true;
    cmdPal.innerHTML = '<div class="cmdbox" role="dialog" aria-modal="true" aria-label="Command palette">' +
      '<input id="cmdq" type="text" placeholder="Type a command or setting…" autocomplete="off" spellcheck="false" aria-label="Search commands">' +
      '<div id="cmdlist" role="listbox" aria-label="Commands"></div>' +
      '<div class="cmdfoot">↑ ↓ move · Enter run · Esc close</div></div>';
    document.body.appendChild(cmdPal);
    cmdPal.addEventListener("mousedown", (e) => { if (e.target === cmdPal) cmdClose(); });
    const inp = $("cmdq");
    inp.addEventListener("input", () => cmdRender(inp.value));
    inp.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); cmdMove(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); cmdMove(-1); }
      else if (e.key === "PageDown") { e.preventDefault(); cmdMove(6); }
      else if (e.key === "PageUp") { e.preventDefault(); cmdMove(-6); }
      else if (e.key === "Enter") { e.preventDefault(); cmdRun(cmdSel); }
      else if (e.key === "Escape") { e.preventDefault(); cmdClose(); }
    });
    $("cmdlist").addEventListener("mousedown", (e) => {
      const it = e.target.closest(".cmditem");
      if (it) { e.preventDefault(); cmdRun(Number(it.dataset.i)); }
    });
  }
  function cmdRender(q) {
    const terms = String(q || "").toLowerCase().split(/\s+/).filter(Boolean);
    cmdItems = cmdList().filter((c) => terms.every((t) =>
      (c.group + " " + c.label + " " + c.hint).toLowerCase().includes(t))).slice(0, 40);
    cmdSel = 0;
    const list = $("cmdlist");
    if (!list) return;
    if (!cmdItems.length) {
      list.innerHTML = '<div class="cmdempty">No command matches.</div>';
      return;
    }
    list.innerHTML = cmdItems.map((c, i) =>
      '<div class="cmditem' + (i === cmdSel ? " sel" : "") + '" data-i="' + i +
      '" role="option" aria-selected="' + (i === cmdSel ? "true" : "false") + '">' +
      '<span class="cg">' + esc(c.group) + '</span>' +
      '<span class="cl">' + esc(c.label) + '</span>' +
      '<span class="ch">' + esc(c.hint || "") + '</span></div>').join("");
  }
  function cmdMove(d) {
    if (!cmdItems.length) return;
    cmdSel = (cmdSel + d + cmdItems.length) % cmdItems.length;
    const list = $("cmdlist");
    if (!list) return;
    list.querySelectorAll(".cmditem").forEach((el, i) => {
      el.classList.toggle("sel", i === cmdSel);
      el.setAttribute("aria-selected", i === cmdSel ? "true" : "false");
    });
    const cur = list.querySelector(".cmditem.sel");
    if (cur) cur.scrollIntoView({ block: "nearest" });
  }
  function cmdRun(i) {
    const c = cmdItems[i];
    if (!c) return;
    cmdClose();
    setTimeout(() => { try { c.run(); } catch (e) { /* a missing control is not fatal */ } }, 0);
  }
  function cmdClose() {
    if (cmdPal) cmdPal.hidden = true;
    cmdItems = [];
  }
  function cmdOpen() {
    cmdBuild();
    cmdPal.hidden = false;
    const inp = $("cmdq");
    inp.value = "";
    cmdRender("");
    inp.focus();
  }
  document.addEventListener("keydown", (e) => {
    if (e.altKey) return;
    const key = String(e.key || "").toLowerCase();
    if (key === "p" && (e.ctrlKey || e.metaKey) && e.shiftKey) {
      e.preventDefault();
      if (cmdPal && !cmdPal.hidden) cmdClose(); else cmdOpen();
      return;
    }
    if (key === "escape" && cmdPal && !cmdPal.hidden) {
      e.preventDefault();
      e.stopPropagation();
      cmdClose();
    }
  }, true);

  /* ============================== spritz ========================== */
  let spritzWords = [], spritzIdx = 0, spritzTimer = null, spritzPlaying = false;
  let spritzShown = 0;   // index of the word on screen; spritzIdx is the next one
  function spritzStyle() {
    return prefs().speedstyle === "swift" ? "swift" : "spritz";
  }
  // The Swift screen's four surfaces. It used to be one near-black sheet, which
  // is fine at night and wrong in daylight; the choice lives beside the speed
  // reader setting. The list is inline because this is read while the settings
  // panel is being built, before anything further down has been initialised.
  function swiftBG(p) {
    const v = (p || prefs()).swiftbg;
    return ["dark", "light", "hitech", "hitechblack"].includes(v) ? v : "dark";
  }
  // Swift re-skins the same stage: the words, timing and keys are identical,
  // only the look follows Kairo's reader.
  function applySpritzStyle() {
    const m = $("spritzmodal");
    if (!m) return;
    const swift = spritzStyle() === "swift";
    m.dataset.style = swift ? "swift" : "spritz";
    m.dataset.swiftbg = swiftBG();
    $("spritztitle").textContent = (swift ? "Swift" : "Spritz") + " — speed read";
    $("spritzhint2").textContent = swift
      ? "Tap the word to pause · the guides hold your eye in place."
      : "The red letter stays put, so your eye never moves.";
    const btn = $("spritzbtn");
    if (btn) btn.title = "Speed-read this chapter (" + (swift ? "Swift" : "Spritz") + ")";
  }

  // Word counts for this chapter, so a word met for the first time can be held
  // a little longer than one the text keeps repeating. No external list.
  let spritzFreq = new Map();
  let spritzSaveTimer = 0;
  // Word-level resume: keep the word index beside the chapter, with the word
  // itself as a check. A re-open lands on the same word even if the chapter
  // text changed length around it; a changed chapter falls back to the start.
  function spritzKey() { return "crawler.spritz." + ENC + "." + cur; }
  function spritzNorm(w) {
    return String(w || "").toLowerCase().replace(/[^\p{L}\p{N}'’-]+/gu, "");
  }
  function saveSpritzPlace() {
    if (!KEY || !spritzWords.length) return;
    try {
      localStorage.setItem(spritzKey(), JSON.stringify({
        i: spritzShown, n: spritzWords.length,
        w: spritzNorm(spritzWords[spritzShown] || ""),
      }));
    } catch (e) {}
  }
  function loadSpritzPlace() {
    try {
      const v = JSON.parse(localStorage.getItem(spritzKey()));
      if (!v || typeof v !== "object") return 0;
      const i = Math.floor(Number(v.i));
      if (!Number.isFinite(i) || i < 0 || i >= spritzWords.length) return 0;
      if (Number(v.n) !== spritzWords.length) return 0;
      if (spritzNorm(spritzWords[i]) !== String(v.w || "")) return 0;
      return i;
    } catch (e) { return 0; }
  }
  function clearSpritzPlace() {
    if (!KEY) return;
    try { localStorage.removeItem(spritzKey()); } catch (e) {}
  }

  function openSpritz() {
    // innerText, not textContent: block elements need a break between them or
    // the last word of one paragraph fuses with the first of the next.
    const text = (page.innerText || page.textContent || "").replace(/\s+/g, " ").trim();
    spritzWords = text.split(" ").filter(Boolean);
    spritzIdx = 0;
    spritzShown = 0;
    spritzFreq = new Map();
    for (const w of spritzWords) {
      const k = spritzNorm(w);
      if (k) spritzFreq.set(k, (spritzFreq.get(k) || 0) + 1);
    }
    const resumeAt = loadSpritzPlace();
    if (resumeAt > 0) { spritzIdx = resumeAt; spritzShown = resumeAt; }
    // This book's own pace, not one global number.
    const pb = prefs();
    if (pb.spritzWpm && $("spritzwpm")) {
      $("spritzwpm").value = String(Math.min(700, Math.max(150, Number(pb.spritzWpm))));
      $("spritzwpmval").textContent = $("spritzwpm").value;
    }
    $("spritzmodal").classList.add("on");
    applySpritzStyle();
    renderSpritzWord();
    $("spritzmeta").textContent = spritzWords.length + " words";
    if (resumeAt > 0) {
      toast("Speed reader resumed at word " + (resumeAt + 1) + " of " + spritzWords.length);
    }
  }
  // The optimum-recognition letter: one step in from the start for short
  // words, a little further for long ones. Keeping it still is the whole
  // trick -- the eye parks on the pivot and the words come to it.
  function orpIndex(w) {
    const len = w.replace(/[^\p{L}\p{N}]/gu, "").length || w.length;
    if (len <= 1) return 0;
    if (len <= 5) return 1;
    if (len <= 9) return 2;
    if (len <= 13) return 3;
    return 4;
  }

  function renderSpritzWord() {
    spritzShown = Math.max(0, Math.min(spritzIdx, spritzWords.length - 1));
    const w = spritzWords[spritzIdx] || "";
    const i = Math.min(orpIndex(w), Math.max(0, w.length - 1));
    const box = $("spritzword");
    if (!box) return;
    const L = box.querySelector(".orp-l");
    const M = box.querySelector(".orp-m");
    const R = box.querySelector(".orp-r");
    L.textContent = w.slice(0, i);
    M.textContent = w.charAt(i);
    R.textContent = w.slice(i + 1);
    // Slide the word so the red letter's centre sits on the pivot marks. The
    // box is centred by the flex parent, so the shift is measured from that
    // centre: half the full word, less the text before and half of the letter.
    box.style.transform = "none";
    const full = box.getBoundingClientRect().width;
    const lw = L.getBoundingClientRect().width;
    const mw = M.getBoundingClientRect().width;
    box.style.transform = "translateX(" + (full / 2 - lw - mw / 2) + "px)";
    const pct = spritzWords.length
      ? Math.round((spritzIdx / spritzWords.length) * 100) : 0;
    $("spritzprog").value = pct;
    $("spritzmeta").textContent = (spritzIdx + 1) + " / " + spritzWords.length +
      " \u00b7 " + pct + "%";
    if (spritzStyle() !== "swift") return;
    // Kairo's context card: the words around this one, with this one picked out.
    const from = Math.max(0, spritzIdx - 14);
    const to = Math.min(spritzWords.length, spritzIdx + 16);
    $("swiftctx").innerHTML = (from ? "\u2026 " : "") +
      spritzWords.slice(from, to).map((x, k) =>
        from + k === spritzIdx ? "<b>" + esc(x) + "</b>" : esc(x)).join(" ") +
      (to < spritzWords.length ? " \u2026" : "");
    $("swiftpos").textContent = (spritzIdx + 1) + " / " + spritzWords.length;
    $("swiftspeed").textContent = "Steady \u00b7 " +
      (Number($("spritzwpm").value) || 300) + " wpm";
  }

  // Common-word rank from js/cefr-words.json (A1-B1 words); built once.
  let enFreqMap = null;
  function enFreqRank(word) {
    if (!enFreqMap) {
      enFreqMap = new Map();
      const list = Array.isArray(window.__EN_FREQ) ? window.__EN_FREQ : [];
      list.forEach((w, i) => { if (!enFreqMap.has(w)) enFreqMap.set(w, i); });
    }
    return enFreqMap.has(word) ? enFreqMap.get(word) : -1;
  }

  // Punctuation earns a longer look, long words a little extra, and the first
  // few words run slowly so the reader can settle into the rhythm.
  function spritzDelay(w) {
    const wpm = Number($("spritzwpm").value) || 300;
    let ms = 60000 / wpm;
    if (/[.!?][\"'\u201d\u2019)\]]?$/.test(w)) ms *= 2.2;
    else if (/[,;:][\"'\u201d\u2019)\]]?$/.test(w)) ms *= 1.6;
    if (w.length > 9) ms *= 1.15;
    if (w.length <= 2) ms *= 0.88;
    const key = spritzNorm(w);
    const seen = spritzFreq.get(key) || 0;
    if (seen <= 1) ms *= 1.18;      // first time in this chapter: hold it
    else if (seen >= 8) ms *= 0.9;  // a word the book leans on: quicker
    // Bundled common-word rank: a rare word gets more time, a top word less.
    if (key) {
      const rank = enFreqRank(key);
      if (rank < 0) ms *= 1.16;        // not in the common list: rarer
      else if (rank < 120) ms *= 0.92; // a very common word: quicker
      else if (rank > 420) ms *= 1.08;
    }
    if (spritzIdx < 3) ms *= 1.5;
    return Math.max(60, Math.round(ms));
  }

  function spritzTick() {
    if (spritzIdx >= spritzWords.length) {
      stopSpritz();
      $("spritzmeta").textContent = "Finished \u00b7 " + spritzWords.length + " words";
      $("spritzprog").value = 100;
      return;
    }
    renderSpritzWord();
    const delay = spritzDelay(spritzWords[spritzIdx]);
    spritzIdx++;
    spritzTimer = setTimeout(spritzTick, delay);
  }
  function startSpritz() {
    if (spritzPlaying) return;
    spritzPlaying = true;
    $("spritzplay").textContent = "Pause";
    spritzTick();
  }
  function stopSpritz() { spritzPlaying = false; $("spritzplay").textContent = "Play";
    if (spritzTimer) { clearTimeout(spritzTimer); spritzTimer = null; }
    saveSpritzPlace(); }

  window.addEventListener("resize", () => {
    if (typeof placeGuides === "function") placeGuides();
  });

  /* ------------------------------ reading session --------------------
     A wall-clock countdown kept in localStorage, so a reload does not lose
     it. The chip in the status bar shows the time left; click it to stop. */
  const SESSION_KEY = "crawlerSessionEnd";
  function sessionEndRaw() {
    try { return Number(localStorage.getItem(SESSION_KEY) || 0) || 0; }
    catch (e) { return 0; }
  }
  function sessionActive() {
    const end = sessionEndRaw();
    return end > Date.now() ? end : 0;
  }
  function sessionBeep() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const now = ctx.currentTime;
      [880, 660, 880].forEach((f, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.value = f;
        const at = now + i * 0.35;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.22, at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(at);
        o.stop(at + 0.32);
      });
      setTimeout(() => { try { ctx.close(); } catch (e) {} }, 2000);
    } catch (e) {}
  }
  function paintSession() {
    const chip = $("sessionchip");
    const end = sessionActive();
    const startBtn = $("sessionstart"), stopBtn = $("sessionstop");
    if (!end) {
      if (chip) { chip.hidden = true; chip.textContent = ""; }
      if (startBtn) startBtn.disabled = false;
      if (stopBtn) stopBtn.disabled = true;
      return;
    }
    const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, "0");
    const ss = String(left % 60).padStart(2, "0");
    if (chip) {
      chip.hidden = false;
      chip.textContent = "⏱ " + mm + ":" + ss;
      chip.title = "Reading session — click to stop";
    }
    if (startBtn) startBtn.disabled = true;
    if (stopBtn) stopBtn.disabled = false;
  }
  function startSession() {
    const p = prefs();
    const mins = Math.min(120, Math.max(5,
      Math.round(Number(p.sessionMin) || 25)));
    try { localStorage.setItem(SESSION_KEY, String(Date.now() + mins * 60000)); }
    catch (e) {}
    paintSession();
    toast("Reading session started: " + mins + " minutes");
  }
  function stopSession(announce) {
    const was = sessionActive();
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    paintSession();
    if (announce && was) toast("Reading session stopped");
  }
  if ($("sessionchip")) {
    $("sessionchip").addEventListener("click", () => stopSession(true));
  }
  setInterval(() => {
    const raw = sessionEndRaw();
    if (!raw) { paintSession(); return; }
    if (Date.now() >= raw) {
      try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
      paintSession();
      toast("Reading session finished — time for a break.");
      sessionBeep();
      return;
    }
    paintSession();
  }, 1000);
  paintSession();

  /* ------------------------------ auto page turn ---------------------
     The interval lives in Speed reading (autoTurn, 0 = off). Any key,
     wheel, click or touch restarts the count, and open dialogs, focus
     mode, auto-scroll and read aloud all hold it. */
  let turnActivityAt = Date.now();
  let autoTurnAt = 0;
  let autoTurnSec = 0;
  function autoTurnBlocked() {
    if (document.hidden || !M) return true;
    if (window.__focusModeOn || autoOn || speaking) return true;
    const busy = ["helpmodal", "spritzmodal", "moonmodal", "vstudy", "study",
      "modal", "linkpop", "fmtpick", "calibmodal", "mindmapmodal", "donatedlg"].some((id) => {
      const el = $(id);
      return !!(el && el.classList.contains("on"));
    });
    if (busy) return true;
    return /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
  }
  ["keydown", "wheel", "pointerdown", "touchstart"].forEach((ev) => {
    document.addEventListener(ev, () => { turnActivityAt = Date.now(); },
      { passive: true, capture: true });
  });
  setInterval(() => {
    const sec = Math.min(120, Math.max(0, Math.round((Number(prefs().autoTurn) || 0) / 10) * 10));
    if (sec !== autoTurnSec) { autoTurnSec = sec; autoTurnAt = 0; }
    if (!sec) { autoTurnAt = 0; return; }
    const now = Date.now();
    if (autoTurnBlocked()) { autoTurnAt = now; return; }
    if (!autoTurnAt) { autoTurnAt = now; return; }
    if (now - turnActivityAt >= sec * 1000 && now - autoTurnAt >= sec * 1000) {
      autoTurnAt = now;
      turnActivityAt = now;
      step(1);
    }
  }, 1000);

  /* ============================== moonreader import ================ */
  function doMoonImport() {
    const f = $("moonfile").files && $("moonfile").files[0];
    if (!f) { toast("Pick a file first."); return; }
    $("moonstatus").textContent = "Importing\u2026";
    const reader = new FileReader();
    reader.onload = async () => {
      const b64 = (reader.result || "").split(",")[1] || "";
      try {
        const res = await fetch("/api/reader/moonimport", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: ENC, content: b64, name: f.name }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "import failed");
        st = data.state || st; renderProgressMarks();
        renderMarks();
        $("moonstatus").textContent = "Imported " + (data.imported || 0) + " highlights.";
        toast("MoonReader import done.");
      } catch (e) { $("moonstatus").textContent = e.message; }
    };
    reader.readAsDataURL(f);
  }

  /* wiring */
  if ($("quotebtn")) {
    $("quotebtn").onclick = () => {
      quoteText = captureQuote();
      openQuote();
    };
  }
  if ($("vstudybtn")) $("vstudybtn").onclick = openVocabStudy;
  if ($("mvstudybtn")) $("mvstudybtn").onclick = openMasterVocabStudy;
  if ($("vocabtoggle")) $("vocabtoggle").onclick = toggleVocab;
  if ($("mastertoggle")) $("mastertoggle").onclick = toggleMaster;
  if ($("addallmaster")) $("addallmaster").onclick = copyAllToMaster;
  if ($("newquote")) $("newquote").onclick = () => openQuoteDialog(null);
  if ($("newzettel")) $("newzettel").onclick = () => openZettelDialog(null);
  refreshZettels();
  (function wireZettelDialog() {
    const dlg = $("zetteldlg");
    if (!dlg) return;
    $("zsave").onclick = saveZettelDialog;
    $("zcancel").onclick = closeZettelDialog;
    dlg.addEventListener("click", (e) => { if (e.target === dlg) closeZettelDialog(); });
    dlg.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); closeZettelDialog(); }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveZettelDialog(); }
    });
  })();
  if ($("masterquotetoggle")) $("masterquotetoggle").onclick = toggleMasterQuotes;
  if ($("addallmasterquote")) $("addallmasterquote").onclick = copyAllQuotesToMaster;
  (function wireQuoteDialog() {
    const dlg = $("quotedlg");
    if (!dlg) return;
    $("qsave").onclick = saveQuoteDialog;
    $("qcancel").onclick = closeQuoteDialog;
    dlg.addEventListener("click", (e) => { if (e.target === dlg) closeQuoteDialog(); });
    dlg.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); closeQuoteDialog(); }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveQuoteDialog(); }
    });
  })();
  if ($("listen")) $("listen").onclick = () => toggleTtsMenu();
  if ($("autobtn")) $("autobtn").onclick = () => setAuto(!autoOn);
  if ($("newvocab")) $("newvocab").onclick = newVocab;
  if ($("vlisten")) $("vlisten").onclick = listenVocab;
  if ($("vclose")) $("vclose").onclick = () => { stopVocabSpeech(); $("vstudy").classList.remove("on"); };
  if ($("vagain")) $("vagain").onclick = () => gradeVocab("again");
  if ($("vhard")) $("vhard").onclick = () => gradeVocab("hard");
  if ($("vgood")) $("vgood").onclick = () => gradeVocab("good");
  if ($("vcard")) $("vcard").onclick = flipVocab;
  if ($("vprev")) $("vprev").onclick = () => vocabStep(-1);
  if ($("vnext")) $("vnext").onclick = () => vocabStep(1);
  if ($("spritzbtn")) $("spritzbtn").onclick = openSpritz;
  if ($("moonbtn")) $("moonbtn").onclick = () => { $("moonmodal").classList.add("on"); };
  if ($("spclose")) $("spclose").onclick = () => { stopSpritz(); $("spritzmodal").classList.remove("on"); };
  if ($("moonclose")) $("moonclose").onclick = () => $("moonmodal").classList.remove("on");
  if ($("moonimport")) $("moonimport").onclick = doMoonImport;
  if ($("spritzplay")) $("spritzplay").onclick = () => spritzPlaying ? stopSpritz() : startSpritz();
  if ($("spritzrestart")) $("spritzrestart").onclick = () => {
    stopSpritz(); spritzIdx = 0; spritzShown = 0; clearSpritzPlace();
    $("spritzprog").value = 0; renderSpritzWord(); };
  if ($("spritzwpm")) $("spritzwpm").addEventListener("input", () => {
    $("spritzwpmval").textContent = $("spritzwpm").value;
    if (spritzStyle() === "swift" && $("swiftspeed")) {
      $("swiftspeed").textContent = "Steady \u00b7 " + $("spritzwpm").value + " wpm";
    }
    clearTimeout(spritzSaveTimer);
    spritzSaveTimer = setTimeout(() => {
      const p = prefs(); p.spritzWpm = Number($("spritzwpm").value); savePrefs(p);
    }, 400);
  });
  // Kairo's gesture: tap the stage to stop or start again.
  if ($("spritzstage")) $("spritzstage").addEventListener("click", () => {
    if (spritzStyle() !== "swift") return;
    spritzPlaying ? stopSpritz() : startSpritz();
  });

  // Space plays and pauses, the arrows nudge the speed -- but only while the
  // Spritz dialog is open, so they never fight the reader's own shortcuts.
  document.addEventListener("keydown", (e) => {
    const m = $("spritzmodal");
    if (!m || !m.classList.contains("on")) return;
    if (e.key === "Escape") { stopSpritz(); m.classList.remove("on"); return; }
    if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.key !== "Escape") return;
    if (e.key === " ") {
      e.preventDefault();
      spritzPlaying ? stopSpritz() : startSpritz();
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const s = $("spritzwpm");
      const step = 25 * (e.key === "ArrowUp" ? 1 : -1);
      s.value = String(Math.min(700, Math.max(150, Number(s.value) + step)));
      $("spritzwpmval").textContent = s.value;
    }
  }, true);
  ["spritzmodal", "moonmodal"].forEach((id) => {
    const m = $(id); if (!m) return;
    m.addEventListener("click", (e) => { if (e.target === m) m.classList.remove("on"); });
  });

  /* ---- Dandelion thesaurus popup ---- */
  const DAND_COLORS = ["#FF9900","#2F8A87","#7B4B94","#C8452F","#2F6FA5","#8F9A3F","#A05A8A","#3F7F5F"];
  let dandOpen = false;
  let dandLastWord = null;
  let dandHoverTimer = null;
  let dandHoverWord = null;
  const thesCache = { index: null, forms: null, chunks: {} };

  async function loadThesIndex() {
    if (thesCache.index) return thesCache.index;
    try { const r = await fetch("/thesaurus/index.json"); thesCache.index = await r.json(); } catch (e) { thesCache.index = null; }
    return thesCache.index;
  }
  async function loadThesForms() {
    if (thesCache.forms) return thesCache.forms;
    try { const r = await fetch("/thesaurus/irregular-forms.json"); const d = await r.json(); thesCache.forms = (d && d.forms) || {}; }
    catch (e) { thesCache.forms = {}; }
    return thesCache.forms;
  }
  async function loadThesChunk(letter) {
    if (thesCache.chunks[letter]) return thesCache.chunks[letter];
    const key = (letter && /[a-z]/.test(letter)) ? letter : "other";
    try { const r = await fetch("/thesaurus/chunks/" + key + ".json"); const d = await r.json(); thesCache.chunks[key] = (d && d.words) || {}; }
    catch (e) { thesCache.chunks[key] = {}; }
    return thesCache.chunks[key];
  }
  function chunkKeyFor(w) { const c = (w || "")[0]; return /[a-z]/.test(c) ? c : "other"; }

  async function thesLookup(raw) {
    const w = String(raw || "").toLowerCase().replace(/[^a-z'-]/g, "");
    if (!w || w.length < 2) return null;
    await loadThesIndex();
    const forms = await loadThesForms();
    const candidates = [w];
    const irr = forms[w];
    if (irr) {
      if (Array.isArray(irr)) candidates.push(...irr);
      else candidates.push(irr);
    }
    // existing base-form rules
    try { candidates.push(...baseCandidates(w)); } catch (e) {}
    const seenCand = new Set();
    for (const cand of candidates) {
      const c = String(cand).toLowerCase();
      if (!c || seenCand.has(c)) continue;
      seenCand.add(c);
      const chunk = await loadThesChunk(chunkKeyFor(c));
      if (chunk && chunk[c]) return { word: c, record: chunk[c], original: w };
    }
    return null;
  }

  function wordAtPoint(x, y) {
    const spot = caretSpot(x, y);
    if (!spot || !spot.node) return null;
    let node = spot.node;
    if (node.nodeType !== Node.TEXT_NODE) {
      // try to find a text node inside
      if (node.firstChild) {
        const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
        const t = w.nextNode();
        if (t) node = t;
        else return null;
      } else return null;
    }
    if (!page || !page.contains(node)) return null;
    const text = node.data || "";
    let off = spot.off;
    if (off > text.length) off = text.length;
    const isWordChar = (ch) => /[A-Za-z'-]/.test(ch);
    let start = off, end = off;
    while (start > 0 && isWordChar(text[start - 1])) start--;
    while (end < text.length && isWordChar(text[end])) end++;
    const word = text.slice(start, end);
    if (!word || !/[A-Za-z]/.test(word)) return null;
    try {
      const range = document.createRange();
      range.setStart(node, start); range.setEnd(node, end);
      const rect = range.getBoundingClientRect();
      return { word, rect, node, start, end };
    } catch (e) { return { word, rect: null, node, start, end }; }
  }

  function closeDandelion() {
    const el = $("dandpop");
    if (!el) return;
    el.classList.remove("on");
    el.hidden = true;
    el.classList.remove("dand-sheet");
    dandOpen = false;
  }
  function openDandelion(word, rect) {
    thesLookup(word).then((res) => {
      if (!res) return;
      const rec = res.record || {};
      const senses = Array.isArray(rec.s) ? rec.s : [];
      // alternatives per sense
      const senseAlts = senses.map((sn) => {
        const members = Array.isArray(sn[2]) ? sn[2] : [];
        const seen = new Set();
        const uniq = [];
        for (const m of members) {
          const k = String(m).toLowerCase();
          if (k === res.word || k === res.original) continue;
          if (seen.has(k)) continue;
          seen.add(k); uniq.push(String(m));
        }
        return uniq;
      });
      // round-robin pick up to 10
      const tips = [];
      const used = new Set();
      let round = 0, progress = true;
      while (tips.length < 10 && progress) {
        progress = false;
        for (let si = 0; si < senseAlts.length; si++) {
          if (tips.length >= 10) break;
          const list = senseAlts[si];
          if (round < list.length) {
            const cand = list[round];
            const k = cand.toLowerCase();
            if (!used.has(k)) { used.add(k); tips.push({ text: cand, sense: si }); progress = true; }
          }
        }
        round++;
        if (round > 50) break;
      }
      if (!tips.length && !(rec.a && rec.a.length)) return;

      const el = $("dandpop");
      if (!el) return;
      $("dandWord").textContent = res.original || res.word;
      dandLastWord = res.original || res.word;

      // flower
      const flower = $("dandFlower");
      flower.innerHTML = "";
      const n = tips.length;
      const R = 86;
      const cx = 130, cy = 100;
      // connecting lines first (behind the petals)
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "dand-lines");
      svg.setAttribute("width", "260");
      svg.setAttribute("height", "200");
      svg.style.position = "absolute";
      svg.style.left = "0";
      svg.style.top = "0";
      svg.style.pointerEvents = "none";
      const pts = tips.map((t, i) => {
        const ang = (2 * Math.PI * i / Math.max(1, n)) - Math.PI / 2;
        return { x: cx + R * Math.cos(ang), y: cy + R * Math.sin(ang), t };
      });
      pts.forEach((p) => {
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", cx); line.setAttribute("y1", cy);
        line.setAttribute("x2", p.x); line.setAttribute("y2", p.y);
        line.setAttribute("stroke", "var(--line)");
        line.setAttribute("stroke-width", "1");
        line.setAttribute("stroke-dasharray", "3 3");
        svg.appendChild(line);
      });
      flower.appendChild(svg);

      const core = document.createElement("div");
      core.className = "dand-core";
      core.textContent = res.word;
      flower.appendChild(core);

      pts.forEach((p) => {
        const t = p.t;
        const x = p.x, y = p.y;
        const btn = document.createElement("button");
        btn.className = "dand-tip";
        const wspan = document.createElement("span");
        wspan.className = "dand-tipword";
        wspan.textContent = t.text;
        btn.appendChild(wspan);
        const pos = (senses[t.sense] && senses[t.sense][0]) ? senses[t.sense][0] : "";
        if (pos) {
          const pspan = document.createElement("span");
          pspan.className = "dand-tippo";
          pspan.textContent = " (" + pos + ")";
          btn.appendChild(pspan);
        }
        btn.style.left = (x - 40) + "px";
        btn.style.top = (y - 12) + "px";
        btn.style.borderColor = "var(--accent)";
        btn.style.color = "var(--text)";
        btn.addEventListener("click", () => { copyAlt(t.text); });
        btn.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); copyAlt(t.text); }
        });
        flower.appendChild(btn);
      });

      // definition caption (first sense)
      const defEl = $("dandDef");
      defEl.innerHTML = "";
      if (senses.length) {
        const sn = senses[0];
        const pos = sn[0] || "";
        const definition = sn[1] || "";
        const ex = sn[3];
        defEl.innerHTML = "<b>" + escHtml(pos) + "</b> " + escHtml(definition) +
          (ex ? " <i>\"" + escHtml(ex) + "\"</i>" : "");
      }

      // more words grouped by sense
      const more = $("dandMore");
      more.innerHTML = "";
      if (senses.length > 1 || senses.some((s) => (s[2] || []).length > 2)) {
        const h = document.createElement("div"); h.className = "dand-sec";
        const hh = document.createElement("h4"); hh.textContent = "More words"; h.appendChild(hh);
        senses.forEach((sn, si) => {
          const members = Array.isArray(sn[2]) ? sn[2] : [];
          const alts = members.filter((m) => String(m).toLowerCase() !== res.word && String(m).toLowerCase() !== res.original);
          if (!alts.length) return;
          const senseDiv = document.createElement("div"); senseDiv.className = "dand-sense";
          const stitle = document.createElement("div"); stitle.className = "dand-stitle";
          stitle.textContent = "Sense " + (si + 1) + " (" + (sn[0] || "") + "): " + (sn[1] || "");
          stitle.style.color = DAND_COLORS[si % DAND_COLORS.length];
          senseDiv.appendChild(stitle);
          const chips = document.createElement("div"); chips.className = "dand-chips";
          const seen = new Set();
          for (const m of alts) {
            const k = String(m).toLowerCase();
            if (seen.has(k)) continue; seen.add(k);
            const chip = document.createElement("button"); chip.className = "dand-chip"; chip.textContent = m;
            chip.addEventListener("click", () => copyAlt(m));
            chips.appendChild(chip);
          }
          senseDiv.appendChild(chips);
          h.appendChild(senseDiv);
        });
        more.appendChild(h);
      }

      // antonyms
      const antEl = $("dandAnt");
      antEl.innerHTML = "";
      const ants = Array.isArray(rec.a) ? rec.a : [];
      if (ants.length) {
        const h = document.createElement("div"); h.className = "dand-sec";
        const hh = document.createElement("h4"); hh.textContent = "Opposites"; h.appendChild(hh);
        const chips = document.createElement("div"); chips.className = "dand-chips";
        for (const a of ants) {
          const chip = document.createElement("button"); chip.className = "dand-chip"; chip.textContent = a;
          chip.addEventListener("click", () => copyAlt(a));
          chips.appendChild(chip);
        }
        h.appendChild(chips);
        antEl.appendChild(h);
      }

      // position
      el.hidden = false;
      el.classList.add("on");
      dandOpen = true;
      // decide sheet mode for touch
      const touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
      if (touch) el.classList.add("dand-sheet");
      else el.classList.remove("dand-sheet");

      if (!touch && rect) {
        const pw = el.offsetWidth, ph = el.offsetHeight;
        let left = rect.right + 8;
        let top = rect.top;
        if (left + pw > window.innerWidth - 8) left = rect.left - pw - 8;
        if (top + ph > window.innerHeight - 8) top = window.innerHeight - ph - 8;
        if (top < 8) top = 8;
        if (left < 8) left = 8;
        el.style.left = left + "px";
        el.style.top = top + "px";
      } else if (!touch) {
        el.style.left = "16px"; el.style.top = "16px";
      }
    }).catch(() => {});
  }
  function escHtml(s) { return String(s == null ? "" : s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }
  function copyAlt(text) {
    try { navigator.clipboard.writeText(text); } catch (e) {}
    toast("Copied \"" + text + "\"");
  }

  // hover dwell
  function cancelDandHover() {
    if (dandHoverTimer) { clearTimeout(dandHoverTimer); dandHoverTimer = null; }
    dandHoverWord = null;
  }
  document.addEventListener("mousemove", (e) => {
    if (!creativeReadingOn()) return;
    if (dandOpen) {
      const pel = $("dandpop");
      if (pel) {
        const r = pel.getBoundingClientRect();
        const margin = 80;
        if (e.clientX < r.left - margin || e.clientX > r.right + margin ||
            e.clientY < r.top - margin || e.clientY > r.bottom + margin) {
          closeDandelion(); cancelDandHover();
        }
      }
      return;
    }
    const info = wordAtPoint(e.clientX, e.clientY);
    if (!info) { cancelDandHover(); return; }
    if (info.word === dandHoverWord) return;
    cancelDandHover();
    dandHoverWord = info.word;
    dandHoverTimer = setTimeout(() => {
      const r = info.rect;
      openDandelion(info.word, r);
    }, 1800);
  }, { passive: true });

  // close triggers
  if (scroller) scroller.addEventListener("scroll", () => { closeDandelion(); cancelDandHover(); }, { passive: true });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && dandOpen) { closeDandelion(); e.preventDefault(); return; }
    if (e.altKey && (e.key === "t" || e.key === "T")) {
      if (!creativeReadingOn()) return;
      // open for last hover word or selection
      e.preventDefault();
      let w = dandHoverWord || dandLastWord;
      if (!w) {
        const sel = (window.getSelection && window.getSelection().toString().trim()) || "";
        if (sel) w = sel.split(/\s+/)[0];
      }
      if (w) openDandelion(w, null);
    }
  }, true);
  if ($("dandClose")) $("dandClose").addEventListener("click", closeDandelion);
  document.addEventListener("click", (e) => {
    const el = $("dandpop");
    if (!el || !dandOpen) return;
    if (el.contains(e.target)) return;
    if (e.target.closest && e.target.closest("#page")) return; // clicking text keeps? close on outside only
    closeDandelion();
  });

  // touch long-press
  let touchTimer = null;
  document.addEventListener("touchstart", (e) => {
    if (!creativeReadingOn()) return;
    const t = e.touches && e.touches[0];
    if (!t) return;
    const info = wordAtPoint(t.clientX, t.clientY);
    if (!info) return;
    if (touchTimer) clearTimeout(touchTimer);
    touchTimer = setTimeout(() => {
      openDandelion(info.word, info.rect);
    }, 700);
  }, { passive: true });
  document.addEventListener("touchend", () => { if (touchTimer) { clearTimeout(touchTimer); touchTimer = null; } }, { passive: true });
  document.addEventListener("touchmove", () => { if (touchTimer) { clearTimeout(touchTimer); touchTimer = null; } }, { passive: true });

  // close on chapter/theme/font changes: hook into existing? We'll close on hash/popstate and beforeunload
  window.addEventListener("hashchange", closeDandelion);
  window.addEventListener("popstate", closeDandelion);

  start();
})();