#!/usr/bin/env python3
"""Build the compact local thesaurus from Open English WordNet 2026 (base).

Output goes to thesaurus/:
  index.json             metadata, counts, licence/credit paths and chunk map
  chunks/<letter>.json   words starting with a-z, plus other.json for the rest
  irregular-forms.json   lower-case irregular form -> base word (or base words)
  LICENSE.md             Open English WordNet licence and CC BY 4.0 text
  WNDB_License.txt       Princeton WordNet licence notice
  CREDITS.md             required credit and source details

A word record in a chunk has:
  s: [[part of speech, definition, synset words, example?], ...]
  a: [antonym, ...]       (optional)

The base edition is used because the plus edition mostly adds proper names.
Headwords are lower-cased to match book text; senses from case variants are
joined. Irregular forms are kept in one small file. The book text is never
changed by this data or tool.

Run from the calibre-crawler folder:
    python tools/build_thesaurus.py
    python tools/build_thesaurus.py --zip path/to/english-wordnet-2026-json.zip
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import sys
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DEFAULT = ROOT / "thesaurus"

EDITION = "Open English WordNet 2026 (base edition)"
SOURCE_TAG = "2026-edition"
ZIP_URL = "https://en-word.net/static/english-wordnet-2026-json.zip"
ZIP_SHA256 = "126d271824ccfb57a991bbdfdf4d73b2662bda54b461a010b1aed83eb2a04597"
BASE_RAW = ("https://raw.githubusercontent.com/globalwordnet/english-wordnet/"
            f"{SOURCE_TAG}/")
LICENSE_URL = BASE_RAW + "LICENSE.md"
WNDB_URL = BASE_RAW + "WNDB_License.txt"
SOURCE_PAGE = "https://en-word.net/"

EXPECTED = {
    "exactHeadwords": 128063,
    "synsets": 107535,
    "sourceSenses": 185181,
}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "CalibreCrawler-thesaurus/1"})
    with urllib.request.urlopen(req, timeout=90) as res:
        return res.read()


def load_zip(data: bytes, source: str) -> dict:
    digest = hashlib.sha256(data).hexdigest()
    if digest != ZIP_SHA256:
        raise SystemExit(f"source zip checksum changed for {source}: {digest}")
    zf = zipfile.ZipFile(io.BytesIO(data))
    return zf


def bucket_of(word: str) -> str:
    ch = word[:1].lower()
    return ch if len(ch) == 1 and "a" <= ch <= "z" else "other"


def add_note(items: list, value) -> None:
    if value is None:
        return
    values = value if isinstance(value, list) else [value]
    for item in values:
        if isinstance(item, str) and item.strip():
            items.append(item.strip())


def build(zf: zipfile.ZipFile) -> tuple[dict, dict, dict]:
    synsets: dict[str, dict] = {}
    entries: dict[str, dict] = {}
    for name in zf.namelist():
        base = name.rsplit("/", 1)[-1]
        if not base.endswith(".json"):
            continue
        if base == "frames.json":
            continue
        data = json.loads(zf.read(name).decode("utf-8"))
        if base.startswith("entries-"):
            entries.update(data)
        else:
            synsets.update(data)

    # Lower-case lookup key -> ordered synset ids, and each original headword.
    word_senses: dict[str, list[str]] = defaultdict(list)
    sense_word: dict[str, str] = {}
    raw_antonyms: dict[str, list[tuple[str, str]]] = defaultdict(list)
    forms: dict[str, set[str]] = defaultdict(set)
    exact_headwords = len(entries)
    source_senses = 0

    for headword, by_pos in entries.items():
        key = headword.lower()
        if not isinstance(by_pos, dict):
            continue
        for ent in by_pos.values():
            ents = ent if isinstance(ent, list) else [ent]
            for e in ents:
                if not isinstance(e, dict):
                    continue
                for form in e.get("form") or []:
                    if isinstance(form, str) and form.strip():
                        forms[form.strip().lower()].add(key)
                for sense in e.get("sense") or []:
                    if not isinstance(sense, dict):
                        continue
                    sid = sense.get("synset")
                    if not sid or sid not in synsets:
                        continue
                    source_senses += 1
                    sense_id = sense.get("id")
                    if isinstance(sense_id, str):
                        sense_word[sense_id] = key
                    if sid not in word_senses[key]:
                        word_senses[key].append(sid)
                    for name, value in sense.items():
                        if "antonym" in name.lower():
                            vals = value if isinstance(value, list) else [value]
                            for a in vals:
                                if isinstance(a, str):
                                    raw_antonyms[key].append((a, sid))

    def decode_sense_id(sid: str) -> str:
        return sid.split("%", 1)[0].replace("_", " ").strip().lower()

    antonyms: dict[str, list[str]] = {}
    unresolved = 0
    for word, pairs in raw_antonyms.items():
        found = set()
        for sense_id, _ in pairs:
            target = sense_word.get(sense_id) or decode_sense_id(sense_id)
            if not target or target not in word_senses:
                unresolved += 1
                continue
            if target != word:
                found.add(target)
        if found:
            antonyms[word] = sorted(found, key=str.casefold)

    # Build per-word records. Exact source counts are checked before case folding.
    total_senses = 0
    words: dict[str, dict] = {}
    for key in sorted(word_senses):
        senses = []
        for sid in word_senses[key]:
            syn = synsets[sid]
            total_senses += 1
            pos = syn.get("partOfSpeech") or ""
            definition = (syn.get("definition") or [""])[0]
            members = list(syn.get("members") or [])
            examples = syn.get("example") or []
            record = [pos, definition, members]
            if examples:
                record.append(examples[0])
            senses.append(record)
        rec: dict = {"s": senses}
        if key in antonyms:
            rec["a"] = antonyms[key]
        words[key] = rec

    if exact_headwords != EXPECTED["exactHeadwords"]:
        raise SystemExit(f"headword count changed: {exact_headwords}")
    if len(synsets) != EXPECTED["synsets"]:
        raise SystemExit(f"synset count changed: {len(synsets)}")
    if source_senses != EXPECTED["sourceSenses"]:
        raise SystemExit(f"source sense count changed: {source_senses}")

    # Irregular forms: string for one base, sorted array for shared forms.
    form_out: dict[str, object] = {}
    for form in sorted(forms):
        bases = sorted((b for b in forms[form] if b in words), key=str.casefold)
        if not bases:
            continue
        if len(bases) == 1 and bases[0] != form:
            form_out[form] = bases[0]
        elif len(bases) > 1:
            form_out[form] = bases

    return words, form_out, {
        "exactHeadwords": exact_headwords,
        "synsets": len(synsets),
        "sourceSenses": source_senses,
        "senses": total_senses,
        "unresolvedAntonymLinks": unresolved,
    }


def write_json(path: Path, obj, compact: bool = True) -> None:
    if compact:
        text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    else:
        text = json.dumps(obj, ensure_ascii=False, indent=2)
    path.write_text(text + "\n", encoding="utf-8")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--zip", type=Path, help="use a saved source zip instead of downloading")
    ap.add_argument("--out", type=Path, default=OUT_DEFAULT, help="output folder")
    args = ap.parse_args()

    out: Path = args.out
    if args.zip:
        data = args.zip.read_bytes()
        zf = load_zip(data, str(args.zip))
    else:
        print("Downloading", ZIP_URL)
        data = fetch(ZIP_URL)
        zf = load_zip(data, ZIP_URL)

    words, forms, stats = build(zf)
    license_text = fetch(LICENSE_URL).decode("utf-8")
    wndb_text = fetch(WNDB_URL).decode("utf-8")
    if "Creative Commons Attribution 4.0" not in license_text:
        raise SystemExit("licence text does not look like the OEWN licence")
    if "Princeton University" not in wndb_text:
        raise SystemExit("WordNet licence notice is missing Princeton University")

    chunks_dir = out / "chunks"
    chunks_dir.mkdir(parents=True, exist_ok=True)
    for old in chunks_dir.glob("*.json"):
        old.unlink()

    buckets: dict[str, dict] = defaultdict(dict)
    for word in sorted(words, key=str.casefold):
        buckets[bucket_of(word)][word] = words[word]

    chunk_index = {}
    for letter in list("abcdefghijklmnopqrstuvwxyz") + ["other"]:
        if letter == "other" and not buckets.get(letter):
            continue
        chunk_words = buckets.get(letter, {})
        file_rel = f"chunks/{letter}.json"
        write_json(out / file_rel, {"letter": letter, "words": chunk_words})
        chunk_index[letter] = {"file": file_rel, "words": len(chunk_words)}

    write_json(out / "irregular-forms.json", {
        "edition": EDITION,
        "forms": forms,
    })

    index = {
        "format": "calibre-crawler-thesaurus-1",
        "edition": EDITION,
        "language": "en",
        "source": {
            "name": "Open English WordNet",
            "page": SOURCE_PAGE,
            "zipUrl": ZIP_URL,
            "zipSha256": ZIP_SHA256,
            "releaseTag": SOURCE_TAG,
        },
        "license": "CC BY 4.0 (Open English WordNet) + WordNet License (Princeton University)",
        "files": {
            "chunks": "chunks/<letter>.json",
            "irregularForms": "irregular-forms.json",
            "license": "LICENSE.md",
            "wndbLicense": "WNDB_License.txt",
            "credits": "CREDITS.md",
        },
        "schema": {
            "words": "lower-case headword -> record",
            "record": {"s": "senses: [partOfSpeech, definition, members, example?]",
                       "a": "optional list of antonyms"},
            "irregularForms": "lower-case form -> base word, or sorted list of base words",
            "lookup": "Check an exact headword first, then an irregular form. All lookups use lower case.",
            "synsetMembers": "Words in the same meaning group, including the headword. The book word is never changed.",
        },
        "stats": {
            "exactHeadwords": stats["exactHeadwords"],
            "words": len(words),
            "synsets": stats["synsets"],
            "sourceSenses": stats["sourceSenses"],
            "senses": stats["senses"],
            "mergedCaseDuplicateSenses": stats["sourceSenses"] - stats["senses"],
            "antonymWords": sum(1 for w in words.values() if w.get("a")),
            "irregularForms": len(forms),
            "irregularFormCollisions": sum(1 for v in forms.values() if isinstance(v, list)),
            "chunks": len(chunk_index),
        },
        "chunks": chunk_index,
        "irregularForms": {"file": "irregular-forms.json", "forms": len(forms)},
    }
    write_json(out / "index.json", index, compact=False)

    (out / "LICENSE.md").write_text(license_text, encoding="utf-8")
    (out / "WNDB_License.txt").write_text(wndb_text, encoding="utf-8")
    credits = f"""# Thesaurus data credits

