#!/usr/bin/env python3
"""Build guide.html: the Feature Guide page with the app theme and a side contents bar.

Run from the app root:  python tools/build_guide.py

Steps:
1. Read every `html[data-theme="id"]{...}` block from index.html.
2. Put those blocks into tools/guide_style.html at the `/*__APP_THEMES__*/` marker.
3. Run pandoc on Documentation/FEATURES_GUIDE.md with that style as the header.
4. Shape the body like the reader Help overlay: move the h1 into a sticky
   header bar, put the opening text in a note card, and mark the four
   "What it is / Why it exists / How to use it / Shortcuts" lead-ins as
   small labels. Wrap the page in a flex layout with a sticky <aside>
   contents bar built from the h2/h3 headings and the guide text. Add a
   small script that reads the app theme (localStorage crawlerTheme, then
   /api/ui library theme), applies a custom theme, toggles the bar on small
   screens and marks the current section as you scroll.
"""
import html
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "Documentation" / "FEATURES_GUIDE.md"
OUT = ROOT / "guide.html"
STYLE = ROOT / "tools" / "guide_style.html"
INDEX = ROOT / "index.html"
MARKER = "/*__APP_THEMES__*/"


def find_pandoc():
    cand = os.environ.get("PANDOC") or shutil.which("pandoc")
    if cand and Path(cand).exists():
        return cand
    home = Path.home() / "AppData" / "Local" / "Pandoc" / "pandoc.exe"
    if home.exists():
        return str(home)
    sys.exit("pandoc not found: set PANDOC to the pandoc program")


def theme_css():
    text = INDEX.read_text(encoding="utf-8")
    seen = {}
    # Only real CSS blocks: plain theme ids, and no braces inside the block.
    # This skips JS template strings in index.html such as
    # html[data-theme="${id}"]{...}.
    for m in re.finditer(r'html\[data-theme="([a-z0-9-]+)"\]\{([^{}]*)\}', text):
        seen[m.group(1)] = m.group(0).strip()
    return "\n".join(seen[k] for k in seen)


def strip_tags(s):
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def build_nav(body):
    # h2 parts are groups; each group holds its h3 sections and can fold.
    groups = []
    for m in re.finditer(r'<h([23]) id="([^"]+)">(.*?)</h\1>', body, flags=re.S):
        lvl = int(m.group(1))
        hid = m.group(2)
        label = strip_tags(m.group(3))
        if not label:
            continue
        if lvl == 2:
            groups.append([(hid, label), []])
        elif groups:
            groups[-1][1].append((hid, label))
    out = []
    for (gid, glabel), subs in groups:
        subid = "gns-" + gid
        out.append(f'<div class="gngroup" data-group="{html.escape(gid)}">')
        if subs:
            esc = html.escape(glabel)
            out.append(
                f'<div class="gnhead"><button type="button" class="gntoggle" '
                f'aria-expanded="true" aria-controls="{html.escape(subid)}" '
                f'data-label="{esc}" aria-label="Collapse {esc}" '
                f'title="Collapse {esc}"><span aria-hidden="true">\u25be</span></button>'
                f'<a class="lvl1" href="#{html.escape(gid)}">{esc}</a></div>'
            )
            out.append(f'<div class="gnsubs" id="{html.escape(subid)}">')
        else:
            out.append(
                f'<div class="gnhead"><a class="lvl1" '
                f'href="#{html.escape(gid)}">{html.escape(glabel)}</a></div>'
            )
        for sid, slabel in subs:
            out.append(f'<a class="lvl2" href="#{html.escape(sid)}">{html.escape(slabel)}</a>')
        if subs:
            out.append('</div>')
        out.append('</div>')
    return "\n".join(out)


