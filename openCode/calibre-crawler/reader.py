#!/usr/bin/env python3
"""
Calibre Crawler's own reader - the engine behind /reader.

Standard library only. EPUBs are read straight out of the book folder and
turned into clean HTML chapters; MOBI/AZW3 first try Calibre's own
ebook-convert (it is already installed for the viewer), and a plain MOBI7 is
unpacked in-process when Calibre is missing; PDFs give up their text when the
file is simple enough, otherwise the page falls back to the browser's own PDF
viewer.

Nothing in the library is ever written. Highlights, notes and reading
positions live in reader-state.json beside this file, keyed by the same
"library:book" key the search page uses.
"""

from __future__ import annotations

import base64
import copy
import csv
import datetime
import hashlib
import html
import io
import json
import math
import mimetypes
import os
import posixpath
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import zipfile
import zlib
from html.parser import HTMLParser
from pathlib import Path

HERE = Path(__file__).resolve().parent
# User data lives in one folder now: book state, preferences and copied theme
# images. An older reader-state.json beside the app is copied in on first run
# and left in place as a backup.
USER_DIR = HERE / "user"
STATE_PATH = HERE / "reader-state.json"
try:
    USER_DIR.mkdir(parents=True, exist_ok=True)
    _user_state = USER_DIR / "reader-state.json"
    if not _user_state.exists() and STATE_PATH.is_file():
        _user_state.write_bytes(STATE_PATH.read_bytes())
    if _user_state.is_file() or not STATE_PATH.is_file():
        STATE_PATH = _user_state
except OSError:
    pass
CACHE_DIR = HERE / ".reader-cache"

COLORS = {"yellow", "green", "blue", "pink"}

_HEX = re.compile(r"^#[0-9a-f]{6}$", re.I)
_REF = re.compile(r"^[a-z0-9][a-z0-9_-]{0,31}$")


def norm_color(value) -> str:
    """A highlight is one of the four presets, or any #rrggbb the reader picked.

    Anything else falls back to yellow, so a corrupt colour cannot break a render.
    """
    c = str(value or "yellow").strip()
    if c in COLORS:
        return c
    return c.lower() if _HEX.match(c) else "yellow"


# --------------------------------------------------------------------------
# reading presets: categories and labels (optional metadata for highlights)
# --------------------------------------------------------------------------

DEFAULT_PRESET = "standard"


def _labels(*items):
    return [{"id": i, "name": name, "color": color} for i, name, color in items]


READING_PRESETS = [
    {"id": "standard", "name": "Standard", "categories": []},
    {
        "id": "study",
        "name": "Study",
        "categories": [
            {"id": "idea", "name": "Key idea", "style": "highlight", "tag": "!",
             "labels": _labels(("important", "Important", "yellow"),
                               ("review", "Review", "green"),
                               ("doubt", "Doubt", "blue"),
                               ("favorite", "Favorite", "pink"))},
            {"id": "question", "name": "Question", "style": "underline", "tag": "?",
             "labels": _labels(("open", "Open", "yellow"),
                               ("unclear", "Unclear", "blue"),
                               ("followup", "Follow up", "green"),
                               ("favorite", "Favorite", "pink"))},
            {"id": "quote", "name": "Quote", "style": "squiggly", "tag": "“",
             "labels": _labels(("beautiful", "Beautiful", "pink"),
                               ("funny", "Funny", "green"),
                               ("sad", "Sad", "blue"),
                               ("key", "Key", "yellow"))},
        ],
    },
    {
        "id": "fiction",
        "name": "Fiction",
        "categories": [
            {"id": "character", "name": "Character", "style": "underline", "tag": "C",
             "labels": _labels(("favorite", "Favorite", "pink"),
                               ("suspicious", "Suspicious", "blue"),
                               ("warm", "Warm", "yellow"),
                               ("funny", "Funny", "green"))},
            {"id": "plot", "name": "Plot", "style": "highlight", "tag": "P",
             "labels": _labels(("twist", "Twist", "pink"),
                               ("clue", "Clue", "yellow"),
                               ("important", "Important", "green"),
                               ("confusing", "Confusing", "blue"))},
            {"id": "feeling", "name": "Feeling", "style": "squiggly", "tag": "F",
             "labels": _labels(("happy", "Happy", "yellow"),
                               ("sad", "Sad", "blue"),
                               ("angry", "Angry", "pink"),
                               ("funny", "Funny", "green"))},
            {"id": "language", "name": "Language", "style": "underline", "tag": "L",
             "labels": _labels(("beautiful", "Beautiful", "pink"),
                               ("odd", "Odd", "yellow"),
                               ("learn", "Learn", "blue"),
                               ("favorite", "Favorite", "green"))},
            {"id": "thought", "name": "Thought", "style": "highlight", "tag": "T",
             "labels": _labels(("holistic", "Holistic", "yellow"),
                               ("practical", "Practical", "green"),
                               ("critical", "Critical", "blue"),
                               ("analytical", "Analytical", "pink"),
                               ("creative", "Creative", "yellow"),
                               ("convergent", "Convergent", "green"))},
        ],
    },
    {
        "id": "memoir",
        "name": "Memoir",
        "categories": [
            {"id": "people", "name": "People", "style": "underline", "tag": "@",
             "labels": _labels(("family", "Family", "pink"),
                               ("friend", "Friend", "green"),
                               ("rival", "Rival", "blue"),
                               ("mentor", "Mentor", "yellow"))},
            {"id": "turning", "name": "Turning point", "style": "highlight", "tag": "!",
             "labels": _labels(("choice", "Choice", "yellow"),
                               ("loss", "Loss", "blue"),
                               ("win", "Success", "green"),
                               ("change", "Change", "pink"))},
            {"id": "feeling", "name": "Feeling", "style": "squiggly", "tag": "F",
             "labels": _labels(("joy", "Joy", "yellow"),
                               ("sad", "Sad", "blue"),
                               ("anger", "Anger", "pink"),
                               ("funny", "Funny", "green"))},
            {"id": "lesson", "name": "Lesson", "style": "underline", "tag": "L",
             "labels": _labels(("insight", "Insight", "green"),
                               ("belief", "Belief", "yellow"),
                               ("regret", "Regret", "blue"),
                               ("advice", "Advice", "pink"))},
            {"id": "thought", "name": "Thought", "style": "highlight", "tag": "T",
             "labels": _labels(("holistic", "Holistic", "yellow"),
                               ("practical", "Practical", "green"),
                               ("critical", "Critical", "blue"),
                               ("analytical", "Analytical", "pink"),
                               ("creative", "Creative", "yellow"),
                               ("convergent", "Convergent", "green"))},
        ],
    },
    {
        "id": "technical",
        "name": "Technical",
        "categories": [
            {"id": "concept", "name": "Concept", "style": "highlight", "tag": "C",
             "labels": _labels(("keyterm", "Key term", "yellow"),
                               ("definition", "Definition", "green"),
                               ("example", "Example", "blue"),
                               ("note", "Note", "pink"))},
            {"id": "method", "name": "Method", "style": "underline", "tag": "M",
             "labels": _labels(("step", "Step", "yellow"),
                               ("rule", "Rule", "green"),
                               ("tool", "Tool", "blue"),
                               ("shortcut", "Shortcut", "pink"))},
            {"id": "problem", "name": "Problem", "style": "squiggly", "tag": "?",
             "labels": _labels(("bug", "Bug", "blue"),
                               ("cause", "Cause", "pink"),
                               ("fix", "Fix", "green"),
                               ("warning", "Warning", "yellow"))},
            {"id": "reference", "name": "Reference", "style": "highlight", "tag": "R",
             "labels": _labels(("command", "Command", "yellow"),
                               ("config", "Config", "green"),
                               ("link", "Link", "blue"),
                               ("source", "Source", "pink"))},
        ],
    },
    {
        "id": "selfhelp",
        "name": "Self-Help",
        "categories": [
            {"id": "habit", "name": "Habit", "style": "highlight", "tag": "H",
             "labels": _labels(("start", "Start", "yellow"),
                               ("stop", "Stop", "pink"),
                               ("routine", "Routine", "green"),
                               ("reminder", "Reminder", "blue"))},
            {"id": "mindset", "name": "Mindset", "style": "underline", "tag": "M",
             "labels": _labels(("belief", "Belief", "yellow"),
                               ("fear", "Fear", "blue"),
                               ("focus", "Focus", "green"),
                               ("courage", "Courage", "pink"))},
            {"id": "action", "name": "Action", "style": "squiggly", "tag": "!",
             "labels": _labels(("goal", "Goal", "yellow"),
                               ("step", "Step", "green"),
                               ("challenge", "Challenge", "blue"),
                               ("win", "Win", "pink"))},
            {"id": "lesson", "name": "Lesson", "style": "underline", "tag": "L",
             "labels": _labels(("insight", "Insight", "green"),
                               ("rule", "Rule", "yellow"),
                               ("story", "Story", "blue"),
                               ("reflection", "Reflection", "pink"))},
            {"id": "thought", "name": "Thought", "style": "highlight", "tag": "T",
             "labels": _labels(("holistic", "Holistic", "yellow"),
                               ("practical", "Practical", "green"),
                               ("critical", "Critical", "blue"),
                               ("analytical", "Analytical", "pink"),
                               ("creative", "Creative", "yellow"),
                               ("convergent", "Convergent", "green"))},
        ],
    },
    {
        "id": "spiritual",
        "name": "Spiritual",
        "categories": [
            {"id": "teaching", "name": "Teaching", "style": "highlight", "tag": "T",
             "labels": _labels(("principle", "Principle", "yellow"),
                               ("truth", "Truth", "green"),
                               ("law", "Law", "blue"),
                               ("parable", "Parable", "pink"))},
            {"id": "practice", "name": "Practice", "style": "underline", "tag": "P",
             "labels": _labels(("prayer", "Prayer", "yellow"),
                               ("meditation", "Meditation", "blue"),
                               ("ritual", "Ritual", "green"),
                               ("discipline", "Discipline", "pink"))},
            {"id": "experience", "name": "Experience", "style": "squiggly", "tag": "E",
             "labels": _labels(("peace", "Peace", "green"),
                               ("doubt", "Doubt", "blue"),
                               ("grace", "Grace", "yellow"),
                               ("struggle", "Struggle", "pink"))},
            {"id": "passage", "name": "Passage", "style": "highlight", "tag": "“",
             "labels": _labels(("inspiration", "Inspiration", "pink"),
                               ("verse", "Verse", "yellow"),
                               ("symbol", "Symbol", "green"),
                               ("question", "Question", "blue"))},
        ],
    },
]
_PRESETS_BY_ID = {p["id"]: p for p in READING_PRESETS}
_PRESET_IDS = set(_PRESETS_BY_ID)

# Custom presets the reader made in the preset editor. They live beside the
# reader state, so exports and notes search can resolve their label names too.
PRESETS_PATH = USER_DIR / "reading-presets.json"
CUSTOM_PRESET_LIMIT = 30
_CUSTOM_PRESET_MAX_CATS = 8
_CUSTOM_PRESET_MAX_LABELS = 12
_CUSTOM_PRESETS_CACHE: dict = {"stamp": None, "data": []}


def _clean_ref(value) -> str:
    """A category, label or preset id: lower-case letters, digits, - and _."""
    s = str(value or "").strip().lower()
    return s if _REF.fullmatch(s) else ""


def _clean_preset_text(value, limit: int = 40) -> str:
    return " ".join(str(value or "").split())[:limit]


