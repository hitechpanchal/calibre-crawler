#!/usr/bin/env python3
"""Keep the Help panels honest - by running the keys, not grepping for them.

Checks, in this order:

1. Every key printed in the reader's Help overlay is turned into a synthetic
   keydown and fed to the reader's own handler (tools/check_keys.js lifts the
   handler out of js/reader-main.js and evaluates it against a fake DOM). A row
   passes only when that handler actually reacts: it calls one of the reader's
   functions, calls preventDefault/stopPropagation, or changes state. This is
   what catches a listed key that is dead - "Shift + -" used to be - and a key
   that fires the wrong thing.
1b. The same keydown is also run through the reader's own `keyCombo`, and the
   normalised combination must be a value in `DEFAULT_KEYS` or a fixed key of
   that Help section (arrows, Space, Enter, Escape, the PDF/Spritz/Focus keys).
   So a row keeps passing only while it still resolves to a real binding: the
   old "Shift + -" drift ("Shift+_" against a "Shift+-" default) now fails even
   if some other branch happens to react.
2. The same for the library's Help menu, against index.html's keydown handler.
3. The reader's rebindable actions all have a label and a default.
4. With --http: the app answers on the usual URLs, and the service worker's
   shell lists the split script.

    py -3 tools/check_help.py            # read files only
    py -3 tools/check_help.py --http     # also probe a running server

Node is needed for the handler run (it ships with the app's build tooling).
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
READER = HERE / "reader.html"
READER_JS = HERE / "js" / "reader-main.js"
INDEX = HERE / "index.html"
SW = HERE / "sw.js"
RUNNER = HERE / "tools" / "check_keys.js"


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="replace")


def plain(html: str) -> str:
    return re.sub(r"<[^>]+>", "", html).strip()


# Every key the reader Help prints, and the handler it must reach. The event
# is the physical keydown a real keyboard sends: "Shift + -" arrives as "_",
# and keyCombo normalises it back to "Shift+-".
READER_CASES: dict[tuple[str, str], tuple[str, dict, bool]] = {
    # Reading
    ("Reading", "←"): ("main", {"key": "ArrowLeft"}, True),
    ("Reading", "→"): ("main", {"key": "ArrowRight"}, True),
    ("Reading", "↑"): ("main", {"key": "ArrowUp"}, True),
    ("Reading", "↓"): ("main", {"key": "ArrowDown"}, True),
    ("Reading", "Page Up"): ("main", {"key": "PageUp"}, True),
    ("Reading", "Page Down"): ("main", {"key": "PageDown"}, True),
    ("Reading", "Home"): ("main", {"key": "Home"}, True),
    ("Reading", "End"): ("main", {"key": "End"}, True),
    ("Reading", "Space"): ("main", {"key": " "}, True),
    ("Reading", "A"): ("main", {"key": "a"}, True),
    ("Reading", "L"): ("main", {"key": "l"}, True),
    ("Reading", "["): ("main", {"key": "["}, True),
    ("Reading", "]"): ("main", {"key": "]"}, True),
    ("Reading", "S"): ("main", {"key": "s"}, True),
    ("Reading", "F"): ("main", {"key": "f"}, True),
    ("Reading", "Esc"): ("main", {"key": "Escape"}, True),
    ("Reading", "?"): ("main", {"key": "?", "shift": True}, True),
    # Selection
    ("Selection", "F"): ("main", {"key": "f"}, True),
    ("Selection", "H"): ("main", {"key": "h"}, True),
    ("Selection", "Shift + N"): ("main", {"key": "N", "shift": True}, True),
    ("Selection", "C"): ("main", {"key": "c"}, True),
    ("Selection", "D"): ("main", {"key": "d"}, True),
    # Text and light
    ("Text and light", "Shift + ="): ("keys", {"key": "+", "shift": True}, True),
    ("Text and light", "Shift + -"): ("keys", {"key": "_", "shift": True}, True),
    ("Text and light", "Shift + D"): ("keys", {"key": "D", "shift": True}, True),
    # Focus mode
    ("Focus mode", "Space"): ("focus", {"key": " "}, True),
    ("Focus mode", "Shift + Space"): ("focus", {"key": " ", "shift": True}, True),
    ("Focus mode", "N"): ("focus", {"key": "n"}, True),
    ("Focus mode", "P"): ("focus", {"key": "p"}, True),
    ("Focus mode", "←"): ("focus", {"key": "ArrowLeft"}, True),
    ("Focus mode", "→"): ("focus", {"key": "ArrowRight"}, True),
    ("Focus mode", "↑"): ("focus", {"key": "ArrowUp"}, True),
    ("Focus mode", "↓"): ("focus", {"key": "ArrowDown"}, True),
    ("Focus mode", "Page Up"): ("focus", {"key": "PageUp"}, True),
    ("Focus mode", "Page Down"): ("focus", {"key": "PageDown"}, True),
    ("Focus mode", "U"): ("focus", {"key": "u"}, True),
    ("Focus mode", "B"): ("focus", {"key": "b"}, True),
    ("Focus mode", "["): ("focus", {"key": "["}, True),
    ("Focus mode", "]"): ("focus", {"key": "]"}, True),
    ("Focus mode", "Shift + ↑"): ("focus", {"key": "ArrowUp", "shift": True}, True),
    ("Focus mode", "Shift + ↓"): ("focus", {"key": "ArrowDown", "shift": True}, True),
    ("Focus mode", "Ctrl + ↑"): ("focus", {"key": "ArrowUp", "ctrl": True}, True),
    ("Focus mode", "Ctrl + ↓"): ("focus", {"key": "ArrowDown", "ctrl": True}, True),
    ("Focus mode", "Esc"): ("focus", {"key": "Escape"}, True),
    ("Focus mode", "F"): ("focus", {"key": "f"}, True),
    # Find in book
    ("Find in book", "Enter"): ("find", {"key": "Enter"}, True),
    ("Find in book", "Shift + Enter"): ("find", {"key": "Enter", "shift": True}, True),
    ("Find in book", "Esc"): ("find", {"key": "Escape"}, True),
    # The browser's own find: no reader handler should take it.
    ("Find in book", "Ctrl/Cmd + F"): ("main", {"key": "f", "ctrl": True}, False),
    # PDF page view
    ("PDF page view", "Ctrl +"): ("pdf", {"key": "+", "ctrl": True}, True),
    ("PDF page view", "Ctrl -"): ("pdf", {"key": "-", "ctrl": True}, True),
    ("PDF page view", "Ctrl 0"): ("pdf", {"key": "0", "ctrl": True}, True),
    ("PDF page view", "Home"): ("pdf", {"key": "Home"}, True),
    ("PDF page view", "End"): ("pdf", {"key": "End"}, True),
    # Speed reader
    ("Speed reader (Spritz / Swift)", "Space"): ("spritz", {"key": " "}, True),
    ("Speed reader (Spritz / Swift)", "↑"): ("spritz", {"key": "ArrowUp"}, True),
    ("Speed reader (Spritz / Swift)", "↓"): ("spritz", {"key": "ArrowDown"}, True),
    ("Speed reader (Spritz / Swift)", "Esc"): ("spritz", {"key": "Escape"}, True),
    # Flashcards
    ("Flashcards", "Space"): ("flash", {"key": " "}, True),
    ("Flashcards", "Enter"): ("flash", {"key": "Enter"}, True),
    ("Flashcards", "←"): ("flash", {"key": "ArrowLeft"}, True),
    ("Flashcards", "→"): ("flash", {"key": "ArrowRight"}, True),
    ("Flashcards", "Page Up"): ("flash", {"key": "PageUp"}, True),
    ("Flashcards", "Page Down"): ("flash", {"key": "PageDown"}, True),
    ("Flashcards", "Esc"): ("flash", {"key": "Escape"}, True),
    # Vocabulary
    ("Vocabulary", "Space"): ("vocab", {"key": " "}, True),
    ("Vocabulary", "Enter"): ("vocab", {"key": "Enter"}, True),
    ("Vocabulary", "←"): ("vocab", {"key": "ArrowLeft"}, True),
    ("Vocabulary", "→"): ("vocab", {"key": "ArrowRight"}, True),
    ("Vocabulary", "Page Up"): ("vocab", {"key": "PageUp"}, True),
    ("Vocabulary", "Page Down"): ("vocab", {"key": "PageDown"}, True),
    ("Vocabulary", "1"): ("vocab", {"key": "1"}, True),
    ("Vocabulary", "A"): ("vocab", {"key": "a"}, True),
    ("Vocabulary", "2"): ("vocab", {"key": "2"}, True),
    ("Vocabulary", "H"): ("vocab", {"key": "h"}, True),
    ("Vocabulary", "3"): ("vocab", {"key": "3"}, True),
    ("Vocabulary", "G"): ("vocab", {"key": "g"}, True),
    ("Vocabulary", "Esc"): ("vocab", {"key": "Escape"}, True),
}

# Keys the reader handles with fixed branches rather than through DEFAULT_KEYS,
# per Help section. A key listed in Help that is neither one of these nor a
# DEFAULT_KEYS combination is drift: the panel promises something the key
# mapping cannot deliver.
FIXED_KEYS: dict[str, set[str]] = {
    "Reading": {"Escape", "Space", "ArrowLeft", "ArrowRight", "ArrowUp",
                "ArrowDown", "PageUp", "PageDown", "Home", "End"},
    "Focus mode": {"Escape", "Space", "Shift+Space", "ArrowLeft", "ArrowRight",
                   "ArrowUp", "ArrowDown", "PageUp", "PageDown",
                   "Ctrl+ArrowUp", "Ctrl+ArrowDown",
                   "Shift+ArrowUp", "Shift+ArrowDown"},
    "Find in book": {"Enter", "Shift+Enter", "Escape"},
    "PDF page view": {"Ctrl+=", "Ctrl+-", "Ctrl+0", "Home", "End"},
    "Speed reader (Spritz / Swift)": {"Space", "ArrowUp", "ArrowDown", "Escape"},
    "Flashcards": {"Space", "Enter", "ArrowLeft", "ArrowRight", "PageUp",
                   "PageDown", "Escape"},
    "Vocabulary": {"Space", "Enter", "ArrowLeft", "ArrowRight", "PageUp",
                   "PageDown", "Escape", "1", "2", "3", "A", "H", "G"},
}
# A key Help says the app leaves alone: it must NOT resolve to a binding.
UNBOUND_KEYS: set[tuple[str, str]] = {("Find in book", "Ctrl/Cmd + F")}

LIBRARY_CASES: dict[str, dict] = {
    "/": {"key": "/"},
    "Ctrl/Cmd + K": {"key": "k", "ctrl": True},
    "↓": {"key": "ArrowDown"},
    "j": {"key": "j"},
    "↑": {"key": "ArrowUp"},
    "k": {"key": "k"},
    "Enter": {"key": "Enter"},
    "E": {"key": "e"},
    "F": {"key": "f"},
    "Esc": {"key": "Escape"},
}


def reader_rows(page: str) -> list[tuple[str, str]]:
    """(section, kbd label) for every key the reader Help prints."""
    start = page.find('id="helpmodal"')
    end = page.find("<!-- Quote card maker -->", start)
    chunk = page[start:end if end > 0 else len(page)]
    rows: list[tuple[str, str]] = []
    section = ""
    for m in re.finditer(r"<h4[^>]*>(.*?)</h4>|<tr>(.*?)</tr>", chunk, re.S):
        if m.group(1) is not None:
            section = plain(m.group(1))
            continue
        cell = re.search(r"<td[^>]*>(.*?)</td>", m.group(2), re.S)
        if not cell:
            continue
        text = plain(cell.group(1))
        if "in the page box" in text:
            continue  # a phrase about the PDF page box, not a shortcut
        for k in re.findall(r"<kbd>(.*?)</kbd>", cell.group(1), re.S):
            rows.append((section, plain(k)))
    return rows


def library_rows(page: str) -> list[str]:
    """Every key the library's Help menu prints under Keyboard - library."""
    start = page.find("Keyboard — library")
    if start < 0:
        return []
    chunk = page[start:start + 4000]
    labels: list[str] = []
    for m in re.finditer(r'<div class="cheat-row"><code>(.*?)</code>'
                         r'|<div class="cheat-note">', chunk, re.S):
        if m.group(1) is None:
            break
        labels.append(plain(m.group(1)))
    return labels


