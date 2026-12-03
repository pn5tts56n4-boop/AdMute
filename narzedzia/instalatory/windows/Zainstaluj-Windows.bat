@echo off
setlocal
rem Czyste Strony: kopiuje rozszerzenie do folderu "Czyste-Strony" w profilu uzytkownika, kopiuje jego sciezke
rem do schowka i otwiera Chrome na stronie rozszerzen. Dalej wystarcza kilka klikniec (opisane w JAK-ZAINSTALOWAC.txt).
set "ZRODLO=%~dp0Czyste-Strony"
set "CEL=%USERPROFILE%\Czyste-Strony"

if exist "%ZRODLO%\manifest.json" goto :zrodlo_ok
echo Nie widze folderu Czyste-Strony obok tego pliku.
echo Rozpakuj caly plik ZIP (prawy przycisk myszy - Wyodrebnij wszystko) i uruchom skrypt ponownie.
goto :koniec

:zrodlo_ok
rem Zastepujemy tylko poprzednia kopie rozszerzenia (folder z manifest.json), nigdy cudzy folder o tej nazwie.
if not exist "%CEL%" goto :kopiuj
if exist "%CEL%\manifest.json" goto :usun_stara
echo Folder %CEL% juz istnieje i nie jest rozszerzeniem Czyste Strony.
echo Zmien jego nazwe albo usun go i uruchom skrypt ponownie.
goto :koniec

:usun_stara
rmdir /S /Q "%CEL%"

:kopiuj
mkdir "%CEL%"
xcopy "%ZRODLO%\*" "%CEL%\" /E /I /Y /Q >nul
if errorlevel 1 goto :blad_kopiowania

(<nul set /p="%CEL%")| clip

set "CHROME="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if defined CHROME goto :otworz
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if defined CHROME goto :otworz
if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "CHROME=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if defined CHROME goto :otworz
start "" chrome "chrome://extensions"
goto :instrukcja

:otworz
start "" "%CHROME%" "chrome://extensions"

:instrukcja
echo.
echo Rozszerzenie skopiowane do: %CEL%
echo Sciezka jest w schowku.
echo.
echo Teraz w Chrome (jesli sie nie otworzyl, wpisz w pasku adresu: chrome://extensions):
echo   1. Wlacz "Tryb programisty" (przelacznik w prawym gornym rogu).
echo   2. Kliknij "Zaladuj rozpakowane".
echo   3. W oknie wyboru folderu wklej sciezke (Ctrl+V) i zatwierdz.
echo   4. Przypnij ikone "Czyste Strony" (puzzel na pasku narzedzi).
echo Jesli rozszerzenie bylo juz zainstalowane, wystarczy kliknac strzalke odswiezania przy nim na stronie rozszerzen.
goto :koniec

:blad_kopiowania
echo Nie udalo sie skopiowac plikow do %CEL%.
echo Skopiuj folder Czyste-Strony recznie w stale miejsce i zaladuj go w Chrome (zob. JAK-ZAINSTALOWAC.txt).

:koniec
echo.
pause
endlocal
