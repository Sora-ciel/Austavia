#!/usr/bin/env bash
# The Linux app on Electron, as a .deb (asked 2026-12-23; design:
# docs/superpowers/specs/2026-12-23-linux-electron-design.md). The Windows
# app is still build_tauri.sh --windows.
#
# --staging: "Arial Staging Chromium" (arial-staging-chromium), against the
# arial-staging project, installed beside the Tauri staging app so the two can
# be compared. Without it: the real app, package austavia. Every .deb is built
# here, staging and full releases alike, since 2026-12-27 (RELEASE.md, 5).
set -euo pipefail
cd "$(dirname "$0")"

staging=0
for arg in "$@"; do
  case "$arg" in
    --staging) staging=1 ;;
  esac
done

if [ ! -x node_modules/.bin/vite ]; then npm install --include=dev; fi
if [ ! -x electron/node_modules/.bin/electron-builder ]; then (cd electron && npm install); fi

npm test
if [ "$staging" = 1 ]; then npx vite build --mode staging; else npx vite build; fi

rm -rf electron/dist
cp -r dist electron/dist
cp src-tauri/icons/icon.png electron/icon.png

config=electron/builder.json
if [ "$staging" = 1 ]; then config=electron/builder.staging.json; fi
(cd electron && npx electron-builder --linux deb --config "$(basename "$config")" --publish never)

echo
echo "Output folder:"
if [ "$staging" = 1 ]; then echo "  electron/out-staging/"; else echo "  electron/out/"; fi
