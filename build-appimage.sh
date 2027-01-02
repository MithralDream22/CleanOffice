#!/bin/bash
# Builds a CleanOffice test AppImage out of the official ONLYOFFICE 10.0 one.
# Usage: ./build-appimage.sh official.AppImage sdkjs-dir desktop-apps-dir out.AppImage
#
# Both source folders are checkouts of the 10.0 tag with the patches from
# patches/ applied. Needs squashfs-tools, python3, node and about 2 GB of space.
set -euo pipefail

official=$(realpath "$1"); sdkjs=$(realpath "$2"); desktop=$(realpath "$3"); out=$(realpath -m "$4")
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT

(cd "$sdkjs" && python3 build/build.py --desktop --product word)
sed -i 's/ONLYOFFICE/CleanOffice/g' "$desktop"/common/loginpage/locale/*.js
(cd "$desktop/common/loginpage" && npm install && npm run build)

offset=$("$official" --appimage-offset)
unsquashfs -q -o "$offset" -d "$work/app" "$official"
bin="$work/app/usr/bin"; plugins="$bin/editors/sdkjs-plugins"

# Engine and paper panel
cp "$sdkjs"/deploy/sdkjs/word/sdk-all*.js "$bin/editors/sdkjs/word/"
rm -f "$bin/editors/sdkjs/word/sdk-all.bin"
paper="$plugins/{3C1E7F52-6B0A-4D1D-9C57-0A7E5B1D5E57}"
mkdir -p "$paper"; cp -r "$here"/paper-panel/plugin/. "$paper/"
tab="$plugins/{5A9D0C41-7E63-4B0F-8C2A-91D4E6B7F302}"
mkdir -p "$tab"; cp -r "$here"/paper-panel/tab/. "$tab/"

# No AI plugin, no cloud providers, start page without either
rm -rf "$plugins/{9DC93CDB-B576-4F0C-B55E-FCC9C48DD007}" "$bin"/providers/*
cp "$desktop/common/loginpage/deploy/index.html" "$bin/index.html"

# Own name and logo
"$here/branding/apply.sh" "$work/app"

mksquashfs "$work/app" "$work/fs" -root-owned -noappend -comp zstd -Xcompression-level 15 -b 128K -no-progress
head -c "$offset" "$official" | cat - "$work/fs" > "$out"
chmod 755 "$out"
