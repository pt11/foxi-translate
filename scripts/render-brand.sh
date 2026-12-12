#!/bin/sh
# Renders the LINE images from brand/*.html with headless Chrome.
# Output: assets/line/profile.png (640x640), cover.png (1080x878), richmenu.png (2500x1686),
#         public/og.png (1200x630), public/apple-touch-icon.png (180x180)
set -e
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
mkdir -p assets/line
render() { # name css-width css-height scale
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --virtual-time-budget=8000 \
    --force-device-scale-factor="$4" --window-size="$2,$3" \
    --screenshot="$PWD/assets/line/$1.png" "file://$PWD/brand/$1.html" >/dev/null 2>&1
  echo "assets/line/$1.png"
}
render profile 160 160 4
render cover 540 439 2
render richmenu 1250 843 2
# Website: social share image and home-screen icon.
render og 600 315 2 && mv assets/line/og.png public/og.png && echo "  -> public/og.png"
sips -z 180 180 assets/line/profile.png --out public/apple-touch-icon.png >/dev/null && echo "public/apple-touch-icon.png"
