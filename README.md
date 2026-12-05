# Czyste Strony (źródła)

Rozszerzenie do Chrome (Manifest V3), jedno dla Windowsa, macOS i Linuxa. Cel: czystsze, spokojniejsze i bardziej prywatne strony.
Moduły: zgody na cookies (nigdy „Akceptuj"), reklamy i śledzenie (EasyList + EasyPrivacy), czyste linki, reklamy wideo YouTube
(wyciszanie), uciążliwe okna i własny wybór elementów do ukrycia. Panel ikony: wyłączniki, „Coś nie działa", dziennik zdarzeń.
Nic nie jest wysyłane w sieć.

## Układ
- `rozszerzenie/` – to ładuje Chrome i to trafia do paczek (`manifest.json`, `tlo.js`, `wspolne.js`, `tresc/`, `panel/`, `ustawienia/`, `reguly/`, `_locales/`).
- `narzedzia/` – generatory i pakowanie (nie trafiają do paczek).
- `testy/` – testy w prawdziwym Chrome i kontrole statyczne.
- `wydania/` – gotowe pliki dla trzech systemów (tworzy `narzedzia/pakuj.sh`).

## Polecenia
```
node testy/statyczne.mjs                 # kontrole statyczne (manifest, pliki, teksty, brak wywołań sieciowych)
node testy/testy.mjs [fragment-nazwy]    # testy działania w Chrome (czysty profil, atrapy stron, bez internetu)
node testy/zywe.mjs [sekundy]            # porównanie z Chrome bez rozszerzenia na prawdziwych stronach (potrzebny internet)
bash narzedzia/pobierz-listy.sh && node narzedzia/zbuduj-reguly.mjs   # odświeżenie reguł sieciowych z list
node narzedzia/teksty.mjs                # teksty PL/EN (tabela w narzedzia/teksty.mjs -> _locales)
node narzedzia/zrob-ikony.mjs            # ikony
bash narzedzia/pakuj.sh                  # trzy gotowe pliki w wydania/ (Windows, macOS, Linux)
```
Chrome 158 ignoruje `--load-extension`, dlatego testy ładują rozszerzenie poleceniem CDP `Extensions.loadUnpacked`
(`--remote-debugging-pipe --enable-unsafe-extension-debugging`). Rozpakowaną paczkę sprawdzisz przez `ROZSZERZENIE_SCIEZKA=<folder> node testy/testy.mjs`.

## Licencja

Możesz pobierać, instalować i uruchamiać program w niezmienionej postaci. Modyfikowanie oryginalnego kodu projektu wymaga uprzedniej zgody, z wyjątkiem przypadków dozwolonych przez prawo. [Pełne warunki korzystania z kodu](LICENSE).

Listy EasyList i EasyPrivacy oraz utworzone z nich pliki reguł można kopiować i zmieniać na warunkach GPLv3+ albo CC BY-SA 3.0. [Licencje list filtrów](rozszerzenie/LISTY-LICENCJE.txt).

## Do uzupełnienia przed publikacją
- `rozszerzenie/wspolne.js`, obiekt `LINKI`: adresy repozytorium, zgłoszeń (GitHub `.../issues`), wsparcia i strony. Puste pola chowają przyciski.
- Nazwa „Czyste Strony" jest robocza: `narzedzia/teksty.mjs` (klucz `nazwaRozszerzenia`) i nazwy plików w `narzedzia/pakuj.sh`.

## Ważne ustalenia
- Wyrażenie regularne w regule DNR może mieć po skompilowaniu najwyżej 2 KB; dłuższe reguły są po cichu pomijane (stąd osobna reguła na parametr w `reguly/linki.json`).
- YouTube: przewijanie reklamy na koniec nie działa (zostaje plansza reklamodawcy), a zwykłe `click()` na „Pomiń" jest ignorowane (`isTrusted`).
  Dlatego domyślnie reklamy są tylko wyciszane; przyspieszanie jest opcją, a przywracanie dźwięku następuje po zakończeniu reklamy.
- Chrome dopisuje folder `_metadata` do każdego wczytanego rozszerzenia; nie wolno go pakować (testy ładują kopię).
- W testach z `host-resolver-rules` żądania `http://` do domen z listy HSTS są podnoszone do `https://`, więc testy sieciowe idą po HTTPS.

Test instalacji na Windowsie uruchom w Windows PowerShell z katalogu repozytorium poleceniem `.\testy\windows.ps1`. Skrypt wypakowuje gotowe ZIP-y do nowego katalogu tymczasowego. Wykonuje scenariusze dla pliku BAT i bezpośrednio dla PowerShell. Sukces daje komunikaty `PASS bat` i `PASS ps1` oraz kod 0. Identyczną próbę wykonuje workflow Windows na GitHubie.

## Instalacja z terminala

Otwórz [polecenie dla Windows PowerShell](terminal/windows.ps1) lub [polecenie dla macOS i Linuksa](terminal/unix.sh). Skopiuj cały blok przyciskiem kopiowania na GitHubie, wklej go do terminala i zatwierdź. Na macOS użyj zsh lub Bash, a na Linuksie Bash. Na systemach uniksowych polecenie korzysta z curl, unzip i narzędzia do SHA-256. W Windows obowiązują lokalne zasady wykonywania skryptów PowerShell. Jeśli administrator zablokował skrypty, instrukcja w ZIP-ie opisuje instalację ręczną.

Polecenie instaluje wersję 1.0.1 dla bieżącego użytkownika. Przy pierwszej instalacji otwórz chrome://extensions, włącz „Tryb programisty”, kliknij „Załaduj rozpakowane” i wskaż folder wyświetlony w terminalu. Po aktualizacji kliknij przycisk odświeżania przy rozszerzeniu.
