#!/usr/bin/env node
// Testy działania rozszerzenia w prawdziwym Chrome (czysty profil, tryb headless, niezmieniona paczka z ../rozszerzenie).
// Wszystkie nazwy domen trafiają na lokalny serwer atrap (host-resolver-rules), więc test nie dotyka internetu.
//
// Użycie:  node testy/testy.mjs [fragment-nazwy-testu]
import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { Chrome, pauza } from './cdp.mjs';
import { uruchomSerwer } from './serwer.mjs';

const KATALOG = path.dirname(fileURLToPath(import.meta.url));
// Domyślnie testujemy folder źródłowy; ROZSZERZENIE_SCIEZKA pozwala sprawdzić rozpakowaną gotową paczkę.
const ROZSZERZENIE = process.env.ROZSZERZENIE_SCIEZKA || path.join(KATALOG, '..', 'rozszerzenie');
const ROBOCZY = process.env.TMPDIR_TESTOW || path.join(os.tmpdir(), `czyste-strony-testy-${process.pid}`);
const FILTR = process.argv[2] || '';

mkdirSync(ROBOCZY, { recursive: true });
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(ROBOCZY, 'k.pem'), '-out', path.join(ROBOCZY, 'c.pem'),
  '-subj', '/CN=test', '-days', '2'], { stdio: 'ignore' });
const serwer = await uruchomSerwer({ klucz: readFileSync(path.join(ROBOCZY, 'k.pem')), certyfikat: readFileSync(path.join(ROBOCZY, 'c.pem')) });
const chrome = Chrome.uruchom({
  profil: path.join(ROBOCZY, 'profil'),
  argumenty: ['--lang=pl', '--host-resolver-rules=MAP * 127.0.0.1, EXCLUDE localhost', '--ignore-certificate-errors', '--autoplay-policy=no-user-gesture-required'],
});

const adres = (host, strona, https = false) => `${https ? 'https' : 'http'}://${host}:${https ? serwer.portHttps : serwer.port}/${strona}`;
const STRONA = 'strona.test';
const wyniki = [];

async function test(nazwa, funkcja) {
  if (FILTR && !nazwa.toLowerCase().includes(FILTR.toLowerCase())) return;
  const start = Date.now();
  try {
    await funkcja();
    wyniki.push({ nazwa, ok: true });
    console.log(`OK     ${nazwa} (${Date.now() - start} ms)`);
  } catch (e) {
    wyniki.push({ nazwa, ok: false });
    console.log(`BŁĄD   ${nazwa}\n         ${e.message.split('\n').join('\n         ')}`);
  }
}
const potwierdz = (warunek, opis) => { if (!warunek) throw new Error(opis); };
const rowne = (a, b, opis) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${opis}: oczekiwano ${JSON.stringify(b)}, jest ${JSON.stringify(a)}`); };

// ---------- uruchomienie i „centrala": strona ustawień rozszerzenia, z której sterujemy chrome.* ----------
// Chrome dopisuje folder _metadata do wczytanego rozszerzenia, więc ładujemy kopię, a źródło zostaje czyste.
const KOPIA = path.join(ROBOCZY, 'rozszerzenie');
execFileSync('cp', ['-R', ROZSZERZENIE, KOPIA]);
const { id: IDROZ } = await chrome.wyslij('Extensions.loadUnpacked', { path: KOPIA });
const centrala = await chrome.otworz(`chrome-extension://${IDROZ}/ustawienia/ustawienia.html`);
await centrala.ew(`window.__stan = async () => {
  const dynamiczne = await chrome.declarativeNetRequest.getDynamicRules();
  const domeny = (id) => (dynamiczne.find((r) => r.id === id)?.condition.requestDomains || []);
  return { zestawy: (await chrome.declarativeNetRequest.getEnabledRulesets()).sort(), a: domeny(1), b: domeny(2) };
}; true`);

const stan = () => centrala.ew('__stan()');
async function czekajNaStan(predykat, opis, ms = 10000) {
  const koniec = Date.now() + ms;
  let s;
  while (Date.now() < koniec) {
    s = await stan();
    if (predykat(s)) return s;
    await pauza(120);
  }
  throw new Error(`stan reguł nie osiągnął: ${opis} (jest ${JSON.stringify({ ...s, a: s.a.length, b: s.b.length })})`);
}
const DOMYSLNE_ZESTAWY = ['linki', 'reklamy', 'sledzenie'];
// Przywraca ustawienia domyślne i czeka, aż tło dostosuje reguły.
async function reset() {
  await centrala.ew("chrome.storage.local.clear().then(() => true)");
  await czekajNaStan((s) => JSON.stringify(s.zestawy) === JSON.stringify(DOMYSLNE_ZESTAWY) && s.a.includes('youtube.com'), 'ustawienia domyślne');
}
// Zmienia ustawienia funkcją (kod w tekście) i czeka na reguły spełniające predykat.
async function ustaw(kod, predykat) {
  await centrala.ew(`CS.zapisz(${kod}).then(() => true)`);
  if (predykat) await czekajNaStan(predykat, kod);
}
const idKarty = (url) => centrala.ew(`chrome.tabs.query({}).then((t) => t.find((k) => (k.url || '').startsWith(${JSON.stringify(url)}))?.id ?? null)`);
const dziennik = async (karta) => {
  const url = await karta.ew('location.href');
  const id = await idKarty(url.split('#')[0]);
  return centrala.ew(`chrome.storage.session.get('karta-${id}').then((w) => w['karta-${id}'] || null)`);
};
const ustawieniaZapisane = () => centrala.ew('CS.wczytaj()');
const statystyki = () => centrala.ew('CS.wczytajStatystyki()');

