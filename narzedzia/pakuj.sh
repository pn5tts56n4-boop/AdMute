#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node testy/statyczne.mjs
python3 narzedzia/archiwa.py
