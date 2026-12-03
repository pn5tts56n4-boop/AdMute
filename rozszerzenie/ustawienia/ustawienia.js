// Strona ustawień: poziomy ochrony, moduły, wyjątki, ukryte elementy, statystyki, eksport i import.
(async function () {
  CS.tlumaczStrone();
  const $ = (id) => document.getElementById(id);
  document.title = `${CS.t('o_tytul')} — ${CS.t('nazwaRozszerzenia')}`;
  $('wersja').textContent = CS.t('o_wersja', chrome.runtime.getManifest().version);
  $('lista-chronionych').textContent = CS.CHRONIONE.join(', ');
  if (CS.LINKI.wsparcie) { $('wesprzyj').href = CS.LINKI.wsparcie; $('wesprzyj').hidden = false; }

  // Przełączniki: [id, odczyt z ustawień, zapis do ustawień]
  const PRZELACZNIKI = [
    ['wlaczone', (u) => u.wlaczone, (u, v) => { u.wlaczone = v; }],
    ['chron', (u) => u.chronBankiIUrzedy, (u, v) => { u.chronBankiIUrzedy = v; }],
    ...CS.MODULY.map((m) => [`modul-${m}`, (u) => u.moduly[m], (u, v) => { u.moduly[m] = v; }]),
    ...CS.KATEGORIE.map((k) => [`k-${k}`, (u) => u.uciazliwosci[k], (u, v) => { u.uciazliwosci[k] = v; }]),
    ['wideo-wyciszaj', (u) => u.wideo.wyciszaj, (u, v) => { u.wideo.wyciszaj = v; }],
    ['wideo-przyspieszaj', (u) => u.wideo.przyspieszaj, (u, v) => { u.wideo.przyspieszaj = v; }],
  ];
  for (const [id, , zapis] of PRZELACZNIKI) {
    $(id).addEventListener('change', () => CS.zapisz((u) => zapis(u, $(id).checked)));
  }

  // „Klikaj Pomiń" wymaga uprawnienia debugger: prosimy o nie dopiero tutaj, po kliknięciu użytkownika.
  $('wideo-klikaj').addEventListener('change', async () => {
    $('klikaj-komunikat').textContent = '';
    let wlaczone = $('wideo-klikaj').checked;
    if (wlaczone) {
      wlaczone = await chrome.permissions.request({ permissions: ['debugger'] }).catch(() => false);
      if (!wlaczone) { $('wideo-klikaj').checked = false; $('klikaj-komunikat').textContent = CS.t('o_wideo_klikaj_odmowa'); }
    } else {
      await chrome.permissions.remove({ permissions: ['debugger'] }).catch(() => {});
    }
    await CS.zapisz((u) => { u.wideo.klikajPomin = wlaczone; });
  });

  // Poziomy ochrony.
  for (const przycisk of document.querySelectorAll('.poziom')) {
    przycisk.addEventListener('click', () => CS.zapisz((u) => {
      const poziom = CS.POZIOMY[przycisk.dataset.poziom];
      Object.assign(u.moduly, poziom.moduly);
      Object.assign(u.uciazliwosci, poziom.uciazliwosci);
      Object.assign(u.wideo, poziom.wideo);
    }));
  }
  const rowne = (a, b) => Object.keys(b).every((k) => a[k] === b[k]);
  const jestPoziomem = (u, p) => rowne(u.moduly, p.moduly) && rowne(u.uciazliwosci, p.uciazliwosci) && rowne(u.wideo, p.wideo);

  // Własne wyjątki.
  $('forma-wyjatek').addEventListener('submit', async (zdarzenie) => {
    zdarzenie.preventDefault();
    const wpis = $('nowy-wyjatek').value.trim();
    // Wpis może być samą domeną albo całym adresem; przez URL dostajemy małe litery, bez portu i ścieżki (i domeny w postaci ASCII).
    const host = CS.hostZAdresu(/^[a-z]+:\/\//i.test(wpis) ? wpis : `http://${wpis}`);
    if (!host || !CS.czyDomena(host)) { $('wyjatek-blad').textContent = CS.t('o_wyjatek_blad'); return; }
    $('wyjatek-blad').textContent = '';
    $('nowy-wyjatek').value = '';
    await CS.zapisz((u) => { if (!u.wyjatkiWlasne.includes(host)) u.wyjatkiWlasne.push(host); });
  });

  function lista(ul, wiersze) {
    ul.replaceChildren();
    if (!wiersze.length) {
      const pusto = document.createElement('li');
      pusto.className = 'przygaszony';
      pusto.textContent = CS.t('o_pusto');
      ul.append(pusto);
      return;
    }
    for (const { tekst, dodatek, usun } of wiersze) {
      const li = document.createElement('li');
      const opis = document.createElement('span');
      const kod = document.createElement('code');
      kod.textContent = tekst;
      opis.append(kod);
      if (dodatek) {
        const male = document.createElement('span');
        male.className = 'male';
        male.textContent = ` ${dodatek}`;
        opis.append(male);
      }
      const przycisk = document.createElement('button');
      przycisk.type = 'button';
      przycisk.textContent = CS.t('o_usun');
      przycisk.addEventListener('click', usun);
      li.append(opis, przycisk);
      ul.append(li);
    }
  }

  async function rysuj() {
    const ust = await CS.wczytaj();
    for (const [id, odczyt] of PRZELACZNIKI) $(id).checked = Boolean(odczyt(ust));
    const maUprawnienie = await chrome.permissions.contains({ permissions: ['debugger'] }).catch(() => false);
    $('wideo-klikaj').checked = ust.wideo.klikajPomin && maUprawnienie;
    for (const przycisk of document.querySelectorAll('.poziom')) {
      przycisk.setAttribute('aria-pressed', String(jestPoziomem(ust, CS.POZIOMY[przycisk.dataset.poziom])));
    }

    lista($('lista-wyjatkow'), ust.wyjatkiWlasne.map((host) => ({
      tekst: host,
      usun: () => CS.zapisz((u) => { u.wyjatkiWlasne = u.wyjatkiWlasne.filter((h) => h !== host); }),
    })));
    lista($('lista-wylaczonych'), Object.entries(ust.wylaczoneStrony).map(([host, moduly]) => ({
      tekst: host,
      dodatek: moduly.includes('*') ? CS.t('o_wylaczone_cale') : moduly.map((m) => CS.t(`m_${m}`)).join(', '),
      usun: () => CS.zapisz((u) => { delete u.wylaczoneStrony[host]; }),
    })));
    lista($('lista-ukrytych'), Object.entries(ust.ukryteElementy).flatMap(([host, selektory]) => selektory.map((selektor) => ({
      tekst: selektor,
      dodatek: host,
      usun: () => CS.zapisz((u) => {
        u.ukryteElementy[host] = (u.ukryteElementy[host] || []).filter((s) => s !== selektor);
        if (!u.ukryteElementy[host].length) delete u.ukryteElementy[host];
      }),
    }))));

    const statystyki = await CS.wczytajStatystyki();
    const dl = $('statystyki');
    dl.replaceChildren();
    for (const [klucz, tekst] of [['cookiesOdrzucone', 'o_stat_cookies'], ['cookiesUkryte', 'o_stat_cookies_ukryte'],
      ['reklamyWideo', 'o_stat_wideo'], ['elementy', 'o_stat_elementy']]) {
      const dt = document.createElement('dt');
      dt.textContent = CS.t(tekst);
      const dd = document.createElement('dd');
      dd.textContent = String(statystyki[klucz]);
      dl.append(dt, dd);
    }
  }

  $('zeruj-statystyki').addEventListener('click', async () => { await chrome.storage.local.remove('statystyki'); rysuj(); });

  // Eksport i import ustawień (plik JSON).
  const komunikat = (tekst) => { $('komunikat').textContent = tekst; };
  $('eksport').addEventListener('click', async () => {
    const ust = await CS.wczytaj();
    const adres = URL.createObjectURL(new Blob([JSON.stringify(ust, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = adres;
    a.download = 'czyste-strony-ustawienia.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(adres), 1000);
  });
  $('import').addEventListener('click', () => $('plik').click());
  $('plik').addEventListener('change', async () => {
    const plik = $('plik').files[0];
    $('plik').value = '';
    if (!plik) return;
    try {
      const dane = JSON.parse(await plik.text());
      await chrome.storage.local.set({ ustawienia: sanityzuj(dane) });
      komunikat(CS.t('o_import_ok'));
    } catch (e) {
      komunikat(CS.t('o_import_blad'));
    }
  });

  // Z importowanego pliku przyjmujemy tylko znane pola we właściwym kształcie; braki uzupełnią ustawienia domyślne.
  function sanityzuj(dane) {
    if (!dane || typeof dane !== 'object' || Array.isArray(dane)) throw new Error('zły format');
    const wynik = {};
    for (const klucz of Object.keys(CS.DOMYSLNE)) if (klucz in dane) wynik[klucz] = dane[klucz];
    const mapa = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.entries(x) : []);
    wynik.wyjatkiWlasne = (Array.isArray(wynik.wyjatkiWlasne) ? wynik.wyjatkiWlasne : []).map(CS.normalizujHost).filter(CS.czyDomena);
    wynik.wylaczoneStrony = Object.fromEntries(mapa(wynik.wylaczoneStrony)
      .filter(([host, moduly]) => CS.czyDomena(host) && Array.isArray(moduly))
      .map(([host, moduly]) => [host, moduly.filter((m) => m === '*' || CS.MODULY.includes(m))]));
    wynik.ukryteElementy = Object.fromEntries(mapa(wynik.ukryteElementy)
      .filter(([host, selektory]) => CS.czyDomena(host) && Array.isArray(selektory))
      .map(([host, selektory]) => [host, selektory.filter((s) => typeof s === 'string' && s.length > 0 && s.length < 500)])
      .filter(([, selektory]) => selektory.length));
    return wynik;
  }

  // Przywracanie ustawień domyślnych wymaga drugiego kliknięcia (bez okien dialogowych przeglądarki).
  let reset = null;
  $('reset').addEventListener('click', async () => {
    if (!reset) {
      $('reset').textContent = CS.t('o_reset_pewny');
      reset = setTimeout(() => { reset = null; $('reset').textContent = CS.t('o_reset'); }, 4000);
      return;
    }
    clearTimeout(reset);
    reset = null;
    $('reset').textContent = CS.t('o_reset');
    await chrome.storage.local.remove('ustawienia');
    await chrome.permissions.remove({ permissions: ['debugger'] }).catch(() => {});
  });

  chrome.storage.onChanged.addListener(() => rysuj());
  rysuj();
})();