def check_defaults(js: str) -> list[str]:
    problems = []
    tail = js.split("function keyLabel", 1)[-1][:1200]
    for action in ("up", "down", "theme", "auto", "listen", "side", "focus",
                   "fold", "unit", "nextUnit", "prevUnit", "slow", "fast",
                   "help", "hl", "note", "card", "define"):
        head = js.split("const DEFAULT_KEYS", 1)[-1][:900]
        if f"{action}:" not in head:
            problems.append(f"reader: DEFAULT_KEYS has no {action!r} entry")
        if f"{action}:" not in tail:
            problems.append(f"reader: keyLabel has no {action!r} label")
    return problems


def run_handlers(reader: list[tuple[str, str, dict]],
                 library: list[tuple[str, dict]]
                 ) -> tuple[dict, dict[str, str], dict, list[str]]:
    """Run every case through tools/check_keys.js; key by (context, label).

    Also returns each Help label's normalised combination (keyCombo on the
    physical keydown) and the reader's DEFAULT_KEYS, so the caller can prove
    the Help keys reach a binding rather than merely a live handler.
    """
    job = {"reader": {}, "library": [], "map": []}
    for section, label, event in reader:
        ctx = READER_CASES[(section, label)][0]
        job["reader"].setdefault(ctx, []).append({"label": label, "event": event})
        job["map"].append({"label": label, "event": event})
    for label, event in library:
        job["library"].append({"label": label, "event": event})

    try:
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False,
                                         encoding="utf-8") as fh:
            json.dump(job, fh)
            name = fh.name
        proc = subprocess.run(["node", str(RUNNER), name], capture_output=True,
                              text=True, encoding="utf-8", timeout=60)
    except FileNotFoundError:
        return {}, {}, {}, ["node was not found; the key handlers need it"]
    except subprocess.TimeoutExpired:
        return {}, {}, {}, ["tools/check_keys.js timed out"]
    finally:
        try:
            Path(name).unlink()
        except (OSError, UnboundLocalError):
            pass

    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip().splitlines()
        return {}, {}, {}, ["tools/check_keys.js failed: "
                            + (detail[-1] if detail else f"exit {proc.returncode}")]
    try:
        data = json.loads(proc.stdout)
    except ValueError:
        return {}, {}, {}, ["tools/check_keys.js printed no JSON"]

    results = {}
    for r in data.get("results", []):
        results[(r["context"], r["label"])] = (r["handled"], r.get("calls", []))
    combos = {c["label"]: c["combo"] for c in data.get("combos", []) if "combo" in c}
    defaults = data.get("defaults") or {}
    return results, combos, defaults, list(data.get("errors", []))


