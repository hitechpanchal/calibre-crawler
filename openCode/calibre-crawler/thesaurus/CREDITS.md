# Thesaurus data credits

The thesaurus data in this folder comes from **Open English WordNet 2026 (base edition)**.

- Source: Open English WordNet, https://en-word.net/
- Release: `2026-edition`
- Data file: `https://en-word.net/static/english-wordnet-2026-json.zip`
- SHA-256: `126d271824ccfb57a991bbdfdf4d73b2662bda54b461a010b1aed83eb2a04597`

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
