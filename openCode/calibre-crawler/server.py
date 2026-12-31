#!/usr/bin/env python3
"""
Calibre Crawler - a fast, faceted search front-end for Calibre libraries.

Standard library only. It reads each library's metadata.db in read-only mode
(so it never touches your books) and launches Calibre's own viewer / editor for
the book you pick.

    python server.py
    python server.py --library "D:\\myEbooks\\Fiction" --open

Libraries come from Calibre's own settings (its default library plus every
library in its library switcher), then from config.json ("libraries", plus a
scan of "roots", default D:\\myEbooks). The UI can search one library at a
time or all of them at once.
"""

from __future__ import annotations

import argparse
import datetime as dt
import glob
import hashlib
import csv
import html as html_mod
import io
import json
import base64
import os
import re
import secrets
import shutil
import socket
import sqlite3
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import webbrowser
import zipfile
from html.parser import HTMLParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import reader as book_reader
import moon_import
import tts_reader

HERE = Path(__file__).resolve().parent
USER_DIR = HERE / "user"
THEME_IMAGE_DIR = USER_DIR / "theme-images"
HTTPS_DIR = USER_DIR / "https"
CONFIG_PATH = HERE / "config.json"
SEARCHES_PATH = HERE / "searches.json"
UNREAD_PATH = HERE / "unread.json"
STATUS_PATH = HERE / "status.json"
SHELVES_PATH = HERE / "shelves.json"
# The last state each page was left in, per user (this folder is one user's).
UI_STATE_PATH = HERE / "user" / "ui-state.json"
# Windows-only: makes a bind to a port somebody else holds fail instead of
# silently sharing it (the second server then answered nothing at all).
_EXCLUSIVE_ADDR = getattr(socket, "SO_EXCLUSIVEADDRUSE", None)

DEFAULT_CONFIG = {
    "roots": ["D:\\myEbooks"],
    "libraries": [],
    "active": "*",
    "viewer": "",
    "editor": "",
    "pdf_viewer": "calibre",
    "comic_viewer": "calibre",
    "epub_reader": "calibre",
    "epub_editor": "calibre",
    "viewer_paths": {},
    "sigil_path": "",
    "port": 8765,
}

SKIP_DIRS = {
    "node_modules", ".git", "AppData", "Windows", "Program Files",
    "Program Files (x86)", "ProgramData", "$Recycle.Bin",
    "System Volume Information", "__pycache__", "venv", ".venv", ".cache",
}

# Where a library in the registry came from. Discovery tries them in this order,
# so a library Calibre still lists is reported as Calibre's, not as a leftover.
# config.json may remember how a library was first found, but never "calibre":
# that answer is only ever decided live, from Calibre's own settings.
STORED_SOURCES = ("config", "scan", "manual")


# --------------------------------------------------------------------------
# configuration and the library registry
# --------------------------------------------------------------------------

import unicodedata as _ud

def _normalize(s: str, case_sensitive: bool) -> str:
    if case_sensitive:
        return s
    # drop accents, lowercase; keep punctuation/spaces? For contains calibre ignores them only when not case-sensitive.
    s = s.lower()
    s = _ud.normalize("NFD", s)
    s = "".join(c for c in s if not _ud.combining(c))
    return s

def _count_matches(text: str, q: str, mode: str, case_sensitive: bool) -> int:
    if mode == "regex":
        flags = 0 if case_sensitive else re.IGNORECASE
        try:
            return len(re.findall(q, text, flags))
        except re.error:
            return 0
    if case_sensitive:
        if mode == "contains":
            return text.count(q)
        if mode == "words":
            return len(re.findall(r"(?<![\w])" + re.escape(q) + r"(?![\w])", text))
        if mode == "nearby":
            parts = q.split()
            dist = 60
            words = parts
            if len(parts) > 1 and parts[-1].isdigit():
                dist = int(parts[-1]); words = parts[:-1]
            if len(words) < 2:
                return text.count(q)
            # count clusters: approximate by counting occurrences of first word that have others nearby
            cnt = 0
            for m in re.finditer(re.escape(words[0]), text, 0 if case_sensitive else re.IGNORECASE):
                window = text[max(0, m.start()-dist):m.start()+dist+len(words[0])]
                if all(re.search(re.escape(w), window, 0 if case_sensitive else re.IGNORECASE) for w in words[1:]):
                    cnt += 1
            return cnt
        return text.count(q)
    # non-case-sensitive: calibre ignores punctuation/accents/spaces
    def norm_with_map(s):
        out = []
        mp = []
        for i, c in enumerate(s):
            if c.isspace(): continue
            if not c.isalnum(): continue
            cc = _normalize(c, False)
            for ch in cc:
                if ch.isalnum():
                    out.append(ch)
                    mp.append(i)
        return "".join(out), mp
    nq, _ = norm_with_map(q)
    if not nq:
        return 0
    if mode == "contains":
        nt, _ = norm_with_map(text)
        return nt.count(nq)
    if mode == "words":
        nt, mp = norm_with_map(text)
        cnt = 0
        i = 0
        while True:
            j = nt.find(nq, i)
            if j == -1: break
            # original boundary check
            start_orig = mp[j]
            end_orig = mp[j + len(nq) - 1]
            before_ok = (start_orig == 0) or (not text[start_orig-1].isalnum())
            after_ok = (end_orig == len(text)-1) or (not text[end_orig+1].isalnum())
            if before_ok and after_ok:
                cnt += 1
            i = j + 1
        return cnt
    if mode == "nearby":
        words = q.split()
        dist = 60
        if len(words) > 1 and words[-1].isdigit():
            dist = int(words[-1]); words = words[:-1]
        if len(words) < 2:
            return norm_with_map(text)[0].count(norm_with_map(q)[0])
        # approximate
        nw = [norm_with_map(w)[0] for w in words]
        nt, _ = norm_with_map(text)
        cnt = 0
        i = 0
        first = nw[0]
        while True:
            j = nt.find(first, i)
            if j == -1: break
            # map normalized index back? approximate window in normalized space
            window = nt[max(0, j-dist):j+dist+len(first)]
            if all(w in window for w in nw[1:]):
                cnt += 1
            i = j + 1
        return cnt
    return 0

def _first_match_index(text: str, q: str, mode: str, case_sensitive: bool):
    if mode == "regex":
        flags = 0 if case_sensitive else re.IGNORECASE
        try:
            m = re.search(q, text, flags)
            return m.start() if m else None
        except re.error:
            return None
    if case_sensitive:
        idx = text.find(q)
        return idx if idx != -1 else None
    # non-case: normalized; find original index of first kept char of match
    def norm_indices(s):
        out = []
        mp = []
        for i, c in enumerate(s):
            if c.isspace(): continue
            if not c.isalnum(): continue
            cc = c.lower()
            import unicodedata as _u
            cc = _u.normalize("NFD", cc)
            cc = "".join(x for x in cc if not _u.combining(x))
            # keep only alnum
            for ch in cc:
                if ch.isalnum():
                    out.append(ch)
                    mp.append(i)
        return out, mp
    nt_list, mt = norm_indices(text)
    nt = "".join(nt_list)
    nq_list, _ = norm_indices(q)
    nq = "".join(nq_list)
    j = nt.find(nq)
    if j == -1:
        return None
    return mt[j] if j < len(mt) else None

def _norm_map(s: str) -> tuple[str, list[int]]:
    """Lowercase letters/digits of s, with each kept char's original index."""
    out: list[str] = []
    mp: list[int] = []
    for i, c in enumerate(s):
        if c.isspace() or not c.isalnum():
            continue
        cc = _normalize(c, False)
        for ch in cc:
            if ch.isalnum():
                out.append(ch)
                mp.append(i)
    return "".join(out), mp


def _match_ranges(text: str, q: str, mode: str,
                  case_sensitive: bool) -> list[tuple[int, int]]:
    """Character ranges for every occurrence of q in text."""
    q = q.strip()
    if not q:
        return []
    if mode == "regex":
        flags = 0 if case_sensitive else re.IGNORECASE
        try:
            return [(m.start(), m.end()) for m in re.finditer(q, text, flags)
                    if m.end() > m.start()]
        except re.error:
            return []
    if mode == "nearby":
        parts = q.split()
        dist = 60
        words = parts
        if len(parts) > 1 and parts[-1].isdigit():
            dist = int(parts[-1])
            words = parts[:-1]
        if len(words) < 2:
            return _match_ranges(text, q, "contains", case_sensitive)
        per_word = [_match_ranges(text, w, "words", case_sensitive)
                    for w in words]
        found: set[tuple[int, int]] = set()
        for first in per_word[0]:
            lo, hi = max(0, first[0] - dist), min(len(text), first[1] + dist)
            chosen: list[tuple[int, int]] = []
            for ranges in per_word:
                hits = [r for r in ranges if r[1] >= lo and r[0] <= hi]
                if not hits:
                    break
                chosen.extend(hits)
            else:
                found.update(chosen)
        return sorted(found)
    if case_sensitive:
        if mode == "contains":
            return [(m.start(), m.end())
                    for m in re.finditer(re.escape(q), text)]
        if mode == "words":
            return [(m.start(), m.end()) for m in re.finditer(
                r"(?<!\w)" + re.escape(q) + r"(?!\w)", text)]
        return [(m.start(), m.end())
                for m in re.finditer(re.escape(q), text)]
    nt, mp = _norm_map(text)
    nq, _ = _norm_map(q)
    if not nq:
        return []
    ranges: list[tuple[int, int]] = []
    pos = 0
    while True:
        i = nt.find(nq, pos)
        if i == -1:
            break
        start = mp[i]
        end = mp[i + len(nq) - 1] + 1
        if mode == "words":
            before_ok = start == 0 or not text[start - 1].isalnum()
            after_ok = end >= len(text) or not text[end].isalnum()
            if before_ok and after_ok:
                ranges.append((start, end))
        else:
            ranges.append((start, end))
        pos = i + 1
    return ranges


def _match_snippets(text: str, q: str, mode: str, case_sensitive: bool,
                    limit: int = 40) -> list[str]:
    """One preview around each occurrence, in reading order."""
    out: list[str] = []
    for start, end in _match_ranges(text, q, mode, case_sensitive):
        lo = max(0, start - 90)
        hi = min(len(text), end + 90)
        # Start and end on whole words, so a preview does not open mid-word.
        if lo > 0:
            space = text.rfind(" ", 0, lo)
            if space >= 0:
                lo = space + 1
        if hi < len(text):
            space = text.find(" ", hi)
            if space >= 0:
                hi = space
        snippet = text[lo:hi].strip()
        if snippet and snippet not in out:
            out.append(snippet)
        if len(out) >= limit:
            break
    return out


def load_config() -> dict:
    cfg = dict(DEFAULT_CONFIG)
    if CONFIG_PATH.is_file():
        try:
            cfg.update(json.loads(CONFIG_PATH.read_text(encoding="utf-8")))
        except Exception:
            pass
    # older single-library config
    legacy = cfg.pop("library", "")
    if legacy and is_library(legacy) and not cfg.get("libraries"):
        cfg["libraries"] = [{"path": legacy}]
    return cfg


def save_config(cfg: dict) -> None:
    merged = dict(cfg)
    # "source" rides along so a library found by the roots scan still says so
    # after it has been written into config.json; "calibre" is never stored.
    merged["libraries"] = []
    for lib in LIBRARIES:
        entry = {"path": lib["path"]}
        if lib.get("source") in STORED_SOURCES:
            entry["source"] = lib["source"]
        merged["libraries"].append(entry)
    try:
        CONFIG_PATH.write_text(json.dumps(merged, indent=2), encoding="utf-8")
    except Exception:
        pass


def load_searches() -> list[dict]:
    """Saved searches live in a small file beside the script: [{name, query, lib}]."""
    try:
        items = json.loads(SEARCHES_PATH.read_text(encoding="utf-8"))
        return [s for s in items if isinstance(s, dict) and s.get("name")]
    except Exception:
        return []


# Books the reader marked unread: only the keys are stored here, so Calibre's
# own resume data (and the whole library) is never written to.
UNREAD_CACHE: dict = {}
UNREAD_LOCK = threading.Lock()


def load_unread() -> set[str]:
    """{'a1b2c3:86', ...} — book keys marked unread, in this app only."""
    try:
        st = UNREAD_PATH.stat()
        stamp = (st.st_mtime_ns, st.st_size)
    except OSError:
        stamp = None
    if stamp is not None and UNREAD_CACHE.get("stamp") == stamp:
        return UNREAD_CACHE["keys"]
    keys: set[str] = set()
    try:
        data = json.loads(UNREAD_PATH.read_text(encoding="utf-8"))
        items = data.get("unread") if isinstance(data, dict) else data
        keys = {str(k) for k in (items or []) if isinstance(k, str)}
    except Exception:
        keys = set()
    UNREAD_CACHE["stamp"], UNREAD_CACHE["keys"] = stamp, keys
    return keys


def _write_unread(keys: set[str]) -> None:
    """Replace the unread file; callers hold UNREAD_LOCK."""
    UNREAD_PATH.write_text(json.dumps({"unread": sorted(keys)}, indent=2),
                           encoding="utf-8")
    UNREAD_CACHE.pop("stamp", None)


def set_unread(key: str, on: bool) -> bool:
    """Mark (or unmark) one book unread and return the new state."""
    with UNREAD_LOCK:
        keys = set(load_unread())
        if on:
            keys.add(key)
        else:
            keys.discard(key)
        _write_unread(keys)
    return on


def mark_all_unread(f: dict) -> int:
    """Mark every book in the current reading result set unread.

    The filters are the ones on screen, so the master button only ever touches
    what the list actually shows.
    """
    keys = set(load_unread())
    added = 0
    for lib in active_libraries():
        local = lib_filters(f, lib)
        if local is None:
            continue
        local = dict(local, reading=True, unread=[])
        try:
            con = connect(lib["path"])
        except sqlite3.OperationalError:
            continue
        try:
            where, params = build_where(local)
            rows = con.execute(f"SELECT b.id FROM books b WHERE {where}",
                               params).fetchall()
        finally:
            con.close()
        for r in rows:
            key = f"{lib['key']}:{r['id']}"
            if key not in keys:
                keys.add(key)
                added += 1
    if added:
        with UNREAD_LOCK:
            _write_unread(keys)
    return added


# Reading status (item 61): Reading, Complete or Abandoned per book, kept in
# status.json beside unread.json. Calibre's own data is never written to.
STATUS_LABELS = {"reading": "Reading", "complete": "Complete",
                 "abandoned": "Abandoned"}
STATUS_LOCK = threading.Lock()
STATUS_CACHE: dict = {}


def load_status() -> dict[str, str]:
    """{'a1b2c3:86': 'reading', ...} — the reader's status for each book."""
    try:
        st = STATUS_PATH.stat()
        stamp = (st.st_mtime_ns, st.st_size)
    except OSError:
        stamp = None
    if stamp is not None and STATUS_CACHE.get("stamp") == stamp:
        return STATUS_CACHE["map"]
    out: dict[str, str] = {}
    try:
        data = json.loads(STATUS_PATH.read_text(encoding="utf-8"))
        items = data.get("status") if isinstance(data, dict) else {}
        if isinstance(items, dict):
            out = {str(k): str(v) for k, v in items.items()
                   if isinstance(k, str) and str(v) in STATUS_LABELS}
    except Exception:
        out = {}
    STATUS_CACHE["stamp"], STATUS_CACHE["map"] = stamp, out
    return out


def set_status(key: str, status: str) -> str:
    """Set (or clear, with '') one book's reading status."""
    status = status if status in STATUS_LABELS else ""
    with STATUS_LOCK:
        items = dict(load_status())
        if status:
            items[key] = status
        else:
            items.pop(key, None)
        STATUS_PATH.write_text(
            json.dumps({"status": dict(sorted(items.items()))}, indent=2),
            encoding="utf-8")
        STATUS_CACHE.pop("stamp", None)
    return status


