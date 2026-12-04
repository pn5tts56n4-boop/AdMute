# Czyste Strony 1.0.1

Zapisano oryginalne źródła i archiwa 1.0.0. Brak skonfigurowanego zdalnego repozytorium i wskaźnika limitu 5h.
Pozostają poprawki, testy, workflow Windows, paczki i decyzja o publikacji.
Następny krok — przenieść bazę 1.0.1 z pulpitu do źródeł i zachować paczkę Windows 1.0.0 do testu aktualizacji.

Bazę 1.0.1 odtworzono z paczek. Zachowano oryginalny ZIP Windows 1.0.0 jako fixture.
Następny krok — poprawić przewijanie i dodać test wyjątku oraz globalnego wyłączenia.
Testy regresyjne odtworzyły oba błędy na bazie (hidden → auto oraz jedno kliknięcie po wyłączeniu). Następny krok — poprawić moduł kosmetyczny.
Moduł kosmetyczny sprawdza aktualny zakres działania i pomija elementy ukryte przez samą witrynę. Następny krok — cykl życia modułu cookies.
Moduł cookies reaguje na zmiany ustawień, odłącza obserwator, anuluje oczekujące zadania i może wznowić pracę na tej samej karcie. Następny krok — sprawdzenie regresji i budowa paczek.

Potwierdzono obie regresje po poprawce. Dodano windows-latest i test obu wejść instalatora, który ustawia tymczasowy USERPROFILE. Lokalny test Windows: otworzyć Windows PowerShell w katalogu repozytorium i uruchomić .\testy\windows.ps1. Oczekiwane są komunikaty PASS bat i PASS ps1 oraz brak końcowego wyjątku. Komunikaty o błędzie integralności w próbach uszkodzonej paczki są oczekiwane.
Następny krok — zbudować ZIP-y z bieżących źródeł i sprawdzić sumy kontrolne.
Zbudowano trzy powtarzalne archiwa, potwierdzono sumy 26 plików w każdym instalatorze, CRC i SHA-256 paczek. Dodano changelog. Następny krok — pełny zestaw testów rozpakowanych ZIP-ów na macOS i Linuksie oraz instalatory.
Utrwalono wcześniejszy test banera pojawiającego się po 31 sekundach w pełnym zestawie przeglądarkowym. Następny krok — uruchomić testy obu platform.
Testy instalatorów finalnych ZIP-ów ukończone. macOS 8/8, Linux ARM64 8/8, w tym aktualizacja, porównanie kopii bajt po bajcie, uszkodzony plik i kolizje. Następny krok — odebrać wyniki obu pełnych testów przeglądarkowych.
Pełny zestaw na rozpakowanych ZIP-ach: macOS Chrome for Testing 149 — 26/26; Linux Chromium w kontenerze ARM64 — 26/26. Oba procesy zakończyły się kodem 0. Zsynchronizowano generator tłumaczeń z paczkami i kod zakończenia testu Windows po spodziewanym błędzie instalatora. Następny krok — końcowa weryfikacja powtarzalności i zapis decyzji o publikacji.

## Stan końcowy

Ponowna budowa dała trzy identyczne bajtowo ZIP-y. Sprawdzono integralność archiwów, zgodność z instalatorami i SHA-256. Kandydat znajduje się w wydania/ oraz w folderze Czyste-Strony-1.0.1 na pulpicie. Poprzednie paczki na pulpicie mają dopisek „przed-poprawkami”.

Wstrzymano publikację. Repozytorium nie ma zdalnego adresu GitHub. Brak wyniku uruchomienia instalatorów na Windowsie. Nie utworzono tagu ani GitHub Release.

Dokładny następny krok po wznowieniu — odczytać ten plik i uzyskać wynik workflow „Test instalatorów Windows” na windows-latest dla tych źródeł i plików wydania. Alternatywny test lokalny opisano w README. Przed publikacją sprawdzić wynik obu wejść i zgodność SHA256SUMS.txt z testowanymi paczkami.

