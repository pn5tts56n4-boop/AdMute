@echo off
setlocal
powershell.exe -NoProfile -File "%~dp0Instaluj.ps1"
if errorlevel 1 (
  echo Instalacja przerwana. Zobacz instrukcje instalacji recznej.
  if not defined CZYSTE_STRONY_BEZ_CHROME pause
  exit /b 1
)
if defined CZYSTE_STRONY_BEZ_CHROME exit /b 0
set "CEL=%USERPROFILE%\Czyste-Strony"
powershell.exe -NoProfile -Command "Set-Clipboard -Value $env:CEL"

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
echo Rozszerzenie skopiowane do: "%CEL%"
echo Wskaz ten folder w przegladarce.
echo.
echo Teraz w Chrome (jesli sie nie otworzyl, wpisz w pasku adresu: chrome://extensions):
echo   1. Wlacz "Tryb programisty" (przelacznik w prawym gornym rogu).
echo   2. Kliknij "Zaladuj rozpakowane".
echo   3. W oknie wyboru folderu wklej sciezke (Ctrl+V) i zatwierdz.
echo   4. Przypnij ikone "Czyste Strony" (puzzel na pasku narzedzi).
echo Jesli rozszerzenie bylo juz zainstalowane, wystarczy kliknac strzalke odswiezania przy nim na stronie rozszerzen.
goto :koniec

:koniec
pause
