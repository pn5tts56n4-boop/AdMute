#!/bin/bash
# Buduje trzy gotowe pliki (Windows, macOS, Linux) w katalogu wydania/. W każdym jest to samo rozszerzenie (działa w Chrome
# na każdym systemie) w folderze Czyste-Strony oraz pomocnik instalacji i opis dla danego systemu.
# Przed pakowaniem uruchamia kontrole statyczne.
set -euo pipefail
KORZEN="$(cd "$(dirname "$0")/.." && pwd)"
WYJSCIE="$KORZEN/wydania"
INSTALATORY="$KORZEN/narzedzia/instalatory"

node "$KORZEN/testy/statyczne.mjs" > /dev/null
rm -rf "$WYJSCIE"
mkdir -p "$WYJSCIE"

# zbuduj <system> <katalog instalatora> <plik skryptu>
zbuduj() {
  local system="$1" katalog="$2" skrypt="$3"
  local roboczy
  roboczy="$(mktemp -d "${TMPDIR:-/tmp}/czyste-strony.XXXXXX")"
  mkdir "$roboczy/Czyste-Strony"
  cp -R "$KORZEN/rozszerzenie/." "$roboczy/Czyste-Strony/"
  cp "$INSTALATORY/$katalog/$skrypt" "$INSTALATORY/$katalog/JAK-ZAINSTALOWAC.txt" "$roboczy/"
  find "$roboczy" -name '.DS_Store' -delete
  # Chrome dopisuje _metadata do każdego wczytanego rozszerzenia; w paczce nie jest potrzebny.
  rm -rf "$roboczy/Czyste-Strony/_metadata"
  (cd "$roboczy" && zip -r -X -q "$WYJSCIE/Czyste-Strony-$system.zip" "$skrypt" JAK-ZAINSTALOWAC.txt Czyste-Strony)
  rm -rf "$roboczy"
}

zbuduj Windows windows Zainstaluj-Windows.bat
zbuduj macOS macos Zainstaluj-macOS.command
zbuduj Linux linux zainstaluj-linux.sh

(cd "$WYJSCIE" && shasum -a 256 ./*.zip | sed 's# \./# #' > SHA256SUMS.txt)
ls -l "$WYJSCIE"
