#!/usr/bin/env bash
# Remakes the film in assets/film/ from the site as it is now.
#
#   scripts/film/build.sh             everything (about 45 minutes, 3 GB free)
#   scripts/film/build.sh encode      only the last step, from frames already drawn
#
# Needs Node with Playwright, ffmpeg, and Python with numpy, scipy and Pillow.
# Steps: photograph the pages (stills) -> film the demos (rec, clips)
#   -> note the clicks (sfx) -> write the music (audio) -> draw every frame of
#   film.html (render) -> encode.
# After a change to the timing, update CHAPTERS in assets/film.js and
# pages/watch.html, and raise V in assets/film.js.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
work="${FILM_WORK:-$root/.film}"
out="$root/assets/film"
mkdir -p "$work/img" "$out"
cp "$here"/film.html "$here"/film.js "$here"/lib.js "$work/"
cp "$root"/assets/work/{ironlog-body,ironlog-log,ironlog-train,simplicity-desktop,simplicity-phone}.webp "$work/img/"
cd "$work"

if [ "${1:-}" != "encode" ]; then
  python3 -m http.server 8123 --directory "$root" >/dev/null 2>&1 & site=$!
  python3 -m http.server 8131 --directory "$work" >/dev/null 2>&1 & stage=$!
  trap 'kill $site $stage' EXIT
  sleep 1
  node "$here/stills.js"
  node "$here/rec.js"
  node "$here/sfx.js"
  python3 "$here/audio.py"
  rm -rf fL fP
  node "$here/render.js" fL 60
  node "$here/render.js" fP 30 --port
fi

bash "$here/encode.sh" "$work" "$out"
