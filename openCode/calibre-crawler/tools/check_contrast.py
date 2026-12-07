#!/usr/bin/env python3
"""Check (and optionally fix) text contrast in every app theme.

Themes are CSS token blocks: `html[data-theme="id"]{...}` in index.html and
`html[data-apptheme="id"]{...}` in reader.html. Both are parsed, the reader's
`--app-` prefix is dropped, and every foreground/background pair the UI really
draws is checked against WCAG 2.1:

    4.5:1  body and small text (text, muted, dim, link, tag/chip/badge,
           error, header, pressed buttons)
    3.0:1  the accent ink on an accent fill (large/bold labels only)

    py -3 tools/check_contrast.py          # report only
    py -3 tools/check_contrast.py --fix    # nudge failing colours, rewrite both files

--fix moves only the failing colour, in small steps toward the nearest of
black/white, until it passes; hue families are preserved as far as possible and
the two files are kept identical.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
FILES = {
    "index": (HERE / "index.html", r'html\[data-theme="([^"]+)"\]\{([^}]*)\}'),
    "reader": (HERE / "reader.html", r'html\[data-apptheme="([^"]+)"\]\{([^}]*)\}'),
}

# token pairs the interface actually puts together
PAIRS = [
    ("text", "bg", 4.5), ("text", "panel", 4.5), ("text", "panel2", 4.5),
    ("text", "hover", 4.5), ("text", "sel", 4.5),
    ("muted", "bg", 4.5), ("muted", "panel", 4.5), ("muted", "panel2", 4.5),
    ("muted", "hover", 4.5),
    ("dim", "bg", 4.5), ("dim", "panel", 4.5), ("dim", "panel2", 4.5),
    ("link", "bg", 4.5), ("link", "panel", 4.5),
    ("btn-ink", "btn-bg", 4.5), ("btn-ink", "btn-hover", 4.5),
    ("press-text", "press-bg", 4.5),
    # The only accent-ink use is the ✓ drawn on the accent-filled tick, not
    # on accent-soft (that is press-bg/press-text, checked above).
    ("accent-ink", "accent", 3.0),
    ("head-text", "head-bg", 4.5), ("head-dim", "head-bg", 4.5),
    ("search-text", "search-bg", 4.5), ("muted", "search-bg", 4.5),
    ("dim", "search-bg", 4.5),
    ("tag-text", "tag-bg", 4.5), ("chip-text", "chip-bg", 4.5),
    ("press-text", "accent-soft", 4.5),
    ("badge-text", "badge-bg", 4.5),
    ("err-text", "bg", 4.5), ("err-text", "panel", 4.5),
]

TOKEN_RE = re.compile(r"--(app-)?([a-z0-9-]+):\s*(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})\s*;")


def parse(path: Path, block_re: str) -> list[tuple[str, list[tuple[str, str]]]]:
    text = path.read_text(encoding="utf-8")
    themes = []
    for m in re.finditer(block_re, text):
        tokens = []
        for t in TOKEN_RE.finditer(m.group(2)):
            tokens.append((t.group(2), t.group(3)))
        themes.append((m.group(1), tokens))
    return themes


def rgb(value: str) -> tuple[float, float, float]:
    v = value.lstrip("#")
    if len(v) == 3:
        v = "".join(c * 2 for c in v)
    return tuple(int(v[i:i + 2], 16) / 255 for i in (0, 2, 4))


def lum(value: str) -> float:
    out = []
    for c in rgb(value):
        out.append(c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4)
    r, g, b = out
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def ratio(a: str, b: str) -> float:
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def mix(hex_color: str, target: str, t: float) -> str:
    """hex_color moved t of the way toward the black or white target."""
    a = rgb(hex_color)
    b = rgb(target)
    c = [round((x + (y - x) * t) * 255) for x, y in zip(a, b)]
    return "#" + "".join(f"{max(0, min(255, v)):02X}" for v in c)


def fix_pair(fg: str, bg: str, target: float) -> str:
    """Nudge fg toward black or white until it clears target against bg."""
    if ratio(fg, bg) >= target:
        return fg
    # Pick whichever extreme the background is not: dark bg needs a light fg.
    toward = "#FFFFFF" if lum(bg) < 0.5 else "#000000"
    best = fg
    for step in range(1, 101):
        candidate = mix(fg, toward, step / 100)
        best = candidate
        if ratio(candidate, bg) >= target:
            return candidate
    return best


def check() -> list[dict]:
    problems = []
    for label, (path, block_re) in FILES.items():
        themes = parse(path, block_re)
        if not themes:
            problems.append({"file": label, "theme": "-", "pair": "-",
                             "ratio": 0, "need": 0,
                             "note": "no theme blocks parsed"})
            continue
        for theme, tokens in themes:
            tok = dict(tokens)
            for fg, bg, need in PAIRS:
                if fg not in tok or bg not in tok:
                    continue
                r = ratio(tok[fg], tok[bg])
                if r + 1e-9 < need:
                    problems.append({"file": label, "theme": theme,
                                     "pair": f"{fg}/{bg}", "ratio": round(r, 2),
                                     "need": need, "fg": tok[fg], "bg": tok[bg]})
    return problems


def apply_fixes(problems: list[dict], dry: bool = False) -> int:
    changed = 0
    # theme -> token -> new colour, agreed across both files
    plan: dict[tuple[str, str], str] = {}
    for p in problems:
        if p.get("pair") == "-":
            continue
        fg, bg = p["pair"].split("/")
        key = (p["theme"], fg)
        colour = plan.get(key, p["fg"])
        plan[key] = fix_pair(colour, p["bg"], p["need"])
    for label, (path, block_re) in FILES.items():
        text = path.read_text(encoding="utf-8")

        def repl(m, plan=plan):
            nonlocal changed
            theme, body = m.group(1), m.group(2)
            new_body = body
            for (t, token), colour in plan.items():
                if t != theme:
                    continue
                pat = re.compile(r"(--(?:app-)?" + re.escape(token) + r":\s*)"
                                 r"(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})(\s*;)")
                new_body = pat.sub(lambda mm: mm.group(1) + colour + mm.group(3),
                                   new_body)
            if new_body == body:
                return m.group(0)
            changed += 1
            whole = m.group(0)
            return whole[:m.start(2) - m.start(0)] + new_body \
                + whole[m.end(2) - m.start(0):]

        text = re.sub(block_re, repl, text)
        if not dry:
            path.write_text(text, encoding="utf-8", newline="")
    return changed


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--fix", action="store_true", help="rewrite failing colours")
    args = ap.parse_args()

    problems = check()
    if args.fix and problems:
        rounds = 0
        while problems and rounds < 12:
            rounds += 1
            apply_fixes(problems)
            problems = check()
        print(f"fixed in {rounds} pass(es)")
    if problems:
        print(f"{len(problems)} contrast failures")
        for p in problems[:80]:
            if p.get("pair") == "-":
                print(f"  {p['file']}: {p['note']}")
            else:
                print(f"  {p['file']} {p['theme']}: {p['pair']} "
                      f"{p['ratio']}:1 (needs {p['need']}) {p['fg']} on {p['bg']}")
        return 1
    print("All theme text meets WCAG contrast targets.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