def _preset_slug(value, fallback: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", str(value or "").lower()).strip("-")
    return (s[:28].strip("-")) or fallback


def _clean_label_color(value) -> str:
    c = str(value or "").strip()
    if c in COLORS:
        return c
    return c.lower() if _HEX.match(c) else "yellow"


def _clean_custom_presets(raw, strict: bool = False) -> list[dict]:
    """Check a list of reader-made presets and give every part a safe id."""
    out: list[dict] = []
    used_presets = set(_PRESET_IDS)
    if not isinstance(raw, list):
        if strict:
            raise Unsupported("presets must be a list")
        return out
    for item in raw[:CUSTOM_PRESET_LIMIT]:
        if not isinstance(item, dict):
            continue
        name = _clean_preset_text(item.get("name"))
        if not name:
            if strict:
                raise Unsupported("each custom preset needs a name")
            continue
        preset_id = _clean_ref(item.get("id"))
        if not preset_id or preset_id in used_presets:
            base = "custom-" + _preset_slug(name, "preset")
            preset_id = base
            n = 2
            while preset_id in used_presets:
                preset_id = f"{base}-{n}"
                n += 1
        used_presets.add(preset_id)
        cats: list[dict] = []
        used_cats: set[str] = set()
        raw_cats = item.get("categories")
        if not isinstance(raw_cats, list):
            raw_cats = []
        for c in raw_cats[:_CUSTOM_PRESET_MAX_CATS]:
            if not isinstance(c, dict):
                continue
            cname = _clean_preset_text(c.get("name"))
            if not cname:
                if strict:
                    raise Unsupported(f"preset \"{name}\" has a category with no name")
                continue
            cat_id = _clean_ref(c.get("id"))
            if not cat_id or cat_id in used_cats:
                base = _preset_slug(cname, "category")
                cat_id = base
                n = 2
                while cat_id in used_cats:
                    cat_id = f"{base}-{n}"
                    n += 1
            used_cats.add(cat_id)
            style = str(c.get("style") or "highlight")
            if style not in ("highlight", "underline", "squiggly"):
                style = "highlight"
            tag = str(c.get("tag") or "").strip()[:3]
            labels: list[dict] = []
            used_labels: set[str] = set()
            raw_labels = c.get("labels")
            if not isinstance(raw_labels, list):
                raw_labels = []
            for l in raw_labels[:_CUSTOM_PRESET_MAX_LABELS]:
                if not isinstance(l, dict):
                    continue
                lname = _clean_preset_text(l.get("name"))
                if not lname:
                    if strict:
                        raise Unsupported(
                            f"category \"{cname}\" has a label with no name")
                    continue
                label_id = _clean_ref(l.get("id"))
                if not label_id or label_id in used_labels:
                    base = _preset_slug(lname, "label")
                    label_id = base
                    n = 2
                    while label_id in used_labels:
                        label_id = f"{base}-{n}"
                        n += 1
                used_labels.add(label_id)
                labels.append({"id": label_id, "name": lname,
                               "color": _clean_label_color(l.get("color"))})
            if not labels:
                if strict:
                    raise Unsupported(
                        f"category \"{cname}\" needs at least one label")
                continue
            cats.append({"id": cat_id, "name": cname, "style": style,
                         "tag": tag, "labels": labels})
        if not cats:
            if strict:
                raise Unsupported(
                    f"preset \"{name}\" needs at least one category with a label")
            continue
        out.append({"id": preset_id, "name": name, "categories": cats,
                    "custom": True})
    return out


def custom_presets() -> list[dict]:
    """The reader-made presets from user/reading-presets.json."""
    try:
        st = PRESETS_PATH.stat()
        stamp = (st.st_mtime_ns, st.st_size)
    except OSError:
        stamp = None
    if stamp is not None and _CUSTOM_PRESETS_CACHE.get("stamp") == stamp:
        return copy.deepcopy(_CUSTOM_PRESETS_CACHE["data"])
    data: list[dict] = []
    if stamp is not None:
        try:
            raw = json.loads(PRESETS_PATH.read_text(encoding="utf-8"))
            items = raw.get("presets") if isinstance(raw, dict) else raw
            if isinstance(items, list):
                data = _clean_custom_presets(items)
        except Exception:
            data = []
    _CUSTOM_PRESETS_CACHE["stamp"] = stamp
    _CUSTOM_PRESETS_CACHE["data"] = data
    return copy.deepcopy(data)


def save_custom_presets(raw) -> list[dict]:
    """Save the custom presets and return every preset the reader can pick."""
    if not isinstance(raw, list):
        raise Unsupported("presets must be a list")
    if len(raw) > CUSTOM_PRESET_LIMIT:
        raise Unsupported(f"keep at most {CUSTOM_PRESET_LIMIT} custom presets")
    cleaned = _clean_custom_presets(raw, strict=True)
    try:
        PRESETS_PATH.parent.mkdir(parents=True, exist_ok=True)
        tmp = PRESETS_PATH.with_suffix(".json.tmp")
        tmp.write_text(json.dumps({"presets": cleaned}, indent=2,
                                  ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, PRESETS_PATH)
    except OSError as exc:
        raise Unsupported(f"could not save presets: {exc}")
    _CUSTOM_PRESETS_CACHE["stamp"] = None
    return reading_presets()


def _clean_preset(value) -> str:
    s = _clean_ref(value)
    if s in _PRESET_IDS:
        return s
    if s and any(p["id"] == s for p in custom_presets()):
        return s
    return ""


def reading_presets() -> list[dict]:
    """The built-in presets, then the reader-made ones."""
    return copy.deepcopy(READING_PRESETS) + custom_presets()


def _preset_for(preset_id) -> dict | None:
    pid = _clean_preset(preset_id) or DEFAULT_PRESET
    if pid in _PRESETS_BY_ID:
        return _PRESETS_BY_ID[pid]
    return next((p for p in custom_presets() if p["id"] == pid), None)


def _annotation_names(ann: dict, book_preset: str = "") -> tuple[str, str]:
    """Resolve an annotation's cat/label ids to display names.

    The preset saved on the annotation wins. Older callers that have no saved
    preset fall back to the book's current preset.
    """
    cat_id = _clean_ref(ann.get("cat"))
    label_id = _clean_ref(ann.get("label"))
    if not cat_id and not label_id:
        return "", ""
    preset = _preset_for(ann.get("preset") or book_preset)
    if not preset:
        return "", ""
    cat = next((c for c in preset.get("categories") or []
                if c.get("id") == cat_id), None)
    if not cat:
        return "", ""
    label = next((l for l in cat.get("labels") or []
                  if l.get("id") == label_id), None)
    return str(cat.get("name") or ""), str((label or {}).get("name") or "")


def _book_preset(ent: dict) -> str:
    prefs = ent.get("prefs") if isinstance(ent.get("prefs"), dict) else {}
    return _clean_preset(prefs.get("preset")) or DEFAULT_PRESET


MAX_ANNOTATIONS = 2000
MAX_NOTES = 500
MAX_SUMMARY_CHAPTERS = 500
SUMMARY_TEXT = 20000
MAX_CARDS = 2000
MAX_VOCAB = 2000
MAX_MASTER_VOCAB = 20000
MAX_QUOTES = 2000
MAX_MASTER_QUOTES = 20000
MAX_ZETTELS = 5000
MAX_MINDMAP_NODES = 400
MAX_MINDMAP_LABEL = 200

FORMAT_ORDER = ("EPUB", "AZW3", "MOBI", "PDF")


class Unsupported(Exception):
    """The book exists but this build cannot turn it into readable text."""


# --------------------------------------------------------------------------
# highlights, notes and reading positions (our own file, never the library)
# --------------------------------------------------------------------------

_STATE_LOCK = threading.Lock()
_STATE_CACHE: dict = {}
_BOOKS: dict = {}
_BOOKS_LOCK = threading.Lock()


def _state() -> dict:
    try:
        st = STATE_PATH.stat()
        stamp = (st.st_mtime_ns, st.st_size)
    except OSError:
        stamp = None
    if stamp is not None and _STATE_CACHE.get("stamp") == stamp:
        return _STATE_CACHE["data"]
    data: dict = {"books": {}, "vocab": [], "quotes": [], "zettels": []}
    try:
        raw = json.loads(STATE_PATH.read_text(encoding="utf-8"))
        if isinstance(raw, dict) and isinstance(raw.get("books"), dict):
            data = raw
    except Exception:
        pass
    if not isinstance(data.get("vocab"), list):
        data["vocab"] = []
    else:
        data.setdefault("vocab", [])
    if not isinstance(data.get("quotes"), list):
        data["quotes"] = []
    if not isinstance(data.get("zettels"), list):
        data["zettels"] = []
    _STATE_CACHE["stamp"], _STATE_CACHE["data"] = stamp, data
    return data


def _save(data: dict) -> None:
    tmp = STATE_PATH.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, STATE_PATH)
    _STATE_CACHE.pop("stamp", None)


def _empty_entry() -> dict:
    return {"annotations": [], "notes": [], "cards": [], "vocab": [],
            "quotes": [], "folds": [], "last": {}, "progress": {},
            "prefs": {}, "moon_pos": {},
            "mindmap": {"nodes": [], "template": "", "updated": ""},
            "mindmaps": {},
            "summary": {"overview": "", "chapters": []}}


def _summary_text(value) -> str:
    return str(value or "").strip()[:SUMMARY_TEXT]


def _clean_summary(raw) -> dict:
    """The whole-book summary and one summary block per chapter.

    The text comes from another AI chat, pasted by the reader, so it stays
    plain text: nothing is parsed or rewritten.
    """
    raw = raw if isinstance(raw, dict) else {}
    chapters: list[dict] = []
    for item in (raw.get("chapters") or []):
        if not isinstance(item, dict):
            continue
        text = _summary_text(item.get("text"))
        if not text:
            continue
        try:
            chapter = max(1, int(item.get("chapter") or 1))
        except (TypeError, ValueError):
            chapter = 1
        chapters.append({
            "id": str(item.get("id") or "")[:40],
            "chapter": chapter,
            "chapter_title": str(item.get("chapter_title") or "")[:200],
            "text": text,
            "created": str(item.get("created") or "")[:40],
            "updated": str(item.get("updated") or "")[:40],
        })
        if len(chapters) >= MAX_SUMMARY_CHAPTERS:
            break
    # One block per chapter: if old data holds two for the same chapter,
    # keep the one saved last.
    seen: dict[int, int] = {}
    unique: list[dict] = []
    for item in chapters:
        at = seen.get(item["chapter"])
        if at is None:
            seen[item["chapter"]] = len(unique)
            unique.append(item)
        elif (item["updated"] or item["created"]) > (unique[at]["updated"] or
                                                     unique[at]["created"]):
            unique[at] = item
    return {"overview": _summary_text(raw.get("overview")),
            "chapters": unique}


_MIND_COLOR = re.compile(r"^#[0-9a-f]{6}$", re.I)


def _clean_mindmap(raw) -> dict:
    """A mind map: keyword nodes on branches that radiate from one centre.

    Each node keeps one keyword, its place on the canvas (620 x 460), a
    colour and the id of its parent branch. An old basic map (a plain list)
    keeps every node; they read as branches of the first node.
    """
    if isinstance(raw, list):
        first = str((raw[0] or {}).get("id") or "") if raw and isinstance(raw[0], dict) else ""
        raw = {"nodes": [dict(n, parent=(first if i else ""))
                         for i, n in enumerate(raw) if isinstance(n, dict)]}
    raw = raw if isinstance(raw, dict) else {}
    nodes: list[dict] = []
    seen: set[str] = set()
    for i, item in enumerate(raw.get("nodes") or []):
        if not isinstance(item, dict):
            continue
        label = str(item.get("label") or "").strip()[:MAX_MINDMAP_LABEL]
        if not label:
            continue
        nid = str(item.get("id") or "").strip()[:40] or f"m{i:x}"
        while nid in seen:
            nid += "x"
        seen.add(nid)
        try:
            x = float(item.get("x", 310))
            y = float(item.get("y", 230))
        except (TypeError, ValueError):
            x, y = 310.0, 230.0
        if x != x or y != y:
            x, y = 310.0, 230.0
        x = max(0.0, min(620.0, x))
        y = max(0.0, min(460.0, y))
        color = str(item.get("color") or "").strip()
        if not _MIND_COLOR.match(color):
            color = ""
        shape = str(item.get("shape") or "").strip().lower()
        if shape not in ("rect", "circle", "ellipse", "underline"):
            shape = ""
        nodes.append({"id": nid, "label": label, "x": round(x, 1),
                      "y": round(y, 1),
                      "parent": str(item.get("parent") or "").strip()[:40],
                      "color": color.lower(), "shape": shape,
                      "collapsed": item.get("collapsed") is True})
        if len(nodes) >= MAX_MINDMAP_NODES:
            break
    ids = {n["id"] for n in nodes}
    for n in nodes:
        if n["parent"] and n["parent"] not in ids:
            n["parent"] = ""
    try:
        branch = float(raw.get("branch", 1.0))
    except (TypeError, ValueError):
        branch = 1.0
    if branch != branch:
        branch = 1.0
    branch = round(max(0.4, min(2.4, branch)), 2)
    return {"nodes": nodes,
            "template": str(raw.get("template") or "").strip()[:40],
            "branch": branch,
            "title": str(raw.get("title") or "").strip()[:200],
            "updated": str(raw.get("updated") or "").strip()[:40]}


_MIND_PALETTE = ("#d6453d", "#e07b1f", "#3d8f4a", "#2f6fb5",
                 "#7a4fc4", "#1e8f8f", "#b03a78", "#6b7a1f")
_SCOPE_RE = re.compile(r"^c(\d+)$")
MAX_MINDMAP_SCOPES = 600


def _scope_name(value) -> str:
    """A map scope: "book" for the whole book, or "c3" for chapter 3."""
    s = str(value or "").strip().lower()
    m = _SCOPE_RE.match(s)
    if m:
        try:
            return "c" + str(max(1, int(m.group(1))))
        except ValueError:
            return "book"
    return "book"


def _clean_mindmaps(raw) -> dict:
    out: dict = {}
    if not isinstance(raw, dict):
        return out
    for scope, item in raw.items():
        s = _scope_name(scope)
        mp = _clean_mindmap(item)
        if mp["nodes"] or mp["template"] or mp["updated"]:
            out[s] = mp
        if len(out) >= MAX_MINDMAP_SCOPES:
            break
    return out


def _book_mindmaps(ent: dict) -> dict:
    """All maps of a book: chapter maps plus the whole-book map."""
    maps = _clean_mindmaps(ent.get("mindmaps"))
    legacy = _clean_mindmap(ent.get("mindmap"))
    if "book" not in maps and (legacy["nodes"] or legacy["template"]
                               or legacy["updated"]):
        maps["book"] = legacy
    return maps


def mindmaps(key: str) -> dict:
    """Every mind map of one book, keyed by "book" or "c<chapter>"."""
    return _book_mindmaps(_state()["books"].get(key) or {})


def mindmap(key: str, scope: str = "book") -> dict:
    """One book's mind map for a scope, kept in reader-state.json."""
    return mindmaps(key).get(_scope_name(scope)) or _clean_mindmap({})


def save_mindmap(key: str, raw, scope: str = "book") -> dict:
    """Replace one scope's mind map with the nodes the reader sends."""
    scope = _scope_name(scope)
    mp = _clean_mindmap(raw)
    mp["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime())

    def work(ent: dict) -> dict:
        maps = _book_mindmaps(ent)
        maps[scope] = mp
        ent["mindmaps"] = maps
        ent.pop("mindmap", None)
        return dict(mp)

    return _mutate(key, work)


def delete_mindmap_node(key: str, node_id: str,
                        scope: str = "book") -> dict:
    """Remove one node; its child branches move up to its parent."""
    scope = _scope_name(scope)

    def work(ent: dict) -> dict:
        maps = _book_mindmaps(ent)
        mp = maps.get(scope) or _clean_mindmap({})
        gone = next((n for n in mp["nodes"] if n["id"] == node_id), None)
        if gone:
            mp["nodes"] = [n for n in mp["nodes"] if n["id"] != node_id]
            for n in mp["nodes"]:
                if n["parent"] == node_id:
                    n["parent"] = gone.get("parent") or ""
            mp["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime())
            maps[scope] = mp
            ent["mindmaps"] = maps
            ent.pop("mindmap", None)
        return mp

    return _mutate(key, work)


# --------------------------------------------------------------------------
# mind map PDF export (plain library-only PDF writer, vector shapes)
# --------------------------------------------------------------------------


def _pdf_str(value) -> str:
    return f"{value:.3f}".rstrip("0").rstrip(".") or "0"


def _pdf_text(value: str) -> bytes:
    s = str(value or "").replace("…", "...")
    s = s.encode("latin-1", "replace").decode("latin-1")
    s = s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    return s.encode("latin-1", "replace")


def _hex_rgb(value, fallback=(0.2, 0.4, 0.7)) -> tuple:
    c = str(value or "").strip()
    if _MIND_COLOR.match(c):
        return (int(c[1:3], 16) / 255.0, int(c[3:5], 16) / 255.0,
                int(c[5:7], 16) / 255.0)
    return fallback


def _mix_rgb(a, b, t: float) -> tuple:
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))


def _rgb_cmd(rgb, stroke=False) -> str:
    return f"{rgb[0]:.3f} {rgb[1]:.3f} {rgb[2]:.3f} {'RG' if stroke else 'rg'}"


def _pdf_round_rect(x0: float, y0: float, x1: float, y1: float,
                    r: float) -> str:
    r = max(0.0, min(r, (x1 - x0) / 2, (y1 - y0) / 2))
    k = 0.5523 * r
    return (f"{_pdf_str(x0 + r)} {_pdf_str(y0)} m "
            f"{_pdf_str(x1 - r)} {_pdf_str(y0)} l "
            f"{_pdf_str(x1 - r + k)} {_pdf_str(y0)} {_pdf_str(x1)} {_pdf_str(y0 + r - k)} {_pdf_str(x1)} {_pdf_str(y0 + r)} c "
            f"{_pdf_str(x1)} {_pdf_str(y1 - r)} l "
            f"{_pdf_str(x1)} {_pdf_str(y1 - r + k)} {_pdf_str(x1 - r + k)} {_pdf_str(y1)} {_pdf_str(x1 - r)} {_pdf_str(y1)} c "
            f"{_pdf_str(x0 + r)} {_pdf_str(y1)} l "
            f"{_pdf_str(x0 + r - k)} {_pdf_str(y1)} {_pdf_str(x0)} {_pdf_str(y1 - r + k)} {_pdf_str(x0)} {_pdf_str(y1 - r)} c "
            f"{_pdf_str(x0)} {_pdf_str(y0 + r)} l "
            f"{_pdf_str(x0)} {_pdf_str(y0 + r - k)} {_pdf_str(x0 + r - k)} {_pdf_str(y0)} {_pdf_str(x0 + r)} {_pdf_str(y0)} c h")


def _pdf_ellipse(cx: float, cy: float, rx: float, ry: float) -> str:
    kx, ky = rx * 0.5523, ry * 0.5523
    return (f"{_pdf_str(cx + rx)} {_pdf_str(cy)} m "
            f"{_pdf_str(cx + rx)} {_pdf_str(cy + ky)} {_pdf_str(cx + kx)} {_pdf_str(cy + ry)} {_pdf_str(cx)} {_pdf_str(cy + ry)} c "
            f"{_pdf_str(cx - kx)} {_pdf_str(cy + ry)} {_pdf_str(cx - rx)} {_pdf_str(cy + ky)} {_pdf_str(cx - rx)} {_pdf_str(cy)} c "
            f"{_pdf_str(cx - rx)} {_pdf_str(cy - ky)} {_pdf_str(cx - kx)} {_pdf_str(cy - ry)} {_pdf_str(cx)} {_pdf_str(cy - ry)} c "
            f"{_pdf_str(cx + kx)} {_pdf_str(cy - ry)} {_pdf_str(cx + rx)} {_pdf_str(cy - ky)} {_pdf_str(cx + rx)} {_pdf_str(cy)} c h")


def _mind_pdf_page(mp: dict, title: str, orient: str) -> bytes:
    """One A4 page with the map drawn as vector branches and node labels."""
    pw, ph = (595.0, 842.0) if orient == "portrait" else (842.0, 595.0)
    nodes = mp.get("nodes") or []
    try:
        bscale = max(0.4, min(2.4, float(mp.get("branch", 1.0))))
    except (TypeError, ValueError):
        bscale = 1.0
    by_id = {n.get("id"): n for n in nodes}

    def descendants(nid):
        out, stack = set(), [x.get("id") for x in nodes if x.get("parent") == nid]
        while stack:
            cur = stack.pop()
            if cur in out:
                continue
            out.add(cur)
            stack.extend(x.get("id") for x in nodes if x.get("parent") == cur)
        return out

    # Nodes below a folded branch are left out of the PDF.
    hidden = set()
    for n in nodes:
        if n.get("collapsed") is True:
            hidden |= descendants(n.get("id"))

    def depth(n):
        d, cur, guard = 0, n, 0
        while cur and cur.get("parent") and guard < 40:
            p = by_id.get(cur.get("parent"))
            if not p:
                break
            d += 1
            cur = p
            guard += 1
        return d

    def branch_color(n):
        cur, guard = n, 0
        while cur and guard < 40:
            if cur.get("color") and _MIND_COLOR.match(str(cur.get("color"))):
                return str(cur.get("color"))
            if not cur.get("parent"):
                break
            cur = by_id.get(cur.get("parent"))
            guard += 1
        return _MIND_PALETTE[0]

    def label_box(n, d):
        centre = d == 0
        label = str(n.get("label") or "")
        size = 15 if centre else (12 if d == 1 else 11)
        ch = 9.5 if centre else (7.6 if d == 1 else 6.8)
        text = label if centre else (label.upper() if d == 1 else label)
        max_ch = 24 if centre else (18 if d == 1 else 20)
        if len(text) > max_ch:
            text = text[:max_ch - 3] + "..."
        max_w = 260 if centre else 160
        w = max(110 if centre else 46,
                min(max_w, len(text) * ch + (34 if centre else 22)))
        h = 44 if centre else (28 if d == 1 else 24)
        return text, size, w, h

    def node_shape(n):
        shape = str(n.get("shape") or "").strip().lower()
        return shape if shape in ("rect", "circle", "ellipse", "underline") else "rect"

    def shape_inside(shape, sz, x, y):
        size, w, h = sz[1], sz[2], sz[3]
        half_w, half_h = w / 2.0, h / 2.0
        if shape == "circle":
            r = max(w, h) / 2.0 + 2.0
            return x * x + y * y <= r * r
        if shape == "ellipse":
            rx = half_w + 6.0
            ry = max(half_h + 5.0, 18.0)
            return (x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1.0
        if shape == "underline":
            # The text column plus a slab over the whole underline bar (round
            # caps included), matching the canvas mask.
            gw = max(len(sz[0]) * size * 0.633 / 2.0 - 0.5, 4.0)
            gh = max(3.5, size * 0.4)
            bar_top, bar_bottom = half_h + 0.5, half_h + 5.5
            in_col = abs(x) <= gw and -gh <= y <= bar_bottom
            in_slab = abs(x) <= half_w + 2.0 and bar_top <= y <= bar_bottom
            return in_col or in_slab

    def join_point(sz, shape, n, tx, ty):
        if shape != "underline":
            return n["x"], n["y"]
        half_w, half_h = sz[2] / 2.0, sz[3] / 2.0
        by = n["y"] + half_h + 3.0
        dx = tx - n["x"]
        if abs(dx) < max(14.0, half_w * 0.5):
            return n["x"], by
        return n["x"] + (-half_w if dx < 0 else half_w), by
        r = min(6.0, half_w, half_h)
        dx = max(abs(x) - (half_w - r), 0.0)
        dy = max(abs(y) - (half_h - r), 0.0)
        return (abs(x) <= half_w and abs(y) <= half_h and
                dx * dx + dy * dy <= r * r)

    def trim_branch(p, n, pd, nd):
        psz, nsz = label_box(p, pd), label_box(n, nd)
        p_shape, n_shape = node_shape(p), node_shape(n)
        sx, sy = join_point(psz, p_shape, p, n["x"], n["y"])
        ex, ey = join_point(nsz, n_shape, n, sx, sy)
        dx, dy = ex - sx, ey - sy
        dist = math.hypot(dx, dy) or 1.0
        bow = min(46.0, dist * 0.22) * (1 if nd % 2 else -1)
        nx, ny = -dy / dist, dx / dist
        c1x, c1y = sx + dx / 3 + nx * bow, sy + dy / 3 + ny * bow
        c2x, c2y = sx + dx * 2 / 3 + nx * bow, sy + dy * 2 / 3 + ny * bow

        def point(t):
            mt = 1.0 - t
            return (mt ** 3 * sx + 3 * mt * mt * t * c1x +
                    3 * mt * t * t * c2x + t ** 3 * ex,
                    mt ** 3 * sy + 3 * mt * mt * t * c1y +
                    3 * mt * t * t * c2y + t ** 3 * ey)

        def in_parent(t):
            qx, qy = point(t)
            return shape_inside(p_shape, psz, qx - p["x"], qy - p["y"])

        def in_child(t):
            qx, qy = point(t)
            return shape_inside(n_shape, nsz, qx - n["x"], qy - n["y"])

        t0 = 0.0
        if in_parent(0.0):
            lo, hi, found = 0.0, 1.0, False
            for i in range(1, 257):
                t = i / 256.0
                if not in_parent(t):
                    hi, lo, found = t, (i - 1) / 256.0, True
                    break
            if found:
                for _ in range(14):
                    m = (lo + hi) / 2.0
                    if in_parent(m):
                        lo = m
                    else:
                        hi = m
                t0 = hi
            else:
                t0 = 1.0
        t1 = 1.0
        if in_child(1.0):
            lo, hi, found = 1.0, 0.0, False
            for i in range(255, -1, -1):
                t = i / 256.0
                if not in_child(t):
                    hi, lo, found = t, (i + 1) / 256.0, True
                    break
            if found:
                for _ in range(14):
                    m = (lo + hi) / 2.0
                    if in_child(m):
                        lo = m
                    else:
                        hi = m
                t1 = lo
            else:
                t1 = 0.0
        if t1 - t0 < 0.01:
            return None
        prev = point(t0)
        length = 0.0
        for i in range(1, 11):
            q = point(t0 + (t1 - t0) * i / 10.0)
            length += math.hypot(q[0] - prev[0], q[1] - prev[1])
            prev = q
        inset = min(0.05, 1.4 / length) if length > 0 else 0.0
        t0 = max(0.0, t0 - inset)
        t1 = min(1.0, t1 + inset)
        return sx, sy, ex, ey, c1x, c1y, c2x, c2y, t0, t1

    margin, top = 28.0, 50.0
    avail_w, avail_h = pw - 2 * margin, ph - top - margin
    scale = min(avail_w / 620.0, avail_h / 460.0)
    ox = (pw - 620.0 * scale) / 2.0
    oy = top + (avail_h - 460.0 * scale) / 2.0

    def X(x):
        return ox + x * scale

    def Y(y):
        return ph - (oy + y * scale)

    out: list[bytes] = []
    head = str(title or "Mind map")[:80]
    out.append((f"BT /F1 15 Tf {_rgb_cmd((0.12, 0.12, 0.12))} "
                f"1 0 0 1 {margin:.2f} {ph - 30:.2f} Tm (").encode("latin-1")
               + _pdf_text(head) + b") Tj ET")
    if not nodes:
        msg = "No mind map nodes yet."
        out.append((f"BT /F2 12 Tf {_rgb_cmd((0.45, 0.45, 0.45))} "
                    f"1 0 0 1 {pw / 2 - 58:.2f} {ph / 2:.2f} Tm ({msg}) Tj ET").encode("latin-1"))

    for n in nodes:
        if n.get("id") in hidden:
            continue
        p = by_id.get(n.get("parent") or "")
        if not p:
            continue
        d = depth(n)
        base_w = (11.0 if d == 1 else (6.0 if d == 2 else 3.6)) * bscale
        tip_w = (4.0 if d == 1 else (2.4 if d == 2 else 1.4)) * bscale
        col = _hex_rgb(branch_color(n))
        trim = trim_branch(p, n, depth(p), d)
        if trim is None:
            continue
        sx, sy, ex, ey, c1x, c1y, c2x, c2y, t0, t1 = trim
        left, right, steps = [], [], 18
        for i in range(steps + 1):
            u = i / steps
            t = t0 + (t1 - t0) * u
            mt = 1 - t
            x = (mt ** 3 * sx + 3 * mt * mt * t * c1x +
                 3 * mt * t * t * c2x + t ** 3 * ex)
            y = (mt ** 3 * sy + 3 * mt * mt * t * c1y +
                 3 * mt * t * t * c2y + t ** 3 * ey)
            tx = (3 * mt * mt * (c1x - sx) + 6 * mt * t * (c2x - c1x) +
                  3 * t * t * (ex - c2x))
            ty = (3 * mt * mt * (c1y - sy) + 6 * mt * t * (c2y - c1y) +
                  3 * t * t * (ey - c2y))
            tl = math.hypot(tx, ty) or 1.0
            half = (base_w + (tip_w - base_w) * u) / 2.0
            ex, ey = -ty / tl * half, tx / tl * half
            left.append((X(x + ex), Y(y + ey)))
            right.append((X(x - ex), Y(y - ey)))
        pts = left + list(reversed(right))
        cmd = _rgb_cmd(col) + " " + f"{pts[0][0]:.2f} {pts[0][1]:.2f} m "
        cmd += " ".join(f"{px:.2f} {py:.2f} l" for px, py in pts[1:])
        cmd += " h f"
        out.append(cmd.encode("ascii"))

    for n in nodes:
        if n.get("id") in hidden:
            continue
        d = depth(n)
        centre = d == 0
        text, size, w, h = label_box(n, d)
        col = _hex_rgb(branch_color(n))
        shape = node_shape(n)
        cx, cy = X(n["x"]), Y(n["y"])
        x0, x1 = X(n["x"] - w / 2), X(n["x"] + w / 2)
        y0, y1 = Y(n["y"] + h / 2), Y(n["y"] - h / 2)
        if d <= 1:
            fill = (_hex_rgb(n.get("color")) if (centre and n.get("color"))
                    else (col if not centre else (0.18, 0.44, 0.72)))
            ink = (1.0, 1.0, 1.0)
        else:
            fill = _mix_rgb(col, (1.0, 1.0, 1.0), 0.84)
            ink = (0.13, 0.13, 0.13)
        if shape == "underline":
            ink = (0.13, 0.13, 0.13)
            line_col = (_hex_rgb(n.get("color")) if (centre and n.get("color"))
                        else (col if not centre else (0.18, 0.44, 0.72)))
            ly = Y(n["y"] + h / 2) - 3.0 * scale
            out.append((_rgb_cmd(line_col, True) +
                        f" {4.0 * scale:.2f} w {x0 + 2 * scale:.2f} {ly:.2f} m "
                        f"{x1 - 2 * scale:.2f} {ly:.2f} l S").encode("ascii"))
        elif shape in ("circle", "ellipse"):
            if shape == "circle":
                rx = ry = (max(w, h) / 2 + 2) * scale
            else:
                rx = (w / 2 + 6) * scale
                ry = max(h / 2 + 5, 18) * scale
            path = _pdf_ellipse(cx, cy, rx, ry)
            if d <= 1:
                out.append((path + " " + _rgb_cmd(fill) + " f").encode("ascii"))
            else:
                out.append((path + " " + _rgb_cmd(fill) + " " + _rgb_cmd(col, True) +
                            f" {0.9 * scale:.2f} w B").encode("ascii"))
        else:
            rr = _pdf_round_rect(x0, y0, x1, y1, 6 * scale)
            if d <= 1:
                out.append((rr + " " + _rgb_cmd(fill) + " f").encode("ascii"))
            else:
                out.append((rr + " " + _rgb_cmd(fill) + " " + _rgb_cmd(col, True) +
                            f" {0.9 * scale:.2f} w B").encode("ascii"))
        font = 1 if (centre or d == 1) else 2
        tx = X(n["x"]) - len(text) * size * 0.30 * scale
        ty = Y(n["y"]) - size * 0.35 * scale
        out.append((f"BT /F{font} {size * scale:.2f} Tf {_rgb_cmd(ink)} "
                    f"1 0 0 1 {tx:.2f} {ty:.2f} Tm (").encode("latin-1") +
                   _pdf_text(text) + b") Tj ET")
        if n.get("collapsed") is True:
            cnt = len(descendants(n.get("id")))
            if cnt:
                if shape == "circle":
                    br = (max(w, h) / 2 + 2) * 0.72
                    bx, by = X(n["x"] + br), Y(n["y"] + br)
                elif shape == "ellipse":
                    bx = X(n["x"] + (w / 2 + 6) * 0.72)
                    by = Y(n["y"] + max(h / 2 + 5, 18) * 0.72)
                elif shape == "underline":
                    bx, by = X(n["x"] + w / 2 + 6), Y(n["y"] + h / 2 + 3)
                else:
                    bx, by = X(n["x"] + w / 2 - 4), Y(n["y"] + h / 2 - 4)
                badge = "+" + str(cnt)
                brx = max(9.0, 4.0 + len(badge) * 3.2) * scale
                bry = 9.0 * scale
                out.append((_pdf_ellipse(bx, by, brx, bry) + " " +
                            _rgb_cmd((0.18, 0.44, 0.71)) + " f").encode("ascii"))
                bfs = 9.5 * scale
                btx = bx - len(badge) * bfs * 0.30
                bty = by - bfs * 0.35
                out.append((f"BT /F1 {bfs:.2f} Tf {_rgb_cmd((1.0, 1.0, 1.0))} "
                            f"1 0 0 1 {btx:.2f} {bty:.2f} Tm (").encode("latin-1") +
                           _pdf_text(badge) + b") Tj ET")
    return b"\n".join(out)


def _build_pdf(pages: list[bytes], pw: float, ph: float) -> bytes:
    objs: dict = {
        1: b"<< /Type /Catalog /Pages 2 0 R >>",
        3: b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
        4: b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    }
    kids, next_id = [], 5
    for content in pages:
        pid, cid = next_id, next_id + 1
        next_id += 2
        kids.append(f"{pid} 0 R")
        objs[pid] = (f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {pw:.2f} {ph:.2f}] "
                     f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> "
                     f"/Contents {cid} 0 R >>").encode("ascii")
        objs[cid] = (f"<< /Length {len(content)} >>\nstream\n".encode("ascii") +
                     content + b"\nendstream")
    objs[2] = (f"<< /Type /Pages /Kids [{' '.join(kids)}] "
               f"/Count {len(pages)} >>").encode("ascii")
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets: dict = {}
    for i in range(1, next_id):
        offsets[i] = len(out)
        out += f"{i} 0 obj\n".encode("ascii") + objs[i] + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {next_id}\n".encode("ascii")
    out += b"0000000000 65535 f \n"
    for i in range(1, next_id):
        out += f"{offsets[i]:010d} 00000 n \n".encode("ascii")
    out += (f"trailer\n<< /Size {next_id} /Root 1 0 R >>\n"
            f"startxref\n{xref}\n%%EOF\n").encode("ascii")
    return bytes(out)


def _slug(value: str) -> str:
    s = re.sub(r"[^A-Za-z0-9._-]+", "-", str(value or "")).strip("-._")
    return s[:70] or "book"


def export_mindmap_pdf(key: str, meta: dict, scope: str = "book",
                       orient: str = "landscape") -> tuple[bytes, str]:
    """Download one map or every map of the book as a PDF."""
    orient = "portrait" if str(orient).lower() == "portrait" else "landscape"
    pw, ph = (595.0, 842.0) if orient == "portrait" else (842.0, 595.0)
    book_title = str((meta or {}).get("title") or "Book")
    maps = mindmaps(key)
    raw_scope = str(scope or "book").strip().lower()
    if raw_scope == "all":
        def order(item):
            s = item[0]
            if s == "book":
                return (0, 0)
            return (1, int(s[1:]) if s[1:].isdigit() else 0)
        chosen = sorted(((s, m) for s, m in maps.items() if m.get("nodes")),
                        key=order)
        if not chosen:
            chosen = [("book", _clean_mindmap({}))]
        pages = []
        for s, m in chosen:
            label = m.get("title") or (book_title if s == "book"
                                       else f"Chapter {s[1:]}")
            pages.append(_mind_pdf_page(m, label, orient))
        name = _slug(book_title) + "-mindmaps.pdf"
        return _build_pdf(pages, pw, ph), name
    s = _scope_name(raw_scope)
    mp = maps.get(s) or _clean_mindmap({})
    label = mp.get("title") or (book_title if s == "book"
                                else f"Chapter {s[1:]}")
    name = _slug(book_title + ("" if s == "book" else "-" + s)) + "-mindmap.pdf"
    return _build_pdf([_mind_pdf_page(mp, label, orient)], pw, ph), name


def book_state(key: str) -> dict:
    """One book's annotations, notes, cards and last position (never the library)."""
    ent = _state()["books"].get(key) or {}
    return {
        "annotations": [dict(a) for a in (ent.get("annotations") or [])],
        "notes": [dict(n) for n in (ent.get("notes") or [])],
        "cards": [_normalize_card(c) for c in (ent.get("cards") or [])],
        "vocab": [_normalize_vocab(v) for v in (ent.get("vocab") or [])],
        "quotes": [dict(q) for q in (ent.get("quotes") or [])],
        "folds": [dict(f) for f in (ent.get("folds") or [])],
        "last": dict(ent.get("last") or {}),
        "progress": dict(ent.get("progress") or {}),
        "prefs": dict(ent.get("prefs") or {}),
        "preset": _book_preset(ent),
        "summary": _clean_summary(ent.get("summary")),
        "moon_sync": dict(ent.get("moon_sync") or {}),
        "moon_pos": dict(ent.get("moon_pos") or {}),
        "moon_out": dict(ent.get("moon_out") or {}),
        "mindmap": _book_mindmaps(ent).get("book") or _clean_mindmap({}),
        "mindmaps": _book_mindmaps(ent),
    }


def all_notes() -> list[dict]:
    """Every highlight and note on every book, for the library-wide search.

    Quotes are kept even when a highlight has no note, because a phrase is
    often what the reader remembers; empty entries are skipped.
    """
    out: list[dict] = []
    for key, ent in (_state().get("books") or {}).items():
        if not isinstance(ent, dict):
            continue
        book_preset = _book_preset(ent)
        for a in (ent.get("annotations") or []):
            if not isinstance(a, dict):
                continue
            quote = str(a.get("quote") or "").strip()
            note = str(a.get("note") or "").strip()
            if not quote and not note:
                continue
            category_name, label_name = _annotation_names(a, book_preset)
            out.append({"key": key, "id": a.get("id") or "",
                        "kind": a.get("kind") or "highlight",
                        "color": a.get("color") or "",
                        "cat": _clean_ref(a.get("cat")),
                        "label": _clean_ref(a.get("label")),
                        "preset": _clean_preset(a.get("preset")),
                        "category_name": category_name,
                        "label_name": label_name,
                        "chapter": a.get("chapter") or 1,
                        "page": a.get("page") or 0,
                        "quote": quote, "note": note})
        for n in (ent.get("notes") or []):
            if not isinstance(n, dict):
                continue
            text = str(n.get("text") or n.get("body") or "").strip()
            quote = str(n.get("quote") or "").strip()
            if not text and not quote:
                continue
            out.append({"key": key, "id": n.get("id") or "", "kind": "note",
                        "color": n.get("color") or "",
                        "cat": "", "label": "", "preset": "",
                        "category_name": "", "label_name": "",
                        "chapter": n.get("chapter") or 1,
                        "page": n.get("page") or 0,
                        "quote": quote, "note": text})
    return out


def _mutate(key: str, fn):
    with _STATE_LOCK:
        data = _state()
        books = data.setdefault("books", {})
        ent = books.get(key)
        if not isinstance(ent, dict):
            ent = books[key] = _empty_entry()
        ent.setdefault("annotations", [])
        ent.setdefault("notes", [])
        ent.setdefault("cards", [])
        ent.setdefault("vocab", [])
        ent.setdefault("quotes", [])
        ent.setdefault("folds", [])
        ent.setdefault("prefs", {})
        ent.setdefault("mindmap", {"nodes": [], "template": "", "updated": ""})
        ent.setdefault("mindmaps", {})
        ent.setdefault("summary", {"overview": "", "chapters": []})
        result = fn(ent)
        _save(data)
        return result


def _clean_pos(pos) -> dict | None:
    if not isinstance(pos, dict):
        return None
    path = pos.get("path")
    if not isinstance(path, list) or not path or len(path) > 64:
        return None
    try:
        steps = [int(i) for i in path]
        offset = max(0, int(pos.get("offset") or 0))
    except (TypeError, ValueError):
        return None
    if any(i < 0 or i > 5000 for i in steps):
        return None
    return {"path": steps, "offset": offset}


def _clean_rects(raw) -> list[dict]:
    """Highlight boxes on a PDF page, as fractions of the page (0..1).

    A PDF has no DOM to re-find a range in after the next render, so a
    highlight remembers the boxes it covered instead of node paths.
    """
    if not isinstance(raw, list):
        return []
    out: list[dict] = []
    for item in raw[:200]:
        if not isinstance(item, dict):
            continue
        try:
            x, y, w, h = (float(item.get(k)) for k in ("x", "y", "w", "h"))
        except (TypeError, ValueError):
            continue
        if not all(-0.01 <= v <= 1.01 for v in (x, y, w, h)) or w <= 0 or h <= 0:
            continue
        out.append({k: round(v, 4) for k, v in (("x", x), ("y", y),
                                               ("w", w), ("h", h))})
    return out


def _clean_ann(ann: dict) -> dict:
    now = time.strftime("%Y-%m-%dT%H:%M:%S")
    kind = "highlight" if str(ann.get("kind")) == "highlight" else "note"
    try:
        chapter = max(1, int(ann.get("chapter") or 1))
    except (TypeError, ValueError):
        chapter = 1
    try:
        page = max(0, int(ann.get("page") or 0))
    except (TypeError, ValueError):
        page = 0
    color = norm_color(ann.get("color"))
    style = str(ann.get("style") or "highlight")
    if style not in ("highlight", "underline", "squiggly"):
        style = "highlight"
    return {
        "id": str(ann.get("id") or "")[:40],
        "kind": kind,
        "color": color,
        "style": style,
        "cat": _clean_ref(ann.get("cat")),
        "label": _clean_ref(ann.get("label")),
        "preset": _clean_preset(ann.get("preset")),
        "chapter": chapter,
        "chapter_title": str(ann.get("chapter_title") or "")[:200],
        "quote": str(ann.get("quote") or "")[:4000],
        "note": str(ann.get("note") or "")[:4000],
        "created": str(ann.get("created") or "")[:40] or now,
        "start": _clean_pos(ann.get("start")),
        "end": _clean_pos(ann.get("end")),
        # PDF page-view highlights: the page and the boxes on it. Reflowed
        # EPUB/PDF highlights leave both empty, so old files read unchanged.
        "page": page,
        "rects": _clean_rects(ann.get("rects")),
    }


def add_annotation(key: str, raw: dict) -> dict:
    """Add or extend a highlight (a highlight with a note is an annotation)."""
    ann = _clean_ann(raw or {})

    def work(ent: dict) -> dict:
        items = ent["annotations"]
        existing = None
        if ann["id"]:
            existing = next((a for a in items if a.get("id") == ann["id"]), None)
        if existing is None and ann["kind"] == "highlight" and ann["start"] and ann["end"]:
            for a in items:
                if (a.get("kind") == "highlight" and a.get("chapter") == ann["chapter"]
                        and a.get("start") == ann["start"] and a.get("end") == ann["end"]):
                    existing = a
                    break
        if existing is not None:
            existing["note"] = ann["note"] or existing.get("note", "")
            existing["color"] = ann["color"]
            existing["style"] = ann["style"]
            for field in ("cat", "label", "preset"):
                if ann.get(field):
                    existing[field] = ann[field]
            existing["chapter_title"] = ann["chapter_title"] or existing.get("chapter_title", "")
            return dict(existing)
        if len(items) >= MAX_ANNOTATIONS:
            raise ValueError("this book already has the maximum number of highlights")
        ann["id"] = ann["id"] or f"h{int(time.time() * 1000):x}{len(items):x}"
        items.append(ann)
        return dict(ann)

    try:
        return _mutate(key, work)
    except ValueError as exc:
        raise Unsupported(str(exc))


def update_annotation(key: str, ann_id: str, patch: dict) -> dict | None:
    def work(ent: dict):
        for a in ent["annotations"]:
            if a.get("id") == ann_id:
                if "note" in patch:
                    a["note"] = str(patch.get("note") or "")[:4000]
                if patch.get("color"):
                    a["color"] = norm_color(patch["color"])
                if patch.get("style") in ("highlight", "underline", "squiggly"):
                    a["style"] = patch["style"]
                if "cat" in patch:
                    a["cat"] = _clean_ref(patch.get("cat"))
                if "label" in patch:
                    a["label"] = _clean_ref(patch.get("label"))
                if "preset" in patch:
                    a["preset"] = _clean_preset(patch.get("preset"))
                if ("cat" in patch or "label" in patch) and not a.get("cat") and not a.get("label"):
                    a["preset"] = ""
                # A highlight imported from Moon+ arrives with its words but no
                # place. The reader finds the words on the page and sends the
                # place here once, so the mark paints now and on every visit.
                start = _clean_pos(patch.get("start"))
                end = _clean_pos(patch.get("end"))
                if start and end:
                    a["start"], a["end"] = start, end
                return dict(a)
        return None

    return _mutate(key, work)


def delete_annotation(key: str, ann_id: str) -> bool:
    def work(ent: dict) -> bool:
        before = len(ent["annotations"])
        ent["annotations"] = [a for a in ent["annotations"] if a.get("id") != ann_id]
        return len(ent["annotations"]) != before

    return bool(_mutate(key, work))


def add_note(key: str, raw: dict) -> dict:
    text = str((raw or {}).get("text") or "").strip()[:8000]
    if not text:
        raise Unsupported("a note needs some text")
    note = {
        "id": str((raw or {}).get("id") or "")[:40] or f"n{int(time.time() * 1000):x}",
        "text": text,
        "chapter": int((raw or {}).get("chapter") or 0) or 1,
        "chapter_title": str((raw or {}).get("chapter_title") or "")[:200],
        "created": time.strftime("%Y-%m-%dT%H:%M:%S"),
    }

    def work(ent: dict) -> dict:
        if len(ent["notes"]) >= MAX_NOTES:
            raise ValueError("this book already has the maximum number of notes")
        ent["notes"].append(note)
        return dict(note)

    try:
        return _mutate(key, work)
    except ValueError as exc:
        raise Unsupported(str(exc))


def delete_note(key: str, note_id: str) -> bool:
    def work(ent: dict) -> bool:
        before = len(ent["notes"])
        ent["notes"] = [n for n in ent["notes"] if n.get("id") != note_id]
        return len(ent["notes"]) != before

    return bool(_mutate(key, work))


def save_summary_chapter(key: str, raw: dict) -> dict:
    """Add one pasted chapter summary, or replace the one for its chapter."""
    text = _summary_text((raw or {}).get("text"))
    if not text:
        raise Unsupported("a summary needs some text")
    try:
        chapter = max(1, int((raw or {}).get("chapter") or 1))
    except (TypeError, ValueError):
        chapter = 1
    now = time.strftime("%Y-%m-%dT%H:%M:%S")
    item = {
        "id": str((raw or {}).get("id") or "")[:40],
        "chapter": chapter,
        "chapter_title": str((raw or {}).get("chapter_title") or "")[:200],
        "text": text,
        "created": now,
        "updated": now,
    }

    def work(ent: dict) -> dict:
        sm = ent.setdefault("summary", {"overview": "", "chapters": []})
        chapters = sm.setdefault("chapters", [])
        # A chapter holds one block. A save for a chapter that already has
        # one replaces its text instead of adding a second block.
        same = next((c for c in chapters if c.get("chapter") == chapter), None)
        if item["id"]:
            for existing in chapters:
                if existing.get("id") == item["id"]:
                    if same is not None and same is not existing:
                        chapters.remove(same)
                    item["created"] = existing.get("created") or item["created"]
                    existing.update(item)
                    return dict(existing)
        if same is not None:
            same.update({"chapter_title": item["chapter_title"],
                         "text": text, "updated": now})
            return dict(same)
        if len(chapters) >= MAX_SUMMARY_CHAPTERS:
            raise ValueError("this book already has the maximum number of summaries")
        item["id"] = item["id"] or f"s{int(time.time() * 1000):x}{len(chapters):x}"
        chapters.append(dict(item))
        return dict(item)

    try:
        return _mutate(key, work)
    except ValueError as exc:
        raise Unsupported(str(exc))


def save_summary_overview(key: str, text: str) -> str:
    body = _summary_text(text)

    def work(ent: dict) -> str:
        sm = ent.setdefault("summary", {"overview": "", "chapters": []})
        sm["overview"] = body
        return body

    return str(_mutate(key, work))


def delete_summary_chapter(key: str, item_id: str) -> bool:
    def work(ent: dict) -> bool:
        sm = ent.setdefault("summary", {"overview": "", "chapters": []})
        before = len(sm["chapters"])
        sm["chapters"] = [c for c in sm["chapters"] if c.get("id") != item_id]
        return len(sm["chapters"]) != before

    return bool(_mutate(key, work))


def _clean_card(raw: dict) -> dict:
    try:
        chapter = max(1, int((raw or {}).get("chapter") or 1))
    except (TypeError, ValueError):
        chapter = 1
    try:
        box = max(0, min(4, int((raw or {}).get("box", 0))))
    except (TypeError, ValueError):
        box = 0
    due = str((raw or {}).get("due") or "").strip()[:10]
    if not due:
        due = datetime.date.today().isoformat()
    return {
        "id": str((raw or {}).get("id") or "")[:40],
        "front": str((raw or {}).get("front") or "").strip()[:4000],
        "back": str((raw or {}).get("back") or "").strip()[:4000],
        "chapter": chapter,
        "chapter_title": str((raw or {}).get("chapter_title") or "")[:200],
        "created": str((raw or {}).get("created") or "")[:40]
        or time.strftime("%Y-%m-%dT%H:%M:%S"),
        "box": box,
        "due": due,
    }


def _normalize_card(raw) -> dict:
    c = dict(raw or {})
    try:
        box = max(0, min(4, int(c.get("box", 0))))
    except (TypeError, ValueError):
        box = 0
    c["box"] = box
    due = str(c.get("due") or "").strip()[:10]
    if not due:
        due = datetime.date.today().isoformat()
    c["due"] = due
    return c


def add_card(key: str, raw: dict) -> dict:
    card = _clean_card(raw or {})
    if not card["front"]:
        raise Unsupported("a card needs a front")

    def work(ent: dict) -> dict:
        if len(ent["cards"]) >= MAX_CARDS:
            raise ValueError("this book already has the maximum number of cards")
        card["id"] = card["id"] or f"k{int(time.time() * 1000):x}{len(ent['cards']):x}"
        ent["cards"].append(card)
        return dict(card)

    try:
        return _mutate(key, work)
    except ValueError as exc:
        raise Unsupported(str(exc))


def update_card(key: str, card_id: str, patch: dict) -> dict | None:
    def work(ent: dict):
        for c in ent["cards"]:
            if c.get("id") == card_id:
                if "front" in patch and str(patch.get("front") or "").strip():
                    c["front"] = str(patch["front"]).strip()[:4000]
                if "back" in patch:
                    c["back"] = str(patch.get("back") or "").strip()[:4000]
                return dict(c)
        return None

    return _mutate(key, work)


def delete_card(key: str, card_id: str) -> bool:
    def work(ent: dict) -> bool:
        before = len(ent["cards"])
        ent["cards"] = [c for c in ent["cards"] if c.get("id") != card_id]
        return len(ent["cards"]) != before

    return bool(_mutate(key, work))


def review_card(key: str, card_id: str, grade: str) -> dict | None:
    def work(ent: dict) -> dict | None:
        for c in ent["cards"]:
            if c.get("id") == card_id:
                g = grade if grade in ("again", "hard", "good") else "good"
                box = c.get("box", 0)
                try:
                    box = max(0, min(4, int(box)))
                except (TypeError, ValueError):
                    box = 0
                if g == "again":
                    box = 0
                elif g == "hard":
                    box = max(0, box - 1)
                elif g == "good":
                    box = min(4, box + 1)
                c["box"] = box
                c["due"] = (datetime.date.today()
                            + datetime.timedelta(days=BOX_INTERVALS[box])).isoformat()
                return dict(c)
        return None

    return _mutate(key, work)


# A vocabulary card is a word and what it means - a dictionary definition or
# the same word translated into a language being learned. It is deliberately
# its own list: a flashcard is a passage from this book that the reader chose
# to ask themselves about, a vocabulary card is a word worth knowing. Mixing
# them would make both decks worse.

def _clean_vocab(raw: dict) -> dict:
    kind = str((raw or {}).get("kind") or "definition")
    if kind not in ("definition", "translation"):
        kind = "definition"
    try:
        chapter = max(1, int((raw or {}).get("chapter") or 1))
    except (TypeError, ValueError):
        chapter = 1
    try:
        box = max(0, min(4, int((raw or {}).get("box", 0))))
    except (TypeError, ValueError):
        box = 0
    due = str((raw or {}).get("due") or "").strip()[:10]
    if not due:
        due = datetime.date.today().isoformat()
    return {
        "id": str((raw or {}).get("id") or "")[:40],
        "word": " ".join(str((raw or {}).get("word") or "").split())[:120],
        "meaning": str((raw or {}).get("meaning") or "").strip()[:4000],
        "kind": kind,
        "lang": re.sub(r"[^A-Za-z-]", "", str((raw or {}).get("lang") or ""))[:12],
        "pos": re.sub(r"[^A-Za-z .]", "", str((raw or {}).get("pos") or ""))[:40],
        "phonetic": str((raw or {}).get("phonetic") or "").strip()[:80],
        "sentence": " ".join(str((raw or {}).get("sentence") or "").split())[:600],
        "chapter": chapter,
        "chapter_title": str((raw or {}).get("chapter_title") or "")[:200],
        "book": str((raw or {}).get("book") or "")[:200],
        "created": str((raw or {}).get("created") or "")[:40]
        or time.strftime("%Y-%m-%dT%H:%M:%S"),
        "box": box,
        "due": due,
    }


def _normalize_vocab(raw) -> dict:
    v = dict(raw or {})
    try:
        box = max(0, min(4, int(v.get("box", 0))))
    except (TypeError, ValueError):
        box = 0
    v["box"] = box
    due = str(v.get("due") or "").strip()[:10]
    if not due:
        due = datetime.date.today().isoformat()
    v["due"] = due
    # ensure word/meaning etc? trust stored
    return v


def add_vocab(key: str, raw: dict) -> dict:
    """Save one word and its meaning.

    The same word saved again updates the meaning it already has rather than
    piling up identical cards - a reader looking the word up a second time in
    a later chapter wants the newer sense, not a duplicate.
    """
    card = _clean_vocab(raw or {})
    if not card["word"]:
        raise Unsupported("a vocabulary card needs a word")
    if not card["meaning"]:
        raise Unsupported("a vocabulary card needs a meaning")

    def work(ent: dict) -> dict:
        for i, old in enumerate(ent["vocab"]):
            if (str(old.get("word", "")).lower() == card["word"].lower()
                    and old.get("kind") == card["kind"]
                    and (old.get("lang") or "") == card["lang"]):
                old["meaning"] = card["meaning"]
                if card["pos"]:
                    old["pos"] = card["pos"]
                if card["phonetic"]:
                    old["phonetic"] = card["phonetic"]
                if card.get("sentence"):
                    old["sentence"] = card["sentence"]
                # Saving a word again makes it the newest entry again, so it
                # returns to the top of the list.
                ent["vocab"].pop(i)
                ent["vocab"].append(old)
                out = dict(old)
                out["duplicate"] = True
                return out
        if len(ent["vocab"]) >= MAX_VOCAB:
            raise ValueError("this book already has the maximum number of words")
        card["id"] = card["id"] or f"v{int(time.time() * 1000):x}{len(ent['vocab']):x}"
        ent["vocab"].append(card)
        return dict(card)

    try:
        return _mutate(key, work)
    except ValueError as exc:
        raise Unsupported(str(exc))


def delete_vocab(key: str, card_id: str) -> bool:
    def work(ent: dict) -> bool:
        before = len(ent["vocab"])
        ent["vocab"] = [v for v in ent["vocab"] if v.get("id") != card_id]
        return len(ent["vocab"]) != before

    return bool(_mutate(key, work))


# Spaced repetition (Leitner boxes) for vocabulary. Each word carries a
# `box` (0..4) and a `due` date (ISO). Reviewing moves it between boxes;
# only words whose `due` is today or earlier are shown in a review session.
BOX_INTERVALS = [1, 2, 4, 7, 14]


def _review_vocab_item(item: dict, grade: str) -> dict:
    grade = grade if grade in ("again", "hard", "good") else "good"
    box = item.get("box", 0)
    try:
        box = max(0, min(4, int(box)))
    except (TypeError, ValueError):
        box = 0
    if grade == "again":
        box = 0
    elif grade == "hard":
        box = max(0, box - 1)
    elif grade == "good":
        box = min(4, box + 1)
    item["box"] = box
    item["due"] = (datetime.date.today()
                   + datetime.timedelta(days=BOX_INTERVALS[box])).isoformat()
    return item


def review_vocab(key: str, card_id: str, grade: str) -> dict | None:
    def work(ent: dict) -> dict | None:
        for v in ent["vocab"]:
            if v.get("id") == card_id:
                _review_vocab_item(v, grade)
                return dict(v)
        return None

    return _mutate(key, work)


def review_master_vocab(card_id: str, grade: str) -> dict | None:
    def work(lst: list) -> dict | None:
        for v in lst:
            if v.get("id") == card_id:
                _review_vocab_item(v, grade)
                return dict(v)
        return None

    return _mutate_master(work)


# --------------------------------------------------------------------------
# master vocabulary list (across all books)
# --------------------------------------------------------------------------

def _mutate_master(fn):
    with _STATE_LOCK:
        data = _state()
        lst = data.get("vocab")
        if not isinstance(lst, list):
            lst = data["vocab"] = []
        result = fn(lst)
        _save(data)
        return result


def master_vocab() -> list[dict]:
    """Every word saved across all books, newest last."""
    return [_normalize_vocab(v) for v in (_state().get("vocab") or [])]


def add_master_vocab(raw, source: str = "") -> dict:
    card = _clean_vocab(raw or {})
    if source and not card.get("book"):
        card["book"] = str(source)[:200]
    if not card["word"]:
        raise Unsupported("a vocabulary card needs a word")
    if not card["meaning"]:
        raise Unsupported("a vocabulary card needs a meaning")
    def work(lst: list) -> dict:
        for i, old in enumerate(lst):
            if (str(old.get("word", "")).lower() == card["word"].lower()
                    and old.get("kind") == card["kind"]
                    and (old.get("lang") or "") == card["lang"]):
                old["meaning"] = card["meaning"]
                if card.get("pos"):
                    old["pos"] = card["pos"]
                if card.get("phonetic"):
                    old["phonetic"] = card["phonetic"]
                if card.get("book"):
                    old["book"] = card["book"]
                if card.get("sentence"):
                    old["sentence"] = card["sentence"]
                lst.pop(i)
                lst.append(old)
                out = dict(old)
                out["duplicate"] = True
                return out
        if len(lst) >= MAX_MASTER_VOCAB:
            raise ValueError("the master vocabulary list is full")
        card["id"] = card["id"] or f"m{int(time.time() * 1000):x}{len(lst):x}"
        lst.append(card)
        return dict(card)

    try:
        return _mutate_master(work)
    except ValueError as exc:
        raise Unsupported(str(exc))


def add_master_from_book(key: str, card_id: str = "",
                         book_title: str = "") -> dict:
    """Copy one of the book's words - or all of them - into the master list.

    Copying, not linking: each master entry is a card of its own, so deleting
    the word from the book leaves the master copy alone - and deleting the
    master copy leaves the book alone.
    """
    words = [v for v in book_state(key)["vocab"] if v.get("word")]
    if card_id:
        words = [v for v in words if str(v.get("id")) == str(card_id)]
        if not words:
            raise Unsupported("that word is no longer in this book")
    added = 0
    for v in words:
        card = {k: v.get(k) for k in ("word", "meaning", "kind", "lang",
                                      "pos", "phonetic", "sentence",
                                      "chapter", "chapter_title", "box", "due")}
        if book_title:
            card["book"] = book_title
        saved = add_master_vocab(card, source=book_title or key)
        if not saved.get("duplicate"):
            added += 1
    return {"added": added, "total": len(words)}


def delete_master_vocab(card_id: str) -> bool:
    def work(lst: list) -> bool:
        before = len(lst)
        lst[:] = [v for v in lst if v.get("id") != card_id]
        return len(lst) != before

    return bool(_mutate_master(work))


# --------------------------------------------------------------------------
# quotes - "best things said in the book" (one book and the master list)
# --------------------------------------------------------------------------
# A quote is a passage the reader wants to keep, with an optional speaker line
# ("who said it") and an optional note. The master list copies quotes from any
# book, the same way the master vocabulary list does.

def _clean_quote(raw) -> dict:
    raw = raw if isinstance(raw, dict) else {}
    try:
        chapter = max(1, int(raw.get("chapter") or 1))
    except (TypeError, ValueError):
        chapter = 1
    return {
        "id": str(raw.get("id") or "")[:40],
        "text": str(raw.get("text") or "").strip()[:4000],
        "speaker": " ".join(str(raw.get("speaker") or "").split())[:200],
        "note": str(raw.get("note") or "").strip()[:4000],
        "chapter": chapter,
        "chapter_title": str(raw.get("chapter_title") or "")[:200],
        "book": str(raw.get("book") or "")[:200],
        "created": str(raw.get("created") or "")[:40]
        or time.strftime("%Y-%m-%dT%H:%M:%S"),
    }


def add_quote(key: str, raw: dict) -> dict:
    quote = _clean_quote(raw)
    if not quote["text"]:
        raise Unsupported("a quote needs some text")

    def work(ent: dict) -> dict:
        for old in ent["quotes"]:
            if (str(old.get("text", "")).strip().lower()
                    == quote["text"].lower()):
                if quote["speaker"]:
                    old["speaker"] = quote["speaker"]
                if quote["note"]:
                    old["note"] = quote["note"]
                out = dict(old)
                out["duplicate"] = True
                return out
        if len(ent["quotes"]) >= MAX_QUOTES:
            raise ValueError("this book already has the maximum number of quotes")
        quote["id"] = quote["id"] or f"q{int(time.time() * 1000):x}{len(ent['quotes']):x}"
        ent["quotes"].append(quote)
        return dict(quote)

    try:
        return _mutate(key, work)
    except ValueError as exc:
        raise Unsupported(str(exc))


def update_quote(key: str, quote_id: str, patch: dict) -> dict | None:
    def work(ent: dict):
        for q in ent["quotes"]:
            if q.get("id") == quote_id:
                if "text" in patch:
                    text = str(patch.get("text") or "").strip()[:4000]
                    if text:
                        q["text"] = text
                if "speaker" in patch:
                    q["speaker"] = " ".join(
                        str(patch.get("speaker") or "").split())[:200]
                if "note" in patch:
                    q["note"] = str(patch.get("note") or "").strip()[:4000]
                return dict(q)
        return None

    return _mutate(key, work)


def delete_quote(key: str, quote_id: str) -> bool:
    def work(ent: dict) -> bool:
        before = len(ent["quotes"])
        ent["quotes"] = [q for q in ent["quotes"] if q.get("id") != quote_id]
        return len(ent["quotes"]) != before

    return bool(_mutate(key, work))


def _mutate_master_quotes(fn):
    with _STATE_LOCK:
        data = _state()
        lst = data.get("quotes")
        if not isinstance(lst, list):
            lst = data["quotes"] = []
        result = fn(lst)
        _save(data)
        return result


def master_quotes() -> list[dict]:
    """Every quote kept across all books, newest last."""
    return [_clean_quote(q) for q in (_state().get("quotes") or [])]


def add_master_quote(raw, source: str = "") -> dict:
    quote = _clean_quote(raw)
    if source and not quote.get("book"):
        quote["book"] = str(source)[:200]
    if not quote["text"]:
        raise Unsupported("a quote needs some text")

    def work(lst: list) -> dict:
        for i, old in enumerate(lst):
            if (str(old.get("text", "")).strip().lower()
                    == quote["text"].lower()
                    and str(old.get("book", "")).strip().lower()
                    == str(quote.get("book", "")).strip().lower()):
                if quote["speaker"]:
                    old["speaker"] = quote["speaker"]
                if quote["note"]:
                    old["note"] = quote["note"]
                lst.pop(i)
                lst.append(old)
                out = dict(old)
                out["duplicate"] = True
                return out
        if len(lst) >= MAX_MASTER_QUOTES:
            raise ValueError("the master quote list is full")
        quote["id"] = quote["id"] or f"mq{int(time.time() * 1000):x}{len(lst):x}"
        lst.append(quote)
        return dict(quote)

    try:
        return _mutate_master_quotes(work)
    except ValueError as exc:
        raise Unsupported(str(exc))


def add_master_from_quotes(key: str, quote_id: str = "",
                           book_title: str = "") -> dict:
    """Copy one quote, or every quote in the book, into the master list."""
    quotes = [q for q in book_state(key)["quotes"] if q.get("text")]
    if quote_id:
        quotes = [q for q in quotes if str(q.get("id")) == str(quote_id)]
        if not quotes:
            raise Unsupported("that quote is no longer in this book")
    added = 0
    for q in quotes:
        quote = {k: q.get(k) for k in ("text", "speaker", "note", "chapter",
                                       "chapter_title", "book")}
        if book_title:
            quote["book"] = book_title
        saved = add_master_quote(quote, source=book_title or key)
        if not saved.get("duplicate"):
            added += 1
    return {"added": added, "total": len(quotes)}


def delete_master_quote(quote_id: str) -> bool:
    def work(lst: list) -> bool:
        before = len(lst)
        lst[:] = [q for q in lst if q.get("id") != quote_id]
        return len(lst) != before

    return bool(_mutate_master_quotes(work))


# --------------------------------------------------------------------------
# Zettelkasten - atomic notes kept across all books
# --------------------------------------------------------------------------
# A zettel is one idea, kept short, with its own id, tags and links to other
# zettels. It can point back to the book, chapter and quote it came from.
# Links are stored on the note that makes them; backlinks are computed by
# scanning every zettel, so a deleted note leaves no dangling reference.

def _mutate_zettels(fn):
    with _STATE_LOCK:
        data = _state()
        lst = data.get("zettels")
        if not isinstance(lst, list):
            lst = data["zettels"] = []
        result = fn(lst)
        _save(data)
        return result


def _clean_zettel(raw) -> dict:
    raw = raw if isinstance(raw, dict) else {}
    try:
        created = str(raw.get("created") or "").strip()[:40]
    except Exception:
        created = ""
    if not created:
        created = time.strftime("%Y-%m-%dT%H:%M:%S")
    tags = raw.get("tags")
    if not isinstance(tags, list):
        tags = [t for t in str(tags or "").split() if t]
    tags = [str(t).strip().lstrip("#").lower()[:40] for t in tags if str(t).strip()][:20]
    links = raw.get("links")
    if not isinstance(links, list):
        links = []
    links = [str(x).strip()[:40] for x in links if str(x).strip()][:50]
    src = raw.get("source")
    if not isinstance(src, dict):
        src = {}
    source = {
        "key": str(src.get("key") or "")[:200],
        "book": str(src.get("book") or "")[:200],
        "chapter": 0,
        "chapter_title": str(src.get("chapter_title") or "")[:200],
        "quote": str(src.get("quote") or "")[:4000],
    }
    try:
        source["chapter"] = max(1, int(src.get("chapter") or 1))
    except (TypeError, ValueError):
        source["chapter"] = 1
    if not (source["key"] or source["book"] or source["quote"]):
        source = {}
    return {
        "id": str(raw.get("id") or "")[:40],
        "title": str(raw.get("title") or "").strip()[:200],
        "body": str(raw.get("body") or raw.get("text") or "").strip()[:8000],
        "tags": tags,
        "links": links,
        "source": source,
        "created": created,
        "updated": str(raw.get("updated") or "").strip()[:40]
        or time.strftime("%Y-%m-%dT%H:%M:%S"),
    }


def zettels() -> list[dict]:
    """Every zettel kept across all books, newest last."""
    out = [_clean_zettel(z) for z in (_state().get("zettels") or [])]
    # Drop links that point at missing zettels.
    ids = {z["id"] for z in out}
    for z in out:
        z["links"] = [x for x in z["links"] if x in ids and x != z["id"]]
    return out


def add_zettel(raw: dict) -> dict:
    z = _clean_zettel(raw)
    if not z["body"] and not z["title"]:
        raise Unsupported("a zettel needs a title or some text")

    def work(lst: list) -> dict:
        if len(lst) >= MAX_ZETTELS:
            raise ValueError("the zettel box is full")
        z["id"] = z["id"] or f"z{int(time.time() * 1000):x}{len(lst):x}"
        # Avoid id clash.
        existing = {x.get("id") for x in lst}
        while z["id"] in existing:
            z["id"] = f"z{int(time.time() * 1000):x}{len(lst) + 1:x}"
        lst.append(z)
        return dict(z)

    try:
        return _mutate_zettels(work)
    except ValueError as exc:
        raise Unsupported(str(exc))


def update_zettel(zid: str, patch: dict) -> dict | None:
    patch = patch if isinstance(patch, dict) else {}

    def work(lst: list):
        for z in lst:
            if z.get("id") != zid:
                continue
            if "title" in patch:
                z["title"] = str(patch.get("title") or "").strip()[:200]
            if "body" in patch or "text" in patch:
                v = patch.get("body")
                if v is None:
                    v = patch.get("text")
                z["body"] = str(v or "").strip()[:8000]
            if "tags" in patch:
                tags = patch.get("tags")
                if not isinstance(tags, list):
                    tags = [t for t in str(tags or "").split() if t]
                z["tags"] = [str(t).strip().lstrip("#").lower()[:40]
                             for t in tags if str(t).strip()][:20]
            if "links" in patch:
                links = patch.get("links")
                if not isinstance(links, list):
                    links = []
                z["links"] = [str(x).strip()[:40] for x in links if str(x).strip()][:50]
            if "source" in patch and isinstance(patch.get("source"), dict):
                z["source"] = _clean_zettel({"source": patch.get("source")}).get("source", {})
            z["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S")
            return _clean_zettel(z)
        return None

    return _mutate_zettels(work)


def delete_zettel(zid: str) -> bool:
    def work(lst: list) -> bool:
        before = len(lst)
        lst[:] = [z for z in lst if z.get("id") != zid]
        # Remove dangling links.
        for z in lst:
            z["links"] = [x for x in (z.get("links") or []) if x != zid]
        return len(lst) != before

    return bool(_mutate_zettels(work))


def export_zettels(fmt: str) -> tuple:
    fmt = (fmt or "md").lower()
    zs = zettels()
    if fmt in ("md", "markdown"):
        lines = ["# Zettelkasten", ""]
        for z in zs:
            title = z.get("title") or z["id"]
            lines.append(f"## {title}  <!-- {z['id']} -->")
            if z.get("tags"):
                lines.append("Tags: " + ", ".join("#" + t for t in z["tags"]))
            if z.get("source"):
                s = z["source"]
                place = " · ".join(x for x in [s.get("book"), s.get("chapter_title")
                                                or ("Chapter " + str(s.get("chapter")))
                                                if s.get("chapter") else ""] if x)
                if place or s.get("quote"):
                    lines.append(f"Source: {place}")
                    if s.get("quote"):
                        lines.append("> " + s["quote"].replace("\n", "\n> "))
            if z.get("links"):
                lines.append("Links: " + ", ".join("[[" + x + "]]" for x in z["links"]))
            if z.get("body"):
                lines.append("")
                lines.append(z["body"])
            lines.append("")
        body = "\n".join(lines)
        return body, "text/markdown; charset=utf-8", "zettels.md"
    if fmt in ("json",):
        body = json.dumps({"zettels": zs}, indent=2, ensure_ascii=False)
        return body, "application/json; charset=utf-8", "zettels.json"
    if fmt in ("csv",):
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(["id", "title", "body", "tags", "links", "source_book",
                    "source_chapter", "created", "updated"])
        for z in zs:
            s = z.get("source") or {}
            w.writerow([z["id"], z.get("title", ""), z.get("body", ""),
                        ";".join(z.get("tags") or []),
                        ";".join(z.get("links") or []),
                        s.get("book", ""), s.get("chapter_title", ""),
                        z.get("created", ""), z.get("updated", "")])
        return buf.getvalue(), "text/csv; charset=utf-8", "zettels.csv"
    raise Unsupported("unknown export format")


def progress_of(key: str) -> tuple[float, float]:
    """(fraction of the book read, epoch of the last update) for one book.

    This is the percentage the reader itself shows, so the library's badges and
    the Continue reading strip can agree with the page instead of guessing from
    Calibre's resume data.
    """
    ent = _state()["books"].get(key)
    prog = ent.get("progress") if isinstance(ent, dict) else None
    if not isinstance(prog, dict) or not prog:
        return 0.0, 0.0
    try:
        pct = min(1.0, max(0.0, float(prog.get("percent") or 0)))
    except (TypeError, ValueError):
        pct = 0.0
    stamp = 0.0
    for field in ("updated", "started"):
        value = prog.get(field)
        if not isinstance(value, str):
            continue
        try:
            stamp = max(stamp, datetime.datetime.strptime(
                value, "%Y-%m-%dT%H:%M:%S").replace(
                tzinfo=datetime.timezone.utc).timestamp())
        except ValueError:
            pass
    return pct, stamp


def _clean_anchor(anchor) -> dict | None:
    """A text-node path and offset, as the reader sends it.

    The path says where the words are in the chapter and the offset says which
    character; `dy` and the first words of the text are hints for a second
    try. Anything outside the limits is dropped, because this comes from the
    browser.
    """
    if not isinstance(anchor, dict):
        return None
    path = anchor.get("path")
    if not isinstance(path, list) or not path or len(path) > 64:
        return None
    if not all(isinstance(i, int) and not isinstance(i, bool)
               and 0 <= i < 100000 for i in path):
        return None
    try:
        at = max(0, min(1000000, int(anchor.get("offset") or 0)))
        dy = max(-100000.0, min(100000.0, float(anchor.get("dy") or 0)))
    except (TypeError, ValueError):
        at, dy = 0, 0.0
    text = anchor.get("text")
    text = text[:40] if isinstance(text, str) else ""
    return {"path": path, "offset": at, "dy": round(dy, 1), "text": text}


def save_position(key: str, chapter: int, offset: float, total: int = 0,
                  anchor=None, percent=None) -> dict:
    """Remember where the reader is, and keep the progress of the book.

    Along with the fraction of the chapter, the reader may send an `anchor`:
    the text node path and offset at the top of the page. Restoring from that
    text keeps the place exact even when images or webfonts change how tall
    the chapter is between one visit and the next.
    """
    try:
        chapter = max(1, int(chapter))
        offset = min(1.0, max(0.0, float(offset)))
        total = max(0, int(total or 0))
    except (TypeError, ValueError):
        chapter, offset, total = 1, 0.0, 0

    spot = _clean_anchor(anchor)

    def work(ent: dict) -> dict:
        now = time.strftime("%Y-%m-%dT%H:%M:%S")
        last = {"chapter": chapter, "offset": round(offset, 4), "at": now}
        if spot:
            last["anchor"] = spot
        ent["last"] = last
        prog = ent.get("progress") if isinstance(ent.get("progress"), dict) else {}
        # The reader sends the percentage it prints (characters of the book
        # read, not chapters passed), so the strip cannot disagree with the
        # page. The chapter-based estimate is only a fallback.
        pct = None
        try:
            if percent is not None:
                pct = min(1.0, max(0.0, float(percent)))
        except (TypeError, ValueError):
            pct = None
        if pct is None:
            pct = min(1.0, max(0.0, ((chapter - 1) + offset) / total)) if total else 0.0
        pct = round(pct, 4)
        prog.update({"chapter": chapter, "offset": round(offset, 4), "total": total,
                     "percent": pct, "updated": now})
        prog.setdefault("started", now)
        if total and pct >= 0.995:
            prog["finished"] = True
        elif not prog.get("manual_finish"):
            prog["finished"] = bool(total and pct >= 0.995)
        ent["progress"] = prog
        return dict(prog)

    return _mutate(key, work)


def _moon_lines(prev, line: str = "") -> list[str]:
    """The last few Moon+ .po lines this book has seen, for stale detection."""
    lines = []
    if isinstance(prev, dict):
        lines = [str(x) for x in (prev.get("lines") or []) if str(x).strip()]
        old = str(prev.get("line") or "").strip()
        if old and old not in lines:
            lines.append(old)
    line = str(line or "").strip()
    if line and line not in lines:
        lines.append(line)
    return lines[-20:]


def set_moon_position(key: str, chapter: int, offset: float, words: str,
                      percent: float, moon_offset: int,
                      moon_stamp: str = "", moon_line: str = "") -> dict:
    """Save the place Moon+ Reader left the book at.

    The chapter and its fraction place the page. The words are the first few
    words at that place: the reader finds them on the page when it opens, so
    the place stays true after a change of font or columns. `moon_offset` is
    the offset in Moon+'s own .po file, so the next sync knows this place is
    already in.
    """
    try:
        chapter = max(1, int(chapter))
        offset = min(1.0, max(0.0, float(offset)))
        pct = min(1.0, max(0.0, float(percent)))
        moon_offset = max(0, int(moon_offset))
    except (TypeError, ValueError):
        chapter, offset, pct, moon_offset = 1, 0.0, 0.0, 0
    words = " ".join(str(words or "").split())[:MAX_FOLD_PREVIEW]

    def work(ent: dict) -> dict:
        now = time.strftime("%Y-%m-%dT%H:%M:%S")
        last = {"chapter": chapter, "offset": round(offset, 4), "at": now,
                "moon_offset": moon_offset}
        if words:
            last["words"] = words
        ent["last"] = last
        # This stays when the reader saves its own place later, so the same
        # Moon+ place is not brought in again on every launch.
        prev = ent.get("moon_pos")
        ent["moon_pos"] = {"offset": moon_offset,
                           "stamp": str(moon_stamp or ""),
                           "line": str(moon_line or "").strip(),
                           "lines": _moon_lines(prev, moon_line), "v": 2}
        prog = ent.get("progress") if isinstance(ent.get("progress"), dict) else {}
        prog.update({"chapter": chapter, "offset": round(offset, 4),
                     "percent": round(pct, 4), "updated": now})
        prog.setdefault("started", now)
        if pct >= 0.995:
            prog["finished"] = True
        elif not prog.get("manual_finish"):
            prog["finished"] = False
        ent["progress"] = prog
        return dict(ent["last"])

    return _mutate(key, work)


def set_moon_seen(key: str, moon_offset: int, moon_stamp: str,
                  moon_line: str = "") -> None:
    """Remember which Moon+ .po place has already been handled."""
    def work(ent: dict) -> None:
        prev = ent.get("moon_pos")
        ent["moon_pos"] = {"offset": max(0, int(moon_offset)),
                           "stamp": str(moon_stamp or ""),
                           "line": str(moon_line or "").strip(),
                           "lines": _moon_lines(prev, moon_line), "v": 2}
    _mutate(key, work)


def mutate_moon_out(key: str, fn) -> None:
    """Change the record of Moon+ writes that may need to be re-applied."""
    def work(ent: dict) -> None:
        out = ent.get("moon_out")
        if not isinstance(out, dict):
            out = {}
        fn(out)
        if out:
            ent["moon_out"] = out
        else:
            ent.pop("moon_out", None)
    _mutate(key, work)


def restore_moon_place(key: str, last, progress, moon_offset: int,
                       moon_stamp: str, moon_line: str = "") -> None:
    """Put our saved place back after a stale phone .po overwrote it."""
    def work(ent: dict) -> None:
        if isinstance(last, dict) and last:
            ent["last"] = dict(last)
        if isinstance(progress, dict) and progress:
            ent["progress"] = dict(progress)
        prev = ent.get("moon_pos")
        ent["moon_pos"] = {"offset": max(0, int(moon_offset)),
                           "stamp": str(moon_stamp or ""),
                           "line": str(moon_line or "").strip(),
                           "lines": _moon_lines(prev, moon_line), "v": 2}
    _mutate(key, work)


def set_moon_note(key: str, folds: int, highlights: int) -> None:
    """Remember what the Moon+ sync just added, for the note the reader shows."""
    def work(ent: dict) -> None:
        ent["moon_sync"] = {"folds": max(0, int(folds)),
                            "highlights": max(0, int(highlights)),
                            "at": time.strftime("%Y-%m-%dT%H:%M:%S")}
    _mutate(key, work)


def clear_moon_note(key: str) -> dict:
    """Drop the Moon+ note after the reader has shown it."""
    def work(ent: dict) -> dict:
        ent.pop("moon_sync", None)
        return {}
    return _mutate(key, work)


def set_moon_open(key: str, stamp: str = "") -> None:
    """Mark this book as the one Moon+ opened, so the app opens it next."""
    def work(ent: dict) -> None:
        ent["moon_open"] = {"at": time.time(), "stamp": str(stamp or "")}
    _mutate(key, work)


def pop_moon_open() -> dict:
    """Take the newest book Moon+ opened, and clear the mark on all books."""
    with _STATE_LOCK:
        data = _state()
        books = data.get("books") or {}
        best = None
        for key, ent in books.items():
            if not isinstance(ent, dict):
                continue
            flag = ent.get("moon_open")
            if not isinstance(flag, dict):
                continue
            try:
                at = float(flag.get("at") or 0)
            except (TypeError, ValueError):
                at = 0.0
            if best is None or at > best[0]:
                best = (at, key)
        if best is None:
            return {}
        key = best[1]
        changed = False
        for ent in books.values():
            if isinstance(ent, dict) and "moon_open" in ent:
                ent.pop("moon_open", None)
                changed = True
        if changed:
            _save(data)
        return {"key": key}


def set_finished(key: str, on: bool = True) -> dict:
    def work(ent: dict) -> dict:
        prog = ent.get("progress") if isinstance(ent.get("progress"), dict) else {}
        prog["finished"] = bool(on)
        prog["manual_finish"] = bool(on)
        prog.setdefault("updated", time.strftime("%Y-%m-%dT%H:%M:%S"))
        ent["progress"] = prog
        return dict(prog)

    return _mutate(key, work)


MAX_FOLDS = 500
MAX_FOLD_PREVIEW = 200


def _clean_fold(item) -> dict | None:
    """One fold as the reader sends it, or None when it is not usable."""
    if not isinstance(item, dict):
        return None
    try:
        fid = int(item.get("id") or 0)
        chapter = max(1, int(item.get("c") or 1))
        ratio = min(1.0, max(0.0, float(item.get("r") or 0)))
        page = max(0, int(item.get("p") or 0))
        left = max(0.0, float(item.get("sl") or 0))
        created = max(0, int(item.get("created") or 0))
    except (TypeError, ValueError):
        return None
    if fid <= 0:
        return None
    fold = {"id": fid, "c": chapter, "r": round(ratio, 4), "p": page,
            "sl": round(left, 1),
            "color": str(item.get("color") or "red")[:24],
            "created": created,
            "preview": str(item.get("preview") or "")[:MAX_FOLD_PREVIEW]}
    anchor = _clean_anchor(item.get("anchor"))
    if anchor:
        fold["anchor"] = anchor
    return fold


def save_folds(key: str, raw, remove=None) -> list[dict]:
    """Merge this book's rabbit-ear folds by id into the book record.

    A fold used to live only in the browser that made it (localStorage), so a
    second browser, or a cleared profile, lost every corner. The list now
    travels in reader-state.json beside the highlights and notes, and the
    reader keeps its browser copy as a fast first paint.

    The list merges instead of replacing it: each fold arrives with its own
    id, and `remove` names the ids this browser took away. Two browsers open
    on one book can then fold and unfold apart without wiping each other.
    """
    items = raw if isinstance(raw, list) else []
    changed: dict[int, dict] = {}
    for item in items[:MAX_FOLDS]:
        fold = _clean_fold(item)
        if fold:
            changed[fold["id"]] = fold
    gone: set[int] = set()
    for value in (remove if isinstance(remove, list) else [])[:MAX_FOLDS]:
        try:
            gone.add(int(value))
        except (TypeError, ValueError):
            continue

    def work(ent: dict) -> list[dict]:
        merged: dict[int, dict] = {}
        for old in (ent.get("folds") or []):
            keep = _clean_fold(old)
            if keep:
                merged[keep["id"]] = keep
        merged.update(changed)
        for fid in gone:
            merged.pop(fid, None)
        out = sorted(merged.values(), key=lambda f: f.get("created") or 0)
        out = out[-MAX_FOLDS:]
        ent["folds"] = [dict(f) for f in out]
        return [dict(f) for f in out]

    return _mutate(key, work)


def clear_progress(key: str) -> None:
    """Take a book off the reading list (marks and notes are kept)."""
    def work(ent: dict):
        ent.pop("progress", None)
        ent.pop("last", None)
        return None

    _mutate(key, work)


def save_prefs(key: str, raw) -> dict:
    """Remember every reading setting for this book, restored on reopen.

    The reader also keeps a browser-wide copy, so a new book starts from the
    last look; once this book has its own saved settings, those win. The
    whitelist and the clamps are here because this JSON is written by the
    browser and must stay small and predictable.
    """
    allowed = {
        # Text and page layout
        "font", "face", "size", "lh", "ps", "indent", "hyphen", "align",
        "width", "feel", "feelApplied", "theme", "padx", "pady", "padb",
        "cols", "flow",
        "fw", "antialias", "glyphs",
        # Page turn and reading chrome
        "anim", "fadedir", "turnspeed", "speedstyle", "swift",
        "pinbar", "side", "sidePinned", "sideHover", "sidePos",
        # Background image, texture and colour overlay
        "bgTexture", "bgImage", "bgOpacity", "bgBlend", "overlayOpacity",
        "overlayBlend", "overlayColor", "pageBgColor", "pageTextColor",
        # Warmth and blue-light filter
        "bright", "blue", "blueauto",
        # Focus reading, folds, translation language, app theme
        "focusMode", "focusUnit", "focusWpm", "foldcolor", "foldc",
        "lang", "appTheme",
        # Auto-scroll, wheel stepping and read-aloud engine
        "wstep", "ascroll", "autospeed", "ttsengine", "ttsspeed",
        "ttsgap_sentence", "ttsgap_dash", "ttsgap_para",
        "ttsvoice_edge", "ttsvoice_kokoro", "ttsvoice_azure", "ttsvoice_piper", "ttsvoice_browser",
        "progressMode", "cardTheme", "cardFontQ", "cardFontA",
        "autoTurn", "sessionMin", "guideLines", "spritzWpm", "preset",
    }
    bools = {"hyphen", "antialias", "glyphs", "pinbar", "side",
             "sidePinned", "blueauto", "focusMode", "sideHover",
             "guideLines"}
    ints = {"size": (14, 32), "cols": (1, 3), "padx": (0, 400),
            "pady": (0, 120), "padb": (0, 200), "bgOpacity": (0, 100),
            "overlayOpacity": (0, 100), "focusWpm": (0, 1200),
            "bright": (20, 150), "blue": (0, 100), "autospeed": (1, 30),
            "autoTurn": (0, 120), "sessionMin": (5, 120),
            "spritzWpm": (150, 700)}
    floats = {"lh", "ps", "indent"}
    colours = {"overlayColor", "pageBgColor", "pageTextColor", "foldc"}
    prefs = {}
    if isinstance(raw, dict):
        for k, v in raw.items():
            if k not in allowed:
                continue
            if k in ints:
                lo, hi = ints[k]
                try:
                    prefs[k] = max(lo, min(hi, int(round(float(v)))))
                except (TypeError, ValueError):
                    pass
            elif k in floats:
                try:
                    prefs[k] = float(v)
                except (TypeError, ValueError):
                    pass
            elif k in bools:
                prefs[k] = bool(v)
            elif k in colours:
                if isinstance(v, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", v):
                    prefs[k] = v.lower()
            elif k == "flow":
                if v in ("pages", "scroll"):
                    prefs[k] = v
            elif k in ("ascroll", "wstep"):
                if v in ("line", "page", "pixel"):
                    prefs[k] = v
            elif k == "ttsengine":
                if v in ("edge", "kokoro", "azure", "piper", "browser"):
                    prefs[k] = v
            elif k == "progressMode":
                if v in ("page", "percent", "both"):
                    prefs[k] = v
            elif k == "cardTheme":
                if v in ("classic", "dark", "ocean", "sunset",
                         "forest", "amber", "rose"):
                    prefs[k] = v
            elif k in ("cardFontQ", "cardFontA"):
                if v in ("serif", "sans", "literata", "merriweather",
                         "source", "mono", "poppins"):
                    prefs[k] = v
            elif k in ("ttsgap_sentence", "ttsgap_dash", "ttsgap_para"):
                try:
                    prefs[k] = max(0, min(2000, int(round(float(v)))))
                except (TypeError, ValueError):
                    pass
            elif k == "ttsspeed":
                try:
                    prefs[k] = max(0.5, min(2.0, round(float(v), 2)))
                except (TypeError, ValueError):
                    pass
            elif k == "preset":
                if isinstance(v, str) and _clean_preset(v):
                    prefs[k] = _clean_preset(v)
            elif k == "bgImage":
                if isinstance(v, str):
                    prefs[k] = v[:1000]
            elif isinstance(v, (str, int, float, bool)):
                prefs[k] = str(v)[:80] if isinstance(v, str) else v

    def work(ent: dict) -> dict:
        ent["prefs"] = prefs
        return dict(prefs)

    return _mutate(key, work)


READING_RECORD_PATH = USER_DIR / "reading-record.json"
_RECORD_LOCK = threading.Lock()


def _load_record() -> dict:
    try:
        data = json.loads(READING_RECORD_PATH.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("days"), dict):
            return data
    except Exception:
        pass
    return {"days": {}}


def _save_record(data: dict) -> None:
    READING_RECORD_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = READING_RECORD_PATH.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    os.replace(tmp, READING_RECORD_PATH)


def _record_summary(data: dict) -> dict:
    days = data.get("days") if isinstance(data.get("days"), dict) else {}
    titles = data.get("titles") if isinstance(data.get("titles"), dict) else {}

    def num(ent: dict, key: str) -> float:
        try:
            return max(0.0, float(ent.get(key) or 0))
        except (TypeError, ValueError):
            return 0.0

    def mins(ent: dict) -> float:
        return round(num(ent, "seconds") / 60.0, 1)

    def pages_of(ent: dict) -> int:
        return max(0, int(num(ent, "pages")))

    def active(day: str) -> bool:
        ent = days.get(day)
        if not isinstance(ent, dict):
            return False
        return num(ent, "seconds") > 0 or pages_of(ent) > 0

    def date_of(day: str):
        try:
            return datetime.date.fromisoformat(str(day))
        except ValueError:
            return None

    total_sec = 0.0
    total_pages = 0
    total_words = 0
    words_sec = 0.0
    for ent in days.values():
        if not isinstance(ent, dict):
            continue
        total_sec += num(ent, "seconds")
        total_pages += pages_of(ent)
        w = int(num(ent, "words"))
        total_words += w
        if w > 0:
            # Only time that came with a word count is used for reading speed,
            # so older days without words do not pull it down.
            words_sec += num(ent, "seconds")
    today = datetime.date.today()
    t = days.get(today.isoformat())
    t = t if isinstance(t, dict) else {}
    base = today
    if not active(base.isoformat()):
        base = base - datetime.timedelta(days=1)
    streak = 0
    cur = base
    while active(cur.isoformat()):
        streak += 1
        cur = cur - datetime.timedelta(days=1)
    # Longest run of active days in the whole record.
    longest = 0
    run = 0
    prev = None
    for day in sorted(days):
        if not active(day):
            continue
        d = date_of(day)
        if d is None:
            continue
        if prev is not None and d == prev + datetime.timedelta(days=1):
            run += 1
        else:
            run = 1
        prev = d
        if run > longest:
            longest = run
    active_days = [d for d in days if active(d) and date_of(d)]
    # Average time on a day you read, and the average over the last 30 days.
    avg_daily = round(total_sec / 60.0 / len(active_days), 1) if active_days else 0.0
    start30 = today - datetime.timedelta(days=29)
    sec30 = 0.0
    for day in active_days:
        if start30 <= date_of(day) <= today:
            sec30 += num(days[day], "seconds")
    avg30 = round(sec30 / 60.0 / 30.0, 2)
    wpm = (int(round(total_words / (words_sec / 60.0)))
           if words_sec >= 60 and total_words > 0 else 0)
    # Calendar heatmap: the last 26 weeks, Monday first.
    start = today - datetime.timedelta(days=today.weekday() + 7 * 25)
    hm_minutes = {}
    d = start
    while d <= today:
        if active(d.isoformat()):
            hm_minutes[d.isoformat()] = mins(days[d.isoformat()])
        d += datetime.timedelta(days=1)
    # Per-book time, for the list with merge and delete.
    per = {}
    for ent in days.values():
        if not isinstance(ent, dict):
            continue
        bs = ent.get("books") if isinstance(ent.get("books"), dict) else {}
        for key, bv in bs.items():
            if not isinstance(bv, dict):
                continue
            rec = per.setdefault(str(key), {"key": str(key), "seconds": 0.0, "words": 0})
            rec["seconds"] += num(bv, "seconds")
            rec["words"] += int(num(bv, "words"))
    books = []
    for key, rec in per.items():
        if rec["seconds"] <= 0 and rec["words"] <= 0:
            continue
        books.append({"key": key, "title": str(titles.get(key) or key),
                      "seconds": round(rec["seconds"], 1),
                      "minutes": round(rec["seconds"] / 60.0, 1),
                      "words": rec["words"]})
    books.sort(key=lambda b: (-b["seconds"], b["title"].lower()))
    recent = []
    for i in range(6, -1, -1):
        d = (today - datetime.timedelta(days=i)).isoformat()
        ent = days.get(d) if isinstance(days.get(d), dict) else {}
        recent.append({"date": d, "minutes": mins(ent),
                       "pages": pages_of(ent)})
    return {
        "today": {"minutes": mins(t), "pages": pages_of(t),
                  "words": int(num(t, "words"))},
        "total": {"minutes": round(total_sec / 60.0, 1),
                  "pages": total_pages, "words": total_words},
        "streak": streak,
        "longest_streak": longest,
        "days_read": len(active_days),
        "avg_daily_minutes": avg_daily,
        "avg30_minutes": avg30,
        "wpm": wpm,
        "recent": recent,
        "heatmap": {"start": start.isoformat(), "today": today.isoformat(),
                    "weeks": 26, "minutes": hm_minutes},
        "books": books,
    }


def reading_record() -> dict:
    """Reading time, pages, words, streaks, calendar and per-book time."""
    return _record_summary(_load_record())


def add_reading(seconds, pages, key=None, title=None, words=0) -> dict:
    """Add a reading session to today's record and return the new summary."""
    try:
        sec = max(0.0, min(3600.0, float(seconds or 0)))
    except (TypeError, ValueError):
        sec = 0.0
    try:
        pg = max(0, min(500, int(pages or 0)))
    except (TypeError, ValueError):
        pg = 0
    try:
        wd = max(0, min(50000, int(words or 0)))
    except (TypeError, ValueError):
        wd = 0
    key = str(key or "").strip()[:200]
    title = str(title or "").strip()[:300]
    with _RECORD_LOCK:
        data = _load_record()
        day = datetime.date.today().isoformat()
        ent = data["days"].get(day)
        if not isinstance(ent, dict):
            ent = {"seconds": 0.0, "pages": 0}
        ent["seconds"] = round(float(ent.get("seconds") or 0) + sec, 2)
        ent["pages"] = int(ent.get("pages") or 0) + pg
        ent["words"] = int(float(ent.get("words") or 0)) + wd
        if key:
            bs = ent.get("books") if isinstance(ent.get("books"), dict) else {}
            b = bs.get(key) if isinstance(bs.get(key), dict) else {"seconds": 0.0, "words": 0}
            b["seconds"] = round(float(b.get("seconds") or 0) + sec, 2)
            b["words"] = int(float(b.get("words") or 0)) + wd
            bs[key] = b
            ent["books"] = bs
            if title:
                titles = data.get("titles") if isinstance(data.get("titles"), dict) else {}
                titles[key] = title
                data["titles"] = titles
        data["days"][day] = ent
        _save_record(data)
    return _record_summary(data)


def edit_record_books(op: str, key: str, target: str = "") -> dict:
    """Merge one book's time into another, or delete a book's time."""
    op = str(op or "").strip().lower()
    key = str(key or "").strip()
    target = str(target or "").strip()
    if not key:
        raise ValueError("missing book")
    if op not in ("merge", "delete"):
        raise ValueError("unknown operation")
    if op == "merge" and (not target or target == key):
        raise ValueError("choose a different book to merge into")
    with _RECORD_LOCK:
        data = _load_record()
        days = data["days"]
        titles = data.get("titles") if isinstance(data.get("titles"), dict) else {}
        found = False
        drop = []
        for day, ent in days.items():
            if not isinstance(ent, dict):
                continue
            bs = ent.get("books")
            if not isinstance(bs, dict) or key not in bs:
                continue
            src = bs.pop(key)
            if not isinstance(src, dict):
                src = {"seconds": float(src or 0), "words": 0}
            found = True
            s_sec = float(src.get("seconds") or 0)
            s_words = int(float(src.get("words") or 0))
            if op == "merge":
                dst = (bs.get(target) if isinstance(bs.get(target), dict)
                       else {"seconds": 0.0, "words": 0})
                dst["seconds"] = round(float(dst.get("seconds") or 0) + s_sec, 2)
                dst["words"] = int(float(dst.get("words") or 0)) + s_words
                bs[target] = dst
            else:
                ent["seconds"] = round(max(0.0, float(ent.get("seconds") or 0) - s_sec), 2)
                ent["words"] = max(0, int(float(ent.get("words") or 0)) - s_words)
                if not bs:
                    ent.pop("books", None)
                if (float(ent.get("seconds") or 0) <= 0
                        and int(ent.get("pages") or 0) <= 0
                        and not ent.get("books")):
                    drop.append(day)
        if not found:
            raise ValueError("book not found in the reading record")
        for day in drop:
            days.pop(day, None)
        if op == "merge":
            titles[target] = titles.get(target) or titles.get(key) or target
        titles.pop(key, None)
        if titles:
            data["titles"] = titles
        else:
            data.pop("titles", None)
        _save_record(data)
    return _record_summary(data)


def progress_books() -> list[dict]:
    """Every book opened in this reader, with its saved progress."""
    out = []
    for key, ent in _state()["books"].items():
        prog = ent.get("progress") if isinstance(ent, dict) else None
        if not isinstance(prog, dict) or not prog:
            continue
        out.append({"key": key, **{k: prog.get(k) for k in (
            "chapter", "total", "percent", "updated", "started", "finished")}})
    return out


# --------------------------------------------------------------------------
# Google Translate (through this server, so the browser has no CORS problem)
# --------------------------------------------------------------------------

_TRANSLATE_CACHE: dict = {}
_TRANSLATE_LOCK = threading.Lock()


def translate(text: str, target: str = "hi") -> dict:
    """Translate a passage with Google's public translate endpoint."""
    text = " ".join(str(text or "").split())[:4000]
    target = re.sub(r"[^A-Za-z-]", "", target or "hi")[:8] or "hi"
    if not text:
        raise Unsupported("select some text to translate")
    cache_key = (target, text)
    with _TRANSLATE_LOCK:
        hit = _TRANSLATE_CACHE.get(cache_key)
    if hit:
        return hit
    # dt=t is the translation; dt=rm adds the transliteration of the
    # translated words (Latin letters for Hindi, Japanese and so on).
    url = ("https://translate.googleapis.com/translate_a/single?"
           + urllib.parse.urlencode([("client", "gtx"), ("sl", "auto"),
                                     ("tl", target), ("dt", "t"), ("dt", "rm"),
                                     ("q", text)]))
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        "Accept": "application/json",
    })
    try:
        with urllib.request.urlopen(req, timeout=15) as res:
            data = json.loads(res.read().decode("utf-8", "replace"))
    except Exception as exc:
        raise Unsupported("Google Translate could not be reached "
                           f"({type(exc).__name__}) - check the internet connection")
    pieces = data[0] if isinstance(data, list) and data else []
    out = "".join(p[0] for p in pieces if isinstance(p, list) and p and p[0])
    if not out:
        raise Unsupported("Google Translate returned nothing for that text")
    # The transliteration sits in its own piece: no first cell, the Latin
    # letters in the third. A Latin-script target has no such piece.
    translit = "".join(
        p[2] for p in pieces
        if isinstance(p, list) and len(p) > 2 and not p[0] and isinstance(p[2], str)
    ).strip()
    result = {"text": out, "translit": translit, "target": target,
              "detected": data[2] if len(data) > 2 and isinstance(data[2], str) else ""}
    # Google sometimes hands the text back unchanged, for a glitch or because
    # it thinks the text is already in that language. Do not keep that answer.
    if out.strip().casefold() != text.strip().casefold():
        with _TRANSLATE_LOCK:
            if len(_TRANSLATE_CACHE) > 200:
                _TRANSLATE_CACHE.clear()
            _TRANSLATE_CACHE[cache_key] = result
    return result