// Czeka, aż reguły z pliku zadziałają (indeksowanie dużych zestawów chwilę trwa po załadowaniu rozszerzenia).
await czekajNaStan((s) => s.zestawy.length === 3, 'zestawy włączone po instalacji', 30000);
await centrala.czekaj(`chrome.declarativeNetRequest.testMatchOutcome({ url: 'https://pagead2.googlesyndication.com/x.js', type: 'script', initiator: 'https://strona.test' }).then((w) => w.matchedRules.length > 0)`, 30000, 'działanie reguł blokujących');

// ---------- testy ----------

await test('regresja przewijania: wyjątek i wyłącznik globalny zachowują blokadę strony', async () => {
  for (const ustawienia of [{ wyjatkiWlasne: [STRONA] }, { wlaczone: false }]) {
    await reset();
    await ustaw(JSON.stringify(ustawienia));
    const karta = await chrome.otworz(adres(STRONA, 'przewijanie.html'));
    await pauza(2200);
    rowne(await karta.ew('getComputedStyle(document.documentElement).overflowY'), 'hidden', JSON.stringify(ustawienia));
    await karta.zamknij();
  }
  await reset();
});

await test('regresja cookies: panel zatrzymuje i wznawia obsługę na otwartej karcie', async () => {
  await reset();
  const url = adres(STRONA, 'cookies-onetrust.html');
  const karta = await chrome.otworz(url);
  await karta.czekaj("window.__wynik === 'odrzucono'", 5000, "pierwsza odmowa");
  const panel = await chrome.otworz(`chrome-extension://${IDROZ}/panel/panel.html?karta=${await idKarty(url)}`);
  await panel.czekaj("document.getElementById('wlaczone').checked", 3000, 'panel gotowy');
  await panel.ew("document.getElementById('wlaczone').click()");
  await czekajNaStan(s => !s.zestawy.length, 'wyłączenie');
  await karta.ew(`window.__klik = 0;
    document.body.insertAdjacentHTML('beforeend', '<div id="onetrust-consent-sdk">Cookies <button id="onetrust-reject-all-handler">Odrzuć wszystkie</button></div>');
    document.querySelector('#onetrust-reject-all-handler').onclick = () => { window.__klik++; document.querySelector('#onetrust-consent-sdk').remove(); }; true`);
  await pauza(2200);
  rowne(await karta.ew('window.__klik'), 0, 'kliknięcia po wyłączeniu');
  await panel.ew("document.getElementById('wlaczone').click()");
  await karta.czekaj('window.__klik === 1', 5000, 'wznowienie bez przeładowania');
  await Promise.all([panel.zamknij(), karta.zamknij()]);
  await reset();
});

await test('instalacja: wersja, zestawy reguł i wyjątki domyślne', async () => {
  rowne(await centrala.ew('chrome.runtime.getManifest().version'), '1.0.1', 'wersja');
  const s = await stan();
  rowne(s.zestawy, DOMYSLNE_ZESTAWY, 'włączone zestawy');
  potwierdz(s.a.includes('youtube.com') && s.a.includes('mbank.pl') && s.a.includes('gov.pl'), 'reguła 1 (bez blokowania) ma YouTube i chronione domeny');
  potwierdz(!s.a.includes('strona.test'), 'zwykła strona nie jest wyjątkiem');
  potwierdz(s.b.includes('mbank.pl') && !s.b.includes('youtube.com'), 'reguła 2 (bez czyszczenia linków) ma banki, ale nie YouTube');
});

await test('blokowanie: znane domeny reklamowe i śledzące są dopasowywane, ważne usługi nie', async () => {
  const dopasowanie = (url, typ = 'script') => centrala.ew(`chrome.declarativeNetRequest.testMatchOutcome({ url: ${JSON.stringify(url)}, type: '${typ}', initiator: 'https://strona.test' }).then((w) => w.matchedRules.length)`);
  for (const url of ['https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js', 'https://www.google-analytics.com/analytics.js',
    'https://securepubads.g.doubleclick.net/tag/js/gpt.js', 'https://ib.adnxs.com/ut/v3', 'https://cdn.taboola.com/libtrc/x.js',
    'https://static.criteo.net/js/ld/publishertag.js', 'https://script.hotjar.com/modules.js', 'https://sb.scorecardresearch.com/beacon.js',
    'https://hit.gemius.pl/x.js', 'https://gde.adocean.pl/x.js']) {
    potwierdz((await dopasowanie(url)) > 0, `powinno być blokowane: ${url}`);
  }
  for (const url of ['https://cdn.cookielaw.org/scripttemplates/otSDKStub.js', 'https://consent.cookiebot.com/uc.js', 'https://www.googletagmanager.com/gtm.js?id=GTM-X',
    'https://js.stripe.com/v3/', 'https://connect.facebook.net/pl_PL/sdk.js', 'https://cdn.jsdelivr.net/npm/x', 'https://www.gstatic.com/x.js',
    'https://cdn.test/lib.js', 'https://fonts.googleapis.com/css', 'https://cdn.privacy-mgmt.com/unified/wrapperMessagingWithoutDetection.js']) {
    potwierdz((await dopasowanie(url)) === 0, `nie powinno być blokowane: ${url}`);
  }
});