# Favourites and To be read: two more lists of book keys kept beside the
# library, written here and never in Calibre.
SHELF_LABELS = {"favorite": "Favorites", "tbr": "To be read", "read": "Read"}
SHELVES_LOCK = threading.Lock()
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _read_shelves_raw() -> dict:
    try:
        data = json.loads(SHELVES_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {}
    return data if isinstance(data, dict) else {}


def load_shelves() -> dict[str, list[str]]:
    """{'favorite': ['a1b2c3:86', ...], 'tbr': [...], 'read': [...]}, newest first."""
    data = _read_shelves_raw()
    out: dict[str, list[str]] = {name: [] for name in SHELF_LABELS}
    for name in out:
        items = data.get(name)
        if isinstance(items, list):
            out[name] = [str(k) for k in items if isinstance(k, str)]
    return out


def load_read_dates() -> dict[str, dict[str, str]]:
    """{'a1b2c3:86': {'start': 'YYYY-MM-DD', 'finish': 'YYYY-MM-DD'}}."""
    raw = _read_shelves_raw().get("readDates")
    out: dict[str, dict[str, str]] = {}
    if not isinstance(raw, dict):
        return out
    for key, value in raw.items():
        if not isinstance(key, str) or not isinstance(value, dict):
            continue
        item = {}
        for field in ("start", "finish"):
            val = str(value.get(field) or "").strip()
            if _DATE_RE.match(val):
                item[field] = val
        if item:
            out[key] = item
    return out


def _write_shelves(data: dict[str, list[str]],
                   dates: dict | None = None) -> None:
    """Replace the file atomically; callers hold SHELVES_LOCK."""
    payload = {name: data.get(name, []) for name in SHELF_LABELS}
    payload["readDates"] = (load_read_dates() if dates is None else dates)
    tmp = SHELVES_PATH.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    os.replace(tmp, SHELVES_PATH)


def _clean_date(value) -> str:
    val = str(value or "").strip()
    if not val:
        return ""
    if not _DATE_RE.match(val):
        raise ValueError("bad date")
    try:
        time.strptime(val, "%Y-%m-%d")
    except ValueError:
        raise ValueError("bad date")
    return val


def set_read_dates(key: str, start=None, finish=None) -> dict[str, str]:
    """Save the started/finished dates of one book on the Read shelf."""
    with SHELVES_LOCK:
        data = load_shelves()
        if key not in data["read"]:
            raise ValueError("not on the Read shelf")
        dates = load_read_dates()
        item = dates.get(key) or {}
        if start is not None:
            val = _clean_date(start)
            if val:
                item["start"] = val
            else:
                item.pop("start", None)
        if finish is not None:
            val = _clean_date(finish)
            if val:
                item["finish"] = val
            else:
                item.pop("finish", None)
        if item:
            dates[key] = item
        else:
            dates.pop(key, None)
        _write_shelves(data, dates)
    return dates.get(key) or {}


def set_shelf(key: str, shelf: str, on: bool) -> bool:
    """Add (or remove) one book in a shelf and return the new state."""
    if shelf not in SHELF_LABELS:
        raise ValueError(shelf)
    with SHELVES_LOCK:
        data = load_shelves()
        dates = load_read_dates()
        keys = [k for k in data[shelf] if k != key]
        if on:
            keys.insert(0, key)
        data[shelf] = keys
        if shelf == "read":
            if on:
                # Marked as read: it moves off To be read and gets today's
                # finish date until the reader picks another one.
                data["tbr"] = [k for k in data["tbr"] if k != key]
                item = dates.get(key) or {}
                if not item.get("finish"):
                    item["finish"] = time.strftime("%Y-%m-%d")
                dates[key] = item
            else:
                dates.pop(key, None)
        _write_shelves(data, dates)
    return on


def shelf_books() -> dict:
    """The shelves with whatever titles still resolve, for the library page."""
    data = load_shelves()
    dates = load_read_dates()
    meta = book_titles([k for keys in data.values() for k in keys])
    shelves = {}
    for name, keys in data.items():
        books = []
        for key in keys:
            title, authors = meta.get(key, ("", []))
            if not title:
                continue  # the book left every library; keep the key for later
            lib = parse_key(key)[0]
            book = {"key": key, "title": title, "authors": authors,
                    "libname": lib["name"] if lib else ""}
            if name == "read":
                item = dates.get(key) or {}
                book["start"] = item.get("start", "")
                book["finish"] = item.get("finish", "")
            books.append(book)
        shelves[name] = books
    return {"shelves": shelves, "labels": SHELF_LABELS,
            "readDates": dates,
            "counts": {n: len(b) for n, b in shelves.items()}}




def unread_ids(lib: dict) -> list[int]:
    """Book ids of one library the reader marked unread."""
    prefix = f"{lib['key']}:"
    out = []
    for key in load_unread():
        if key.startswith(prefix) and key[len(prefix):].isdigit():
            out.append(int(key[len(prefix):]))
    return out

def ext_book_dict(key: str) -> dict | None:
    """One book opened from this computer, in the same shape as a library row."""
    if not str(key).startswith("ext:"):
        return None
    meta = book_reader.external_target(key)
    if not meta:
        return None
    path = Path(meta["path"])
    try:
        size = path.stat().st_size
    except OSError:
        size = 0
    prog = next((p for p in book_reader.progress_books() if p["key"] == key), {})
    unread = key in load_unread()
    fmt = (meta.get("fmt") or "").upper()
    percent = round(float(prog.get("percent") or 0), 4)
    return {
        "key": key, "id": 0, "lib": "ext",
        "libname": meta.get("library") or "This computer",
        "title": meta.get("title") or path.stem,
        "sort": "", "author_sort": "",
        "authors": meta.get("authors") or [],
        "series": "", "series_index": None, "publisher": "", "tags": [],
        "languages": [], "pubdate": "", "added": "", "added_ts": "",
        "formats": [fmt] if fmt else list(meta.get("formats") or []),
        "path": str(path), "size": size, "rating": 0, "cover": False,
        "progress": 0.0 if unread else percent,
        "lastread": 0.0, "matches": [],
        "unread": unread, "status": load_status().get(key, ""),
        "files": ([{"format": fmt, "size": size, "exists": True}]
                  if fmt else []),
        "identifiers": {}, "description": "", "description_html": "",
        "data_files": [], "series_books": [],
        "chapter": prog.get("chapter") or 1,
        "total": prog.get("total") or 0,
        "finished": bool(prog.get("finished")),
    }


def books_by_keys(keys: list[str]) -> dict:
    """Full book rows for the given keys, for the shelves page's library view."""
    by_lib: dict[str, list[tuple[str, int]]] = {}
    ext_keys: list[str] = []
    for key in keys:
        if str(key).startswith("ext:"):
            ext_keys.append(str(key))
            continue
        lib, book_id = parse_key(str(key))
        if lib:
            by_lib.setdefault(lib["key"], []).append((str(key), book_id))
    out: list[dict] = []
    for lib_key, pairs in by_lib.items():
        lib = lib_by_key(lib_key)
        if not lib:
            continue
        ids = [p[1] for p in pairs]
        con = connect(lib["path"])
        try:
            marks = reading_state(con, ids, lib)
            unread = set(unread_ids(lib))
            statuses = load_status()
            rows = con.execute(
                f"SELECT {BOOK_COLUMNS} FROM books b WHERE b.id IN "
                f"({','.join('?' * len(ids))})", ids).fetchall()
            by_id = {r["id"]: r for r in rows}
            for key, bid in pairs:
                row = by_id.get(bid)
                if not row:
                    continue
                book = book_dict(row, lib)
                book["unread"] = bid in unread
                book["status"] = statuses.get(f"{lib['key']}:{bid}", "")
                book["progress"], book["lastread"] = (
                    (0.0, 0.0) if book["unread"]
                    else marks.get(bid, (0.0, 0.0)))
                out.append(book)
        except sqlite3.Error:
            continue
        finally:
            con.close()
    for key in ext_keys:
        book = ext_book_dict(key)
        if book:
            out.append(book)
    return {"books": out}


def is_library(path: str | os.PathLike) -> bool:
    return bool(path) and (Path(path) / "metadata.db").is_file()


def calibre_config_dir() -> Path | None:
    """Where Calibre keeps its own settings (CALIBRE_CONFIG_DIRECTORY wins)."""
    candidates = []
    env = os.environ.get("CALIBRE_CONFIG_DIRECTORY")
    if env:
        candidates.append(Path(env))
    if os.name == "nt":
        base = os.environ.get("APPDATA")
        if base:
            candidates.append(Path(base) / "calibre")
    elif sys.platform == "darwin":
        candidates.append(Path.home() / "Library" / "Preferences" / "calibre")
        candidates.append(Path.home() / ".config" / "calibre")
    else:
        candidates.append(Path.home() / ".config" / "calibre")
    for p in candidates:
        if p.is_dir():
            return p
    return None


def calibre_libraries() -> list[str]:
    """The library folders Calibre itself knows about.

    global.py.json -> library_path is the library Calibre currently opens;
    gui.json -> library_usage_stats holds every library in its switcher, so a
    library you moved or changed in Calibre is picked up without touching
    config.json.
    """
    cfg_dir = calibre_config_dir()
    if not cfg_dir:
        return []

    def read_json(name: str) -> dict:
        """Calibre's json settings are rewritten while it runs: never trust them."""
        try:
            data = json.loads((cfg_dir / name).read_text(encoding="utf-8"))
        except Exception:
            return {}
        return data if isinstance(data, dict) else {}

    # the library Calibre currently opens, then its switcher list by usage
    candidates = [read_json("global.py.json").get("library_path")]
    usage = read_json("gui.json").get("library_usage_stats")
    if isinstance(usage, dict):
        ranked = sorted(usage.items(),
                        key=lambda kv: -(kv[1] if isinstance(kv[1], (int, float)) else 0))
        candidates += [path for path, _count in ranked]

    found: list[str] = []
    seen: set[str] = set()
    for value in candidates:
        if not value:
            continue
        try:
            real = str(Path(str(value)).expanduser().resolve())
        except (OSError, RuntimeError, TypeError, ValueError):
            continue
        if real.lower() in seen or not is_library(real):
            continue  # a folder Calibre remembers but no longer holds a library
        seen.add(real.lower())
        found.append(real)
    return found


def lib_key(path: str) -> str:
    return hashlib.sha1(str(Path(path)).lower().encode("utf-8")).hexdigest()[:6]


def library_name(path: str) -> str:
    name = Path(path).name or str(path)
    return name


def scan_for_libraries(roots, max_depth: int = 3, budget: float = 8.0) -> list[str]:
    """Find library folders under roots. Never descends into a library."""
    found, seen, t0 = [], 0, time.time()
    for root in roots:
        if not root or not os.path.isdir(root):
            continue
        queue = [(Path(root), 0)]
        while queue:
            current, depth = queue.pop(0)
            seen += 1
            if seen > 40000 or time.time() - t0 > budget:
                return found
            try:
                with os.scandir(current) as it:
                    entries = list(it)
            except OSError:
                continue
            if any(e.is_file() and e.name == "metadata.db" for e in entries):
                found.append(str(current))
                continue  # a library: do not look inside it
            if depth >= max_depth:
                continue
            for e in entries:
                try:
                    if e.is_dir() and e.name not in SKIP_DIRS and not e.name.startswith("."):
                        queue.append((Path(e.path), depth + 1))
                except OSError:
                    continue
    return found


def resolve_libraries(cfg: dict) -> list[dict]:
    # Calibre's own settings first, then anything config.json remembers,
    # then a scan of the configured roots. The first source to claim a library
    # wins, which is why a library Calibre still lists never shows as stale.
    candidates: list[tuple[str, str]] = [(p, "calibre") for p in calibre_libraries()]
    for entry in cfg.get("libraries") or []:
        if isinstance(entry, dict):
            source = entry.get("source")
            candidates.append((entry["path"],
                               source if source in STORED_SOURCES else "config"))
        else:
            candidates.append((entry, "config"))
    candidates += [(p, "scan")
                   for p in scan_for_libraries([r for r in (cfg.get("roots") or []) if r])]

    libs: list[dict] = []
    seen: set[str] = set()
    for p, source in candidates:
        if not is_library(p):
            continue
        real = str(Path(p).resolve())
        if real.lower() in seen:
            continue
        seen.add(real.lower())
        libs.append({"path": real, "key": lib_key(real), "name": library_name(real),
                     "books": 0, "source": source})
    return libs


def counts_for(libs: list[dict], progress=None) -> None:
    """Book counts per library. A library Calibre is busy writing keeps its
    previous count instead of dropping to zero.

    `progress(done, total, lib)` is called after each library, so the launcher
    can print how far the count has come.
    """
    total = len(libs)
    for done, lib in enumerate(libs, 1):
        for _ in range(3):
            try:
                con = sqlite3.connect(f"file:{db_uri(lib['path'])}?mode=ro", uri=True,
                                      timeout=5)
                lib["books"] = con.execute("SELECT COUNT(*) FROM books").fetchone()[0]
                con.close()
                break
            except Exception:
                time.sleep(0.15)
        if progress:
            progress(done, total, lib)


def startup_banner() -> None:
    """A wordmark at the top of the console, before the slow part.

    The browser opens only after the libraries are found and counted, so on a
    slow disk the screen stays black for a long time and a reader can think
    the program has hung. This banner says what is happening, and counts_for
    prints one line per library under it.
    """
    print()
    print("  C A L I B R E   C R A W L E R")
    print("  " + "-" * 29)
    print("  Looking for your libraries...", flush=True)


def count_line(done: int, total: int, lib: dict) -> None:
    name = str(lib.get("name") or "")[:30]
    books = int(lib.get("books") or 0)
    print(f"  [{done}/{total}] {name:<30} {books:>7} books", flush=True)


def active_libraries() -> list[dict]:
    """Libraries to search right now, skipping any whose folder vanished."""
    live = [lib for lib in LIBRARIES if is_library(lib["path"])]
    if ACTIVE == "*":
        return live
    if isinstance(ACTIVE, list):
        if not ACTIVE:
            return []
        chosen = [lib for lib in live if lib["key"] in ACTIVE]
        return chosen
    chosen = [lib for lib in live if lib["key"] == ACTIVE]
    if chosen:
        return chosen
    return live


def prune_missing() -> None:
    """Forget libraries whose metadata.db is gone (e.g. moved in Calibre)."""
    global ACTIVE
    live = [lib for lib in LIBRARIES if is_library(lib["path"])]
    if len(live) == len(LIBRARIES):
        return
    LIBRARIES[:] = live  # one in-place write: threads never see a half list
    if ACTIVE == "*":
        return
    if isinstance(ACTIVE, list):
        if not ACTIVE:
            return  # keep an explicit empty selection
        ACTIVE = [k for k in ACTIVE if lib_by_key(k)]
        if not ACTIVE or set(ACTIVE) >= {lib["key"] for lib in live}:
            ACTIVE = "*"
    elif ACTIVE != "*" and not lib_by_key(ACTIVE):
        ACTIVE = "*"


def lib_by_key(key: str) -> dict | None:
    for lib in LIBRARIES:
        if lib["key"] == key:
            return lib
    return None


def db_uri(library: str) -> str:
    p = (Path(library) / "metadata.db").as_posix()
    return urllib.parse.quote(p, safe="/:")


# --------------------------------------------------------------------------
# launching calibre tools
# --------------------------------------------------------------------------

TOOL_NAMES = {
    "viewer": ["ebook-viewer", "zen-ebook-viewer-portable", "ebook-viewer-portable"],
    "editor": ["ebook-edit", "zen-ebook-edit-portable", "ebook-edit-portable"],
    "calibredb": ["calibredb"],
}


def _tool_dirs(library: str) -> list[Path]:
    dirs: list[Path] = []
    if os.name == "nt":
        dirs += [Path(os.environ[v]) for v in ("PROGRAMFILES", "PROGRAMFILES(X86)",
                                               "PROGRAMW6432") if os.environ.get(v)]
        dirs += [Path("C:/Program Files"), Path("C:/Program Files (x86)")]
    elif sys.platform == "darwin":
        dirs += [
            Path("/Applications/calibre.app/Contents/MacOS"),
            Path.home() / "Applications" / "calibre.app" / "Contents" / "MacOS",
            Path("/opt/homebrew/bin"),
            Path("/usr/local/bin"),
        ]
    # a portable install sitting next to (or above) the library
    here = Path(library or HERE)
    for parent in [here] + list(here.parents)[:4]:
        dirs += [parent, parent / "Calibre", parent / "Calibre2"]
    dirs.append(HERE)
    return dirs


def find_tool(kind: str, explicit: str | None, library: str) -> str:
    if explicit and Path(explicit).is_file():
        return str(Path(explicit))
    for name in TOOL_NAMES[kind]:
        found = shutil.which(name)
        if found:
            return found
    for name in TOOL_NAMES[kind]:
        for d in _tool_dirs(library):
            candidates = (
                (d / f"{name}.exe", d / "Calibre2" / f"{name}.exe")
                if os.name == "nt"
                else (d / name, d / f"{name}.exe")
            )
            for candidate in candidates:
                if candidate.is_file():
                    return str(candidate)
    return ""


PREFERRED_VIEW = ["EPUB", "AZW3", "MOBI", "KFX", "PDF", "CBZ", "CBR", "DJVU",
                  "ORIGINAL_EPUB"]
PREFERRED_EDIT = ["EPUB", "AZW3", "ORIGINAL_EPUB"]
READING_FORMATS = ("EPUB", "AZW3", "MOBI", "KFX")

PDF_VIEWERS = {
    "calibre": "Calibre viewer",
    "acrobat": "Adobe Acrobat",
    "pdf24": "PDF24",
    "sumatra": "SumatraPDF",
    "mupdf": "MuPDF",
    "okular": "Okular",
}

# Readers for the ebook files themselves. Okular's ebook backend reads EPUB
# (it has no Mobipocket/AZW3 support, so those stay with Calibre's viewer).
EPUB_READERS = {"calibre": "Calibre viewer", "okular": "Okular"}

# comics: Calibre's viewer reads CBZ/CBR; SumatraPDF and YACReader are the alternatives
COMIC_FORMATS = ("CBZ", "CBR")
COMIC_VIEWERS = {"calibre": "Calibre viewer", "sumatra": "SumatraPDF",
                 "yacreader": "YACReader", "okular": "Okular"}


def comic_viewer_key(cfg: dict) -> str:
    """The configured comic reader, or Calibre's viewer if that key is not ours."""
    key = str(cfg.get("comic_viewer") or "calibre")
    return key if key in COMIC_VIEWERS else "calibre"

# where third-party readers usually live (globs are relative to each root)
VIEWER_PATTERNS = {
    "acrobat": ["Adobe/*/Acrobat/Acrobat.exe", "Adobe/*/Acrobat/AcroRd32.exe",
                "Adobe/*/Reader/AcroRd32.exe", "Adobe/Acrobat DC/Acrobat/Acrobat.exe"],
    "pdf24": ["PDF24/pdf24-Reader.exe", "PDF24/pdf24.exe", "PDF24/pdf24-Creator.exe"],
    "sumatra": ["SumatraPDF/SumatraPDF.exe", "SumatraPDF/SumatraPDF-*.exe",
                "SumatraPDF/*/SumatraPDF.exe"],
    "mupdf": ["mupdf/mupdf.exe", "mupdf/mupdf-gl.exe"],
    "yacreader": ["YACReader/YACReader.exe", "YACReader */YACReader.exe",
                  "yacreader/YACReader.exe", "YACReader*.exe"],
    "sigil": ["Sigil/Sigil.exe", "Sigil */Sigil.exe", "sigil/Sigil.exe"],
    "okular": ["Okular/bin/okular.exe", "Okular/okular.exe",
               "KDE/bin/okular.exe", "KDE/okular.exe",
               "Okular */bin/okular.exe"],
}

PATH_NAMES = {
    "acrobat": ["AcroRd32", "Acrobat"],
    "pdf24": ["pdf24-Creator", "pdf24"],
    "sumatra": ["SumatraPDF"],
    "mupdf": ["mupdf"],
    "yacreader": ["YACReader", "YACReader.exe"],
    "sigil": ["Sigil"],
    "okular": ["okular", "okular.exe"],
}

VIEWER_CACHE: dict[str, str] = {}


def _viewer_roots() -> list[str]:
    roots: list[str] = []
    if os.name == "nt":
        for env in ("PROGRAMFILES", "PROGRAMFILES(X86)", "PROGRAMW6432",
                    "LOCALAPPDATA", "APPDATA"):
            if os.environ.get(env):
                roots.append(os.environ[env])
        local = os.environ.get("LOCALAPPDATA")
        if local:
            roots.append(os.path.join(local, "Programs"))
        roots += ["C:\\Program Files", "C:\\Program Files (x86)", str(HERE),
                  "C:\\", "D:\\", "E:\\"]
    elif sys.platform == "darwin":
        roots += ["/Applications", str(Path.home() / "Applications"), str(HERE)]
    else:
        roots += [str(HERE)]
    out = []
    for r in roots:
        if r and os.path.isdir(r) and r not in out:
            out.append(r)
    return out


MAC_APP_PATTERNS = {
    "acrobat": ["Adobe Acrobat*.app", "Adobe Reader*.app"],
    "sigil": ["Sigil.app"],
    "yacreader": ["YACReader.app"],
    "okular": ["Okular.app", "okular.app"],
}


def find_app(key: str, explicit: str = "") -> str:
    """Locate a third-party reader/editor; empty string when not installed."""
    if explicit and (Path(explicit).is_file() or (sys.platform == "darwin" and Path(explicit).is_dir() and explicit.endswith(".app"))):
        return str(Path(explicit))
    if key in VIEWER_CACHE:
        return VIEWER_CACHE[key]
    found = ""
    patterns = MAC_APP_PATTERNS.get(key, []) if sys.platform == "darwin" else VIEWER_PATTERNS.get(key, [])
    for root in _viewer_roots():
        for pattern in patterns:
            for match in glob.glob(os.path.join(root, pattern)):
                if os.path.isfile(match) or (sys.platform == "darwin" and os.path.isdir(match) and match.endswith(".app")):
                    found = os.path.normpath(match)
                    break
            if found:
                break
        if found:
            break
    if not found:
        for name in PATH_NAMES.get(key, []):
            hit = shutil.which(name)
            if hit:
                found = hit
                break
    VIEWER_CACHE[key] = found
    return found


def resolve_viewers(cfg: dict) -> dict:
    overrides = cfg.get("viewer_paths") or {}
    out = {"calibre": TOOLS.get("viewer", "")}
    for key in ("acrobat", "pdf24", "sumatra", "mupdf", "yacreader", "okular"):
        out[key] = find_app(key, str(overrides.get(key, "") or ""))
    out["sigil"] = find_app("sigil", str(cfg.get("sigil_path", "") or ""))
    return out


def parse_key(key: str) -> tuple[dict | None, int]:
    """'a1b2c3:86' -> (library, 86)"""
    raw = str(key or "")
    if ":" not in raw:
        if len(LIBRARIES) == 1:
            try:
                return LIBRARIES[0], int(raw)
            except ValueError:
                return None, 0
        return None, 0
    lib_part, _, book_part = raw.rpartition(":")
    try:
        book_id = int(book_part)
    except ValueError:
        return None, 0
    return lib_by_key(lib_part), book_id


def launch(key: str, target: str, fmt: str = "") -> dict:
    cfg = load_config()
    lib, book_id = parse_key(key)
    if not lib:
        return {"ok": False, "error": "unknown library"}
    con = connect(lib["path"])
    try:
        book = con.execute("SELECT path FROM books WHERE id=?", (book_id,)).fetchone()
        if not book:
            return {"ok": False, "error": "book not found"}
        files = con.execute("SELECT format, name FROM data WHERE book=? ORDER BY format",
                            (book_id,)).fetchall()
    finally:
        con.close()

    book_dir = safe_book_dir(lib["path"], book["path"])
    by_fmt = {row["format"].upper(): row["name"] for row in files}
    fmt = (fmt or "").upper()

    def open_fmt(name: str, exe: str, label: str) -> dict | None:
        if not exe or name not in by_fmt:
            return None
        path = book_dir / f"{by_fmt[name]}.{name.lower()}"
        if path.is_file():
            if sys.platform == "darwin" and exe.endswith(".app"):
                _spawn(["open", "-a", exe, str(path)])
            else:
                _spawn([exe, str(path)])
            return {"ok": True, "opened": path.name, "tool": label}
        return None

    if target in ("folder", "datafolder"):
        folder = book_dir / "data" if target == "datafolder" else book_dir
        if not folder.is_dir():
            return {"ok": False,
                    "error": "this book has no data folder" if target == "datafolder"
                             else "book folder is missing"}
        _spawn_dir(folder)
        return {"ok": True, "opened": str(folder)}

    overrides = cfg.get("viewer_paths") or {}

    if target == "editor":
        if cfg.get("epub_editor") == "sigil" and "EPUB" in by_fmt:
            sigil = find_app("sigil", str(cfg.get("sigil_path", "") or ""))
            done = open_fmt("EPUB", sigil, "Sigil")
            if done:
                return done
        exe = TOOLS.get("editor", "")
        for name in PREFERRED_EDIT:
            done = open_fmt(name, exe, "Calibre editor")
            if done:
                return done
        # a PDF-only book is edited in Acrobat
        if "PDF" in by_fmt:
            acro = find_app("acrobat", str(overrides.get("acrobat", "") or ""))
            done = open_fmt("PDF", acro, "Adobe Acrobat")
            if done:
                return done
            return {"ok": False, "error": "Adobe Acrobat not found — cannot edit this PDF"}
        return {"ok": False, "error": "no editable format (EPUB/AZW3/PDF) for this book"}

    # viewer: a PDF-only book (or an explicit PDF click) can use a chosen reader
    pdf_key = cfg.get("pdf_viewer") or "calibre"
    has_reading_copy = any(f in by_fmt for f in READING_FORMATS)
    has_comic_copy = any(f in by_fmt for f in COMIC_FORMATS)
    want_pdf = (fmt == "PDF" or (not fmt and not has_reading_copy)) and "PDF" in by_fmt
    if want_pdf and pdf_key != "calibre":
        exe = find_app(pdf_key, str(overrides.get(pdf_key, "") or ""))
        done = open_fmt("PDF", exe, PDF_VIEWERS.get(pdf_key, pdf_key))
        if done:
            return done

    # comics: a CBZ/CBR click, or a book whose only content is comics, opens in
    # the chosen comic reader (Calibre's own viewer stays the last resort below)
    comic_key = comic_viewer_key(cfg)
    comic_fmt = fmt if fmt in COMIC_FORMATS else ""
    want_comic = bool(comic_fmt) or (not fmt and not has_reading_copy
                                     and "PDF" not in by_fmt and has_comic_copy)
    if want_comic and comic_key != "calibre":
        exe = find_app(comic_key, str(overrides.get(comic_key, "") or ""))
        label = COMIC_VIEWERS[comic_key]
        for name in ([comic_fmt] if comic_fmt else COMIC_FORMATS):
            done = open_fmt(name, exe, label)  # no-ops when the reader is missing
            if done:
                return done

    # EPUB in the reader picked in the settings; anything else (AZW3, MOBI,
    # KFX) has no Okular backend and falls through to Calibre's viewer.
    epub_key = str(cfg.get("epub_reader") or "calibre")
    if epub_key != "calibre" and fmt in ("", "EPUB") and "EPUB" in by_fmt:
        okular = find_app(epub_key, str(overrides.get(epub_key, "") or ""))
        done = open_fmt("EPUB", okular, EPUB_READERS.get(epub_key, epub_key))
        if done:
            return done

    exe = TOOLS.get("viewer", "")
    if not exe:
        return {"ok": False, "error": "Calibre viewer not found (set it in config.json)"}
    for name in ([fmt] if fmt else PREFERRED_VIEW):
        done = open_fmt(name, exe, "Calibre viewer")
        if done:
            return done
    if "PDF" in by_fmt and pdf_key != "calibre":
        done = open_fmt("PDF", find_app(pdf_key, str(overrides.get(pdf_key, "") or "")),
                        PDF_VIEWERS.get(pdf_key, pdf_key))
        if done:
            return done
    return {"ok": False, "error": "no openable format for this book "
                                  f"(have: {', '.join(sorted(by_fmt)) or 'none'})"}


def _spawn(argv: list[str]) -> None:
    kwargs = {"close_fds": True}
    if os.name == "nt":
        kwargs["creationflags"] = 0x00000008 | 0x00000200  # DETACHED | NEW_GROUP
    subprocess.Popen(argv, **kwargs)


def _spawn_dir(path: Path) -> None:
    if os.name == "nt":
        os.startfile(str(path))  # noqa: S606 - opens Explorer
    elif sys.platform == "darwin":
        _spawn(["open", str(path)])
    else:
        _spawn(["xdg-open", str(path)])


# --------------------------------------------------------------------------
# database helpers
# --------------------------------------------------------------------------

LIBRARIES: list[dict] = []
ACTIVE = "*"
TOOLS: dict[str, str] = {}


def connect(library: str) -> sqlite3.Connection:
    con = sqlite3.connect(f"file:{db_uri(library)}?mode=ro", uri=True, timeout=3.0)
    con.row_factory = sqlite3.Row
    return con


def safe_book_dir(library: str, rel: str) -> Path:
    root = Path(library).resolve()
    p = (root / rel).resolve()
    if root != p and root not in p.parents:
        return root / "__invalid__"
    return p


# --------------------------------------------------------------------------
# search: query building
# --------------------------------------------------------------------------

FIELD_ALIASES = {
    "t": "title", "title": "title",
    "a": "author", "author": "author", "authors": "author",
    "tag": "tag", "tags": "tag",
    "s": "series", "series": "series",
    "p": "publisher", "publisher": "publisher", "pubr": "publisher",
    "lang": "language", "language": "language",
    "fmt": "format", "format": "format",
    "pub": "pubdate", "pubdate": "pubdate", "published": "pubdate",
    "date": "pubdate", "year": "pubdate",
    "added": "timestamp", "timestamp": "timestamp",
    "desc": "comments", "description": "comments", "comments": "comments",
}

UNKNOWN_WORDS = {"unknown", "none", "undated", "missing", "?", "n/a"}

# Each condition is a self-contained IN subquery so SQLite materialises the
# matching ids once instead of probing per candidate book.
FIELD_CONDITIONS = {
    "title": ["b.title LIKE ?", "b.sort LIKE ?"],
    "author": ["b.id IN (SELECT l.book FROM books_authors_link l JOIN authors a "
                        "ON a.id=l.author WHERE a.name LIKE ? OR a.sort LIKE ?)"],
    "tag": ["b.id IN (SELECT l.book FROM books_tags_link l JOIN tags t "
                     "ON t.id=l.tag WHERE t.name LIKE ?)"],
    "series": ["b.id IN (SELECT l.book FROM books_series_link l JOIN series s "
                        "ON s.id=l.series WHERE s.name LIKE ?)"],
    "publisher": ["b.id IN (SELECT l.book FROM books_publishers_link l JOIN publishers p "
                            "ON p.id=l.publisher WHERE p.name LIKE ?)"],
    "language": ["b.id IN (SELECT l.book FROM books_languages_link l JOIN languages lg "
                           "ON lg.id=l.lang_code WHERE lg.lang_code LIKE ?)"],
    "format": ["b.id IN (SELECT book FROM data WHERE data.format LIKE ?)"],
    "isbn": ["b.id IN (SELECT book FROM identifiers WHERE val LIKE ?)"],
    "comments": ["b.id IN (SELECT book FROM comments WHERE text LIKE ?)"],
}

DATE_COLUMNS = {"pubdate": "b.pubdate", "timestamp": "b.timestamp"}


# Google-style operators: "quoted phrase", +required, -excluded, OR / |,
# field:value, and = before the value for an exact match (tags:=Fiction,
# tags:="Fiction").  The = sits outside the quotes so both forms read the same.
_TERM_RE = re.compile(
    r'(?P<or>OR\b|\|)'
    r'|(?P<sign>[-+])?'
    r'(?:(?P<field>#?[A-Za-z_]\w*):)?'
    r'(?P<exact>=)?'
    r'(?:"(?P<quoted>[^"]*)"|(?P<bare>\S+))'
)


def tokenize(query: str) -> list[tuple[str, str, bool, bool, bool]]:
    """Split a query into (field, value, negated, exact, is_or) terms."""
    out: list[tuple[str, str, bool, bool, bool]] = []
    for m in _TERM_RE.finditer(query):
        if m.group("or"):
            out.append(("", "", False, False, True))
            continue
        field = (m.group("field") or "").lower()
        value = m.group("quoted")
        if value is None:
            value = m.group("bare") or ""
        value = value.strip()
        if not value:
            continue  # "" holds no phrase to search for
        if not field:
            if value.upper() == "AND":
                continue  # every term is ANDed already
            # a dangling operator: a lone sign, or "field:" with nothing after
            if value in ("-", "+") or (value.endswith(":")
                                        and (value[:-1].lower() in FIELD_ALIASES
                                             or value.startswith("#"))):
                continue
        out.append((field, value, m.group("sign") == "-",
                    m.group("exact") is not None, False))
    return out


def query_groups(query: str) -> list[list[tuple[str, str, bool, bool]]]:
    """OR alternatives; each alternative is a list of ANDed terms."""
    groups: list[list[tuple[str, str, bool, bool]]] = [[]]
    for field, value, negated, exact, is_or in tokenize(query):
        if is_or:
            if groups[-1]:
                groups.append([])
            continue
        groups[-1].append((field, value, negated, exact))
    return [g for g in groups if g]


def _iso(parts: list[str]) -> str:
    y = int(parts[0])
    m = int(parts[1]) if len(parts) > 1 else 1
    d = int(parts[2]) if len(parts) > 2 else 1
    return f"{y:04d}-{m:02d}-{d:02d}"


def _next_day(iso: str) -> str:
    return (dt.date.fromisoformat(iso) + dt.timedelta(days=1)).isoformat()


def _end_of(parts: list[str]) -> str:
    """First instant after the period described by parts."""
    y = int(parts[0])
    if len(parts) == 1:
        return f"{y + 1:04d}-01-01"
    m = int(parts[1])
    if len(parts) == 2:
        return f"{y + 1:04d}-01-01" if m == 12 else f"{y:04d}-{m + 1:02d}-01"
    return _next_day(_iso(parts))


def date_bounds(value: str) -> tuple[str, str] | None:
    """Parse '1990', '1990-05', '1990-05-03', '1990-2000', '>1990', '<2000'."""
    v = value.strip().lower().replace("\u2013", "-")
    m = re.fullmatch(r'(>=|<=|>|<)\s*(\d{4}(?:-\d{1,2}){0,2})', v)
    if m:
        op, date = m.groups()
        parts = date.split("-")
        if op == ">":
            return _end_of(parts), "9999-12-31"
        if op == ">=":
            return _iso(parts), "9999-12-31"
        if op == "<":
            return "0001-01-01", _iso(parts)
        return "0001-01-01", _end_of(parts)
    m = re.fullmatch(r'(\d{4}(?:-\d{1,2}){0,2})\s*-{1,2}\s*(\d{4}(?:-\d{1,2}){0,2})', v)
    if m:
        lo, hi = m.groups()
        return _iso(lo.split("-")), _end_of(hi.split("-"))
    m = re.fullmatch(r'\d{4}(?:-\d{1,2}){0,2}', v)
    if m:
        parts = v.split("-")
        return _iso(parts), _end_of(parts)
    return None


# Fields a bare word is looked for in.  Descriptions stay out: a common word
# would scan every blurb and swamp the hits with off-topic books.
ANY_FIELDS = ("title", "author", "series", "publisher", "tag", "language", "isbn")


def _match_conditions(conds: list[str], value: str, exact: bool) -> tuple[str, list]:
    """One field's conditions for a word: substring, or the whole value."""
    if exact:
        conds = [c.replace(" LIKE ?", " = ? COLLATE NOCASE") for c in conds]
        match = value
    else:
        match = f"%{value}%"
    return ("(" + " OR ".join(conds) + ")",
            [match] * sum(c.count("?") for c in conds))


# Custom columns and Calibre's grouped search terms are per library: the
# lookup names ("#edition"), the column ids/table layout and the grouped
# terms all live in that library's metadata.db. Read them once per change.
CCACHE: dict[str, tuple[float, list[dict], dict[str, list[str]]]] = {}


def _library_custom_defs(lib: dict | None) -> tuple[list[dict], dict[str, list[str]]]:
    """(custom column defs, grouped search terms) for one library."""
    if not lib:
        return [], {}
    path = str(lib.get("path") or "")
    try:
        stamp = (Path(path) / "metadata.db").stat().st_mtime
    except OSError:
        return [], {}
    hit = CCACHE.get(path)
    if hit and hit[0] == stamp:
        return hit[1], hit[2]
    cols: list[dict] = []
    groups: dict[str, list[str]] = {}
    try:
        con = connect(path)
    except sqlite3.Error:
        return [], {}
    try:
        has_annot = con.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='annotations'"
        ).fetchone() is not None
        for r in con.execute("SELECT id, label, datatype, is_multiple, display "
                             "FROM custom_columns ORDER BY id"):
            cid = int(r["id"])
            table = f"custom_column_{cid}"
            link = f"books_custom_column_{cid}_link"
            try:
                info = {row[1] for row in con.execute(f"PRAGMA table_info({table})")}
            except sqlite3.Error:
                info = set()
            direct = "book" in info
            has_link = False
            if not direct:
                has_link = con.execute(
                    "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",
                    (link,)).fetchone() is not None
            display = {}
            try:
                display = json.loads(r["display"] or "{}")
                if not isinstance(display, dict):
                    display = {}
            except ValueError:
                pass
            cols.append({
                "id": cid, "label": (r["label"] or "").lower(),
                "datatype": (r["datatype"] or "").lower(),
                "multiple": bool(r["is_multiple"]),
                "direct": direct, "linked": has_link,
                "table": table, "link": link, "display": display,
                "annotations": has_annot,
            })
        try:
            raw = read_pref(con, "grouped_search_terms")
            data = json.loads(raw) if raw else {}
        except (ValueError, sqlite3.Error):
            data = {}
        if isinstance(data, dict):
            for name, val in data.items():
                if isinstance(val, str):
                    parts = [x.strip() for x in val.split(",") if x.strip()]
                elif isinstance(val, (list, tuple)):
                    parts = [str(x).strip() for x in val if str(x).strip()]
                else:
                    parts = []
                if parts:
                    groups[str(name).strip().lower()] = parts
    except sqlite3.Error:
        pass
    finally:
        con.close()
    CCACHE[path] = (stamp, cols, groups)
    return cols, groups


def _custom_column_clause(cols: list[dict], label: str, value: str,
                          exact: bool) -> tuple[str, list]:
    """#label:value for one library's custom column, as an id subquery."""
    col = next((c for c in cols if c["label"] == label), None)
    if not col:
        return "0=1", []
    dt = col["datatype"]
    raw = (value or "").strip()
    low = raw.lower()
    if dt == "composite":
        tpl = str((col.get("display") or {}).get("composite_template") or "")
        tpl_norm = re.sub(r"\s+", "", tpl).lower()
        # Program column: annotation_count() returns '' for zero, else the count
        # (the same query Calibre uses in annotation_count_for_book).
        if (tpl_norm in ("program:annotation_count()", "program:annotation_count")
                and col.get("annotations")):
            expr = ("(SELECT COUNT(*) FROM annotations a WHERE a.book=b.id "
                    "AND json_extract(a.annot_data, '$.removed') IS NULL)")
            if low in ("true", "yes"):
                return f"{expr} > 0", []
            if low in ("false", "no"):
                return f"{expr} = 0", []
            m = re.fullmatch(r"(>=|<=|>|<|=)?\s*(\d+)", raw)
            if m:
                return f"{expr} {m.group(1) or '='} ?", [int(m.group(2))]
        return "0=1", []
    if col["direct"]:
        table = col["table"]
        val = "value"
        def exists(cond: str, params: list) -> tuple[str, list]:
            return (f"b.id IN (SELECT book FROM {table} WHERE book IS NOT NULL AND {cond})",
                    params)
        def missing(cond: str, params: list) -> tuple[str, list]:
            return (f"b.id NOT IN (SELECT book FROM {table} WHERE book IS NOT NULL AND {cond})",
                    params)
    elif col["linked"]:
        table, link = col["table"], col["link"]
        val = "c.value"
        def exists(cond: str, params: list) -> tuple[str, list]:
            return (f"b.id IN (SELECT l.book FROM {link} l JOIN {table} c "
                    f"ON c.id=l.value WHERE {cond})", params)
        def missing(cond: str, params: list) -> tuple[str, list]:
            return (f"b.id NOT IN (SELECT l.book FROM {link} l JOIN {table} c "
                    f"ON c.id=l.value WHERE {cond})", params)
    else:
        return "0=1", []
    non_empty = f"TRIM(COALESCE({val}, '')) != ''"
    if dt == "bool":
        yes = f"{val} = 1"
        if low in ("true", "yes", "1"):
            return exists(yes, [])
        if low in ("false", "no", "0"):
            return missing(yes, [])
        return "0=1", []
    if low in ("true", "yes"):
        return exists(non_empty, [])
    if low in ("false", "no"):
        return missing(non_empty, [])
    if dt in ("int", "float", "rating"):
        m = re.fullmatch(r"(>=|<=|>|<|=)?\s*(-?\d+(?:\.\d+)?)", raw)
        if not m:
            return "0=1", []
        op = m.group(1) or "="
        num = float(m.group(2))
        if dt == "rating":
            num *= 2  # custom ratings are stored as stars x 2, as in Calibre
        return exists(f"CAST({val} AS REAL) {op} ?", [num])
    if dt == "datetime":
        bounds = date_bounds(raw)
        if bounds:
            return exists(f"substr({val}, 1, 10) >= ? AND substr({val}, 1, 10) < ?",
                          [bounds[0], bounds[1]])
        return exists(f"{val} LIKE ?", [f"%{raw}%"])
    # text, comments, enumeration, series, long text
    if exact:
        return exists(f"{val} = ? COLLATE NOCASE", [raw])
    return exists(f"{val} LIKE ?", [f"%{raw}%"])


def _builtin_clause(field: str, value: str, exact: bool = False) -> tuple[str, list] | None:
    field = FIELD_ALIASES.get(field, field)
    if field in DATE_COLUMNS:
        col = DATE_COLUMNS[field]
        if value.lower() in UNKNOWN_WORDS:
            return f"{col} LIKE '0101%'", []
        bounds = date_bounds(value)
        if not bounds:
            return None
        lo, hi = bounds
        return f"{col} >= ? AND {col} < ?", [lo, hi]
    conds = FIELD_CONDITIONS.get(field)
    if not conds:
        return None
    return _match_conditions(conds, value, exact)


def _lookup_clause(field: str, value: str, exact: bool, lib: dict | None,
                   seen: set[str]) -> tuple[str, list] | None:
    low = (field or "").lower()
    built = _builtin_clause(low, value, exact)
    if built:
        return built
    if not lib:
        return None
    cols, groups = _library_custom_defs(lib)
    if not low.startswith("#") and low in groups and low not in seen:
        parts: list[str] = []
        params: list = []
        for member in groups[low]:
            got = _lookup_clause(member, value, exact, lib, seen | {low})
            if got:
                parts.append("(" + got[0] + ")")
                params.extend(got[1])
        return ("(" + " OR ".join(parts) + ")", params) if parts else ("0=1", [])
    if low.startswith("#"):
        return _custom_column_clause(cols, low[1:], value, exact)
    return None


def word_clause(field: str, value: str, exact: bool = False,
                lib: dict | None = None) -> tuple[str, list] | None:
    """One search term -> SQL fragment, or None for an unknown field."""
    return _lookup_clause(field, value, exact, lib, set())


def any_field_clause(value: str, exact: bool = False) -> tuple[str, list]:
    """A bare word: match it anywhere in the bibliographic record."""
    conds, params = [], []
    for field in ANY_FIELDS:
        sql, p = _match_conditions(FIELD_CONDITIONS[field], value, exact)
        conds.append(sql)
        params.extend(p)
    return "(" + " OR ".join(conds) + ")", params


def word_where(f: dict) -> tuple[str, list]:
    """The free-text query: ANDed terms, OR alternatives, + / - operators."""
    parts: list[str] = []
    params: list = []
    lib = f.get("_lib")
    for group in query_groups(f["q"]):
        clauses: list[str] = []
        group_params: list = []
        for field, value, negated, exact in group:
            # an unknown field:value falls back to searching the value anywhere
            built = word_clause(field, value, exact, lib) if field else None
            clause, p = built or any_field_clause(value, exact)
            clauses.append(f"NOT ({clause})" if negated else clause)
            group_params.extend(p)
        parts.append("(" + " AND ".join(clauses) + ")")
        params.extend(group_params)
    if not parts:
        return "", []
    return "(" + " OR ".join(parts) + ")", params


# --------------------------------------------------------------------------
# Calibre's own virtual libraries, translated into the query above
# --------------------------------------------------------------------------

