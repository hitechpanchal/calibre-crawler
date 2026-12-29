"""Highlights jump to their words; the translation copies the page's styles;
the band uses the reader's own keys, wheel and edge clicks."""
from pathlib import Path

p = Path(__file__).resolve().parent.parent / "js" / "reader-main.js"
data = p.read_text(encoding="utf-8")


def rep(old, new):
    global data
    assert data.count(old) == 1, (old[:70], data.count(old))
    data = data.replace(old, new)


# --- the highlight jump ---------------------------------------------------
rep('''    const jump = e.target.closest("[data-jump]");
    if (jump) {
      const ann = st.annotations.find((a) => a.id === jump.dataset.jump);
      if (!ann) return;
      if (PDF) { await pdfGoto(Number(ann.page) || 1, ann.id); return; }
      if (ann.chapter !== cur) await openChapter(ann.chapter, false);
      setTimeout(() => {
        const item = live.find((x) => x.ann.id === ann.id);
        if (item) {
          const rect = item.range.getBoundingClientRect();
          scroller.scrollBy({ top: rect.top - 130, behavior: "smooth" });
          showAnnPop(item, Math.min(window.innerWidth - 40, rect.left + 60),
            Math.max(120, rect.top));
        }
      }, 120);
      return;
    }
''',
    '''    const jump = e.target.closest("[data-jump]");
    if (jump) {
      const ann = st.annotations.find((a) => a.id === jump.dataset.jump);
      if (!ann) return;
      if (PDF) { await pdfGoto(Number(ann.page) || 1, ann.id); return; }
      if (ann.chapter !== cur) await openChapter(ann.chapter, false);
      setTimeout(() => jumpToAnn(ann), 150);
      return;
    }
''')

rep('''  $("selbar").addEventListener("click", async (e) => {
''',
    '''  // A highlight's home is its exact words, not the top of its chapter. The
  // chapter paints asynchronously, so wait for the mark to exist, put its page
  // in view (a spread needs a page, a scroll needs a scroll), then place the
  // card beside the words where they now sit.
  function jumpToAnn(ann) {
    let tries = 0;
    const go = () => {
      const item = live.find((x) => x.ann.id === ann.id);
      if (!item) {
        if (++tries > 30) { toast("That highlight is not in this chapter."); return; }
        setTimeout(go, 100);
        return;
      }
      const pane = scroller.getBoundingClientRect();
      const rect = item.range.getBoundingClientRect();
      if (spread) {
        const g = colGeom();
        const k = Math.floor((rect.left - pane.left + scroller.scrollLeft -
          pageOriginX()) / (g.pitch * g.count) + 0.02);
        goPage(Math.max(0, k));
      } else {
        scroller.scrollTop = Math.max(0, scroller.scrollTop + rect.top - pane.top -
          pane.height * 0.3);
      }
      setTimeout(() => {
        const now = item.range.getBoundingClientRect();
        showAnnPop(item, Math.min(window.innerWidth - 40, now.left + 60),
          Math.max(120, now.top));
      }, 320);
    };
    go();
  }

  $("selbar").addEventListener("click", async (e) => {
''')

# --- the translation wears the page's classes -----------------------------
rep('''      blocks.push({ tag: tag, text: text, list: list });
''',
    '''      blocks.push({ tag: tag, text: text, list: list,
        cls: el.getAttribute("class") || "",
        sty: el.getAttribute("style") || "" });
''')

rep('''      el.textContent = texts[k];
    });
    if (!body.childNodes.length) {
''',
    '''      el.textContent = texts[k];
      // The book's class names and inline styles come across too, so its own
      // CSS paints this block as it paints the page.
      if (b.cls) el.className = b.cls;
      if (b.sty) el.setAttribute("style", b.sty);
    });
    if (!body.childNodes.length) {
''')

rep('''    pageTransText = blocks.map((b) => b.text).join("\\n\\n");
    const link = $("ptgoogle");
    if (link) link.href = googleUrl(pageTransText, lang);
    body.innerHTML = '<p class="pt-msg">Translating…</p>';
''',
    '''    pageTransText = blocks.map((b) => b.text).join("\\n\\n");
    const link = $("ptgoogle");
    if (link) link.href = googleUrl(pageTransText, lang);
    // The page's own body classes (a Calibre style sheet, a font, alignment)
    // move to the band, so the chapter's CSS reaches the translation.
    const pg = $("page");
    if (pg) {
      const keep = Array.from(pg.classList).filter((c) =>
        c !== "spread" && c !== "empty" && c !== "coverpage" &&
        !c.startsWith("turn-") && !c.startsWith("fade-"));
      body.className = "pt-body" + (keep.length ? " " + keep.join(" ") : "");
    }
    body.innerHTML = '<p class="pt-msg">Translating…</p>';
''')

# --- the band has no buttons of its own -----------------------------------
rep('''  // A page turn in the band turns the book, and the translation follows it.
  const ptPrev = $("ptprev");
  if (ptPrev) ptPrev.onclick = () => { step(-1); ptFollow(); };
  const ptNext = $("ptnext");
  if (ptNext) ptNext.onclick = () => { step(1); ptFollow(); };
''', '''''')

rep('''  const scrollerTrans = $("scroller");
  if (scrollerTrans) {
    // Keys, the band buttons and the wheel all move the scroll box: wait for
    // it to settle, then translate the page it stopped on.
    scrollerTrans.addEventListener("scroll", () => { if (pageTransOn) ptFollow(); },
      { passive: true });
  }
''',
    '''  const scrollerTrans = $("scroller");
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
''')

p.write_text(data, encoding="utf-8")
print("reader-main.js patched")
