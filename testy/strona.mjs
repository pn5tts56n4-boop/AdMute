import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Chrome } from './cdp.mjs';

const server = http.createServer((request, response) => {
  const icon = request.url === '/ikona.png';
  response.setHeader('content-type', icon ? 'image/png' : 'text/html;charset=utf-8');
  response.end(fs.readFileSync('strona/dist/' + (icon ? 'ikona.png' : 'index.html')));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'admute-site-'));
const chrome = Chrome.uruchom({ profil: profile });
try {
  const page = await chrome.otworz(origin);
  await page.wyslij('Page.bringToFront');
  await chrome.wyslij('Browser.grantPermissions', {origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite']});
  for (const platform of ['macOS', 'Linux', 'Windows']) {
    await page.ew(`document.querySelector('input[value="${platform}"]').click()`);
    const expected = fs.readFileSync('terminal/' + (platform === 'Windows' ? 'windows.ps1' : 'unix.sh'), 'utf8');
    assert.equal(await page.ew("document.querySelector('#command').textContent"), expected);
    assert.ok((await page.ew("document.querySelector('#zip').href")).endsWith(platform + '.zip'));
    await page.wyslij('Runtime.evaluate', {expression: "document.querySelector('#copy').click()", userGesture: true});
    await page.czekaj("document.querySelector('#feedback').textContent.length > 0", 3000, 'wynik kopiowania');
    const status = await page.ew("document.querySelector('#feedback').textContent");
    if (status.startsWith('Skopiowano')) {
      assert.equal(await page.ew('navigator.clipboard.readText()'), expected);
    } else {
      assert.equal(await page.ew('getSelection().toString()'), expected);
    }
    console.log(platform, status);
  }
} finally {
  await chrome.zamknij();
  server.close();
  fs.rmSync(profile, {recursive: true, force: true});
}