await test('blokowanie: losowa próba 300 domen z plików reguł', async () => {
  const domeny = await centrala.ew(`(async () => {
    const wynik = [];
    for (const plik of ['reklamy', 'sledzenie']) {
      const reguly = await (await fetch(chrome.runtime.getURL('reguly/' + plik + '.json'))).json();
      for (const r of reguly) if (r.condition.resourceTypes.includes('script')) wynik.push(...r.condition.requestDomains);
    }
    return wynik;
  })()`);
  const wybrane = [];
  for (let i = 0; i < 300; i++) wybrane.push(domeny[(i * 7919 + 13) % domeny.length]);
  const niedopasowane = await centrala.ew(`(async () => {
    const zle = [];
    for (const d of ${JSON.stringify(wybrane)}) {
      const w = await chrome.declarativeNetRequest.testMatchOutcome({ url: 'https://' + d + '/x.js', type: 'script', initiator: 'https://strona.test' });
      if (!w.matchedRules.length) zle.push(d);
    }
    return zle;
  })()`);
  rowne(niedopasowane, [], 'domeny z plików reguł, które nie zostały dopasowane');
});

await test('blokowanie na żywo: reklamy i śledzenie nie dochodzą do serwera, zwykłe zasoby tak', async () => {
  await reset();
  serwer.trafienia.length = 0;
  const karta = await chrome.otworz(adres(STRONA, 'reklamy.html#domeny=pagead2.googlesyndication.com,www.google-analytics.com,cdn.test,cdn.cookielaw.org', true));
  await karta.czekaj('window.__koniec === 4', 10000, 'koniec ładowania czterech skryptów');
  rowne(await karta.ew('Object.keys(window.__bledy).sort()'), ['pagead2.googlesyndication.com', 'www.google-analytics.com'], 'zablokowane skrypty');
  const hosty = new Set(serwer.trafienia.map((t) => t.host));
  potwierdz(!hosty.has('pagead2.googlesyndication.com') && !hosty.has('www.google-analytics.com'), 'żądania do reklam nie doszły do serwera');
  potwierdz(hosty.has('cdn.test') && hosty.has('cdn.cookielaw.org'), 'zwykłe zasoby doszły do serwera');
  await karta.zamknij();
});

await test('czyste linki: każde wyrażenie regularne mieści się w limicie Chrome', async () => {
  const wyniki = await centrala.ew(`(async () => {
    const reguly = await (await fetch(chrome.runtime.getURL('reguly/linki.json'))).json();
    const zle = [];
    for (const r of reguly) {
      const w = await chrome.declarativeNetRequest.isRegexSupported({ regex: r.condition.regexFilter });
      if (!w.isSupported) zle.push(r.id + ': ' + w.reason);
    }
    return { zle, ile: reguly.length };
  })()`);
  rowne(wyniki.zle, [], 'reguły z nieobsługiwanym wyrażeniem');
  const dopasowane = await centrala.ew(`chrome.declarativeNetRequest.testMatchOutcome({ url: 'http://strona.test/x?fbclid=1', type: 'main_frame', method: 'get' }).then((w) => w.matchedRules.length)`);
  potwierdz(dopasowane > 0, 'reguła dopasowuje adres z parametrem');
});

await test('czyste linki: parametry śledzące znikają, reszta adresu zostaje', async () => {
  await reset();
  const karta = await chrome.otworz(adres(STRONA, 'czyste.html?utm_source=a&fbclid=b&zostaje=1&gclid=c&utm_sourcex=2#czesc'));
  rowne(await karta.ew('location.search'), '?zostaje=1&utm_sourcex=2', 'zapytanie po oczyszczeniu');
  rowne(await karta.ew('location.hash'), '#czesc', 'fragment adresu');
  await karta.zamknij();
  const yt = await chrome.otworz(adres('www.youtube.com', 'czyste.html?si=abc&v=1&pp=x', true));
  rowne(await yt.ew('location.search'), '?v=1', 'zapytanie YouTube po oczyszczeniu');
  await yt.zamknij();
  const inna = await chrome.otworz(adres(STRONA, 'czyste.html?si=abc&pp=x'));
  rowne(await inna.ew('location.search'), '?si=abc&pp=x', 'si i pp poza YouTube zostają');
  await inna.zamknij();
});

await test('wyjątki: banki i YouTube nie są blokowane ani oczyszczane', async () => {
  await reset();
  const bank = await chrome.otworz(adres('www.mbank.pl', 'reklamy.html?utm_source=a#domeny=pagead2.googlesyndication.com,cdn.test', true));
  await bank.czekaj('window.__koniec === 2', 10000, 'koniec ładowania na stronie banku');
  rowne(await bank.ew('Object.keys(window.__bledy)'), [], 'zablokowane skrypty na stronie banku');
  rowne(await bank.ew('location.search'), '?utm_source=a', 'adres strony banku zostaje');
  await bank.zamknij();
  const yt = await chrome.otworz(adres('www.youtube.com', 'reklamy.html#domeny=pagead2.googlesyndication.com', true));
  await yt.czekaj('window.__koniec === 1', 10000, 'koniec ładowania na YouTube');
  rowne(await yt.ew('Object.keys(window.__bledy)'), [], 'zablokowane skrypty na YouTube');
  await yt.zamknij();
});

