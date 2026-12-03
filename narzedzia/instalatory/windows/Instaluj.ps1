$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'Czyste-Strony'
$target = Join-Path $env:USERPROFILE 'Czyste-Strony'
if ($source -eq $target) { throw 'Rozpakuj ZIP do osobnego folderu.' }
$lockPath = Join-Path $env:USERPROFILE '.Czyste-Strony-install.lock'
$lock = [IO.File]::Open($lockPath, 'OpenOrCreate', 'ReadWrite', 'None')
try {
    if (Test-Path -LiteralPath $target) {
        $item = Get-Item -LiteralPath $target -Force
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Docelowy folder jest dowiazaniem.' }
        $installed = (Get-FileHash -LiteralPath (Join-Path $target 'wspolne.js')).Hash
        if ($installed -notin @('abd5bcda56dbff9f87e558cb6ccea657a11c293f1f149dc9bae18dfcbeb8abe4', '09c3699987dea4f72c2d62175adda6d8226ae930fedf1102ca9132ddd89c12d0')) { throw 'Nie rozpoznano instalacji.' }
    }
    $work = Join-Path $env:USERPROFILE ('Czyste-Strony-kopia-' + [guid]::NewGuid())
    $stage = Join-Path $work 'nowa'
    $backup = Join-Path $work 'poprzednia'
    $files = @{
        'LISTY-LICENCJE.txt' = '227d827c5617f0c6d364002ddd5e25c628b1880ed410d5d607f966183df97172'
        '_locales/en/messages.json' = '7cd4bf9938e4811d4683d5a97dfc69c556856a7799e8016b972c5175b8c74a62'
        '_locales/pl/messages.json' = '9c6c4f0103ab0a54d3af42c79bbbd017cf5c11e307216766effb8ef8521a5f58'
        'ikony/128.png' = '1bae7a224af5466389c1310059d5038513f45ec4f8a45833b1364e7c84398e0e'
        'ikony/16.png' = 'ee21777b6bf628cd34e9ff89a5da248d6a554cd890e9433f325e750db601f1e8'
        'ikony/32.png' = '5bf20af9d8c5752212b1f765785def3a789b0076b6cfa650be0578dd531bb908'
        'ikony/48.png' = '79d015862f30d70e65d53cc611b70ad3c74bc2d3b2e7a4c3ad493f9a4474b5e4'
        'manifest.json' = '156c4988da7b00aa3e49fecfd0813e91d07d7dd6f446d827b529d7dbd5fd8c9f'
        'panel/panel.css' = '63b88704b105ac07095ca0356ac68a88fbfb6f05e54a2fb1cdc217a9a873795f'
        'panel/panel.html' = '7188a730a70e96fd0e720328476baa4d3b37907abd1593edc560d4a4d3a676c0'
        'panel/panel.js' = '2db6b230bb6b786018dbd21d20998808755e03e9add044ab6e687359d1d35d4c'
        'reguly/linki.json' = 'b249ad055cde5c038e72dacaf35693fc813112ad34d03a6c856df8ec272f7c30'
        'reguly/reklamy.json' = '80bd9390e6a7b4d97f03c2a002524498a558408bde3a02fb7b6d43208362f3f8'
        'reguly/sledzenie.json' = '9c6237d7ef58a9856eaf814ddc1329e7528013975131620f5e27a6c4777cc7f6'
        'tlo.js' = '65721485c10b519c16aa1fdbe803866822451b84e3b7390834a876a527630c09'
        'tresc/baza.js' = '7f38b924196c6ffd64e4e75752e4eef096ce6f2f059cb33a6badf6197b629e2b'
        'tresc/cookies-reguly.js' = 'b97e1270941640ce4634e145595ae855007cc87d2a6f20c5cd921300940d16c7'
        'tresc/cookies.js' = '976ca0ec183495c5348f0fae7fe42eacd28024902c89e1839ae7c43a29e1d2d7'
        'tresc/kosmetyka-dane.js' = '16899f35e4227f9b403830b2ece85203015b3602850bc52ddb4b3e4ece9fee08'
        'tresc/kosmetyka.js' = '8a6506881553d222db18dc7f514a947434a6c5b4e9328eb25529d1fb487fb49b'
        'tresc/wybor-elementu.js' = '8cd1bbe40553e75e2d41e2fbd2893f77a24eb35a1947bc9d0bdbcae5d5fb1e01'
        'tresc/youtube.js' = 'f0211a26eb957d5408104a5dab8ac4e5499c762a13ce7362def1adaa145db2e0'
        'ustawienia/ustawienia.css' = '3c2d691311b1f6b12bfcaad4f9df879e96d2aec2df2c5e752061b1e516a84a10'
        'ustawienia/ustawienia.html' = '5268af62d1ad92056ed9848889750a6592ec82962230758a41e6934431186e59'
        'ustawienia/ustawienia.js' = 'e2ddfd6322dbb074f5b24be4feb8755f673a3caa9b8e00f8cfb0254c60716c9f'
        'wspolne.js' = '09c3699987dea4f72c2d62175adda6d8226ae930fedf1102ca9132ddd89c12d0'
    }
    foreach ($name in $files.Keys) {
        $copy = Join-Path $stage $name
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($copy)) | Out-Null
        [IO.File]::Copy((Join-Path $source $name), $copy)
        if ((Get-FileHash -LiteralPath $copy).Hash -ne $files[$name]) { throw "Blad weryfikacji: $name" }
    }
    if (Test-Path -LiteralPath $target) {
        Write-Host "Poprzednia instalacja ze wszystkimi plikami: $backup"
        [IO.Directory]::Move($target, $backup)
    }
    try { [IO.Directory]::Move($stage, $target) }
    catch {
        if ((Test-Path -LiteralPath $backup) -and !(Test-Path -LiteralPath $target)) { [IO.Directory]::Move($backup, $target) }
        throw
    }
    if (!(Test-Path -LiteralPath $backup)) { [IO.Directory]::Delete($work) }
} finally { $lock.Dispose() }