# --------------------------------------------------------------------------
# export: markdown / html / txt
# --------------------------------------------------------------------------

def _group_by_chapter(items: list[dict]) -> list[tuple[int, str, list[dict]]]:
    groups: dict[int, tuple[str, list[dict]]] = {}
    for item in items:
        ch = int(item.get("chapter") or 1)
        title = item.get("chapter_title") or f"Chapter {ch}"
        groups.setdefault(ch, (title, []))[1].append(item)
    return [(ch, groups[ch][0], groups[ch][1]) for ch in sorted(groups)]


def _quote_lines(text: str) -> list[str]:
    return [f"> {line}" if line.strip() else ">" for line in text.splitlines()] or [">"]


def export_markdown(key: str, meta: dict) -> str:
    st = book_state(key)
    anns = st["annotations"]
    notes = st["notes"]
    book_preset = st.get("preset") or ""
    title = meta.get("title") or "Untitled"
    authors = ", ".join(meta.get("authors") or [])
    out = [f"# {title}", ""]
    if authors:
        out.append(f"**{authors}**" + (f" · {meta['library']}" if meta.get("library") else ""))
    out += [f"*{len(anns)} highlight{'s' if len(anns) != 1 else ''} · "
            f"{len(notes)} note{'s' if len(notes) != 1 else ''} · "
            f"exported {time.strftime('%d %b %Y %H:%M')}*", ""]
    highlights = [a for a in anns if a.get("quote")]
    if highlights:
        out += ["## Highlights", ""]
        for ch, ch_title, items in _group_by_chapter(highlights):
            out += [f"### {ch_title}", ""]
            for a in items:
                out += _quote_lines(a["quote"]) + [""]
                if a.get("note"):
                    out += [f"**Note:** {a['note']}", ""]
                cat_name, label_name = _annotation_names(a, book_preset)
                if cat_name or label_name:
                    bits = []
                    if cat_name:
                        bits.append(f"**Category:** {cat_name}")
                    if label_name:
                        bits.append(f"**Label:** {label_name}")
                    out += [" · ".join(bits), ""]
                out += [f"*{a.get('color', 'yellow')} · "
                        f"{str(a.get('created', ''))[:10]}*", "", "---", ""]
    if notes:
        out += ["## Notes", ""]
        for ch, ch_title, items in _group_by_chapter(notes):
            out += [f"### {ch_title}", ""]
            for n in items:
                out += [n["text"], ""]
    if not highlights and not notes:
        out += ["_Nothing marked yet._", ""]
    return "\n".join(out).rstrip() + "\n"


