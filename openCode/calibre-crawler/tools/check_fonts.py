"""Check that every font Calibre Crawler uses is local, present and held offline.

Run:  python tools/check_fonts.py

Checks:
  1. Every @font-face in index.html, reader.html and vendor/quotecard/cardmaker.css
     points to a local file that exists (no http/https font URLs).
  2. Every font file under vendor/ is listed in the service worker SHELL, so the
     app keeps its faces when the browser is offline.
  3. The first family of each reader Font menu stack and each library theme font
     stack is either declared by a local @font-face or is a known system face.
  4. Every quote-card face in vendor/quotecard/cardfonts.js has its file.
  5. No commercial font file is bundled under vendor/.
  6. Both pages load js/user-fonts.js (import your own fonts) and the file is
     in the offline shell.
"""
import io
import os
import re
import sys

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT_EXTS = (".woff2", ".woff", ".ttf", ".otf", ".pfb")
SYSTEM_UI = {"system-ui", "-apple-system", "Segoe UI", "Arial", "Helvetica",
             "Verdana", "Trebuchet MS", "Tahoma", "Georgia", "Palatino Linotype",
             "Palatino", "Book Antiqua", "Courier New", "Iowan Old Style"}
SYSTEM_READER = {"Bookerly", "Garamond", "Minion", "Minion Pro", "Georgia",
                 "Palatino", "Palatino Linotype", "Calibre"}
# Commercial faces must not ship as files. Names may still appear in a stack
# as a preference for an installed copy, with a bundled fallback after them.
COMMERCIAL_HINTS = ("bookerly", "minion", "amazonember", "amazon-ember",
                    "adobegaramond", "adobe-garamond", "adobecaslon")
errors = []


def read(rel):
    with io.open(os.path.join(APP, rel), "r", encoding="utf-8") as f:
        return f.read()


def font_files():
    out = []
    for root, _dirs, files in os.walk(os.path.join(APP, "vendor")):
        for name in files:
            if name.lower().endswith(FONT_EXTS):
                out.append(os.path.relpath(os.path.join(root, name), APP)
                           .replace("\\", "/"))
    return sorted(out)


def check_face_rules(rel, declared):
    text = read(rel)
    for block in re.findall(r"@font-face\s*\{(.*?)\}", text, re.S):
        m = re.search(r"font-family\s*:\s*['\"]?([^'\";}]+)", block)
        if m:
            declared.add(m.group(1).strip())
        for url in re.findall(r"url\(\s*['\"]?([^'\")]+)", block):
            if url.startswith("http://") or url.startswith("https://") or url.startswith("//"):
                errors.append("%s: remote font URL %s" % (rel, url))
                continue
            if url.startswith("/"):
                target = url[1:]
            else:
                target = os.path.normpath(os.path.join(os.path.dirname(rel), url))
            target = target.replace("\\", "/")
            if not os.path.isfile(os.path.join(APP, target)):
                errors.append("%s: missing font file %s" % (rel, url))


def first_family(stack):
    first = stack.split(",")[0].strip().strip("'\"")
    return first


def main():
    files = font_files()
    declared_index, declared_reader, declared_card = set(), set(), set()
    check_face_rules("index.html", declared_index)
    check_face_rules("reader.html", declared_reader)
    check_face_rules("vendor/quotecard/cardmaker.css", declared_card)

    # 2. service worker SHELL holds every font file
    sw = read("sw.js")
    m = re.search(r"const\s+SHELL\s*=\s*\[(.*?)\];", sw, re.S)
    shell = set(re.findall(r"\"([^\"]+)\"", m.group(1))) if m else set()
    for rel in files:
        if "/" + rel not in shell:
            errors.append("sw.js SHELL is missing /%s" % rel)
        low = os.path.basename(rel).lower()
        for hint in COMMERCIAL_HINTS:
            if hint in low:
                errors.append("commercial font file must not be bundled: %s" % rel)

    # 2b. own-font import script on both pages and offline
    if not os.path.isfile(os.path.join(APP, "js", "user-fonts.js")):
        errors.append("js/user-fonts.js is missing")
    if "/js/user-fonts.js" not in shell:
        errors.append("sw.js SHELL is missing /js/user-fonts.js")
    for page in ("index.html", "reader.html"):
        if 'src="/js/user-fonts.js"' not in read(page):
            errors.append("%s: does not load /js/user-fonts.js" % page)

    # 3a. library theme fonts
    m = re.search(r"const\s+THEME_FONTS\s*=\s*\[(.*?)\];", read("index.html"), re.S)
    if not m:
        errors.append("index.html: THEME_FONTS list not found")
    else:
        for label, _q, stack in re.findall(r"label:\s*\"([^\"]+)\",\s*stack:\s*(['\"])(.*?)\2",
                                           m.group(1)):
            fam = first_family(stack)
            if fam not in declared_index and fam not in SYSTEM_UI:
                errors.append("index.html theme font %s starts with unbundled %s"
                              % (label, fam))

    # 3b. reader Font menu
    m = re.search(r"const\s+FONTS\s*=\s*\[(.*?)\n\s*\];", read("js/reader-main.js"), re.S)
    if not m:
        errors.append("js/reader-main.js: FONTS list not found")
    else:
        for stack in re.findall(r"stack:\s*\"((?:[^\"\\]|\\.)*)\"", m.group(1)):
            stack = stack.replace('\\"', '"')
            if stack == "inherit":
                continue
            fam = first_family(stack)
            if fam not in declared_reader and fam not in SYSTEM_READER:
                errors.append("reader Font menu: unbundled first family %s" % fam)

    # 4. quote-card faces
    cf = read("vendor/quotecard/cardfonts.js")
    for fname in re.findall(r"file:\s*'([^']+)'", cf):
        card = os.path.join(APP, "vendor", "quotecard", "fonts", "card", fname)
        root = os.path.join(APP, "vendor", "quotecard", "fonts", fname)
        if not (os.path.isfile(card) or os.path.isfile(root)):
            errors.append("cardfonts.js: missing %s" % fname)

    print("font files in vendor/: %d" % len(files))
    print("library @font-face families: %s" % ", ".join(sorted(declared_index)))
    print("reader @font-face families: %d" % len(declared_reader))
    print("card @font-face families: %s" % ", ".join(sorted(declared_card)))
    print("all in sw.js SHELL: %s" % ("yes" if not any("SHELL" in e for e in errors) else "no"))
    if errors:
        print("\nFAILED:")
        for e in errors:
            print("  - " + e)
        return 1
    print("OK: every font is local, present and listed in the offline shell.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
