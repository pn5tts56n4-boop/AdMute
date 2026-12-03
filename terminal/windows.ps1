& {
    $ErrorActionPreference = 'Stop'
    $url = 'https://github.com/pn5tts56n4-boop/AdMute/releases/download/v1.0.1/Czyste-Strony-Windows.zip'
    $expected = '58f0fdcd4f1dce2da3116d6b482f4ddfacc6a6adfdbf5e1ca4937d4d00b0fa0e'
    $work = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
    [IO.Directory]::CreateDirectory($work) | Out-Null
    try {
        $archive = Join-Path $work 'Czyste-Strony-Windows.zip'
        Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $archive
        if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $expected) {
            throw 'Bledna suma SHA-256 paczki. Instalacja przerwana.'
        }
        $package = Join-Path $work 'paczka'
        Expand-Archive -LiteralPath $archive -DestinationPath $package
        & (Join-Path $package 'Instaluj.ps1')
        $target = Join-Path $env:USERPROFILE 'Czyste-Strony'
        Write-Host "Zainstalowano rozszerzenie w $target"
        Write-Host 'Otworz chrome://extensions, wlacz tryb programisty i wybierz Zaladuj rozpakowane.'
        Write-Host 'Wskaz powyzszy folder. Po aktualizacji kliknij przy rozszerzeniu przycisk odswiezania.'
    } finally {
        Remove-Item -LiteralPath $work -Recurse -Force
    }
}