Po wznowieniu sprawdzono ponownie środowisko: UTM ma maszynę Linux, brak maszyny Windows i zdalnego adresu repozytorium. Test Windows przed rozpakowaniem porównuje teraz SHA-256 ZIP-a z manifestem wydania i wypisuje sprawdzony skrót w logu. Wszystkie trzy sumy lokalne zgadzają się zarówno w wydania/, jak i na pulpicie. Zmiana dotyczy testu, treść paczek jest identyczna.
Następny krok — uruchomić workflow na windows-latest po uzyskaniu adresu docelowego repozytorium GitHub i dostępu do wysłania commitu. Publikacja stabilna nadal wstrzymana.
Skonfigurowano origin dla pn5tts56n4-boop/AdMute. Następny krok — wysłać main, sprawdzić wynik Windows dla wysłanego commitu i dopiero wtedy zdecydować o stabilnym wydaniu.
GitHub API potwierdziło publiczne, puste repozytorium i gałąź domyślną main. Próba push HTTPS nie wysłała referencji; anonimowy endpoint zapisu zwrócił 401, a próba SSH zakończyła się Permission denied (publickey). Następny krok — autoryzować Git na Macu dla wskazanego repozytorium, ponowić git push -u origin main i sprawdzić wynik workflow przed publikacją.
W GitHub Desktop otwarto czysty klon Documents/GitHub/AdMute. Przeniesienie historii main do tego klonu pozwala wykonać push z zalogowanej aplikacji. Następny krok — wysłać main i sprawdzić wynik Actions.
Wykryto niezgodność formatów lokalnych klonów: źródła SHA-1, pusty klon Desktop SHA-256. Przygotowano zastąpienie pustego klonu kopią SHA-1 pod tą samą ścieżką z zachowaniem starego katalogu. Następny krok — push przez Desktop i kontrola Windows.
Repozytorium wysłano w formacie SHA-256 z Documents/GitHub/AdMute. Pierwszy workflow zakończył się błędem. Kolejny pobiera dokładny commit przez Git SHA-256. Publikacja nastąpi tylko po zaliczeniu Windows i weryfikacji sum z testów macOS i Linux. Następny krok — skontrolować Actions i publiczne zasoby wydania.
Wydanie stabilne v1.0.1 opublikowane. Windows i publikacja zakończone sukcesem w Actions 47168082187. Publiczne wydanie latest zawiera trzy ZIP-y i SHA256SUMS.txt; wszystkie cztery sumy zgodne z lokalnymi. Zadanie zakończone.

Dodano bloki terminalowe Linux/macOS i Windows dla publicznego wydania 1.0.1. Każdy pobiera ZIP do osobnego katalogu, sprawdza przypisaną sumę SHA-256 i uruchamia instalator paczki. Następny krok — sprawdzić dokładny kod do skopiowania na trzech systemach, także po uszkodzeniu danych.
Dokumentacja odsyła do dokładnych bloków do skopiowania. Workflow uruchamia je w zsh, Bash i Windows PowerShell, porównuje pliki z paczką i sprawdza aktualizację oraz odmowę instalacji przy błędnej sumie. Następny krok — odebrać wyniki CI.
Test lokalny macOS i Ubuntu przeszedł. Pierwszy test Windows zgłosił kod 1. Workflow zapisuje teraz szczegóły błędu i wymusza UTF-8 w raporcie testowym. Następny krok — sprawdzić wynik ponowienia.
Windows PowerShell i Ubuntu zaliczyły ponowienie CI, a zsh na lokalnym macOS zaliczył ten sam scenariusz. Rozpoczęto stronę instalacji. Jej kod przycisku kopiowania pochodzi bezpośrednio z testowanych plików. Następny krok — sprawdzenie przełączników i skopiowanych bajtów w przeglądarce.
Zakończono testy terminalowe wydania 1.0.1. Workflow 47169420095 zaliczył windows-latest, ubuntu-latest i macos-latest. Lokalny test Chrome potwierdził dla trzech systemów zgodność treści schowka znak po znaku z testowanym poleceniem i właściwy link ZIP. Pierwsza wersja strony do podglądu jest w strona/dist/index.html. Etap instalacji terminalowej zakończony.
Zwinięto podgląd kodu instalacji. Sprawdzono kopiowanie pełnego polecenia w Chrome dla trzech systemów. Przy ręcznym kopiowaniu podgląd rozwija się automatycznie.
Przebudowano stronę w stylu terminalowym. Trzy sekcje obejmują opis rozszerzenia, instalację i aktywację w Chrome. Test kopiowania przeszedł dla wszystkich trzech systemów. Gotowy podgląd: strona/dist/index.html.