The thesaurus data in this folder comes from **{EDITION}**.

- Source: Open English WordNet, {SOURCE_PAGE}
- Release: `{SOURCE_TAG}`
- Data file: `{ZIP_URL}`
- SHA-256: `{ZIP_SHA256}`

Open English WordNet is developed by the Open English WordNet team and is
licensed under Creative Commons Attribution 4.0 International (CC BY 4.0).
It is derived from Princeton WordNet: WordNet 3.1 Copyright 2011 by Princeton
University. All rights reserved. The Princeton WordNet licence notice also
applies.

See `LICENSE.md` and `WNDB_License.txt` in this folder for the full licence
texts and notices.

## Changes made for this app

The source JSON was converted into a compact local format:

- headwords are lower-cased and senses from case variants are joined;
- each sense keeps its part of speech, first definition, synset words and
  first example when present;
- antonyms are collected per word;
- irregular word forms are moved to `irregular-forms.json`;
- words are split into first-letter chunk files (`chunks/a.json` to
  `chunks/z.json`, plus `chunks/other.json` when needed).

No definitions or synset words were rewritten. The book text is never changed.

Built by `tools/build_thesaurus.py`.
"""
    (out / "CREDITS.md").write_text(credits, encoding="utf-8")

    total = sum(p.stat().st_size for p in out.rglob("*") if p.is_file())
    print("Wrote", out)
    print("  exact headwords:", stats["exactHeadwords"])
    print("  lookup words:", len(words))
    print("  synsets:", stats["synsets"], "senses:", stats["senses"],
          "(source", stats["sourceSenses"], ")")
    print("  irregular forms:", len(forms), "antonym words:", index["stats"]["antonymWords"])
    print("  chunks:", len(chunk_index), "total bytes:", total)
    print("  unresolved antonym links:", stats["unresolvedAntonymLinks"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
