// Kosmetyka stron: chowa puste miejsca po reklamach i uciążliwe okna (selektory z kosmetyka-dane.js), elementy wskazane
// przez użytkownika oraz — dopóki użytkownik niczego na stronie nie kliknął — okna z zapisem na newsletter lub promocję.
(async function () {
  const host = CS.hostStrony();
  // Tylko okno główne: reklamy i czaty w ramkach chowamy jako elementy iframe w dokumencie nadrzędnym.
  if (window !== window.top || !host) return;

  // Tyle czasu od załadowania strony szukamy okien z newsletterem; potem przestajemy obciążać stronę.
  const CZAS_PRACY_MS = 25000;
  const ODSTEP_MS = 700;
  // Kiedy liczymy schowane elementy i zwalniamy przewijanie, które okna mogły zablokować.
  const SPRAWDZENIA_MS = [1500, 5000, 15000];
  // Mniejsze elementy to nie okna (np. pole zapisu w stopce przypiętej do ekranu).
  const MIN_SZEROKOSC = 250;
  const MIN_WYSOKOSC = 120;
  const MAKS_TEKST = 2500;
  const SLOWA_NEWSLETTERA = /newsletter|subskryb|zapisz sie na|zapisz sie do|rabat|kod rabatowy|obnizk|promocj|subscribe|discount|coupon|% off|\b(10|15|20)\s?%/;
  const SELEKTOR_POLA = 'input[type="email"],input[name*="mail" i],input[placeholder*="mail" i]';
  const SELEKTOR_OKNA = 'dialog[open],[role="dialog"],[role="alertdialog"],[aria-modal="true"]';

  let ust = await CS.wczytaj();
  let usunStyl = null;
  let selektory = { reklamy: [], uciazliwosci: [], wlasne: [] };
  const zgloszone = { reklamy: 0, uciazliwosci: 0, wlasne: 0 };   // ile elementów każdego rodzaju już jest w dzienniku
  const schowane = new WeakSet();                                  // okna z newsletterem schowane przez ogólne wykrywanie
  const start = Date.now();
  let zaplanowano = false;

  zastosuj();
  chrome.storage.onChanged.addListener((zmiany, obszar) => {
    if (obszar !== 'local' || !zmiany.ustawienia) return;
    CS.wczytaj().then((nowe) => { ust = nowe; zastosuj(); raportuj(); });
  });

  SPRAWDZENIA_MS.forEach((ms) => setTimeout(() => { raportuj(); odblokujPrzewijanie(); }, ms));
  // Szukanie okien z newsletterem trwa tylko przez CZAS_PRACY_MS; potem zdejmujemy obserwator i zegar, żeby nie obciążać strony.
  const obserwator = new MutationObserver(planuj);
  obserwator.observe(document.documentElement, { childList: true, subtree: true });
  const zegar = setInterval(planuj, 1000);
  setTimeout(() => { obserwator.disconnect(); clearInterval(zegar); }, CZAS_PRACY_MS + 1000);
  planuj();

  // ---------- chowanie przez CSS ----------

  function wybierz() {
    const wynik = { reklamy: [], uciazliwosci: [], wlasne: [] };
    if (CS.czyModulAktywny(ust, 'reklamy', host)) wynik.reklamy = KOSMETYKA.reklamy;
    if (CS.czyModulAktywny(ust, 'uciazliwosci', host)) {
      for (const kategoria of CS.KATEGORIE) {
        if (ust.uciazliwosci[kategoria]) wynik.uciazliwosci.push(...KOSMETYKA.uciazliwosci[kategoria]);
      }
    }
    // Elementy wybrane przez użytkownika chowamy zawsze, chyba że rozszerzenie jest wyłączone albo strona jest chroniona.
    if (ust.wlaczone && !CS.czyChroniona(ust, host) && !CS.wylaczoneModuly(ust, host).has('*')) {
      for (const [klucz, lista] of Object.entries(ust.ukryteElementy)) {
        if (host === klucz || host.endsWith(`.${klucz}`)) wynik.wlasne.push(...lista.filter(poprawnySelektor));
      }
    }
    return wynik;
  }

  // Selektory z ustawień mogły przyjść z importu pliku, więc do arkusza stylów trafiają tylko poprawne selektory CSS.
  function poprawnySelektor(selektor) {
    try {
      document.createDocumentFragment().querySelector(selektor);
      return typeof selektor === 'string';
    } catch (e) {
      return false;
    }
  }

  function zastosuj() {
    usunStyl?.();
    usunStyl = null;
    selektory = wybierz();
    const wszystkie = Object.values(selektory).flat();
    if (wszystkie.length) usunStyl = CS.dodajStyl(wszystkie.map((s) => `${s}{display:none!important}`).join('\n'));
  }

  function policz(lista) {
    const znalezione = new Set();
    for (const selektor of lista) {
      try {
        document.querySelectorAll(selektor).forEach((el) => znalezione.add(el));
      } catch (e) { /* błędny selektor (np. wpisany ręcznie): pomijamy */ }
    }
    return znalezione.size;
  }

  // Zgłasza do dziennika tylko przyrost schowanych elementów, żeby jedno okno nie liczyło się wielokrotnie.
  function raportuj() {
    for (const rodzaj of Object.keys(zgloszone)) {
      const ile = policz(selektory[rodzaj]);
      if (ile > zgloszone[rodzaj]) {
        CS.zglos(rodzaj === 'reklamy' ? 'reklamy' : 'uciazliwosci', 'ukryto', rodzaj, ile - zgloszone[rodzaj]);
        zgloszone[rodzaj] = ile;
      }
    }
  }

  // ---------- okna z newsletterem (ogólne wykrywanie) ----------

  function planuj() {
    if (zaplanowano || Date.now() - start > CZAS_PRACY_MS) return;
    zaplanowano = true;
    setTimeout(() => { zaplanowano = false; szukajNewslettera(); }, ODSTEP_MS);
  }

  // Okno, które wyskoczyło samo (zanim użytkownik cokolwiek kliknął), ma pole e-mail, mówi o newsletterze lub rabacie
  // i nie ma pola hasła, więc to nie logowanie. Po pierwszym kliknięciu użytkownika zostawiamy okna w spokoju:
  // to mógł być jego wybór.
  function szukajNewslettera() {
    try {
      if (navigator.userActivation?.hasBeenActive) return;
      if (!CS.czyModulAktywny(ust, 'uciazliwosci', host) || !ust.uciazliwosci.nakladki) return;
      for (const pole of document.querySelectorAll(SELEKTOR_POLA)) {
        const okno = oknoNakladki(pole);
        if (!okno || schowane.has(okno)) continue;
        if (okno.querySelector('input[type="password"],main,article,[role="main"]')) continue;
        const tekst = normalizuj((okno.textContent || '').slice(0, MAKS_TEKST));
        if (!SLOWA_NEWSLETTERA.test(tekst) || /cookie|ciasteczk/.test(tekst)) continue;
        schowane.add(okno);
        okno.style.setProperty('display', 'none', 'important');
        schowajTlo(okno);
        CS.zglos('uciazliwosci', 'ukryto', 'newsletter');
        setTimeout(odblokujPrzewijanie, 500);
      }
    } catch (e) { /* strona zmieniła się w trakcie; spróbujemy przy następnej zmianie */ }
  }

  // Najbardziej zewnętrzny element przypięty do ekranu (albo okno dialogowe), w którym siedzi pole e-mail.
  function oknoNakladki(pole) {
    let wynik = null;
    for (let e = pole.parentElement, i = 0; e && e !== document.body && e !== document.documentElement && i < 12; e = e.parentElement, i++) {
      if (getComputedStyle(e).position === 'fixed' || e.matches(SELEKTOR_OKNA)) wynik = e;
    }
    if (!wynik || !wynik.checkVisibility?.()) return null;
    const r = wynik.getBoundingClientRect();
    if (r.width < MIN_SZEROKOSC || r.height < MIN_WYSOKOSC) return null;
    return (wynik.textContent || '').length <= MAKS_TEKST ? wynik : null;
  }

  // Okna rysują przyciemnione tło osobnym, pustym elementem (zwykle rodzeństwem okna); bez niego strona zostaje „zgaszona".
  // Tłem jest pusty element przypięty do ekranu, zasłaniający prawie całą stronę, z kolorem tła albo nazwany jak tło okna.
  function schowajTlo(okno) {
    for (const el of new Set([...(okno.parentElement?.children || []), ...(document.body?.children || [])])) {
      if (el === okno || el.tagName === 'IFRAME' || el.textContent.trim() || el.querySelector('img,video,canvas,input,button,a')) continue;
      const styl = getComputedStyle(el);
      if (styl.position !== 'fixed' || styl.display === 'none') continue;
      const r = el.getBoundingClientRect();
      if (r.width < innerWidth * 0.9 || r.height < innerHeight * 0.9) continue;
      if (przezroczystosc(styl.backgroundColor) > 0.05 || /overlay|backdrop|dim|mask|shade|blocker|curtain|underlay|modal|popup/i.test(`${el.id} ${el.className}`)) {
        el.style.setProperty('display', 'none', 'important');
      }
    }
  }

  // Nieprzezroczystość koloru z getComputedStyle: rgb(...) to 1, rgba(..., a) to a, „transparent" to 0.
  function przezroczystosc(kolor) {
    const m = kolor.match(/rgba?\(([^)]+)\)/);
    if (!m) return 0;
    const skladniki = m[1].split(/[\s,/]+/).filter(Boolean);
    return skladniki.length > 3 ? Number(skladniki[3]) : 1;
  }

  // Okna często blokują przewijanie strony i nie zawsze same je zwalniają. Robimy to tylko wtedy, gdy coś schowaliśmy.
  function odblokujPrzewijanie() {
    try {
      if (!zgloszone.uciazliwosci && !document.querySelector('[style*="display: none !important"]')) return;
      const html = document.documentElement;
      const zablokowane = [html, document.body].filter((el) => el && getComputedStyle(el).overflowY === 'hidden');
      if (!zablokowane.length || html.scrollHeight <= innerHeight + 50) return;
      for (const el of zablokowane) el.style.setProperty('overflow', 'auto', 'important');
    } catch (e) { /* strona zmieniła się w trakcie */ }
  }

  // Małe litery, bez znaków diakrytycznych: „Zapisz się na newsletter" -> „zapisz sie na newsletter".
  function normalizuj(tekst) {
    return tekst
      .toLowerCase()
      .replace(/ł/g, 'l')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
})();
