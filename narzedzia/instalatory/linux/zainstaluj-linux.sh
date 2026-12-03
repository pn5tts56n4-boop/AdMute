#!/usr/bin/env bash
# Czyste Strony: kopiuje rozszerzenie do folderu ~/Czyste-Strony, kopiuje jego ścieżkę do schowka i otwiera przeglądarkę
# na stronie rozszerzeń. Dalej wystarczy kilka kliknięć (opisane w JAK-ZAINSTALOWAC.txt).
# CZYSTE_STRONY_BEZ_CHROME=1 pomija schowek i otwieranie przeglądarki (do testów).
cd "$(dirname "$0")" || exit 1
ZRODLO="$PWD/Czyste-Strony"
CEL="$HOME/Czyste-Strony"

if [ ! -f "$ZRODLO/manifest.json" ]; then
  echo "Nie widzę folderu Czyste-Strony obok tego skryptu. Rozpakuj cały plik ZIP i uruchom skrypt ponownie."
  exit 1
fi

# Zastępujemy tylko poprzednią kopię rozszerzenia (folder z manifest.json), nigdy cudzy folder o tej nazwie.
if [ -e "$CEL" ] && [ ! -f "$CEL/manifest.json" ]; then
  echo "Folder $CEL już istnieje i nie jest rozszerzeniem Czyste Strony. Zmień jego nazwę albo usuń go i uruchom skrypt ponownie."
  exit 1
fi
rm -rf "$CEL"
mkdir -p "$CEL"
cp -a "$ZRODLO/." "$CEL/"

echo "Rozszerzenie skopiowane do: $CEL"
if [ -z "$CZYSTE_STRONY_BEZ_CHROME" ]; then
  if command -v wl-copy >/dev/null 2>&1; then printf '%s' "$CEL" | wl-copy && echo "Ścieżka jest w schowku."
  elif command -v xclip >/dev/null 2>&1; then printf '%s' "$CEL" | xclip -selection clipboard && echo "Ścieżka jest w schowku."
  elif command -v xsel >/dev/null 2>&1; then printf '%s' "$CEL" | xsel --clipboard --input && echo "Ścieżka jest w schowku."
  fi

  otwarto=""
  for przegladarka in google-chrome google-chrome-stable chromium chromium-browser brave-browser microsoft-edge vivaldi; do
    if command -v "$przegladarka" >/dev/null 2>&1; then
      (nohup "$przegladarka" "chrome://extensions" >/dev/null 2>&1 &)
      otwarto="$przegladarka"
      break
    fi
  done
  [ -n "$otwarto" ] || echo "Nie znalazłem przeglądarki w PATH. Otwórz ją ręcznie i wpisz w pasku adresu: chrome://extensions"
fi

cat <<'TEKST'

Teraz w przeglądarce:
  1. Włącz „Tryb programisty" (przełącznik w prawym górnym rogu).
  2. Kliknij „Załaduj rozpakowane".
  3. Wskaż folder Czyste-Strony w swoim katalogu domowym (albo wklej jego ścieżkę, Ctrl+L w oknie wyboru).
  4. Przypnij ikonę „Czyste Strony" (puzzel na pasku narzędzi).
Jeśli rozszerzenie było już zainstalowane, wystarczy kliknąć strzałkę odświeżania przy nim na stronie rozszerzeń.
TEKST