# Calibre's search field names, mapped to the names this app searches by.
CALIBRE_FIELDS = {
    "authors": "author", "author": "author",
    "tags": "tag", "tag": "tag",
    "formats": "format", "format": "format",
    "series": "series",
    "publishers": "publisher", "publisher": "publisher",
    "languages": "language", "language": "language",
    "title": "title", "comments": "desc", "description": "desc",
    "isbn": "isbn", "identifiers": "isbn",
    "pubdate": "pub", "published": "pub", "date": "pub",
}

_CALIBRE_TERM = re.compile(
    r'(?P<group>[()])'
    r'|(?:(?P<field>#?[A-Za-z_]\w*):)?(?:"(?P<quoted>[^"]*)"|(?P<bare>[^\s"]+))'
)

VLIB_CACHE: dict[str, tuple[float, dict]] = {}


def translate_calibre_query(expr: str, lib: dict | None = None) -> str | None:
    """Calibre's search syntax -> this app's, or None when it is too fancy.

    Calibre writes an exact match inside the quotes (authors:"=Isaac Asimov"),
    this app writes it before them (author:="Isaac Asimov").  Parentheses and
    #custom columns are refused rather than silently mis-read as something else.
    """
    terms: list[str] = []
    negate = False
    for m in _CALIBRE_TERM.finditer(expr):
        if m.group("group"):
            return None
        field = m.group("field")
        raw = m.group("quoted") if m.group("quoted") is not None else m.group("bare")
        if raw is None:
            return None
        low = raw.lower()
        if not field:
            if raw.startswith("#"):
                return None  # a Calibre custom column: no such facet here
            if low == "and":
                continue  # every term is ANDed already
            if low == "or":
                if not terms:
                    return None
                terms.append("OR")
                negate = False
                continue
            if low == "not":
                negate = True
                continue
        value = raw.strip()
        if not value:
            continue
        exact = value.startswith("=") and len(value) > 1
        if exact:
            value = value[1:]
        if not value or '"' in value:
            return None
        if field:
            fl = field.lower()
            if fl.startswith("#"):
                name = fl  # a Calibre custom column stays as its lookup name
            else:
                name = CALIBRE_FIELDS.get(fl)
                if not name and lib:
                    _, groups = _library_custom_defs(lib)
                    if fl in groups:
                        name = fl
                if not name:
                    return None
            term = f'{name}:{"=" if exact else ""}"{value}"'
        else:
            term = f'"{value}"'
        terms.append(("-" if negate else "") + term)
        negate = False
    if negate or not terms:
        return None
    return " ".join(terms)


def read_pref(con: sqlite3.Connection, key: str) -> str | None:
    try:
        row = con.execute("SELECT val FROM preferences WHERE key=?", (key,)).fetchone()
    except sqlite3.Error:
        return None
    return row["val"] if row else None


def calibre_virtual_libraries(lib: dict) -> dict[str, str | None]:
    """{name: query} from this library's own Calibre settings, cached by mtime."""
    path = lib["path"]
    try:
        stamp = (Path(path) / "metadata.db").stat().st_mtime
    except OSError:
        return {}
    hit = VLIB_CACHE.get(path)
    if hit and hit[0] == stamp:
        return hit[1]
    found: dict[str, str | None] = {}
    try:
        con = connect(path)
    except sqlite3.Error:
        return {}
    try:
        raw = read_pref(con, "virtual_libraries")
    finally:
        con.close()
    try:
        data = json.loads(raw) if raw else {}
    except ValueError:
        data = {}
    if isinstance(data, dict):
        for name, expr in data.items():
            found[str(name)] = translate_calibre_query(str(expr), lib)
    VLIB_CACHE[path] = (stamp, found)
    return found


def lib_filters(f: dict, lib: dict) -> dict | None:
    """One library's filters, with its own virtual library folded in.

    None means this library does not define that filter, so it contributes
    nothing rather than quietly ignoring it.
    """
    local = f
    name = f.get("vlib") or ""
    if name:
        expr = calibre_virtual_libraries(lib).get(name)
        if not expr:
            return None
        q = f"({f['q']}) AND ({expr})" if f["q"] else expr
        local = dict(f, q=q)
    # this library's own unread marks: hidden from the reading list, and their
    # progress badge is suppressed everywhere
    marks = unread_ids(lib)
    if marks:
        local = dict(local, unread=marks)
    # custom columns and grouped search terms are looked up per library
    return dict(local, _lib=lib)


# --------------------------------------------------------------------------
# match highlighting: which field and text satisfied the query
# --------------------------------------------------------------------------

def _field_values(book: dict, field: str):
    """Values a result row carries for a search field, or None when we cannot
    inspect it from the row (comments, identifiers, ...) and must trust SQL."""
    field = (field or "").lower()
    field = FIELD_ALIASES.get(field, field)
    if not field:
        return None
    if field == "title":
        return [book.get("title") or "", book.get("sort") or ""]
    if field == "author":
        return list(book.get("authors") or []) + [book.get("author_sort") or ""]
    if field == "tag":
        return list(book.get("tags") or [])
    if field == "series":
        return [book.get("series") or ""]
    if field == "publisher":
        return [book.get("publisher") or ""]
    if field == "language":
        return list(book.get("languages") or [])
    if field == "format":
        return list(book.get("formats") or [])
    if field in ("pubdate", "pub", "published", "date", "year"):
        return [book.get("pubdate") or ""]
    if field in ("timestamp", "added"):
        return [book.get("added") or "", book.get("added_ts") or ""]
    return None


def _contains(values, value, exact):
    low = (value or "").lower()
    for v in values or []:
        s = str(v or "")
        if exact:
            if s.lower() == low:
                return True
        else:
            if low in s.lower():
                return True
    return False


def _term_satisfied(term, book):
    """Whether a single (field, value, negated, exact) term holds for a book."""
    field, value, negated, exact = term
    canon = FIELD_ALIASES.get((field or "").lower(), (field or "").lower())
    date_fields = {"pubdate", "pub", "published", "date", "year", "added", "timestamp"}
    if canon in date_fields:
        return True  # trust the SQL bounds
    if field:
        vals = _field_values(book, field)
        if vals is None:
            return True  # not inspectable: trust SQL
        present = _contains(vals, value, exact)
        return (not present) if negated else present
    # bare word: verify only against the fields we can see
    if negated:
        return not any(
            _field_values(book, f) is not None
            and _contains(_field_values(book, f), value, exact)
            for f in ANY_FIELDS)
    return True  # may have matched in comments/identifiers we cannot see


def _term_matches_book(term, book):
    """Descriptors explaining how a satisfied term matched this book."""
    field, value, negated, exact = term
    canon = FIELD_ALIASES.get((field or "").lower(), (field or "").lower())
    date_fields = {"pubdate", "pub", "published", "date", "year", "added", "timestamp"}
    if canon in date_fields:
        disp = "pubdate" if canon in ("pub", "published", "date", "year") else "added"
        return [{"field": disp, "value": value, "negated": True}] if negated \
            else [{"field": disp, "value": value}]
    if field:
        vals = _field_values(book, field)
        disp = canon or field
        if vals is None:
            return [{"field": disp, "value": value, "negated": True}] if negated \
                else [{"field": disp, "value": value}]
        present = _contains(vals, value, exact)
        if negated:
            if present:
                return []
            return [{"field": disp, "value": value, "negated": True}]
        if not present:
            return []
        return [{"field": disp, "value": value}]
    # bare word
    if negated:
        present_any = any(
            _field_values(book, f) is not None
            and _contains(_field_values(book, f), value, exact)
            for f in ANY_FIELDS)
        if present_any:
            return []
        return [{"field": "any", "value": value, "negated": True}]
    out = []
    for f in ANY_FIELDS:
        vals = _field_values(book, f)
        if vals and _contains(vals, value, exact):
            out.append({"field": f, "value": value})
    if not out:
        out.append({"field": "any", "value": value})
    return out


def match_terms(f: dict, book: dict) -> list[dict]:
    """For a book already in the result set, describe which query terms it
    matched and in which field. Read-only; nothing is cached."""
    q = (f.get("q") or "").strip()
    if not q:
        return []
    for group in query_groups(q):
        if all(_term_satisfied(t, book) for t in group):
            out: list[dict] = []
            for t in group:
                out.extend(_term_matches_book(t, book))
            return out
    return []


# The id-list shortcut evaluates the free-text clause once and reuses it for
# every facet query, but each id costs a SQL parameter, and a broad query such
# as -true matches most of the library. Past this many ids we let each query
# carry the plain WHERE clause instead of blowing SQLite's variable limit.
MAX_HIT_IDS = 900


def hits_for(con: sqlite3.Connection, f: dict) -> list[int] | None:
    """Book ids matching the free-text query, evaluated once per request.

    Returns None when there is no query, or when the result set is too large
    to pass as SQL parameters: callers then fall back to the plain clause.
    """
    words, params = word_where(f)
    if not words:
        return None
    rows = con.execute(f"SELECT b.id FROM books b WHERE {words} LIMIT ?",
                       params + [MAX_HIT_IDS + 1])
    ids = [r[0] for r in rows]
    return None if len(ids) > MAX_HIT_IDS else ids


def build_where(f: dict, skip: tuple[str, ...] = (),
                hits: list[int] | None = None) -> tuple[str, list]:
    clauses: list[str] = []
    params: list = []

    words, word_params = word_where(f)
    if words:
        if hits is None:
            clauses.append(words)
            params.extend(word_params)
        elif hits:
            clauses.append("b.id IN (" + ",".join("?" * len(hits)) + ")")
            params.extend(hits)
        else:
            clauses.append("0=1")

    simple = {
        "author": ("b.id IN (SELECT l.book FROM books_authors_link l JOIN authors a "
                            "ON a.id=l.author WHERE a.name = ? COLLATE NOCASE)", "author"),
        "tag": ("b.id IN (SELECT l.book FROM books_tags_link l JOIN tags t "
                         "ON t.id=l.tag WHERE t.name = ? COLLATE NOCASE)", "tag"),
        "series": ("b.id IN (SELECT l.book FROM books_series_link l JOIN series s "
                             "ON s.id=l.series WHERE s.name = ? COLLATE NOCASE)", "series"),
        "publisher": ("b.id IN (SELECT l.book FROM books_publishers_link l JOIN publishers p "
                                "ON p.id=l.publisher WHERE p.name = ? COLLATE NOCASE)", "publisher"),
        "language": ("b.id IN (SELECT l.book FROM books_languages_link l JOIN languages lg "
                               "ON lg.id=l.lang_code WHERE lg.lang_code = ? COLLATE NOCASE)",
                     "language"),
        "format": ("b.id IN (SELECT d.book FROM data d WHERE d.format = ? COLLATE NOCASE)",
                   "format"),
    }
    for key, (sql, facet) in simple.items():
        if facet in skip or not f[key]:
            continue
        if facet == "format":  # "PDF or EPUB", not "PDF and EPUB"
            clauses.append("(" + " OR ".join([sql] * len(f[key])) + ")")
            params.extend(f[key])
            continue
        for value in f[key]:
            clauses.append(sql)
            params.append(value)

    if "date" not in skip:
        col = DATE_COLUMNS.get(f["date_field"], "b.pubdate")
        if f["undated"]:
            clauses.append(f"{col} LIKE '0101%'")
        if f["date_from"]:
            clauses.append(f"{col} >= ?")
            params.append(f["date_from"])
        if f["date_to"]:
            clauses.append(f"{col} < ?")
            params.append(_next_day(f["date_to"]) if len(f["date_to"]) == 10 else f["date_to"])

    if f.get("reading"):
        # started in Calibre's viewer but not finished: its own resume data
        sql = ("b.id IN (SELECT book FROM last_read_positions "
               "WHERE pos_frac > ? AND pos_frac < ?)")
        params.extend([0.001, 0.98])
        unread = list(f.get("unread") or ())
        if unread:
            sql += " AND b.id NOT IN (" + ",".join("?" * len(unread)) + ")"
            params.extend(unread)
        clauses.append("(" + sql + ")")

    return (" AND ".join(clauses) if clauses else "1=1"), params


# Each sort is (terms that always ascend, terms that follow the chosen order).
# The direction has to be repeated on every term: "a, b DESC" would sort a
# ascending, which silently turned "date added, newest first" into oldest first.
def _dated_sql(col: str) -> str:
    """SQL that agrees with clean_date(): a real year, not 101, not 2031."""
    return (f"(length({col}) >= 10 AND substr({col},1,4) GLOB '[0-9][0-9][0-9][0-9]' "
            f"AND CAST(substr({col},1,4) AS INTEGER) BETWEEN 1000 "
            f"AND {dt.date.today().year + 1})")


SORT_SQL = {
    "title": ((), ("b.sort COLLATE NOCASE",)),
    "author": ((), ("b.author_sort COLLATE NOCASE", "b.series_index COLLATE NOCASE",
                    "b.sort COLLATE NOCASE")),
    # A book with no published date sorts after the dated ones either way,
    # the same way the merged view does it.
    "pubdate": ((f"CASE WHEN {_dated_sql('b.pubdate')} THEN 0 ELSE 1 END",),
                ("b.pubdate",)),
    # Same-second adds (a bulk import) fall in Calibre's own insertion order,
    # so "newest first" means the last book added, not the last title read.
    # A timestamp later than today is not a date at all (a marker year such as
    # 9999, or an import that landed in 9099); those books go to the end of
    # both directions instead of pinning themselves above every real add.
    "added": ((), ("b.timestamp", "b.id")),
    "size": ((), ("COALESCE((SELECT MAX(uncompressed_size) FROM data "
                  "WHERE data.book=b.id), 0)",)),
    "series": (("CASE WHEN (SELECT 1 FROM books_series_link l WHERE l.book=b.id) IS NULL "
                "THEN 1 ELSE 0 END",),
               ("(SELECT s.sort COLLATE NOCASE FROM books_series_link l JOIN series s "
                "ON s.id=l.series WHERE l.book=b.id)",
                "b.series_index", "b.sort COLLATE NOCASE")),
    "rating": ((), ("(SELECT r.rating FROM books_ratings_link l JOIN ratings r "
                    "ON r.id=l.rating WHERE l.book=b.id)",)),
    "lastread": (("(SELECT MAX(r.epoch) FROM last_read_positions r WHERE r.book=b.id) "
                  "IS NULL",),
                 ("(SELECT MAX(r.epoch) FROM last_read_positions r WHERE r.book=b.id)",
                  "b.sort COLLATE NOCASE")),
}

BOOK_COLUMNS = """
 b.id, b.title, b.sort, b.pubdate, b.timestamp, b.series_index,
 b.author_sort, b.path, b.has_cover,
 (SELECT group_concat(name, '|') FROM (SELECT a.name AS name FROM books_authors_link l
    JOIN authors a ON a.id=l.author WHERE l.book=b.id ORDER BY l.id)) AS authors,
 (SELECT group_concat(name, '|') FROM (SELECT s.name AS name FROM books_series_link l
    JOIN series s ON s.id=l.series WHERE l.book=b.id)) AS series,
 (SELECT group_concat(name, '|') FROM (SELECT p.name AS name FROM books_publishers_link l
    JOIN publishers p ON p.id=l.publisher WHERE l.book=b.id)) AS publisher,
 (SELECT group_concat(name, '|') FROM (SELECT t.name AS name FROM books_tags_link l
    JOIN tags t ON t.id=l.tag WHERE l.book=b.id ORDER BY t.name)) AS tags,
 (SELECT group_concat(name, '|') FROM (SELECT lg.lang_code AS name FROM books_languages_link l
    JOIN languages lg ON lg.id=l.lang_code WHERE l.book=b.id)) AS languages,
 (SELECT group_concat(format, '|') FROM data WHERE data.book=b.id) AS formats,
 (SELECT MAX(uncompressed_size) FROM data WHERE data.book=b.id) AS size,
 (SELECT r.rating FROM ratings r JOIN books_ratings_link l ON l.rating=r.id
    WHERE l.book=b.id) AS rating
"""


FALLBACK_TS: dict[str, dict[int, str]] = {}  # lib key -> book id -> real add time


def implausible_ts(value: str | None) -> bool:
    """True for Calibre's no-date marker (9999-12-31, and 9099 on imports)."""
    return bool(value) and len(value) >= 4 and value[:4].isdigit() \
        and int(value[:4]) > dt.date.today().year + 1


def stored_added(lib: dict) -> dict[int, str]:
    """Real add times for books whose Calibre timestamp is that no-date marker.

    Calibre never wrote a date for them, so the book folder's own modified
    time — when the book landed in the library — is the closest honest answer.
    It is read once per library and cached until the next rescan.
    """
    key = lib["key"]
    hit = FALLBACK_TS.get(key)
    if hit is not None:
        return hit
    found: dict[int, str] = {}
    FALLBACK_TS[key] = found  # cache the empty answer too, so we scan once
    try:
        con = connect(lib["path"])
    except sqlite3.Error:
        return found
    try:
        rows = con.execute("SELECT id, path, timestamp FROM books "
                           "WHERE substr(timestamp,1,4) > ?",
                           (str(dt.date.today().year + 1),)).fetchall()
    finally:
        con.close()
    for r in rows:
        try:
            stamp = safe_book_dir(lib["path"], r["path"]).stat().st_mtime
        except (OSError, ValueError):
            continue
        found[r["id"]] = dt.datetime.fromtimestamp(stamp, dt.timezone.utc).isoformat(
            sep=" ")
    return found


def clean_date(value: str | None) -> str | None:
    """Calibre stores undated books as year 101; a 9999 year is junk too."""
    if not value or len(value) < 10:
        return None
    year = value[:4]
    if not year.isdigit():
        return None
    y = int(year)
    if y < 1000 or y > dt.date.today().year + 1:
        return None
    return value[:10]


def split_list(value: str | None) -> list[str]:
    return [v for v in (value or "").split("|") if v]


def book_dict(row: sqlite3.Row, lib: dict) -> dict:
    stamp = row["timestamp"]
    if implausible_ts(stamp):  # keep the book where it was really added
        stamp = stored_added(lib).get(row["id"]) or stamp
    return {
        "key": f"{lib['key']}:{row['id']}",
        "id": row["id"],
        "lib": lib["key"],
        "libname": lib["name"],
        "title": row["title"],
        "sort": row["sort"] or "",
        "author_sort": row["author_sort"] or "",
        "authors": split_list(row["authors"]),
        "series": row["series"] or "",
        "series_index": row["series_index"] if row["series_index"] not in (None, 1.0) else None,
        "publisher": row["publisher"] or "",
        "tags": split_list(row["tags"]),
        "languages": split_list(row["languages"]),
        "pubdate": clean_date(row["pubdate"]),
        "added": clean_date(stamp),
        "added_ts": clean_date(stamp) or "",
        "formats": split_list(row["formats"]),
        "path": row["path"] or "",
        "size": row["size"] or 0,
        "rating": row["rating"] or 0,
        "cover": bool(row["has_cover"]),
        "progress": 0.0,
        "lastread": 0.0,
        "matches": [],
    }


FACETS = {
    "authors": ("author", "SELECT a.name AS v, COUNT(*) AS n FROM books_authors_link l "
                         "JOIN authors a ON a.id=l.author WHERE l.book IN ({base}) "
                         "GROUP BY a.id ORDER BY n DESC, a.name COLLATE NOCASE LIMIT {lim}"),
    "series": ("series", "SELECT s.name AS v, COUNT(*) AS n FROM books_series_link l "
                         "JOIN series s ON s.id=l.series WHERE l.book IN ({base}) "
                         "GROUP BY s.id ORDER BY n DESC, s.name COLLATE NOCASE LIMIT {lim}"),
    "tags": ("tag", "SELECT t.name AS v, COUNT(*) AS n FROM books_tags_link l "
                    "JOIN tags t ON t.id=l.tag WHERE l.book IN ({base}) "
                    "GROUP BY t.id ORDER BY n DESC, t.name COLLATE NOCASE LIMIT {lim}"),
    "publishers": ("publisher", "SELECT p.name AS v, COUNT(*) AS n FROM books_publishers_link l "
                                "JOIN publishers p ON p.id=l.publisher WHERE l.book IN ({base}) "
                                "GROUP BY p.id ORDER BY n DESC, p.name COLLATE NOCASE LIMIT {lim}"),
    "languages": ("language", "SELECT lg.lang_code AS v, COUNT(*) AS n FROM books_languages_link l "
                              "JOIN languages lg ON lg.id=l.lang_code WHERE l.book IN ({base}) "
                              "GROUP BY lg.id ORDER BY n DESC LIMIT {lim}"),
    "formats": ("format", "SELECT d.format AS v, COUNT(DISTINCT d.book) AS n FROM data d "
                          "WHERE d.book IN ({base}) GROUP BY d.format "
                          "ORDER BY n DESC, d.format LIMIT {lim}"),
}

FACET_KEYS = {"author": "author", "series": "series", "tag": "tag",
              "publisher": "publisher", "language": "language",
              "format": "format"}


def facet_counts(con: sqlite3.Connection, f: dict, hits: list[int] | None = None,
                 limit: int = 150) -> dict:
    out = {}
    # every book in the current result set carries each of its selected facet
    # values, so the count shown for a selection is simply the result total
    full_where, full_params = build_where(f, hits=hits)
    total = con.execute(f"SELECT COUNT(*) FROM books b WHERE {full_where}",
                        full_params).fetchone()[0]
    for name, (dim, sql) in FACETS.items():
        where, params = build_where(f, skip=(dim,), hits=hits)
        base = f"SELECT b.id FROM books b WHERE {where}"
        try:
            rows = con.execute(sql.format(base=base, lim=limit), params).fetchall()
        except sqlite3.Error:
            rows = []
        items = [{"v": r["v"], "n": r["n"]} for r in rows]
        have = {i["v"] for i in items}
        # keep selections visible even if they fall outside the top N
        for value in f[FACET_KEYS[dim]]:
            if value not in have:
                items.insert(0, {"v": value, "n": total})
        out[name] = {"items": items, "truncated": len(items) >= limit}

    where, params = build_where(f, skip=("date",), hits=hits)
    rows = con.execute(
        "SELECT substr(b.pubdate, 1, 4) AS y, COUNT(*) AS n FROM books b "
        f"WHERE {where} AND b.pubdate NOT LIKE '0101%' AND b.pubdate NOT LIKE '9999%' "
        "GROUP BY y ORDER BY y DESC", params).fetchall()
    decades: dict[str, int] = {}
    for r in rows:
        if not r["y"] or not r["y"].isdigit():
            continue
        key = f"{(int(r['y']) // 10) * 10}s"
        decades[key] = decades.get(key, 0) + r["n"]
    undated = con.execute(
        f"SELECT COUNT(*) FROM books b WHERE {where} AND b.pubdate LIKE '0101%'",
        params).fetchone()[0]
    out["decades"] = {
        "items": [{"v": k, "n": v} for k, v in sorted(decades.items(), reverse=True)],
        "undated": undated,
    }
    return out


def merge_facets(parts: list[dict]) -> dict:
    merged: dict = {}
    for name in list(FACETS) + ["decades"]:
        bucket: dict[str, int] = {}
        undated = 0
        truncated = False
        for part in parts:
            data = part.get(name) or {}
            for item in data.get("items") or []:
                bucket[item["v"]] = bucket.get(item["v"], 0) + item["n"]
            undated += data.get("undated") or 0
            truncated = truncated or bool(data.get("truncated"))
        items = [{"v": k, "n": v} for k, v in bucket.items()]
        if name == "decades":
            items.sort(key=lambda i: i["v"], reverse=True)
        else:
            items.sort(key=lambda i: (-i["n"], str(i["v"]).lower()))
        merged[name] = {"items": items[:150], "truncated": truncated}
        if name == "decades":
            merged[name]["undated"] = undated
    return merged


# --------------------------------------------------------------------------
# searching one library, and merging libraries
# --------------------------------------------------------------------------

def retry_locked(fn, attempts: int = 3):
    """Calibre holds a write lock while it moves books around; wait it out."""
    for attempt in range(attempts):
        try:
            return fn()
        except sqlite3.OperationalError as exc:
            if "locked" not in str(exc).lower() or attempt == attempts - 1:
                raise
            time.sleep(0.15 * (attempt + 1))


def search_lib(lib: dict, f: dict, offset: int, limit: int) -> tuple[int, list[dict]]:
    local = lib_filters(f, lib)
    if local is None:
        return 0, []
    con = connect(lib["path"])
    try:
        total, books = retry_locked(lambda: _search_lib_once(con, lib, local, offset, limit))
        for b in books:
            b["matches"] = match_terms(f, b)
        return total, books
    finally:
        con.close()


def is_unopenable(exc: BaseException) -> bool:
    return "unable to open database file" in str(exc).lower()


def safe_search_lib(lib: dict, f: dict, offset: int, limit: int,
                    failed: list[str]) -> tuple[int, list[dict]]:
    """One missing/locked library must not sink a search across the others."""
    try:
        return search_lib(lib, f, offset, limit)
    except sqlite3.OperationalError as exc:
        if not is_unopenable(exc):
            raise
        failed.append(lib["name"])
        return 0, []


def facet_parts(libs: list[dict], f: dict) -> list[dict]:
    """Facet counts per library, skipping any that vanished since discovery."""
    parts = []
    for lib in libs:
        try:
            con = connect(lib["path"])
        except sqlite3.OperationalError as exc:
            if is_unopenable(exc):
                continue
            raise
        local = lib_filters(f, lib)
        if local is None:
            con.close()
            continue
        try:
            parts.append(retry_locked(
                lambda c=con, g=local: facet_counts(c, g, hits=hits_for(c, g))))
        finally:
            con.close()
    return parts


def merge_parts(parts: list[dict]) -> dict:
    """One library's facets are already merged; several need summing."""
    if len(parts) > 1:
        return merge_facets(parts)
    return parts[0] if parts else {}


def reading_state(con: sqlite3.Connection, ids: list[int],
                  lib: dict | None = None) -> dict[int, tuple[float, float]]:
    """book id -> (fraction read, last read epoch).

    Calibre's resume data is the base; this app's own reader keeps a more
    accurate percentage for the books it opened (characters read, not chapters
    passed), so whichever was written last wins.
    """
    if not ids:
        return {}
    marks_tpl = ",".join("?" * len(ids))
    try:
        rows = con.execute(
            "SELECT book, MAX(pos_frac) AS p, MAX(epoch) AS e FROM last_read_positions "
            f"WHERE book IN ({marks_tpl}) GROUP BY book", ids).fetchall()
        marks = {r["book"]: (r["p"] or 0.0, r["e"] or 0.0) for r in rows}
    except sqlite3.Error:
        marks = {}  # a library from an older Calibre has no such table
    if lib:
        for book_id in ids:
            pct, stamp = book_reader.progress_of(f"{lib['key']}:{book_id}")
            if not pct:
                continue
            old_p, old_e = marks.get(book_id, (0.0, 0.0))
            if stamp >= old_e:
                marks[book_id] = (pct, stamp or old_e)
    return marks


def _search_lib_once(con: sqlite3.Connection, lib: dict, f: dict, offset: int,
                     limit: int) -> tuple[int, list[dict]]:
    hits = hits_for(con, f)
    where, params = build_where(f, hits=hits)
    total = con.execute(f"SELECT COUNT(*) FROM books b WHERE {where}", params).fetchone()[0]
    fixed, floating = SORT_SQL.get(f["sort"], SORT_SQL["title"])
    if f["sort"] == "added":
        fixed, floating = added_order(lib)
    direction = "DESC" if f["order"] == "desc" else "ASC"
    terms = [f"{t} ASC" for t in fixed] + [f"{t} {direction}" for t in floating]
    if not any(t.startswith("b.id") for t in floating):
        terms.append("b.id ASC")  # a stable page boundary even when keys tie
    order = ", ".join(terms)
    sql = (f"SELECT {BOOK_COLUMNS} FROM books b WHERE {where} "
           f"ORDER BY {order} LIMIT ? OFFSET ?")
    rows = con.execute(sql, params + [limit, offset]).fetchall()
    books = [book_dict(r, lib) for r in rows]
    marks = reading_state(con, [b["id"] for b in books], lib)
    unread = set(f.get("unread") or ())
    statuses = load_status()
    for b in books:
        b["unread"] = b["id"] in unread
        b["status"] = statuses.get(f"{lib['key']}:{b['id']}", "")
        b["progress"], b["lastread"] = (0.0, 0.0) if b["unread"] else \
            marks.get(b["id"], (0.0, 0.0))
    return total, books


def added_order(lib: dict) -> tuple[tuple[str, ...], tuple[str, ...]]:
    """ORDER BY pieces for date added, with the folder date filled in where
    Calibre stored its 9999 no-date marker instead of a real timestamp."""
    real = stored_added(lib)
    if not real:
        return (), ("b.timestamp", "b.id")
    cases = " ".join(f"WHEN {bid} THEN '{ts}'" for bid, ts in sorted(real.items()))
    return (), (f"CASE b.id {cases} ELSE b.timestamp END", "b.id")


SORT_KEYS = {
    "title": (lambda b: (b["sort"] or b["title"]).lower(), lambda b: ""),
    "author": (lambda b: (b["author_sort"] or "").lower(),
               lambda b: (b["series_index"] or 0, (b["sort"] or "").lower())),
    "size": (lambda b: b["size"] or 0, lambda b: (b["sort"] or "").lower()),
    "lastread": (lambda b: b.get("lastread") or 0, lambda b: (b["sort"] or "").lower()),
    "series": (lambda b: (1 if not b["series"] else 0, (b["series"] or "").lower()),
               lambda b: (b["series_index"] or 0, (b["sort"] or "").lower())),
}


def sort_books(books: list[dict], f: dict) -> list[dict]:
    """Order a merged list the way SQL ordered each library."""
    desc = f["order"] == "desc"
    mode = f["sort"]
    if mode == "added":
        # one key per group, so the id tie-break follows the arrow like in SQL
        dated = [b for b in books if b.get("added_ts")]
        undated = [b for b in books if not b.get("added_ts")]
        dated.sort(key=lambda b: (b["added_ts"], b.get("id") or 0), reverse=desc)
        undated.sort(key=lambda b: b.get("id") or 0, reverse=True)
        return dated + undated
    if mode == "pubdate":
        dated = [b for b in books if b["pubdate"]]
        undated = [b for b in books if not b["pubdate"]]
        dated.sort(key=lambda b: b["pubdate"], reverse=desc)
        return dated + undated
    if mode == "rating":
        books.sort(key=lambda b: b["rating"] or 0, reverse=desc)
        return books
    if mode == "size":
        books.sort(key=lambda b: b["size"] or 0, reverse=desc)
        return books
    primary, secondary = SORT_KEYS.get(mode, SORT_KEYS["title"])
    books.sort(key=secondary)
    books.sort(key=primary, reverse=desc)
    return books


