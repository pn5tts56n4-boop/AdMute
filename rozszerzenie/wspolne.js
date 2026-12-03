// Wspólny kod rozszerzenia: ustawienia, rozpoznawanie stron, teksty. Wczytywany jako zwykły skrypt
// (skrypty stron, panel, ustawienia) albo przez importScripts (tło), więc bez import/export.
// `??=` pilnuje, żeby przy wielokrotnym wczytaniu w tej samej ramce nic się nie zdublowało.
globalThis.CS ??= (function () {
  const MODULY = ['cookies', 'reklamy', 'linki', 'wideo', 'uciazliwosci'];
  const KATEGORIE = ['nakladki', 'logowanieGoogle', 'powiadomienia', 'aplikacje', 'czaty'];

  // Adresy do uzupełnienia przed publikacją; puste pole chowa odpowiedni przycisk.
  const LINKI = { repozytorium: '', zgloszenia: '', wsparcie: '', strona: '' };

  // Banki, płatności i urzędy: domyślnie rozszerzenie niczego tu nie zmienia (ryzyko zepsucia logowania lub płatności).
  const CHRONIONE = [
    'gov.pl', 'zus.pl', 'gov.uk', 'gouv.fr', 'europa.eu',
    'pkobp.pl', 'ipko.pl', 'ipko.com', 'mbank.pl', 'ing.pl', 'pekao.com.pl', 'pekao24.pl', 'santander.pl', 'bnpparibas.pl',
    'bgzbnpparibas.pl', 'millenniumbank.pl', 'bankmillennium.pl', 'aliorbank.pl', 'credit-agricole.pl', 'velobank.pl',
    'citihandlowy.pl', 'bankpocztowy.pl', 'nestbank.pl', 'bankbps.pl', 'toyotabank.pl', 'plusbank.pl', 'inteligo.pl',
    'revolut.com', 'wise.com', 'n26.com',
    'paypal.com', 'przelewy24.pl', 'payu.pl', 'payu.com', 'blik.com', 'tpay.com', 'paynow.pl', 'dotpay.pl', 'autopay.pl',
    'stripe.com', 'adyen.com', 'checkout.com', 'klarna.com',
  ];

  const DOMYSLNE = {
    wlaczone: true,
    moduly: { cookies: true, reklamy: true, linki: true, wideo: true, uciazliwosci: true },
    uciazliwosci: { nakladki: true, logowanieGoogle: true, powiadomienia: true, aplikacje: true, czaty: false },
    // klikajPomin wymaga dodatkowego uprawnienia „debugger", o które rozszerzenie prosi dopiero po włączeniu tej opcji.
    wideo: { wyciszaj: true, przyspieszaj: false, klikajPomin: false },
    chronBankiIUrzedy: true,
    wylaczoneStrony: {},   // host -> ['*'] albo lista modułów wyłączonych tylko tam
    wyjatkiWlasne: [],     // hosty, na których rozszerzenie nic nie robi
    ukryteElementy: {},    // host -> lista selektorów CSS elementów wybranych przez użytkownika
  };

  // Gotowe zestawy ustawień z okna ustawień.
  const POZIOMY = {
    lekki: {
      moduly: { cookies: true, reklamy: false, linki: true, wideo: true, uciazliwosci: true },
      uciazliwosci: { nakladki: true, logowanieGoogle: true, powiadomienia: true, aplikacje: true, czaty: false },
      wideo: { wyciszaj: true, przyspieszaj: false },
    },
    standard: {
      moduly: { cookies: true, reklamy: true, linki: true, wideo: true, uciazliwosci: true },
      uciazliwosci: { nakladki: true, logowanieGoogle: true, powiadomienia: true, aplikacje: true, czaty: false },
      wideo: { wyciszaj: true, przyspieszaj: false },
    },
    scisly: {
      moduly: { cookies: true, reklamy: true, linki: true, wideo: true, uciazliwosci: true },
      uciazliwosci: { nakladki: true, logowanieGoogle: true, powiadomienia: true, aplikacje: true, czaty: true },
      wideo: { wyciszaj: true, przyspieszaj: true },
    },
  };

  const jestObiektem = (x) => x && typeof x === 'object' && !Array.isArray(x);

  // Dopisuje do ustawień domyślnych to, co zapisał użytkownik. Sekcje o znanych kluczami (moduly, wideo...) scalamy
  // klucz po kluczu, a mapy (wylaczoneStrony...) i tablice bierzemy w całości, byle były tego samego rodzaju co domyślne.
  function scal(domyslne, zapisane) {
    const wynik = {};
    for (const [klucz, d] of Object.entries(domyslne)) {
      const z = zapisane?.[klucz];
      if (z === undefined) wynik[klucz] = structuredClone(d);
      else if (jestObiektem(d) && Object.keys(d).length) wynik[klucz] = jestObiektem(z) ? scal(d, z) : structuredClone(d);
      else wynik[klucz] = typeof z === typeof d && Array.isArray(z) === Array.isArray(d) ? structuredClone(z) : structuredClone(d);
    }
    return wynik;
  }

  async function wczytaj() {
    try {
      const { ustawienia } = await chrome.storage.local.get('ustawienia');
      return scal(DOMYSLNE, ustawienia || {});
    } catch (e) {
      return scal(DOMYSLNE, {});
    }
  }

  // `zmiana` to funkcja modyfikująca kopię ustawień albo obiekt dopisywany na wierzch.
  async function zapisz(zmiana) {
    const ust = await wczytaj();
    if (typeof zmiana === 'function') zmiana(ust);
    else Object.assign(ust, zmiana);
    await chrome.storage.local.set({ ustawienia: ust });
    return ust;
  }

  async function wczytajStatystyki() {
    const { statystyki } = await chrome.storage.local.get('statystyki');
    return { cookiesOdrzucone: 0, cookiesUkryte: 0, reklamyWideo: 0, elementy: 0, ...statystyki };
  }

  const normalizujHost = (h) => String(h || '').trim().toLowerCase().replace(/^www\./, '').replace(/\.$/, '');

  function hostZAdresu(adres) {
    try {
      const u = new URL(adres);
      return /^https?:$/.test(u.protocol) ? normalizujHost(u.hostname) : null;
    } catch (e) {
      return null;
    }
  }

  // W ramce (np. okno zgody w iframe) liczy się adres strony głównej, nie ramki.
  function hostStrony() {
    const przodkowie = location.ancestorOrigins;
    const adres = przodkowie && przodkowie.length ? przodkowie[przodkowie.length - 1] : location.origin;
    return hostZAdresu(adres) || normalizujHost(location.hostname);
  }

  const domenaPasuje = (host, lista) => lista.some((d) => host === d || host.endsWith(`.${d}`));

  // Poprawna nazwa domeny, którą można wpisać jako wyjątek (bez schematu, ścieżki i portu).
  const czyDomena = (tekst) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(tekst) && !/^\d+(\.\d+)+$/.test(tekst);

  const czyChroniona = (ust, host) => (ust.chronBankiIUrzedy && domenaPasuje(host, CHRONIONE)) || domenaPasuje(host, ust.wyjatkiWlasne);

  function wylaczoneModuly(ust, host) {
    const wynik = new Set();
    for (const [klucz, moduly] of Object.entries(ust.wylaczoneStrony)) {
      if (host === klucz || host.endsWith(`.${klucz}`)) moduly.forEach((m) => wynik.add(m));
    }
    return wynik;
  }

  function czyModulAktywny(ust, modul, host) {
    if (!ust.wlaczone || !ust.moduly[modul] || !host) return false;
    if (czyChroniona(ust, host)) return false;
    const wylaczone = wylaczoneModuly(ust, host);
    return !(wylaczone.has('*') || wylaczone.has(modul));
  }

  // Zgłoszenie zdarzenia do tła (dziennik na karcie, licznik na ikonie, statystyki).
  function zglos(modul, rodzaj, opis, liczba = 1) {
    try {
      chrome.runtime.sendMessage({ typ: 'zdarzenie', modul, rodzaj, opis, liczba }).catch(() => {});
    } catch (e) { /* rozszerzenie zostało właśnie przeładowane */ }
  }

  // Dodaje arkusz stylów do strony (nie podlega polityce CSP strony) i zwraca funkcję, która go usuwa.
  function dodajStyl(css) {
    try {
      const arkusz = new CSSStyleSheet();
      arkusz.replaceSync(css);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, arkusz];
      return () => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((a) => a !== arkusz); };
    } catch (e) {
      const styl = document.createElement('style');
      styl.textContent = css;
      (document.head || document.documentElement).append(styl);
      return () => styl.remove();
    }
  }

  // ---------- teksty (chrome.i18n) ----------
  const t = (klucz, ...podstawienia) => (globalThis.chrome?.i18n?.getMessage(klucz, podstawienia.map(String)) || klucz);

  function tlumaczStrone(korzen = document) {
    for (const el of korzen.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of korzen.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
    for (const el of korzen.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
  }

  return {
    MODULY, KATEGORIE, LINKI, CHRONIONE, DOMYSLNE, POZIOMY,
    wczytaj, zapisz, wczytajStatystyki, normalizujHost, hostZAdresu, hostStrony, domenaPasuje, czyDomena,
    czyChroniona, wylaczoneModuly, czyModulAktywny, zglos, dodajStyl, t, tlumaczStrone,
  };
})();
