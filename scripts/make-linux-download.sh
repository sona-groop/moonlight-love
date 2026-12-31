#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/MoonlightLove-Linux.tar.gz
# dist/MoonlightLove-Linux-Installer.sh, and the web version, dist/MoonlightLove-Web.zip.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "moonlight-love" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=MoonlightLove/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/MoonlightLove" -type f -exec chmod a-x {} +
chmod +x "$W/MoonlightLove/moonlight-love" "$W/MoonlightLove"/scripts/*.sh
tar czf "$OUT/MoonlightLove-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" MoonlightLove
cp scripts/linux-installer.sh "$OUT/MoonlightLove-Linux-Installer.sh"
(cd "$W/MoonlightLove/www" && zip -qr - .) > "$OUT/MoonlightLove-Web.zip"
echo "Made $OUT/MoonlightLove-Web.zip, $OUT/MoonlightLove-Linux.tar.gz and $OUT/MoonlightLove-Linux-Installer.sh from $TAG."
