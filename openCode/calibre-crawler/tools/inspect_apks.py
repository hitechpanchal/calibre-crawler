"""Peek inside the .apks bundles in myResources/ without unpacking them.

An .apks file is a zip of split APKs; each APK is a zip too.  There is no
aapt on this machine, so the features are read from the readable strings the
bundles carry: resource and asset file names, plus printable runs in the dex
and in the manifest (which is compiled binary XML, so only its text shows).
"""
import io
import re
import sys
import zipfile

# Words that point at a reading feature, lower-cased.
INTEREST = """
annotation highlight bookmark note comment sync cloud dropbox webdav
dictionary translate tts speech text-to-speech audiobook mp3 player
pdf epub mobi azw comic manga cbz cbr library shelf collection tag
series author publisher cover grid list card view shelf view
theme night dark sepia light font size line spacing margin
progress statistics stats streak goal timer reading time
page turn curl scroll auto scroll speed read aloud immersive
opds catalog calibre kobo kindle
""".split()

WORD = re.compile(rb"[ -~]{4,}")
NAME = re.compile(r"^(res|assets)/", )


def printable(chunk):
    return [m.group(0).decode("ascii", "ignore") for m in WORD.finditer(chunk)]


def summarise(label, data, keep):
    for word in printable(data):
        low = word.lower()
        if any(term in low for term in INTEREST):
            keep.add(word.strip())


def main(path):
    names, hits = set(), set()
    with zipfile.ZipFile(path) as bundle:
        inner = [n for n in bundle.namelist() if n.endswith(".apk")]
        if not inner:
            inner = [n for n in bundle.namelist() if n.endswith((".dex", ".xml"))]
        for apk_name in inner:
            try:
                with zipfile.ZipFile(io.BytesIO(bundle.read(apk_name))) as apk:
                    for entry in apk.namelist():
                        if entry.startswith(("res/", "assets/")):
                            names.add(entry)
                        texty = entry.endswith((".dex", "AndroidManifest.xml", ".json", ".txt", ".xml", ".html"))
                        if texty:
                            summarise(entry, apk.read(entry), hits)
            except zipfile.BadZipFile:
                print(f"  ! {apk_name}: not a zip")
    print(f"== {path}: {len(inner)} apk(s), {len(names)} res/asset entries, {len(hits)} feature strings")
    print("-- layouts")
    for name in sorted(n for n in names if "/layout" in n)[:200]:
        print("  ", name)
    print("-- drawables / other names with feature words")
    for name in sorted(n for n in names if any(t in n.lower() for t in INTEREST))[:200]:
        print("  ", name)
    print("-- strings")
    for word in sorted(hits)[:250]:
        print("  ", word)


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        main(arg)
