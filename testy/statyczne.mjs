#!/usr/bin/env node
// Kontrole statyczne paczki rozszerzenia: manifest, pliki, reguły, teksty, brak wywołań sieciowych w kodzie.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const KORZEN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'rozszerzenie');
let bledy = 0;
const ok = (warunek, opis) => { console.log(`${warunek ? 'OK   ' : 'BŁĄD '}${opis}`); if (!warunek) bledy++; };
const json = (plik) => JSON.parse(readFileSync(path.join(KORZEN, plik), 'utf8'));
const wszystkie = (katalog = KORZEN) => readdirSync(katalog).flatMap((n) => {
  const p = path.join(katalog, n);
  return statSync(p).isDirectory() ? wszystkie(p) : [p];
});
const wzgledna = (p) => path.relative(KORZEN, p);

// ---------- manifest i pliki ----------
const manifest = json('manifest.json');
ok(manifest.manifest_version === 3, 'manifest w wersji 3');
const odwolania = new Set([
  ...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon), manifest.action.default_popup,
  manifest.options_ui.page, manifest.background.service_worker,
  ...manifest.content_scripts.flatMap((c) => c.js), ...manifest.declarative_net_request.rule_resources.map((r) => r.path),
]);
for (const plik of odwolania) ok(existsSync(path.join(KORZEN, plik)), `istnieje ${plik}`);
ok(existsSync(path.join(KORZEN, '_locales', manifest.default_locale, 'messages.json')), 'istnieje domyślny język');

// W paczce nie ma plików systemowych ani folderu _metadata, który Chrome dopisuje do wczytanego rozszerzenia.
const obce = wszystkie().map(wzgledna).filter((p) => /(^|\/)(_metadata|\.DS_Store)(\/|$)/.test(p));
ok(!obce.length, `brak plików systemowych w folderze rozszerzenia${obce.length ? `: ${obce.join(', ')}` : ''}`);

// ---------- składnia JS ----------
for (const plik of wszystkie().filter((p) => p.endsWith('.js'))) {
  let dobrze = true;
  try { execFileSync(process.execPath, ['--check', plik], { stdio: 'pipe' }); } catch (e) { dobrze = false; }
  ok(dobrze, `składnia ${wzgledna(plik)}`);
}

// ---------- brak wywołań sieciowych i zdalnego kodu ----------
const ZAKAZANE = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|sendBeacon|\beval\s*\(|new\s+Function\s*\(|\bimport\s*\(/;
for (const plik of wszystkie().filter((p) => /\.(js|html)$/.test(p))) {
  const tresc = readFileSync(plik, 'utf8');
  ok(!ZAKAZANE.test(tresc), `bez fetch/XHR/WebSocket/beacon/eval: ${wzgledna(plik)}`);
  if (plik.endsWith('.html')) ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(tresc), `bez skryptów inline: ${wzgledna(plik)}`);
}

// ---------- reguły sieciowe ----------
let razem = 0;
for (const { id, path: plik } of manifest.declarative_net_request.rule_resources) {
  const reguly = json(plik);
  razem += reguly.length;
  const identyfikatory = new Set(reguly.map((r) => r.id));
  ok(identyfikatory.size === reguly.length, `identyfikatory reguł unikalne w zestawie ${id} (${reguly.length} reguł)`);
  ok(reguly.every((r) => r.condition && r.action?.type), `każda reguła w ${id} ma warunek i akcję`);
  ok(reguly.every((r) => (r.condition.requestDomains || []).length <= 5000), `reguły w ${id} nie mają ponad 5000 domen`);
  ok(reguly.every((r) => !r.condition.regexFilter || r.condition.regexFilter.length < 2000), `wyrażenia regularne w ${id} są krótkie`);
  ok(reguly.every((r) => r.condition.requestDomains?.every((d) => d === d.toLowerCase()) ?? true), `domeny w ${id} są małymi literami`);
}
ok(razem <= 30000, `łącznie ${razem} reguł statycznych (gwarantowane 30000)`);

// ---------- teksty ----------
const pl = json('_locales/pl/messages.json');
const en = json('_locales/en/messages.json');
ok(JSON.stringify(Object.keys(pl)) === JSON.stringify(Object.keys(en)), `oba języki mają te same klucze (${Object.keys(pl).length})`);
ok(pl.opisRozszerzenia.message.length <= 132 && en.opisRozszerzenia.message.length <= 132, 'opis rozszerzenia ma najwyżej 132 znaki (limit sklepu)');
for (const [jezyk, teksty] of [['pl', pl], ['en', en]]) {
  const zlePodstawienia = Object.entries(teksty).filter(([, w]) => [...w.message.matchAll(/\$([A-Za-z0-9_@]+)\$/g)].some((m) => !w.placeholders?.[m[1].toLowerCase()]));
  ok(!zlePodstawienia.length, `podstawienia zdefiniowane (${jezyk})`);
}
const uzyte = new Set();
for (const plik of wszystkie()) {
  const tresc = readFileSync(plik, 'utf8');
  if (plik.endsWith('.html')) for (const m of tresc.matchAll(/data-i18n(?:-title|-placeholder)?="([^"]+)"/g)) uzyte.add(m[1]);
  if (plik.endsWith('.js')) for (const m of tresc.matchAll(/(?:CS\.t|chrome\.i18n\.getMessage|\bt)\('([A-Za-z0-9_]+)'/g)) uzyte.add(m[1]);
}
// Klucze budowane w kodzie (m_${modul}, z_..., o_stat_...).
const MODULY = ['cookies', 'reklamy', 'linki', 'wideo', 'uciazliwosci'];
MODULY.forEach((m) => uzyte.add(`m_${m}`));
['z_cookies_odrzucono', 'z_cookies_zapisano', 'z_cookies_ukryto', 'z_wideo_wyciszono', 'z_wideo_przyspieszono', 'z_ukryto_reklamy',
  'z_ukryto_uciazliwosci', 'z_ukryto_wlasne', 'z_ukryto_newsletter', 'o_stat_cookies', 'o_stat_cookies_ukryte', 'o_stat_wideo', 'o_stat_elementy']
  .forEach((k) => uzyte.add(k));
const brakujace = [...uzyte].filter((k) => !(k in pl));
ok(!brakujace.length, `wszystkie użyte teksty istnieją (${uzyte.size})${brakujace.length ? `, brakuje: ${brakujace.join(', ')}` : ''}`);
const nieuzyte = Object.keys(pl).filter((k) => !uzyte.has(k) && !/^md_/.test(k) && !['nazwaRozszerzenia', 'opisRozszerzenia'].includes(k));
console.log(nieuzyte.length ? `INFO nieużywane teksty: ${nieuzyte.join(', ')}` : 'INFO brak nieużywanych tekstów');

console.log(bledy ? `\nBŁĘDÓW: ${bledy}` : '\nWszystkie kontrole statyczne zaliczone.');
process.exit(bledy ? 1 : 0);