SCRIPT = r"""<script>
(function () {
  var root = document.documentElement;
  function clean(t) {
    return String(t || "").replace(/^kairo-dark$/, "hitech-dark").replace(/^kairo$/, "hitech");
  }
  function customThemeCss(id) {
    var list = [];
    try { list = JSON.parse(localStorage.getItem("crawlerCustomThemes") || "[]"); } catch (e) {}
    var found = null;
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) found = list[i];
    if (!found || !found.vars) return false;
    var rules = [];
    Object.keys(found.vars).forEach(function (k) {
      if (!/^--[a-z0-9-]+$/.test(k)) return;
      var v = String(found.vars[k]).replace(/[;{}]/g, "").trim().slice(0, 160);
      if (v) rules.push(k + ":" + v);
    });
    if (!rules.length) return false;
    var st = document.getElementById("guideCustomTheme");
    if (!st) { st = document.createElement("style"); st.id = "guideCustomTheme"; document.head.appendChild(st); }
    st.textContent = 'html[data-theme="' + id + '"]{' + rules.join(";") + "}";
    return true;
  }
  function hasThemeCss(id) {
    try {
      for (var i = 0; i < document.styleSheets.length; i++) {
        var rules = document.styleSheets[i].cssRules || [];
        for (var j = 0; j < rules.length; j++) {
          var sel = rules[j].selectorText || "";
          if (sel.indexOf('html[data-theme="' + id + '"]') === 0) return true;
        }
      }
    } catch (e) { return true; }
    return false;
  }
  function applyTheme(id) {
    id = clean(id);
    var isCustom = /^custom-/.test(id);
    if (id && (!isCustom || customThemeCss(id)) && hasThemeCss(id)) {
      root.dataset.theme = id;
      return;
    }
    root.dataset.theme = "light";
  }
  var saved = "";
  try { saved = localStorage.getItem("crawlerTheme") || ""; } catch (e) {}
  if (saved) applyTheme(saved); else root.dataset.theme = "light";
  fetch("/api/ui").then(function (r) { return r.json(); }).then(function (d) {
    var lib = (d && d.state && d.state.library) || {};
    if (typeof lib.theme === "string" && lib.theme) {
      var t = clean(lib.theme);
      current = t;
      applyTheme(t);
      try { localStorage.setItem("crawlerTheme", t); } catch (e) {}
    }
  }).catch(function () {});
  var current = root.dataset.theme || "light";
  window.addEventListener("storage", function (e) {
    if (e.key === "crawlerTheme") { current = e.newValue || "light"; applyTheme(current); }
    else if (e.key === "crawlerCustomThemes") applyTheme(current);
  });

  var btn = document.getElementById("gmenubtn");
  var nav = document.getElementById("gnav");
  function setOpen(on) {
    document.body.classList.toggle("gnavopen", on);
    if (btn) btn.setAttribute("aria-expanded", String(on));
  }
  if (btn) btn.addEventListener("click", function () {
    setOpen(!document.body.classList.contains("gnavopen"));
  });
  if (nav) nav.addEventListener("click", function (e) {
    if (e.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") setOpen(false); });
  document.addEventListener("click", function (e) {
    if (!document.body.classList.contains("gnavopen")) return;
    if (nav && nav.contains(e.target)) return;
    if (btn && btn.contains(e.target)) return;
    setOpen(false);
  });

  /* Fold each part group in the contents bar. All groups start collapsed;
     the open groups are remembered in localStorage. */
  var OPEN_KEY = "guideNavOpen";
  var openIds = [];
  try {
    openIds = JSON.parse(localStorage.getItem(OPEN_KEY) || "[]");
  } catch (e) {}
  if (!(openIds instanceof Array)) openIds = [];
  function saveOpen() {
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(openIds)); } catch (e) {}
  }
  var groups = [].slice.call(document.querySelectorAll(".gnav .gngroup"));
  function setGroup(g, open, persist) {
    g.classList.toggle("collapsed", !open);
    var btn = g.querySelector(".gntoggle");
    if (btn) {
      var label = btn.getAttribute("data-label") || "";
      var word = open ? "Collapse " : "Expand ";
      btn.setAttribute("aria-expanded", String(open));
      btn.setAttribute("aria-label", word + label);
      btn.title = word + label;
    }
    var id = g.getAttribute("data-group"), at = openIds.indexOf(id);
    if (open && at < 0) openIds.push(id);
    if (!open && at >= 0) openIds.splice(at, 1);
    if (persist) saveOpen();
  }
  groups.forEach(function (g) {
    var id = g.getAttribute("data-group");
    setGroup(g, openIds.indexOf(id) >= 0, false);
    var btn = g.querySelector(".gntoggle");
    if (btn) btn.addEventListener("click", function () {
      setGroup(g, g.classList.contains("collapsed"), true);
    });
  });
  /* A link to a section opens the group that holds it. */
  function openForTarget() {
    var id = (location.hash || "").slice(1);
    if (!id) return;
    var el = document.getElementById(id);
    if (!el || !el.closest) return;
    var grp = el.closest(".gngroup");
    if (grp && grp.classList.contains("collapsed")) setGroup(grp, true, true);
  }
  openForTarget();
  window.addEventListener("hashchange", openForTarget);

  var links = [].slice.call(document.querySelectorAll(".gnav a"));
  var heads = links.map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); });
  function spy() {
    var cur = null, curIdx = -1;
    for (var i = 0; i < heads.length; i++) {
      if (heads[i] && heads[i].getBoundingClientRect().top <= 120) { cur = heads[i].id; curIdx = i; }
    }
    if (!cur && heads[0]) { cur = heads[0].id; curIdx = 0; }
    /* Mark the current link, and its group label when the link is a sub-item. */
    var groupHref = "";
    for (var g = curIdx; g >= 0; g--) {
      if (links[g].classList.contains("lvl1")) { groupHref = links[g].getAttribute("href"); break; }
    }
    links.forEach(function (a) {
      var href = a.getAttribute("href");
      var on = href === "#" + cur || href === groupHref;
      a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
    var act = links.filter(function (a) { return a.getAttribute("href") === "#" + cur; })[0];
    if (act && nav && window.innerWidth > 900) {
      var r = act.getBoundingClientRect(), nr = nav.getBoundingClientRect();
      if (r.top < nr.top + 24 || r.bottom > nr.bottom - 24) act.scrollIntoView({ block: "nearest" });
    }
  }
  var ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    var ran = false;
    /* Paint frames can pause in a background tab, so add a timer fallback. */
    function once() { if (ran) return; ran = true; ticking = false; spy(); }
    requestAnimationFrame(once);
    setTimeout(once, 120);
  }, { passive: true });
  window.addEventListener("resize", spy);
  window.addEventListener("hashchange", spy);
  window.addEventListener("load", spy);
  spy();
})();
</script>"""