await test('wyłączniki: strona, moduł na stronie, moduł globalny i całość', async () => {
  const sprawdz = async (opis, oczekiwaneBledy, oczekiwanyAdres) => {
    const k = await chrome.otworz(adres(STRONA, 'reklamy.html?utm_source=a#domeny=pagead2.googlesyndication.com,cdn.test', true));
    await k.czekaj('window.__koniec === 2', 10000, `${opis}: koniec ładowania`);
    rowne(await k.ew('Object.keys(window.__bledy)'), oczekiwaneBledy, `${opis}: zablokowane`);
    rowne(await k.ew('location.search'), oczekiwanyAdres, `${opis}: adres`);
    await k.zamknij();
  };
  await reset();
  await sprawdz('domyślnie', ['pagead2.googlesyndication.com'], '');
  await ustaw(`(u) => { u.wylaczoneStrony['${STRONA}'] = ['reklamy']; }`, (s) => s.a.includes(STRONA) && !s.b.includes(STRONA));
  await sprawdz('reklamy wyłączone na stronie', [], '');
  await ustaw(`(u) => { u.wylaczoneStrony['${STRONA}'] = ['linki']; }`, (s) => !s.a.includes(STRONA) && s.b.includes(STRONA));
  await sprawdz('linki wyłączone na stronie', ['pagead2.googlesyndication.com'], '?utm_source=a');
  await ustaw(`(u) => { u.wylaczoneStrony['${STRONA}'] = ['*']; }`, (s) => s.a.includes(STRONA) && s.b.includes(STRONA));
  await sprawdz('strona wyłączona', [], '?utm_source=a');
  await reset();
  await ustaw('(u) => { u.moduly.reklamy = false; }', (s) => JSON.stringify(s.zestawy) === '["linki"]');
  await sprawdz('moduł reklam wyłączony', [], '');
  await ustaw('(u) => { u.moduly.reklamy = true; u.moduly.linki = false; }', (s) => JSON.stringify(s.zestawy) === '["reklamy","sledzenie"]');
  await sprawdz('moduł linków wyłączony', ['pagead2.googlesyndication.com'], '?utm_source=a');
  await ustaw('(u) => { u.wlaczone = false; }', (s) => s.zestawy.length === 0);
  await sprawdz('całość wyłączona', [], '?utm_source=a');
  await reset();
});

// ---------- cookies ----------

const czekajNaWynik = (karta, ms = 12000) => karta.czekaj('window.__wynik', ms, 'wynik zgody');

await test('cookies: okno znanego dostawcy (OneTrust) jest odrzucane, a wynik trafia do dziennika i statystyk', async () => {
  await reset();
  const karta = await chrome.otworz(adres(STRONA, 'cookies-onetrust.html'));
  rowne(await czekajNaWynik(karta), 'odrzucono', 'wynik zgody');
  await pauza(600);
  const rekord = await dziennik(karta);
  potwierdz(rekord?.zdarzenia.some((z) => z.modul === 'cookies' && z.rodzaj === 'odrzucono'), `dziennik ma odrzucenie: ${JSON.stringify(rekord)}`);
  potwierdz((await statystyki()).cookiesOdrzucone >= 1, 'statystyka odrzuconych zgód wzrosła');
  const idStrony = await idKarty(adres(STRONA, 'cookies-onetrust.html'));
  // Przy włączonym liczniku działań Chrome zwraca w getBadgeText znacznik, który sam zamienia na liczbę (zablokowane żądania
  // plus działania dopisywane przez tło); samej liczby z poziomu API nie widać.
  rowne(await centrala.ew(`chrome.action.getBadgeText({ tabId: ${idStrony} })`), '<<declarativeNetRequestActionCount>>', 'licznik działań na ikonie');
  rowne(await centrala.ew(`chrome.declarativeNetRequest.setExtensionActionOptions({ tabUpdate: { tabId: ${idStrony}, increment: 1 } }).then(() => 'ok')`), 'ok', 'dopisanie działania do licznika');
  rowne(karta.wyjatki, [], 'wyjątki w karcie');
  await karta.zamknij();
});

await test('cookies: baner po zakończeniu początkowego odpytywania', async () => {
  await reset();
  const karta = await chrome.otworz(adres(STRONA, 'czyste.html'));
  await pauza(31000);
  await karta.ew(`document.body.insertAdjacentHTML('beforeend', '<div id="onetrust-consent-sdk">Cookies <button id="onetrust-reject-all-handler">Odrzuć wszystkie</button></div>');
    document.querySelector('#onetrust-reject-all-handler').onclick = () => { window.__wynik = 'odrzucono'; }; true`);
  rowne(await czekajNaWynik(karta), 'odrzucono', 'późny baner');
  await karta.zamknij();
});

await test('cookies: zwykły baner z tekstem jest odrzucany', async () => {
  const karta = await chrome.otworz(adres(STRONA, 'cookies-tekst.html'));
  rowne(await czekajNaWynik(karta), 'odrzucono', 'wynik zgody');
  await karta.zamknij();
});

await test('cookies: bez przycisku odmowy opcje są odznaczane i zapisywane (niezbędnych nie ruszamy)', async () => {
  const karta = await chrome.otworz(adres(STRONA, 'cookies-ustawienia.html'));
  rowne(await czekajNaWynik(karta), { analityczne: false, marketingowe: false }, 'zapisane opcje');
  await karta.zamknij();
});