def do_search(f: dict, want_facets: bool = True) -> dict:
    t0 = time.time()
    libs = active_libraries()
    result: dict = {"offset": f["offset"], "limit": f["limit"], "libraries": len(libs)}

    failed: list[str] = []
    if len(libs) <= 1:
        if not libs:
            result.update(total=0, books=[], took_ms=0)
            return result
        total, books = safe_search_lib(libs[0], f, f["offset"], f["limit"], failed)
    else:
        need = f["offset"] + f["limit"]
        pool: list[dict] = []
        total = 0
        for lib in libs:
            part_total, part_books = safe_search_lib(lib, f, 0, need, failed)
            total += part_total
            pool.extend(part_books)
        # take the result: the date sorts build a new list (dated, then the
        # undated tail) instead of sorting in place, and dropping it left the
        # merged view in per-library order — which read as randomly sorted.
        pool = sort_books(pool, f)
        books = pool[f["offset"]:f["offset"] + f["limit"]]
    if failed and len(failed) == len(libs):
        raise sqlite3.OperationalError(f"unable to open database file ({failed[0]})")

    result.update(total=total, books=books,
                  took_ms=round((time.time() - t0) * 1000, 1))

    # Fuzzy fallback (item 65): nothing matched the words as typed, so fix small
    # typos against the titles and author names and search again. Only a
    # correction that finds books is used, and the answer says what it did.
    if total == 0 and not failed and (f.get("q") or "").strip():
        fixed = correct_query(f["q"])
        if fixed:
            retry = do_search(dict(f, q=fixed), want_facets=want_facets)
            if retry.get("total", 0) > 0:
                retry["fuzzy"] = True
                retry["corrected"] = fixed
                return retry

    if want_facets:
        result["facets"] = merge_parts(facet_parts(libs, f))
        result["took_ms"] = round((time.time() - t0) * 1000, 1)
    return result


# --------------------------------------------------------------------------
# fuzzy search: small typos in the free-text query (item 65)
# --------------------------------------------------------------------------

_FUZZY_WORDS: dict = {"at": 0.0, "words": {}}
_FUZZY_TTL = 300.0


def _fuzzy_vocab() -> dict[str, int]:
    """Word counts from titles and author names in the active libraries."""
    now = time.time()
    if _FUZZY_WORDS["words"] and now - _FUZZY_WORDS["at"] < _FUZZY_TTL:
        return _FUZZY_WORDS["words"]
    counts: dict[str, int] = {}

    def add(text) -> None:
        for w in re.findall(r"[a-z][a-z'\u2019-]+", str(text or "").lower()):
            w = w.strip("'\u2019-")
            if len(w) >= 3:
                counts[w] = counts.get(w, 0) + 1

    for lib in active_libraries():
        try:
            con = connect(lib["path"])
        except sqlite3.Error:
            continue
        try:
            for r in con.execute("SELECT title FROM books"):
                add(r[0])
            for r in con.execute("SELECT name FROM authors"):
                add(r[0])
        except sqlite3.Error:
            pass
        finally:
            con.close()
    _FUZZY_WORDS["at"] = now
    _FUZZY_WORDS["words"] = counts
    return counts


def _word_distance(a: str, b: str, limit: int) -> int:
    """Edit distance between a and b, with a swapped pair costing one edit.

    Returns limit + 1 when the distance is larger than limit (or the lengths
    already rule it out), so the caller can skip the word.
    """
    if a == b:
        return 0
    if abs(len(a) - len(b)) > limit:
        return limit + 1
    n, m = len(a), len(b)
    d = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(n + 1):
        d[i][0] = i
    for j in range(m + 1):
        d[0][j] = j
    for i in range(1, n + 1):
        row_min = m + n
        for j in range(1, m + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            v = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
            if (i > 1 and j > 1 and a[i - 1] == b[j - 2]
                    and a[i - 2] == b[j - 1]):
                v = min(v, d[i - 2][j - 2] + 1)   # adjacent swap
            d[i][j] = v
            if v < row_min:
                row_min = v
        if row_min > limit:
            return limit + 1
    return d[n][m] if d[n][m] <= limit else limit + 1


def correct_query(q: str) -> str:
    """Fix small typos in simple query words. Returns "" when nothing changes."""
    words = _fuzzy_vocab()
    if not words:
        return ""
    changed = False
    out: list[str] = []
    for tok in str(q or "").split():
        m = re.match(r"^(\W*)([A-Za-z][A-Za-z'\u2019-]*)(\W*)$", tok)
        if not m or len(m.group(2)) < 4:
            out.append(tok)
            continue
        lead, word, tail = m.group(1), m.group(2), m.group(3)
        low = word.lower().replace("\u2019", "'")
        if low in words:
            out.append(tok)
            continue
        limit = 1 if len(low) <= 5 else 2
        # Prefer the smallest edit distance; within it, the most common word.
        # A candidate at a larger distance never beats one closer in spelling.
        cands: list[tuple[int, int, str]] = []
        for cand, n in words.items():
            if cand[0] != low[0] or abs(len(cand) - len(low)) > limit:
                continue
            dist = _word_distance(low, cand, limit)
            if dist <= limit:
                cands.append((dist, n, cand))
        best, best_n, second = "", 0, 0
        if cands:
            min_d = min(c[0] for c in cands)
            near = sorted(((n, cand) for dist, n, cand in cands if dist == min_d),
                          reverse=True)
            best_n, best = near[0]
            second = near[1][0] if len(near) > 1 else 0
        if best and (second == 0 or best_n >= second * 2):
            fixed = lead + (best.capitalize() if word[0].isupper() else best) + tail
            out.append(fixed)
            changed = True
        else:
            out.append(tok)
    return " ".join(out) if changed else ""


def facets_only(f: dict) -> dict:
    return merge_parts(facet_parts(active_libraries(), f))


CSV_COLUMNS = ["library", "title", "authors", "series", "series_index", "publisher",
               "published", "added", "tags", "languages", "formats", "size",
               "rating", "progress", "path"]


def csv_export(f: dict, cap: int = 20000) -> str:
    """The current result set as CSV, generated per request and never stored."""
    out = io.StringIO()
    writer = csv.writer(out, lineterminator="\r\n")
    writer.writerow(CSV_COLUMNS)
    written = 0
    for lib in active_libraries():
        local = lib_filters(f, lib)
        if local is None or written >= cap:
            continue
        con = connect(lib["path"])
        try:
            offset, total = 0, None
            while written < cap:
                part_total, books = _search_lib_once(con, lib, local, offset, 500)
                total = part_total if total is None else total
                if not books:
                    break
                for b in books:
                    writer.writerow([
                        b["libname"], b["title"], "; ".join(b["authors"]), b["series"],
                        b["series_index"] or "", b["publisher"], b["pubdate"] or "",
                        b["added"] or "", "; ".join(b["tags"]), "; ".join(b["languages"]),
                        "; ".join(b["formats"]), b["size"], b["rating"] or "",
                        f"{round(b['progress'] * 100)}%" if b["progress"] else "",
                        str(safe_book_dir(lib["path"], b["path"])) if b.get("path") else "",
                    ])
                    written += 1
                    if written >= cap:
                        break
                offset += len(books)
                if offset >= total:
                    break
        finally:
            con.close()
    return out.getvalue()


# Tags a book's comments use for structure. Anything else is unwrapped (its
# text kept) so a stray <font> or a pasted <table> cannot break the panel.
COMMENT_TAGS = {"p", "br", "hr", "a", "em", "i", "b", "strong", "u", "s",
                "small", "sub", "sup", "blockquote", "ul", "ol", "li", "div",
                "span", "q", "cite", "abbr", "code", "pre",
                "h1", "h2", "h3", "h4", "h5", "h6"}
LINK_SCHEMES = ("http://", "https://", "mailto:")
# Tags that already give their text a block of its own: inside one of these
# HTML's own whitespace rules are right.
TEXT_BLOCK_TAGS = {"p", "li", "ul", "ol", "blockquote", "pre",
                   "h1", "h2", "h3", "h4", "h5", "h6"}
# Tags that end a run of unmarked text.
BLOCK_TAGS = TEXT_BLOCK_TAGS | {"div", "hr"}


class _CommentsHTML(HTMLParser):
    """Keep the formatting comments were written with, drop the rest.

    Paragraphs, rules, lists, emphasis and links survive as they are; script
    and style bodies, images, inline CSS and event handlers never reach the
    page, so a pasted description can neither run anything nor point the app
    at a local file. Calibre keeps paragraphs as blank lines and leaves its
    source hard-wrapped, so text with no tags of its own becomes <p> runs with
    the soft wraps folded back into spaces.
    """

    def __init__(self) -> None:
        super().__init__(convert_charrefs=False)
        self.parts: list[str] = []
        self.stack: list[str | None] = []
        self.muted = 0
        self.loose = False  # an open <p> we added around unmarked text

    def _emit(self, text: str) -> None:
        if not self.muted:
            self.parts.append(text)

    def _close_loose(self) -> None:
        if self.loose:
            self.parts.append("</p>")
            self.loose = False

    def _start_loose(self) -> None:
        if not self.loose:
            self.parts.append("<p>")
            self.loose = True

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.muted += 1
            return
        if self.muted or tag not in COMMENT_TAGS:
            return
        if tag in BLOCK_TAGS:
            self._close_loose()
        if tag in ("br", "hr"):
            self._emit(f"<{tag}>")
            return
        if tag == "a":
            href = next((v for k, v in attrs if k == "href" and v), "")
            if not href.lower().startswith(LINK_SCHEMES):
                self.stack.append(None)  # nothing safe to open: keep the words
                return
            self.stack.append("a")
            self._emit(f'<a href="{html_mod.escape(href, quote=True)}" '
                       'target="_blank" rel="noopener noreferrer">')
            return
        self.stack.append(tag)
        self._emit(f"<{tag}>")

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.muted = max(0, self.muted - 1)
            return
        if self.muted or tag not in COMMENT_TAGS or tag in ("br", "hr"):
            return
        if tag in BLOCK_TAGS:
            self._close_loose()
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i] == tag:  # close anything opened after it too
                for open_tag in reversed(self.stack[i:]):
                    if open_tag:
                        self.parts.append(f"</{open_tag}>")
                del self.stack[i:]
                return

    def handle_data(self, data):
        if self.muted:
            return
        if any(t in TEXT_BLOCK_TAGS for t in self.stack if t):
            self._emit(html_mod.escape(data, quote=False))
            return
        text = data.replace("\r\n", "\n").replace("\r", "\n")
        paragraphs = [c for c in re.split(r"\n[ \t]*\n\s*", text) if c.strip()]
        for i, chunk in enumerate(paragraphs):
            chunk = re.sub(r"[ \t]*\n[ \t]*", " ", chunk)   # undo hard wraps
            chunk = re.sub(r"[ \t]{2,}", " ", chunk)
            if i:  # a blank line is a new paragraph, not a longer one
                self._close_loose()
            self._start_loose()
            self._emit(html_mod.escape(chunk, quote=False))

    def handle_entityref(self, name):
        self._emit(f"&{name};")

    def handle_charref(self, name):
        self._emit(f"&#{name};")

    def handle_comment(self, data):
        pass  # Calibre's "<!-- void -->" placeholder and stale markup notes


def comments_html(value: str | None) -> str:
    """The comments field as HTML the detail panel can show as written."""
    if not value:
        return ""
    out = _CommentsHTML()
    out.feed(value)
    out.close()
    out._close_loose()
    for tag in reversed(out.stack):
        if tag:
            out.parts.append(f"</{tag}>")
    text = re.sub(r"<p>\s*</p>", "", "".join(out.parts))  # empty paragraphs
    return text.strip()


def html_to_text(value: str | None) -> str:
    if not value:
        return ""
    text = value.replace("<!-- void -->", "")
    text = re.sub(r"(?i)<br\s*/?>", "\n", text)
    text = re.sub(r"(?i)</p\s*>", "\n\n", text)
    text = re.sub(r"<[^>]+>", "", text)
    text = (text.replace("&nbsp;", " ").replace("&amp;", "&").replace("&lt;", "<")
                .replace("&gt;", ">").replace("&quot;", '"').replace("&#39;", "'"))
    return re.sub(r"\n{3,}", "\n\n", text).strip()


RENDERABLE_DATA_EXTS = {".html", ".htm", ".md", ".markdown", ".txt"}
_SCRIPT_TAG_RE = re.compile(r"<\s*(script|iframe|object|embed|applet)\b[^>]*>.*?<\s*/\s*\1\s*>", re.I | re.S)
_SCRIPT_SELF_RE = re.compile(r"<\s*(script|iframe|object|embed|applet)\b[^>]*/?\s*>", re.I)
_EVENT_ATTR_RE = re.compile(r"""\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)""", re.I)
_BASE_TAG_RE = re.compile(r"<\s*base\b[^>]*>", re.I)
_META_REFRESH_RE = re.compile(
    r"<\s*meta\b[^>]*http-equiv\s*=\s*['\"]?\s*refresh['\"]?[^>]*>", re.I)
_TARGET_ATTR_RE = re.compile(r"\s+target\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)", re.I)
_REL_ATTR_RE = re.compile(r"\s+rel\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)", re.I)
_JS_URL_RE = re.compile(
    r'(\s(?:href|src)\s*=\s*["\'])(?:javascript|vbscript):[^"\']*(["\'])', re.I)
_NOOPENER_RE = re.compile(r"(<a\b)(?![^>]*\brel\s*=)", re.I)


def _list_book_data_files(book_dir: Path | None) -> list[dict]:
    """List extra files inside Calibre's book 'data' folder, flagging Chapter Summarizer summaries."""
    if not book_dir:
        return []
    data_dir = (Path(book_dir) / "data").resolve()
    if not data_dir.is_dir():
        return []
    try:
        found = []
        for p in data_dir.rglob("*"):
            if not p.is_file():
                continue
            rp = p.resolve()
            if rp == data_dir or data_dir not in rp.parents:
                continue
            rel = rp.relative_to(data_dir)
            if any(part.startswith(".") for part in rel.parts):
                continue
            rel_posix = rel.as_posix()
            low = rel_posix.lower()
            ext = p.suffix.lower()
            is_cs = (
                low.startswith("chapter_summarizer/")
                or (ext in RENDERABLE_DATA_EXTS and "summary" in p.name.lower())
            )
            found.append((0 if is_cs else 1, rel_posix.lower(), rel_posix,
                          p.name, p.stat().st_size,
                          "chapter_summarizer" if is_cs else "",
                          ext in RENDERABLE_DATA_EXTS))
        found.sort(key=lambda x: (x[0], x[1]))
        return [
            {"path": rel_posix, "name": name, "size": size,
             "kind": kind, "renderable": renderable}
            for _pri, _lk, rel_posix, name, size, kind, renderable in found[:200]
        ]
    except OSError:
        return []


def _sanitize_data_html(raw: str) -> str:
    """Strip active elements and event handlers before serving HTML under a sandboxed CSP."""
    cleaned = _SCRIPT_TAG_RE.sub("", raw or "")
    cleaned = _SCRIPT_SELF_RE.sub("", cleaned)
    cleaned = _BASE_TAG_RE.sub("", cleaned)
    cleaned = _META_REFRESH_RE.sub("", cleaned)
    cleaned = _EVENT_ATTR_RE.sub("", cleaned)
    cleaned = _TARGET_ATTR_RE.sub("", cleaned)
    cleaned = _REL_ATTR_RE.sub("", cleaned)
    cleaned = _JS_URL_RE.sub(r"\1#\2", cleaned)
    cleaned = _NOOPENER_RE.sub(r'\1 rel="noopener noreferrer"', cleaned)
    return cleaned


def _wrap_rendered_data_doc(title: str, body_html: str) -> str:
    """Wrap rendered Markdown or text from a book's data folder in a clean light/dark page."""
    esc_title = html_mod.escape(title or "Data file")
    return (
        "<!DOCTYPE html><html><head><meta charset=\"utf-8\">"
        "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
        f"<title>{esc_title}</title>"
        "<style>"
        ":root{color-scheme:light dark;}"
        "body{margin:0;padding:24px 20px;font:15px/1.65 -apple-system,BlinkMacSystemFont,"
        "'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background:#f7f6f2;color:#1f2328;}"
        "@media (prefers-color-scheme:dark){body{background:#151821;color:#d7e1ec;}"
        "code,pre{background:#1f2430;border-color:#324356;}blockquote{border-color:#4c6486;color:#b8c7d9;}}"
        "main{max-width:860px;margin:0 auto;}"
        "h1,h2,h3{line-height:1.3;margin-top:1.4em;}h1{margin-top:0;}"
        "pre{white-space:pre-wrap;word-wrap:break-word;padding:12px 14px;border-radius:8px;"
        "border:1px solid #d0d7de;background:#f0efe9;}"
        "code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.92em;}"
        "blockquote{margin:1em 0;padding:.2em 1em;border-left:3px solid #9aa7b8;color:#525e6d;}"
        "</style></head><body><main>"
        f"{body_html}"
        "</main></body></html>"
    )


def book_detail(lib: dict, book_id: int) -> dict | None:
    con = connect(lib["path"])
    try:
        row = con.execute(f"SELECT {BOOK_COLUMNS} FROM books b WHERE b.id=?",
                          (book_id,)).fetchone()
        if not row:
            return None
        book = book_dict(row, lib)
        extra = con.execute("SELECT text FROM comments WHERE book=?", (book_id,)).fetchone()
        raw_comments = extra["text"] if extra else ""
        book["description"] = html_to_text(raw_comments)
        book["description_html"] = comments_html(raw_comments)
        book["identifiers"] = {r["type"]: r["val"] for r in con.execute(
            "SELECT type, val FROM identifiers WHERE book=?", (book_id,))}
        book["files"] = []
        book_dir = safe_book_dir(lib["path"], row["path"])
        for r in con.execute("SELECT format, name, uncompressed_size FROM data WHERE book=? "
                             "ORDER BY format", (book_id,)):
            path = book_dir / f"{r['name']}.{r['format'].lower()}"
            book["files"].append({"format": r["format"], "size": r["uncompressed_size"],
                                  "exists": path.is_file()})
        book["folder_exists"] = book_dir.is_dir()
        # Extra data files from Calibre's "data" folder inside the book folder
        book["data_files"] = _list_book_data_files(book_dir)
        book["unread"] = book_id in set(unread_ids(lib))
        book["status"] = load_status().get(f"{lib['key']}:{book_id}", "")
        book["progress"], book["lastread"] = (
            (0.0, 0.0) if book["unread"] else
            reading_state(con, [book_id], lib).get(book_id, (0.0, 0.0)))
        book["series_books"] = []
        if book["series"]:
            for r in con.execute(
                    "SELECT b.id, b.title, b.series_index FROM books b "
                    "JOIN books_series_link l ON l.book=b.id "
                    "JOIN series s ON s.id=l.series WHERE s.name=? "
                    "ORDER BY b.series_index, b.sort COLLATE NOCASE LIMIT 300",
                    (book["series"],)):
                book["series_books"].append({"key": f"{lib['key']}:{r['id']}",
                                             "title": r["title"],
                                             "index": r["series_index"]})
        return book
    finally:
        con.close()


# --------------------------------------------------------------------------
# metadata editing through Calibre's own tool (calibredb)
# --------------------------------------------------------------------------
# The app itself still reads metadata.db in read-only mode. A metadata edit
# goes through "calibredb", so Calibre keeps its link tables, sort fields,
# search index and covers in step. The desktop app locks every library while
# it runs (and caches the database in memory), so Calibre is closed first.
# After the database edit, "calibredb embed_metadata" writes the same metadata
# into the book files (the EPUB OPF), so other readers see the new values too.

METADATA_LOCK = threading.Lock()


def calibre_running() -> bool:
    """True when the Calibre desktop app is running."""
    if os.name == "nt":
        try:
            out = subprocess.run(["tasklist", "/FI", "IMAGENAME eq calibre.exe", "/NH"],
                                 capture_output=True, timeout=10).stdout
        except Exception:
            return False
        return b"calibre.exe" in out.lower()
    try:
        return subprocess.run(["pgrep", "-x", "calibre"], capture_output=True,
                              timeout=5).returncode == 0
    except Exception:
        return False


def close_calibre() -> dict:
    """Close Calibre before a metadata edit. Try a normal close, then force it."""
    before = calibre_running()
    if not before:
        return {"running_before": False, "running": False, "forced": False}
    forced = False
    try:
        if os.name == "nt":
            # WM_CLOSE first: Calibre flushes its database on a normal close.
            subprocess.run(["taskkill", "/IM", "calibre.exe", "/T"],
                           capture_output=True, timeout=15)
            end = time.time() + 4
            while time.time() < end and calibre_running():
                time.sleep(0.3)
            if calibre_running():
                forced = True
                subprocess.run(["taskkill", "/IM", "calibre.exe", "/T", "/F"],
                               capture_output=True, timeout=15)
        elif sys.platform == "darwin":
            subprocess.run(["osascript", "-e", 'tell application "calibre" to quit'],
                           capture_output=True, timeout=10)
            end = time.time() + 4
            while time.time() < end and calibre_running():
                time.sleep(0.3)
            if calibre_running():
                forced = True
                subprocess.run(["pkill", "-x", "calibre"], capture_output=True, timeout=10)
        else:
            forced = True
            subprocess.run(["pkill", "-x", "calibre"], capture_output=True, timeout=10)
        end = time.time() + 6
        while time.time() < end and calibre_running():
            time.sleep(0.3)
    except Exception:
        pass
    return {"running_before": True, "running": calibre_running(), "forced": forced}


def metadata_status(library: str) -> dict:
    exe = find_tool("calibredb", load_config().get("calibredb") or None, library)
    return {"calibredb": exe, "calibre_running": calibre_running()}


SUGGEST_QUERIES = {
    "authors": "SELECT a.name AS v, COUNT(*) AS n FROM books_authors_link l "
               "JOIN authors a ON a.id=l.author GROUP BY a.id "
               "ORDER BY n DESC, a.name COLLATE NOCASE LIMIT ?",
    "series": "SELECT s.name AS v, COUNT(*) AS n FROM books_series_link l "
              "JOIN series s ON s.id=l.series GROUP BY s.id "
              "ORDER BY n DESC, s.name COLLATE NOCASE LIMIT ?",
    "tags": "SELECT t.name AS v, COUNT(*) AS n FROM books_tags_link l "
            "JOIN tags t ON t.id=l.tag GROUP BY t.id "
            "ORDER BY n DESC, t.name COLLATE NOCASE LIMIT ?",
    "publishers": "SELECT p.name AS v, COUNT(*) AS n FROM books_publishers_link l "
                  "JOIN publishers p ON p.id=l.publisher GROUP BY p.id "
                  "ORDER BY n DESC, p.name COLLATE NOCASE LIMIT ?",
    "languages": "SELECT lg.lang_code AS v, COUNT(*) AS n FROM books_languages_link l "
                 "JOIN languages lg ON lg.id=l.lang_code GROUP BY lg.id "
                 "ORDER BY n DESC LIMIT ?",
    "identifiers": "SELECT type AS v, COUNT(*) AS n FROM identifiers "
                   "GROUP BY type ORDER BY n DESC, type COLLATE NOCASE LIMIT ?",
}


def metadata_suggest(limit: int = 20000) -> dict:
    """Values already used in the active libraries, for the metadata form."""
    out = {name: [] for name in SUGGEST_QUERIES}
    seen = {name: set() for name in SUGGEST_QUERIES}
    invis = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]")
    for lib in active_libraries():
        try:
            con = connect(lib["path"])
        except Exception:
            continue
        try:
            for name, sql in SUGGEST_QUERIES.items():
                try:
                    rows = con.execute(sql, (limit,)).fetchall()
                except sqlite3.Error:
                    rows = []
                for r in rows:
                    if len(out[name]) >= limit:
                        break
                    value = invis.sub("", str(r["v"] or "")).strip()
                    if not value or value.lower() in seen[name]:
                        continue
                    seen[name].add(value.lower())
                    out[name].append(value)
        finally:
            con.close()
    for kind in ("isbn", "asin", "goodreads", "amazon", "doi", "google",
                 "mobi-asin", "url"):
        if kind not in seen["identifiers"]:
            out["identifiers"].append(kind)
    return out


def _run_calibredb(exe: str, args: list[str], timeout: int = 180) -> tuple[int, str]:
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0
    try:
        proc = subprocess.run([exe] + args, capture_output=True, timeout=timeout,
                              creationflags=flags)
    except subprocess.TimeoutExpired:
        return 1, "calibredb took too long and was stopped"
    except OSError as exc:
        return 1, str(exc)
    raw = (proc.stdout or b"") + b"\n" + (proc.stderr or b"")
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        text = raw.decode("mbcs", errors="replace") if os.name == "nt" \
            else raw.decode("utf-8", errors="replace")
    return proc.returncode, text.strip()


def _backup_library_db(lib: dict) -> str:
    """A consistent copy of metadata.db in backups/ before a metadata edit."""
    try:
        stamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
        folder = HERE / "backups" / f"metadata-edit-{stamp}-{lib['key']}"
        folder.mkdir(parents=True, exist_ok=True)
        dest_path = folder / "metadata.db"
        src = sqlite3.connect(f"file:{db_uri(lib['path'])}?mode=ro", uri=True, timeout=5)
        dst = sqlite3.connect(str(dest_path))
        try:
            src.backup(dst)
        finally:
            dst.close()
            src.close()
        return str(dest_path)
    except Exception:
        return ""


def _split_authors(value: str) -> list[str]:
    return [p.strip() for p in re.split(r"\s*&\s*", value or "") if p.strip()]


def _author_sort_default(authors: list[str]) -> str:
    out = []
    for name in authors:
        if "," in name:
            out.append(name.strip())
            continue
        parts = name.split()
        out.append(parts[-1] + ", " + " ".join(parts[:-1]) if len(parts) > 1 else name)
    return " & ".join(out)


def _text_to_html(value: str) -> str:
    """Plain text from the editor to the simple HTML Calibre keeps in comments."""
    text = (value or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text:
        return ""
    out = []
    for para in re.split(r"\n\s*\n", text):
        lines = [html_mod.escape(x.strip()) for x in para.split("\n") if x.strip()]
        if lines:
            out.append("<p>" + "<br>".join(lines) + "</p>")
    return "".join(out)


def metadata_fields(raw) -> dict[str, str]:
    """Check the editor values and return the calibredb --field name/value map."""
    if not isinstance(raw, dict):
        raise ValueError("bad metadata")

    def txt(key: str, limit: int) -> str:
        return str(raw.get(key) or "").replace("\x00", "").strip()[:limit]

    title = " ".join(txt("title", 1000).split())
    if not title:
        raise ValueError("A title is required.")
    authors = _split_authors(txt("authors", 1000))
    if not authors:
        raise ValueError("An author is required.")
    sort = " ".join(txt("sort", 1000).split()) or title
    author_sort = " ".join(txt("author_sort", 1000).split()) or _author_sort_default(authors)
    series = txt("series", 500)
    tags = list(dict.fromkeys(t.strip() for t in re.split(r"[,;]", txt("tags", 4000)) if t.strip()))
    langs = list(dict.fromkeys(t.strip().lower()
                               for t in re.split(r"[,;\s]+", txt("languages", 500)) if t.strip()))
    fields = {
        "title": title,
        "sort": sort,
        "authors": " & ".join(authors),
        "author_sort": author_sort,
        "series": series,
        "publisher": txt("publisher", 500),
        "tags": ", ".join(tags),
        "languages": ", ".join(langs),
        "comments": _text_to_html(txt("comments", 200000)),
    }
    if series:
        idx_raw = txt("series_index", 30) or "1"
        try:
            idx = float(idx_raw)
        except ValueError:
            raise ValueError("Series number must be a number.")
        if idx < 0 or idx > 100000:
            raise ValueError("Series number is out of range.")
        fields["series_index"] = ("%g" % idx)
    else:
        fields["series_index"] = "1"
    rating_raw = txt("rating", 10)
    if rating_raw:
        try:
            rating = float(rating_raw)
        except ValueError:
            raise ValueError("Rating must be a number from 0 to 5.")
        if rating < 0 or rating > 5:
            raise ValueError("Rating must be a number from 0 to 5.")
        fields["rating"] = str(int(round(rating)))
    else:
        fields["rating"] = "0"
    # Identifiers copied from shops often carry invisible bidi marks, for
    # example "asin \u200f: \u200eB07X39GYZV". Strip them before checking.
    invis = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]")
    ids = []
    for part in re.split(r"[,;\n]", txt("identifiers", 4000)):
        part = invis.sub("", part).strip()
        if not part:
            continue
        if ":" not in part:
            raise ValueError("Identifiers look like isbn:978..., goodreads:123")
        key, val = part.split(":", 1)
        key, val = invis.sub("", key).strip().lower(), invis.sub("", val).strip()
        if not key or not val or not re.match(r"^[a-z0-9_.-]+$", key):
            raise ValueError("Bad identifier: " + part)
        ids.append(f"{key}:{val}")
    fields["identifiers"] = ", ".join(ids)
    pub = txt("pubdate", 40)
    if pub:
        m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", pub)
        if not m:
            raise ValueError("Published date must be YYYY-MM-DD.")
        try:
            dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
        except ValueError:
            raise ValueError("Published date is not a valid date.")
        # Noon UTC keeps the day from moving in local time zones.
        fields["pubdate"] = f"{m.group(1)}-{m.group(2)}-{m.group(3)}T12:00:00+00:00"
    return fields


def edit_metadata(lib: dict, book_id: int, raw_fields) -> dict:
    fields = metadata_fields(raw_fields)
    lib_path = lib["path"]
    exe = find_tool("calibredb", load_config().get("calibredb") or None, lib_path)
    if not exe:
        raise RuntimeError("calibredb was not found. Install Calibre first.")
    with METADATA_LOCK:
        closed = close_calibre()
        if closed.get("running"):
            raise RuntimeError("Calibre is still running. Close it by hand and try again.")
        backup = _backup_library_db(lib)
        args = ["set_metadata", "--library-path", lib_path]
        for name, value in fields.items():
            args += ["--field", f"{name}:{value}"]
        args.append(str(book_id))
        code, out = _run_calibredb(exe, args)
        if code != 0:
            low = out.lower()
            if "running" in low or "lock" in low:
                raise RuntimeError("Calibre is still open and locks the library. Close it and try again.")
            raise RuntimeError("Calibre could not save the metadata: "
                               + (out[-600:] or "unknown error"))
        # Write the same metadata into the book files (EPUB OPF and others).
        code2, out2 = _run_calibredb(
            exe, ["embed_metadata", "--library-path", lib_path, str(book_id)])
        book = book_detail(lib, book_id)
        return {"ok": True, "book": book, "backup": backup,
                "closed_calibre": bool(closed.get("running_before")),
                "forced_close": bool(closed.get("forced")),
                "embedded": code2 == 0,
                "embed_error": "" if code2 == 0 else (out2[-400:] or "unknown error")}


