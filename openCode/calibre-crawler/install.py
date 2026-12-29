#!/usr/bin/env python3
"""Calibre Crawler - setup.

Double-click install.bat and this installs the whole thing: it copies the app
to a permanent folder, finds the Calibre libraries and writes config.json,
adds a desktop and a Start-menu shortcut, checks the copied files and starts
the reader. Nothing is asked - there is nothing to answer.

Standard library only. It touches nothing outside the install folder and the
user's own shortcuts: no registry keys, no services, no admin rights, which is
also why it never trips a pending-reboot check the way a real installer can.

    install.py                 silent install with every default
    install.py --ask           ask where to install and which folders to scan
    install.py --dir PATH      install somewhere else
    install.py --roots "A;B"   library folders to scan, instead of detecting
    install.py --no-shortcuts  skip the shortcuts
    install.py --no-launch     do not start the app afterwards

On Linux the same script installs to ~/.local/share/Calibre Crawler and adds
an application-menu entry (through run.sh --install-menu) instead of the two
Windows shortcuts.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

APP_NAME = "Calibre Crawler"
HERE = Path(__file__).resolve().parent


def default_dir() -> Path:
    """Where a per-user install belongs on this platform."""
    if os.name == "nt":
        return Path(os.environ.get("LOCALAPPDATA") or Path.home()) / APP_NAME
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / APP_NAME
    data = os.environ.get("XDG_DATA_HOME") or str(Path.home() / ".local" / "share")
    return Path(data) / APP_NAME


DEFAULT_DIR = default_dir()

# What an install is made of. Everything else in the shipped folder is data,
# documentation or build tooling.
COPY_FILES = {
    "server.py", "reader.py", "moon_import.py", "tts_reader.py",
    "reader.html", "index.html",
    "notebook.html", "header-text.svg",
    "favicon.svg", "cc.ico", "CC.bat", "Moon-Sync.bat", "open-browser.bat",
    "choose-browser.bat", "install.bat", "install.py", "install-tts.bat", "run.sh",
    "Calibre Crawler.command",
    "SHIP-README.txt", "config.example.json", "manifest.webmanifest",
    "sw.js", "offline.html", "favicon.png",
}
COPY_DIRS = {"vendor", "js", "thesaurus"}
SKIP_DIRS = {"__pycache__", ".reader-cache", ".freebuff", "myResources",
             "Documentation", "tools"}
SKIP_SUFFIXES = (".pyc", ".log", ".lnk")

# Never overwritten by a second run: this is the reader's own data.
KEEP = {"config.json", "searches.json", "unread.json", "shelves.json",
        "reader-state.json", "reader-state.json.bak"}

REQUIRED = (
    "server.py", "reader.py", "moon_import.py", "tts_reader.py",
    "reader.html", "index.html",
    "notebook.html", "header-text.svg", "favicon.svg",
    "CC.bat", "Moon-Sync.bat", "open-browser.bat", "choose-browser.bat",
    "install-tts.bat", "run.sh", "Calibre Crawler.command",
    "manifest.webmanifest", "sw.js", "offline.html", "favicon.png",
    "js/reader-main.js",
    "js/user-fonts.js",
    "js/cefr-words.json",
    "thesaurus/index.json",
    "thesaurus/chunks/a.json",
    "thesaurus/irregular-forms.json",
    "thesaurus/LICENSE.md",
    "thesaurus/WNDB_License.txt",
    "thesaurus/CREDITS.md",
    "vendor/quotecard/cardmaker.css", "vendor/quotecard/cardmaker.js",
    "vendor/quotecard/cardengine.js", "vendor/quotecard/cardfonts.js",
    "vendor/quotecard/fonts/card/inter-400.woff2",
    "vendor/quotecard/fonts/card/oswald-400.woff2",
    "vendor/quotecard/fonts/card/montserrat-400.woff2",
    "vendor/quotecard/fonts/card/ebgaramond-400.woff2",
    "vendor/quotecard/fonts/card/jetbrainsmono-400.woff2",
    "vendor/reader-fonts/roboto-condensed-400.woff2",
    "vendor/reader-fonts/cinzel-400.woff2",
    "vendor/reader-fonts/barlow-condensed-400.woff2",
    "vendor/reader-fonts/open-sans-400.woff2",
    "vendor/reader-fonts/source-sans-3-400.woff2",
    "vendor/reader-fonts/lato-400.woff2",
    "vendor/reader-fonts/bebas-neue-400.woff2",
)

# No fixed library folder: the app reads Calibre's own library list first, so a
# fresh install already sees every library Calibre knows about. These roots are
# only for libraries Calibre has never been told about.
DEFAULT_CONFIG = {
    "roots": [],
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

LIBRARY_SKIP = {
    "$recycle.bin", "system volume information", "windows", "program files",
    "program files (x86)", "programdata", "appdata", "node_modules",
    "__pycache__", ".git", ".cache", "temp", "tmp",
}


def say(line: str = "") -> None:
    print(line, flush=True)


def ask(prompt: str, default: str) -> str:
    """One line of input, with Enter (or no console at all) taking the default."""
    try:
        got = input(f"{prompt} [{default}]: ").strip()
    except (EOFError, KeyboardInterrupt):
        say()
        got = ""
    return got or default


# --------------------------------------------------------------- libraries ---

def scan_for_libraries(roots, max_depth: int = 3, budget: float = 6.0) -> list[str]:
    """Folders under roots that hold a metadata.db. Never descends into one."""
    found: list[str] = []
    seen = 0
    started = time.time()
    for root in roots:
        if not root or not os.path.isdir(root):
            continue
        queue = [(Path(root), 0)]
        while queue:
            current, depth = queue.pop(0)
            seen += 1
            if seen > 40000 or time.time() - started > budget:
                return found
            try:
                with os.scandir(current) as it:
                    entries = list(it)
            except OSError:
                continue
            if any(e.is_file() and e.name == "metadata.db" for e in entries):
                found.append(str(current))
                continue
            if depth >= max_depth:
                continue
            for e in entries:
                try:
                    if (e.is_dir() and e.name.lower() not in LIBRARY_SKIP
                            and not e.name.startswith(".")):
                        queue.append((Path(e.path), depth + 1))
                except OSError:
                    continue
    return found


def candidates() -> list[str]:
    """The places a Calibre library usually lives, cheap to check."""
    out = [str(Path.home() / "Calibre Library"),
           str(Path.home() / "Documents" / "Calibre Library"),
           r"D:\myEbooks", r"D:\Calibre Library", r"C:\Calibre Library",
           r"E:\Calibre Library"]
    for letter in "CDEFGHIJKLMNOPQRSTUVWXYZ":
        drive = Path(letter + ":\\")
        if drive.exists():
            out.append(str(drive))
    return out


def common_root(paths: list[str]) -> list[str]:
    """The folder(s) to scan: one parent when the libraries share it."""
    parents = sorted({str(Path(p).parent) for p in paths})
    if len(parents) == 1:
        return parents
    try:
        shared = os.path.commonpath(parents)
    except ValueError:
        return parents
    return [shared] if shared and Path(shared).name else parents


def detect_roots() -> tuple[list[str], list[str]]:
    """Libraries found on this machine, and the folder worth scanning for them."""
    found = scan_for_libraries(candidates(), max_depth=2, budget=5.0)
    return found, (common_root(found) if found else [])


def choose_roots(roots_arg: str, existing: list[str]) -> list[str]:
    """Only used by --ask: let the reader say which folder to scan."""
    if roots_arg:
        return [p.strip().strip('"') for p in roots_arg.split(";") if p.strip()]
    found, roots = detect_roots()
    if found:
        say("  Found:")
        for lib in found[:12]:
            say("    " + lib)
        if len(found) > 12:
            say(f"    ... and {len(found) - 12} more")
    else:
        say("  None found automatically.")
    default = ";".join(existing or roots or ["D:\\myEbooks"])
    say()
    say("Which folder should the app scan for Calibre libraries?")
    say("(Several folders can be separated by ; )")
    picked = ask("Folder", default)
    return [p.strip().strip('"') for p in picked.split(";") if p.strip()]


# ------------------------------------------------------------------ config ---

def read_json(path: Path) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def write_config(target: Path, roots: list[str], force_roots: bool) -> bool:
    """Create config.json, or add the roots to the one already there."""
    cfg_path = target / "config.json"
    if cfg_path.exists():
        cfg = read_json(cfg_path)
        if not cfg:
            cfg = json.loads(json.dumps(DEFAULT_CONFIG))
        if not force_roots and cfg.get("roots"):
            return False
        cfg["roots"] = roots
        cfg_path.write_text(json.dumps(cfg, indent=2) + "\n", encoding="utf-8")
        return True

    example = read_json(target / "config.example.json")
    cfg = example or json.loads(json.dumps(DEFAULT_CONFIG))
    cfg["roots"] = roots
    cfg.setdefault("libraries", [])
    cfg_path.write_text(json.dumps(cfg, indent=2) + "\n", encoding="utf-8")
    return True


# ----------------------------------------------------------------- copying ---

def copy_app(target: Path) -> int:
    """Copy the program over the target, leaving any data files alone."""
    target.mkdir(parents=True, exist_ok=True)
    copied = 0
    for name in sorted(COPY_FILES):
        src = HERE / name
        if (not src.is_file() or name in KEEP
                or name.endswith(SKIP_SUFFIXES)):
            continue
        shutil.copy2(src, target / name)
        copied += 1
    for folder in sorted(COPY_DIRS):
        src_dir = HERE / folder
        if not src_dir.is_dir():
            continue
        for root, dirs, files in os.walk(src_dir):
            dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
            rel = Path(root).relative_to(HERE)
            (target / rel).mkdir(parents=True, exist_ok=True)
            for fn in files:
                if fn.endswith(SKIP_SUFFIXES):
                    continue
                shutil.copy2(Path(root) / fn, target / rel / fn)
                copied += 1
    fix_launcher(target)
    return copied


def fix_launcher(target: Path) -> None:
    """Give run.sh Unix line endings and its executable bit.

    A zip carries both badly (some unpackers drop the mode, and a checkout on
    Windows can rewrite every line as CRLF), and either one stops bash with
    "$'\r': command not found" before a single line of the app runs.
    """
    run = target / "run.sh"
    if not run.is_file():
        return
    try:
        body = run.read_bytes().replace(b"\r\n", b"\n").replace(b"\r", b"\n")
        run.write_bytes(body)
        os.chmod(run, 0o755)
    except OSError:
        pass
    command = target / "Calibre Crawler.command"
    if command.is_file():
        try:
            body = command.read_bytes().replace(b"\r\n", b"\n").replace(b"\r", b"\n")
            command.write_bytes(body)
            os.chmod(command, 0o755)
        except OSError:
            pass


def verify(target: Path) -> list[str]:
    """The files the app cannot start without, and whether they compile."""
    missing = [r for r in REQUIRED if not (target / r).is_file()]
    broken: list[str] = []
    for name in ("server.py", "reader.py", "moon_import.py", "tts_reader.py"):
        py = target / name
        if not py.is_file():
            continue
        check = subprocess.run([sys.executable, "-m", "py_compile", str(py)],
                               capture_output=True, text=True)
        if check.returncode != 0:
            broken.append(f"{name}: does not compile")
    cache = target / "__pycache__"
    if cache.is_dir():
        shutil.rmtree(cache, ignore_errors=True)
    return missing + broken


# --------------------------------------------------------------- shortcuts ---

def ps_quote(value: str) -> str:
    return "'" + str(value).replace("'", "''") + "'"


def make_shortcuts(target: Path) -> list[str]:
    """Desktop and Start-menu shortcuts, through the shell's own COM object."""
    icon = target / "cc.ico"
    script = f"""$ErrorActionPreference = 'Stop'
$shell = New-Object -ComObject WScript.Shell
$target = {ps_quote(str(target / 'CC.bat'))}
$workdir = {ps_quote(str(target))}
$icon = {ps_quote(str(icon) if icon.is_file() else '')}
function Make($path, $args = '') {{
  $s = $shell.CreateShortcut($path)
  $s.TargetPath = $target
  $s.WorkingDirectory = $workdir
  if ($args) {{ $s.Arguments = $args }}
  if ($icon) {{ $s.IconLocation = "$icon,0" }}
  $s.Description = 'Calibre Crawler - faceted search for Calibre libraries'
  $s.Save()
  Write-Output $path
}}
$desktop = [Environment]::GetFolderPath('Desktop')
$programs = [Environment]::GetFolderPath('Programs')
Make (Join-Path $desktop '{APP_NAME}.lnk')
Make (Join-Path $programs '{APP_NAME}.lnk')
Make (Join-Path $desktop '{APP_NAME} - choose browser.lnk') '--choose-browser'
Make (Join-Path $programs '{APP_NAME} - choose browser.lnk') '--choose-browser'
"""
    made: list[str] = []
    tmp = None
    try:
        fd, tmp = tempfile.mkstemp(suffix=".ps1")
        os.close(fd)
        Path(tmp).write_text(script, encoding="utf-8")
        res = subprocess.run(
            ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass",
             "-File", tmp],
            capture_output=True, text=True)
        if res.returncode == 0:
            made = [ln.strip() for ln in res.stdout.splitlines() if ln.strip()]
    except OSError:
        pass
    finally:
        if tmp:
            try:
                os.unlink(tmp)
            except OSError:
                pass
    return made