await test('cookies: baner bez możliwości odmowy jest chowany, a nie klikany', async () => {
  const karta = await chrome.otworz(adres(STRONA, 'cookies-bez-odmowy.html'));
  await karta.czekaj(`getComputedStyle(document.getElementById('komunikat-cookie')).display === 'none'`, 15000, 'schowanie banera');
  rowne(await karta.ew('window.__klikniecia'), 0, 'liczba kliknięć „OK, rozumiem"');
  const rekord = await dziennik(karta);
  potwierdz(rekord?.zdarzenia.some((z) => z.rodzaj === 'ukryto'), 'dziennik ma schowanie banera');
  await karta.zamknij();
});

await test('cookies: „zaakceptuj albo zapłać", zwykłe przyciski „Odrzuć zmiany" i strony wyjątków zostają nietknięte', async () => {
  await reset();
  const platna = await chrome.otworz(adres(STRONA, 'cookies-platne.html'));
  const zmiany = await chrome.otworz(adres(STRONA, 'cookies-nie-zgoda.html'));
  const bank = await chrome.otworz(adres('www.mbank.pl', 'cookies-onetrust.html', true));
  await ustaw(`(u) => { u.wylaczoneStrony['wylaczona.test'] = ['cookies']; }`);
  const wylaczona = await chrome.otworz(adres('wylaczona.test', 'cookies-onetrust.html'));
  await pauza(7000);
  rowne(await platna.ew('window.__klikniecia'), [], 'kliknięcia na ścianie płatnej');
  potwierdz(await platna.ew(`getComputedStyle(document.getElementById('sciana-zgod')).display !== 'none'`), 'ściana płatna nadal widoczna');
  rowne(await zmiany.ew('window.__klikniecia'), 0, 'kliknięcia na zwykłej stronie');
  rowne(await bank.ew('window.__wynik'), null, 'strona banku');
  rowne(await wylaczona.ew('window.__wynik'), null, 'strona z wyłączonym modułem cookies');
  await Promise.all([platna, zmiany, bank, wylaczona].map((k) => k.zamknij()));
  await reset();
});

await test('cookies: wyłączenie modułu zatrzymuje działanie', async () => {
  await ustaw('(u) => { u.moduly.cookies = false; }');
  const karta = await chrome.otworz(adres(STRONA, 'cookies-onetrust.html'));
  await pauza(4000);
  rowne(await karta.ew('window.__wynik'), null, 'wynik przy wyłączonym module');
  await karta.zamknij();
  await reset();
});

// ---------- kosmetyka ----------

const widocznosc = (karta, selektor) => karta.ew(`getComputedStyle(document.querySelector(${JSON.stringify(selektor)})).display !== 'none'`);

await test('kosmetyka: reklamy i uciążliwe elementy są chowane, czaty domyślnie nie, treść zostaje; zmiany działają od razu', async () => {
  await reset();
  const karta = await chrome.otworz(adres(STRONA, 'kosmetyka.html'));
  await karta.czekaj(`getComputedStyle(document.getElementById('reklama-adsense')).display === 'none'`, 8000, 'schowanie reklamy');
  for (const s of ['#div-gpt-ad-1234', '#credential_picker_container', '#onesignal-slidedown-container', '.smartbanner']) potwierdz(!(await widocznosc(karta, s)), `schowane: ${s}`);
  for (const s of ['#tresc', '#intercom-container']) potwierdz(await widocznosc(karta, s), `widoczne: ${s}`);
  await pauza(1800);
  const rekord = await dziennik(karta);
  potwierdz(rekord?.zdarzenia.some((z) => z.modul === 'reklamy' && z.rodzaj === 'ukryto' && z.liczba >= 2), `dziennik ma schowane reklamy: ${JSON.stringify(rekord)}`);
  potwierdz(rekord?.zdarzenia.some((z) => z.modul === 'uciazliwosci' && z.rodzaj === 'ukryto'), 'dziennik ma schowane uciążliwości');

  await ustaw('(u) => { u.uciazliwosci.czaty = true; }');
  await karta.czekaj(`getComputedStyle(document.getElementById('intercom-container')).display === 'none'`, 4000, 'schowanie czatu po włączeniu');
  await ustaw(`(u) => { u.wylaczoneStrony['${STRONA}'] = ['reklamy']; }`);
  await karta.czekaj(`getComputedStyle(document.getElementById('reklama-adsense')).display !== 'none'`, 4000, 'przywrócenie reklamy po wyłączeniu modułu na stronie');
  potwierdz(!(await widocznosc(karta, '.smartbanner')), 'uciążliwości nadal schowane');
  await ustaw('(u) => { u.moduly.uciazliwosci = false; }');
  await karta.czekaj(`getComputedStyle(document.querySelector('.smartbanner')).display !== 'none'`, 4000, 'przywrócenie uciążliwości po wyłączeniu modułu');
  await karta.zamknij();
  await reset();
});

