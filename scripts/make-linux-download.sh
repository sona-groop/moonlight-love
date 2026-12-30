#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/AdultLove-Linux.tar.gz
# dist/AdultLove-Linux-Installer.sh, and the web version, dist/AdultLove-Web.zip.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "adult-love" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=AdultLove/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/AdultLove" -type f -exec chmod a-x {} +
chmod +x "$W/AdultLove/adult-love" "$W/AdultLove"/scripts/*.sh
tar czf "$OUT/AdultLove-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" AdultLove
cp scripts/linux-installer.sh "$OUT/AdultLove-Linux-Installer.sh"
(cd "$W/AdultLove/www" && zip -qr - .) > "$OUT/AdultLove-Web.zip"
echo "Made $OUT/AdultLove-Web.zip, $OUT/AdultLove-Linux.tar.gz and $OUT/AdultLove-Linux-Installer.sh from $TAG."