# ------------------------------------------------------------------ tidy up ---

def hide_setup(folder: Path) -> list[str]:
    """Tuck install.bat and install.py out of sight once setup has worked.

    Hidden rather than moved: this folder is what a later update copies from,
    so the two files have to stay where they are to keep that working. Only
    the attributes change - nothing is deleted.
    """
    if os.name != "nt":
        return []
    import ctypes

    hidden_attr = 0x2
    done: list[str] = []
    for name in ("install.bat", "install.py"):
        path = folder / name
        if not path.is_file():
            continue
        try:
            current = ctypes.windll.kernel32.GetFileAttributesW(str(path))
            if current == -1 or current & hidden_attr:
                continue
            if ctypes.windll.kernel32.SetFileAttributesW(str(path),
                                                        current | hidden_attr):
                done.append(name)
        except (AttributeError, OSError):
            pass
    return done


# ------------------------------------------------------------------- start ---

def make_menu_entry(target: Path) -> list[str]:
    """The application-menu entry, written by the launcher itself.

    run.sh already knows the .desktop format, so asking it keeps one copy of
    that knowledge rather than two that can drift apart.
    """
    run = target / "run.sh"
    if not run.is_file():
        return []
    try:
        res = subprocess.run(["bash", str(run), "--install-menu"],
                             capture_output=True, text=True, timeout=30)
    except (OSError, subprocess.SubprocessError):
        return []
    if res.returncode != 0:
        return []
    return [ln.strip() for ln in res.stdout.splitlines()
            if ln.strip().endswith((".desktop", ".app"))]