def export_note(key: str, meta: dict, target: str) -> str:
    """One book's marks and words as a Markdown note shaped for a notes app.

    All three read Markdown, so the note is the same body: what changes is the
    wrapping each app understands - YAML front matter and plain tags for
    Obsidian, inline #tags for Joplin, and no front matter for Notion (it would
    import the YAML as literal text).
    """
    st = book_state(key)
    anns = st["annotations"]
    notes = st["notes"]
    book_preset = st.get("preset") or ""
    vocab = vocab_cards(key)
    title = meta.get("title") or "Untitled"
    authors = ", ".join(meta.get("authors") or [])
    stamp = time.strftime("%Y-%m-%d")
    highlights = [a for a in anns if a.get("quote")]
    out: list[str] = []
    if target == "obsidian":
        out += ["---", f'title: "{title}"']
        if authors:
            out.append(f'author: "{authors}"')
        out += ["source: Calibre Crawler", "tags:", "  - books",
                "  - highlights", f"created: {stamp}", "---", ""]
    out += [f"# {title}", ""]
    if authors:
        out += [f"**{authors}**", ""]
    bits = [f"{len(highlights)} highlight{'s' if len(highlights) != 1 else ''}",
            f"{len(notes)} note{'s' if len(notes) != 1 else ''}",
            f"{len(vocab)} word{'s' if len(vocab) != 1 else ''}"]
    out += [" · ".join(bits) + f" · {stamp}", ""]
    if target == "joplin":
        out += ["#books #highlights", ""]
    if highlights:
        out += ["## Highlights", ""]
        for ch, ch_title, items in _group_by_chapter(highlights):
            out += [f"### {ch_title}", ""]
            for a in items:
                out += _quote_lines(a["quote"]) + [""]
                if a.get("note"):
                    out += [f"**Note:** {a['note']}", ""]
                cat_name, label_name = _annotation_names(a, book_preset)
                if cat_name or label_name:
                    bits = []
                    if cat_name:
                        bits.append(f"**Category:** {cat_name}")
                    if label_name:
                        bits.append(f"**Label:** {label_name}")
                    out += [" · ".join(bits), ""]
                out += [f"*{norm_color(a.get('color'))} · "
                        f"{str(a.get('created', ''))[:10]}*", "", "---", ""]
    if notes:
        out += ["## Notes", ""]
        for ch, ch_title, items in _group_by_chapter(notes):
            out += [f"### {ch_title}", ""]
            for n in items:
                out += [n["text"], ""]
    if vocab:
        out += ["## Vocabulary", "", "| Word | Meaning | Where |",
                "| --- | --- | --- |"]
        for v in vocab:
            word = " ".join(str(v["word"]).split()).replace("|", "\\|")
            meaning = " ".join(str(v["meaning"] or "").split()).replace("|", "\\|")
            where = v.get("kind") or "word"
            out.append(f"| **{word}** | {meaning} | {where} |")
        out.append("")
    if not highlights and not notes and not vocab:
        out += ["_Nothing marked yet._", ""]
    return "\n".join(out).rstrip() + "\n"


