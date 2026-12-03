# Czyste Strony 1.0.1

Zapisano oryginalne źródła i archiwa 1.0.0. Brak skonfigurowanego zdalnego repozytorium i wskaźnika limitu 5h.
Pozostają poprawki, testy, workflow Windows, paczki i decyzja o publikacji.
Następny krok — przenieść bazę 1.0.1 z pulpitu do źródeł i zachować paczkę Windows 1.0.0 do testu aktualizacji.

Bazę 1.0.1 odtworzono z paczek. Zachowano oryginalny ZIP Windows 1.0.0 jako fixture.
Następny krok — poprawić przewijanie i dodać test wyjątku oraz globalnego wyłączenia.
Testy regresyjne odtworzyły oba błędy na bazie (hidden → auto oraz jedno kliknięcie po wyłączeniu). Następny krok — poprawić moduł kosmetyczny.
Moduł kosmetyczny sprawdza aktualny zakres działania i pomija elementy ukryte przez samą witrynę. Następny krok — cykl życia modułu cookies.
Moduł cookies reaguje na zmiany ustawień, odłącza obserwator, anuluje oczekujące zadania i może wznowić pracę na tej samej karcie. Następny krok — sprawdzenie regresji i budowa paczek.
