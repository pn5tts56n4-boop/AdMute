#!/usr/bin/env node
// Kontrola na prawdziwych stronach (potrzebny internet): dla każdej strony ładowanie bez rozszerzenia i z nim, porównanie ilości
// tekstu na stronie (duży spadek = podejrzenie, że coś zepsuliśmy), liczba zablokowanych żądań i zdarzenia z dziennika rozszerzenia.
// Użycie:  node testy/zywe.mjs [liczba-sekund-na-strone]
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { Chrome, pauza } from './cdp.mjs';

const KATALOG = path.dirname(fileURLToPath(import.meta.url));
const ROZSZERZENIE = process.env.ROZSZERZENIE_SCIEZKA || path.join(KATALOG, '..', 'rozszerzenie');
const ROBOCZY = process.env.TMPDIR_TESTOW || path.join(os.tmpdir(), `czyste-strony-zywe-${process.pid}`);
const SEKUND = Number(process.argv[2] || 9);

const SERWISY = [
  'https://www.onet.pl/', 'https://www.interia.pl/', 'https://www.gazeta.pl/', 'https://www.allegro.pl/', 'https://www.olx.pl/',
  'https://tvn24.pl/', 'https://www.rmf24.pl/', 'https://www.ceneo.pl/', 'https://www.x-kom.pl/', 'https://www.wp.pl/',
  'https://www.bbc.com/news', 'https://www.theguardian.com/international', 'https://www.reddit.com/', 'https://pl.wikipedia.org/wiki/Polska',
  'https://github.com/', 'https://stackoverflow.com/questions', 'https://www.youtube.com/watch?v=jNQXAC9IVRw',
];

async function przebieg(zRozszerzeniem) {
  const profil = path.join(ROBOCZY, zRozszerzeniem ? 'profil-z' : 'profil-bez');
  const chrome = Chrome.uruchom({ profil, argumenty: ['--lang=pl-PL', '--accept-lang=pl-PL,pl;q=0.9,en;q=0.8'] });
  let centrala = null;
  if (zRozszerzeniem) {
    const kopia = path.join(ROBOCZY, 'rozszerzenie');
    execFileSync('rm', ['-rf', kopia]);
    execFileSync('cp', ['-R', ROZSZERZENIE, kopia]);
    const { id } = await chrome.wyslij('Extensions.loadUnpacked', { path: kopia });
    centrala = await chrome.otworz(`chrome-extension://${id}/ustawienia/ustawienia.html`);
    await centrala.czekaj(`chrome.declarativeNetRequest.testMatchOutcome({ url: 'https://pagead2.googlesyndication.com/x.js', type: 'script', initiator: 'https://a.test' }).then((w) => w.matchedRules.length > 0)`, 40000, 'reguły');
  }
  const wyniki = [];
  for (const url of SERWISY) {
    const karta = await chrome.otworz('about:blank');
    const zablokowane = new Set();
    chrome.sluchacze.add((m) => {
      if (m.sessionId === karta.sessionId && m.method === 'Network.loadingFailed' && m.params.errorText === 'net::ERR_BLOCKED_BY_CLIENT') zablokowane.add(m.params.requestId);
    });
    await karta.wyslij('Network.enable');
    let blad = '';
    try { await karta.idz(url, 30000); } catch (e) { blad = 'nie załadowano w 30 s'; }
    await pauza(SEKUND * 1000);
    let tekst = 0, adres = url, zdarzenia = '';
    try {
      tekst = await karta.ew('document.body ? document.body.innerText.length : 0');
      adres = await karta.ew('location.href');
      if (centrala) {
        zdarzenia = await centrala.ew(`(async () => {
          const [t] = await chrome.tabs.query({ url: ${JSON.stringify(adres.split('#')[0])} });
          if (!t) return '';
          const r = (await chrome.storage.session.get('karta-' + t.id))['karta-' + t.id];
          return (r?.zdarzenia || []).map((z) => z.modul + ':' + z.rodzaj + (z.liczba > 1 ? 'x' + z.liczba : '')).join(', ');
        })()`);
      }
    } catch (e) { blad ||= `błąd odczytu: ${e.message.split('\n')[0]}`; }
    wyniki.push({ url, tekst, blokady: zablokowane.size, zdarzenia, blad });
    await karta.zamknij();
  }
  await chrome.zamknij();
  return wyniki;
}

console.log(`Przebieg bez rozszerzenia (${SERWISY.length} stron, ${SEKUND} s na stronę)...`);
const bez = await przebieg(false);
console.log('Przebieg z rozszerzeniem...');
const z = await przebieg(true);

console.log('\nstrona'.padEnd(46), 'tekst bez → z'.padEnd(18), 'zablok.'.padEnd(8), 'zdarzenia / uwagi');
let podejrzane = 0;
for (let i = 0; i < SERWISY.length; i++) {
  const spadek = bez[i].tekst > 500 && z[i].tekst < bez[i].tekst * 0.5;
  if (spadek || z[i].blad) podejrzane++;
  console.log(SERWISY[i].replace('https://', '').slice(0, 44).padEnd(45), `${bez[i].tekst} → ${z[i].tekst}`.padEnd(18), String(z[i].blokady).padEnd(8),
    [spadek ? 'DUŻY SPADEK TEKSTU' : '', z[i].blad, z[i].zdarzenia].filter(Boolean).join(' | '));
}
console.log(`\nPodejrzanych stron: ${podejrzane}`);
process.exit(0);