# --------------------------------------------------------------------------
# library at a glance: read-only aggregate counts
# --------------------------------------------------------------------------


def do_stats() -> dict:
    libs = active_libraries()
    totals = {"books": 0, "authors": 0, "series": 0, "tags": 0,
              "publishers": 0, "languages": 0}
    formats: dict[str, int] = {}
    ratings: dict[int, int] = {}
    rated = 0
    undated = 0
    no_cover = 0
    no_tags = 0
    reading_started = 0
    reading_finished = 0
    by_library = []
    decades: dict[str, int] = {}
    for lib in libs:
        try:
            con = connect(lib["path"])
        except sqlite3.Error:
            continue
        try:
            n = con.execute("SELECT COUNT(*) FROM books").fetchone()[0]
            totals["books"] += n
            totals["authors"] += con.execute("SELECT COUNT(*) FROM authors").fetchone()[0]
            totals["series"] += con.execute("SELECT COUNT(*) FROM series").fetchone()[0]
            totals["tags"] += con.execute("SELECT COUNT(*) FROM tags").fetchone()[0]
            totals["publishers"] += con.execute("SELECT COUNT(*) FROM publishers").fetchone()[0]
            totals["languages"] += con.execute("SELECT COUNT(*) FROM languages").fetchone()[0]
            undated += con.execute(
                "SELECT COUNT(*) FROM books WHERE pubdate LIKE '0101%'").fetchone()[0]
            no_cover += con.execute(
                "SELECT COUNT(*) FROM books WHERE has_cover=0").fetchone()[0]
            no_tags += con.execute(
                "SELECT COUNT(*) FROM books b WHERE NOT EXISTS "
                "(SELECT 1 FROM books_tags_link l WHERE l.book=b.id)").fetchone()[0]
            for r in con.execute(
                    "SELECT r.rating AS rating, COUNT(*) AS n FROM books_ratings_link l "
                    "JOIN ratings r ON r.id=l.rating GROUP BY r.rating"):
                ratings[r["rating"]] = ratings.get(r["rating"], 0) + r["n"]
                rated += r["n"]
            for r in con.execute(
                    "SELECT d.format AS f, COUNT(DISTINCT d.book) AS n FROM data d GROUP BY d.format"):
                formats[r["f"]] = formats.get(r["f"], 0) + r["n"]
            for r in con.execute(
                    "SELECT substr(pubdate,1,4) AS y, COUNT(*) AS n FROM books "
                    "WHERE pubdate NOT LIKE '0101%' AND pubdate NOT LIKE '9999%' "
                    "GROUP BY y"):
                if r["y"] and r["y"].isdigit():
                    key = f"{(int(r['y']) // 10) * 10}s"
                    decades[key] = decades.get(key, 0) + r["n"]
            unread = set(unread_ids(lib))
            try:
                rows = con.execute(
                    "SELECT book, pos_frac FROM last_read_positions").fetchall()
                for r in rows:
                    if unread and r["book"] in unread:
                        continue  # marked unread here, so not in progress
                    p = r["pos_frac"] or 0.0
                    if p >= 0.98:
                        reading_finished += 1
                    elif p > 0.001:
                        reading_started += 1
            except sqlite3.Error:
                pass
            by_library.append({"name": lib["name"], "books": n})
        finally:
            con.close()
    return {
        "totals": totals,
        "formats": sorted(formats.items(), key=lambda kv: -kv[1]),
        "ratings": sorted(ratings.items()),
        "rated": rated,
        "undated": undated,
        "no_cover": no_cover,
        "no_tags": no_tags,
        "reading_started": reading_started,
        "reading_finished": reading_finished,
        "decades": sorted(decades.items(), reverse=True),
        "by_library": by_library,
        "libraries": len(libs),
    }


# --------------------------------------------------------------------------
# library review: duplicates, missing files, metadata gaps
# --------------------------------------------------------------------------


def _summaries(con: sqlite3.Connection, lib: dict, ids: list[int]) -> list[dict]:
    if not ids:
        return []
    marks = ",".join("?" * len(ids))
    rows = con.execute(f"SELECT {BOOK_COLUMNS} FROM books b "
                       f"WHERE b.id IN ({marks}) ORDER BY b.id", ids).fetchall()
    return [book_dict(r, lib) for r in rows]


def do_audit(limit: int = 120, files: bool = True) -> dict:
    """Read-only check of what Calibre has against what it claims to have.

    Nothing is written and no metadata is copied: every answer comes from the
    library's own database and the files Calibre itself points at.  files=False
    skips the disk walk, which is the only slow part on a cold drive.
    """
    libs = active_libraries()
    duplicates: list[dict] = []
    missing: list[dict] = []
    missing_total = 0
    gaps = {"no_tags": 0, "no_cover": 0, "undated": 0, "no_author": 0}

    for lib in libs:
        try:
            con = connect(lib["path"])
        except sqlite3.Error:
            continue
        try:
            for r in con.execute(
                    "SELECT lower(title) AS t, lower(author_sort) AS a, COUNT(*) AS n "
                    "FROM books GROUP BY t, a HAVING n > 1 LIMIT ?", (limit,)):
                ids = [x[0] for x in con.execute(
                    "SELECT id FROM books WHERE lower(title)=? AND lower(author_sort)=? "
                    "ORDER BY id LIMIT 12", (r["t"], r["a"]))]
                books = _summaries(con, lib, ids)
                if len(books) > 1:
                    duplicates.append({"reason": "same title and author", "books": books})
            for r in con.execute(
                    "SELECT val, COUNT(DISTINCT book) AS n FROM identifiers "
                    "WHERE type='isbn' GROUP BY val HAVING n > 1 LIMIT ?", (limit,)):
                ids = [x[0] for x in con.execute(
                    "SELECT book FROM identifiers WHERE type='isbn' AND val=? "
                    "ORDER BY book LIMIT 12", (r["val"],))]
                books = _summaries(con, lib, ids)
                if len(books) > 1:
                    duplicates.append({"reason": f"same ISBN {r['val']}",
                                       "books": books})

            if files:
                root = Path(lib["path"])
                for r in con.execute("SELECT b.id, b.title, b.path, d.format, d.name "
                                     "FROM data d JOIN books b ON b.id=d.book"):
                    if not r["path"] or ".." in r["path"]:
                        missing_total += 1
                        continue
                    target = root / r["path"] / f"{r['name']}.{r['format'].lower()}"
                    if target.is_file():
                        continue
                    missing_total += 1
                    if len(missing) < limit:
                        missing.append({"key": f"{lib['key']}:{r['id']}",
                                        "libname": lib["name"], "title": r["title"],
                                        "format": r["format"]})

            gaps["no_tags"] += con.execute(
                "SELECT COUNT(*) FROM books b WHERE NOT EXISTS "
                "(SELECT 1 FROM books_tags_link l WHERE l.book=b.id)").fetchone()[0]
            gaps["no_author"] += con.execute(
                "SELECT COUNT(*) FROM books b WHERE NOT EXISTS "
                "(SELECT 1 FROM books_authors_link l WHERE l.book=b.id)").fetchone()[0]
            gaps["no_cover"] += con.execute(
                "SELECT COUNT(*) FROM books WHERE has_cover=0").fetchone()[0]
            gaps["undated"] += con.execute(
                "SELECT COUNT(*) FROM books WHERE pubdate LIKE '0101%'").fetchone()[0]
        finally:
            con.close()

    return {"duplicates": duplicates, "missing": missing,
            "missing_total": missing_total, "gaps": gaps,
            "libraries": [lib["name"] for lib in libs]}


# --------------------------------------------------------------------------
# HTTP
# --------------------------------------------------------------------------

class Server(ThreadingHTTPServer):
    daemon_threads = True
    # Windows lets a second process bind a port that a plain SO_REUSEADDR
    # socket is already listening on; the older server then keeps answering
    # while the new one believes it has "started". SO_EXCLUSIVEADDRUSE (see
    # server_bind) makes that second bind fail out loud instead.
    allow_reuse_address = os.name != "nt"

    def server_bind(self):
        if _EXCLUSIVE_ADDR:
            self.socket.setsockopt(socket.SOL_SOCKET, _EXCLUSIVE_ADDR, 1)
        super().server_bind()

    def handle_error(self, request, client_address):
        """The browser hanging up mid-request is normal, not an error."""
        exc = sys.exc_info()[1]
        if isinstance(exc, (ConnectionResetError, ConnectionAbortedError,
                            BrokenPipeError, TimeoutError)):
            return
        super().handle_error(request, client_address)


