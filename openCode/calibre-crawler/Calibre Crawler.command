#!/usr/bin/env bash
# Double-click in Finder on macOS to launch Calibre Crawler.
HERE=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd) || exit 1
exec "$HERE/run.sh" "$@"
