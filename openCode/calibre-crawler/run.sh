#!/usr/bin/env bash
# ---------------------------------------------------------------------------
#  Calibre Crawler - launcher (Linux)
#
#  Starts the app and opens the page in the browser. It asks nothing, and any
#  arguments are passed straight to server.py:
#
#      ./run.sh                  start on the port in config.json and open it
#      ./run.sh --port 9000      somewhere else
#      ./run.sh --all            start in all-libraries mode
#
#  Two of its own flags put it in the application menu, so it can be started
#  like any other program:
#
#      ./run.sh --install-menu   add "Calibre Crawler" to the menu
#      ./run.sh --remove-menu    take it out again
#
#  A browser chosen with PREVIEW_BROWSER is used; otherwise the default one.
#  Python 3.8 or newer is needed, and nothing outside the standard library.
# ---------------------------------------------------------------------------
set -u

HERE=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd) || exit 1
cd "$HERE" || exit 1

APP_NAME="Calibre Crawler"
DESKTOP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
DESKTOP_FILE="$DESKTOP_DIR/calibre-crawler.desktop"

say() { printf '%s\n' "$*"; }

# --------------------------------------------------------------- menu entry ---

# Exec= is quoted and % doubled because both are special to the .desktop
# format; Icon= is left bare, which the spec allows for an absolute path.
desktop_entry() {
    local exe=$HERE/run.sh
    local icon=$HERE/favicon.png
    [ -f "$icon" ] || icon=$HERE/favicon.svg
    exe=${exe//\\/\\\\}
    exe=${exe//\"/\\\"}
    exe=${exe//%/%%}
    cat <<EOF
[Desktop Entry]
Type=Application
Name=$APP_NAME
Comment=Faceted search and a reader for Calibre libraries
Exec="$exe"
Path=$HERE
Icon=$icon
Terminal=false
Categories=Office;Viewer;
EOF
}

install_menu() {
    mkdir -p "$DESKTOP_DIR" || {
        say "Could not create $DESKTOP_DIR"
        return 1
    }
    chmod +x "$HERE/run.sh" 2>/dev/null
    desktop_entry > "$DESKTOP_FILE" || {
        say "Could not write $DESKTOP_FILE"
        return 1
    }
    say "Added \"$APP_NAME\" to the application menu."
    say "  $DESKTOP_FILE"
    say "It can be removed again with:  $HERE/run.sh --remove-menu"
}

remove_menu() {
    if [ -f "$DESKTOP_FILE" ]; then
        rm -f "$DESKTOP_FILE"
        say "Removed \"$APP_NAME\" from the application menu."
    else
        say "It was not in the application menu."
    fi
}

case "${1-}" in
    --install-menu) install_menu; exit $? ;;
    --remove-menu)  remove_menu;  exit $? ;;
esac

# ------------------------------------------------------------------- python ---

PY=""
for candidate in python3 python; do
    if command -v "$candidate" >/dev/null 2>&1 &&
       "$candidate" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)' >/dev/null 2>&1; then
        PY=$candidate
        break
    fi
done

if [ -z "$PY" ]; then
    say "Python 3.8 or newer was not found."
    say "Install it with your package manager, for example:"
    say "  Debian/Ubuntu:  sudo apt install python3 python3-tk"
    say "  Fedora:         sudo dnf install python3 python3-tkinter"
    say "  Arch:           sudo pacman -S python tk"
    exit 1
fi

exec "$PY" server.py --open "$@"
