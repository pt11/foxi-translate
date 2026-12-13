#!/bin/sh
# Renders the LINE images from brand/*.html with headless Chrome.
# Output: assets/line/profile.png (640x640), cover.png (1080x878), richmenu-{en,th,my}.png (2500x1686),
#         public/og-image{,-th,-my}.png (1200x630), public/favicon.png (192x192), public/apple-touch-icon.png (180x180)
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
for l in en th my; do render richmenu-$l 1250 843 2; done # rich menus (Free set), one per LINE language
# Website: social share image and home-screen icon.
for v in og:og-image og-th:og-image-th og-my:og-image-my; do
  render "${v%%:*}" 600 315 2 && mv "assets/line/${v%%:*}.png" "public/${v##*:}.png" && echo "  -> public/${v##*:}.png"
done
sips -z 192 192 brand/icon.png --out public/favicon.png >/dev/null && echo "public/favicon.png"
sips -z 180 180 brand/icon.png --out public/apple-touch-icon.png >/dev/null && echo "public/apple-touch-icon.png"