await test('kosmetyka: okno z newsletterem, które wyskoczyło samo, jest chowane razem z tłem, a przewijanie wraca', async () => {
  const karta = await chrome.otworz(adres(STRONA, 'newsletter.html'));
  await karta.czekaj(`getComputedStyle(document.getElementById('okno-promocji')).display === 'none'`, 10000, 'schowanie okna z newsletterem');
  potwierdz(!(await widocznosc(karta, '#tlo-okna')), 'tło okna schowane');
  await karta.czekaj(`getComputedStyle(document.documentElement).overflowY !== 'hidden'`, 5000, 'zwolnienie przewijania');
  potwierdz(await widocznosc(karta, '#tresc'), 'treść zostaje');
  await karta.zamknij();
});

await test('kosmetyka: logowanie (pole hasła), okno po kliknięciu użytkownika i wyłączona kategoria zostają', async () => {
  const logowanie = await chrome.otworz(adres(STRONA, 'newsletter.html#haslo'));
  const poKliknieciu = await chrome.otworz(adres(STRONA, 'newsletter.html#opoznienie=2500'));
  await pauza(300);
  await poKliknieciu.kliknij(50, 50);   // zdarzenia wejścia z CDP liczą się jako aktywność użytkownika
  await ustaw('(u) => { u.uciazliwosci.nakladki = false; }');
  const wylaczona = await chrome.otworz(adres(STRONA, 'newsletter.html'));
  await pauza(6000);
  potwierdz(await widocznosc(logowanie, '#okno-promocji'), 'okno logowania zostaje');
  potwierdz(await widocznosc(poKliknieciu, '#okno-promocji'), 'okno po kliknięciu użytkownika zostaje');
  potwierdz(await widocznosc(wylaczona, '#okno-promocji'), 'okno przy wyłączonej kategorii zostaje');
  await Promise.all([logowanie, poKliknieciu, wylaczona].map((k) => k.zamknij()));
  await reset();
});

// ---------- YouTube ----------

await test('wideo: reklama wyciszana i przywracana; własne wyciszenie użytkownika zostaje; przyspieszanie jest opcją', async () => {
  await reset();
  const karta = await chrome.otworz(adres('www.youtube.com', 'youtube.html', true));
  await karta.ew('__reklama(true)');
  await karta.czekaj(`document.getElementById('film').muted === true`, 4000, 'wyciszenie reklamy');
  rowne(await karta.ew(`document.getElementById('film').playbackRate`), 1, 'tempo bez opcji przyspieszania');
  const rekord = await dziennik(karta);
  potwierdz(rekord?.zdarzenia.some((z) => z.modul === 'wideo' && z.rodzaj === 'wyciszono'), 'dziennik ma wyciszenie');
  await karta.ew('__reklama(false)');
  await karta.czekaj(`document.getElementById('film').muted === false`, 4000, 'przywrócenie dźwięku');

  await karta.ew(`document.getElementById('film').muted = true; __reklama(true)`);
  await pauza(700);
  await karta.ew('__reklama(false)');
  await pauza(700);
  potwierdz(await karta.ew(`document.getElementById('film').muted === true`), 'dźwięk wyciszony przez użytkownika zostaje wyciszony');
  await karta.ew(`document.getElementById('film').muted = false`);

  await ustaw('(u) => { u.wideo.przyspieszaj = true; }');
  await karta.ew('__reklama(true)');
  await karta.czekaj(`document.getElementById('film').playbackRate === 16`, 4000, 'przyspieszenie reklamy');
  await karta.ew('__reklama(false)');
  await karta.czekaj(`document.getElementById('film').playbackRate === 1`, 4000, 'powrót do zwykłego tempa');

  await ustaw('(u) => { u.moduly.wideo = false; }');
  await pauza(400);
  await karta.ew('__reklama(true)');
  await pauza(900);
  potwierdz(await karta.ew(`document.getElementById('film').muted === false`), 'wyłączony moduł niczego nie wycisza');
  await karta.zamknij();
  await reset();
});

// ---------- wybór elementu ----------