def probe(url: str) -> tuple[int, bytes]:
    with urllib.request.urlopen(url, timeout=5) as res:  # noqa: S310 (loopback)
        return res.status, res.read()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--http", action="store_true",
                    help="also check a server already running on 127.0.0.1:8765")
    args = ap.parse_args()

    problems: list[str] = []
    if not READER_JS.is_file():
        problems.append("js/reader-main.js is missing; run tools/split_reader.py")
    reader_js = read(READER_JS) if READER_JS.is_file() else ""
    reader_html = read(READER)
    index_html = read(INDEX)
    sw = read(SW)

    # 1 + 2. What the panels print, matched to the cases above.
    reader_keys: list[tuple[str, str, dict]] = []
    for section, label in reader_rows(reader_html):
        case = READER_CASES.get((section, label))
        if case is None:
            problems.append(f"reader Help: no case for {label!r} in {section!r}"
                            " (add it to READER_CASES)")
            continue
        reader_keys.append((section, label, case[1]))

    library_keys: list[tuple[str, dict]] = []
    for label in library_rows(index_html):
        event = LIBRARY_CASES.get(label)
        if event is None:
            problems.append(f"library Help: no case for {label!r}"
                            " (add it to LIBRARY_CASES)")
            continue
        library_keys.append((label, event))

    results, combos, defaults, harness_problems = run_handlers(reader_keys, library_keys)
    problems += harness_problems

    # 1b. The Help key must normalise, through the reader's own keyCombo, to a
    # DEFAULT_KEYS combination or to a fixed key of that section. A handler
    # reacting is not enough: a key can reach the wrong function, and the old
    # "Shift + -" bug proved a row can be listed while its combination no
    # longer exists in DEFAULT_KEYS.
    bindings = {str(c) for combos_for_action in defaults.values()
                for c in (combos_for_action or [])}
    for section, label, _event in reader_keys:
        combo = combos.get(label)
        if combo is None:
            continue  # the harness reported why
        if (section, label) in UNBOUND_KEYS:
            if combo in bindings:
                problems.append(f"reader Help {section}: {label!r} is listed as "
                                f"the browser's, but the app binds {combo!r}")
            continue
        if combo in bindings or combo in FIXED_KEYS.get(section, set()):
            continue
        problems.append(
            f"reader Help {section}: {label!r} normalises to {combo!r}, which is "
            "neither a DEFAULT_KEYS combination nor a fixed key of this section")

    for section, label, _event in reader_keys:
        ctx, _e, want = READER_CASES[(section, label)]
        got = results.get((ctx, label))
        if got is None:
            continue  # the harness reported why
        handled, calls = got
        if handled != want:
            where = f"reader Help {section}: {label!r} via the {ctx} handler"
            if want:
                problems.append(f"{where} is listed but nothing reacted")
            else:
                problems.append(f"{where} should be left to the browser but "
                                f"the app took it ({', '.join(calls) or 'preventDefault'})")

    for label, _event in library_keys:
        got = results.get(("library", label))
        if got is None:
            continue
        if not got[0]:
            problems.append(f"library Help: {label!r} is listed but the "
                            "keydown handler did not react")

    # 3. Rebindable actions.
    problems += check_defaults(reader_js)

    if "/js/reader-main.js" not in sw:
        problems.append("sw.js shell does not list /js/reader-main.js")

    # 4. Live server.
    if args.http:
        base = "http://127.0.0.1:8765"
        for path in ("/", "/reader", "/sw.js", "/js/reader-main.js"):
            try:
                status, body = probe(base + path)
            except Exception as exc:  # noqa: BLE001 - report, do not trace
                problems.append(f"{path}: {exc}")
                continue
            if status != 200:
                problems.append(f"{path}: HTTP {status}")
            if path == "/sw.js":
                if not re.search(rb'cc-shell-v(\d+)', body):
                    problems.append("sw.js: no cache version")

    if problems:
        print("Help and code disagree:")
        for p in problems:
            print("  -", p)
        return 1
    checked = len(reader_keys) + len(library_keys)
    print(f"Help, code and shell agree ({checked} keys run through the handlers "
          f"and their keyCombo mappings).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
