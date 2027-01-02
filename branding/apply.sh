#!/bin/bash
# Gives an unpacked ONLYOFFICE 10.0 AppImage the CleanOffice name and logo.
# Usage: branding/apply.sh app-folder
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd); app=$(realpath "$1")
bin="$app/usr/bin"; apps="$bin/editors/web-apps/apps"

python3 "$here/patch_binary.py" "$bin/DesktopEditors"

# Icon and menu entry
for png in "$app"/usr/share/icons/hicolor/*/apps/onlyoffice-desktopeditors.png; do
	size=$(basename "$(dirname "$(dirname "$png")")"); rm "$png"
	cp "$here/png/icon-${size%x*}.png" "$(dirname "$png")/cleanoffice.png"
done
rm "$app/onlyoffice-desktopeditors.desktop" "$app/onlyoffice-desktopeditors.png" "$app/usr/share/applications/onlyoffice-desktopeditors.desktop"
rm -f "$app"/usr/share/metainfo/*
cp "$here/cleanoffice.desktop" "$app/"
cp "$here/cleanoffice.desktop" "$app/usr/share/applications/"
cp "$here/png/icon-256.png" "$app/cleanoffice.png"
ln -sfn cleanoffice.png "$app/.DirIcon"

# Editors: page titles, and no links to the feedback pages of ONLYOFFICE
for page in "$apps"/*/main/index.html; do
	sed -i -e 's/<title>ONLYOFFICE /<title>CleanOffice /' \
		-e '0,/<\/head>/s//<style>#left-btn-support, #fm-btn-suggest { display: none !important; }<\/style>\n<\/head>/' "$page"
done
cp "$here/logo-on-light.svg" "$apps/common/main/resources/img/header/dark-logo_s.svg"
cp "$here/logo-on-dark.svg" "$apps/common/main/resources/img/header/header-logo_s.svg"
