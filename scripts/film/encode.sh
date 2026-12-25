#!/usr/bin/env bash
# encode.sh <work folder> <output folder> [wide|720|tall|pictures]
set -euo pipefail
cd "$1"; out="$2"; what="${3:-all}"
want() { [ "$what" = all ] || [ "$what" = "$1" ]; }
ff() { ffmpeg -hide_banner -loglevel error -y "$@"; }
# audio.py already sets the level (about -14 LUFS); this only fades the tail
sound=(-c:a aac -ar 48000 -af "afade=t=out:st=97.6:d=1.4")
h264=(-c:v libx264 -preset slow -profile:v high -pix_fmt yuv420p -x264-params aq-mode=3 -g 120 -movflags +faststart)
colour=(-color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv)
# The frames are JPEGs (BT.601, full range). Say so, or the reds turn pink and the cyans green
to709() { echo "scale=${1}flags=lanczos:in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv"; }

if want wide; then
  ff -framerate 60 -i fL/%06d.jpg -i music.wav -vf "$(to709 "")" "${h264[@]}" "${colour[@]}" -crf 30 -maxrate 4500k -bufsize 9M "${sound[@]}" -b:a 160k -t 99 "$out/film-1080.mp4"
fi
if want 720; then
  ff -framerate 60 -i fL/%06d.jpg -i music.wav -vf "fps=30,$(to709 1280:720:)" "${h264[@]}" "${colour[@]}" -crf 30 -maxrate 1800k -bufsize 3600k "${sound[@]}" -b:a 128k -t 99 "$out/film-720.mp4"
fi
if want tall; then
  ff -framerate 30 -i fP/%06d.jpg -i music.wav -vf "$(to709 720:1280:)" "${h264[@]}" "${colour[@]}" -crf 30 -maxrate 1800k -bufsize 3600k "${sound[@]}" -b:a 128k -t 99 "$out/film-portrait.mp4"
fi
if want pictures; then
  python3 - "$out" <<'PY'
import sys
from PIL import Image
out = sys.argv[1]
wide = lambda t: Image.open(f'fL/{round(t * 60):06d}.jpg')
wide(7.2).resize((1600, 900), Image.LANCZOS).save(f'{out}/poster.webp', quality=78, method=6)
Image.open(f'fP/{round(7.2 * 30):06d}.jpg').resize((720, 1280), Image.LANCZOS).save(f'{out}/poster-portrait.webp', quality=76, method=6)
wide(5.6).crop((0, 36, 1920, 1044)).resize((1200, 630), Image.LANCZOS).save(f'{out}/share.jpg', quality=86, optimize=True, progressive=True)
sheet = Image.new('RGB', (1920, 1080))
for n in range(99):
    sheet.paste(wide(n + 0.5).resize((192, 108), Image.LANCZOS), (n % 10 * 192, n // 10 * 108))
sheet.save(f'{out}/thumbs.webp', quality=62, method=6)
PY
fi
