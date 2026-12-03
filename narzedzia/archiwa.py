"""Zbuduj powtarzalne archiwa z wersjonowanych plików i sprawdź listy instalatorów."""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import re
import subprocess

root = Path(__file__).resolve().parents[1]
out = root / 'wydania'
out.mkdir(exist_ok=True)
names = subprocess.check_output(['git', 'ls-files', '-z', 'rozszerzenie'], cwd=root).decode().split('\0')
files = {p.removeprefix('rozszerzenie/'): (root / p).read_bytes() for p in names if p}
hashes = {k: sha256(v).hexdigest() for k, v in files.items()}

with TemporaryDirectory(dir=out) as tmp:
    sums = []
    for system in ('Linux', 'macOS', 'Windows'):
        folder = root / 'narzedzia/instalatory' / system.lower()
        entries = {p.name: p.read_bytes() for p in sorted(folder.iterdir()) if p.is_file() and not p.name.startswith('.')}
        if system == 'Windows':
            expected = dict(re.findall(r"'([^']+)' = '([a-f0-9]{64})'", entries['Instaluj.ps1'].decode()))
        else:
            script = next(data for name, data in entries.items() if name.endswith(('.command', '.sh')))
            expected = {name: h for h, name in re.findall(r'^([0-9a-f]{64}) (.+)$', script.decode(), re.M)}
        if expected != hashes:
            raise ValueError(f'{system}: sumy kontrolne instalatora nie odpowiadają źródłom')
        entries.update({f'Czyste-Strony/{name}': data for name, data in files.items()})
        archive = Path(tmp) / f'Czyste-Strony-{system}.zip'
        with ZipFile(archive, 'w') as package:
            for name, data in entries.items():
                entry = ZipInfo(name)
                entry.create_system = 3
                entry.external_attr = (0o100755 if name.endswith(('.command', '.sh')) else 0o100644) << 16
                package.writestr(entry, data, compress_type=ZIP_DEFLATED)
        with ZipFile(archive) as package:
            if package.testzip() or any(package.read(k) != v for k, v in entries.items()):
                raise ValueError(f'Niepoprawne archiwum: {archive.name}')
        sums.append(f'{sha256(archive.read_bytes()).hexdigest()}  {archive.name}')
    (Path(tmp) / 'SHA256SUMS.txt').write_text('\n'.join(sums) + '\n')
    for artifact in Path(tmp).iterdir():
        artifact.replace(out / artifact.name)
