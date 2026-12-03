// Tło rozszerzenia: reguły sieciowe zależne od ustawień, dziennik zdarzeń każdej karty, licznik na ikonie
// i (tylko na życzenie, po przyznaniu uprawnienia) klikanie „Pomiń" na YouTube.
importScripts('wspolne.js');

const ZESTAWY = ['reklamy', 'sledzenie', 'linki'];
const MAKS_ZDARZEN = 30;
// Domen YouTube nie blokujemy sieciowo: jego reklamami zajmuje się moduł wideo, a zablokowane żądania uruchamiają wykrywanie blokerów.
const BEZ_BLOKOWANIA = ['youtube.com', 'youtube-nocookie.com'];
const klucz = (tabId) => `karta-${tabId}`;

// Wszystko, co zapisuje stan kart i statystyki, idzie jedną kolejką, żeby równoległe wiadomości z ramek się nie nadpisywały.
let kolejka = Promise.resolve();
const wKolejce = (zadanie) => { kolejka = kolejka.then(zadanie).catch((e) => console.warn('[Czyste Strony]', e)); };

// ---------- reguły sieciowe ----------

let synchronizacja = Promise.resolve();
const synchronizuj = () => {
  synchronizacja = synchronizacja.then(zsynchronizujReguly).catch((e) => console.warn('[Czyste Strony] reguły:', e));
};

async function zsynchronizujReguly() {
  const ust = await CS.wczytaj();
  const wlaczone = new Set();
  if (ust.wlaczone && ust.moduly.reklamy) wlaczone.add('reklamy').add('sledzenie');
  if (ust.wlaczone && ust.moduly.linki) wlaczone.add('linki');
  await chrome.declarativeNetRequest.updateEnabledRulesets({
    enableRulesetIds: ZESTAWY.filter((z) => wlaczone.has(z)),
    disableRulesetIds: ZESTAWY.filter((z) => !wlaczone.has(z)),
  });

  // Strony, na których blokowanie (reguła 1) albo oczyszczanie linków (reguła 2) ma nie działać: wyjątki, strony z wyłączonym
  // modułem oraz YouTube. Reguły „allow" mają wyższy priorytet niż blokady (1) i przekierowania (200) z plików reguł.
  const bezBlokowania = new Set(BEZ_BLOKOWANIA);
  const bezPrzekierowan = new Set();
  for (const host of [...(ust.chronBankiIUrzedy ? CS.CHRONIONE : []), ...ust.wyjatkiWlasne]) {
    bezBlokowania.add(host);
    bezPrzekierowan.add(host);
  }
  for (const [host, moduly] of Object.entries(ust.wylaczoneStrony)) {
    if (moduly.includes('*') || moduly.includes('reklamy')) bezBlokowania.add(host);
    if (moduly.includes('*') || moduly.includes('linki')) bezPrzekierowan.add(host);
  }
  const reguly = [];
  const a = [...bezBlokowania].filter(CS.czyDomena);
  const b = [...bezPrzekierowan].filter(CS.czyDomena);
  if (a.length) reguly.push({ id: 1, priority: 100, action: { type: 'allowAllRequests' }, condition: { requestDomains: a, resourceTypes: ['main_frame', 'sub_frame'] } });
  if (b.length) reguly.push({ id: 2, priority: 300, action: { type: 'allow' }, condition: { requestDomains: b, resourceTypes: ['main_frame', 'sub_frame'] } });
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [1, 2], addRules: reguly });
}

async function przygotuj() {
  // Licznik na ikonie: Chrome sam liczy zablokowane żądania na karcie, a my dopisujemy do niego własne działania (zob. zdarzenie()).
  await chrome.declarativeNetRequest.setExtensionActionOptions({ displayActionCountAsBadgeText: true });
  chrome.action.setBadgeBackgroundColor({ color: '#0f766e' });
  synchronizuj();
}

chrome.runtime.onInstalled.addListener(przygotuj);
chrome.runtime.onStartup.addListener(przygotuj);
chrome.storage.onChanged.addListener((zmiany, obszar) => {
  if (obszar === 'local' && zmiany.ustawienia) synchronizuj();
});

// ---------- dziennik zdarzeń karty ----------

chrome.runtime.onMessage.addListener((wiadomosc, nadawca) => {
  const tabId = nadawca.tab?.id;
  if (!wiadomosc || tabId === undefined) return;   // interesują nas tylko wiadomości ze stron
  if (wiadomosc.typ === 'strona') wKolejce(() => nowaStrona(tabId, wiadomosc));
  else if (wiadomosc.typ === 'zdarzenie') wKolejce(() => zdarzenie(tabId, wiadomosc));
  else if (wiadomosc.typ === 'pomin') kliknijPomin(tabId).catch(() => {});
});