_HTML_TAGS = {"p", "br", "b", "strong", "i", "em", "u", "s", "del",
              "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li",
              "blockquote", "pre", "code", "hr", "table", "thead",
              "tbody", "tr", "th", "td", "a"}
_HTML_BLOCKS = {"p", "div", "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5",
                "h6", "blockquote", "pre", "table", "thead", "tbody", "tr",
                "th", "td", "hr", "br"}
_TAG = re.compile(r"</?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>")


def _html_escape(value) -> str:
    s = str(value or "")
    s = re.sub(r"&(?!#?\w+;)", "&amp;", s)
    return s.replace("<", "&lt;").replace(">", "&gt;")


def _keep_tag(match) -> str:
    """One pasted tag: keep the safe ones, escape the rest."""
    raw = match.group(0)
    name = match.group(1).lower()
    if name not in _HTML_TAGS:
        return _html_escape(raw)
    if raw.startswith("</"):
        return f"</{name}>"
    if name == "a":
        href = re.search(r'href\s*=\s*["\'](https?://[^"\']+)["\']', raw, re.I)
        if not href:
            return "<a>"
        return ('<a href="' + _html_escape(href.group(1))
                + '" rel="noopener noreferrer">')
    return f"<{name}>"


def _keep_html(raw: str) -> str:
    """Escape the text, but let a small set of HTML tags through as tags."""
    parts = []
    last = 0
    for m in _TAG.finditer(raw):
        parts.append(_html_escape(raw[last:m.start()]))
        parts.append(_keep_tag(m))
        last = m.end()
    parts.append(_html_escape(raw[last:]))
    return "".join(parts)


def _md_inline(raw: str) -> str:
    """Bold, italics, code, links and safe HTML tags, on escaped text."""
    s = _keep_html(raw)
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<![A-Za-z0-9*])\*([^*\n]+)\*(?![A-Za-z0-9*])",
               r"<em>\1</em>", s)
    s = re.sub(r"\[([^\]]+)\]\((https?://[^)\s]+)\)",
               r'<a href="\2" rel="noopener noreferrer">\1</a>', s)
    return s


