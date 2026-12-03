#!/usr/bin/env bash
set -eu
set -o pipefail
cd -P -- "$(dirname -- "$0")"
src="$PWD/Czyste-Strony"
dest="${HOME:?}/Czyste-Strony"
fail() { echo "$*" >&2; exit 1; }
[ -d "$src" ] || fail "Rozpakuj cały ZIP."
[ ! "$src" -ef "$dest" ] || fail "Rozpakuj ZIP do osobnego folderu."
lock="$HOME/.Czyste-Strony-install.lock"
mkdir "$lock" || fail "Instalacja trwa lub pozostała blokada: $lock"
trap 'rmdir "$lock"' EXIT
hash() {
  if command -v sha256sum >/dev/null; then sha256sum < "$1" | cut -d ' ' -f1
  else shasum -a 256 < "$1" | cut -d ' ' -f1; fi
}
if [ -e "$dest" ] || [ -L "$dest" ]; then
  [ ! -L "$dest" ] && [ -f "$dest/wspolne.js" ] || fail "Nie rozpoznano folderu docelowego."
  case "$(hash "$dest/wspolne.js")" in abd5bcda56dbff9f87e558cb6ccea657a11c293f1f149dc9bae18dfcbeb8abe4|09c3699987dea4f72c2d62175adda6d8226ae930fedf1102ca9132ddd89c12d0) ;; *) fail "Nie rozpoznano wcześniejszej instalacji." ;; esac
fi
work=$(mktemp -d "$HOME/.Czyste-Strony-XXXXXXXX")
stage="$work/nowa"
mkdir "$stage"
while read -r sum file; do
  mkdir -p "$stage/$(dirname "$file")"
  cp "$src/$file" "$stage/$file"
  [ "$(hash "$stage/$file")" = "$sum" ] || fail "Błąd weryfikacji: $file"
done <<'SUMY'
227d827c5617f0c6d364002ddd5e25c628b1880ed410d5d607f966183df97172 LISTY-LICENCJE.txt
7cd4bf9938e4811d4683d5a97dfc69c556856a7799e8016b972c5175b8c74a62 _locales/en/messages.json
9c6c4f0103ab0a54d3af42c79bbbd017cf5c11e307216766effb8ef8521a5f58 _locales/pl/messages.json
1bae7a224af5466389c1310059d5038513f45ec4f8a45833b1364e7c84398e0e ikony/128.png
ee21777b6bf628cd34e9ff89a5da248d6a554cd890e9433f325e750db601f1e8 ikony/16.png
5bf20af9d8c5752212b1f765785def3a789b0076b6cfa650be0578dd531bb908 ikony/32.png
79d015862f30d70e65d53cc611b70ad3c74bc2d3b2e7a4c3ad493f9a4474b5e4 ikony/48.png
156c4988da7b00aa3e49fecfd0813e91d07d7dd6f446d827b529d7dbd5fd8c9f manifest.json
63b88704b105ac07095ca0356ac68a88fbfb6f05e54a2fb1cdc217a9a873795f panel/panel.css
7188a730a70e96fd0e720328476baa4d3b37907abd1593edc560d4a4d3a676c0 panel/panel.html
2db6b230bb6b786018dbd21d20998808755e03e9add044ab6e687359d1d35d4c panel/panel.js
b249ad055cde5c038e72dacaf35693fc813112ad34d03a6c856df8ec272f7c30 reguly/linki.json
80bd9390e6a7b4d97f03c2a002524498a558408bde3a02fb7b6d43208362f3f8 reguly/reklamy.json
9c6237d7ef58a9856eaf814ddc1329e7528013975131620f5e27a6c4777cc7f6 reguly/sledzenie.json
65721485c10b519c16aa1fdbe803866822451b84e3b7390834a876a527630c09 tlo.js
7f38b924196c6ffd64e4e75752e4eef096ce6f2f059cb33a6badf6197b629e2b tresc/baza.js
b97e1270941640ce4634e145595ae855007cc87d2a6f20c5cd921300940d16c7 tresc/cookies-reguly.js
976ca0ec183495c5348f0fae7fe42eacd28024902c89e1839ae7c43a29e1d2d7 tresc/cookies.js
16899f35e4227f9b403830b2ece85203015b3602850bc52ddb4b3e4ece9fee08 tresc/kosmetyka-dane.js
8a6506881553d222db18dc7f514a947434a6c5b4e9328eb25529d1fb487fb49b tresc/kosmetyka.js
8cd1bbe40553e75e2d41e2fbd2893f77a24eb35a1947bc9d0bdbcae5d5fb1e01 tresc/wybor-elementu.js
f0211a26eb957d5408104a5dab8ac4e5499c762a13ce7362def1adaa145db2e0 tresc/youtube.js
3c2d691311b1f6b12bfcaad4f9df879e96d2aec2df2c5e752061b1e516a84a10 ustawienia/ustawienia.css
5268af62d1ad92056ed9848889750a6592ec82962230758a41e6934431186e59 ustawienia/ustawienia.html
e2ddfd6322dbb074f5b24be4feb8755f673a3caa9b8e00f8cfb0254c60716c9f ustawienia/ustawienia.js
09c3699987dea4f72c2d62175adda6d8226ae930fedf1102ca9132ddd89c12d0 wspolne.js
SUMY
backup="$work/poprzednia"
if [ -d "$dest" ]; then
  echo "Poprzednia instalacja ze wszystkimi plikami: $backup"
  mv "$dest" "$backup"
fi
if ! mv "$stage" "$dest"; then
  if [ -d "$backup" ] && [ ! -e "$dest" ]; then mv "$backup" "$dest"; fi
  fail "Nie udało się zainstalować rozszerzenia."
fi
[ -d "$backup" ] || rmdir "$work"
CEL="$dest"
echo "Rozszerzenie skopiowane do: $CEL"
if [ -z "${CZYSTE_STRONY_BEZ_CHROME:-}" ]; then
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
