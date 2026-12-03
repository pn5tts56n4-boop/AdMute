(
  set -eu
  case "$(uname -s)" in
    Darwin) system=macOS; installer=Zainstaluj-macOS.command
      expected=68bcc02551b665d175a1f67bcda40094221e183aebd1f46f5cf81d163e68017c ;;
    Linux) system=Linux; installer=zainstaluj-linux.sh
      expected=42f67a36d7d2656087f6c1eb8abb385e08c707f63f849bfc583e976870aa45af ;;
    *) echo 'Wymagany Linux lub macOS.' >&2; exit 1 ;;
  esac
  work=$(mktemp -d)
  trap 'rm -rf -- "$work"' EXIT
  archive="Czyste-Strony-$system.zip"
  curl --fail --location --silent --show-error --retry 2 --proto '=https' --proto-redir '=https' \
    "https://github.com/pn5tts56n4-boop/AdMute/releases/download/v1.0.1/$archive" -o "$work/$archive"
  if [ "$system" = macOS ]; then
    actual=$(shasum -a 256 "$work/$archive")
  else
    actual=$(sha256sum "$work/$archive")
  fi
  if [ "${actual%% *}" != "$expected" ]; then
    echo 'Błędna suma SHA-256 paczki. Instalacja przerwana.' >&2
    exit 1
  fi
  unzip -q "$work/$archive" -d "$work/paczka"
  bash "$work/paczka/$installer" </dev/null
)