class Handler(BaseHTTPRequestHandler):
    server_version = "CalibreCrawler/2.2"
    protocol_version = "HTTP/1.1"

    def handle_one_request(self):
        try:
            super().handle_one_request()
        except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
            self.close_connection = True

    def log_message(self, fmt, *args):  # quiet
        pass

    def _send(self, status: int, body: bytes, ctype: str, cache: str = "no-store",
              extra_headers: dict[str, str] | None = None):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        if extra_headers:
            for hk, hv in extra_headers.items():
                self.send_header(hk, hv)
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionAbortedError):
            pass

    def _json(self, obj, status: int = 200):
        self._send(status, json.dumps(obj).encode("utf-8"),
                   "application/json; charset=utf-8")

    def _error(self, status: int, message: str):
        self._json({"error": message}, status)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path, qs = parsed.path, urllib.parse.parse_qs(parsed.query)

        if path in ("/", "/index.html", "/shelves"):
            return self._send(200, (HERE / "index.html").read_bytes(),
                              "text/html; charset=utf-8")
        if path == "/favicon.svg":
            icon = HERE / "favicon.svg"
            if icon.is_file():
                return self._send(200, icon.read_bytes(), "image/svg+xml",
                                  cache="no-cache")
            return self._error(404, "no icon")
        if path == "/header-text.svg":
            mark = HERE / "header-text.svg"
            if mark.is_file():
                return self._send(200, mark.read_bytes(), "image/svg+xml",
                                  cache="no-cache")
            return self._error(404, "no wordmark")
        if path == "/api/reader/theme-images":
            images = []
            try:
                entries = [p for p in THEME_IMAGE_DIR.iterdir()
                           if p.is_file() and p.suffix.lower() in self._USER_TYPES]
                entries.sort(key=lambda p: p.stat().st_mtime, reverse=True)
                for p in entries[:100]:
                    images.append({"name": p.name,
                                   "url": "/user/theme-images/" +
                                          urllib.parse.quote(p.name),
                                   "bytes": p.stat().st_size})
            except OSError:
                images = []
            return self._json({"images": images})
        if path == "/api/state":
            return self._state()
        if path == "/api/search":
            return self._search(qs)
        if path == "/api/facets":
            return self._facets(qs)
        if path == "/api/searches":
            return self._json({"searches": load_searches()})
        if path == "/api/export":
            f = self._filters(qs)
            body = csv_export(f).encode("utf-8-sig")
            self.send_response(200)
            self.send_header("Content-Type", "text/csv; charset=utf-8")
            self.send_header("Content-Disposition",
                             'attachment; filename="calibre-crawler.csv"')
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionAbortedError):
                pass
            return
        if path == "/api/dict":
            return self._json(dict_lookup((qs.get("word") or [""])[0]))
        if path == "/api/dict/cards":
            return self._json(dict_cards((qs.get("word") or [""])[0]))
        if path == "/api/notes":
            try:
                return self._json(notes_search((qs.get("q") or [""])[0]))
            except sqlite3.Error as exc:
                return self._error(500, f"database error: {exc}")
        if path == "/api/stats":
            try:
                return self._json(do_stats())
            except sqlite3.Error as exc:
                return self._error(500, f"database error: {exc}")
        if path == "/api/audit":
            try:
                files = (qs.get("files") or ["1"])[0] != "0"
                return self._json(do_audit(files=files))
            except sqlite3.Error as exc:
                return self._error(500, f"database error: {exc}")
        if path == "/api/reader/translate":
            try:
                return self._json(book_reader.translate(
                    (qs.get("q") or [""])[0], (qs.get("tl") or ["hi"])[0]))
            except book_reader.Unsupported as exc:
                return self._error(502, str(exc))
        if path == "/api/reading-now":
            try:
                return self._json(reading_now())
            except sqlite3.Error as exc:
                return self._error(500, f"database error: {exc}")
        if path == "/api/shelves":
            try:
                return self._json(shelf_books())
            except sqlite3.Error as exc:
                return self._error(500, f"database error: {exc}")
        if path == "/api/books":
            try:
                raw = (qs.get("keys") or [""])[0]
                keys = [k for k in raw.split(",") if k.strip()]
                return self._json(books_by_keys(keys))
            except sqlite3.Error as exc:
                return self._error(500, f"database error: {exc}")
        if path == "/api/ui":
            return self._json({"state": load_ui_state()})
        if path == "/api/update-check":
            return self._json(check_for_update())
        if path == "/api/reading-record":
            return self._json(book_reader.reading_record())
        if path == "/api/user-data/export":
            try:
                body = user_data_zip()
            except Exception as exc:
                return self._error(500, f"could not export: {exc}")
            name = time.strftime("calibre-crawler-data-%Y%m%d.zip")
            return self._send_download(body, "application/zip", name)
        if path == "/api/reader/master-vocab":
            return self._json({"vocab": book_reader.master_vocab()})
        if path == "/api/reader/master-quotes":
            return self._json({"quotes": book_reader.master_quotes()})
        if path == "/api/reader/zettels":
            return self._json({"zettels": book_reader.zettels()})
        if path == "/api/reader/presets":
            return self._json({"presets": book_reader.reading_presets(),
                               "default": book_reader.DEFAULT_PRESET})
        if path == "/api/reader/export-zettels":
            fmt = (qs.get("fmt") or ["md"])[0]
            body, ctype, name = book_reader.export_zettels(fmt)
            raw = body if isinstance(body, bytes) else body.encode("utf-8")
            return self._send_download(raw, ctype, name)
        if path == "/api/reader/export-master":
            fmt = (qs.get("fmt") or ["anki"])[0]
            if fmt in ("quotes-md", "quotes-html", "quotes-epub"):
                body, ctype, name = book_reader.export_master_quotes(fmt)
                raw = body if isinstance(body, bytes) else body.encode("utf-8")
                return self._send_download(raw, ctype, name)
            body, ctype, name = book_reader.export_master_vocab(fmt)
            return self._send_download(body.encode("utf-8"), ctype, name)
        if path == "/api/reader/imports":
            return self._json(book_reader.imports_summary())
        if path.startswith("/api/reader/"):
            return self._reader(path[len("/api/reader/"):], qs)
        if path == "/notebook":
            page = HERE / "notebook.html"
            if not page.is_file():
                return self._error(404, "notebook page missing")
            return self._send(200, page.read_bytes(), "text/html; charset=utf-8")
        if path == "/reader":
            page = HERE / "reader.html"
            if not page.is_file():
                return self._error(404, "reader page missing")
            return self._send(200, page.read_bytes(), "text/html; charset=utf-8")
        if path in ("/guide", "/guide.html"):
            page = HERE / "guide.html"
            if not page.is_file():
                return self._error(404, "guide page missing")
            return self._send(200, page.read_bytes(), "text/html; charset=utf-8")
        if path == "/api/metadata/status":
            libs = active_libraries()
            return self._json(metadata_status(libs[0]["path"] if libs else str(HERE)))
        if path == "/api/metadata/suggest":
            return self._json(metadata_suggest())
        if path.startswith("/api/book/"):
            return self._detail(urllib.parse.unquote(path[len("/api/book/"):]))
        if path.startswith("/cover/"):
            return self._cover(urllib.parse.unquote(path[len("/cover/"):]))
        if path.startswith("/data/"):
            return self._data_file(urllib.parse.unquote(path[len("/data/"):]))
        if path.startswith("/data-view/"):
            return self._data_file_view(urllib.parse.unquote(path[len("/data-view/"):]))
        if path in ("/manifest.webmanifest", "/manifest.json"):
            f = HERE / "manifest.webmanifest"
            if f.is_file():
                return self._send(200, f.read_bytes(),
                                  "application/manifest+json; charset=utf-8",
                                  cache="no-cache")
            return self._error(404, "no manifest")
        if path == "/sw.js":
            f = HERE / "sw.js"
            if f.is_file():
                return self._send(200, f.read_bytes(),
                                  "application/javascript; charset=utf-8",
                                  cache="no-cache")
            return self._error(404, "no service worker")
        if path == "/offline.html":
            f = HERE / "offline.html"
            if f.is_file():
                return self._send(200, f.read_bytes(),
                                  "text/html; charset=utf-8")
            return self._error(404, "no offline page")
        if path == "/favicon.png":
            f = HERE / "favicon.png"
            if f.is_file():
                return self._send(200, f.read_bytes(), "image/png",
                                  cache="no-cache")
            return self._error(404, "no icon")
        if path.startswith("/user/"):
            return self._user_file(urllib.parse.unquote(path[len("/user/"):]))
        if path.startswith("/js/"):
            root = (HERE / "js").resolve()
            f = (root / urllib.parse.unquote(path[len("/js/"):])).resolve()
            if root not in f.parents or not f.is_file():
                return self._error(404, "no script")
            return self._send(200, f.read_bytes(),
                              "application/javascript; charset=utf-8",
                              cache="no-cache")
        if path.startswith("/thesaurus/"):
            root = (HERE / "thesaurus").resolve()
            f = (root / urllib.parse.unquote(path[len("/thesaurus/"):])).resolve()
            if root not in f.parents or not f.is_file():
                return self._error(404, "no thesaurus file")
            ctype = "application/json; charset=utf-8"
            if f.suffix.lower() == ".md":
                ctype = "text/markdown; charset=utf-8"
            elif f.suffix.lower() == ".txt":
                ctype = "text/plain; charset=utf-8"
            return self._send(200, f.read_bytes(), ctype, cache="no-cache")
        if path.startswith("/vendor/"):
            return self._vendor(urllib.parse.unquote(path[len("/vendor/"):]))
        return self._error(404, "not found")

    def do_POST(self):
        origin = self.headers.get("Origin")
        if origin and urllib.parse.urlparse(origin).netloc not in (
                f"127.0.0.1:{PORT}", f"localhost:{PORT}"):
            return self._error(403, "cross-origin request refused")
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        if path == "/api/reader/upload":
            name = (urllib.parse.parse_qs(parsed.query).get("name") or [""])[0]
            return self._reader_upload(name)
        if path == "/api/user-data/import":
            return self._user_data_import()
        if path == "/api/reader/theme-image":
            ext = (urllib.parse.parse_qs(parsed.query).get("ext") or [""])[0]
            return self._theme_image(ext)
        length = int(self.headers.get("Content-Length") or 0)
        try:
            payload = json.loads(self.rfile.read(length) or b"{}")
        except Exception:
            return self._error(400, "bad json")

        if path == "/api/reader/theme-image-delete":
            return self._theme_image_delete(payload)
        if path == "/api/open":
            target = str(payload.get("target", "viewer"))
            if target not in ("viewer", "editor", "folder", "datafolder"):
                return self._error(400, "unknown target")
            return self._json(launch(str(payload.get("key", "")), target,
                                     str(payload.get("format", ""))))
        if path == "/api/metadata/edit":
            return self._metadata_edit(payload)
        if path == "/api/settings":
            return self._set_settings(payload)
        if path == "/api/active":
            return self._set_active(payload)
        if path == "/api/libraries":
            return self._add_library(str(payload.get("path", "")))
        if path == "/api/rescan":
            return self._rescan()
        if path == "/api/searches":
            return self._searches_save(payload)
        if path == "/api/reading":
            return self._set_reading(payload)
        if path == "/api/shelves":
            return self._set_shelf(payload)
        if path == "/api/ui":
            return self._set_ui(payload)
        if path == "/api/reading-record":
            return self._add_reading_record(payload)
        if path == "/api/reading-record/books":
            return self._edit_reading_books(payload)
        if path == "/api/reader/presets":
            return self._reader_save_presets(payload)
        if path == "/api/reader/annotation":
            return self._reader_annotation(payload)
        if path == "/api/reader/card":
            return self._reader_card(payload)
        if path == "/api/reader/vocab":
            return self._reader_vocab(payload)
        if path == "/api/reader/master-vocab":
            return self._reader_master_vocab(payload)
        if path == "/api/reader/quote":
            return self._reader_quote(payload)
        if path == "/api/reader/master-quote":
            return self._reader_master_quote(payload)
        if path == "/api/reader/zettel":
            return self._reader_zettel(payload)
        if path == "/api/reader/note":
            return self._reader_note(payload)
        if path == "/api/reader/mindmap":
            return self._reader_mindmap(payload)
        if path == "/api/reader/summary":
            return self._reader_summary(payload)
        if path == "/api/reader/translate":
            return self._reader_translate(payload)
        if path == "/api/reader/tts":
            return self._reader_tts(payload)
        if path == "/api/reader/theme-export":
            return self._reader_theme_export(payload)
        if path == "/api/reader/tts/voices":
            return self._reader_tts_voices(payload)
        if path == "/api/reader/folds":
            return self._reader_folds(payload)
        if path == "/api/reader/position":
            return self._reader_position(payload)
        if path == "/api/reader/moon-sync":
            return self._reader_moon_sync(payload)
        if path == "/api/dict/batch":
            words = payload.get("words")
            if not isinstance(words, list):
                words = []
            return self._json(dict_batch(words))
        if path == "/api/reader/prefs":
            return self._reader_prefs(payload)
        if path == "/api/reader/close":
            return self._reader_close(payload)
        if path == "/api/reader/external":
            return self._reader_external(payload)
        if path == "/api/reader/clear-imports":
            return self._json({"ok": True, **book_reader.clear_imports()})
        if path == "/api/reader/browse":
            return self._reader_browse()
        if path == "/api/reader/moonimport":
            return self._reader_moonimport(payload)
        if path == "/api/reader/moon-open":
            opened = book_reader.pop_moon_open()
            key = str(opened.get("key") or "")
            if key and not valid_key(key):
                key = ""
            return self._json({"ok": True, "key": key})
        if path == "/api/reading-now":
            return self._set_reading_now(payload)
        if path == "/api/choose-browser":
            return self._choose_browser()
        return self._error(404, "not found")

    # -- metadata editing ------------------------------------------------
    def _metadata_edit(self, payload: dict):
        key = str(payload.get("key", ""))
        lib, book_id = parse_key(key)
        if not lib:
            return self._error(404, "unknown library")
        con = connect(lib["path"])
        try:
            found = con.execute("SELECT 1 FROM books WHERE id=?", (book_id,)).fetchone()
        finally:
            con.close()
        if not found:
            return self._error(404, "book not found")
        try:
            result = edit_metadata(lib, book_id, payload.get("fields"))
        except ValueError as exc:
            return self._error(400, str(exc))
        except RuntimeError as exc:
            return self._error(500, str(exc))
        return self._json(result)

    # -- state -----------------------------------------------------------
    def _state(self):
        prune_missing()
        counts_for(LIBRARIES)
        return self._json({
            "libraries": [{"key": lib["key"], "name": lib["name"],
                           "path": lib["path"], "books": lib["books"],
                           "source": lib.get("source") or "config",
                           "virtual": [{"name": n, "ok": q is not None}
                                       for n, q in
                                       calibre_virtual_libraries(lib).items()]}
                          for lib in LIBRARIES],
            "active": ACTIVE,
            "books": sum(lib["books"] for lib in active_libraries()),
            "tools": TOOLS,
            "viewers": resolve_viewers(load_config()),
            "pdf_viewer": load_config().get("pdf_viewer") or "calibre",
            "comic_viewer": comic_viewer_key(load_config()),
            "epub_reader": load_config().get("epub_reader") or "calibre",
            "epub_editor": load_config().get("epub_editor") or "calibre",
            "sigil_path": load_config().get("sigil_path") or "",
            "pdf_viewer_labels": PDF_VIEWERS,
            "comic_viewer_labels": COMIC_VIEWERS,
            "epub_reader_labels": EPUB_READERS,
            "roots": load_config().get("roots") or [],
            "calibre_config_dir": str(calibre_config_dir() or ""),
            "version": self.server_version,
            **instance_info(self.server.server_address[1]),
        })

    def _set_active(self, payload: dict):
        global ACTIVE
        keys = payload.get("keys", None)
        if keys is None:
            raw = payload.get("key", payload.get("active", "*"))
            if isinstance(raw, list):
                keys = raw
            else:
                keys = raw
        if keys == "*" or keys == ["*"]:
            ACTIVE = "*"
        elif isinstance(keys, list):
            valid = [k for k in keys if k != "*" and lib_by_key(k)]
            live_keys = [lib["key"] for lib in LIBRARIES if is_library(lib["path"])]
            if not keys:
                ACTIVE = []
            elif not valid:
                ACTIVE = []
            elif set(valid) >= set(live_keys):
                ACTIVE = "*"
            elif len(valid) == 1:
                ACTIVE = valid[0]
            else:
                ACTIVE = valid
        else:
            if keys != "*" and not lib_by_key(keys):
                return self._error(400, "unknown library")
            ACTIVE = keys
        cfg = load_config()
        cfg["active"] = ACTIVE
        save_config(cfg)
        return self._json({"ok": True, "active": ACTIVE})

    def _add_library(self, path: str):
        candidate = str(Path(path.strip().strip('"')).resolve())
        if not is_library(candidate):
            return self._error(400, "that folder has no metadata.db")
        if not any(lib["path"].lower() == candidate.lower() for lib in LIBRARIES):
            lib = {"path": candidate, "key": lib_key(candidate),
                   "name": library_name(candidate), "books": 0, "source": "manual"}
            counts_for([lib])
            LIBRARIES.append(lib)
        cfg = load_config()
        save_config(cfg)
        return self._json({"ok": True, "libraries": LIBRARIES})

    def _rescan(self):
        cfg = load_config()
        fresh = resolve_libraries(cfg)
        known = {lib["path"].lower() for lib in fresh}
        for lib in LIBRARIES:  # keep libraries added by hand, if they still exist
            if lib["path"].lower() not in known and is_library(lib["path"]):
                fresh.append(lib)
                known.add(lib["path"].lower())
        counts_for(fresh)
        FALLBACK_TS.clear()  # folder dates may have moved
        LIBRARIES[:] = fresh
        save_config(cfg)  # save_config writes LIBRARIES back into config.json
        return self._state()

    def _choose_browser(self):
        """Open a console that lets the user pick which browser opens the app."""
        try:
            if os.name == "nt":
                subprocess.Popen(
                    ["cmd", "/c", "start", "", str(HERE / "choose-browser.bat")],
                    cwd=str(HERE), close_fds=True)
            else:
                return self._error(501, "browser picking is Windows-only")
        except OSError as exc:
            return self._error(500, str(exc))
        return self._json({"ok": True})

    def _set_settings(self, payload):
        cfg = load_config()
        if "pdf_viewer" in payload:
            key = str(payload["pdf_viewer"])
            if key not in PDF_VIEWERS:
                return self._error(400, "unknown pdf viewer")
            cfg["pdf_viewer"] = key
        if "comic_viewer" in payload:
            key = str(payload["comic_viewer"])
            if key not in COMIC_VIEWERS:
                return self._error(400, "unknown comic viewer")
            cfg["comic_viewer"] = key
        if "epub_reader" in payload:
            key = str(payload["epub_reader"])
            if key not in EPUB_READERS:
                return self._error(400, "unknown epub reader")
            cfg["epub_reader"] = key
        if "epub_editor" in payload:
            key = str(payload["epub_editor"])
            if key not in ("calibre", "sigil"):
                return self._error(400, "unknown editor")
            cfg["epub_editor"] = key
        if "sigil_path" in payload:
            cfg["sigil_path"] = str(payload["sigil_path"]).strip()
            VIEWER_CACHE.pop("sigil", None)
        save_config(cfg)
        return self._json({"ok": True, "viewers": resolve_viewers(cfg),
                           "pdf_viewer": cfg.get("pdf_viewer"),
                           "comic_viewer": cfg.get("comic_viewer"),
                           "epub_reader": cfg.get("epub_reader"),
                           "epub_editor": cfg.get("epub_editor"),
                           "sigil_path": cfg.get("sigil_path", "")})

    # -- saved searches --------------------------------------------------
    def _searches_save(self, payload):
        action = str(payload.get("action", "save"))
        name = str(payload.get("name", "")).strip()[:80]
        if not name:
            return self._error(400, "a name is required")
        items = [s for s in load_searches()
                 if s.get("name", "").lower() != name.lower()]
        if action != "delete":
            items.insert(0, {"name": name,
                             "query": str(payload.get("query", ""))[:4000],
                             "lib": str(payload.get("lib", "*") or "*")})
            items = items[:200]
        try:
            SEARCHES_PATH.write_text(json.dumps(items, indent=2), encoding="utf-8")
        except OSError as exc:
            return self._error(500, f"could not save: {exc}")
        return self._json({"ok": True, "searches": items})

    # -- reading marks ---------------------------------------------------
    def _set_reading(self, payload):
        """Mark a book unread / restore it. Only unread.json is written."""
        key = str(payload.get("key", ""))
        if payload.get("all"):
            f = self._filters(urllib.parse.parse_qs(str(payload.get("query", ""))))
            try:
                marked = mark_all_unread(f)
            except sqlite3.Error as exc:
                return self._error(500, f"database error: {exc}")
            return self._json({"ok": True, "marked": marked})
        if key.startswith("ext:"):
            # A book opened from this computer: only its reading marks apply.
            if not book_reader.external_target(key):
                return self._error(404, "book not found")
            if "status" in payload:
                value = str(payload.get("status") or "").strip().lower()
                if value and value not in STATUS_LABELS:
                    return self._error(400, "unknown reading status")
                try:
                    value = set_status(key, value)
                except OSError as exc:
                    return self._error(500, f"could not save: {exc}")
                return self._json({"ok": True, "key": key, "status": value})
            on = payload.get("unread") in (True, 1, "1", "true")
            try:
                on = set_unread(key, on)
            except OSError as exc:
                return self._error(500, f"could not save: {exc}")
            return self._json({"ok": True, "key": key, "unread": on})
        lib, book_id = parse_key(key)
        if not lib:
            return self._error(404, "unknown library")
        con = connect(lib["path"])
        try:
            found = con.execute("SELECT 1 FROM books WHERE id=?", (book_id,)).fetchone()
        finally:
            con.close()
        if not found:
            return self._error(404, "book not found")
        if "status" in payload:
            value = str(payload.get("status") or "").strip().lower()
            if value and value not in STATUS_LABELS:
                return self._error(400, "unknown reading status")
            try:
                value = set_status(f"{lib['key']}:{book_id}", value)
            except OSError as exc:
                return self._error(500, f"could not save: {exc}")
            return self._json({"ok": True, "key": key, "status": value})
        on = payload.get("unread") in (True, 1, "1", "true")
        try:
            on = set_unread(f"{lib['key']}:{book_id}", on)
        except OSError as exc:
            return self._error(500, f"could not save: {exc}")
        return self._json({"ok": True, "key": key, "unread": on})

    def _add_reading_record(self, payload):
        try:
            sec = float(payload.get("seconds") or 0)
            pg = int(payload.get("pages") or 0)
            wd = int(payload.get("words") or 0)
        except (TypeError, ValueError):
            return self._error(400, "bad record values")
        try:
            return self._json({"ok": True, **book_reader.add_reading(
                sec, pg, key=payload.get("key"), title=payload.get("title"),
                words=wd)})
        except OSError as exc:
            return self._error(500, f"could not save: {exc}")

    def _edit_reading_books(self, payload):
        try:
            return self._json({"ok": True, **book_reader.edit_record_books(
                payload.get("op"), payload.get("key"), payload.get("to"))})
        except ValueError as exc:
            return self._error(400, str(exc))
        except OSError as exc:
            return self._error(500, f"could not save: {exc}")

    # -- saved page state -------------------------------------------------
    def _set_ui(self, payload):
        """Store the library's or the reader's last state for this user."""
        section = str(payload.get("section", ""))
        if section not in ("library", "reader"):
            return self._error(400, "unknown section")
        value = payload.get("state")
        if not isinstance(value, dict):
            return self._error(400, "state must be an object")
        try:
            if len(json.dumps(value)) > 200_000:
                return self._error(413, "state too large")
            data = save_ui_state(section, value)
        except (OSError, ValueError) as exc:
            return self._error(500, f"could not save: {exc}")
        return self._json({"ok": True, "state": data})

    # -- favourites / to be read -----------------------------------------
    def _set_shelf(self, payload):
        """Add a book to a shelf, take it out again, or set Read dates."""
        key = str(payload.get("key", ""))
        lib, book_id = parse_key(key)
        if not lib:
            return self._error(404, "unknown library")
        con = connect(lib["path"])
        try:
            found = con.execute("SELECT 1 FROM books WHERE id=?", (book_id,)).fetchone()
        finally:
            con.close()
        if not found:
            return self._error(404, "book not found")
        if "start" in payload or "finish" in payload:
            try:
                dates = set_read_dates(key, payload.get("start"),
                                       payload.get("finish"))
            except ValueError as exc:
                return self._error(400, str(exc))
            except OSError as exc:
                return self._error(500, f"could not save: {exc}")
            return self._json({"ok": True, "key": key, "readDates": dates})
        shelf = str(payload.get("shelf", ""))
        if shelf not in SHELF_LABELS:
            return self._error(400, f"unknown shelf: {shelf}")
        on = payload.get("on") in (True, 1, "1", "true")
        try:
            on = set_shelf(key, shelf, on)
        except OSError as exc:
            return self._error(500, f"could not save: {exc}")
        if shelf == "read" and on:
            # A book marked read leaves Continue reading, as with Finish.
            try:
                book_reader.set_finished(key, True)
            except OSError:
                pass
        return self._json({"ok": True, "key": key, "shelf": shelf, "on": on})

    # -- reader ----------------------------------------------------------
    def _reader(self, what: str, qs):
        if what == "random-book":
            return self._random_book(qs)
        key = (qs.get("key") or [""])[0]
        target = book_target(key, (qs.get("bfmt") or [""])[0])
        if not target:
            return self._error(404, "book not found")
        if what == "state":
            return self._json({"key": key, "state": book_reader.book_state(key)})
        if what == "moon-import":
            try:
                import moon_import as _mi
                from pathlib import Path as _P
                moon = _P.home() / "Dropbox" / "Apps" / "Books" / ".Moon+"
                if moon.is_dir():
                    _mi.sync_for_key(key, moon, False)
            except Exception as exc:
                return self._json({"ok": False, "error": str(exc)})
            return self._json({"ok": True, "state": book_reader.book_state(key)})
        if what == "notebook":
            # The notebook must open even when this book has no file our
            # reader can use, so the contents list is optional.
            chapters = []
            if target["fmt"]:
                try:
                    book = book_reader.open_book(target["fmt"], target["path"])
                    chapters = [{"n": c["n"], "title": c.get("title") or ""}
                                for c in book.chapters]
                except book_reader.Unsupported:
                    chapters = []
            summary = book_reader.book_state(key)["summary"]
            summary["overview_html"] = book_reader.md_to_html(summary["overview"])
            for item in summary["chapters"]:
                item["html"] = book_reader.md_to_html(item["text"])
            data_files = _list_book_data_files(target.get("book_dir")) if target.get("book_dir") else []
            return self._json({"key": key, "title": target["title"],
                               "authors": target["authors"],
                               "chapters": chapters, "summary": summary,
                               "data_files": data_files})
        if what == "mindmap":
            scope = (qs.get("scope") or ["book"])[0]
            return self._json({"ok": True,
                               "scope": book_reader._scope_name(scope),
                               "mindmap": book_reader.mindmap(key, scope),
                               "mindmaps": book_reader.mindmaps(key)})
        if what == "export-mindmap":
            fmt = (qs.get("fmt") or ["pdf"])[0].strip().lower()
            if fmt != "pdf":
                return self._error(400, "mind map export serves PDF here")
            scope = (qs.get("scope") or ["book"])[0]
            orient = (qs.get("orient") or ["landscape"])[0]
            data, name = book_reader.export_mindmap_pdf(key, target, scope, orient)
            return self._send_download(data, "application/pdf", name)
        if what == "export":
            fmt = (qs.get("fmt") or ["md"])[0]
            if fmt in ("quotes-md", "quotes-html", "quotes-epub"):
                body, ctype, name = book_reader.export_quotes(key, target, fmt)
                raw = body if isinstance(body, bytes) else body.encode("utf-8")
                return self._send_download(raw, ctype, name)
            if fmt == "summary-epub":
                # An EPUB is a zip: bytes, not text.
                return self._send_download(
                    book_reader.export_summary_epub(key, target),
                    "application/epub+zip", book_reader.summary_epub_name(target))
            body, ctype, name = book_reader.export(key, target, fmt)
            # A page opened in a new tab must show, not download.
            if (qs.get("inline") or [""])[0] == "1" and ctype.startswith("text/html"):
                return self._send(200, body.encode("utf-8"), ctype)
            return self._send_download(body.encode("utf-8"), ctype, name)
        if not target["fmt"]:
            return self._error(422, "this book has no EPUB, AZW3, MOBI or PDF file")
        if what == "file":
            path = target["path"]
            if target["fmt"] != "PDF" or not path.is_file():
                return self._error(404, "no file")
            return self._pdf_file(path)
        try:
            book = book_reader.open_book(target["fmt"], target["path"])
            if what == "manifest":
                return self._json(book_reader.manifest(book, key, target))
            if what == "style":
                css = book.stylesheet(key) if hasattr(book, "stylesheet") else ""
                return self._send(200, css.encode("utf-8"),
                                  "text/css; charset=utf-8", cache="no-store")
            if what == "chapter":
                try:
                    n = int((qs.get("n") or ["1"])[0])
                except ValueError:
                    n = 1
                try:
                    body = book.chapter_html(n)
                except book_reader.Unsupported as exc:
                    return self._error(404, str(exc))
                title = next((c["title"] for c in book.chapters if c["n"] == n), "")
                css = book.chapter_css(n, key) if hasattr(book, "chapter_css") else ""
                body_class = book.body_class(n) if hasattr(book, "body_class") else ""
                return self._json({"n": n, "title": title, "html": body,
                                   "css": css, "body_class": body_class})
            if what == "search":
                q = (qs.get("q") or [""])[0].strip()
                mode = (qs.get("mode") or ["contains"])[0].strip().lower()
                case = (qs.get("case") or ["0"])[0].strip() == "1"
                if not q:
                    return self._json({"q": "", "results": []})
                try:
                    book = book_reader.open_book(target["fmt"], target["path"])
                except book_reader.Unsupported as exc:
                    return self._error(422, str(exc))
                results = []
                for ch in book.chapters:
                    n = ch["n"]
                    try:
                        html = book.chapter_html(n)
                    except book_reader.Unsupported:
                        continue
                    text = re.sub(r"<[^>]+>", " ", html)
                    # Some catalogues double-escape entities; settle them before
                    # previews show the text.
                    text = html_mod.unescape(html_mod.unescape(text))
                    text = re.sub(r"\s+", " ", text).strip()
                    cnt = _count_matches(text, q, mode, case)
                    if cnt > 0:
                        # snippet around first match
                        idx = _first_match_index(text, q, mode, case)
                        if idx is None: idx = 0
                        start = max(0, idx - 80)
                        end = min(len(text), idx + len(q) + 80)
                        results.append({"n": n, "title": ch.get("title", ""),
                                        "count": cnt,
                                        "snippet": text[start:end],
                                        "snippets": _match_snippets(
                                            text, q, mode, case)})
                return self._json({"q": q, "results": results})
            if what == "asset":
                rel = (qs.get("p") or [""])[0]
                data, ctype = book.asset(rel)
                if not data:
                    return self._error(404, "no such image")
                return self._send(200, data, ctype, cache="public, max-age=86400")
        except book_reader.Unsupported as exc:
            return self._error(422, str(exc))
        return self._error(404, "not found")

    def _pdf_file(self, path: Path):
        """The PDF itself, with byte ranges so the page reader can stream it.

        PDF.js asks for one chunk at a time (64 KB by default); refetching a
        200 MB scan whole just to turn to page 2 would be wasteful.
        """
        try:
            size = path.stat().st_size
        except OSError:
            return self._error(404, "no file")
        start, end, status = 0, size - 1, 200
        raw = self.headers.get("Range") or ""
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", raw.strip())
        if m and (m.group(1) or m.group(2)):
            if m.group(1):
                start = int(m.group(1))
                end = int(m.group(2)) if m.group(2) else size - 1
            else:
                start = max(0, size - int(m.group(2)))
            end = min(end, size - 1)
            if start <= end:
                status = 206
            else:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
        length = max(0, end - start + 1)
        self.send_response(status)
        self.send_header("Content-Type", "application/pdf")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(length))
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Disposition", 'inline; filename="book.pdf"')
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            with path.open("rb") as fh:
                fh.seek(start)
                left = length
                while left > 0:
                    chunk = fh.read(min(256 * 1024, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionAbortedError):
            pass

    def _send_download(self, body: bytes, ctype: str, filename: str):
        ascii_name = re.sub(r"[^A-Za-z0-9._ -]", "_", filename) or "notes.txt"
        quoted = urllib.parse.quote(filename)
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Content-Disposition",
                         f"attachment; filename=\"{ascii_name}\"; "
                         f"filename*=UTF-8''{quoted}")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionAbortedError):
            pass

    def _reader_theme_export(self, payload):
        try:
            body, filename = build_mrthemes(payload)
        except Exception as exc:
            return self._error(400, f"could not build theme: {exc}")
        return self._send_download(body, "application/octet-stream", filename)

    def _reader_save_presets(self, payload):
        try:
            presets = book_reader.save_custom_presets(payload.get("presets") or [])
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))
        return self._json({"ok": True, "presets": presets,
                           "default": book_reader.DEFAULT_PRESET})

    def _reader_annotation(self, payload):
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        op = str(payload.get("op") or "add")
        try:
            if op == "add":
                book_reader.add_annotation(key, payload.get("ann") or {})
            elif op == "update":
                done = book_reader.update_annotation(
                    key, str(payload.get("id", "")), payload.get("patch") or {})
                if not done:
                    return self._error(404, "no such highlight")
            elif op == "delete":
                book_reader.delete_annotation(key, str(payload.get("id", "")))
            else:
                return self._error(400, "unknown operation")
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))
        return self._json({"ok": True, "state": book_reader.book_state(key)})

    def _reader_card(self, payload):
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        op = str(payload.get("op") or "add")
        try:
            if op == "add":
                book_reader.add_card(key, payload.get("card") or {})
            elif op == "update":
                done = book_reader.update_card(
                    key, str(payload.get("id", "")), payload.get("patch") or {})
                if not done:
                    return self._error(404, "no such card")
            elif op == "delete":
                book_reader.delete_card(key, str(payload.get("id", "")))
            elif op == "review":
                book_reader.review_card(key, str(payload.get("id", "")),
                                      str(payload.get("grade") or "good"))
            else:
                return self._error(400, "unknown operation")
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))
        return self._json({"ok": True, "state": book_reader.book_state(key)})

    def _reader_vocab(self, payload):
        """The vocabulary deck: a word as the question, its meaning as the answer."""
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        op = str(payload.get("op") or "add")
        card = None
        try:
            if op == "add":
                card = book_reader.add_vocab(key, payload.get("card") or {})
            elif op == "delete":
                book_reader.delete_vocab(key, str(payload.get("id", "")))
            elif op == "review":
                book_reader.review_vocab(key, str(payload.get("id", "")),
                                       str(payload.get("grade") or "good"))
            else:
                return self._error(400, "unknown operation")
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))
        return self._json({"ok": True, "card": card,
                           "state": book_reader.book_state(key)})

    def _reader_master_vocab(self, payload):
        """The master vocabulary list across all books."""
        op = str(payload.get("op") or "list")
        card = None
        copied = None
        try:
            if op == "add":
                card = book_reader.add_master_vocab(
                    payload.get("card") or {}, payload.get("source") or "")
            elif op == "from-book":
                # A word picked in the book (or the whole book's list) is
                # copied over only when the reader asks for it.
                key = str(payload.get("key", ""))
                if not valid_key(key):
                    return self._error(404, "unknown book")
                copied = book_reader.add_master_from_book(
                    key, str(payload.get("id") or ""),
                    str(payload.get("book") or ""))
            elif op == "delete":
                book_reader.delete_master_vocab(str(payload.get("id", "")))
            elif op == "review":
                book_reader.review_master_vocab(str(payload.get("id", "")),
                                              str(payload.get("grade") or "good"))
            elif op != "list":
                return self._error(400, "unknown operation")
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))
        return self._json({"ok": True, "card": card, "copied": copied,
                           "vocab": book_reader.master_vocab()})

    def _reader_quote(self, payload):
        """The book's kept quotes: best things said, with an optional speaker."""
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        op = str(payload.get("op") or "add")
        quote = None
        try:
            if op == "add":
                quote = book_reader.add_quote(key, payload.get("quote") or {})
            elif op == "update":
                quote = book_reader.update_quote(
                    key, str(payload.get("id", "")), payload.get("quote") or {})
                if not quote:
                    return self._error(404, "no such quote")
            elif op == "delete":
                book_reader.delete_quote(key, str(payload.get("id", "")))
            else:
                return self._error(400, "unknown operation")
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))
        return self._json({"ok": True, "quote": quote,
                           "state": book_reader.book_state(key)})

    def _reader_master_quote(self, payload):
        """The master quote list across all books."""
        op = str(payload.get("op") or "list")
        copied = None
        try:
            if op == "from-book":
                key = str(payload.get("key", ""))
                if not valid_key(key):
                    return self._error(404, "unknown book")
                copied = book_reader.add_master_from_quotes(
                    key, str(payload.get("id") or ""),
                    str(payload.get("book") or ""))
            elif op == "delete":
                book_reader.delete_master_quote(str(payload.get("id", "")))
            elif op != "list":
                return self._error(400, "unknown operation")
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))
        return self._json({"ok": True, "copied": copied,
                           "quotes": book_reader.master_quotes()})

    def _reader_zettel(self, payload):
        """Zettelkasten notes kept across all books."""
        op = str(payload.get("op") or "add")
        try:
            if op == "add":
                z = book_reader.add_zettel(payload.get("zettel") or {})
                return self._json({"ok": True, "zettel": z,
                                   "zettels": book_reader.zettels()})
            if op == "update":
                z = book_reader.update_zettel(str(payload.get("id") or ""),
                                              payload.get("patch") or {})
                return self._json({"ok": True, "zettel": z,
                                   "zettels": book_reader.zettels()})
            if op == "delete":
                book_reader.delete_zettel(str(payload.get("id") or ""))
                return self._json({"ok": True, "zettels": book_reader.zettels()})
            if op == "link":
                a = str(payload.get("from") or "")
                b = str(payload.get("to") or "")
                if not a or not b or a == b:
                    return self._error(400, "bad link")
                # Store the link on the 'from' zettel.
                z = book_reader.update_zettel(a, {"links":
                    (next((x for x in book_reader.zettels()
                           if x.get("id") == a), {}) or {}).get("links", []) + [b]})
                # dedupe
                if z:
                    z["links"] = list(dict.fromkeys(z.get("links") or []))
                    book_reader.update_zettel(a, {"links": z["links"]})
                return self._json({"ok": True, "zettels": book_reader.zettels()})
            if op == "unlink":
                a = str(payload.get("from") or "")
                b = str(payload.get("to") or "")
                z = next((x for x in book_reader.zettels() if x.get("id") == a), None)
                if z:
                    nl = [x for x in (z.get("links") or []) if x != b]
                    book_reader.update_zettel(a, {"links": nl})
                return self._json({"ok": True, "zettels": book_reader.zettels()})
            if op != "list":
                return self._error(400, "unknown operation")
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))
        return self._json({"ok": True, "zettels": book_reader.zettels()})

    def _reader_note(self, payload):
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        op = str(payload.get("op") or "add")
        try:
            if op == "add":
                book_reader.add_note(key, payload.get("note") or {})
            elif op == "delete":
                book_reader.delete_note(key, str(payload.get("id", "")))
            else:
                return self._error(400, "unknown operation")
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))
        return self._json({"ok": True, "state": book_reader.book_state(key)})

    def _reader_mindmap(self, payload):
        """Save, delete or clear a mind map (reader-state.json, like notes)."""
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        op = str(payload.get("op") or "save")
        scope = str(payload.get("scope") or "book")
        try:
            if op == "save":
                mp = book_reader.save_mindmap(key, payload.get("mindmap") or {}, scope)
            elif op == "delete":
                mp = book_reader.delete_mindmap_node(
                    key, str(payload.get("id") or ""), scope)
            elif op == "clear":
                mp = book_reader.save_mindmap(key, {"nodes": []}, scope)
            else:
                return self._error(400, "unknown operation")
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))
        return self._json({"ok": True,
                           "scope": book_reader._scope_name(scope),
                           "mindmap": mp,
                           "mindmaps": book_reader.mindmaps(key),
                           "state": book_reader.book_state(key)})

    def _reader_translate(self, payload):
        """Translate a passage. POST, so a whole page fits without a long URL."""
        try:
            return self._json(book_reader.translate(str(payload.get("text") or ""),
                                                    str(payload.get("lang") or "hi")))
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))

    def _reader_tts_voices(self, payload):
        """Voices for one read-aloud engine."""
        try:
            voices = tts_reader.list_voices(str(payload.get("engine") or "edge"))
        except Exception as exc:
            return self._error(500, "TTS voices failed: " + str(exc)[:160])
        return self._json({"ok": True, "voices": voices})

    def _reader_tts(self, payload):
        """Read-aloud audio from Edge, Kokoro (local) or Azure."""
        try:
            speed = float(payload.get("speed") or 1.0)
        except (TypeError, ValueError):
            speed = 1.0
        speed = max(0.5, min(2.0, speed))
        try:
            audio, ctype, timing = tts_reader.synthesize(
                str(payload.get("engine") or "edge"),
                str(payload.get("text") or ""),
                str(payload.get("voice") or ""),
                speed)
        except tts_reader.TTSError as exc:
            return self._error(400, str(exc))
        except Exception as exc:
            return self._error(500, "TTS failed: " + str(exc)[:160])
        timing_header = ""
        if timing:
            try:
                timing_header = base64.b64encode(
                    json.dumps(timing, ensure_ascii=False).encode("utf-8")
                ).decode("ascii")
            except Exception:
                timing_header = ""
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(audio)))
        self.send_header("Cache-Control", "no-store")
        if timing_header:
            self.send_header("X-TTS-Timing", timing_header)
        self.end_headers()
        try:
            self.wfile.write(audio)
        except (BrokenPipeError, ConnectionAbortedError):
            pass

    def _reader_summary(self, payload):
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        op = str(payload.get("op") or "chapter")
        try:
            if op == "chapter":
                book_reader.save_summary_chapter(key, payload.get("summary") or {})
            elif op == "chapter-delete":
                book_reader.delete_summary_chapter(key, str(payload.get("id", "")))
            elif op == "overview":
                book_reader.save_summary_overview(key, str(payload.get("text") or ""))
            else:
                return self._error(400, "unknown operation")
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))
        return self._json({"ok": True, "state": book_reader.book_state(key)})

    def _reader_moonimport(self, payload):
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        try:
            raw = base64.b64decode(payload.get("content", "") or "")
        except Exception:
            return self._error(400, "bad content")
        text = None
        for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
            try:
                text = raw.decode(enc); break
            except Exception:
                continue
        if text is None:
            return self._error(400, "decode failed")
        lines = text.splitlines()
        i = 0
        while i < len(lines) and lines[i].strip() != "":
            i += 1
        while i < len(lines) and lines[i].strip() == "":
            i += 1
        color_map = {"0": "yellow", "1": "green", "2": "blue", "3": "pink"}
        imported = 0
        blocks = []
        cur_block = []
        for ln in lines[i:]:
            if ln.strip() == "":
                if cur_block:
                    blocks.append(cur_block); cur_block = []
            else:
                cur_block.append(ln)
        if cur_block:
            blocks.append(cur_block)
        existing = set()
        def _do(ent):
            nonlocal imported
            ent.setdefault("annotations", [])
            existing.update(a.get("text", "") for a in ent["annotations"])
            for b in blocks:
                hl = b[0].strip()
                if not hl or hl in existing:
                    continue
                color = color_map.get(
                    (b[1].strip() if len(b) > 1 else "0"), "yellow")
                note = ""
                if len(b) > 2:
                    note = " ".join(
                        x.strip() for x in b[2:] if x.strip()
                        and not x.strip().isdigit())
                ent["annotations"].append({
                    "text": hl, "color": color, "note": note,
                    "chapter": 1, "created": int(time.time() * 1000)})
                existing.add(hl)
                imported += 1
        try:
            book_reader._mutate(key, _do)
        except Exception as exc:
            return self._error(400, str(exc))
        return self._json({"ok": True, "imported": imported,
                           "state": book_reader.book_state(key)})

    def _reader_folds(self, payload):
        """Save this book's folds, so every browser shows the same corners."""
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        try:
            folds = book_reader.save_folds(
                key, payload.get("folds") or [],
                payload.get("remove") or [])
        except book_reader.Unsupported as exc:
            return self._error(400, str(exc))
        wrote = None
        if not key.startswith("ext:"):
            try:
                wrote = moon_import.write_folds(key)
            except Exception as exc:
                wrote = {"ok": False, "why": str(exc)}
        removed_moon = None
        if (not key.startswith("ext:") and
                payload.get("remove")):
            try:
                removed_moon = moon_import.remove_folds(
                    key, payload.get("remove") or [])
            except Exception as exc:
                removed_moon = {"ok": False, "why": str(exc)}
        return self._json({"ok": True, "folds": folds,
                           "moon": wrote, "moon_removed": removed_moon})

    def _reader_position(self, payload):
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        return self._json({"ok": True, "last": book_reader.save_position(
            key, payload.get("chapter"), payload.get("offset"),
            payload.get("total") or 0, payload.get("anchor"),
            payload.get("percent"))})

    def _reader_moon_sync(self, payload):
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        return self._json({"ok": True, **book_reader.clear_moon_note(key)})

    def _reader_prefs(self, payload):
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        return self._json({"ok": True, "prefs": book_reader.save_prefs(
            key, payload.get("prefs") or {})})

    def _reader_external(self, payload):
        raw = str(payload.get("path") or "").strip().strip('"')
        if not raw:
            return self._error(400, "give the path of a book")
        path = Path(raw).expanduser()
        if not path.is_file():
            return self._error(404, "there is no file at that path")
        if path.suffix.lower() not in book_reader.EXTERNAL_SUFFIXES:
            return self._error(400, "only EPUB, MOBI, AZW3 and PDF can be opened")
        key = book_reader.external_key(path)
        meta = book_reader.external_target(key)
        if not meta:
            return self._error(400, "that file could not be read")
        return self._json({"ok": True, "key": key, "title": meta["title"],
                           "format": meta["fmt"]})

    def _reader_browse(self):
        """Open a native file picker on this computer and return the chosen path.

        The picker runs in a separate child process with a timeout, so a stuck
        or cancelled dialog can never hang the server. When it fails (no file
        chosen, timeout, error) we report `fallback: "upload"` so the browser
        can fall back to the upload picker instead.
        """
        path = self._pick_book_file()
        if not path:
            return self._json({"ok": False, "error": "No file chosen.",
                               "fallback": "upload"})
        return self._json({"ok": True, "path": path})

    def _pick_book_file(self):
        # 1) tkinter (stdlib, cross-platform) in a separate process.
        try:
            import tempfile
            code = ("import tkinter, sys\n"
                    "from tkinter import filedialog\n"
                    "root = tkinter.Tk()\n"
                    "root.withdraw()\n"
                    "try:\n"
                    "    root.attributes('-topmost', True)\n"
                    "except Exception:\n"
                    "    pass\n"
                    "chosen = filedialog.askopenfilename(\n"
                    "    title='Open a book',\n"
                    "    filetypes=[('Books', '*.epub *.mobi *.azw3 *.pdf'), "
                    "               ('All files', '*.*')])\n"
                    "try:\n"
                    "    root.destroy()\n"
                    "except Exception:\n"
                    "    pass\n"
                    "sys.stdout.write(chosen or '')\n"
                    "sys.stdout.flush()\n")
            fd, tmp = tempfile.mkstemp(suffix=".py")
            try:
                with os.fdopen(fd, "w", encoding="utf-8") as f:
                    f.write(code)
                out = subprocess.run(
                    [sys.executable, tmp],
                    capture_output=True, text=True, timeout=120)
                p = (out.stdout or "").strip()
                if p and Path(p).is_file():
                    return p
            finally:
                try:
                    os.remove(tmp)
                except Exception:
                    pass
        except Exception:
            pass
        # 2) Windows fallback: a PowerShell WinForms dialog (already a process).
        if sys.platform.startswith("win"):
            try:
                cmd = ("Add-Type -AssemblyName System.Windows.Forms; "
                       "$d=New-Object System.Windows.Forms.OpenFileDialog; "
                       "$d.Title='Open a book'; "
                       "$d.Filter='Books|*.epub;*.mobi;*.azw3;*.pdf|All files|*.*'; "
                       "if($d.ShowDialog() -eq 'OK'){ $d.FileName }")
                out = subprocess.run(
                    ["powershell.exe", "-NoProfile", "-STA", "-Command", cmd],
                    capture_output=True, text=True, timeout=120)
                p = (out.stdout or "").strip()
                if p and Path(p).is_file():
                    return p
            except Exception:
                pass
        # 3) macOS fallback: native Finder file picker via AppleScript.
        if sys.platform == "darwin":
            try:
                out = subprocess.run(
                    ["osascript", "-e",
                     'POSIX path of (choose file with prompt "Open a book" '
                     'of type {"epub", "mobi", "azw3", "pdf"})'],
                    capture_output=True, text=True, timeout=120)
                p = (out.stdout or "").strip()
                if p and Path(p).is_file():
                    return p
            except Exception:
                pass
        return None

    def _user_data_import(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > 200 * 1024 * 1024:
            return self._error(400, "that file is empty or too large")
        data = self.rfile.read(length)
        if len(data) != length:
            return self._error(400, "the upload was cut short")
        try:
            result = user_data_import(data)
        except ValueError as exc:
            return self._error(400, str(exc))
        except Exception as exc:
            return self._error(500, f"could not import: {exc}")
        return self._json(result)

    def _reader_upload(self, name: str):
        clean = re.sub(r"[^A-Za-z0-9._ -]", "_", str(name or "book"))[:120]
        suffix = Path(clean).suffix.lower()
        if suffix not in book_reader.EXTERNAL_SUFFIXES:
            return self._error(400, "choose an EPUB, MOBI, AZW3 or PDF file")
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > 400 * 1024 * 1024:
            return self._error(400, "that file is empty or too large")
        data = self.rfile.read(length)
        if len(data) != length:
            return self._error(400, "the upload was cut short")
        book_reader.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        dest = book_reader.UPLOAD_DIR / (hashlib.sha1(data).hexdigest()[:16] + suffix)
        dest.write_bytes(data)
        meta = book_reader.external_target(book_reader.external_key(dest)) or {}
        return self._json({"ok": True, "key": book_reader.external_key(dest),
                           "title": meta.get("title") or clean,
                           "format": meta.get("fmt") or suffix[1:].upper()})

    def _reader_close(self, payload):
        """The reader page is going away: release the book file.

        Windows keeps an EPUB locked while our parsed copy holds the zip, and
        Calibre then refuses to edit or replace it.
        """
        key = str(payload.get("key", ""))
        if not key:
            return self._json({"ok": True, "released": 0})
        # The closing page sends its place in this same request, so the place
        # is saved before we copy it into Moon+ Reader's .po file.
        if "chapter" in payload:
            try:
                book_reader.save_position(
                    key, payload.get("chapter"), payload.get("offset"),
                    payload.get("total") or 0, payload.get("anchor"),
                    payload.get("percent"))
            except Exception:
                pass
        wrote = None
        wrote_folds = None
        if not key.startswith("ext:"):
            try:
                wrote_folds = moon_import.write_folds(key)
            except Exception as exc:
                wrote_folds = {"ok": False, "why": str(exc)}
            # Propagate any fold removals that did not reach the server as a
            # separate push (for example when the tab closed too quickly).
            try:
                st = book_reader.book_state(key)
                current_ids = {str(f.get("id")) for f in (st.get("folds") or [])
                               if f.get("id") is not None}
                tracked = (st.get("moon_out") or {}).get("folds") or {}
                removed_ids = [fid for fid in tracked if fid not in current_ids]
                if removed_ids:
                    moon_import.remove_folds(key, removed_ids)
            except Exception:
                pass
            try:
                wrote = moon_import.write_place(key)
            except Exception as exc:
                wrote = {"ok": False, "why": str(exc)}
        try:
            target = book_target(key)
        except Exception:
            target = None
        released = book_reader.forget_book(target["path"]) if target else 0
        return self._json({"ok": True, "released": released, "moon": wrote,
                           "moon_folds": wrote_folds})

    def _set_reading_now(self, payload):
        key = str(payload.get("key", ""))
        if not valid_key(key):
            return self._error(404, "unknown book")
        op = str(payload.get("op") or "")
        if op == "finish":
            book_reader.set_finished(key, True)
        elif op == "unfinish":
            book_reader.set_finished(key, False)
        elif op == "remove":
            book_reader.clear_progress(key)
        else:
            return self._error(400, "unknown operation")
        return self._json({"ok": True, **reading_now()})

    # -- queries ---------------------------------------------------------
    @staticmethod
    def _filters(qs) -> dict:
        first = lambda k, d="": (qs.get(k) or [d])[0]  # noqa: E731
        many = lambda k: [v for v in (qs.get(k) or []) if v]  # noqa: E731
        try:
            limit = max(1, min(int(first("limit", "60") or 60), 300))
            offset = max(0, int(first("offset", "0") or 0))
        except ValueError:
            limit, offset = 60, 0
        f = {
            "q": first("q").strip(),
            "title": [],  # title has no facet; it comes from free text
            "author": many("author"), "tag": many("tag"), "series": many("series"),
            "publisher": many("publisher"), "language": many("language"),
            "format": many("format"),
            "date_field": "timestamp" if first("date_field") == "timestamp" else "pubdate",
            "date_from": first("from"), "date_to": first("to"),
            "undated": first("undated") in ("1", "true"),
            "sort": first("sort", "title") or "title",
            "order": first("order"),
            "vlib": first("vlib"),
            "reading": first("reading") in ("1", "true"),
            "limit": limit, "offset": offset,
        }
        if f["sort"] not in SORT_SQL:
            f["sort"] = "title"
        if f["order"] not in ("asc", "desc"):
            f["order"] = ("desc" if f["sort"] in ("pubdate", "added", "size",
                                                   "lastread", "rating")
                          else "asc")
        return f

    def _search(self, qs):
        f = self._filters(qs)
        want = (qs.get("facets") or ["1"])[0] != "0"
        try:
            return self._json(do_search(f, want_facets=want))
        except sqlite3.Error as exc:
            return self._error(500, f"database error: {exc}")

    def _facets(self, qs):
        f = self._filters(qs)
        try:
            return self._json({"facets": facets_only(f)})
        except sqlite3.Error as exc:
            return self._error(500, f"database error: {exc}")

    def _data_file(self, rest):
        """Serve one file from a book's Calibre data folder (read only)."""
        if "/" not in rest:
            return self._error(404, "no file")
        key, rel = rest.split("/", 1)
        lib, book_id = parse_key(key)
        if not lib or not rel:
            return self._error(404, "no file")
        con = connect(lib["path"])
        try:
            row = con.execute("SELECT path FROM books WHERE id=?", (book_id,)).fetchone()
        finally:
            con.close()
        if not row:
            return self._error(404, "book not found")
        data_dir = (safe_book_dir(lib["path"], row["path"]) / "data").resolve()
        target = (data_dir / rel).resolve()
        if data_dir not in target.parents or not target.is_file():
            return self._error(404, "no file")
        # Never serve active web content from the app's own origin; show it as text.
        import mimetypes
        ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if ctype in ("text/html", "application/xhtml+xml", "image/svg+xml",
                     "text/javascript", "application/javascript"):
            ctype = "text/plain"
        if ctype.startswith("text/") or ctype in ("application/json", "application/xml"):
            ctype += "; charset=utf-8"
        try:
            body = target.read_bytes()
        except OSError:
            return self._error(404, "no file")
        return self._send(200, body, ctype, cache="no-cache")

    def _data_file_view(self, rest: str):
        """Render HTML, Markdown, or text data files safely in a sandboxed CSP view."""
        if "/" not in rest:
            return self._error(404, "no file")
        key, rel = rest.split("/", 1)
        lib, book_id = parse_key(key)
        if not lib or not rel:
            return self._error(404, "no file")
        con = connect(lib["path"])
        try:
            row = con.execute("SELECT path FROM books WHERE id=?", (book_id,)).fetchone()
        finally:
            con.close()
        if not row:
            return self._error(404, "book not found")
        data_dir = (safe_book_dir(lib["path"], row["path"]) / "data").resolve()
        target = (data_dir / rel).resolve()
        if data_dir not in target.parents or not target.is_file():
            return self._error(404, "no file")
        ext = target.suffix.lower()
        if ext not in RENDERABLE_DATA_EXTS:
            return self._data_file(rest)
        try:
            text = target.read_text(encoding="utf-8", errors="replace")
        except OSError:
            return self._error(404, "no file")
        if ext in (".html", ".htm"):
            html_doc = _sanitize_data_html(text)
        elif ext in (".md", ".markdown"):
            body_html = book_reader.md_to_html(text)
            html_doc = _wrap_rendered_data_doc(target.name, body_html)
        else:
            body_html = "<pre>" + html_mod.escape(text) + "</pre>"
            html_doc = _wrap_rendered_data_doc(target.name, body_html)
        return self._send(
            200, html_doc.encode("utf-8"), "text/html; charset=utf-8",
            cache="no-cache",
            extra_headers={
                "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:",
                "X-Content-Type-Options": "nosniff",
            },
        )

    def _detail(self, key):
        if key.startswith("ext:"):
            book = ext_book_dict(key)
            if not book:
                return self._error(404, "book not found")
            return self._json(book)
        lib, book_id = parse_key(key)
        if not lib:
            return self._error(404, "unknown library")
        book = book_detail(lib, book_id)
        if not book:
            return self._error(404, "book not found")
        return self._json(book)

    def _random_book(self, qs):
        import random
        libs = active_libraries()
        if not libs:
            return self._error(404, "no libraries")
        # The reader can pin the sample to one library; without a choice the
        # sample comes from any library that is active.
        want = (qs.get("lib") or [""])[0]
        if want:
            libs = [lib for lib in libs if lib["key"] == want]
            if not libs:
                return self._error(404, "unknown library")
        # Try a few libraries to find one with EPUB books.
        random.shuffle(libs)
        for lib in libs:
            try:
                con = connect(lib["path"])
            except Exception:
                continue
            try:
                rows = con.execute(
                    "SELECT b.id FROM books b "
                    "WHERE EXISTS (SELECT 1 FROM data d WHERE d.book=b.id AND UPPER(d.format)='EPUB') "
                    "AND EXISTS (SELECT 1 FROM books_languages_link ll JOIN languages lg ON lg.id=ll.lang_code "
                    "WHERE ll.book=b.id AND (lg.lang_code='en' OR lg.lang_code LIKE 'en-%' OR lg.lang_code='eng'))"
                ).fetchall()
            except Exception:
                con.close()
                continue
            bid = random.choice(rows)[0]
            try:
                row = con.execute("SELECT title FROM books WHERE id=?", (bid,)).fetchone()
            except Exception:
                row = None
            con.close()
            if not rows:
                continue
            key = f"{lib['key']}:{bid}"
            return self._json({"key": key,
                               "title": (row[0] if row else "") or "",
                               "library": lib.get("name") or ""})
        return self._error(404, "no epub books")

    # Third-party front-end code kept verbatim in vendor/ -- the quote-card maker
    # is copied from the Goodreads site unchanged, so it is served as files rather
    # than inlined into the reader page. Only that folder, only those four kinds.
    _VENDOR_TYPES = {
        ".js": "text/javascript; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".woff2": "font/woff2",
        ".png": "image/png",
        ".bcmap": "application/octet-stream",
        ".pfb": "application/octet-stream",
        ".ttf": "font/ttf",
        ".wasm": "application/wasm",
    }

    _USER_TYPES = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".webp": "image/webp",
        ".gif": "image/gif",
        ".svg": "image/svg+xml",
    }

    def _user_file(self, rel):
        root = USER_DIR.resolve()
        try:
            target = (root / rel).resolve()
        except (OSError, ValueError):
            return self._error(404, "not found")
        if root not in target.parents or not target.is_file():
            return self._error(404, "not found")
        ctype = self._USER_TYPES.get(target.suffix.lower())
        if not ctype:
            return self._error(404, "not found")
        return self._send(200, target.read_bytes(), ctype, cache="max-age=86400")

    def _theme_image(self, ext):
        """Copy a theme image into the user folder and return its URL."""
        ext = "." + re.sub(r"[^a-z0-9]", "", (ext or "").lower().lstrip("."))
        if ext not in self._USER_TYPES:
            ctype = (self.headers.get("Content-Type") or "").lower()
            ext = (".jpg" if "jpeg" in ctype else ".png" if "png" in ctype
                   else ".webp" if "webp" in ctype else ".gif" if "gif" in ctype
                   else ".svg" if "svg" in ctype else ".png")
        if ext not in self._USER_TYPES:
            return self._error(400, "unsupported image type")
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length <= 0 or length > 20 * 1024 * 1024:
            return self._error(400, "image is empty or too large")
        body = self.rfile.read(length)
        if len(body) != length:
            return self._error(400, "incomplete image")
        try:
            THEME_IMAGE_DIR.mkdir(parents=True, exist_ok=True)
            name = uuid.uuid4().hex + ext
            (THEME_IMAGE_DIR / name).write_bytes(body)
        except OSError as exc:
            return self._error(500, f"could not save image: {exc}")
        return self._json({"url": "/user/theme-images/" + name})

    def _theme_image_delete(self, payload):
        """Delete one saved theme image by its file name."""
        raw = str(payload.get("name", "")).strip()
        name = os.path.basename(raw)
        if not name or name != raw or name.startswith("."):
            return self._error(400, "invalid image name")
        if os.path.splitext(name)[1].lower() not in self._USER_TYPES:
            return self._error(400, "unsupported image type")
        target = (THEME_IMAGE_DIR / name).resolve()
        try:
            root = THEME_IMAGE_DIR.resolve()
        except OSError:
            return self._error(500, "image folder unavailable")
        if target.parent != root:
            return self._error(400, "invalid image name")
        if not target.is_file():
            return self._error(404, "image not found")
        try:
            target.unlink()
        except OSError as exc:
            return self._error(500, f"could not delete image: {exc}")
        return self._json({"ok": True, "name": name})

    def _vendor(self, rel):
        root = (HERE / "vendor").resolve()
        try:
            target = (root / rel).resolve()
        except (OSError, ValueError):
            return self._error(404, "not found")
        if root not in target.parents or not target.is_file():
            return self._error(404, "not found")
        ctype = self._VENDOR_TYPES.get(target.suffix.lower())
        if not ctype:
            return self._error(404, "not found")
        cache = "no-cache" if target.suffix in (".js", ".mjs") else "max-age=86400"
        return self._send(200, target.read_bytes(), ctype, cache=cache)

    def _cover(self, key):
        lib, book_id = parse_key(key)
        if not lib:
            return self._error(404, "unknown library")
        con = connect(lib["path"])
        try:
            row = con.execute("SELECT path, has_cover FROM books WHERE id=?",
                              (book_id,)).fetchone()
        finally:
            con.close()
        if not row or not row["has_cover"]:
            return self._error(404, "no cover")
        path = safe_book_dir(lib["path"], row["path"]) / "cover.jpg"
        if not path.is_file():
            return self._error(404, "no cover")
        return self._send(200, path.read_bytes(), "image/jpeg",
                          cache="public, max-age=86400")


