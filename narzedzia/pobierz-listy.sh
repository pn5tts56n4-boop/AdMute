#!/bin/bash
# Pobiera listy, z których narzedzia/zbuduj-reguly.mjs buduje reguły sieciowe (EasyList i EasyPrivacy: GPLv3+ albo CC BY-SA 3.0).
# Inne listy (np. polskie filtry) mają licencje niekomercyjne (CC BY-NC-SA), więc ich tu nie ma.
set -euo pipefail
KATALOG="$(cd "$(dirname "$0")" && pwd)/cache"
mkdir -p "$KATALOG"
curl -fsSL -m 120 -o "$KATALOG/easylist.txt" https://easylist.to/easylist/easylist.txt
curl -fsSL -m 120 -o "$KATALOG/easyprivacy.txt" https://easylist.to/easylist/easyprivacy.txt
grep -m1 '^! Version' "$KATALOG/easylist.txt" "$KATALOG/easyprivacy.txt"
