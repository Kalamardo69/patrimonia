#!/usr/bin/env bash
# Compila Patrimonia en modo standalone (servidor autosuficiente).
# - .next/standalone/server.js  → servidor de producción
# - .next/standalone/.next/static → JS/CSS del cliente (hay que copiarlo)
# - .next/standalone/public      → iconos, manifest PWA (hay que copiarlo)
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

npx next build
rm -rf .next/standalone/.next/static
cp -r .next/static .next/standalone/.next/static
rm -rf .next/standalone/public
cp -r public .next/standalone/public
echo "Build standalone listo en .next/standalone"