def md_to_html(text) -> str:
    """A small, safe renderer for the Markdown another AI chat writes.

    Markdown becomes HTML, and HTML tags the model already wrote are kept
    when they are on the safe list. Everything else is escaped, so a
    summary can never put a script into the page.
    """
    lines = str(text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")
    out: list[str] = []
    para: list[str] = []

    def flush() -> None:
        if para:
            out.append("<p>" + "<br>".join(_md_inline(x) for x in para) + "</p>")
            para.clear()

    i = 0
    while i < len(lines):
        s = lines[i].strip()
        if s.startswith("```"):
            flush()
            code = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code.append(lines[i])
                i += 1
            out.append("<pre><code>" + _html_escape("\n".join(code)) + "</code></pre>")
            i += 1
            continue
        if not s:
            flush()
            i += 1
            continue
        head = re.match(r"(#{1,6})\s+(.*)", s)
        if head:
            flush()
            n = len(head.group(1))
            out.append(f"<h{n}>{_md_inline(head.group(2))}</h{n}>")
            i += 1
            continue
        if re.fullmatch(r"(-{3,}|\*{3,}|_{3,})", s):
            flush()
            out.append("<hr>")
            i += 1
            continue
        if re.match(r"[-*+]\s+", s) or re.match(r"\d+[.)]\s+", s):
            flush()
            ordered = bool(re.match(r"\d+[.)]\s+", s))
            pattern = r"\d+[.)]\s+" if ordered else r"[-*+]\s+"
            items = []
            while i < len(lines) and re.match(pattern, lines[i].strip()):
                items.append(_md_inline(re.sub(r"^" + pattern, "", lines[i].strip())))
                i += 1
            tag = "ol" if ordered else "ul"
            out.append(f"<{tag}>" + "".join(f"<li>{x}</li>" for x in items)
                       + f"</{tag}>")
            continue
        if s.startswith(">"):
            flush()
            quotes = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                quotes.append(_md_inline(re.sub(r"^>\s?", "", lines[i].strip())))
                i += 1
            out.append("<blockquote>" + "<br>".join(quotes) + "</blockquote>")
            continue
        if re.match(r"</?(" + "|".join(sorted(_HTML_BLOCKS)) + r")\b", s, re.I):
            # A block the model already wrote as HTML: keep its tags, and
            # still turn any Markdown inside it into tags.
            flush()
            out.append(_md_inline(s))
            i += 1
            continue
        para.append(s)
        i += 1
    flush()
    return "\n".join(out)


def export_summary(key: str, meta: dict) -> str:
    """The whole notebook as one Markdown file: the book, then the chapters."""
    sm = book_state(key)["summary"]
    title = meta.get("title") or "Untitled"
    authors = ", ".join(meta.get("authors") or [])
    library = meta.get("library") or ""
    chapters = sorted(sm["chapters"],
                      key=lambda c: (c["chapter"], c["created"]))
    out = [f"# {title}", ""]
    if authors:
        out.append(f"**{authors}**" + (f" · {library}" if library else ""))
        out.append("")
    word = "chapter summaries" if len(chapters) != 1 else "chapter summary"
    out += [f"*Summary notebook · {len(chapters)} {word} · "
            f"exported {time.strftime('%d %b %Y %H:%M')}*", ""]
    out += ["## Whole book", "",
            sm["overview"].strip() or "_No whole-book summary yet._", ""]
    if chapters:
        out += ["## Chapter summaries", ""]
        for c in chapters:
            heading = c["chapter_title"] or f"Chapter {c['chapter']}"
            out += [f"### {heading}", "", c["text"], ""]
    return "\n".join(out).rstrip() + "\n"

SUMMARY_CSS = """
:root { color-scheme: light dark; }
body { margin: 0; background: #f6f0e4; color: #2a2419;
  font: 16px/1.6 Georgia, "Times New Roman", serif; }
main { max-width: 760px; margin: 0 auto; padding: 40px 20px 70px; }
h1 { font-size: 1.7em; margin: 0 0 4px; }
h2 { font-size: 1.15em; letter-spacing: .04em; text-transform: uppercase;
  border-bottom: 1px solid #ddd2bd; padding-bottom: 4px; margin-top: 34px; }
h3 { font-size: 1.1em; margin: 22px 0 6px; }
.by { margin: 0 0 6px; font-style: italic; }
.meta, .empty { color: #7a6f5c; font-size: .9em; }
code { background: #efe6d4; padding: 1px 4px; border-radius: 4px;
  font: .92em/1.4 Consolas, monospace; }
pre { background: #efe6d4; padding: 10px 12px; border-radius: 8px; overflow: auto; }
pre code { background: none; padding: 0; }
blockquote { margin: 10px 0; padding-left: 12px; border-left: 3px solid #ddd2bd;
  color: #5f5545; }
a { color: #8a5a17; }
hr { border: 0; border-top: 1px solid #ddd2bd; margin: 16px 0; }
@media (prefers-color-scheme: dark) {
  body { background: #201b12; color: #efe6d4; }
  h2, pre, blockquote, hr { border-color: #4a4032; }
  code, pre { background: #2c2519; }
  .meta, .empty, blockquote { color: #b6a98f; }
  a { color: #e8b23a; }
}
"""


def export_summary_html(key: str, meta: dict) -> str:
    """The whole notebook as one HTML page, safe to open or save."""
    sm = book_state(key)["summary"]
    title = _html_escape(meta.get("title") or "Untitled")
    authors = _html_escape(", ".join(meta.get("authors") or []))
    library = _html_escape(meta.get("library") or "")
    chapters = sorted(sm["chapters"],
                      key=lambda c: (c["chapter"], c["created"]))
    byline = authors + (f" · {library}" if library else "")
    word = "summaries" if len(chapters) != 1 else "summary"
    parts = [
        "<!doctype html>",
        '<html lang="en"><head><meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        f"<title>{title} · Summary notebook</title>",
        "<style>", SUMMARY_CSS, "</style></head><body><main>",
        f"<h1>{title}</h1>",
        f'<p class="by">{byline}</p>' if byline else "",
        f'<p class="meta">{len(chapters)} chapter {word}</p>',
        "<h2>Whole book</h2>",
        md_to_html(sm["overview"]) or '<p class="empty">No whole-book summary yet.</p>',
    ]
    if chapters:
        parts.append("<h2>Chapter summaries</h2>")
        for c in chapters:
            heading = _html_escape(c["chapter_title"] or f"Chapter {c['chapter']}")
            parts += [f"<h3>{heading}</h3>", md_to_html(c["text"])]
    parts += ["</main></body></html>"]
    return "\n".join(parts) + "\n"



EPUB_CSS = """
body { margin: 1em 1.2em; font: 1em/1.6 Georgia, "Times New Roman", serif;
  color: #2a2419; }
h1 { font-size: 1.5em; margin: 0 0 .2em; }
.by { margin: 0 0 1.2em; font-style: italic; color: #6a6050; }
h2 { font-size: 1.1em; margin: 1.6em 0 .4em; }
p { margin: .7em 0; }
blockquote { margin: 1em 0; padding-left: .8em; border-left: 3px solid #ddd2bd;
  color: #5f5545; }
code { font-family: Consolas, monospace; font-size: .92em; }
hr { border: 0; border-top: 1px solid #ddd2bd; margin: 1.2em 0; }
.empty { color: #7a6f5c; font-style: italic; }
.who { font-weight: bold; margin: .4em 0 0; }
.where { font-size: .85em; color: #6a6050; margin: .2em 0 0; }
.note { font-size: .9em; color: #5f5545; margin: .4em 0 0; }
"""

EPUB_CONTAINER = """<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
"""


def _xhtml_page(title: str, body: str) -> str:
    """One XHTML file. `hr` and `br` are closed the XML way, or a strict
    reader stops at the first one."""
    frag = re.sub(r"<(hr|br)\s*>", r"<\1/>", body or "")
    return ('<?xml version="1.0" encoding="utf-8"?>\n'
            "<!DOCTYPE html>\n"
            '<html xmlns="http://www.w3.org/1999/xhtml" '
            'xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">\n'
            f'<head><meta charset="utf-8"/><title>{html.escape(title)}</title>'
            '<link rel="stylesheet" type="text/css" href="style.css"/></head>\n'
            f"<body>{frag}</body></html>\n")


def _epub_bytes(title: str, authors: list[str], seed: str,
                docs: list[tuple[str, str, str, str]]) -> bytes:
    """One small EPUB 3 file from (id, file name, page title, body) pages.

    `mimetype` comes first and uncompressed, as the format asks, or some
    readers refuse the file. Shared by the summary notebook and the quotes
    exports.
    """
    stamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    book_id = "urn:uuid:" + hashlib.md5(seed.encode("utf-8")).hexdigest()
    nav = ['<?xml version="1.0" encoding="utf-8"?>', "<!DOCTYPE html>",
           '<html xmlns="http://www.w3.org/1999/xhtml" '
           'xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">',
           f'<head><meta charset="utf-8"/><title>{html.escape(title)}'
           '</title></head><body>',
           '<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>']
    for _, href, name, _ in docs:
        nav.append(f'<li><a href="{href}">{html.escape(name)}</a></li>')
    nav.append("</ol></nav></body></html>")

    manifest = ['<item id="nav" href="nav.xhtml" '
                'media-type="application/xhtml+xml" properties="nav"/>',
                '<item id="css" href="style.css" media-type="text/css"/>']
    spine = []
    for did, href, _, _ in docs:
        manifest.append(f'<item id="{did}" href="{href}" '
                        'media-type="application/xhtml+xml"/>')
        spine.append(f'<itemref idref="{did}"/>')
    creator = "\n".join(f"<dc:creator>{html.escape(a)}</dc:creator>" for a in authors)
    opf = ('<?xml version="1.0" encoding="utf-8"?>\n'
           '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" '
           'unique-identifier="bookid">\n'
           '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n'
           f'<dc:identifier id="bookid">{book_id}</dc:identifier>\n'
           f"<dc:title>{html.escape(title)}</dc:title>\n"
           "<dc:language>en</dc:language>\n" + (creator + "\n" if creator else "") +
           f'<meta property="dcterms:modified">{stamp}</meta>\n'
           "</metadata>\n<manifest>\n" + "\n".join(manifest) +
           "\n</manifest>\n<spine>\n" + "\n".join(spine) + "\n</spine>\n</package>\n")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        info = zipfile.ZipInfo("mimetype")
        info.compress_type = zipfile.ZIP_STORED
        zf.writestr(info, "application/epub+zip")
        zf.writestr("META-INF/container.xml", EPUB_CONTAINER,
                    zipfile.ZIP_DEFLATED)
        zf.writestr("OEBPS/content.opf", opf, zipfile.ZIP_DEFLATED)
        zf.writestr("OEBPS/nav.xhtml", "\n".join(nav), zipfile.ZIP_DEFLATED)
        zf.writestr("OEBPS/style.css", EPUB_CSS, zipfile.ZIP_DEFLATED)
        for _, href, name, body in docs:
            zf.writestr(f"OEBPS/{href}", _xhtml_page(name, body), zipfile.ZIP_DEFLATED)
    return buf.getvalue()


def summary_epub_name(meta: dict) -> str:
    title = re.sub(r"[^A-Za-z0-9 ._-]+", " ", meta.get("title") or "book")
    title = re.sub(r"\s+", " ", title).strip()
    return (title[:60].strip() or "book") + " - summary.epub"


def export_summary_epub(key: str, meta: dict) -> bytes:
    """The whole notebook as one small EPUB, for a phone or an e-reader.

    The text is the same as the Markdown and HTML exports: the whole-book
    summary, then one page per chapter summary.
    """
    sm = book_state(key)["summary"]
    title = meta.get("title") or "Untitled"
    authors = [str(a) for a in (meta.get("authors") or []) if str(a).strip()]
    chapters = sorted(sm["chapters"], key=lambda c: (c["chapter"], c["created"]))
    # (manifest id, file name, page title, body)
    docs: list[tuple[str, str, str, str]] = []
    head = f"<h1>{html.escape(title)}</h1>"
    if authors:
        head += f'<p class="by">{html.escape(", ".join(authors))}</p>'
    overview = md_to_html(sm["overview"]) or \
        '<p class="empty">No whole-book summary yet.</p>'
    docs.append(("overview", "overview.xhtml", "Whole book", head + overview))
    for i, c in enumerate(chapters, 1):
        name = c["chapter_title"] or f"Chapter {c['chapter']}"
        docs.append((f"ch{i}", f"ch{i}.xhtml", name,
                     f"<h1>{html.escape(name)}</h1>" + md_to_html(c["text"])))
    return _epub_bytes(title, authors, key + title, docs)


def export_text(key: str, meta: dict) -> str:
    st = book_state(key)
    anns = st["annotations"]
    notes = st["notes"]
    book_preset = st.get("preset") or ""
    title = meta.get("title") or "Untitled"
    authors = ", ".join(meta.get("authors") or [])
    line = "=" * max(10, min(len(title), 72))
    out = [title, line]
    if authors:
        out.append(authors)
    if meta.get("library"):
        out.append(meta["library"])
    out += [f"{len(anns)} highlights, {len(notes)} notes · "
            f"exported {time.strftime('%d %b %Y %H:%M')}", ""]
    highlights = [a for a in anns if a.get("quote")]
    if highlights:
        out += ["HIGHLIGHTS", "-" * 40, ""]
        for ch, ch_title, items in _group_by_chapter(highlights):
            out += [ch_title.upper(), ""]
            for a in items:
                out += ["  " + ln for ln in a["quote"].splitlines()] + [""]
                if a.get("note"):
                    out += ["  Note: " + a["note"], ""]
                cat_name, label_name = _annotation_names(a, book_preset)
                if cat_name or label_name:
                    bits = []
                    if cat_name:
                        bits.append("Category: " + cat_name)
                    if label_name:
                        bits.append("Label: " + label_name)
                    out += ["  " + " · ".join(bits), ""]
                out += [f"  ({a.get('color', 'yellow')}, {str(a.get('created', ''))[:10]})",
                        "", ""]
    if notes:
        out += ["NOTES", "-" * 40, ""]
        for ch, ch_title, items in _group_by_chapter(notes):
            out += [ch_title.upper(), ""]
            for n in items:
                out += [n["text"], ""]
    if not highlights and not notes:
        out.append("Nothing marked yet.")
    return "\n".join(out).rstrip() + "\n"


def export_html(key: str, meta: dict) -> str:
    st = book_state(key)
    anns = [a for a in st["annotations"] if a.get("quote")]
    notes = st["notes"]
    book_preset = st.get("preset") or ""
    title = html.escape(meta.get("title") or "Untitled")
    authors = html.escape(", ".join(meta.get("authors") or []))
    parts = [
        "<!DOCTYPE html>",
        '<html lang="en"><head><meta charset="utf-8">',
        f"<title>{title} — reading notes</title>",
        "<style>",
        "body{max-width:720px;margin:40px auto;padding:0 20px;"
        "font:16px/1.6 Georgia,serif;color:#0F1111;background:#fff}",
        "h1{font-size:26px;margin:0 0 4px}h2{margin-top:36px;color:#565959;"
        "font-size:15px;text-transform:uppercase;letter-spacing:.08em}",
        "h3{font-size:17px;margin:26px 0 8px}",
        ".by{color:#565959;margin:0 0 6px}.meta{color:#565959;font-size:13px}",
        "blockquote{margin:10px 0;padding:6px 0 6px 14px;border-left:3px solid #FF9900;"
        "background:#FFF8E5}",
        ".note{margin:6px 0 0;padding:8px 12px;background:#F7F8F8;border-radius:8px;"
        "font-family:system-ui,sans-serif;font-size:14px}",
        ".c-yellow{background:#FFEF9F}.c-green{background:#C8F0C8}"
        ".c-blue{background:#CFE3FA}.c-pink{background:#FBD2E3}",
        ".lbl{color:#565959;font-size:12px;margin:4px 0 0}",
        ".stamp{color:#767676;font-size:12px;margin-top:4px}",
        "hr{border:none;border-top:1px solid #EDEFEF;margin:18px 0}",
        ".empty{color:#767676;font-style:italic}",
        "</style></head><body>",
        f"<h1>{title}</h1>",
    ]
    if authors:
        parts.append(f'<p class="by">{authors}</p>')
    parts.append(f'<p class="meta">{len(anns)} highlights · {len(notes)} notes · '
                 f'exported {time.strftime("%d %b %Y %H:%M")}</p>')
    if anns:
        parts.append("<h2>Highlights</h2>")
        for ch, ch_title, items in _group_by_chapter(anns):
            parts.append(f"<h3>{html.escape(ch_title)}</h3>")
            for a in items:
                color = norm_color(a.get("color"))
                # The four presets are classes; a picked colour carries its own.
                mark = (f' class="c-{color}"' if color in COLORS
                        else f' style="background:{color}66"')
                parts.append(f'<blockquote><mark{mark}>'
                             f'{html.escape(a["quote"])}</mark></blockquote>')
                if a.get("note"):
                    parts.append(f'<p class="note">{html.escape(a["note"]).replace(chr(10), "<br>")}</p>')
                cat_name, label_name = _annotation_names(a, book_preset)
                if cat_name or label_name:
                    bits = []
                    if cat_name:
                        bits.append("Category: " + html.escape(cat_name))
                    if label_name:
                        bits.append("Label: " + html.escape(label_name))
                    parts.append(f'<p class="lbl">{" · ".join(bits)}</p>')
                parts.append(f'<p class="stamp">{color} · '
                             f'{html.escape(str(a.get("created", ""))[:10])}</p>')
                parts.append("<hr>")
    if notes:
        parts.append("<h2>Notes</h2>")
        for ch, ch_title, items in _group_by_chapter(notes):
            parts.append(f"<h3>{html.escape(ch_title)}</h3>")
            for n in items:
                parts.append(f'<p>{html.escape(n["text"]).replace(chr(10), "<br>")}</p>')
    if not anns and not notes:
        parts.append('<p class="empty">Nothing marked yet.</p>')
    parts.append("</body></html>")
    return "\n".join(parts)


def cards(key: str) -> list[dict]:
    """The book's flashcards, front and back as written."""
    return [{"front": c.get("front", ""), "back": c.get("back") or "",
             "chapter": c.get("chapter")}
            for c in book_state(key)["cards"] if c.get("front")]


def export_cards(key: str, meta: dict, fmt: str) -> tuple[str, str, str]:
    """(body, content-type, filename) for Anki, Quizlet, a spreadsheet or a script."""
    fmt = (fmt or "anki").lower()
    title = re.sub(r"[^A-Za-z0-9 ._-]+", "", meta.get("title") or "book").strip() or "book"
    title = title[:60].strip() or "book"
    rows = cards(key)
    if fmt == "json":
        body = json.dumps({"book": meta.get("title") or "", "cards": rows},
                          ensure_ascii=False, indent=2)
        return body + "\n", "application/json; charset=utf-8", f"{title} - cards.json"
    if fmt in ("csv", "sheets"):
        buf = io.StringIO()
        writer = csv.writer(buf, lineterminator="\n")
        writer.writerow(["Front", "Back", "Chapter"])
        for c in rows:
            writer.writerow([c["front"], c["back"], c["chapter"] or ""])
        return buf.getvalue(), "text/csv; charset=utf-8", f"{title} - cards.csv"
    # Anki's "Text separated by tabs" and Quizlet both take two tabbed columns.
    lines = []
    for c in rows:
        front = " ".join(str(c["front"]).split())
        back = " ".join(str(c["back"] or "").split())
        if front:
            lines.append(f"{front}\t{back}")
    return ("\n".join(lines) + "\n", "text/tab-separated-values; charset=utf-8",
            f"{title} - anki.txt")


def vocab_cards(key: str) -> list[dict]:
    """The book's vocabulary: the word asks, the meaning answers."""
    return [{"word": v.get("word", ""), "meaning": v.get("meaning", ""),
             "kind": v.get("kind", "definition"), "lang": v.get("lang", ""),
             "sentence": v.get("sentence", ""),
             "chapter": v.get("chapter")}
            for v in book_state(key)["vocab"] if v.get("word")]


def export_vocab(key: str, meta: dict, fmt: str) -> tuple[str, str, str]:
    """(body, content-type, filename) for the vocabulary deck alone."""
    title = re.sub(r"[^A-Za-z0-9 ._-]+", "", meta.get("title") or "book").strip() or "book"
    title = title[:60].strip() or "book"
    rows = vocab_cards(key)
    if fmt == "vocab-json":
        body = json.dumps({"book": meta.get("title") or "", "vocabulary": rows},
                          ensure_ascii=False, indent=2)
        return body + "\n", "application/json; charset=utf-8", f"{title} - vocabulary.json"
    if fmt == "vocab-csv":
        buf = io.StringIO()
        writer = csv.writer(buf, lineterminator="\n")
        writer.writerow(["Word", "Meaning", "Kind", "Language", "Chapter"])
        for v in rows:
            writer.writerow([v["word"], v["meaning"], v["kind"], v["lang"],
                             v["chapter"] or ""])
        return buf.getvalue(), "text/csv; charset=utf-8", f"{title} - vocabulary.csv"
    lines = []
    for v in rows:
        word = " ".join(str(v["word"]).split())
        meaning = " ".join(str(v["meaning"] or "").split())
        if word:
            lines.append(f"{word}\t{meaning}")
    return ("\n".join(lines) + "\n", "text/tab-separated-values; charset=utf-8",
            f"{title} - vocabulary.txt")


def export_master_vocab(fmt: str) -> tuple[str, str, str]:
    """(body, content-type, filename) for the master vocabulary list (all books)."""
    fmt = (fmt or "anki").lower()
    rows = master_vocab()
    if fmt in ("json", "vocab-json", "master-json"):
        body = json.dumps({"vocabulary": rows}, ensure_ascii=False, indent=2)
        return body + "\n", "application/json; charset=utf-8", "Vocabulary - master.json"
    if fmt in ("csv", "vocab-csv", "master-csv"):
        buf = io.StringIO()
        writer = csv.writer(buf, lineterminator="\n")
        writer.writerow(["Word", "Meaning", "Kind", "Language", "Source", "Chapter"])
        for v in rows:
            writer.writerow([v.get("word", ""), v.get("meaning", ""),
                            v.get("kind", "definition"), v.get("lang", ""),
                            v.get("book", ""), v.get("chapter") or ""])
        return buf.getvalue(), "text/csv; charset=utf-8", "Vocabulary - master.csv"
    if fmt in ("md", "markdown", "vocab-md", "master-md"):
        out = ["# Vocabulary (master list)", "",
               f"*{len(rows)} word{'s' if len(rows) != 1 else ''} · "
               f"exported {time.strftime('%d %b %Y %H:%M')}*", ""]
        for v in rows:
            out.append(f"- **{v.get('word', '')}** — {v.get('meaning', '')}")
            meta_bits = []
            if v.get("book"):
                meta_bits.append(v["book"])
            if v.get("kind") and v.get("kind") != "definition":
                meta_bits.append(v["kind"])
            if v.get("lang"):
                meta_bits.append(v["lang"])
            if meta_bits:
                out.append(f"  *{' · '.join(meta_bits)}*")
        if not rows:
            out.append("_Nothing saved yet._")
        return "\n".join(out).rstrip() + "\n", "text/markdown; charset=utf-8", \
            "Vocabulary - master.md"
    # Anki / tab-separated (default)
    lines = []
    for v in rows:
        word = " ".join(str(v.get("word", "")).split())
        meaning = " ".join(str(v.get("meaning") or "").split())
        if word:
            lines.append(f"{word}\t{meaning}")
    return ("\n".join(lines) + ("\n" if lines else ""),
            "text/tab-separated-values; charset=utf-8",
            "Vocabulary - master.txt")


def _quotes_slug(text: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9 ._-]+", "", text or "book").strip()[:60].strip()
    return slug or "book"


def _quotes_md(title: str, authors: list[str], quotes: list[dict],
               master: bool) -> str:
    head = "Best things said" if master else "Best things said in " + title
    out = [f"# {head}", ""]
    if authors:
        out += ["*" + ", ".join(authors) + "*", ""]
    count = len(quotes)
    out += [f"*{count} quote{'s' if count != 1 else ''} · "
            f"exported {time.strftime('%d %b %Y %H:%M')}*", ""]
    if not quotes:
        out.append("_No quotes yet._")
        return "\n".join(out).rstrip() + "\n"
    for q in quotes:
        lines = str(q["text"]).splitlines() or [""]
        out += ["> " + ln for ln in lines] + [""]
        place = []
        if master and q.get("book"):
            place.append(q["book"])
        if q.get("chapter_title"):
            place.append(q["chapter_title"])
        tail = "— " + q["speaker"] if q.get("speaker") else ""
        if place:
            where = "*" + ", ".join(place) + "*"
            tail = (tail + " · " + where) if tail else where
        if tail:
            out.append(tail)
        if q.get("note"):
            out.append("Note: " + str(q["note"]))
        out.append("")
    return "\n".join(out).rstrip() + "\n"


def _quotes_html(title: str, authors: list[str], quotes: list[dict],
                 master: bool) -> str:
    head = "Best things said" if master else "Best things said in " + title
    esc = html.escape
    count = len(quotes)
    parts = ["<!DOCTYPE html>", '<html lang="en"><head><meta charset="utf-8">',
             f"<title>{esc(head)}</title>", "<style>",
             "body{max-width:720px;margin:40px auto;padding:0 20px;"
             "font:17px/1.65 Georgia,serif;color:#0F1111;background:#fff}",
             "h1{font-size:26px;margin:0 0 4px}",
             ".by{color:#565959;margin:0 0 6px}",
             ".meta{color:#565959;font-size:13px}",
             "blockquote{margin:20px 0;padding:10px 16px;border-left:3px solid #FF9900;"
             "background:#FFF8E5}",
             ".who{margin:8px 0 0;font-weight:600}",
             ".where{color:#565959;font-size:13px;margin:2px 0 0}",
             ".note{color:#565959;font-size:14px;margin:6px 0 0}",
             ".empty{color:#767676;font-style:italic}",
             "</style></head><body>", f"<h1>{esc(head)}</h1>"]
    if authors:
        parts.append(f'<p class="by">{esc(", ".join(authors))}</p>')
    parts.append(f'<p class="meta">{count} quote{"s" if count != 1 else ""} · '
                 f'exported {time.strftime("%d %b %Y %H:%M")}</p>')
    if not quotes:
        parts.append('<p class="empty">No quotes yet.</p>')
    for q in quotes:
        parts.append("<blockquote>")
        parts.append(f"<p>{esc(q['text']).replace(chr(10), '<br/>')}</p>")
        if q.get("speaker"):
            parts.append(f'<p class="who">— {esc(q["speaker"])}</p>')
        place = []
        if master and q.get("book"):
            place.append(q["book"])
        if q.get("chapter_title"):
            place.append(q["chapter_title"])
        if place:
            parts.append(f'<p class="where">{esc(" · ".join(place))}</p>')
        if q.get("note"):
            parts.append(f'<p class="note">Note: {esc(q["note"])}</p>')
        parts.append("</blockquote>")
    parts.append("</body></html>")
    return "\n".join(parts)


def _quotes_epub(title: str, authors: list[str], seed: str,
                 quotes: list[dict], master: bool) -> bytes:
    head = "Best things said" if master else "Best things said in " + title
    body = [f"<h1>{html.escape(head)}</h1>"]
    if authors:
        body.append(f'<p class="by">{html.escape(", ".join(authors))}</p>')
    if not quotes:
        body.append('<p class="empty">No quotes yet.</p>')
    for q in quotes:
        bits = ["<blockquote><p>",
                html.escape(q["text"]).replace("\n", "<br/>"), "</p>"]
        if q.get("speaker"):
            bits.append(f'<p class="who">— {html.escape(q["speaker"])}</p>')
        place = []
        if master and q.get("book"):
            place.append(q["book"])
        if q.get("chapter_title"):
            place.append(q["chapter_title"])
        if place:
            bits.append(f'<p class="where">{html.escape(" · ".join(place))}</p>')
        if q.get("note"):
            bits.append(f'<p class="note">Note: {html.escape(q["note"])}</p>')
        bits.append("</blockquote>")
        body.append("".join(bits))
    docs = [("quotes", "quotes.xhtml", "Quotes", "\n".join(body))]
    return _epub_bytes(head, authors, seed, docs)


def export_quotes(key: str, meta: dict, fmt: str):
    """(body or bytes, content-type, filename) for the book's kept quotes."""
    fmt = (fmt or "quotes-md").lower()
    title = meta.get("title") or "Untitled"
    authors = [str(a) for a in (meta.get("authors") or []) if str(a).strip()]
    quotes = [q for q in book_state(key)["quotes"] if q.get("text")]
    slug = _quotes_slug(title)
    if fmt == "quotes-epub":
        return (_quotes_epub(title, authors, key + "|quotes", quotes, False),
                "application/epub+zip", f"{slug} - quotes.epub")
    if fmt == "quotes-html":
        return (_quotes_html(title, authors, quotes, False),
                "text/html; charset=utf-8", f"{slug} - quotes.html")
    return (_quotes_md(title, authors, quotes, False),
            "text/markdown; charset=utf-8", f"{slug} - quotes.md")


def export_master_quotes(fmt: str):
    """(body or bytes, content-type, filename) for the master quote list."""
    fmt = (fmt or "quotes-md").lower()
    quotes = [q for q in master_quotes() if q.get("text")]
    if fmt == "quotes-epub":
        return (_quotes_epub("Best things said", [], "master|quotes", quotes, True),
                "application/epub+zip", "Best things said - all books.epub")
    if fmt == "quotes-html":
        return (_quotes_html("Best things said", [], quotes, True),
                "text/html; charset=utf-8", "Best things said - all books.html")
    return (_quotes_md("Best things said", [], quotes, True),
            "text/markdown; charset=utf-8", "Best things said - all books.md")


def export(key: str, meta: dict, fmt: str) -> tuple[str, str, str]:
    """(body, content-type, filename) for one book's reading notes."""
    fmt = (fmt or "md").lower()
    title = re.sub(r"[^A-Za-z0-9 ._-]+", "", meta.get("title") or "book").strip() or "book"
    title = title[:60].strip() or "book"
    if fmt in ("vocab", "vocab-anki", "vocab-csv", "vocab-json"):
        return export_vocab(key, meta, fmt)
    if fmt in ("anki", "quizlet", "cards"):
        return export_cards(key, meta, "anki")
    if fmt == "cards-csv":
        return export_cards(key, meta, "csv")
    if fmt == "cards-json":
        return export_cards(key, meta, "json")
    if fmt in ("obsidian", "joplin", "notion"):
        return (export_note(key, meta, fmt), "text/markdown; charset=utf-8",
                f"{title} - {fmt}.md")
    if fmt == "summary":
        return (export_summary(key, meta), "text/markdown; charset=utf-8",
                f"{title} - summary.md")
    if fmt == "summary-html":
        return (export_summary_html(key, meta), "text/html; charset=utf-8",
                f"{title} - summary.html")
    if fmt == "summary-epub":
        # EPUB is a zip, so it goes out as bytes; the server sends it as is.
        return ("", "application/epub+zip", summary_epub_name(meta))
    if fmt in ("html", "htm"):
        return export_html(key, meta), "text/html; charset=utf-8", f"{title} - notes.html"
    if fmt == "txt":
        return export_text(key, meta), "text/plain; charset=utf-8", f"{title} - notes.txt"
    return export_markdown(key, meta), "text/markdown; charset=utf-8", f"{title} - notes.md"


# --------------------------------------------------------------------------
# picking the file from a Calibre book folder
# --------------------------------------------------------------------------

def pick_file(library_root, book_rel: str, files: list[tuple[str, str]]):
    """('EPUB', Path) for the best readable format in a book folder."""
    root = Path(library_root)
    book_dir = root / (book_rel or "")
    try:
        resolved = book_dir.resolve()
        if root.resolve() not in resolved.parents and resolved != root.resolve():
            return None, None
    except OSError:
        return None, None
    by_fmt = {str(f).upper(): n for f, n in files}
    for fmt in FORMAT_ORDER:
        name = by_fmt.get(fmt)
        if not name:
            continue
        path = book_dir / f"{name}.{fmt.lower()}"
        if path.is_file():
            return fmt, path
    return None, None


# --------------------------------------------------------------------------
# EPUB
# --------------------------------------------------------------------------

ALLOWED_TAGS = {
    "p", "div", "span", "h1", "h2", "h3", "h4", "h5", "h6", "em", "i", "strong",
    "b", "u", "s", "small", "big", "sub", "sup", "blockquote", "ul", "ol", "li",
    "dl", "dt", "dd", "table", "thead", "tbody", "tfoot", "tr", "td", "th",
    "caption", "colgroup", "col", "pre", "code", "tt", "br", "hr", "img", "a",
    "figure", "figcaption", "section", "article", "aside", "header", "footer",
    "cite", "q", "abbr", "mark", "center", "font", "address", "time", "ruby",
    "rt", "rp", "bdi", "bdo", "wbr", "nav", "main",
}
VOID_TAGS = {"br", "hr", "img", "wbr", "col", "source", "meta", "link",
              "input", "embed", "base", "area", "param", "track", "frame"}
# Calibre's titlepage.xhtml wraps the cover in <svg><image xlink:href=…/></svg>,
# so an SVG <image> is turned into a plain <img> rather than dropping the SVG.
# foreignObject is dropped with its contents because it can carry arbitrary HTML.
DROP_CONTENT = {
    "script", "style", "head", "foreignobject", "audio", "video", "object",
    "embed", "iframe", "form", "input", "button", "select", "textarea",
    "noscript", "canvas", "template", "link", "meta",
}
XHTML_TYPES = {"application/xhtml+xml", "text/html", "application/xml",
               "application/x-dtbook+xml"}


def _norm(base: str, href: str) -> str:
    href = urllib.parse.unquote((href or "").split("#")[0].split("?")[0]).strip()
    if not href:
        return ""
    joined = posixpath.normpath(posixpath.join(base, href))
    return joined.lstrip("/")


# --------------------------------------------------------------------------
# the book's own CSS, scoped to the reading column
# --------------------------------------------------------------------------

# Inline styles from the book are kept, but only these properties: the rest
# could reposition the whole page or fetch from the network.
STYLE_PROPS = {
    "text-align", "font-style", "font-weight", "font-variant", "font-family",
    "font-size", "line-height", "text-decoration", "text-transform",
    "letter-spacing", "word-spacing", "text-indent", "margin", "margin-top",
    "margin-bottom", "margin-left", "margin-right", "padding", "padding-top",
    "padding-bottom", "padding-left", "padding-right", "color",
    "background-color", "width", "height", "max-width", "max-height",
    "min-width", "min-height", "float", "clear", "vertical-align",
    "white-space", "border", "border-top", "border-bottom", "border-left",
    "border-right", "border-collapse", "border-spacing", "list-style-type",
    "display", "break-before", "break-after", "page-break-before",
    "page-break-after",
}


def _clean_style(value: str) -> str:
    keep = []
    for decl in (value or "").split(";"):
        prop, _, val = decl.partition(":")
        prop, val = prop.strip().lower(), val.strip()
        low = val.lower()
        if (prop in STYLE_PROPS and val and "url(" not in low
                and "expression" not in low and "javascript" not in low):
            keep.append(f"{prop}:{val}")
    return ";".join(keep)[:400]


def _strip_css_comments(css: str) -> str:
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def _split_top(text: str) -> list[str]:
    """Split a selector list on its top-level commas."""
    parts, buf, depth, quote = [], [], 0, ""
    for ch in text:
        if quote:
            buf.append(ch)
            if ch == quote:
                quote = ""
            continue
        if ch in "\"'":
            quote = ch
        elif ch in "([":
            depth += 1
        elif ch in ")]":
            depth = max(0, depth - 1)
        elif ch == "," and depth == 0:
            parts.append("".join(buf))
            buf = []
            continue
        buf.append(ch)
    parts.append("".join(buf))
    return parts


def _prefix_selector(sel: str) -> str:
    s = sel.strip()
    if not s:
        return ""
    low = s.lower()
    for root in ("body", "html"):
        if low == root:
            return "#page"
        if low.startswith(root):
            rest = s[len(root):]
            if rest[0] in ".#:":  # body.calibre -> the article carries that class
                return "#page" + rest
            if rest[0] in " >+~":
                return "#page" + rest
    if s.startswith("#page"):
        return s
    return "#page " + s


def _prefix_selectors(prelude: str) -> str:
    sels = [_prefix_selector(p) for p in _split_top(prelude)]
    return ", ".join(s for s in sels if s)


def _css_blocks(css: str):
    i, n = 0, len(css)
    while i < n:
        brace = css.find("{", i)
        if brace < 0:
            return
        prelude = css[i:brace].strip()
        depth, j, quote = 1, brace + 1, ""
        while j < n and depth:
            ch = css[j]
            if quote:
                if ch == quote:
                    quote = ""
            elif ch in "\"'":
                quote = ch
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
            j += 1
        yield prelude, css[brace + 1:j - 1]
        i = j


def _scope_css(css: str) -> str:
    """Prefix a book's rules with #page so they cannot touch the app chrome."""
    out = []
    for prelude, body in _css_blocks(_strip_css_comments(css)):
        low = prelude.lower()
        if not prelude or low.startswith(("@charset", "@namespace", "@page",
                                          "@import")):
            continue
        if low.startswith(("@font-face", "@keyframes", "@-webkit-keyframes",
                           "@-moz-keyframes")):
            out.append(f"{prelude}{{{body}}}")
        elif low.startswith(("@media", "@supports")):
            out.append(f"{prelude}{{{_scope_css(body)}}}")
        elif prelude.startswith("@"):
            continue
        else:
            sel = _prefix_selectors(prelude)
            if sel:
                out.append(f"{sel}{{{body}}}")
    return "\n".join(out)


def _rewrite_css_urls(css: str, base: str, resolve, key: str) -> str:
    def repl(match):
        raw = match.group(1).strip().strip("\"'")
        if not raw or raw.startswith(("data:", "http://", "https://", "#")):
            return match.group(0)
        name = resolve(_norm(base, raw))
        if not name:
            return "url()"
        return ("url(\"/api/reader/asset?key=" + urllib.parse.quote(key)
                + "&p=" + urllib.parse.quote(name) + "\")")

    return re.sub(r"(?is)url\(\s*([^)]+?)\s*\)", repl, css)


class _Clean(HTMLParser):
    """Turn one EPUB document into safely displayable HTML.

    Links between documents become #c<N>, images carry their archive path in
    data-epub (the page turns it into an asset URL), and everything that could
    run code or fetch from the network is dropped.
    """

    def __init__(self, base: str, link_map: dict, resolve):
        super().__init__(convert_charrefs=True)
        self.base = base
        self.link_map = link_map
        self.resolve = resolve
        self.out: list[str] = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        # A Calibre cover is an SVG <image>; treat it as a normal picture.
        if tag == "image":
            tag = "img"
        if tag in DROP_CONTENT:
            if tag not in VOID_TAGS:
                self.skip += 1
            return
        if self.skip or tag not in ALLOWED_TAGS:
            return
        a = {k.lower(): (v or "") for k, v in attrs}
        parts = [tag]
        for key in ("id", "title", "lang", "dir"):
            if a.get(key):
                parts.append(f'{key}="{html.escape(a[key])}"')
        if a.get("class") and re.fullmatch(r"[A-Za-z0-9 _-]{1,200}", a["class"]):
            parts.append(f'class="{html.escape(a["class"])}"')
        inline = _clean_style(a.get("style") or "")
        if inline:
            parts.append(f'style="{html.escape(inline)}"')
        if tag == "a":
            self._link(parts, a)
        elif tag == "img":
            rel = _norm(self.base, a.get("src") or a.get("xlink:href") or
                        a.get("href") or "")
            name = self.resolve(rel) if rel else None
            if not name:
                name = self.resolve(_norm(self.base, a.get("data-src") or "")) \
                    if a.get("data-src") else None
            if not name:
                return
            parts.append(f'data-epub="{html.escape(name)}"')
            if a.get("alt"):
                parts.append(f'alt="{html.escape(a["alt"])}"')
            if a.get("width", "").isdigit():
                parts.append(f'width="{a["width"]}"')
            if a.get("height", "").isdigit():
                parts.append(f'height="{a["height"]}"')
        elif tag in ("td", "th"):
            for key in ("colspan", "rowspan"):
                if a.get(key, "").isdigit():
                    parts.append(f'{key}="{a[key]}"')
        self.out.append("<" + " ".join(parts) + ">")

    def _link(self, parts, a):
        href = (a.get("href") or "").strip()
        if not href:
            return
        # Keep the EPUB footnote mark so the reader can open the note in a
        # small popup instead of a full chapter sheet.
        kind = (a.get("epub:type") or a.get("role") or "").lower()
        if "noteref" in kind:
            parts.append('data-noteref="1"')
        if href.startswith("#"):
            parts.append(f'href="{html.escape(href)}"')
            return
        doc, _, frag = href.partition("#")
        target = self.link_map.get(_norm(self.base, doc)) if doc else None
        if target:
            parts.append(f'href="#c{target}"')
            if frag:
                parts.append(f'data-frag="{html.escape(frag)}"')
        elif re.match(r"^(?:https?|mailto|tel):", href, re.I):
            parts.append(f'href="{html.escape(href)}" target="_blank" '
                         'rel="noopener noreferrer"')
        # anything else (javascript:, file:, relative files we cannot show) is
        # left as plain text

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag in DROP_CONTENT:
            if self.skip and tag not in VOID_TAGS:
                self.skip -= 1
            return
        if self.skip or tag not in ALLOWED_TAGS or tag in VOID_TAGS:
            return
        self.out.append(f"</{tag}>")

    def handle_data(self, data):
        if not self.skip and data:
            self.out.append(html.escape(data, quote=False))


def _decode_doc(raw: bytes) -> str:
    """EPUB documents are meant to be UTF-8, but older ones are cp1252."""
    if raw[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return raw.decode("utf-16", "replace")
    match = re.search(rb"encoding\s*=\s*[\"']([A-Za-z0-9._-]+)[\"']", raw[:400])
    encodings = [match.group(1).decode("ascii", "ignore")] if match else []
    encodings += ["utf-8", "cp1252"]
    for enc in encodings:
        try:
            return raw.decode(enc)
        except (UnicodeDecodeError, LookupError):
            continue
    return raw.decode("utf-8", "replace")


def _prune_toc(nodes: list[dict]) -> list[dict]:
    """Drop empty entries, tidy labels, and keep the book's own order."""
    out = []
    for node in nodes:
        kids = _prune_toc(node.get("children") or [])
        label = re.sub(r"\s+", " ", node.get("label") or "").strip()
        if not label and not kids:
            continue
        out.append({"label": label, "n": node.get("n"),
                   "frag": node.get("frag"), "children": kids})
    return out


class _NavToc(HTMLParser):
    """An EPUB 3 nav document read into nested ``[{label, n, children}]``."""

    def __init__(self, base: str, chapter_map: dict, only_toc: bool = True):
        super().__init__(convert_charrefs=True)
        self.base = base
        self.chapter_map = chapter_map
        self.only_toc = only_toc
        self.root: list[dict] = []
        self.lists: list[list[dict]] = [self.root]
        self.items: list[dict] = []
        self.navs: list[bool] = []
        self.node: dict | None = None
        self.capture = ""
        self.buf: list[str] = []

    def _inside(self) -> bool:
        return all(self.navs) if self.navs else not self.only_toc

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "nav":
            kind = (a.get("epub:type") or a.get("type") or "").lower()
            role = (a.get("role") or "").lower()
            self.navs.append("toc" in kind or role == "doc-toc" or not self.only_toc)
            return
        if not self._inside():
            return
        if tag in ("ol", "ul"):
            parent = self.items[-1] if self.items else None
            self.lists.append(parent["children"] if parent else self.root)
        elif tag == "li":
            node = {"label": "", "n": None, "children": []}
            self.lists[-1].append(node)
            self.items.append(node)
            self.node = node
        elif tag == "a" and self.node is not None:
            href = a.get("href") or ""
            n = self.chapter_map.get(_norm(self.base, href))
            if n and not self.node["n"]:
                self.node["n"] = n
            if "#" in href:
                frag = href.split("#", 1)[1]
                if frag and not self.node.get("frag"):
                    self.node["frag"] = frag
            self.capture, self.buf = "a", []
        elif tag == "span" and self.node is not None:
            self.capture, self.buf = "span", []

    def handle_endtag(self, tag):
        if tag == "nav":
            if self.navs:
                self.navs.pop()
        elif tag in ("a", "span") and self.capture == tag:
            label = re.sub(r"\s+", " ", "".join(self.buf)).strip()
            if label and self.node is not None and not self.node["label"]:
                self.node["label"] = label
            self.capture = ""
        elif tag == "li":
            if self.items:
                self.items.pop()
            self.node = self.items[-1] if self.items else None
        elif tag in ("ol", "ul"):
            if len(self.lists) > 1:
                self.lists.pop()

    def handle_data(self, data):
        if self.capture:
            self.buf.append(data)


class _NcxToc(HTMLParser):
    """An NCX navMap read into the same nested shape."""

    def __init__(self, base: str, chapter_map: dict):
        super().__init__(convert_charrefs=True)
        self.base = base
        self.chapter_map = chapter_map
        self.root: list[dict] = []
        self.stack: list[dict] = []
        self.capture = False
        self.buf: list[str] = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "navpoint":
            node = {"label": "", "n": None, "children": []}
            (self.stack[-1]["children"] if self.stack else self.root).append(node)
            self.stack.append(node)
        elif tag == "text" and self.stack:
            self.capture = True
            self.buf = []
        elif tag == "content" and self.stack:
            src = a.get("src") or ""
            n = self.chapter_map.get(_norm(self.base, src))
            if n and not self.stack[-1]["n"]:
                self.stack[-1]["n"] = n
            if "#" in src:
                frag = src.split("#", 1)[1]
                if frag and not self.stack[-1].get("frag"):
                    self.stack[-1]["frag"] = frag

    def handle_endtag(self, tag):
        if tag == "navpoint":
            if self.stack:
                self.stack.pop()
        elif tag == "text" and self.capture:
            self.capture = False
            label = re.sub(r"\s+", " ", "".join(self.buf)).strip()
            if label and self.stack and not self.stack[-1]["label"]:
                self.stack[-1]["label"] = label

    def handle_data(self, data):
        if self.capture:
            self.buf.append(data)


class EpubBook:
    """One EPUB (or a MOBI/AZW3 Calibre already converted for us)."""

    native = False

    def close(self) -> None:
        """Let go of the file. On Windows an open zip keeps the EPUB locked, and
        Calibre refuses to replace a book another process still has open."""
        try:
            self.zip.close()
        except Exception:
            pass

    def __init__(self, path: Path, label: str = "EPUB"):
        self.path = path
        self.fmt = label
        self.zip = zipfile.ZipFile(path)
        self.names = set(self.zip.namelist())
        self.lower = {n.lower(): n for n in self.names}
        self.opf_path = self._find_opf()
        self.opf_dir = posixpath.dirname(self.opf_path)
        self.title, self.authors = self._read_meta()
        self.manifest = self._read_manifest()
        self.spine = self._read_spine()
        self._chapter_map = {href: i + 1 for i, href in enumerate(self.spine)}
        # The book's own contents, nested as the book nests them. Empty only
        # when it has neither a nav document nor an NCX, and the reader then
        # lists the spine files themselves.
        self.toc = self._read_toc()
        self.titles = self._titles_from_toc(self.toc)
        self.chapters = []
        for i, href in enumerate(self.spine):
            n = i + 1
            title = self.titles.get(n) or _guess_title(self.zip, href) or f"Chapter {n}"
            # Uncompressed size of the chapter file, read from the zip index and
            # so free: the reader weights each chapter by it to show how far
            # through the whole book you are, rather than counting chapters
            # as if a title page and a 40-page chapter were the same length.
            try:
                size = self.zip.getinfo(href).file_size
            except KeyError:
                size = 0
            self.chapters.append({"n": n, "title": title[:200], "chars": size})
        self._css_cache = ""
        self._css_key = ""
        self._chapter_css: dict[int, str] = {}
        self._body_classes: dict[int, str] = {}

    # -- package ---------------------------------------------------------
    def _find_opf(self) -> str:
        try:
            container = _decode_doc(self.zip.read("META-INF/container.xml"))
            m = re.search(r'full-path\s*=\s*"([^"]+)"', container)
            if m and m.group(1) in self.names:
                return m.group(1)
        except Exception:
            pass
        for name in self.names:
            if name.lower().endswith(".opf"):
                return name
        raise Unsupported("this EPUB has no package document")

    def _read_meta(self) -> tuple[str, list[str]]:
        """Title and author as the book itself declares them."""
        try:
            text = _decode_doc(self.zip.read(self.opf_path))
        except KeyError:
            return "", []

        def grab(tag: str) -> list[str]:
            found = re.findall(rf"(?is)<(?:\w+:)?{tag}\b[^>]*>(.*?)</(?:\w+:)?{tag}>", text)
            out = []
            for raw in found:
                value = html.unescape(re.sub(r"<[^>]+>", " ", raw))
                value = re.sub(r"\s+", " ", value).strip()
                if value:
                    out.append(value[:300])
            return out

        titles = grab("title")
        return (titles[0] if titles else ""), grab("creator")[:5]

    def _read_manifest(self) -> dict:
        raw = self.zip.read(self.opf_path)
        text = _decode_doc(raw)
        items = {}
        for m in re.finditer(r"<(?:\w+:)?item\b([^>]*)>", text, re.I):
            attrs = dict(re.findall(r'([\w:-]+)\s*=\s*"([^"]*)"', m.group(1)))
            href = attrs.get("href")
            if not href:
                continue
            items[attrs.get("id", "")] = {
                "href": _norm(self.opf_dir, href),
                "type": (attrs.get("media-type") or "").lower(),
                "props": (attrs.get("properties") or "").lower(),
            }
        return items

    def _read_spine(self) -> list[str]:
        text = _decode_doc(self.zip.read(self.opf_path))
        spine = []
        for m in re.finditer(r"<(?:\w+:)?itemref\b([^>]*)>", text, re.I):
            attrs = dict(re.findall(r'([\w:-]+)\s*=\s*"([^"]*)"', m.group(1)))
            item = self.manifest.get(attrs.get("idref", ""))
            if not item:
                continue
            if item["type"] and item["type"] not in XHTML_TYPES:
                continue
            if item["href"] in self.names:
                spine.append(item["href"])
        if not spine:
            raise Unsupported("this EPUB has no readable chapters")
        return spine

    # -- table of contents ----------------------------------------------
    def _read_toc(self) -> list[dict]:
        """The book's own contents, nested: ``[{label, n, children}]``.

        The nav document comes first, then the NCX. Nothing is invented: the
        tree is empty only when the book has neither of them, and the reader
        then shows the spine files instead of a made-up structure.
        """
        nav = self._nav_document()
        if nav:
            tree = self._toc_from_nav(nav)
            if tree:
                return tree
        ncx = next((it for it in self.manifest.values()
                    if it["type"] == "application/x-dtbncx+xml"), None)
        if ncx and ncx["href"] in self.names:
            return self._toc_from_ncx(ncx["href"])
        return []

    def _titles_from_toc(self, tree: list[dict]) -> dict[int, str]:
        """The first label the book gives each reading unit, in contents order."""
        out: dict[int, str] = {}

        def walk(items):
            for it in items:
                n = it.get("n")
                label = (it.get("label") or "").strip()
                if n and label and n not in out:
                    out[n] = label
                walk(it.get("children") or [])

        walk(tree)
        return out

    def _nav_document(self) -> str:
        """The EPUB 3 navigation document, even if the package forgets to flag it."""
        for item in self.manifest.values():
            if "nav" in item["props"].split() and item["href"] in self.names:
                return item["href"]
        # Some books ship nav.xhtml without properties="nav" (or put the toc in
        # toc.xhtml). Those files are still the book's own contents, so read
        # them before any title is guessed.
        for item in self.manifest.values():
            href = item["href"]
            if href in self.names and posixpath.basename(href).lower() in (
                    "nav.xhtml", "nav.html", "toc.xhtml", "toc.html"):
                return href
        return ""

    def _toc_from_nav(self, path: str) -> list[dict]:
        try:
            text = _decode_doc(self.zip.read(path))
        except KeyError:
            return []
        # Landmarks and page lists also hold links; only the toc nav is the
        # contents, unless the document marks no nav at all.
        typed = re.search(r"(?is)<nav\b[^>]*(?:epub:type\s*=\s*[\"'][^\"']*toc"
                          r"|role\s*=\s*[\"']doc-toc)", text)
        parser = _NavToc(posixpath.dirname(path), self._chapter_map, bool(typed))
        try:
            parser.feed(text)
            parser.close()
        except Exception:
            pass
        return _prune_toc(parser.root)

    def _toc_from_ncx(self, path: str) -> list[dict]:
        try:
            text = _decode_doc(self.zip.read(path))
        except KeyError:
            return []
        parser = _NcxToc(posixpath.dirname(path), self._chapter_map)
        try:
            parser.feed(text)
            parser.close()
        except Exception:
            pass
        return _prune_toc(parser.root)

    # -- content ---------------------------------------------------------
    def resolve(self, rel: str) -> str | None:
        return self.lower.get((rel or "").lower())

    def chapter_html(self, n: int) -> str:
        if not 1 <= n <= len(self.spine):
            raise Unsupported("no such chapter")
        href = self.spine[n - 1]
        try:
            raw = _decode_doc(self.zip.read(href))
        except (KeyError, UnicodeDecodeError):
            raise Unsupported("this chapter could not be read")
        cleaner = _Clean(posixpath.dirname(href), self._chapter_map, self.resolve)
        try:
            cleaner.feed(raw)
            cleaner.close()
        except Exception as exc:  # malformed markup is common; keep what we got
            print(f"reader: cleaned {href} with warnings ({exc})")
        body = "".join(cleaner.out).strip()
        return body or "<p><em>(this chapter is empty)</em></p>"

    def asset(self, rel: str):
        name = self.resolve(rel)
        if not name:
            return None, None
        try:
            data = self.zip.read(name)
        except KeyError:
            return None, None
        ctype = mimetypes.guess_type(name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/xhtml+xml",):
            ctype = "application/octet-stream"
        return data, ctype

    # -- the book's own stylesheet ---------------------------------------
    def stylesheet(self, key: str) -> str:
        """Every CSS file in the package, scoped to the reading column."""
        if self._css_cache and self._css_key == key:
            return self._css_cache
        parts, seen = [], set()
        for item in self.manifest.values():
            if item["type"] != "text/css" or item["href"] not in self.names:
                continue
            parts.append(self._css_doc(item["href"], key, 0, seen))
        css = _scope_css("\n".join(p for p in parts if p))
        self._css_cache, self._css_key = css[:1_500_000], key
        return self._css_cache

    def _css_doc(self, href: str, key: str, depth: int, seen: set) -> str:
        if href in seen or depth > 3 or href not in self.names:
            return ""
        seen.add(href)
        try:
            raw = _decode_doc(self.zip.read(href))
        except KeyError:
            return ""
        base = posixpath.dirname(href)

        def take(match):
            target = _norm(base, match.group(1))
            return self._css_doc(target, key, depth + 1, seen) if target else ""

        raw = re.sub(r'(?is)@import\s+(?:url\()?\s*["\']?([^"\')\s;]+)["\']?\s*\)?\s*;',
                     take, raw)
        return _rewrite_css_urls(raw, base, self.resolve, key)

    def chapter_css(self, n: int, key: str) -> str:
        """<style> blocks that ship inside the chapter document itself."""
        if not 1 <= n <= len(self.spine):
            return ""
        if n in self._chapter_css:
            return self._chapter_css[n]
        href = self.spine[n - 1]
        try:
            raw = _decode_doc(self.zip.read(href))
        except KeyError:
            raw = ""
        blocks = re.findall(r"(?is)<style\b[^>]*>(.*?)</style>", raw)
        css = ""
        if blocks:
            css = _scope_css(_rewrite_css_urls(
                "\n".join(blocks), posixpath.dirname(href), self.resolve, key))
        self._chapter_css[n] = css[:400_000]
        return self._chapter_css[n]

    def body_class(self, n: int) -> str:
        """The chapter body's own classes, so book rules like body.calibre apply."""
        if not 1 <= n <= len(self.spine):
            return ""
        if n in self._body_classes:
            return self._body_classes[n]
        try:
            raw = _decode_doc(self.zip.read(self.spine[n - 1]))
        except KeyError:
            raw = ""
        match = re.search(r"(?is)<body\b[^>]*\bclass\s*=\s*[\"']([^\"']+)[\"']", raw)
        tokens = []
        if match:
            tokens = [t for t in re.split(r"\s+", match.group(1))
                      if re.fullmatch(r"[A-Za-z0-9_-]{1,40}", t)]
        self._body_classes[n] = " ".join(tokens)[:200]
        return self._body_classes[n]

    def specifies_font(self) -> bool:
        """Whether the book's own CSS or markup declares a font-family."""
        for item in self.manifest.values():
            if item.get("type") != "text/css" or item.get("href") not in self.names:
                continue
            try:
                raw = _decode_doc(self.zip.read(item["href"]))
            except KeyError:
                continue
            if re.search(r"font-family", raw, re.I):
                return True
        for href in self.spine:
            try:
                raw = _decode_doc(self.zip.read(href))
            except KeyError:
                continue
            if re.search(r"font-family", raw, re.I):
                return True
        return False


def _guess_title(zf: zipfile.ZipFile, href: str) -> str:
    try:
        raw = _decode_doc(zf.read(href))
    except KeyError:
        return ""
    m = re.search(r"<(h[1-3])\b[^>]*>(.*?)</\1>", raw, re.I | re.S)
    if not m:
        m = re.search(r"<title[^>]*>(.*?)</title>", raw, re.I | re.S)
    if not m:
        return ""
    text = html.unescape(re.sub(r"<[^>]+>", " ", m.group(m.lastindex)))
    return re.sub(r"\s+", " ", text).strip()[:200]


# --------------------------------------------------------------------------
# MOBI / AZW3
# --------------------------------------------------------------------------

def find_ebook_convert() -> str:
    env = os.environ.get("CALIBRE_EBOOK_CONVERT", "")
    if env and Path(env).is_file():
        return env
    found = shutil.which("ebook-convert")
    if found:
        return found
    if sys.platform == "darwin":
        for app in (Path("/Applications/calibre.app/Contents/MacOS/ebook-convert"),
                    Path.home() / "Applications" / "calibre.app" / "Contents" / "MacOS" / "ebook-convert",
                    Path("/opt/homebrew/bin/ebook-convert"),
                    Path("/usr/local/bin/ebook-convert")):
            if app.is_file():
                return str(app)
        return ""
    roots = [os.environ.get(v) for v in ("ProgramFiles", "ProgramW6432", "ProgramFiles(x86)")]
    roots += ["C:/Program Files", "C:/Program Files (x86)"]
    for base in roots:
        if not base:
            continue
        exe = Path(base) / "Calibre2" / "ebook-convert.exe"
        if exe.is_file():
            return str(exe)
    return ""


def _prune_cache(keep: int = 16) -> None:
    try:
        files = sorted(CACHE_DIR.glob("*.epub"), key=lambda p: p.stat().st_mtime, reverse=True)
    except OSError:
        return
    for stale in files[keep:]:
        try:
            stale.unlink()
        except OSError:
            pass


def convert_to_epub(src: Path) -> Path:
    """Unpack a MOBI/AZW3 into an EPUB with Calibre's own converter (cached)."""
    exe = find_ebook_convert()
    if not exe:
        raise Unsupported("MOBI/AZW3 needs Calibre's ebook-convert; install Calibre "
                          "or convert this book to EPUB")
    try:
        st = src.stat()
    except OSError:
        raise Unsupported("the book file is missing")
    CACHE_DIR.mkdir(exist_ok=True)
    tag = re.sub(r"[^A-Za-z0-9]+", "-", src.stem)[:40]
    out = CACHE_DIR / f"{tag}-{st.st_size}-{int(st.st_mtime)}.epub"
    if out.is_file() and out.stat().st_size > 0:
        return out
    part = out.with_name(out.name[:-5] + ".part.epub")
    flags = 0x08000000 if os.name == "nt" else 0  # CREATE_NO_WINDOW
    try:
        proc = subprocess.run([exe, str(src), str(part)], capture_output=True,
                              timeout=300, creationflags=flags)
    except subprocess.TimeoutExpired:
        raise Unsupported("Calibre took too long to convert this book")
    except OSError as exc:
        raise Unsupported(f"could not run Calibre's converter: {exc}")
    if proc.returncode != 0 or not part.is_file() or part.stat().st_size == 0:
        try:
            part.unlink()
        except OSError:
            pass
        tail = (proc.stderr or proc.stdout or b"").decode("utf-8", "replace").strip()
        tail = tail.splitlines()[-1][:200] if tail else "no details"
        raise Unsupported(f"Calibre could not convert this {src.suffix[1:].upper()} ({tail})")
    os.replace(part, out)
    _prune_cache()
    return out


def _palmdoc_decompress(buf: bytes) -> bytes:
    out = bytearray()
    i, n = 0, len(buf)
    while i < n:
        c = buf[i]
        i += 1
        if c == 0 or 8 < c < 0x80:
            out.append(c)
        elif c <= 8:
            out += buf[i:i + c]
            i += c
        elif c >= 0xC0:
            out.append(0x20)
            out.append(c ^ 0x80)
        else:
            if i >= n:
                break
            c = (c << 8) | buf[i]
            i += 1
            dist = (c >> 3) & 0x7FF
            length = (c & 0x07) + 3
            start = len(out) - dist
            # dist 0 appears in the trailing bytes of some MOBI text records;
            # it would point one past the end of the output.
            if dist <= 0 or start < 0:
                continue
            for k in range(length):
                out.append(out[start + k])
    return bytes(out)


def mobi_text(path: Path) -> str:
    data = path.read_bytes()
    if len(data) < 200:
        raise Unsupported("this MOBI file is too short to read")
    count = int.from_bytes(data[76:78], "big")
    # Each 8-byte record entry starts with a 4-byte offset (then attributes,
    # a 3-byte unique id), which is why reading 8 bytes looks like garbage.
    offsets = [int.from_bytes(data[78 + i * 8:82 + i * 8], "big") for i in range(count)]
    offsets.append(len(data))
    if count < 2:
        raise Unsupported("this MOBI file has no text records")
    head = data[offsets[0]:offsets[1]]
    if len(head) < 16:
        raise Unsupported("this MOBI header is damaged")
    compression = int.from_bytes(head[0:2], "big")
    text_len = int.from_bytes(head[4:8], "big")
    text_recs = int.from_bytes(head[8:10], "big") or (count - 1)
    if compression == 17480:
        raise Unsupported("this is a KF8 (AZW3) book with HUFF/CDIC compression")
    if compression not in (1, 2):
        raise Unsupported("unknown MOBI compression")
    chunks = []
    for i in range(1, min(text_recs, count - 1) + 1):
        raw = data[offsets[i]:offsets[i + 1]]
        chunks.append(_palmdoc_decompress(raw) if compression == 2 else raw)
    blob = b"".join(chunks)[:text_len]
    for enc in ("utf-8", "cp1252"):
        try:
            return blob.decode(enc)
        except UnicodeDecodeError:
            continue
    return blob.decode("utf-8", "replace")


class MobiBook:
    """Plain MOBI7 text, split into parts at page breaks."""

    native = False

    def __init__(self, path: Path):
        self.path = path
        self.fmt = "MOBI"
        raw = mobi_text(path)
        parts = re.split(r"(?i)<mbp:pagebreak[^>]*/?>", raw)
        parts = [p for p in parts if len(re.sub(r"<[^>]+>", "", p).strip()) > 40]
        if not parts:
            raise Unsupported("this MOBI has no readable text")
        self._pages = []
        for part in parts:
            cleaner = _Clean("", {}, lambda rel: None)
            cleaner.feed(part)
            cleaner.close()
            body = "".join(cleaner.out).strip()
            self._pages.append(body or "<p></p>")
        self.chapters = [{"n": i + 1, "title": f"Part {i + 1}",
                           "chars": len(self._pages[i])}
                         for i in range(len(self._pages))]

    def chapter_html(self, n: int) -> str:
        if not 1 <= n <= len(self._pages):
            raise Unsupported("no such chapter")
        return self._pages[n - 1]

    def asset(self, rel: str):
        return None, None

    def stylesheet(self, key: str) -> str:
        return ""

    def chapter_css(self, n: int, key: str) -> str:
        return ""

    def body_class(self, n: int) -> str:
        return ""

    def specifies_font(self) -> bool:
        return False


# --------------------------------------------------------------------------
# PDF
# --------------------------------------------------------------------------

_PDF_TOKEN = re.compile(
    rb"\((?:\\.|[^\\()])*\)"            # (literal string)
    rb"|<[0-9A-Fa-f\s]+>"               # <hex string>
    rb"|\[|\]"                          # array / closing
    rb"|/[^\s/\[\]<>()]+"               # name
    rb"|-?\d+(?:\.\d+)?"                # number
    rb"|[A-Za-z'\"*]+",                 # operator
    re.S,
)


def _pdf_unescape_bytes(raw: bytes) -> bytes:
    out = bytearray()
    i, n = 0, len(raw)
    while i < n:
        c = raw[i]
        if c != 0x5C:  # backslash
            out.append(c)
            i += 1
            continue
        i += 1
        if i >= n:
            break
        c = raw[i]
        i += 1
        simple = {0x6E: 10, 0x72: 13, 0x74: 9, 0x62: 8, 0x66: 12}
        if c in simple:
            out.append(simple[c])
        elif 0x30 <= c <= 0x37:
            digits = bytes([c])
            while i < n and len(digits) < 3 and 0x30 <= raw[i] <= 0x37:
                digits += bytes([raw[i]])
                i += 1
            out.append(int(digits, 8) & 0xFF)
        elif c in (0x0A, 0x0D):
            continue
        else:
            out.append(c)
    return bytes(out)


def _pdf_unescape(raw: bytes) -> str:
    return _pdf_unescape_bytes(raw).decode("latin-1")


def _pdf_hex(raw: bytes) -> str:
    digits = re.sub(rb"[^0-9A-Fa-f]", b"", raw)
    if len(digits) % 2:
        digits += b"0"
    try:
        blob = bytes.fromhex(digits.decode("ascii"))
    except ValueError:
        return ""
    if blob[:2] == b"\xfe\xff":
        return blob[2:].decode("utf-16-be", "replace")
    if blob and blob.count(0) > len(blob) // 3:
        return blob.decode("utf-16-be", "replace")
    return blob.decode("latin-1")


def _pdf_hex_bytes(raw: bytes) -> bytes:
    digits = re.sub(rb"[^0-9A-Fa-f]", b"", raw)
    if len(digits) % 2:
        digits += b"0"
    try:
        return bytes.fromhex(digits.decode("ascii"))
    except ValueError:
        return b""


def _utf16_be(digits: str) -> str:
    blob = _pdf_hex_bytes(digits.encode("ascii"))
    if not blob:
        return ""
    if len(blob) % 2:
        blob = b"\x00" + blob
    return blob.decode("utf-16-be", "replace")


def _parse_tounicode(content: bytes) -> tuple[dict, int] | None:
    """<code, unicode> pairs from a ToUnicode CMap, and the code width."""
    text = content.decode("latin-1", "replace")
    table: dict[int, str] = {}
    width = 0
    space = re.search(r"begincodespacerange(.*?)endcodespacerange", text, re.S)
    if space:
        first = re.search(r"<([0-9A-Fa-f]+)>", space.group(1))
        if first:
            width = max(1, len(first.group(1)) // 2)
    for block in re.findall(r"beginbfchar(.*?)endbfchar", text, re.S):
        for src, dst in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
            table[int(src, 16)] = _utf16_be(dst)
    for block in re.findall(r"beginbfrange(.*?)endbfrange", text, re.S):
        for lo, hi, dst in re.findall(
                r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
            start, end = int(lo, 16), min(int(hi, 16), int(lo, 16) + 4096)
            base = int(dst, 16)
            size = len(dst) // 2
            for k in range(start, end + 1):
                code = base + (k - start)
                blob = code.to_bytes(max(1, size), "big")
                table[k] = blob.decode("utf-16-be", "replace") if size > 1 else chr(code)
        for lo, hi, arr in re.findall(
                r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[(.*?)\]", block, re.S):
            start = int(lo, 16)
            for i, dst in enumerate(re.findall(r"<([0-9A-Fa-f]+)>", arr)):
                table[start + i] = _utf16_be(dst)
    if not table:
        return None
    if not width:
        width = 2 if max(table) > 255 else 1
    return table, width


def _cmap_decode(raw: bytes, entry) -> str | None:
    """Decode string bytes through a font's ToUnicode map, or None without one."""
    if not entry:
        return None
    table, width = entry
    width = max(1, width or 1)
    out = []
    for i in range(0, len(raw) - width + 1, width):
        code = int.from_bytes(raw[i:i + width], "big")
        ch = table.get(code)
        if ch is None:
            ch = chr(code) if 32 <= code < 0x3000 else ""
        out.append(ch)
    return "".join(out)


def _join_glyphs(line: str) -> str:
    """Undo per-glyph positioning: "T a b l e" -> "Table".

    These PDFs put every character in its own text run, so single spaces sit
    between letters while real word gaps come out as double spaces.
    """
    parts = line.split(" ")
    if len(parts) < 6:
        return line
    singles = sum(1 for p in parts if len(p) == 1)
    if singles / len(parts) < 0.6:
        return line
    out = ""
    for part in parts:
        if not part:
            if out and not out.endswith(" "):
                out += " "
        else:
            out += part
    return out.strip()


_PDF_IDENT = (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)

# How much reflowed text one chapter carries: a PDF page is a page of paper,
# not a chapter, so the pages are stitched into chapters of readable length.
PDF_CHAPTER_CHARS = 24000


def _pdf_mul(m, n):
    """Matrix product m x n, for PDF's [a b c d e f] text matrices."""
    a, b, c, d, e, f = m
    a2, b2, c2, d2, e2, f2 = n
    return (a * a2 + b * c2, a * b2 + b * d2,
            c * a2 + d * c2, c * b2 + d * d2,
            e * a2 + f * c2 + e2, e * b2 + f * d2 + f2)


def _pdf_punctuation(text: str) -> str:
    """Windows-1252 bytes in the 0x80-0x9f range are quotes and dashes.

    Fonts that use their own encoding leave these control characters in the
    text; a reader turns them into the punctuation they stand for, because a
    bare \\x93 is not a quote and some pages cannot be written at all.
    """
    if not re.search(r"[\x80-\x9f]", text):
        return text

    def fix(m):
        ch = bytes([ord(m.group())]).decode("cp1252", "replace")
        return ch if ch.isprintable() and ch != "\ufffd" else "\u2019"

    return re.sub(r"[\x80-\x9f]", fix, text)


def _pdf_runs(content: bytes, cmaps: dict | None = None) -> list[dict]:
    """Every shown string with the page position it starts at.

    The old extractor only knew how far apart two pieces of text were, which is
    enough to guess a line break but not enough to rebuild a paragraph. Reflow
    needs the position itself: that is what tells a line break from a space, a
    paragraph from a second column, and a running head from body text. The
    positions come from the text matrix the content stream already carries.
    """
    if b"BT" not in content:
        return []
    cmaps = cmaps or {}
    runs: list[dict] = []
    cur: list[str] = []
    start: tuple[float, float] | None = None
    in_array = False
    gap = False
    font = ""
    cmap = None
    size = 10.0
    lead = 0.0
    nums: list[float] = []
    tm = _PDF_IDENT
    tlm = _PDF_IDENT

    def flush():
        nonlocal cur, start
        if cur and start is not None:
            # Spaces are kept as they were shown: a word gap inside a
            # glyph-by-glyph PDF arrives as two, and _join_glyphs needs that.
            text = re.sub(r"\s+", " ", "".join(cur))
            text = _pdf_punctuation(text)
            if text.strip():
                runs.append({"x": start[0], "y": start[1],
                             "size": size, "text": text})
        cur = []
        start = None

    def show(decoded: str):
        nonlocal start, gap
        if start is None:
            start = (tm[4], tm[5])
        if gap and cur:
            cur.append(" ")
        gap = False
        cur.append(decoded)

    for m in _PDF_TOKEN.finditer(content):
        tok = m.group(0)
        if tok.startswith(b"("):
            raw = tok[1:-1]
            decoded = _cmap_decode(_pdf_unescape_bytes(raw), cmap)
            show(decoded if decoded is not None else _pdf_unescape(raw))
        elif tok.startswith(b"<"):
            raw = tok[1:-1]
            decoded = _cmap_decode(_pdf_hex_bytes(raw), cmap)
            show(decoded if decoded is not None else _pdf_hex(raw))
        elif tok == b"[":
            in_array = True
        elif tok == b"]":
            in_array = False
        elif tok.startswith(b"/"):
            font = tok[1:].decode("latin-1")
        elif tok[:1].isdigit() or tok[:1] in (b"-", b"."):
            try:
                nums.append(float(tok))
            except ValueError:
                pass
            if len(nums) > 8:
                nums.pop(0)
            if in_array and nums and nums[-1] < -120:
                gap = True
        else:
            op = tok.decode("latin-1")
            if op == "Tf":
                cmap = cmaps.get(font)
                if nums:
                    size = abs(nums[-1]) or 10.0
            elif op == "TL" and nums:
                lead = nums[-1]
            elif op in ("Td", "TD") and len(nums) >= 2:
                tx, ty = nums[-2], nums[-1]
                if op == "TD":
                    lead = -ty
                flush()
                tlm = _pdf_mul((1.0, 0.0, 0.0, 1.0, tx, ty), tlm)
                tm = tlm
            elif op == "Tm" and len(nums) >= 6:
                flush()
                tlm = tm = tuple(nums[-6:])
            elif op in ("T*", "'", '"'):
                # Up to here the shown string belongs to the previous line.
                flush()
                tlm = _pdf_mul((1.0, 0.0, 0.0, 1.0, 0.0, -lead), tlm)
                tm = tlm
            elif op == "BT":
                flush()
                tm = tlm = _PDF_IDENT
            elif op in ("ET", "Tj", "TJ"):
                flush()
            nums.clear()
    flush()
    return runs


def _pdf_objects(data: bytes) -> dict[int, bytes]:
    """Object number -> everything between `obj` and `endobj`."""
    objs: dict[int, bytes] = {}
    for m in re.finditer(rb"(\d+)\s+0\s+obj\b", data):
        end = data.find(b"endobj", m.end())
        if end > m.end():
            objs[int(m.group(1))] = data[m.end():end]
    return objs


def _pdf_body_stream(body: bytes) -> bytes | None:
    """The decoded stream of an object body, or None when it has none."""
    tag = body.find(b"stream")
    if tag < 0:
        return None
    start = tag + len(b"stream")
    if body[start:start + 2] == b"\r\n":
        start += 2
    elif body[start:start + 1] in (b"\n", b"\r"):
        start += 1
    end = body.find(b"endstream", start)
    raw = body[start:end] if end >= 0 else body[start:]
    head = body[:tag]
    if b"FlateDecode" in head:
        try:
            raw = zlib.decompress(raw.rstrip(b"\r\n"))
        except zlib.error:
            try:
                raw = zlib.decompressobj().decompress(raw)
            except zlib.error:
                return None
    return raw


def _pdf_dict_at(text: bytes, pos: int) -> bytes:
    """The body of the next <<...>> dictionary, counting nested ones."""
    start = text.find(b"<<", pos)
    if start < 0:
        return b""
    depth, i = 0, start
    while i < len(text) - 1:
        pair = text[i:i + 2]
        if pair == b"<<":
            depth += 1
            i += 2
            continue
        if pair == b">>":
            depth -= 1
            i += 2
            if depth == 0:
                return text[start + 2:i - 2]
            continue
        i += 1
    return text[start + 2:]


def _pdf_font_maps_by_stream(data: bytes, objs: dict[int, bytes] | None = None) -> dict:
    """Content stream number -> {resource font name: ToUnicode map}.

    Font names are page-local, so the fonts a page names are read from its own
    /Resources dictionary instead of guessing across the document.
    """
    objs = objs if objs is not None else _pdf_objects(data)
    cache: dict[int, tuple | None] = {}

    def cmap_for(num: int):
        if num not in cache:
            cache[num] = _parse_tounicode(_pdf_body_stream(objs.get(num, b"")) or b"")
        return cache[num]

    def fonts_in(resources: bytes) -> dict:
        found = {}
        at = resources.find(b"/Font")
        block = _pdf_dict_at(resources, at) if at >= 0 else b""
        if not block:
            return found
        for name, target in re.findall(rb"/([A-Za-z0-9_.+-]+)\s+(\d+)\s+0\s+R", block):
            font = objs.get(int(target), b"")
            ref = re.search(rb"/ToUnicode\s+(\d+)\s+0\s+R", font)
            if not ref:
                continue
            cmap = cmap_for(int(ref.group(1)))
            if cmap:
                found[name.decode("latin-1")] = cmap
        return found

    maps: dict[int, dict] = {}
    for body in objs.values():
        if not re.search(rb"/Type\s*/Page\b(?!/s)", body):
            continue
        at = body.find(b"/Resources")
        res_body = _pdf_dict_at(body, at) if at >= 0 else b""
        indirect = re.search(rb"/Resources\s+(\d+)\s+0\s+R", body)
        if indirect:
            res_body = objs.get(int(indirect.group(1)), b"")
        fonts = fonts_in(res_body)
        if not fonts:
            continue
        refs = re.findall(rb"/Contents\s*(?:\[\s*)?(\d+)\s+0\s+R", body)
        for num in refs:
            maps.setdefault(int(num), fonts)
    return maps


def _pdf_pages(data: bytes, limit: int = 2000) -> list[list[dict]]:
    """Each page's text as positioned runs, in content-stream order."""
    objs = _pdf_objects(data)
    by_stream = _pdf_font_maps_by_stream(data, objs)
    pages: list[list[dict]] = []
    for num, body in objs.items():
        head = body[:body.find(b"stream")] if b"stream" in body else body
        if re.search(rb"/Subtype\s*/Image|/Type\s*/Font|/FontFile|/Type\s*/ObjStm|/Type\s*/XRef",
                     head):
            continue
        raw = _pdf_body_stream(body)
        if not raw:
            continue
        runs = _pdf_runs(raw, by_stream.get(num))
        if len("".join(r["text"] for r in runs).strip()) >= 20:
            pages.append(runs)
        if len(pages) >= limit:
            break
    return pages


def _pdf_lines(runs: list[dict]) -> list[dict]:
    """Runs grouped into lines by their baseline, then read left to right."""
    runs = sorted(runs, key=lambda r: (-r["y"], r["x"]))
    lines: list[dict] = []
    for run in runs:
        last = lines[-1] if lines else None
        if last and abs(last["y"] - run["y"]) <= max(
                1.2, 0.4 * max(run["size"], last["size"])):
            last["runs"].append(run)
        else:
            lines.append({"y": run["y"], "size": run["size"],
                          "runs": [run]})
    for line in lines:
        line["runs"].sort(key=lambda r: r["x"])
        text = ""
        right: float | None = None
        for run in line["runs"]:
            # Each run carries its own size: big print sets one word larger
            # than the next, so a gap compared against a neighbour's size
            # says the wrong thing about the space.
            if right is not None and run["x"] - right > max(
                    1.2, min(2.0, 0.22 * run["size"])):
                text += " "
            text += run["text"]
            # 0.42 of an em is under a font's average letter width, so the
            # estimate leaves the word gap showing ("rather sizable" rather
            # than "rathersizable") instead of eating it.
            right = run["x"] + len(run["text"]) * run["size"] * 0.42
        line["text"] = re.sub(r"\s+", " ", _join_glyphs(text.strip())).strip()
        line["x0"] = line["runs"][0]["x"]
        line["x1"] = max(r["x"] + len(r["text"]) * r["size"] * 0.42
                         for r in line["runs"])
    return lines


def _pdf_body_size(pages: list[list[dict]]) -> float:
    """The size most of the text is set in, which is what a heading stands out of."""
    counts: dict[float, int] = {}
    for page in pages:
        for run in page:
            key = round(run["size"], 1)
            counts[key] = counts.get(key, 0) + len(run["text"])
    return max(counts, key=counts.get) if counts else 10.0


def _pdf_columns(runs: list[dict]) -> list[list[dict]]:
    """Split a page's runs into columns by the empty band between them.

    Columns share baselines, so this has to happen before lines are grouped:
    grouping first would read across the gutter and interleave the two columns.
    A gap only counts as a gutter when both sides carry most of a column.
    """
    if not runs:
        return [runs]
    ordered = sorted(runs, key=lambda r: r["x"])
    width = max(r["x"] + len(r["text"]) * r["size"] * 0.5 for r in ordered)
    groups: list[list[dict]] = []
    end = 0.0
    for run in ordered:
        run_end = run["x"] + len(run["text"]) * run["size"] * 0.5
        if groups and run["x"] <= end + width * 0.05:
            groups[-1].append(run)
            end = max(end, run_end)
        else:
            groups.append([run])
            end = run_end
    if len(groups) == 2:
        weights = [sum(len(r["text"]) for r in g) for g in groups]
        if min(weights) > 80:
            return groups
    return [runs]


def _pdf_furniture(pages: list[list[dict]]) -> set[str]:
    """Running heads and feet: short lines at a page edge that repeat."""
    counts: dict[str, int] = {}
    for lines in pages:
        if not lines:
            continue
        top = max(l["y"] for l in lines)
        foot = min(l["y"] for l in lines)
        span = max(1.0, top - foot)
        for line in lines:
            if not (line["y"] > top - span * 0.08
                    or line["y"] < foot + span * 0.08):
                continue
            key = re.sub(r"\d+", "#", line["text"].strip().lower())
            if key:
                counts[key] = counts.get(key, 0) + 1
    return {key for key, n in counts.items() if n >= 3}


def _pdf_is_furniture(line: dict, furniture: set[str]) -> bool:
    text = line["text"].strip()
    if not text:
        return True
    if re.fullmatch(r"[ivxlcdm]{1,7}|\d{1,4}|[-\u2013\u2014\u00b7\u2022]\s*\d{1,4}"
                    r"|\d{1,4}\s*[-\u2013\u2014\u00b7\u2022]", text, re.I):
        return True
    return re.sub(r"\d+", "#", text.lower()) in furniture


def _looks_readable(text: str) -> bool:
    """PDFs with custom font encodings decode to mojibake; do not show that."""
    if not text:
        return False
    good = sum(1 for ch in text
               if ch.isalnum() or ch in " \n\t.,;:'\"!?()[]-/&%$#@+=*_<>")
    if good / len(text) < 0.85:
        return False
    # Fonts with shifted encodings extract as strings of single letters
    # ("7 D E O H R I"), which passes the character check but is unreadable.
    words = re.findall(r"[A-Za-z]+", text)
    if len(words) >= 30:
        singles = sum(1 for w in words if len(w) == 1)
        if singles / len(words) > 0.35:
            return False
    # Letter-shifted encodings keep the alphabet but lose English: real prose
    # of this length always contains one of these groups.
    letters = re.sub(r"[^a-z]", "", text.lower())
    if len(letters) >= 200 and not re.search(
            r"the|and|ing|ion|ent|tha|for|ere|ate|his|her", letters):
        return False
    return True


def _pdf_reflow(lines: list[dict], body: float) -> list[dict]:
    """Lines into paragraphs, settling hyphenated line ends on the way.

    A line ends its paragraph when it stops short of the measure, when the next
    line is indented, or when the gap between them is wider than the leading.
    A line ending in a hyphen joins the next one without it, as a reflow engine
    does, because that hyphen was only ever a line break.

    There is no heading markup: the text layer of a real book sets a size per
    glyph, so a heading does not stand out by size (Munger's book runs 10.5 to
    17 on one page of body text), and guessing marks body lines as headings.
    """
    lines = [l for l in lines if l["text"].strip()]
    if not lines:
        return []
    typical = max((l["x1"] - l["x0"] for l in lines), default=0.0)
    steps = sorted(a["y"] - b["y"] for a, b in zip(lines, lines[1:])
                   if a["y"] - b["y"] > 0)
    step = steps[len(steps) // 2] if steps else body * 1.4

    # The book's own alignment, read from where each line sits: a centred line
    # is short and stands in from both edges by the same amount. The test is a
    # share of the measure, not a font size, because the same page is scanned
    # at any scale (one Christie page runs 48 pt body on 1746 pt of measure)
    # and a body-size tolerance would only hold at one of them. A first-line
    # indent sits in from the left only, and a justified line reaches both
    # edges, so neither can pass.
    lefts = min(l["x0"] for l in lines)
    rights = max(l["x1"] for l in lines)
    measure = rights - lefts
    inset = measure * 0.06
    slack = measure * 0.06

    def line_align(line: dict) -> str:
        width = line["x1"] - line["x0"]
        if measure <= 0 or width > measure * 0.75:
            return ""
        gap_l = line["x0"] - lefts
        gap_r = rights - line["x1"]
        if gap_l >= inset and gap_r >= inset and abs(gap_l - gap_r) <= slack:
            return "center"
        return ""

    paras: list[dict] = []
    cur: dict | None = None
    for i, line in enumerate(lines):
        text = line["text"].strip()
        align = line_align(line)
        joined = False
        if cur is not None and i:
            prev = lines[i - 1]
            gap = prev["y"] - line["y"]
            short = (prev["x1"] - prev["x0"]) < typical * 0.78
            indented = line["x0"] > prev["x0"] + line["size"] * 0.6
            if not short and not indented and gap <= step * 1.6:
                if (cur["text"].endswith("-") and len(cur["text"]) > 2
                        and text[:1].islower()):
                    cur["text"] = cur["text"][:-1] + text
                else:
                    cur["text"] += " " + text
                joined = True
                # One line that does not share the paragraph's alignment
                # (the centred title above body text) settles it to none.
                if cur["align"] != align:
                    cur["align"] = ""
        if not joined:
            if cur is not None:
                cut = lines[i - 1]
                cur["full"] = (cut["x1"] - cut["x0"]) >= typical * 0.78
            cur = {"text": text, "full": False, "align": align}
            paras.append(cur)
    if cur is not None:
        cut = lines[-1]
        cur["full"] = (cut["x1"] - cut["x0"]) >= typical * 0.78
    return paras


def _pdf_para_html(para: dict) -> str:
    """A paragraph as HTML, keeping the alignment the book set it in."""
    style = ' style="text-align:center"' if para.get("align") == "center" else ""
    return f"<p{style}>{html.escape(para['text'])}</p>"


class PdfBook:
    def __init__(self, path: Path):
        self.path = path
        self.fmt = "PDF"
        self.native = False
        self._pages: list[str] = []
        try:
            page_runs = _pdf_pages(path.read_bytes())
        except OSError:
            page_runs = []
        texts = ["\n".join(r["text"] for r in runs) for runs in page_runs]
        readable = [t for t in texts if _looks_readable(t) and len(t.strip()) >= 40]
        enough = (len(readable) >= max(2, int(len(texts) * 0.6))
                  and sum(len(t) for t in readable) >= 400)
        if enough:
            lines_by_page = [_pdf_lines(runs) for runs in page_runs]
            furniture = _pdf_furniture(lines_by_page)
            body = _pdf_body_size(page_runs)
            chapters: list[dict] = []
            cur = {"parts": [], "chars": 0, "from": 1, "to": 0}
            pending: dict | None = None

            def close_chapter():
                nonlocal cur
                if cur["parts"]:
                    title = (f"Page {cur['from']}" if cur["to"] <= cur["from"]
                             else f"Pages {cur['from']}\u2013{cur['to']}")
                    chapters.append({"html": "".join(cur["parts"]),
                                     "title": title, "chars": cur["chars"]})
                last = max(cur["to"], cur["from"])
                cur = {"parts": [], "chars": 0, "from": last + 1, "to": last}

            for i in range(len(page_runs)):
                page_no = i + 1
                if not _looks_readable(texts[i]):
                    if pending:
                        cur["parts"].append(_pdf_para_html(pending))
                        cur["chars"] += len(pending["text"])
                        pending = None
                    cur["parts"].append(f"<p><em>Page {page_no} could not be "
                                        f"read as text.</em></p>")
                    cur["to"] = page_no
                    continue
                paras = []
                for column in _pdf_columns(page_runs[i]):
                    kept = [l for l in _pdf_lines(column)
                            if not _pdf_is_furniture(l, furniture)]
                    paras.extend(_pdf_reflow(kept, body))
                if pending and paras:
                    first = paras[0]
                    if pending["text"].endswith("-") and first["text"][:1].islower():
                        merged = pending["text"][:-1] + first["text"]
                    else:
                        merged = pending["text"] + " " + first["text"]
                    paras[0] = {"text": merged, "full": first.get("full", False),
                                "align": first.get("align", "")}
                    pending = None
                elif pending:
                    paras.append(pending)
                    pending = None
                # A paragraph cut by the page break carries on to the next
                # page: it ended on a full line with nothing to close it.
                if (paras and paras[-1].get("full")
                        and not re.search(r"[.?!:;\"')\\]]$", paras[-1]["text"])):
                    pending = paras.pop()
                if not cur["parts"] and not cur["to"]:
                    cur["from"] = page_no
                cur["to"] = page_no
                for para in paras:
                    piece = _pdf_para_html(para)
                    if cur["parts"] and cur["chars"] + len(piece) > PDF_CHAPTER_CHARS:
                        close_chapter()
                        cur["from"] = page_no
                    cur["parts"].append(piece)
                    cur["chars"] += len(piece)
            if pending:
                cur["parts"].append(_pdf_para_html(pending))
                cur["chars"] += len(pending["text"])
            close_chapter()
            self._pages = [c["html"] for c in chapters] or ["<p></p>"]
            self.chapters = [{"n": i + 1, "title": c["title"], "chars": c["chars"]}
                             for i, c in enumerate(chapters)]
        else:
            self.native = True
            self.chapters = []

    def chapter_html(self, n: int) -> str:
        if not 1 <= n <= len(self._pages):
            raise Unsupported("no such page")
        return self._pages[n - 1]

    def asset(self, rel: str):
        return None, None

    def stylesheet(self, key: str) -> str:
        return ""

    def chapter_css(self, n: int, key: str) -> str:
        return ""

    def body_class(self, n: int) -> str:
        return ""

    def specifies_font(self) -> bool:
        return False


# --------------------------------------------------------------------------
# opening a book (with a small cache) and describing it
# --------------------------------------------------------------------------

KEEP_BOOKS = 3


def _shut(book) -> None:
    """Close a parsed book if it holds anything open (EPUB holds its zip)."""
    close = getattr(book, "close", None)
    if callable(close):
        try:
            close()
        except Exception:
            pass


def _same_file(path) -> str:
    return os.path.normcase(os.path.abspath(str(path)))


def forget_book(path) -> int:
    """Release every parsed copy of a book file and close it.

    Called when the reader page goes away: the file must be free again so
    Calibre can edit or replace it.
    """
    want = _same_file(path)
    with _BOOKS_LOCK:
        keys = [k for k in _BOOKS if _same_file(k[0]) == want]
        gone = [_BOOKS.pop(k) for k in keys]
    for _, book in gone:
        _shut(book)
    return len(gone)


def open_book(fmt: str, path: Path):
    try:
        st = path.stat()
    except OSError:
        raise Unsupported("the book file is missing")
    stamp = (st.st_size, st.st_mtime_ns)
    key = (str(path), fmt)
    stale = None
    with _BOOKS_LOCK:
        hit = _BOOKS.get(key)
        if hit and hit[0] == stamp:
            return hit[1]
        if hit:
            stale = _BOOKS.pop(key)[1]
    if stale is not None:
        _shut(stale)
    if fmt == "EPUB":
        book = EpubBook(path, "EPUB")
    elif fmt == "PDF":
        book = PdfBook(path)
    elif fmt in ("AZW3", "MOBI"):
        try:
            book = EpubBook(convert_to_epub(path), fmt)
        except Unsupported:
            if fmt == "MOBI":
                book = MobiBook(path)
            else:
                raise
    else:
        raise Unsupported(f"{fmt} is not a reading format")
    dropped = []
    with _BOOKS_LOCK:
        # Keep the book being read open, and only a couple besides, so a file is
        # not held for the life of the server.
        while len(_BOOKS) >= KEEP_BOOKS:
            dropped.append(_BOOKS.pop(next(iter(_BOOKS)))[1])
        _BOOKS[key] = (stamp, book)
    for old in dropped:
        _shut(old)
    return book


# --------------------------------------------------------------------------
# books from outside the library
# --------------------------------------------------------------------------

UPLOAD_DIR = CACHE_DIR / "uploads"
EXTERNAL_SUFFIXES = (".epub", ".mobi", ".azw3", ".pdf")


def external_key(path) -> str:
    """A stable key that carries the file's path (external books are not in a library)."""
    raw = base64.urlsafe_b64encode(str(Path(path)).encode("utf-8")).decode("ascii")
    return "ext:" + raw.rstrip("=")


def external_path(key: str):
    if not str(key).startswith("ext:"):
        return None
    raw = str(key)[4:]
    try:
        path = Path(base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)).decode("utf-8"))
    except Exception:
        return None
    if path.suffix.lower() not in EXTERNAL_SUFFIXES or not path.is_file():
        return None
    return path


def external_target(key: str) -> dict | None:
    """Title, author and format of a book opened from this computer."""
    path = external_path(key)
    if not path:
        return None
    fmt = path.suffix[1:].upper()
    title, authors = path.stem, []
    if fmt == "EPUB":
        try:
            book = open_book("EPUB", path)
            title = book.title or title
            authors = book.authors or []
        except Unsupported:
            pass
    return {"title": title, "authors": authors, "library": "This computer",
            "fmt": fmt, "path": path, "formats": [fmt],
            "paths": {fmt: path}, "readable": [fmt]}


def imports_summary() -> dict:
    """The uploaded copies: books opened from this computer by upload.

    Books opened by path are read where they live and never copied, so this
    is only the reader's own cache of files handed to it.
    """
    count = size = 0
    if UPLOAD_DIR.exists():
        for item in UPLOAD_DIR.iterdir():
            if not item.is_file() or item.suffix.lower() not in EXTERNAL_SUFFIXES:
                continue
            count += 1
            try:
                size += item.stat().st_size
            except OSError:
                pass
    return {"files": count, "bytes": size}


def clear_imports() -> dict:
    """Delete the uploaded copies, releasing any copy the reader holds open.

    The originals on this computer are never touched: a path book has no
    copy here at all, and an upload is a duplicate the reader made.
    """
    place = str(UPLOAD_DIR)
    with _BOOKS_LOCK:
        keys = [k for k in _BOOKS if str(k[0]).startswith(place)]
        dropped = [_BOOKS.pop(k)[1] for k in keys]
    for book in dropped:
        _shut(book)
    count = freed = 0
    if UPLOAD_DIR.exists():
        for item in UPLOAD_DIR.iterdir():
            if not item.is_file():
                continue
            try:
                size = item.stat().st_size
                item.unlink()
            except OSError:
                continue
            count += 1
            freed += size
    return {"files": count, "bytes": freed}


def manifest(book, key: str, meta: dict) -> dict:
    return {
        "key": key,
        "title": meta.get("title") or "",
        "authors": meta.get("authors") or [],
        "library": meta.get("library") or "",
        "format": book.fmt,
        "native": bool(getattr(book, "native", False)),
        "file_url": f"/api/reader/file?key={urllib.parse.quote(key)}",
        "cover_url": ("" if key.startswith("ext:")
                    else f"/cover/{urllib.parse.quote(key)}"),
        "chapters": book.chapters,
        "toc": getattr(book, "toc", []) or [],
        "state": book_state(key),
        "formats": meta.get("formats") or [],
        "style_url": f"/api/reader/style?key={urllib.parse.quote(key)}",
        "has_fonts": bool(getattr(book, "specifies_font", lambda: False)()),
    }
