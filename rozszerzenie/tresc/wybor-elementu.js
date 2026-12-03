// „Ukryj element": użytkownik wskazuje na stronie element, który chce schować. Skrypt jest wstrzykiwany z panelu ikony
// (tylko na życzenie). Wybrany selektor trafia do ustawień i od razu działa (zob. kosmetyka.js); wybór można cofnąć.
(function () {
  if (window !== window.top || globalThis.__czysteStronyWybor) return;
  globalThis.__czysteStronyWybor = true;

  const host = CS.hostStrony();
  const COFNIJ_PO_MS = 8000;

  // Wszystko, co rysujemy (ramka podświetlenia i podpowiedź), siedzi w zamkniętym shadow DOM, żeby strona nic nam nie zepsuła.
  const korzen = document.createElement('div');
  korzen.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none';
  const cien = korzen.attachShadow({ mode: 'closed' });
  const styl = document.createElement('style');
  styl.textContent = `
    .ramka { position: fixed; border: 2px solid #0f766e; background: rgba(15,118,110,.18); border-radius: 3px; display: none; }
    .pasek { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); max-width: calc(100vw - 24px); padding: 8px 14px;
      font: 13px/1.4 system-ui, sans-serif; color: #fff; background: #134e4a; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,.3); pointer-events: auto; }
    .pasek button { margin-left: 10px; padding: 2px 10px; font: inherit; color: #134e4a; background: #fff; border: 0; border-radius: 5px; cursor: pointer; }`;
  const ramka = document.createElement('div');
  ramka.className = 'ramka';
  const pasek = document.createElement('div');
  pasek.className = 'pasek';
  pasek.textContent = CS.t('wybor_podpowiedz');
  cien.append(styl, ramka, pasek);
  document.documentElement.append(korzen);

  let wskazany = null;   // element pod kursorem (albo jego przodek po naciśnięciu ↑)
  let sciezka = [];      // elementy, które „rozszerzyliśmy" strzałką w górę, żeby ↓ mogło wrócić

  const rysuj = () => {
    if (!wskazany || !wskazany.isConnected) { ramka.style.display = 'none'; return; }
    const r = wskazany.getBoundingClientRect();
    Object.assign(ramka.style, { display: 'block', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  };
  const mozeBycWybrany = (el) => el && el !== document.documentElement && el !== document.body && !korzen.contains(el);

  const naRuchu = (zdarzenie) => {
    const el = document.elementFromPoint(zdarzenie.clientX, zdarzenie.clientY);
    if (mozeBycWybrany(el) && el !== wskazany) { wskazany = el; sciezka = []; rysuj(); }
  };

  const naKliknieciu = (zdarzenie) => {
    zdarzenie.preventDefault();
    zdarzenie.stopImmediatePropagation();
    if (!mozeBycWybrany(wskazany)) return;
    const selektor = selektorDla(wskazany);
    zakoncz();
    ukryj(selektor);
  };

  const naKlawiszu = (zdarzenie) => {
    if (zdarzenie.key === 'Escape') { zdarzenie.preventDefault(); zakoncz(); return; }
    if (zdarzenie.key === 'ArrowUp' && wskazany?.parentElement && mozeBycWybrany(wskazany.parentElement)) {
      zdarzenie.preventDefault();
      sciezka.push(wskazany);
      wskazany = wskazany.parentElement;
      rysuj();
    } else if (zdarzenie.key === 'ArrowDown' && sciezka.length) {
      zdarzenie.preventDefault();
      wskazany = sciezka.pop();
      rysuj();
    }
  };

  // Pozostałe zdarzenia myszy też wyłączamy na czas wyboru, bo część stron reaguje już na samo naciśnięcie przycisku.
  const wycisz = (zdarzenie) => { zdarzenie.preventDefault(); zdarzenie.stopImmediatePropagation(); };
  const nasluchy = [['mousemove', naRuchu], ['click', naKliknieciu], ['keydown', naKlawiszu], ['scroll', rysuj], ['resize', rysuj],
    ['mousedown', wycisz], ['mouseup', wycisz], ['pointerdown', wycisz], ['pointerup', wycisz]];
  for (const [typ, funkcja] of nasluchy) window.addEventListener(typ, funkcja, true);

  function zakoncz() {
    for (const [typ, funkcja] of nasluchy) window.removeEventListener(typ, funkcja, true);
    korzen.remove();
    globalThis.__czysteStronyWybor = false;
  }

  // Po wyborze pokazujemy na chwilę „Ukryto. Cofnij", żeby pomyłka nie wymagała szukania w ustawieniach.
  async function ukryj(selektor) {
    await CS.zapisz((ust) => {
      const lista = (ust.ukryteElementy[host] ||= []);
      if (!lista.includes(selektor)) lista.push(selektor);
    });
    const info = document.createElement('div');
    info.style.cssText = 'all:initial;position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647';
    const cien2 = info.attachShadow({ mode: 'closed' });
    const styl2 = document.createElement('style');
    styl2.textContent = styl.textContent;
    const komunikat = document.createElement('div');
    komunikat.className = 'pasek';
    komunikat.textContent = CS.t('wybor_ukryto');
    const cofnij = document.createElement('button');
    cofnij.textContent = CS.t('wybor_cofnij');
    cofnij.addEventListener('click', async () => {
      await CS.zapisz((ust) => {
        ust.ukryteElementy[host] = (ust.ukryteElementy[host] || []).filter((s) => s !== selektor);
        if (!ust.ukryteElementy[host].length) delete ust.ukryteElementy[host];
      });
      info.remove();
    });
    komunikat.append(cofnij);
    cien2.append(styl2, komunikat);
    document.documentElement.append(info);
    setTimeout(() => info.remove(), COFNIJ_PO_MS);
  }

  // ---------- selektor wskazanego elementu ----------

  // Identyfikatory i klasy generowane automatycznie (z długimi ciągami cyfr albo skrótami) zmieniają się przy każdym
  // wdrożeniu strony, więc ich nie używamy.
  const stabilna = (nazwa) => /^[A-Za-z][\w-]{1,40}$/.test(nazwa) && !/\d{3,}/.test(nazwa) && !/[a-f0-9]{8,}/i.test(nazwa)
    && !/^(css|sc|jsx|emotion|svelte|ng|styled|chakra)-/i.test(nazwa);

  function segment(el) {
    let s = el.localName;
    const klasy = [...el.classList].filter(stabilna).slice(0, 2);
    if (klasy.length) s += klasy.map((k) => `.${CSS.escape(k)}`).join('');
    const rodzenstwo = el.parentElement ? [...el.parentElement.children].filter((x) => x.localName === el.localName) : [];
    if (rodzenstwo.length > 1) s += `:nth-of-type(${rodzenstwo.indexOf(el) + 1})`;
    return s;
  }

  const jedyny = (selektor) => {
    try { return document.querySelectorAll(selektor).length === 1; } catch (e) { return false; }
  };

  // Najkrótszy selektor, który trafia dokładnie w ten jeden element: #id, a jeśli się nie da, ścieżka od najbliższego przodka.
  function selektorDla(el) {
    if (el.id && stabilna(el.id) && jedyny(`#${CSS.escape(el.id)}`)) return `#${CSS.escape(el.id)}`;
    const czesci = [];
    for (let e = el; e && e !== document.documentElement && czesci.length < 8; e = e.parentElement) {
      czesci.unshift(segment(e));
      if (e.id && stabilna(e.id)) {
        const zIdentyfikatorem = [`#${CSS.escape(e.id)}`, ...czesci.slice(1)].join(' > ');
        if (jedyny(zIdentyfikatorem)) return zIdentyfikatorem;
      }
      const kandydat = czesci.join(' > ');
      if (jedyny(kandydat)) return kandydat;
    }
    return czesci.join(' > ');
  }
})();
