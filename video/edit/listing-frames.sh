#!/usr/bin/env bash
# Marketplace listing screenshots: one 4K frame per clip, cropped to 2.047:1 and scaled to 1760x860
# (ListingShot puts it in a rounded frame on the 1840x900 canvas). Output: public/listing/*.png
set -euo pipefail
cd "$(dirname "$0")/.."
shot() { # name clip time x y w h
  ffmpeg -v error -y -ss "$3" -i "public/clips/$2.mp4" -frames:v 1 \
    -vf "crop=$6:$7:$4:$5,scale=1760:860:flags=lanczos" "public/listing/$1.png"
}
shot 1-suggest  composer          62   0    134 3479 1699
shot 2-preview  preview           36.5 857  656 2832 1383
shot 3-conflict queue-conflict    36.5 857  656 2832 1383
shot 4-agent    queue-agent-card  90   954  656 2832 1383
