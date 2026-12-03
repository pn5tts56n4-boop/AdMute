"""Osadź dokładny kod instalatorów w samodzielnej stronie."""
from pathlib import Path
import json
import shutil

site = Path(__file__).resolve().parent
repo = site.parent
commands = {key: (repo / 'terminal' / name).read_text(encoding='utf-8')
            for key, name in [('windows', 'windows.ps1'), ('unix', 'unix.sh')]}
html = (site / 'index.template.html').read_text(encoding='utf-8')
dist = site / 'dist'
dist.mkdir(exist_ok=True)
(dist / 'index.html').write_text(html.replace('__COMMANDS__', json.dumps(commands).replace('<', r'\u003c')), encoding='utf-8')
shutil.copyfile(repo / 'rozszerzenie/ikony/48.png', dist / 'ikona.png')