def launch(target: Path) -> None:
    try:
        if os.name == "nt":
            subprocess.Popen(["cmd", "/c", "start", "", str(target / "CC.bat")],
                             cwd=str(target), close_fds=True)
        else:
            subprocess.Popen([sys.executable, str(target / "server.py"), "--open"],
                             cwd=str(target), close_fds=True)
    except OSError as exc:
        say(f"Could not start it automatically ({exc}); start it by hand.")


def parse_args() -> argparse.Namespace:
    ap = argparse.ArgumentParser(add_help=True, description="Set up Calibre Crawler.")
    ap.add_argument("--dir", default="",
                    help="install folder (default: %%LOCALAPPDATA%%\\Calibre Crawler"
                         " on Windows, ~/Library/Application Support/Calibre Crawler"
                         " on macOS, ~/.local/share/Calibre Crawler on Linux)")
    ap.add_argument("--roots", default="",
                    help="library folder(s) to scan, separated by ;")
    ap.add_argument("--ask", action="store_true",
                    help="ask where to install and which folders to scan")
    ap.add_argument("--yes", action="store_true",
                    help="silent install with every default (this is the default)")
    ap.add_argument("--no-shortcuts", action="store_true", help="skip the shortcuts")
    ap.add_argument("--no-launch", action="store_true", help="do not start the app")
    return ap.parse_args()