await test('wybór elementu: kliknięty element jest chowany i zapamiętany, wybór można usunąć', async () => {
  await reset();
  const karta = await chrome.otworz(adres(STRONA, 'wybor.html'));
  const id = await idKarty(adres(STRONA, 'wybor.html'));
  await centrala.ew(`chrome.scripting.executeScript({ target: { tabId: ${id} }, files: ['wspolne.js', 'tresc/wybor-elementu.js'] }).then(() => true)`);
  await karta.czekaj(`[...document.documentElement.children].some((e) => e.style.zIndex === '2147483647')`, 4000, 'okno wyboru');
  const { x, y } = await karta.ew(`(() => { const r = document.getElementById('cel').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await karta.mysz('mouseMoved', x, y);
  await pauza(200);
  await karta.kliknij(x, y);
  await karta.czekaj(`getComputedStyle(document.getElementById('cel')).display === 'none'`, 4000, 'schowanie wybranego elementu');
  potwierdz(await widocznosc(karta, '#zostaje'), 'sąsiedni akapit zostaje');
  const ust = await ustawieniaZapisane();
  rowne(ust.ukryteElementy[STRONA], ['#cel'], 'zapisany selektor');
  await ustaw(`(u) => { delete u.ukryteElementy['${STRONA}']; }`);
  await karta.czekaj(`getComputedStyle(document.getElementById('cel')).display !== 'none'`, 4000, 'przywrócenie elementu');
  await karta.zamknij();
  await reset();
});

await test('wybór elementu: Esc anuluje, a niepoprawny selektor z importu nie psuje arkusza stylów', async () => {
  const karta = await chrome.otworz(adres(STRONA, 'wybor.html'));
  const id = await idKarty(adres(STRONA, 'wybor.html'));
  await centrala.ew(`chrome.scripting.executeScript({ target: { tabId: ${id} }, files: ['wspolne.js', 'tresc/wybor-elementu.js'] }).then(() => true)`);
  await karta.czekaj(`[...document.documentElement.children].some((e) => e.style.zIndex === '2147483647')`, 4000, 'okno wyboru');
  await karta.wyslij('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await karta.czekaj(`![...document.documentElement.children].some((e) => e.style.zIndex === '2147483647')`, 4000, 'zamknięcie okna wyboru');
  await ustaw(`(u) => { u.ukryteElementy['${STRONA}'] = ['a{color:red}b', '#cel']; }`);
  await karta.czekaj(`getComputedStyle(document.getElementById('cel')).display === 'none'`, 4000, 'schowanie poprawnego selektora');
  await karta.zamknij();
  await reset();
});

// ---------- panel i ustawienia ----------

await test('panel: pokazuje stronę, dziennik i przełączniki; wyłączniki zapisują ustawienia', async () => {
  await reset();
  const strona = await chrome.otworz(adres(STRONA, 'cookies-onetrust.html'));
  await czekajNaWynik(strona);
  await pauza(700);
  const id = await idKarty(adres(STRONA, 'cookies-onetrust.html'));
  const panel = await chrome.otworz(`chrome-extension://${IDROZ}/panel/panel.html?karta=${id}`);
  await panel.czekaj(`document.getElementById('strona').textContent === '${STRONA}'`, 5000, 'nazwa strony w panelu');
  await panel.czekaj(`document.querySelectorAll('#dziennik li').length > 0`, 5000, 'dziennik w panelu');
  potwierdz(await panel.ew(`document.getElementById('dziennik').textContent.includes(CS.t('z_cookies_odrzucono', '').split('(')[0].trim())`), 'wpis odmowy w języku panelu');
  potwierdz(await panel.ew(`document.getElementById('naStronie').checked && document.getElementById('wlaczone').checked`), 'przełączniki włączone');
  rowne(await panel.ew(`document.querySelectorAll('#moduly-strony input').length`), 5, 'liczba modułów w „Coś nie działa"');

  await panel.ew(`document.getElementById('przyciskProblem').click()`);
  potwierdz(await panel.ew(`!document.getElementById('problem').hidden`), 'panel „Coś nie działa" się rozwija');
  await panel.ew(`document.querySelectorAll('#moduly-strony input')[1].click()`);   // reklamy
  await czekajNaStan((s) => s.a.includes(STRONA), 'reguła bez blokowania dla strony');
  rowne((await ustawieniaZapisane()).wylaczoneStrony[STRONA], ['reklamy'], 'moduł wyłączony tylko na stronie');

  await panel.ew(`document.getElementById('naStronie').click()`);
  await panel.czekaj(`document.getElementById('status').textContent === CS.t('p_status_strona_wylaczona')`, 4000, 'status po wyłączeniu na stronie');
  rowne((await ustawieniaZapisane()).wylaczoneStrony[STRONA], ['*'], 'strona wyłączona w całości');
  await panel.ew(`document.getElementById('naStronie').click()`);
  await panel.czekaj(`document.getElementById('naStronie').checked`, 4000, 'włączenie strony z powrotem');
  rowne((await ustawieniaZapisane()).wylaczoneStrony[STRONA], undefined, 'ustawienie strony usunięte');

  await panel.ew(`document.getElementById('wlaczone').click()`);
  await panel.czekaj(`document.getElementById('status').textContent === CS.t('p_status_wylaczone')`, 4000, 'status po wyłączeniu całości');
  potwierdz(await panel.ew(`document.getElementById('wiersz-strony').hidden && document.getElementById('przyciskUkryj').disabled`), 'przyciski nieaktywne przy wyłączonym rozszerzeniu');
  rowne(panel.wyjatki, [], 'wyjątki w panelu');
  await Promise.all([strona.zamknij(), panel.zamknij()]);
  await reset();
});

await test('panel: strona banku pokazuje komunikat o ochronie, a strona przeglądarki o braku działania', async () => {
  const bank = await chrome.otworz(adres('www.mbank.pl', 'czyste.html', true));
  const id = await idKarty(adres('www.mbank.pl', 'czyste.html', true));
  const panel = await chrome.otworz(`chrome-extension://${IDROZ}/panel/panel.html?karta=${id}`);
  await panel.czekaj(`document.getElementById('status').textContent === CS.t('p_status_chroniona')`, 5000, 'komunikat o ochronie');
  potwierdz(await panel.ew(`document.getElementById('wiersz-strony').hidden && document.getElementById('przyciskUkryj').disabled`), 'przełącznik strony ukryty, wybór elementu wyłączony');
  await panel.zamknij();
  const nowa = await chrome.otworz('about:blank');
  const idNowej = await centrala.ew(`chrome.tabs.query({ url: 'about:blank' }).then((t) => t[0]?.id ?? null)`);
  if (idNowej !== null) {
    const panel2 = await chrome.otworz(`chrome-extension://${IDROZ}/panel/panel.html?karta=${idNowej}`);
    await panel2.czekaj(`document.getElementById('status').textContent === CS.t('p_status_brak_strony')`, 5000, 'komunikat dla stron przeglądarki');
    await panel2.zamknij();
  }
  await Promise.all([bank.zamknij(), nowa.zamknij()]);
});

await test('ustawienia: poziomy, wyjątki, ukryte elementy, import, statystyki i przywracanie domyślnych', async () => {
  await reset();
  const o = await chrome.otworz(`chrome-extension://${IDROZ}/ustawienia/ustawienia.html`);
  await o.czekaj(`document.querySelector('.poziom[data-poziom="standard"]').getAttribute('aria-pressed') === 'true'`, 5000, 'domyślny poziom Standard');
  await o.ew(`document.querySelector('.poziom[data-poziom="lekki"]').click()`);
  await o.czekaj(`document.querySelector('.poziom[data-poziom="lekki"]').getAttribute('aria-pressed') === 'true'`, 5000, 'poziom Lekki');
  rowne((await ustawieniaZapisane()).moduly.reklamy, false, 'poziom Lekki wyłącza reklamy');
  await czekajNaStan((s) => JSON.stringify(s.zestawy) === '["linki"]', 'zestawy dla poziomu Lekki');
  await o.ew(`document.querySelector('.poziom[data-poziom="scisly"]').click()`);
  await o.czekaj(`document.getElementById('k-czaty').checked && document.getElementById('wideo-przyspieszaj').checked`, 5000, 'poziom Ścisły w przełącznikach');

  // własne wyjątki
  await o.ew(`document.getElementById('nowy-wyjatek').value = 'nie domena'; document.getElementById('forma-wyjatek').requestSubmit()`);
  await o.czekaj(`document.getElementById('wyjatek-blad').textContent.length > 0`, 3000, 'komunikat o błędnej domenie');
  await o.ew(`document.getElementById('nowy-wyjatek').value = 'https://www.MojBank.pl/logowanie'; document.getElementById('forma-wyjatek').requestSubmit()`);
  await czekajNaStan((s) => s.a.includes('mojbank.pl'), 'własny wyjątek w regułach');
  rowne((await ustawieniaZapisane()).wyjatkiWlasne, ['mojbank.pl'], 'zapisany wyjątek');
  await o.czekaj(`document.getElementById('lista-wyjatkow').textContent.includes('mojbank.pl')`, 3000, 'wyjątek na liście');
  await o.ew(`document.querySelector('#lista-wyjatkow button').click()`);
  await czekajNaStan((s) => !s.a.includes('mojbank.pl'), 'usunięcie wyjątku z reguł');

  // import: znane pola przechodzą, śmieci i niepoprawne domeny odpadają
  const plik = path.join(ROBOCZY, 'import.json');
  writeFileSync(plik, JSON.stringify({ wlaczone: true, moduly: { reklamy: true, cookies: false, obce: true }, wyjatkiWlasne: ['dobry.pl', 'zly wpis', 5],
    ukryteElementy: { 'strona.test': ['#cel', 12], 'zla domena': ['x'] }, cos: 'obcego' }));
  const { root } = await o.wyslij('DOM.getDocument');
  const { nodeId } = await o.wyslij('DOM.querySelector', { nodeId: root.nodeId, selector: '#plik' });
  await o.wyslij('DOM.setFileInputFiles', { files: [plik], nodeId });
  await o.czekaj(`document.getElementById('komunikat').textContent === CS.t('o_import_ok')`, 5000, 'komunikat po imporcie');
  const po = await ustawieniaZapisane();
  rowne(po.wyjatkiWlasne, ['dobry.pl'], 'wyjątki po imporcie');
  rowne(po.ukryteElementy, { 'strona.test': ['#cel'] }, 'ukryte elementy po imporcie');
  rowne([po.moduly.cookies, po.moduly.reklamy, 'obce' in po.moduly], [false, true, false], 'moduły po imporcie');

  // statystyki i przywracanie
  await centrala.ew(`chrome.storage.local.set({ statystyki: { cookiesOdrzucone: 7 } }).then(() => true)`);
  await o.czekaj(`document.getElementById('statystyki').textContent.includes('7')`, 3000, 'statystyki na stronie');
  await o.ew(`document.getElementById('zeruj-statystyki').click()`);
  await o.czekaj(`!document.getElementById('statystyki').textContent.includes('7')`, 3000, 'wyzerowanie statystyk');
  await o.ew(`document.getElementById('reset').click()`);
  potwierdz(await o.ew(`document.getElementById('reset').textContent === CS.t('o_reset_pewny')`), 'pierwsze kliknięcie prosi o potwierdzenie');
  await o.ew(`document.getElementById('reset').click()`);
  await o.czekaj(`document.querySelector('.poziom[data-poziom="standard"]').getAttribute('aria-pressed') === 'true'`, 5000, 'powrót do ustawień domyślnych');
  rowne(o.wyjatki, [], 'wyjątki na stronie ustawień');
  await o.zamknij();
  await reset();
});

// ---------- podsumowanie ----------

const bledne = wyniki.filter((w) => !w.ok);
console.log(`\nZaliczone ${wyniki.length - bledne.length} z ${wyniki.length} testów.${bledne.length ? ` NIEZALICZONE: ${bledne.map((b) => b.nazwa).join('; ')}` : ''}`);
await chrome.zamknij();
serwer.zamknij();
rmSync(ROBOCZY, { recursive: true, force: true });
process.exit(bledne.length ? 1 : 0);