DICT_CACHE = USER_DIR / "dict-cache.json"
_DICT_TTL = 60 * 60 * 24 * 30
_DICT_MAX = 5000
_DICT_LOCK = threading.Lock()


def _trim_entries(entries: list) -> list:
    """Only the fields the popover draws, so the cache file stays small."""
    out = []
    for e in entries[:3]:
        if not isinstance(e, dict):
            continue
        out.append({
            "phonetic": e.get("phonetic") or "",
            "phonetics": [{"text": p.get("text") or p.get("unicode") or ""}
                          for p in (e.get("phonetics") or [])[:3]
                          if isinstance(p, dict)],
            "meanings": [{
                "partOfSpeech": m.get("partOfSpeech") or "",
                "definitions": [{"definition": d.get("definition") or "",
                                 "example": d.get("example") or ""}
                                for d in (m.get("definitions") or [])[:4]
                                if isinstance(d, dict)],
            } for m in (e.get("meanings") or [])[:4] if isinstance(m, dict)],
        })
    return out


def dict_lookup(word: str) -> dict:
    """A definition, cached on this machine.

    The first lookup of a word asks dictionaryapi.dev; after that the answer
    comes from user/dict-cache.json, so repeat lookups and offline reading work
    and the browser itself never talks to a dictionary site.
    """
    w = re.sub(r"[^A-Za-z'\u2019-]+", "", str(word or "")).strip()[:60].lower()
    w = w.replace("\u2019", "'")
    if not w:
        return {"word": "", "entries": [], "error": "no word"}
    try:
        cache = json.loads(DICT_CACHE.read_text(encoding="utf-8"))
        if not isinstance(cache, dict):
            cache = {}
    except Exception:
        cache = {}
    hit = cache.get(w)
    hit = hit if isinstance(hit, dict) else None
    now = time.time()
    try:
        at = float(hit.get("at") or 0) if hit else 0
    except (TypeError, ValueError):
        at = 0
    if hit and now - at < _DICT_TTL:
        return {"word": w, "entries": hit.get("entries") or [], "cached": True}
    entries = None
    try:
        url = ("https://api.dictionaryapi.dev/api/v2/entries/en/"
               + urllib.parse.quote(w))
        req = urllib.request.Request(url, headers={"User-Agent": "CalibreCrawler/1.0"})
        with urllib.request.urlopen(req, timeout=6) as res:
            data = json.loads(res.read().decode("utf-8"))
        if isinstance(data, list):
            entries = _trim_entries(data)
        else:
            entries = None
    except urllib.error.HTTPError as exc:
        # 404 is an answer: there is no English entry for this word. Cache it so
        # the next lookup is instant and "not found" never reads as offline.
        entries = [] if exc.code == 404 else None
    except Exception:
        entries = None
    if entries is None:
        # Offline, or the service is down: a stale answer beats an error.
        if hit:
            return {"word": w, "entries": hit.get("entries") or [],
                    "cached": True, "stale": True}
        return {"word": w, "entries": [], "offline": True}
    with _DICT_LOCK:
        cache = {k: v for k, v in cache.items() if isinstance(v, dict)}
        cache[w] = {"at": now, "entries": entries}
        if len(cache) > _DICT_MAX:
            def seen(kv):
                try:
                    return float(kv[1].get("at") or 0)
                except (TypeError, ValueError):
                    return 0
            cache = dict(sorted(cache.items(), key=seen, reverse=True)[:_DICT_MAX])
        try:
            DICT_CACHE.parent.mkdir(parents=True, exist_ok=True)
            tmp = DICT_CACHE.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
            os.replace(tmp, DICT_CACHE)
        except OSError:
            pass
    return {"word": w, "entries": entries, "cached": False}


def _dict_score(txt: str, order: int) -> float:
    """Lower is better. Prefer a plain learner sense over formulaic notes."""
    low = txt.lower()
    score = order * 0.05
    if low.startswith(("in the manner of", "relating to", "of or relating to",
                       "pertaining to", "characterized by")):
        score += 12
    if "obsolete" in low or "archaic" in low:
        score += 100
    if "alternative spelling" in low or "alternative form of" in low:
        score += 25
    if "nonstandard" in low or "slang" in low:
        score += 8
    if "(" in txt:
        score += 4
    if len(txt) > 80:
        score += (len(txt) - 80) * 0.2
    if len(txt) < 12:
        score += 2
    return score


def dict_short(word: str) -> str | None:
    """One short sense for Breeze Reading, or None if there is none."""
    data = dict_lookup(word)
    best = None
    order = 0
    for entry in (data.get("entries") or []):
        for meaning in (entry.get("meanings") or []):
            for d in (meaning.get("definitions") or []):
                txt = str(d.get("definition") or "").strip()
                if not txt:
                    continue
                score = _dict_score(txt, order)
                order += 1
                if best is None or score < best[0]:
                    best = (score, txt)
    if not best:
        return None
    txt = best[1].split(";")[0].strip()
    if len(txt) > 72:
        cut = txt[:71]
        if " " in cut:
            cut = cut.rsplit(" ", 1)[0]
        txt = cut.rstrip(" ,;:") + "…"
    return txt


def dict_batch(words: list) -> dict:
    """Short senses for many words at once."""
    out = {}
    seen = set()
    for raw in (words or []):
        w = re.sub(r"[^A-Za-z'\u2019-]+", "", str(raw or "")).strip()[:60].lower()
        w = w.replace("\u2019", "'")
        if not w or w in seen:
            continue
        seen.add(w)
        out[w] = dict_short(w)
    return {"defs": out}


DICT_CARDS_CACHE = USER_DIR / "dict-cards.json"
_DICT_CARDS_LOCK = threading.Lock()


def _wiki_card(data) -> dict | None:
    """Only what the Wikipedia card shows, from the summary API."""
    if not isinstance(data, dict):
        return None
    if str(data.get("type") or "standard") not in ("standard", "disambiguation"):
        return None
    title = str(data.get("title") or "").strip()
    extract = str(data.get("extract") or "").strip()
    if not title and not extract:
        return None
    pages = ((data.get("content_urls") or {}).get("desktop") or {})
    url = str(pages.get("page") or "").strip()
    thumb = str(((data.get("thumbnail") or {}).get("source")) or "").strip()
    return {"title": title[:160], "extract": extract[:1400],
            "url": url[:500], "thumb": thumb[:500],
            "desc": str(data.get("description") or "").strip()[:200]}


def _wikt_card(data) -> list | None:
    """English Wiktionary senses, tags stripped from the HTML fragments."""
    if not isinstance(data, dict):
        return None
    out = []
    for item in (data.get("en") or [])[:4]:
        if not isinstance(item, dict):
            continue
        defs = []
        for d in (item.get("definitions") or [])[:4]:
            if not isinstance(d, dict):
                continue
            raw = str(d.get("definition") or "")
            txt = re.sub(r"<[^>]+>", "", raw)
            txt = " ".join(html_mod.unescape(txt).split())
            if txt:
                defs.append(txt[:300])
        if defs:
            out.append({"pos": str(item.get("partOfSpeech") or "")[:40],
                        "defs": defs})
    return out or None


def dict_cards(word: str) -> dict:
    """Wiktionary and Wikipedia cards for the lookup popup.

    Asked once per word, then kept in user/dict-cards.json, like the
    dictionary itself. Offline, the last saved answer (even a stale one) is
    used; with none, the popup still shows the two web links.
    """
    w = re.sub(r"[^A-Za-z'\u2019-]+", "", str(word or "")).strip()[:60].lower()
    w = w.replace("\u2019", "'")
    if not w:
        return {"word": "", "wikipedia": None, "wiktionary": None,
                "error": "no word"}
    try:
        cache = json.loads(DICT_CARDS_CACHE.read_text(encoding="utf-8"))
        if not isinstance(cache, dict):
            cache = {}
    except Exception:
        cache = {}
    hit = cache.get(w)
    hit = hit if isinstance(hit, dict) else None
    now = time.time()
    try:
        at = float(hit.get("at") or 0) if hit else 0
    except (TypeError, ValueError):
        at = 0
    if hit and now - at < _DICT_TTL:
        return {"word": w, "wikipedia": hit.get("wikipedia"),
                "wiktionary": hit.get("wiktionary"), "cached": True}
    wiki = None
    wikt = None
    try:
        url = ("https://en.wikipedia.org/api/rest_v1/page/summary/"
               + urllib.parse.quote(w, safe=""))
        req = urllib.request.Request(url,
                                     headers={"User-Agent": "CalibreCrawler/1.0"})
        with urllib.request.urlopen(req, timeout=6) as res:
            wiki = _wiki_card(json.loads(res.read().decode("utf-8")))
    except Exception:
        wiki = None
    try:
        url = ("https://en.wiktionary.org/api/rest_v1/page/definition/"
               + urllib.parse.quote(w, safe=""))
        req = urllib.request.Request(url,
                                     headers={"User-Agent": "CalibreCrawler/1.0"})
        with urllib.request.urlopen(req, timeout=6) as res:
            wikt = _wikt_card(json.loads(res.read().decode("utf-8")))
    except Exception:
        wikt = None
    if wiki is None and wikt is None:
        if hit:
            return {"word": w, "wikipedia": hit.get("wikipedia"),
                    "wiktionary": hit.get("wiktionary"), "cached": True,
                    "stale": True}
        return {"word": w, "wikipedia": None, "wiktionary": None,
                "offline": True}
    with _DICT_CARDS_LOCK:
        cache = {k: v for k, v in cache.items() if isinstance(v, dict)}
        cache[w] = {"at": now, "wikipedia": wiki, "wiktionary": wikt}
        if len(cache) > _DICT_MAX:
            def seen(kv):
                try:
                    return float(kv[1].get("at") or 0)
                except (TypeError, ValueError):
                    return 0
            cache = dict(sorted(cache.items(), key=seen, reverse=True)[:_DICT_MAX])
        try:
            DICT_CARDS_CACHE.parent.mkdir(parents=True, exist_ok=True)
            tmp = DICT_CARDS_CACHE.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
            os.replace(tmp, DICT_CARDS_CACHE)
        except OSError:
            pass
    return {"word": w, "wikipedia": wiki, "wiktionary": wikt, "cached": False}


UI_LOCK = threading.Lock()


def _mrthemes_argb(colour: str) -> int:
    """A #rrggbb colour as Moon+ stores it (signed 32-bit ARGB)."""
    m = re.fullmatch(r"#([0-9a-fA-F]{6})", str(colour or "").strip())
    if not m:
        return -1
    n = 0xFF000000 | int(m.group(1), 16)
    return n - 0x100000000 if n >= 0x80000000 else n


def build_mrthemes(payload: dict) -> tuple[bytes, str]:
    """Make a Moon+ Reader .mrthemes zip from one of our reader themes.

    A .mrthemes file is a zip with ``theme_<Name>.xml`` (Android
    SharedPreferences XML). Moon+ imports it under Themes > Import.
    """
    payload = payload if isinstance(payload, dict) else {}
    name = re.sub(r"[^A-Za-z0-9 _.-]+", "", str(payload.get("name") or "")).strip()
    name = " ".join(name.split())[:40] or "Calibre Crawler Theme"
    flat = re.sub(r"[^A-Za-z0-9]+", "_", name).strip("_") or "Theme"

    def num(key: str, default: float, lo: float, hi: float) -> float:
        try:
            v = float(payload.get(key, default))
        except (TypeError, ValueError):
            v = default
        return max(lo, min(hi, v))

    def flag(key: str, default: bool = False) -> bool:
        v = payload.get(key, default)
        if isinstance(v, bool):
            return v
        return str(v).lower() in ("1", "true", "yes")

    bg = _mrthemes_argb(payload.get("paper") or "#ffffff")
    fg = _mrthemes_argb(payload.get("ink") or "#1a1a1a")
    size = num("size", 19, 8, 48)
    line = int(round(num("lineSpace", 3, 0, 20)))
    para = int(round(num("paragraphSpace", 7, 0, 40)))
    padx = int(round(num("padx", 68, 0, 300)))
    pady = int(round(num("pady", 60, 0, 300)))
    font = re.sub(r"[^A-Za-z0-9_.-]+", "", str(payload.get("fontName") or ""))[:80]
    xml = (
        "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n"
        "<map>\n"
        '    <boolean name="pUseBackgroundImage" value="false" />\n'
        f'    <boolean name="pFontUnderline" value="{str(flag("underline")).lower()}" />\n'
        f'    <boolean name="pFontBold" value="{str(flag("bold")).lower()}" />\n'
        f'    <boolean name="pFontItalic" value="{str(flag("italic")).lower()}" />\n'
        f'    <int name="pTopMargin2" value="{pady}" />\n'
        f'    <boolean name="pFontAnti" value="{str(flag("antialias", True)).lower()}" />\n'
        f'    <int name="pBottomMargin2" value="{pady}" />\n'
        f'    <int name="pParagraphSpace" value="{para}" />\n'
        '    <int name="pFontScale" value="0" />\n'
        '    <string name="pBackgroundImage">readbg222</string>\n'
        f'    <int name="pLeftMargin" value="{padx}" />\n'
        '    <boolean name="pFontShadow" value="false" />\n'
        f'    <float name="pFontSize" value="{size:.1f}" />\n'
        f'    <int name="pLineSpace" value="{line}" />\n'
        '    <int name="pFontSpace" value="0" />\n'
        f'    <string name="pFontName">{html_mod.escape(font)}</string>\n'
        f'    <int name="pFontColor" value="{fg}" />\n'
        f'    <int name="pRightMargin" value="{padx}" />\n'
        f'    <boolean name="pTextJustified" value="{str(flag("justified")).lower()}" />\n'
        f'    <int name="pBackgroundColor" value="{bg}" />\n'
        "</map>\n"
    )
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(f"theme_{flat}.xml", xml)
    filename = re.sub(r"[^A-Za-z0-9._ -]", "_", f"{name}.mrthemes")
    return buf.getvalue(), filename


USER_DATA_FILES = ("user/reader-state.json", "user/ui-state.json",
                   "user/reading-record.json", "shelves.json",
                   "searches.json", "unread.json", "status.json")
_USER_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}


def _valid_user_image(base: str, payload: bytes) -> bool:
    """True when a restored theme image has an allowed type and its header."""
    ext = os.path.splitext(base)[1].lower()
    if ext not in _USER_IMAGE_EXTS or not payload:
        return False
    if ext == ".png":
        return payload.startswith(b"\x89PNG\r\n\x1a\n")
    if ext in (".jpg", ".jpeg"):
        return payload.startswith(b"\xff\xd8\xff")
    if ext == ".gif":
        return payload.startswith((b"GIF87a", b"GIF89a"))
    if ext == ".webp":
        return (len(payload) >= 12 and payload[:4] == b"RIFF"
                and payload[8:12] == b"WEBP")
    if ext == ".svg":
        head = payload[:2048].lstrip().lower()
        return (head.startswith(b"<svg") or head.startswith(b"<?xml")
                or head.startswith(b"<!--"))
    return False


def _valid_user_json(name: str, parsed) -> bool:
    """True when one restored JSON file has the shape the app writes."""
    if name == "user/reader-state.json":
        if not isinstance(parsed, dict):
            return False
        if not isinstance(parsed.get("books"), dict):
            return False
        return parsed.get("vocab") is None or isinstance(parsed.get("vocab"), list)
    if name == "user/ui-state.json":
        if not isinstance(parsed, dict):
            return False
        keys = [k for k in ("library", "reader") if k in parsed]
        return bool(keys) and all(isinstance(parsed[k], dict) for k in keys)
    if name == "user/reading-record.json":
        days = parsed.get("days") if isinstance(parsed, dict) else None
        if not isinstance(days, dict):
            return False
        def good_num(val) -> bool:
            if isinstance(val, bool) or not isinstance(val, (int, float)):
                return False
            return not (val != val or val in (float("inf"), float("-inf")) or val < 0)
        for day, ent in days.items():
            if not isinstance(day, str) or not isinstance(ent, dict):
                return False
            for key in ("seconds", "pages", "words"):
                if not good_num(ent.get(key, 0)):
                    return False
            bs = ent.get("books")
            if bs is not None:
                if not isinstance(bs, dict):
                    return False
                for bkey, bval in bs.items():
                    if not isinstance(bkey, str) or not isinstance(bval, dict):
                        return False
                    if not good_num(bval.get("seconds", 0)) or not good_num(bval.get("words", 0)):
                        return False
        titles = parsed.get("titles")
        if titles is not None:
            if not isinstance(titles, dict):
                return False
            if not all(isinstance(k, str) and isinstance(v, str) for k, v in titles.items()):
                return False
        return True
    if name == "shelves.json":
        if not isinstance(parsed, dict):
            return False
        for key in ("favorite", "tbr", "read"):
            if key in parsed:
                items = parsed[key]
                if not isinstance(items, list):
                    return False
                if not all(isinstance(k, str) for k in items):
                    return False
        dates = parsed.get("readDates")
        if dates is not None:
            if not isinstance(dates, dict):
                return False
            for bkey, item in dates.items():
                if not isinstance(bkey, str) or not isinstance(item, dict):
                    return False
                for field in ("start", "finish"):
                    val = item.get(field)
                    if val is not None and not (
                            isinstance(val, str) and _DATE_RE.match(val)):
                        return False
        return True
    if name == "searches.json":
        return isinstance(parsed, list) and all(
            isinstance(s, dict) and isinstance(s.get("name"), str)
            for s in parsed)
    if name == "unread.json":
        items = parsed.get("unread") if isinstance(parsed, dict) else parsed
        return isinstance(items, list) and all(isinstance(k, str) for k in items)
    if name == "status.json":
        items = parsed.get("status") if isinstance(parsed, dict) else None
        return isinstance(items, dict) and all(
            isinstance(k, str) and v in STATUS_LABELS for k, v in items.items())
    return False


def user_data_zip() -> bytes:
    """One zip with all the reader's own data, for backup or a new machine."""
    buf = io.BytesIO()
    manifest = {"app": "Calibre Crawler", "kind": "user-data", "version": 1,
                "at": time.strftime("%Y-%m-%dT%H:%M:%S"), "files": []}
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for rel in USER_DATA_FILES:
            p = HERE / rel
            if p.is_file():
                z.write(p, rel)
                manifest["files"].append(rel)
        if THEME_IMAGE_DIR.is_dir():
            for p in sorted(THEME_IMAGE_DIR.iterdir()):
                if p.is_file():
                    rel = f"user/theme-images/{p.name}"
                    z.write(p, rel)
                    manifest["files"].append(rel)
        z.writestr("manifest.json", json.dumps(manifest, indent=2))
    return buf.getvalue()