def main():
    css = STYLE.read_text(encoding="utf-8")
    if MARKER not in css:
        sys.exit("tools/guide_style.html has no " + MARKER + " marker")
    css = css.replace(MARKER, theme_css())
    header = ROOT / "tools" / "_guide_header.html"
    header.write_text("<style>\n" + css + "\n</style>\n", encoding="utf-8")
    try:
        subprocess.run([
            find_pandoc(), str(SRC), "-s",
            "--metadata", "pagetitle=Calibre Crawler — Feature Guide",
            "-H", str(header), "-o", str(OUT),
        ], check=True)
    finally:
        header.unlink(missing_ok=True)

    text = OUT.read_text(encoding="utf-8")
    m = re.search(r"<body>(.*?)</body>", text, flags=re.S)
    if not m:
        sys.exit("pandoc output has no body")
    body = m.group(1)
    nav = build_nav(body)
    if not nav:
        sys.exit("no h2/h3 headings found in the guide")

    # The h1 becomes the sticky header bar.
    h1 = re.search(r"<h1[^>]*>.*?</h1>", body, flags=re.S)
    if h1:
        title = strip_tags(h1.group(0))
        body = body[:h1.start()] + body[h1.end():]
    else:
        title = "Calibre Crawler \u2014 Feature Guide"

    # Lead-ins become small labels, as the h4 labels in the Help body.
    body = re.sub(r"<p><strong>(What it is|Why it exists|How to use it|Shortcuts)\."
                  r"</strong></p>", r"<h4>\1</h4>", body)
    body = re.sub(r"<strong>(What it is|Why it exists|How to use it|Shortcuts)\."
                  r"</strong>", r'<strong class="lead">\1</strong>', body)

    # The text before the first part goes in a note card.
    first = body.find("<h2")
    if first > 0:
        body = '<div class="gintro">' + body[:first] + "</div>\n" + body[first:]

    page = (
        '<div class="glayout">\n'
        '<button type="button" class="gmenubtn" id="gmenubtn" aria-expanded="false" '
        'aria-controls="gnav">\u2630 Contents</button>\n'
        '<aside class="gnav" id="gnav" aria-label="Guide contents">\n'
        '<div class="gnavtitle">Contents</div>\n'
        f'<nav>\n{nav}\n</nav>\n'
        '</aside>\n'
        '<div class="gcol">\n'
        f'<header class="ghead"><span class="gheadtitle">{html.escape(title)}</span>'
        '<span class="gheadhint">Short key lists are in the <code>?</code> Help</span>'
        '</header>\n'
        f'<main class="gmain">\n{body}\n</main>\n'
        '</div>\n'
        '</div>\n' + SCRIPT + "\n"
    )
    text = text[:m.start(1)] + "\n" + page + text[m.end(1) + len("</body>"):]
    text = text.replace("<html xmlns=\"http://www.w3.org/1999/xhtml\">",
                        "<html xmlns=\"http://www.w3.org/1999/xhtml\" data-theme=\"light\">", 1)
    OUT.write_text(text, encoding="utf-8")
    print("built", OUT.name, "-", len(re.findall(r'<a class="lvl', nav)), "contents links")


if __name__ == "__main__":
    main()
