"""Uruchamia kod do schowka w domyślnej powłoce platformy, w pustym profilu."""
import hashlib
import os
from pathlib import Path
import platform
import subprocess
import tempfile
import zipfile

root = Path(__file__).resolve().parents[1]
system = {'Darwin': 'macOS', 'Linux': 'Linux', 'Windows': 'Windows'}[platform.system()]
windows = system == 'Windows'
code = (root / 'terminal' / ('windows.ps1' if windows else 'unix.sh')).read_text(encoding='utf-8')
shell = ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command'] if windows else [
    'zsh' if system == 'macOS' else 'bash', '-c']
with zipfile.ZipFile(root / 'wydania' / f'Czyste-Strony-{system}.zip') as package:
    expected = {name.split('/', 1)[1]: hashlib.sha256(package.read(name)).digest()
                for name in package.namelist() if name.startswith('Czyste-Strony/') and not name.endswith('/')}


def snapshot(folder):
    return {p.relative_to(folder).as_posix(): hashlib.sha256(p.read_bytes()).digest()
            for p in folder.rglob('*') if p.is_file()}


with tempfile.TemporaryDirectory() as temporary:
    work = Path(temporary)
    profile = work / 'profil testowy'
    profile.mkdir()
    target = profile / 'Czyste-Strony'
    env = dict(os.environ, CZYSTE_STRONY_BEZ_CHROME='1')
    env['USERPROFILE' if windows else 'HOME'] = str(profile)
    for attempt in range(2):
        subprocess.run([*shell, code], env=env, check=True, timeout=180)
        assert snapshot(target) == expected, 'Pliki po instalacji różnią się od paczki'
        if attempt == 0:
            (target / 'prywatny.txt').write_text('zachowaj')
    saved, = profile.glob('*/poprzednia/prywatny.txt')
    assert saved.read_text() == 'zachowaj'
    # Dostarcz błędne bajty zamiast ZIP-a, pozostawiając cały blok instalacyjny bez zmian.
    if windows:
        mock = """function Invoke-WebRequest { param([switch]$UseBasicParsing, $Uri, $OutFile)
            [IO.File]::WriteAllText($OutFile, 'broken')
        }
"""
    else:
        mock = 'curl() { while [ "$1" != -o ]; do shift; done; printf broken > "$2"; }\n'
    result = subprocess.run([*shell, mock + code], env=env, capture_output=True, timeout=60)
    assert result.returncode != 0 and b'SHA-256' in result.stderr, result.stderr
    assert snapshot(target) == expected and saved.read_text() == 'zachowaj'
    print(f'PASS {system}: pobranie wydania, instalacja, aktualizacja, odmowa po błędnej sumie')
