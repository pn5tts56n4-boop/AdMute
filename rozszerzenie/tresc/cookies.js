// Sam odrzuca zgody na cookies. Na każdym oknie zgody po kolei:
//   1. klika „Odrzuć wszystkie" / „Tylko niezbędne" (selektory znanych okien, potem tekst przycisku),
//   2. gdy takiego przycisku nie ma: odznacza wszystkie opcje poza niezbędnymi i klika „Zapisz",
//   3. gdy nie widać ani jednego, ani drugiego: otwiera „Ustawienia" i wraca do punktu 1,
//   4. gdy okno wciąż wisi mimo odmowy albo nie daje żadnej odmowy: chowa je.
// Nigdy nie klika „Akceptuj" ani przycisków związanych z płatnością (np. „Odrzuć i subskrybuj").
// Nic nie jest nigdzie wysyłane: rozszerzenie nie wykonuje żadnych zapytań sieciowych.
// Znane okna i frazy przycisków są w cookies-reguly.js (wczytywanym przed tym plikiem), ustawienia w wspolne.js.
(function () {
  const GLOWNA_RAMKA = window === window.top;

  // Tyle czasu od załadowania strony szukamy okna zgody; potem reagujemy tylko na zmiany w dokumencie.
  const CZAS_PRACY_MS = 30000;
  // Okno zgody pojawia się zwykle w pierwszych sekundach, więc wtedy sprawdzamy stronę co 250 ms, a później
  // rzadziej (strona jest już załadowana, a każde sprawdzenie kosztuje czas procesora).
  const ODSTEP_MS = 250;
  const CZAS_SZYBKI_MS = 8000;
  const ODSTEP_POZNY_MS = 800;
  // Po każdym kliknięciu dajemy oknu tyle czasu na reakcję, zanim zrobimy następny krok.
  const PRZERWA_PO_KLIKNIECIU_MS = 700;
  // Strony często podpinają obsługę przycisków dopiero po chwili (Allegro po kilku sekundach),
  // więc kliknięcie, po którym okno się nie zmieniło, powtarzamy co tyle, najwyżej MAKS_KLIKNIEC razy.
  const PONOWNIE_PO_MS = 1500;
  const MAKS_KLIKNIEC = 4;
  // Po odmowie albo zapisie okno chwilę znika (animacja, zapis zgody); do tego czasu niczego w nim więcej nie klikamy.
  const USTALANIE_MS = 3500;
  // Okno, które po tylu ms wciąż wisi bez żadnej możliwości odmowy, jest chowane.
  const CZAS_DO_UKRYCIA_MS = 3000;
  // Znane okna są przezroczyste najwyżej tyle czasu; potem wyglądają jak zwykle.
  const CZAS_PRZEZROCZYSTOSCI_MS = 6000;
  // Tyle razy próbujemy odznaczyć opcje w jednym oknie, zanim damy spokój (bez zapisu).
  const PROBY_ODZNACZANIA = 6;
  // Okno z dłuższym widocznym tekstem to na pewno nie baner, tylko cała strona.
  const MAKS_TEKST = 30000;
  // Przy oknach znalezionych po samym przycisku (bez nakładki) wymagamy dużo mniej: to ich jedyna ochrona.
  const MAKS_TEKST_OSIEROCONEGO = 4000;
  const MAKS_ELEMENTOW = 12000;
  const MAKS_CIENI = 300;

  // Okna nazwane przez autora strony; reszta rozpoznawana po tym, że jest nakładką z tekstem o zgodach.
  const SELEKTOR_NAZWANY = '[id*="cookie" i],[class*="cookie" i],[id*="consent" i],[class*="consent" i],'
    + '[id*="gdpr" i],[class*="gdpr" i],[id*="rodo" i],[class*="rodo" i],[id*="cmp" i]';
  const SELEKTOR_NAKLADKI = '[role="dialog"],[role="alertdialog"],[aria-modal="true"],dialog[open]';
  const SELEKTOR_OPCJI = 'input[type="checkbox"],[role="switch"],[role="checkbox"]';
  const SELEKTOR_PRZYCISKU = 'button,a[href],a[role],input[type="button"],input[type="submit"],summary,'
    + '[role="button"],[role="link"],[onclick],[tabindex]:not([tabindex="-1"])';
  // Węższy wybór do szukania przycisków odmowy na całej stronie (zwykłych linków jest za dużo).
  const SELEKTOR_PRZYCISKU_SCISLY = 'button,[role="button"],input[type="button"],input[type="submit"],'
    + 'a[href^="#"],a[href^="javascript"]';

  const stan = {
    start: Date.now(),
    ostatniKlik: 0,
    kliknieto: new WeakMap(),    // przycisk -> ile razy go kliknęliśmy
    klikniecNaOkno: new WeakMap(),
    odznaczano: new WeakMap(),   // okno -> ile razy odznaczaliśmy w nim opcje
    widzianoOd: new WeakMap(),   // okno -> kiedy pierwszy raz zobaczyliśmy je z przyciskami
    ostatnia: new WeakMap(),     // okno -> ostatnie kliknięcie: { el, podpis, czas, proby }
    zgloszone: new WeakSet(),    // okna, o których wynik już zgłosiliśmy
    obsluzone: new WeakSet(),    // okna schowane: dalej ich nie ruszamy
    rozpoznane: new WeakSet(),   // okna rozpoznane jako zgody: zostają nimi, gdy po zmianie widoku nie mają już słów o zgodach
    poKoncowym: new WeakSet(),   // okna, w których kliknęliśmy już odmowę albo zapis: ustawień w nich nie otwieramy
    koncowy: new WeakMap(),      // okno -> przycisk odmowy/zapisu, który kliknęliśmy
    pamiecRodzaju: new WeakMap(),
    cienie: [], cienieOd: 0,
    osierocone: [], osieroconeOd: 0,
  };
  let zaplanowano = false;
  let obserwator = null;
  let zegar = null;
  let cofnijPrzezroczystosc = null;

  const terminy = new Set();
  let rewizja = 0;
  if (!GLOWNA_RAMKA && !(RAMKA_ZGODY.test(location.href) || /^about:/.test(location.href))) return;

  chrome.storage.onChanged.addListener((zmiany, obszar) => {
    if (obszar !== 'local' || !zmiany.ustawienia) return;
    if (zmiany.ustawienia.newValue?.wlaczone === false) {
      rewizja++;
      zatrzymaj();
    } else {
      aktualizuj();
    }
  });
  aktualizuj();

  async function aktualizuj() {
    const odczyt = ++rewizja;
    const ustawienia = await CS.wczytaj();
    if (odczyt !== rewizja) return;
    if (!CS.czyModulAktywny(ustawienia, 'cookies', CS.hostStrony())) {
      zatrzymaj();
    } else if (!obserwator && document.documentElement) {
      start();
    }
  }

  function pozniej(funkcja, czas) {
    const id = setTimeout(() => {
      terminy.delete(id);
      funkcja();
    }, czas);
    terminy.add(id);
  }

  function zatrzymaj() {
    obserwator?.disconnect();
    obserwator = null;
    clearInterval(zegar);
    for (const id of terminy) clearTimeout(id);
    terminy.clear();
    zaplanowano = false;
    cofnij();
  }

  function start() {
    if (GLOWNA_RAMKA) {
      zrobPrzezroczyste();
      pozniej(cofnij, CZAS_PRZEZROCZYSTOSCI_MS);
    }
    obserwator = new MutationObserver(planuj);
    obserwator.observe(document.documentElement, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'open', 'aria-hidden'],
    });
    // Zapasowe sprawdzanie: okno bywa pokazywane bez zmiany, którą obserwator by zauważył.
    zegar = setInterval(planuj, 1000);
    pozniej(() => clearInterval(zegar), CZAS_PRACY_MS);
    planuj();
  }

  function planuj() {
    if (!obserwator || zaplanowano) return;
    zaplanowano = true;
    pozniej(sprawdz, Date.now() - stan.start < CZAS_SZYBKI_MS ? ODSTEP_MS : ODSTEP_POZNY_MS);
  }

  function sprawdz() {
    zaplanowano = false;
    if (!document.body) return;
    try {
      const teraz = Date.now();
      const reszta = PRZERWA_PO_KLIKNIECIU_MS - (teraz - stan.ostatniKlik);
      if (reszta > 0) {
        pozniej(planuj, reszta);
        return;
      }
      const banery = znajdzBanery(teraz).filter(maWidocznaKontrolke);
      const czekajace = new Set();
      for (const baner of banery) {
        if (!stan.widzianoOd.has(klucz(baner))) stan.widzianoOd.set(klucz(baner), teraz);
        const wynik = obsluz(baner, teraz);
        if (wynik === true) return;
        if (wynik === 'czeka') czekajace.add(baner);
      }
      // Nic się nie dało kliknąć: okno bez żadnej opcji odmowy chowamy po chwili.
      for (const baner of banery) {
        if (czekajace.has(baner) || teraz - stan.widzianoOd.get(klucz(baner)) < CZAS_DO_UKRYCIA_MS || !mozeUkryc(baner)) continue;
        // Po udanej odmowie zostają zwykle stałe elementy (np. przycisk „Prywatność"): chowamy tylko, gdy wciąż widać przycisk, który kliknęliśmy.
        const koncowy = stan.koncowy.get(klucz(baner));
        if (stan.poKoncowym.has(klucz(baner)) && !(koncowy?.isConnected && widoczny(koncowy))) continue;
        ukryj(baner);
        koniec('ukryto', baner, `${nazwa(baner)}: brak opcji odmowy (${opisElementu(baner.el)})`);
        return;
      }
    } catch (e) { /* strona zmieniła się w trakcie; spróbujemy przy następnej zmianie */ }
  }

  // Jeden krok na jedno okno. Zwraca true, gdy coś kliknięto, 'czeka', gdy czekamy na reakcję strony.
  function obsluz(baner, teraz) {
    const k = klucz(baner);
    const ostatnia = stan.ostatnia.get(k);
    if (ostatnia) {
      const uplynelo = teraz - ostatnia.czas;
      if (uplynelo < PONOWNIE_PO_MS) return 'czeka';
      if (podpis(baner) === ostatnia.podpis && ostatnia.el.isConnected && widoczny(ostatnia.el)) {
        // Okno się nie zmieniło: strona pewnie jeszcze nie podpięła obsługi przycisku, więc klikamy ponownie.
        const limit = ostatnia.koncowe ? MAKS_KLIKNIEC : 2;
        if (ostatnia.proby + 1 >= limit || (stan.klikniecNaOkno.get(k) || 0) >= 2 * MAKS_KLIKNIEC) return false;
        ostatnia.proby++;
        ostatnia.czas = teraz;
        stan.ostatniKlik = teraz;
        stan.klikniecNaOkno.set(k, (stan.klikniecNaOkno.get(k) || 0) + 1);
        kliknij(ostatnia.el, ostatnia.proby);
        return true;
      }
      if (ostatnia.koncowe && uplynelo < USTALANIE_MS) return 'czeka';
      stan.ostatnia.delete(k);   // okno się zmieniło (albo przycisk zniknął): idziemy dalej od początku
    }

    const odmowa = znajdzPrzycisk(baner, 'odrzuc');
    if (odmowa) {
      kliknijWOknie(baner, odmowa, true);
      koniec('odrzucono', baner, `${nazwa(baner)}: „${opis(odmowa)}"`);
      return true;
    }

    // Opcji szukamy tylko w samym oknie; reguły bez korzenia (Google, Meta) mają zasięg całej strony.
    const opcje = baner.el ? przelaczniki(baner.zasieg).filter((o) => !niezbedny(o)) : [];
    if (opcje.length) {
      const wlaczone = opcje.filter(wlaczony);
      const proby = stan.odznaczano.get(k) || 0;
      if (wlaczone.length && proby < PROBY_ODZNACZANIA) {
        stan.odznaczano.set(k, proby + 1);
        stan.ostatniKlik = teraz;
        for (const opcja of wlaczone) opcja.click();
        return true;
      }
      // Zapisujemy dopiero, gdy wszystko jest odznaczone; w przeciwnym razie nie zapisujemy nic.
      if (!wlaczone.length) {
        const zapis = znajdzPrzycisk(baner, 'zapisz');
        if (zapis) {
          kliknijWOknie(baner, zapis, true);
          koniec('zapisano', baner, `${nazwa(baner)}: odznaczono ${opcje.length} opcji, „${opis(zapis)}"`);
          return true;
        }
      }
    }

    // Ściany „zaakceptuj albo zapłać" nie otwieramy: darmowej odmowy w ich ustawieniach nie ma, a użytkownik zobaczyłby inny ekran niż zwykle.
    const ustawienia = stan.poKoncowym.has(k) || maOferteZaplaty(baner) ? null : znajdzPrzycisk(baner, 'ustawienia');
    if (ustawienia) {
      kliknijWOknie(baner, ustawienia, false);
      return true;
    }
    return false;
  }

  // Pierwsze kliknięcie w oknie: zapamiętujemy stan okna sprzed niego, żeby po chwili sprawdzić, czy strona zareagowała.
  function kliknijWOknie(baner, el, koncowe) {
    const k = klucz(baner);
    if (koncowe) {
      stan.poKoncowym.add(k);
      stan.koncowy.set(k, el);
    }
    stan.ostatnia.set(k, { el, podpis: podpis(baner), czas: Date.now(), proby: 0, koncowe });
    stan.klikniecNaOkno.set(k, (stan.klikniecNaOkno.get(k) || 0) + 1);
    stan.ostatniKlik = Date.now();
    kliknij(el, 0);
  }

  // Kolejne próby są coraz „prawdziwsze": najpierw zwykłe click(), potem pełna sekwencja zdarzeń myszy.
  function kliknij(el, proba) {
    stan.kliknieto.set(el, (stan.kliknieto.get(el) || 0) + 1);
    if (proba === 0) {
      el.click();
      return;
    }
    const r = el.getBoundingClientRect();
    const opcje = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
    for (const typ of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      el.dispatchEvent(typ.startsWith('pointer') ? new PointerEvent(typ, opcje) : new MouseEvent(typ, opcje));
    }
  }

  // Zgłasza wynik (raz na okno) i po chwili zwalnia przewijanie strony, które okno mogło zablokować.
  function koniec(wynik, baner, tekst) {
    const k = klucz(baner);
    if (wynik === 'ukryto') stan.obsluzone.add(k);
    if (stan.zgloszone.has(k) && wynik !== 'ukryto') return;
    stan.zgloszone.add(k);
    console.info('[Czyste Strony]', tekst);
    CS.zglos('cookies', wynik, tekst);
    pozniej(() => {
      try { odblokujPrzewijanie(); } catch (e) { /* strona zmieniła się w trakcie */ }
    }, CZAS_DO_UKRYCIA_MS);
  }

  // ---------- szukanie okien ----------

  // Okno rozpoznajemy po regule znanego dostawcy, po nakładce z tekstem o zgodach albo po samym przycisku odmowy.
  function znajdzBanery(teraz) {
    const banery = [];

    for (const regula of REGULY) {
      const el = regula.korzen ? document.querySelector(regula.korzen) : null;
      // W ramce okno zgody jest całą ramką, więc selektory przycisków sprawdzamy w całym dokumencie.
      if (regula.korzen && !el && GLOWNA_RAMKA) continue;
      if (el && !regula.cien && !stan.rozpoznane.has(el) && !dotyczyZgod(el)) continue;
      if (el) stan.rozpoznane.add(el);
      banery.push({ el, zasieg: el || document, regula });
    }

    if (!GLOWNA_RAMKA || STRONA_ZGODY.test(location.hostname)) {
      if (dotyczyZgod(document.body)) banery.push({ el: document.body, zasieg: document.body, caly: true });
      return banery.filter((b) => !stan.obsluzone.has(klucz(b)));
    }

    const zbior = new Set(document.querySelectorAll(SELEKTOR_NAZWANY));
    for (const el of document.querySelectorAll(SELEKTOR_NAKLADKI)) zbior.add(el);
    for (const dziecko of document.body.children) {
      zbior.add(dziecko);
      for (const wnuk of dziecko.children) zbior.add(wnuk);
    }
    const znane = banery.filter((b) => b.el);
    const ogolne = [...zbior].filter(czyBaner).map((el) => ({ el, zasieg: el, nazwane: el.matches(SELEKTOR_NAZWANY) }));
    // Okna znanych dostawców mają pierwszeństwo; z reszty bierzemy najbardziej zewnętrzne.
    for (const b of ogolne) {
      const zawieraZnane = znane.some((z) => zawiera(z.el, b.el) || zawiera(b.el, z.el));
      const wewnatrzInnego = ogolne.some((inny) => inny !== b && zawiera(inny.el, b.el));
      if (!zawieraZnane && !wewnatrzInnego) banery.push(b);
    }

    // Okna, których nie rozpoznała ani reguła, ani nakładka (np. karta w shadow DOM): szukamy samego przycisku.
    if (teraz - stan.osieroconeOd > 500) {
      const nowe = znajdzOsierocone(banery, teraz);
      // Okno, w którym już coś kliknęliśmy, zostaje na liście, choć przycisk odmowy mógł zniknąć po zmianie widoku.
      const zachowane = stan.osierocone.filter((b) => b.el.isConnected && stan.ostatnia.has(b.el) && !nowe.some((n) => n.el === b.el));
      stan.osierocone = [...nowe, ...zachowane];
      stan.osieroconeOd = teraz;
    }
    for (const b of stan.osierocone) {
      if (!banery.some((inny) => inny.el && (zawiera(inny.el, b.el) || zawiera(b.el, inny.el)))) banery.push(b);
    }
    return banery.filter((b) => !stan.obsluzone.has(klucz(b)));
  }

  // Najtańsze sprawdzenia idą pierwsze: czytanie tekstu przy każdej zmianie strony byłoby drogie.
  function czyBaner(el) {
    if (el === document.body || el === document.documentElement) return false;
    if (/^(SCRIPT|STYLE|LINK|META|NOSCRIPT|IFRAME)$/.test(el.tagName)) return false;
    if (stan.obsluzone.has(el)) return false;
    if (stan.rozpoznane.has(el)) return widoczny(el);
    if (!jestNakladka(el) || !widoczny(el)) return false;
    if (el.querySelector('main,article,[role="main"]') || !dotyczyZgod(el)) return false;
    if (tekstOkna(el, MAKS_TEKST + 1).length > MAKS_TEKST) return false;
    stan.rozpoznane.add(el);
    return true;
  }

  function dotyczyZgod(el) {
    return SLOWA_ZGODY.test(normalizuj(tekstOkna(el, 3000)));
  }

  // Najmniejszy przodek przycisku odmowy, który mówi o zgodach i ma też przycisk akceptacji.
  // Obie rzeczy są potrzebne, żeby nie klikać „Odrzuć zmiany" na zwykłej stronie, która wspomina o cookies w stopce.
  function znajdzOsierocone(znane, teraz) {
    if (teraz - stan.cienieOd > 1000) {
      stan.cienie = cienie();
      stan.cienieOd = teraz;
    }
    const wynik = [];
    for (const korzen of [document, ...stan.cienie]) {
      for (const el of korzen.querySelectorAll(SELEKTOR_PRZYCISKU_SCISLY)) {
        if (rodzaj(el) !== 'odrzuc' || !widoczny(el) || znane.some((b) => b.el && zawiera(b.el, el))) continue;
        const okno = oknoZgody(el);
        if (okno && !wynik.some((b) => b.el === okno)) wynik.push({ el: okno, zasieg: okno, nazwane: false });
      }
    }
    return wynik;
  }

  function oknoZgody(przycisk) {
    for (let a = rodzic(przycisk), i = 0; a && a !== document.body && a !== document.documentElement && i < 10; a = rodzic(a), i++) {
      const tekst = tekstOkna(a, MAKS_TEKST_OSIEROCONEGO + 1);
      if (tekst.length > MAKS_TEKST_OSIEROCONEGO || a.querySelector('main,article,[role="main"]')) return null;
      if (SLOWA_ZGODY_MOCNE.test(normalizuj(tekst)) && maPrzyciskAkceptacji(a)) return a;
    }
    return null;
  }

  function maPrzyciskAkceptacji(okno) {
    for (const el of elementy(okno)) {
      if (el.children.length <= 3 && widoczny(el) && el.matches(SELEKTOR_PRZYCISKU_SCISLY) && akceptacja(el)) return true;
    }
    return false;
  }

  function akceptacja(el) {
    return [el.textContent, el.value, el.getAttribute('aria-label')].map(krotki).some((t) => t && FRAZY.akceptacja.test(normalizuj(t)));
  }

  // Napis przycisku bez nadmiaru białych znaków (kod stron bywa mocno wcięty); dłuższe teksty to nie przyciski.
  function krotki(tekst) {
    if (typeof tekst !== 'string' || tekst.length > 600) return '';
    const czysty = tekst.replace(/\s+/g, ' ').trim();
    return czysty.length <= 80 ? czysty : '';
  }

  // Wszystkie otwarte shadow DOM na stronie (też zagnieżdżone); sprawdzanie ich co sekundę wystarcza.
  function cienie() {
    const wynik = [];
    const kolejka = [document];
    while (kolejka.length && wynik.length < MAKS_CIENI) {
      for (const el of kolejka.pop().querySelectorAll('*')) {
        if (el.shadowRoot) {
          wynik.push(el.shadowRoot);
          kolejka.push(el.shadowRoot);
        }
      }
    }
    return wynik;
  }

  // Nakładka: okno dialogowe albo element (lub jego przodek) przypięty do ekranu.
  function jestNakladka(el) {
    for (let e = el, i = 0; e && e !== document.documentElement && i < 10; e = rodzic(e), i++) {
      if (e.localName === 'dialog' || e.matches('[role="dialog"],[role="alertdialog"],[aria-modal="true"]')) return true;
      const pozycja = getComputedStyle(e).position;
      if (pozycja === 'fixed' || pozycja === 'sticky') return true;
    }
    return false;
  }

  const klucz = (baner) => baner.el || baner.regula;
  const nazwa = (baner) => baner.regula?.nazwa || (baner.caly ? 'okno zgody' : 'baner');
  const opisElementu = (el) => `${el.localName}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/)[0]}` : ''}`;
  // Przodek z uwzględnieniem shadow DOM: element w shadow root ma za rodzica jego „hosta".
  const rodzic = (el) => el.parentElement || el.getRootNode().host || null;

  function zawiera(a, b) {
    for (let e = b; e; e = rodzic(e)) {
      if (e === a) return true;
    }
    return false;
  }

  // Okno bez przycisków na ekranie (np. odrzucone wcześniej i schowane przez stronę) zostawiamy w spokoju.
  function maWidocznaKontrolke(baner) {
    for (const rodzajPrzycisku of ['odrzuc', 'ustawienia', 'zapisz']) {
      for (const selektor of baner.regula?.[rodzajPrzycisku] || []) {
        if (szukaj(baner.zasieg, selektor).some(widoczny)) return true;
      }
    }
    for (const el of kontrolki(baner)) {
      if ((el.matches(SELEKTOR_PRZYCISKU) || (rodzaj(el) && jestPrzyciskiem(el))) && widoczny(el)) return true;
    }
    return false;
  }

  // Zwykły napis (np. akapit z samym słowem „Odrzuć") nie jest przyciskiem; przyciskiem bywa za to <div> z kursorem-rączką.
  function jestPrzyciskiem(el) {
    return el.matches(SELEKTOR_PRZYCISKU) || getComputedStyle(el).cursor === 'pointer';
  }

  // Rozwinięcie/zaznaczenie przycisku (wiersz-akordeon, zakładka) też jest zmianą widoku okna.
  const stanPrzycisku = (el) => ['aria-expanded', 'aria-pressed', 'aria-selected'].map((a) => el.getAttribute(a) ?? '').join('');

  // „Podpis" okna: widoczne przyciski i stan opcji. Zmiana podpisu po kliknięciu znaczy, że strona zareagowała.
  function podpis(baner) {
    const czesci = [];
    for (const el of kontrolki(baner)) {
      if ((el.matches(SELEKTOR_PRZYCISKU) || rodzaj(el)) && widoczny(el)) czesci.push(opis(el) + stanPrzycisku(el));
    }
    for (const rodzajPrzycisku of ['odrzuc', 'ustawienia', 'zapisz']) {
      for (const selektor of baner.regula?.[rodzajPrzycisku] || []) {
        for (const el of szukaj(baner.zasieg, selektor)) {
          if (widoczny(el)) czesci.push(opis(el));
        }
      }
    }
    if (baner.el) czesci.push(przelaczniki(baner.zasieg).map((o) => (wlaczony(o) ? 1 : 0)).join(''));
    return czesci.join('|');
  }

  // Chowamy tylko okna, o których wiemy, że to baner z cookies, i nigdy formularze (logowanie, newsletter).
  function mozeUkryc(baner) {
    if (!baner.el || baner.caly) return false;
    const formularz = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="hidden"]),textarea,select';
    if (baner.el.querySelector(formularz) || maOferteZaplaty(baner)) return false;
    if (baner.regula) return true;
    return baner.nazwane && jestNakladka(baner.el) && SLOWA_COOKIE.test(normalizuj(tekstOkna(baner.el, 3000)));
  }

  // Ściana „zaakceptuj albo zapłać": schowanie jej byłoby rozstrzygnięciem za użytkownika, więc zostaje.
  function maOferteZaplaty(baner) {
    for (const el of kontrolki(baner)) {
      if (widoczny(el) && el.matches(SELEKTOR_PRZYCISKU) && FRAZY.platne.test(normalizuj(krotki(el.textContent)))) return true;
    }
    return false;
  }

  function ukryj(baner) {
    baner.el.style.setProperty('display', 'none', 'important');
    // Przyciemnione tło okno rysuje zwykle osobnym elementem; bez niego strona zostaje „zgaszona".
    if (baner.regula?.tlo) {
      for (const tlo of document.querySelectorAll(baner.regula.tlo)) tlo.style.setProperty('display', 'none', 'important');
    }
    for (const dziecko of document.body.children) {
      if (jestTlem(dziecko)) dziecko.style.setProperty('display', 'none', 'important');
    }
  }

  // Puste, przypięte do ekranu, zasłaniające prawie całą stronę, nazwane jak tło okna.
  function jestTlem(el) {
    if (el.tagName === 'IFRAME' || el.textContent.trim() || getComputedStyle(el).position !== 'fixed') return false;
    const r = el.getBoundingClientRect();
    return r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9
      && /overlay|backdrop|dim|mask|shade|filter|blocker|curtain|underlay/i.test(`${el.id} ${el.className}`);
  }

  // Okna zgody często blokują przewijanie strony i nie zawsze same je zwalniają.
  function odblokujPrzewijanie() {
    const html = document.documentElement;
    const zablokowane = [html, document.body].filter((el) => getComputedStyle(el).overflowY === 'hidden');
    if (!zablokowane.length || html.scrollHeight <= innerHeight + 50) return;
    for (const el of zablokowane) el.style.setProperty('overflow', 'auto', 'important');
  }

  // ---------- przyciski i opcje ----------

  function znajdzPrzycisk(baner, szukany) {
    for (const selektor of baner.regula?.[szukany] || []) {
      for (const el of szukaj(baner.zasieg, selektor)) {
        if (!stan.kliknieto.has(el) && widoczny(el) && (szukany === 'odrzuc' || !prowadziDoInnejStrony(el))) return el;
      }
    }
    // Po tekście szukamy tylko w oknie (nie na całej stronie), a w oknie znanego dostawcy tylko gdy ma korzeń.
    if (!baner.el) return null;
    const kandydaci = [];
    for (const el of kontrolki(baner)) {
      if (stan.kliknieto.has(el) || el.disabled || rodzaj(el) !== szukany || !jestPrzyciskiem(el) || !widoczny(el)) continue;
      // Odmowa bywa <div>em z kursorem-rączką, ale ustawienia i zapis klikamy tylko na prawdziwym przycisku lub linku,
      // żeby nie wchodzić w nie przez wyróżnione słowo w zdaniu (np. „…w <b>ustawieniach zaawansowanych</b>").
      if (szukany !== 'odrzuc' && !el.closest(SELEKTOR_PRZYCISKU)) continue;
      if (szukany === 'odrzuc' || !prowadziDoInnejStrony(el)) kandydaci.push(el);
    }
    // Zostają najbardziej szczegółowe elementy: przycisk, a nie otaczający go kontener z tym samym napisem.
    const szczegolowe = kandydaci.filter((a) => !kandydaci.some((b) => b !== a && zawiera(a, b)));
    // Przy odmowie wolimy „odrzuć wszystkie" / „tylko niezbędne" od odmowy jednej zgody (wiersz listy celów).
    const waga = (el) => (szukany === 'odrzuc' && (FRAZY.wszystkie.test(normalizuj(opis(el))) || FRAZY.niezbedne.test(normalizuj(opis(el)))) ? 2 : 1);
    const wybrany = szczegolowe.reduce((najlepszy, el) => (!najlepszy || waga(el) > waga(najlepszy) ? el : najlepszy), null);
    // Klikamy przycisk, a nie napis w jego środku (strony czasem sprawdzają, w co dokładnie kliknięto).
    const przycisk = wybrany?.closest(SELEKTOR_PRZYCISKU);
    return przycisk && krotki(przycisk.textContent) ? przycisk : wybrany;
  }

  // Przycisk „Ustawienia" ani „Zapisz" nie może wyrzucić nas ze strony, np. do polityki prywatności.
  function prowadziDoInnejStrony(el) {
    const odnosnik = el.closest('a[href]');
    return Boolean(odnosnik) && !/^(#|javascript:)/i.test(odnosnik.getAttribute('href'));
  }

  // Rodzaj przycisku po jego tekście; wynik pamiętamy, bo ten sam przycisk oglądamy wielokrotnie.
  function rodzaj(el) {
    // Gdy `el` to tylko fragment przycisku (np. <span>Odrzucam</span> w „Odrzucam i chcę dowiedzieć się więcej"),
    // liczy się też napis całego przycisku.
    const przycisk = el.closest(SELEKTOR_PRZYCISKU);
    const surowe = [el.textContent, el.value, el.getAttribute('aria-label'), el.title, przycisk && przycisk !== el ? przycisk.textContent : '']
      .map(krotki).filter(Boolean);
    const klucz = surowe.join('\n');
    const pamiec = stan.pamiecRodzaju.get(el);
    if (pamiec && pamiec.klucz === klucz) return pamiec.rodzaj;
    let wynik = null;
    const teksty = surowe.map(normalizuj);
    // Odmowa „za opłatą" („Odrzuć i subskrybuj", „Odrzucam i chcę dowiedzieć się więcej") to przejście do oferty, nie odmowa.
    // Blokada dotyczy całego przycisku, jeśli podlega jej którykolwiek z jego napisów (tekst, aria-label, title).
    if (!teksty.some((tekst) => FRAZY.platne.test(tekst))) {
      for (const tekst of teksty) {
        if (FRAZY.odrzuc.test(tekst)) wynik = 'odrzuc';
        else if (FRAZY.zapisz.test(tekst) && !FRAZY.wszystkie.test(tekst)) wynik = 'zapisz';
        else if (FRAZY.ustawienia.test(tekst) && !FRAZY.akceptacja.test(tekst)) wynik = 'ustawienia';
        if (wynik) break;
      }
    }
    stan.pamiecRodzaju.set(el, { klucz, rodzaj: wynik });
    return wynik;
  }

  function opis(el) {
    return (el.textContent || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  }

  function przelaczniki(zasieg) {
    return [...elementy(zasieg)].filter((el) => el.matches(SELEKTOR_OPCJI));
  }

  const wlaczony = (el) => el.checked === true || el.getAttribute('aria-checked') === 'true';

  // Opcja niezbędna (nie do odznaczenia): wyłączona na sztywno albo nazwana „niezbędne", „required" itp.
  function niezbedny(el) {
    return el.disabled || el.getAttribute('aria-disabled') === 'true' || FRAZY.niezbedne.test(etykieta(el));
  }

  function etykieta(el) {
    const zrodla = [...(el.labels || [])].map((l) => l.textContent);
    zrodla.push(el.getAttribute('aria-label'));
    for (const id of (el.getAttribute('aria-labelledby') || '').split(/\s+/)) {
      if (id) zrodla.push(document.getElementById(id)?.textContent);
    }
    // Najbliższy przodek z krótkim tekstem to zwykle wiersz z nazwą kategorii.
    for (let e = el.parentElement, i = 0; e && i < 4; e = e.parentElement, i++) {
      const tekst = e.textContent.trim();
      if (tekst && tekst.length <= 140) { zrodla.push(tekst); break; }
    }
    return normalizuj(zrodla.filter(Boolean).join(' '));
  }

  // ---------- pomocnicze ----------

  function szukaj(zasieg, selektor) {
    const korzenie = zasieg.shadowRoot ? [zasieg, zasieg.shadowRoot] : [zasieg];
    return korzenie.flatMap((k) => [...k.querySelectorAll(selektor)]);
  }

  // Elementy okna razem z zawartością otwartych shadow DOM (np. Usercentrics, iubenda).
  function* elementy(zasieg, licznik = { n: 0 }) {
    if (zasieg.shadowRoot) yield* elementy(zasieg.shadowRoot, licznik);
    for (const el of zasieg.querySelectorAll('*')) {
      if (++licznik.n > MAKS_ELEMENTOW) return;
      yield el;
      if (el.shadowRoot) yield* elementy(el.shadowRoot, licznik);
    }
  }

  // Kandydaci na przyciski: elementy z krótką zawartością (przycisk, ewentualnie z ikoną i napisem).
  function* kontrolki(baner) {
    if (!baner.el) return;
    for (const el of elementy(baner.zasieg)) {
      if (el.children.length <= 3) yield el;
    }
  }

  // Widoczny tekst elementu razem z zawartością otwartych shadow DOM; przerywa po `limit` znakach.
  // Ukryte części (np. długa lista dostawców reklam w ukrytej zakładce) nie liczą się do tekstu okna.
  function tekstOkna(el, limit) {
    let tekst = '';
    const stos = [el];
    while (stos.length && tekst.length <= limit) {
      const wezel = stos.pop();
      if (wezel.nodeType === Node.TEXT_NODE) {
        tekst += `${wezel.nodeValue} `;
        continue;
      }
      if (wezel.nodeType === Node.ELEMENT_NODE) {
        if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(wezel.tagName) || getComputedStyle(wezel).display === 'none') continue;
      } else if (wezel.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) {
        continue;
      }
      const dzieci = [...wezel.childNodes];
      if (wezel.shadowRoot) dzieci.unshift(wezel.shadowRoot);
      for (let i = dzieci.length - 1; i >= 0; i--) stos.push(dzieci[i]);
    }
    return tekst;
  }

  function widoczny(el) {
    if (!el.isConnected) return false;
    if (el.checkVisibility && !el.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  // Małe litery, bez znaków diakrytycznych: „Odrzuć wszystkie" -> „odrzuc wszystkie".
  function normalizuj(tekst) {
    return tekst
      .toLowerCase()
      .replace(/ł/g, 'l').replace(/ß/g, 'ss')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[’‘`]/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Znane okna są przezroczyste (i nie łapią kliknięć) od pierwszej chwili, żeby nie migały przed odrzuceniem.
  // Jeśli nic z nimi nie zrobimy w kilka sekund, wracają do normalnego wyglądu i użytkownik widzi je jak zwykle.
  function zrobPrzezroczyste() {
    const selektory = REGULY.filter((r) => r.korzen && !r.widoczne).flatMap((r) => [r.korzen, r.tlo]).filter(Boolean);
    const css = `${selektory.join(',')}{opacity:0!important;pointer-events:none!important}`;
    try {
      // Arkusz z konstruktora nie podlega polityce CSP strony.
      const arkusz = new CSSStyleSheet();
      arkusz.replaceSync(css);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, arkusz];
      cofnijPrzezroczystosc = () => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((a) => a !== arkusz); };
    } catch (e) {
      const styl = document.createElement('style');
      styl.textContent = css;
      document.documentElement.append(styl);
      cofnijPrzezroczystosc = () => styl.remove();
    }
  }

  function cofnij() {
    cofnijPrzezroczystosc?.();
    cofnijPrzezroczystosc = null;
  }
})();
