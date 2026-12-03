#!/bin/bash
# Czyste Strony: kopiuje rozszerzenie do folderu ~/Czyste-Strony, kopiuje jego ścieżkę do schowka i otwiera Chrome
# na stronie rozszerzeń. Dalej wystarczy kilka kliknięć (opisane w JAK-ZAINSTALOWAC.txt).
# CZYSTE_STRONY_BEZ_CHROME=1 pomija schowek, Chrome i pytanie na końcu (do testów).
cd "$(dirname "$0")" || exit 1
ZRODLO="$PWD/Czyste-Strony"
CEL="$HOME/Czyste-Strony"

czekaj() { [ -n "$CZYSTE_STRONY_BEZ_CHROME" ] || read -r -p "Naciśnij Enter, aby zamknąć to okno... " _; }

if [ ! -f "$ZRODLO/manifest.json" ]; then
  echo "Nie widzę folderu Czyste-Strony obok tego pliku. Rozpakuj cały plik ZIP i uruchom skrypt ponownie."
  czekaj
  exit 1
fi

# Zastępujemy tylko poprzednią kopię rozszerzenia (folder z manifest.json), nigdy cudzy folder o tej nazwie.
if [ -e "$CEL" ] && [ ! -f "$CEL/manifest.json" ]; then
  echo "Folder $CEL już istnieje i nie jest rozszerzeniem Czyste Strony. Zmień jego nazwę albo usuń go i uruchom skrypt ponownie."
  czekaj
  exit 1
fi
rm -rf "$CEL"
mkdir -p "$CEL"
cp -R "$ZRODLO/." "$CEL/"
# Pliki z pobranego archiwum mają znacznik kwarantanny; w skopiowanym folderze jest niepotrzebny.
xattr -dr com.apple.quarantine "$CEL" 2>/dev/null

echo "Rozszerzenie skopiowane do: $CEL"
if [ -z "$CZYSTE_STRONY_BEZ_CHROME" ]; then
  printf '%s' "$CEL" | pbcopy
  echo "Ścieżka jest w schowku."
  if ! open -a "Google Chrome" "chrome://extensions" 2>/dev/null; then
    echo "Nie udało się otworzyć Chrome. Otwórz go ręcznie i wpisz w pasku adresu: chrome://extensions"
  fi
fi

cat <<'TEKST'

Teraz w Chrome:
  1. Włącz „Tryb programisty" (przełącznik w prawym górnym rogu).
  2. Kliknij „Załaduj rozpakowane".
  3. W oknie wyboru folderu naciśnij Cmd+Shift+G, wklej ścieżkę (Cmd+V), Enter, a potem „Otwórz".
  4. Przypnij ikonę „Czyste Strony" (puzzel na pasku narzędzi).
Jeśli rozszerzenie było już zainstalowane, wystarczy kliknąć strzałkę odświeżania przy nim na stronie rozszerzeń.
TEKST
czekaj
