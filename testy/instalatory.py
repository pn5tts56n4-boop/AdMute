"""Test instalatora z finalnego ZIP-a. Uruchom: python3 testy/instalatory.py Linux|macOS"""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import os
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
platform = sys.argv[1]
script = {'macOS': 'Zainstaluj-macOS.command', 'Linux': 'zainstaluj-linux.sh'}[platform]


def contents(folder):
    return {f.relative_to(folder): f.read_bytes() for f in folder.rglob('*') if f.is_file()}


with ZipFile(root / 'wydania' / f'Czyste-Strony-{platform}.zip') as package, \
        ZipFile(root / 'testy/fixtures/Windows-1.0.0.zip') as legacy:
    for case in ('clean', 'foreign', 'same', 'missing', 'changed', 'upgrade', 'collision', 'lock'):
        with TemporaryDirectory() as work:
            home = Path(work) / 'profil próbny'
            home.mkdir()
            source = home if case == 'same' else Path(work) / 'pobrana paczka'
            target = home / 'Czyste-Strony'
            package.extractall(source)
            if case in ('upgrade', 'missing', 'changed'):
                # Wydanie 1.0.0 miało identyczny folder rozszerzenia na każdej platformie.
                legacy.extractall(home, [n for n in legacy.namelist() if n.startswith('Czyste-Strony/')])
            if case in ('foreign', 'collision', 'upgrade'):
                target.mkdir(exist_ok=True)
                (target / 'własny.txt').write_text('123')
            if case == 'foreign':
                (target / 'manifest.json').write_text('{}')
            worker = source / 'Czyste-Strony/tlo.js'
            if case == 'missing':
                worker.unlink()
            if case == 'changed':
                worker.write_text('broken')
            if case == 'lock':
                (home / '.Czyste-Strony-install.lock').mkdir()
            before = contents(target)
            result = subprocess.run(['bash', str(source / script)], capture_output=True,
                                    env={**os.environ, 'HOME': str(home), 'CZYSTE_STRONY_BEZ_CHROME': '1'})
            if case in ('clean', 'upgrade'):
                assert result.returncode == 0, result.stderr
                assert contents(target) == contents(source / 'Czyste-Strony')
                if case == 'upgrade':
                    backup, = home.glob('.Czyste-Strony-*/poprzednia')
                    assert contents(backup) == before
            else:
                assert result.returncode != 0 and contents(target) == before, case
            print(f'PASS {platform} {case}')
