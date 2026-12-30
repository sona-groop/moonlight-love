#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/MoonlightVows-Linux.tar.gz
# dist/MoonlightVows-Linux-Installer.sh, and the web version, dist/MoonlightVows-Web.zip.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "moonlight-vows" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=MoonlightVows/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/MoonlightVows" -type f -exec chmod a-x {} +
chmod +x "$W/MoonlightVows/moonlight-vows" "$W/MoonlightVows"/scripts/*.sh
tar czf "$OUT/MoonlightVows-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" MoonlightVows
cp scripts/linux-installer.sh "$OUT/MoonlightVows-Linux-Installer.sh"
(cd "$W/MoonlightVows/www" && zip -qr - .) > "$OUT/MoonlightVows-Web.zip"
echo "Made $OUT/MoonlightVows-Web.zip, $OUT/MoonlightVows-Linux.tar.gz and $OUT/MoonlightVows-Linux-Installer.sh from $TAG."