def main() -> None:
    args = parse_args()
    interactive = args.ask

    say("=" * 66)
    say(" " + APP_NAME + " - setup")
    say("=" * 66)

    if sys.version_info < (3, 8):
        say(f"\nPython 3.8 or newer is needed; this is {sys.version.split()[0]}.")
        say("Install it from https://www.python.org/downloads/ and run this again.")
        return

    # 1. Where it goes: the permanent per-user folder, unless told otherwise.
    target = Path(args.dir).expanduser() if args.dir else DEFAULT_DIR
    if interactive:
        target = Path(ask("\nWhere should the app be installed?",
                          str(DEFAULT_DIR)).strip().strip('"') or DEFAULT_DIR)
    in_place = target.resolve() == HERE
    say(f"\n[1/5] Program files: {target}"
        + ("  (running in place)" if in_place else ""))
    if not in_place:
        say(f"      {copy_app(target)} files copied")

    # 2. Libraries: detected, never asked about unless --ask was given.
    existing = [str(r) for r in read_json(target / "config.json").get("roots") or []]
    say("\n[2/5] Calibre libraries")
    if existing and not args.roots:
        roots = existing
        say("      Already set: " + "; ".join(roots))
    elif args.roots:
        roots = [p.strip().strip('"') for p in args.roots.split(";") if p.strip()]
        say("      Using: " + "; ".join(roots))
    elif interactive:
        roots = choose_roots("", existing)
    else:
        found, roots = detect_roots()
        if found:
            say(f"      Found {len(found)}: " + "; ".join(found[:6])
                + (" ..." if len(found) > 6 else ""))
            say("      Scanning: " + "; ".join(roots))
        else:
            roots = []
            say("      None on the usual paths - Calibre's own library list")
            say("      is used instead, so a library Calibre knows still appears.")

    # 3. config.json.
    changed = write_config(target, roots, force_roots=not existing)
    say("\n[3/5] config.json " + ("written" if changed else "kept as it was"))

    # 4. The files it cannot start without.
    problems = verify(target)
    say("\n[4/5] Checking the install...")
    if problems:
        say("      This install is incomplete:")
        for p in problems:
            say("        " + p)
    else:
        say("      All required files are present and import cleanly.")

    # 5. Shortcuts (Windows) or the application-menu entry (Linux).
    say("\n[5/5] Shortcuts")
    if args.no_shortcuts:
        say("      Skipped.")
    else:
        made = make_shortcuts(target) if os.name == "nt" else make_menu_entry(target)
        if made:
            for path in made:
                say("      " + path)
        elif os.name == "nt":
            say("      Could not create shortcuts - start the app with CC.bat.")
        else:
            say("      Could not add the menu entry - start the app with ./run.sh.")

    # The setup files have done their job; leave the folder looking like the
    # app rather than the installer.
    if not in_place and not problems:
        tucked = hide_setup(HERE)
        if tucked:
            say("\n      Hidden, so the folder opens on the app and not the setup:")
            say("      " + ", ".join(tucked))

    say()
    say("-" * 66)
    if problems:
        say("Setup finished with problems (see above).")
        sys.exit(1)
    if os.name == "nt":
        say("Done. It starts from the \"Calibre Crawler\" shortcut, or CC.bat in")
    else:
        say("Done. It starts from the app menu, or run.sh in")
    say(str(target) + ".")
    if not args.no_launch:
        launch(target)


if __name__ == "__main__":
    main()
