#!/usr/bin/env bash
# Extracts the frames of an episode's clips (clips/cN.mp4 -> out/frames/cN/%04d.jpg, 30 fps, 1080 px high),
# padded by 2 s with the last frame. Usage: ./extract-frames.sh <episode dir> [clip ...]
set -euo pipefail
dir=$1; shift
clips=${*:-$(cd "$dir/clips" && ls *.mp4 | sed 's/\.mp4$//')}
for c in $clips; do
  rm -rf "$dir/out/frames/$c"; mkdir -p "$dir/out/frames/$c"
  ffmpeg -v error -i "$dir/clips/$c.mp4" -vf "tpad=stop_mode=clone:stop_duration=2,fps=30,scale=-2:1080" -q:v 3 "$dir/out/frames/$c/%04d.jpg"
  echo "$c $(ls "$dir/out/frames/$c" | wc -l)"
done