def user_data_import(data: bytes) -> dict:
    """Put back the files from a user-data zip, keeping a backup of the old."""
    if not data or len(data) > 200 * 1024 * 1024:
        raise ValueError("that file is empty or too large")
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        raise ValueError("that is not a Calibre Crawler data zip")
    allowed = set(USER_DATA_FILES)
    restored = skipped = 0
    is_image = False
    stamp = time.strftime("%Y%m%d-%H%M%S")
    backup_dir = HERE / "backups" / f"user-import-{stamp}"
    with z:
        for info in z.infolist():
            name = info.filename.replace("\\", "/")
            if name == "manifest.json" or name.endswith("/"):
                continue
            if name in allowed:
                target = HERE / name
            elif name.startswith("user/theme-images/"):
                base = Path(name).name
                if not base or base in (".", ".."):
                    skipped += 1
                    continue
                if os.path.splitext(base)[1].lower() not in _USER_IMAGE_EXTS:
                    skipped += 1
                    continue
                target = THEME_IMAGE_DIR / base
                is_image = True
            else:
                skipped += 1
                continue
            payload = z.read(info)
            if name.endswith(".json"):
                try:
                    parsed = json.loads(payload.decode("utf-8"))
                except Exception:
                    skipped += 1
                    continue
                if not _valid_user_json(name, parsed):
                    skipped += 1
                    continue
            elif is_image and not _valid_user_image(base, payload):
                skipped += 1
                continue
            if target.is_file():
                backup_dir.mkdir(parents=True, exist_ok=True)
                try:
                    rel = target.relative_to(HERE)
                except ValueError:
                    rel = Path(target.name)
                dest_bak = backup_dir / rel
                dest_bak.parent.mkdir(parents=True, exist_ok=True)
                try:
                    shutil.copy2(target, dest_bak)
                except OSError:
                    pass
            target.parent.mkdir(parents=True, exist_ok=True)
            tmp = target.with_name(target.name + ".tmp")
            tmp.write_bytes(payload)
            os.replace(tmp, target)
            restored += 1
    return {"ok": True, "restored": restored, "skipped": skipped,
            "backup": str(backup_dir) if backup_dir.is_dir() else ""}


def load_ui_state() -> dict:
    """{'library': {...}, 'reader': {...}} as last saved by the pages."""
    try:
        data = json.loads(UI_STATE_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {}
    return data if isinstance(data, dict) else {}


def save_ui_state(section: str, value: dict) -> dict:
    """Replace one section of the saved page state and return the whole file."""
    if section not in ("library", "reader") or not isinstance(value, dict):
        raise ValueError("bad section")
    with UI_LOCK:
        data = load_ui_state()
        # The two pages keep their own theme; an older shared "appTheme" key is
        # cleared out rather than left to confuse a future reader of the file.
        data.pop("appTheme", None)
        data[section] = value
        UI_STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
        tmp = UI_STATE_PATH.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
        os.replace(tmp, UI_STATE_PATH)
    return data


def books_meta(lib: dict, ids: list[int]) -> dict[int, dict]:
    """id -> {'title', 'authors', 'cover'} for one library, in one query."""
    marks = ",".join("?" * len(ids))
    con = connect(lib["path"])
    try:
        rows = con.execute(
            "SELECT b.id, b.title, b.has_cover, "
            "(SELECT group_concat(a.name,'|') FROM books_authors_link l "
            "JOIN authors a ON a.id=l.author WHERE l.book=b.id) AS authors "
            f"FROM books b WHERE b.id IN ({marks})", ids)
        return {r["id"]: {"title": r["title"],
                         "authors": split_list(r["authors"]),
                         "cover": bool(r["has_cover"])} for r in rows}
    finally:
        con.close()


def book_titles(keys) -> dict:
    """key -> (title, authors) for whatever we can resolve, one query per library."""
    by_lib: dict[str, list[tuple[str, int]]] = {}
    for key in keys:
        if str(key).startswith("ext:"):
            continue
        lib, book_id = parse_key(str(key))
        if lib:
            by_lib.setdefault(lib["key"], []).append((str(key), book_id))
    out: dict[str, tuple[str, list[str]]] = {}
    for pairs in by_lib.values():
        lib = parse_key(pairs[0][0])[0]
        found = books_meta(lib, [p[1] for p in pairs])
        for key, bid in pairs:
            meta = found.get(bid)
            if meta:
                out[key] = (meta["title"], meta["authors"])
    return out


def notes_search(query: str, limit: int = 60) -> dict:
    """Search the quotes and notes written in every book."""
    q = (query or "").strip()
    if len(q) < 2:
        return {"notes": [], "q": q, "total": 0}
    needle = q.lower()
    items = book_reader.all_notes()
    hits = [n for n in items
            if needle in " ".join(str(n.get(k) or "") for k in
                                  ("quote", "note", "category_name", "label_name")).lower()]
    total = len(hits)
    hits = hits[:limit]
    titles = book_titles([h["key"] for h in hits])
    for h in hits:
        title, authors = titles.get(h["key"], ("", []))
        h["title"], h["authors"] = title, authors
    return {"notes": hits, "q": q, "total": total}


def reading_now(limit: int = 60) -> dict:
    """Books read in this app, newest first, with their saved progress."""
    by_lib: dict[str, list[dict]] = {}
    extra: list[dict] = []
    for item in book_reader.progress_books():
        prog = {"percent": round(float(item.get("percent") or 0), 4),
                "chapter": item.get("chapter") or 1,
                "total": item.get("total") or 0,
                "finished": bool(item.get("finished")),
                "updated": item.get("updated") or item.get("started") or ""}
        if item["key"].startswith("ext:"):
            meta = book_reader.external_target(item["key"])
            if not meta:
                continue
            extra.append({"key": item["key"], "title": meta["title"],
                          "authors": meta["authors"], "cover": False,
                          "library": meta["library"], "lib": "ext", **prog})
            continue
        lib, book_id = parse_key(item["key"])
        if not lib:
            continue
        by_lib.setdefault(lib["key"], []).append(
            {"key": item["key"], "id": book_id, "lib": lib, **prog})
    out = []
    for rows in by_lib.values():
        lib = rows[0]["lib"]
        found = books_meta(lib, [r["id"] for r in rows])
        for row in rows:
            book = found.get(row["id"])
            if not book:
                continue
            out.append({
                "key": row["key"], "title": book["title"],
                "authors": book["authors"], "cover": book["cover"],
                "library": lib["name"], "lib": lib["key"],
                "percent": row["percent"], "chapter": row["chapter"],
                "total": row["total"], "finished": row["finished"],
                "updated": row["updated"],
            })
    out.extend(extra)
    out.sort(key=lambda x: x["updated"], reverse=True)
    out.sort(key=lambda x: 1 if x["finished"] else 0)
    return {"books": out[:limit]}


def reader_target(lib: dict, book_id: int) -> dict | None:
    """Title, authors and every readable file a book has."""
    con = connect(lib["path"])
    try:
        row = con.execute("SELECT title, path FROM books WHERE id=?",
                          (book_id,)).fetchone()
        if not row:
            return None
        files = [(r["format"], r["name"]) for r in con.execute(
            "SELECT format, name FROM data WHERE book=? ORDER BY format", (book_id,))]
        authors = [r["name"] for r in con.execute(
            "SELECT a.name FROM books_authors_link l JOIN authors a ON a.id=l.author "
            "WHERE l.book=? ORDER BY l.id", (book_id,))]
    finally:
        con.close()
    paths = {}
    for name, stem in files:
        fmt = str(name).upper()
        if fmt not in book_reader.FORMAT_ORDER:
            continue
        candidate = Path(lib["path"]) / row["path"] / f"{stem}.{fmt.lower()}"
        if candidate.is_file():
            paths[fmt] = candidate
    fmt, path = book_reader.pick_file(lib["path"], row["path"], files)
    return {"title": row["title"], "authors": authors, "library": lib["name"],
            "book_dir": safe_book_dir(lib["path"], row["path"]),
            "fmt": fmt, "path": path, "paths": paths,
            "readable": list(paths), "formats": list(paths)}


def book_target(key: str, fmt: str = "") -> dict | None:
    """A library book or a file from this computer, in the format asked for."""
    if key.startswith("ext:"):
        target = book_reader.external_target(key)
    else:
        lib, book_id = parse_key(key)
        target = reader_target(lib, book_id) if lib else None
    if not target:
        return None
    wanted = (fmt or "").upper()
    if wanted and wanted in (target.get("paths") or {}):
        target["fmt"] = wanted
        target["path"] = target["paths"][wanted]
    return target


def valid_key(key: str) -> bool:
    if key.startswith("ext:"):
        return bool(book_reader.external_target(key))
    lib, _ = parse_key(key)
    return bool(lib)


def resolve_tools(cfg: dict) -> dict:
    reference = LIBRARIES[0]["path"] if LIBRARIES else str(HERE)
    return {kind: find_tool(kind, cfg.get(kind), reference)
            for kind in ("viewer", "editor")}


# --------------------------------------------------------------------------
# one instance per port
# --------------------------------------------------------------------------

INSTANCE_STARTED = time.time()


def script_stamp() -> tuple[str, int, int]:
    """(path, mtime, size) of this build — what a second launch compares against."""
    path = Path(__file__).resolve()
    try:
        st = path.stat()
        return str(path), int(st.st_mtime), st.st_size
    except OSError:
        return str(path), 0, 0


def instance_info(port: int) -> dict:
    """Identity of the process answering a request, so the UI can name it."""
    path, mtime, size = script_stamp()
    return {
        "pid": os.getpid(),
        "port": port,
        "started": dt.datetime.fromtimestamp(INSTANCE_STARTED)
                                    .isoformat(timespec="seconds"),
        "uptime": int(time.time() - INSTANCE_STARTED),
        "script": path,
        "script_mtime": mtime,
        "script_size": size,
    }


UPDATE_REPO = "hitechpanchal/calibre-crawler"
UPDATE_PAGE = f"https://github.com/{UPDATE_REPO}"
UPDATE_TIMEOUT = 6


def _git_run(args: list[str], timeout: float = 4) -> tuple[bool, str]:
    """Run git in the app folder without a console window. (ok, stdout)."""
    flags = 0x08000000 if os.name == "nt" else 0  # CREATE_NO_WINDOW
    try:
        p = subprocess.run(["git", "-C", str(HERE), *args], capture_output=True,
                           text=True, timeout=timeout, creationflags=flags)
    except (OSError, subprocess.SubprocessError):
        return False, ""
    return p.returncode == 0, p.stdout.strip()


def local_build_info() -> dict:
    """Commit, date and message of this copy, when it sits in a git work tree."""
    ok, out = _git_run(["log", "-1", "--format=%H%x1f%cI%x1f%s"])
    info = {"git": False, "commit": "", "short": "", "date": "", "message": "",
            "branch": "", "dirty": 0}
    parts = out.split("\x1f") if ok and out else []
    if len(parts) == 3 and parts[0]:
        info.update({"git": True, "commit": parts[0], "short": parts[0][:7],
                     "date": parts[1], "message": parts[2]})
        b_ok, branch = _git_run(["rev-parse", "--abbrev-ref", "HEAD"], timeout=3)
        if b_ok:
            info["branch"] = branch
        s_ok, st = _git_run(["status", "--porcelain", "--", "."], timeout=6)
        if s_ok and st:
            info["dirty"] = len([ln for ln in st.splitlines() if ln.strip()])
    return info


def remote_build_info() -> dict:
    """Newest commit on the default branch, from the public GitHub API."""
    url = f"https://api.github.com/repos/{UPDATE_REPO}/commits?per_page=1"
    req = urllib.request.Request(url, headers={
        "Accept": "application/vnd.github+json",
        "User-Agent": "CalibreCrawler/2.2",
    })
    with urllib.request.urlopen(req, timeout=UPDATE_TIMEOUT) as r:
        data = json.loads(r.read().decode("utf-8", "replace"))
    if not isinstance(data, list) or not data:
        raise ValueError("GitHub returned no commits")
    c = data[0]
    commit = c.get("commit") or {}
    committer = commit.get("committer") or {}
    msg = str(commit.get("message") or "")
    sha = str(c.get("sha") or "")
    return {
        "sha": sha,
        "short": sha[:7],
        "date": str(committer.get("date") or ""),
        "message": msg.splitlines()[0] if msg else "",
        "url": str(c.get("html_url") or UPDATE_PAGE),
    }


def check_for_update() -> dict:
    """Compare this copy with GitHub. It only reads: nothing is downloaded."""
    local = local_build_info()
    result = {"ok": False, "repo": UPDATE_REPO, "url": UPDATE_PAGE,
              "local": local, "remote": None, "status": "error", "error": ""}
    try:
        remote = remote_build_info()
    except urllib.error.HTTPError as exc:
        result["error"] = (f"GitHub could not show the repository (HTTP {exc.code}); it may be private or renamed."
                           if exc.code in (403, 404)
                           else f"GitHub answered with HTTP {exc.code}.")
        return result
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        result["error"] = f"Could not reach GitHub: {getattr(exc, 'reason', exc)}"
        return result
    result["remote"] = remote
    result["ok"] = True
    if not local["git"]:
        result["status"] = "unknown"
    elif local["commit"] == remote["sha"]:
        result["status"] = "current"
    elif remote["sha"] and _git_run(["cat-file", "-e", remote["sha"] + "^{commit}"], timeout=3)[0]:
        # GitHub's newest commit is already in this copy's history, so this
        # copy also has local work that was never pushed.
        result["status"] = "ahead"
    else:
        result["status"] = "available"
    return result


# --------------------------------------------------------------------------
# optional HTTPS with a self-made certificate (user/https/)
# --------------------------------------------------------------------------

def _der_len(n: int) -> bytes:
    if n < 0x80:
        return bytes([n])
    raw = n.to_bytes((n.bit_length() + 7) // 8, "big")
    return bytes([0x80 | len(raw)]) + raw


def _der(tag: int, body: bytes) -> bytes:
    return bytes([tag]) + _der_len(len(body)) + body


def _der_int(value: int) -> bytes:
    raw = value.to_bytes(max(1, (value.bit_length() + 8) // 8), "big")
    if raw[0] & 0x80:
        raw = b"\x00" + raw
    return _der(0x02, raw)


def _der_seq(*items: bytes) -> bytes:
    return _der(0x30, b"".join(items))


def _der_oid(dotted: str) -> bytes:
    parts = [int(x) for x in dotted.split(".")]
    out = bytearray([40 * parts[0] + parts[1]])
    for part in parts[2:]:
        chunk = [part & 0x7F]
        part >>= 7
        while part:
            chunk.append(0x80 | (part & 0x7F))
            part >>= 7
        out.extend(reversed(chunk))
    return _der(0x06, bytes(out))


def _pem(label: str, der: bytes) -> str:
    body = base64.b64encode(der).decode("ascii")
    lines = [body[i:i + 64] for i in range(0, len(body), 64)]
    return (f"-----BEGIN {label}-----\n" + "\n".join(lines)
            + f"\n-----END {label}-----\n")


_SMALL_PRIMES = (3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47)


def _is_prime(n: int) -> bool:
    for p in _SMALL_PRIMES:
        if n % p == 0:
            return n == p
    d, s = n - 1, 0
    while d % 2 == 0:
        d //= 2
        s += 1
    for _ in range(24):
        a = 2 + secrets.randbelow(n - 3)
        x = pow(a, d, n)
        if x in (1, n - 1):
            continue
        for _ in range(s - 1):
            x = pow(x, 2, n)
            if x == n - 1:
                break
        else:
            return False
    return True


def _random_prime(bits: int) -> int:
    while True:
        cand = secrets.randbits(bits) | (1 << (bits - 1)) | 1
        if any(cand % p == 0 for p in _SMALL_PRIMES):
            continue
        if _is_prime(cand):
            return cand


def _self_signed_python(cert_path: Path, key_path: Path) -> None:
    """Make a 2048-bit RSA key and a self-signed certificate, stdlib only."""
    e = 65537
    while True:
        p = _random_prime(1024)
        q = _random_prime(1024)
        if p == q:
            continue
        phi = (p - 1) * (q - 1)
        if phi % e:
            break
    n = p * q
    d = pow(e, -1, phi)
    now = dt.datetime.now(dt.timezone.utc)
    times = _der_seq(
        _der(0x17, (now - dt.timedelta(days=1)).strftime("%y%m%d%H%M%SZ").encode()),
        _der(0x17, (now + dt.timedelta(days=825)).strftime("%y%m%d%H%M%SZ").encode()),
    )
    name = _der_seq(
        _der(0x31, _der_seq(_der_oid("2.5.4.10"), _der(0x0C, b"Calibre Crawler"))),
        _der(0x31, _der_seq(_der_oid("2.5.4.3"), _der(0x0C, b"localhost"))),
    )
    spki = _der_seq(
        _der_seq(_der_oid("1.2.840.113549.1.1.1"), b"\x05\x00"),
        _der(0x03, b"\x00" + _der_seq(_der_int(n), _der_int(e))),
    )
    san = _der_seq(_der(0x82, b"localhost"),
                   _der(0x87, socket.inet_aton("127.0.0.1")))
    exts = (
        _der_seq(_der_oid("2.5.29.19"), _der(0x01, b"\xff"),
                 _der(0x04, _der_seq())),
        _der_seq(_der_oid("2.5.29.15"), _der(0x01, b"\xff"),
                 _der(0x04, _der(0x03, b"\x05\xa0"))),
        _der_seq(_der_oid("2.5.29.37"),
                 _der(0x04, _der_seq(_der_oid("1.3.6.1.5.5.7.3.1")))),
        _der_seq(_der_oid("2.5.29.17"), _der(0x04, san)),
    )
    sig_alg = _der_seq(_der_oid("1.2.840.113549.1.1.11"), b"\x05\x00")
    tbs = _der_seq(
        _der(0xA0, _der_int(2)),
        _der_int(secrets.randbits(63) | 1),
        sig_alg,
        name,
        times,
        name,
        spki,
        _der(0xA3, _der_seq(*exts)),
    )
    prefix = bytes.fromhex("3031300d060960864801650304020105000420")
    digest = hashlib.sha256(tbs).digest()
    size = (n.bit_length() + 7) // 8
    block = (b"\x00\x01" + b"\xff" * (size - 3 - len(prefix) - len(digest))
             + b"\x00" + prefix + digest)
    sig = pow(int.from_bytes(block, "big"), d, n).to_bytes(size, "big")
    cert_der = _der_seq(tbs, sig_alg, _der(0x03, b"\x00" + sig))
    key_der = _der_seq(
        _der_int(0), _der_int(n), _der_int(e), _der_int(d),
        _der_int(p), _der_int(q), _der_int(d % (p - 1)),
        _der_int(d % (q - 1)), _der_int(pow(q, -1, p)),
    )
    cert_path.write_text(_pem("CERTIFICATE", cert_der), encoding="ascii")
    key_path.write_text(_pem("RSA PRIVATE KEY", key_der), encoding="ascii")


def _self_signed_openssl(cert_path: Path, key_path: Path) -> bool:
    """Try OpenSSL first; it is faster than the built-in key maker."""
    exe = shutil.which("openssl")
    if not exe:
        return False
    cmd = [exe, "req", "-x509", "-newkey", "rsa:2048", "-nodes",
           "-keyout", str(key_path), "-out", str(cert_path),
           "-days", "825", "-subj", "/O=Calibre Crawler/CN=localhost",
           "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1"]
    try:
        run = subprocess.run(cmd, stdout=subprocess.DEVNULL,
                             stderr=subprocess.DEVNULL, timeout=60)
    except (OSError, subprocess.SubprocessError):
        return False
    return run.returncode == 0 and cert_path.is_file() and key_path.is_file()


def _cert_expired(cert: Path) -> bool:
    try:
        info = ssl._ssl._test_decode_cert(str(cert))
        end = ssl.cert_time_to_seconds(info["notAfter"])
    except Exception:
        return False
    return end < time.time() + 86400


def https_files() -> tuple[Path, Path]:
    """Reuse or make the certificate for the secure mode (user/https/)."""
    HTTPS_DIR.mkdir(parents=True, exist_ok=True)
    cert = HTTPS_DIR / "cert.pem"
    key = HTTPS_DIR / "key.pem"
    if cert.is_file() and key.is_file() and not _cert_expired(cert):
        return cert, key
    for junk in (cert, key):
        try:
            junk.unlink()
        except OSError:
            pass
    print("  Making the HTTPS certificate (first run)...", flush=True)
    if not _self_signed_openssl(cert, key):
        _self_signed_python(cert, key)
    try:
        os.chmod(key, 0o600)
    except OSError:
        pass
    return cert, key


def _exclusive_bind(host: str, port: int) -> socket.socket | None:
    """Our own socket on host:port, or None when somebody already holds it."""
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    if _EXCLUSIVE_ADDR:
        s.setsockopt(socket.SOL_SOCKET, _EXCLUSIVE_ADDR, 1)
    try:
        s.bind((host, port))
    except OSError:
        s.close()
        return None
    return s


def find_free_port(host: str, start: int = 8765, limit: int = 10000) -> int:
    """The first port at or after `start` that nothing is listening on.

    Used when no port is given, so a busy port never stops the app from
    starting. Scans upward and stops at 65535.
    """
    port = max(1024, int(start or 8765))
    last = min(65535, port + max(1, limit))
    while port <= last:
        if not port_in_use(host, port):
            return port
        port += 1
    raise RuntimeError(f"no free port found between {start} and {last}")


def port_in_use(host: str, port: int) -> bool:
    s = _exclusive_bind(host, port)
    if s is None:
        return True
    s.close()
    return False


def served_state(host: str, port: int, timeout: float = 2.0) -> dict | None:
    """The /api/state of whatever answers on the port, when it answers as JSON.

    Tries plain HTTP first, then HTTPS with any certificate accepted, so a
    server in secure mode (--https) is still recognised and never started
    twice on one port.
    """
    ctx = ssl._create_unverified_context()
    for scheme in ("http", "https"):
        try:
            url = f"{scheme}://{host}:{port}/api/state"
            if scheme == "https":
                with urllib.request.urlopen(url, timeout=timeout,
                                            context=ctx) as res:
                    data = json.loads(res.read())
            else:
                with urllib.request.urlopen(url, timeout=timeout) as res:
                    data = json.loads(res.read())
        except Exception:
            continue
        if isinstance(data, dict):
            return data
    return None


def is_crawler(data: dict | None) -> bool:
    if not data:
        return False
    if str(data.get("version", "")).startswith("CalibreCrawler"):
        return True
    return "libraries" in data and "active" in data  # older build still counts


def ago(seconds: float) -> str:
    s = max(0, int(seconds))
    if s < 90:
        return f"{s}s"
    if s < 5400:
        return f"{s // 60}m {s % 60}s"
    if s < 86400:
        return f"{s // 3600}h {(s % 3600) // 60}m"
    return f"{s // 86400}d {(s % 86400) // 3600}h"


def port_report(host: str, port: int) -> list[str] | None:
    """Who is on this port? None when it is free, else lines to print."""
    if not port_in_use(host, port):
        return None
    url = f"http://{host}:{port}/"
    data = served_state(host, port)
    if not is_crawler(data):
        return [f"Port {port} is already in use by another program, not Calibre Crawler.",
                f"  url:      {url}",
                "Refusing to start - stop that program, or start elsewhere:"
                f"  python server.py --port {port + 1}"]
    assert data is not None
    path, mtime, size = script_stamp()
    pid = data.get("pid")
    up = data.get("uptime")
    lines = [f"Calibre Crawler is already answering on port {port} - refusing to "
             "start a second server.",
             f"  version:  {data.get('version') or 'unknown build'}",
             f"  url:      {url}"]
    if pid:
        lines.append(f"  pid:      {pid}")
    started = str(data.get("started") or "").replace("T", " ")
    if started:
        since = f"  ({ago(up)} ago)" if isinstance(up, (int, float)) else ""
        lines.append(f"  started:  {started}{since}")
    theirs = str(data.get("script") or "")
    if theirs:
        lines.append(f"  script:   {theirs}")
    stale = ""
    try:
        old = (int(data["script_mtime"]), int(data["script_size"]))
    except (KeyError, TypeError, ValueError):
        stale = "that build predates this check and cannot report its own code"
    else:
        if theirs and os.path.normcase(theirs) != os.path.normcase(path):
            stale = f"it runs a different copy of the app than this one ({path})"
        elif old != (mtime, size):
            stale = "it loaded a different server.py than the one on disk now (stale code)"
    if stale:
        when = dt.datetime.fromtimestamp(mtime).strftime("%d %b %Y %H:%M") if mtime else "?"
        lines += [f"  stale:    {stale}",
                  f"  on disk:  {path}  (modified {when})"]
    if pid:
        lines.append(f"  stop it:  taskkill /PID {pid} /F")
    lines.append("Use the instance above, or stop it first, or start elsewhere:"
                 f"  python server.py --port {port + 1}")
    return lines


PORT = DEFAULT_CONFIG["port"]


def open_browser(url: str) -> None:
    """Open url in the browser the launcher picked, else the Windows default.

    open-browser.bat exports PREVIEW_BROWSER with the .exe the user chose;
    webbrowser.open alone would always land in the default browser. A pick
    that wanted an app window also exports PREVIEW_BROWSER_FLAGS: the extra
    switches, with $URL where the address goes.
    """
    exe = os.environ.get("PREVIEW_BROWSER", "").strip()
    flags = os.environ.get("PREVIEW_BROWSER_FLAGS", "").strip()
    if exe:
        try:
            if sys.platform == "darwin" and exe.endswith(".app"):
                subprocess.Popen(["open", "-a", exe, url])
                return
            if flags:
                # one string, not a list: Windows keeps the quotes inside it
                # as typed, and the flags may hold a quoted profile path.
                subprocess.Popen(f'"{exe}" ' + flags.replace("$URL", url))
            else:
                subprocess.Popen([exe, url])
            return
        except OSError:
            pass
    webbrowser.open(url)


def main() -> int:
    global LIBRARIES, ACTIVE, TOOLS, PORT
    cfg = load_config()

    ap = argparse.ArgumentParser(
        description="Calibre Crawler - fast search for Calibre libraries")
    ap.add_argument("--library", action="append",
                    help="path to a Calibre library folder (repeatable)")
    ap.add_argument("--root", action="append", help="folder to scan for libraries")
    ap.add_argument("--all", action="store_true", help="start in all-libraries mode")
    ap.add_argument("--port", type=int, default=None,
                    help="port to listen on (default: first free port from 8765)")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--https", action="store_true",
                    help="serve over HTTPS with a self-made certificate")
    ap.add_argument("--no-https", action="store_true",
                    help="use plain HTTP even when config.json sets https")
    ap.add_argument("--viewer", help="path to ebook-viewer(.exe)")
    ap.add_argument("--editor", help="path to ebook-edit(.exe)")
    ap.add_argument("--open", action="store_true", help="open the browser on start")
    args = ap.parse_args()

    use_https = bool(args.https or cfg.get("https")) and not args.no_https
    scheme = "https" if use_https else "http"

    if args.library:
        cfg["libraries"] = [{"path": p} for p in args.library]
    if args.root:
        cfg["roots"] = args.root
    if args.viewer:
        cfg["viewer"] = args.viewer
    if args.editor:
        cfg["editor"] = args.editor
    if args.all:
        cfg["active"] = "*"

    # Resolve the port. With no --port, walk upward from the configured one
    # (8765 by default) until a free port turns up. An explicit --port is
    # honoured as-is and refused if something already holds it.
    if args.port is None:
        base = int(cfg.get("port") or 8765)
        chosen = find_free_port(args.host, base)
        if chosen != base:
            print(f"Port {base} is busy; using {chosen}.")
        args.port = chosen

    # who is on the port? never share it: two servers on one port means the
    # browser keeps talking to whichever one bound first (stale code).
    busy = port_report(args.host, args.port)
    if busy:
        print("\n".join(busy))
        if args.open:
            open_browser(f"{scheme}://{args.host}:{args.port}/")
        return 1

    PORT = args.port
    try:
        httpd = Server((args.host, PORT), Handler)
    except OSError as exc:
        print(f"Could not listen on {args.host}:{PORT} - {exc}")
        print("\n".join(port_report(args.host, PORT) or
                        ["Another process took the port after it was checked; rerun to see it."]))
        return 1

    if use_https:
        try:
            cert, key = https_files()
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.minimum_version = ssl.TLSVersion.TLSv1_2
            ctx.load_cert_chain(certfile=str(cert), keyfile=str(key))
            httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
        except Exception as exc:
            print(f"Could not start HTTPS: {exc}")
            print("Start without --https, or delete user/https/ to make a new certificate.")
            httpd.server_close()
            return 1

    startup_banner()
    if use_https:
        print("  Secure: HTTPS with a self-made certificate (user/https/cert.pem).")
        print("          Trust it once per browser; delete user/https/ to renew it.")
    LIBRARIES = resolve_libraries(cfg)
    if LIBRARIES:
        print(f"  Counting books in {len(LIBRARIES)} "
              f"librar{'y' if len(LIBRARIES) == 1 else 'ies'}...", flush=True)
    counts_for(LIBRARIES, count_line)

    ACTIVE = cfg.get("active") or "*"
    if isinstance(ACTIVE, str):
        if ACTIVE != "*" and not lib_by_key(ACTIVE):
            ACTIVE = "*"
    elif isinstance(ACTIVE, list):
        ACTIVE = [k for k in ACTIVE if lib_by_key(k)]
        if ACTIVE and set(ACTIVE) >= {lib["key"] for lib in LIBRARIES}:
            ACTIVE = "*"
    TOOLS = resolve_tools(cfg)

    save_config(cfg)  # remember what we found (save_config writes LIBRARIES)

    if not LIBRARIES:
        print("No Calibre library found.")
        print("Pass --library \"D:\\myEbooks\\Some Library\" or use the web page to add one.")
    else:
        print(f"{len(LIBRARIES)} librar{'y' if len(LIBRARIES) == 1 else 'ies'}:")
        for lib in LIBRARIES:
            print(f"  [{lib['key']}] {lib['name']:<28} {lib['books']:>6} books  {lib['path']}")
        print(f"Viewer  : {TOOLS['viewer'] or '(not found)'}")
        print(f"Editor  : {TOOLS['editor'] or '(not found)'}")

    url = f"{scheme}://{args.host}:{PORT}/"
    print(f"Open    : {url}")
    print(f"Instance: pid {os.getpid()}  (exclusive bind on port {PORT})")
    if args.open:
        open_browser(url)
    # Bring in Moon+ marks in the background, so the reader picks up folds
    # and places added on a phone without a manual Moon-Sync run.
    def _moon_sync_bg():
        try:
            import time, subprocess, sys as _sys
            time.sleep(2)
            moon = Path.home() / "Dropbox" / "Apps" / "Books" / ".Moon+"
            if not moon.is_dir():
                return
            script = Path(__file__).resolve().parent / "moon_import.py"
            subprocess.run([_sys.executable, str(script), "--all",
                            "--moon-dir", str(moon), "--quiet"],
                           stdout=subprocess.DEVNULL,
                           stderr=subprocess.DEVNULL)
        except Exception:
            pass
    import threading
    threading.Thread(target=_moon_sync_bg, daemon=True).start()

    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nbye")
    return 0


if __name__ == "__main__":
    sys.exit(main())