chrome.tabs.onRemoved.addListener((tabId) => wKolejce(() => chrome.storage.session.remove(klucz(tabId))));

// Nowa strona w karcie: stare zdarzenia już jej nie dotyczą.
async function nowaStrona(tabId, wiadomosc) {
  await chrome.storage.session.set({ [klucz(tabId)]: { host: wiadomosc.host || null, od: Date.now(), zdarzenia: [] } });
}

async function zdarzenie(tabId, wiadomosc) {
  const k = klucz(tabId);
  const liczba = Math.max(1, Math.floor(Number(wiadomosc.liczba) || 1));
  const rekord = (await chrome.storage.session.get(k))[k] || { host: null, od: Date.now(), zdarzenia: [] };
  const opis = String(wiadomosc.opis || '').slice(0, 200);
  const ostatnie = rekord.zdarzenia[rekord.zdarzenia.length - 1];
  if (ostatnie && ostatnie.modul === wiadomosc.modul && ostatnie.rodzaj === wiadomosc.rodzaj && ostatnie.opis === opis) {
    ostatnie.liczba += liczba;
  } else {
    rekord.zdarzenia.push({ modul: String(wiadomosc.modul), rodzaj: String(wiadomosc.rodzaj), opis, liczba });
    if (rekord.zdarzenia.length > MAKS_ZDARZEN) rekord.zdarzenia.shift();
  }
  await chrome.storage.session.set({ [k]: rekord });
  await dopiszStatystyki(wiadomosc, liczba);
  await chrome.declarativeNetRequest.setExtensionActionOptions({ tabUpdate: { tabId, increment: liczba } }).catch(() => {});
}

const POLA_STATYSTYK = {
  'cookies:odrzucono': 'cookiesOdrzucone',
  'cookies:zapisano': 'cookiesOdrzucone',
  'cookies:ukryto': 'cookiesUkryte',
  'wideo:wyciszono': 'reklamyWideo',
  'wideo:przyspieszono': 'reklamyWideo',
  'reklamy:ukryto': 'elementy',
  'uciazliwosci:ukryto': 'elementy',
};

async function dopiszStatystyki(wiadomosc, liczba) {
  const pole = POLA_STATYSTYK[`${wiadomosc.modul}:${wiadomosc.rodzaj}`];
  if (!pole) return;
  const statystyki = await CS.wczytajStatystyki();
  statystyki[pole] += liczba;
  await chrome.storage.local.set({ statystyki });
}

// ---------- klikanie „Pomiń" na YouTube (opcja wymagająca uprawnienia „debugger") ----------

// YouTube ignoruje kliknięcia wywołane ze skryptu (sprawdza event.isTrusted), więc klikamy prawdziwym kliknięciem myszy
// przez chrome.debugger. Chrome na chwilę pokazuje wtedy pasek „debugowanie"; dlatego uprawnienie jest opcjonalne
// i rozszerzenie prosi o nie dopiero po włączeniu tej opcji w ustawieniach.
const ZNAJDZ_PRZYCISK = `(() => {
  const el = [...document.querySelectorAll('.ytp-skip-ad-button,.ytp-ad-skip-button,.ytp-ad-skip-button-modern')]
    .find(e => e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`;

const trwa = new Set();   // karty, w których właśnie klikamy

async function kliknijPomin(tabId) {
  if (trwa.has(tabId) || typeof chrome.debugger?.attach !== 'function') return;
  const ust = await CS.wczytaj();
  if (!ust.wlaczone || !ust.moduly.wideo || !ust.wideo.klikajPomin) return;
  trwa.add(tabId);
  const cel = { tabId };
  try {
    await chrome.debugger.attach(cel, '1.3');
    try {
      // Pasek „debugowanie" przesuwa stronę, więc pozycję przycisku liczymy dopiero po jego pojawieniu się.
      await new Promise((r) => setTimeout(r, 300));
      const { result } = await chrome.debugger.sendCommand(cel, 'Runtime.evaluate', { expression: ZNAJDZ_PRZYCISK, returnByValue: true });
      const punkt = result?.value;
      if (!punkt) return;
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await chrome.debugger.sendCommand(cel, 'Input.dispatchMouseEvent', {
          type, x: punkt.x, y: punkt.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1,
        });
      }
    } finally {
      await chrome.debugger.detach(cel).catch(() => {});
    }
  } finally {
    trwa.delete(tabId);
  }
}
