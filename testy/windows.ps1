$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$work = Join-Path ([IO.Path]::GetTempPath()) ('czyste-test-' + [guid]::NewGuid())
$originalProfile = $env:USERPROFILE
$originalMode = $env:CZYSTE_STRONY_BEZ_CHROME
$env:CZYSTE_STRONY_BEZ_CHROME = '1'
function Assert-Tree($source, $destination) {
    $expected = @(Get-ChildItem -LiteralPath $source -File -Recurse)
    $actual = @(Get-ChildItem -LiteralPath $destination -File -Recurse)
    if ($expected.Count -ne $actual.Count) { throw 'Liczba plikow jest inna.' }
    foreach ($file in $expected) {
        $other = Join-Path $destination ($file.FullName.Substring($source.Length + 1))
        if ((Get-FileHash -LiteralPath $file.FullName).Hash -ne (Get-FileHash -LiteralPath $other).Hash) {
            throw "Inna zawartosc: $other"
        }
    }
}
function Invoke-Installer($entry, $package, $success) {
    if ($entry -eq 'bat') {
        & (Join-Path $package 'Zainstaluj-Windows.bat')
    } else {
        & powershell.exe -NoProfile -File (Join-Path $package 'Instaluj.ps1')
    }
    if (($LASTEXITCODE -eq 0) -ne $success) { throw "Nieoczekiwany kod $LASTEXITCODE ($entry)" }
}
try {
    $archive = Join-Path $root 'wydania/Czyste-Strony-Windows.zip'
    $checksums = Get-Content -LiteralPath (Join-Path $root 'wydania/SHA256SUMS.txt')
    $pattern = '^([0-9a-fA-F]{64})  Czyste-Strony-Windows\.zip$'
    $entries = @($checksums | Where-Object { $_ -match $pattern })
    if ($entries.Count -ne 1) { throw 'Brak jednoznacznej sumy SHA-256 paczki Windows.' }
    $expectedHash = [regex]::Match($entries[0], $pattern).Groups[1].Value
    $actualHash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash
    if ($actualHash -ne $expectedHash) { throw 'Suma SHA-256 paczki Windows jest niezgodna.' }
    Write-Host "Windows ZIP SHA-256: $actualHash"
    Expand-Archive (Join-Path $PSScriptRoot 'fixtures/Windows-1.0.0.zip') "$work/legacy"
    $old = (Resolve-Path "$work/legacy/Czyste-Strony").Path
    if ((Get-Content "$old/manifest.json" -Raw | ConvertFrom-Json).version -ne '1.0.0') { throw 'Zla baza aktualizacji' }
    foreach ($entry in 'bat', 'ps1') {
        $package = "$work/paczka $entry"
        Expand-Archive -LiteralPath $archive -DestinationPath $package
        $source = (Resolve-Path "$package/Czyste-Strony").Path
        if ((Get-Content "$source/manifest.json" -Raw | ConvertFrom-Json).version -ne '1.0.1') { throw 'Zla wersja paczki' }
        $env:USERPROFILE = [IO.Directory]::CreateDirectory("$work/profil $entry").FullName
        $target = Join-Path $env:USERPROFILE 'Czyste-Strony'
        Invoke-Installer $entry $package $true
        Assert-Tree $source $target
        Move-Item -LiteralPath $target -Destination "$work/fresh-$entry"
        Copy-Item -LiteralPath $old -Destination $target -Recurse
        Set-Content -LiteralPath "$target/prywatny.txt" -Value 'test'
        $savedHash = (Get-FileHash "$target/prywatny.txt").Hash
        Invoke-Installer $entry $package $true
        Assert-Tree $source $target
        $backup = @(Get-ChildItem "$env:USERPROFILE/Czyste-Strony-kopia-*/poprzednia/prywatny.txt")
        if ($backup.Count -ne 1 -or (Get-FileHash $backup[0].FullName).Hash -ne $savedHash) { throw 'Brak pliku uzytkownika w kopii' }
        Add-Content -LiteralPath "$source/tlo.js" -Value '// damaged'
        Invoke-Installer $entry $package $false
        Assert-Tree "$work/fresh-$entry" $target
        Write-Host "PASS $entry - instalacja, aktualizacja, plik uzytkownika i uszkodzona paczka"
    }
} finally {
    $env:USERPROFILE = $originalProfile
    $env:CZYSTE_STRONY_BEZ_CHROME = $originalMode
    if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
}

exit 0
