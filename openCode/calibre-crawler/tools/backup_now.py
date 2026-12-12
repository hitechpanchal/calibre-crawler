"""Write one zip of the app folder before a batch of changes.

Run from anywhere:

    python tools/backup_now.py [tag]

The zip goes to backups/<tag>-YYYYmmdd-HHMM.zip and holds the app folder as
it is now: code, pages, Documentation, tools, user state and config. It leaves
out backups/ itself, __pycache__ and anything git ignores, so a backup of a
backup never grows.
"""

import datetime
import os
import sys
import zipfile
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
OUT = APP / "backups"
SKIP_DIRS = {"backups", "__pycache__", ".git", "node_modules", "profile"}
SKIP_SUFFIX = {".pyc"}


def main() -> int:
    tag = (sys.argv[1] if len(sys.argv) > 1 else "ideas").strip() or "ideas"
    stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M")
    OUT.mkdir(exist_ok=True)
    target = OUT / f"{tag}-{stamp}.zip"
    count = 0
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as zf:
        for root, dirs, files in os.walk(APP):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            for name in files:
                path = Path(root) / name
                if path.suffix.lower() in SKIP_SUFFIX or path == target:
                    continue
                try:
                    zf.write(path, path.relative_to(APP.parent))
                    count += 1
                except OSError:
                    continue
    size = target.stat().st_size / (1024 * 1024)
    print(f"{count} files, {size:.1f} MB -> {target}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
