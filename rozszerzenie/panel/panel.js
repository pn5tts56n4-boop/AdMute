// Panel ikony: co zrobiono na bieżącej stronie, wyłączniki (całość i bieżąca strona), „Coś nie działa" i wybór elementu do ukrycia.
(async function () {
  CS.tlumaczStrone();
  const $ = (id) => document.getElementById(id);
  const MODULY_STRONY = ['cookies', 'reklamy', 'linki', 'wideo', 'uciazliwosci'];

  // Parametr ?karta=<id> pozwala otworzyć panel w zwykłej karcie i oglądać inną kartę (przydatne w testach).
  const parametry = new URLSearchParams(location.search);
  const karta = parametry.has('karta')
    ? await chrome.tabs.get(Number(parametry.get('karta')))
    : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  const host = CS.hostZAdresu(karta?.url || '');

  if (CS.LINKI.wsparcie) {
    $('wesprzyj').href = CS.LINKI.wsparcie;
    $('wesprzyj').hidden = false;
  }
  $('przyciskUstawienia').addEventListener('click', () => { chrome.runtime.openOptionsPage(); window.close(); });
  $('przyciskProblem').addEventListener('click', () => { $('problem').hidden = !$('problem').hidden; });
  $('odswiez').addEventListener('click', () => { chrome.tabs.reload(karta.id); window.close(); });
  $('przyciskUkryj').addEventListener('click', async () => {
    await chrome.scripting.executeScript({ target: { tabId: karta.id }, files: ['wspolne.js', 'tresc/wybor-elementu.js'] });
    window.close();
  });

  async function rysuj() {
    const ust = await CS.wczytaj();
    const chroniona = Boolean(host) && CS.czyChroniona(ust, host);
    const wylaczoneNaStronie = host ? CS.wylaczoneModuly(ust, host) : new Set();
    const cala = wylaczoneNaStronie.has('*');

    $('wlaczone').checked = ust.wlaczone;
    $('wiersz-strony').hidden = !host || !ust.wlaczone || chroniona;
    if (host) {
      $('strona').textContent = host;
      $('naStronie').checked = !cala;
    }

    let status = '';
    if (!ust.wlaczone) status = CS.t('p_status_wylaczone');
    else if (!host) status = CS.t('p_status_brak_strony');
    else if (chroniona) status = CS.t('p_status_chroniona');
    else if (cala) status = CS.t('p_status_strona_wylaczona');
    const dziala = ust.wlaczone && host && !chroniona && !cala;
    $('status').textContent = status;
    $('status').hidden = !status;

    $('przyciskUkryj').disabled = !(ust.wlaczone && host && !chroniona);
    $('przyciskProblem').disabled = !(ust.wlaczone && host && !chroniona);
    if (!ust.wlaczone || !host || chroniona) $('problem').hidden = true;
    $('odswiez').disabled = !karta;

    rysujModuly(ust, wylaczoneNaStronie);
    await rysujDziennik(Boolean(dziala), ust);
    przygotujZgloszenie(ust);
  }

  // Wyłączniki modułów tylko dla tej strony („Coś nie działa").
  function rysujModuly(ust, wylaczone) {
    const kontener = $('moduly-strony');
    kontener.replaceChildren();
    for (const modul of MODULY_STRONY) {
      const wiersz = document.createElement('div');
      wiersz.className = 'modul';
      const nazwa = document.createElement('span');
      nazwa.textContent = CS.t(`m_${modul}`);
      const etykieta = document.createElement('label');
      etykieta.className = 'przelacznik';
      const pole = document.createElement('input');
      pole.type = 'checkbox';
      pole.checked = !(wylaczone.has('*') || wylaczone.has(modul));
      pole.disabled = !ust.moduly[modul];
      pole.addEventListener('change', async () => {
        await CS.zapisz((u) => {
          const aktualne = new Set(u.wylaczoneStrony[host] || []);
          // Przy wyłączonej całości zaczynamy od pełnej listy modułów, żeby pojedyncze włączenie miało sens.
          if (aktualne.has('*')) { aktualne.clear(); MODULY_STRONY.forEach((m) => aktualne.add(m)); }
          if (pole.checked) aktualne.delete(modul); else aktualne.add(modul);
          if (aktualne.size) u.wylaczoneStrony[host] = [...aktualne]; else delete u.wylaczoneStrony[host];
        });
      });
      const suwak = document.createElement('span');
      suwak.className = 'suwak';
      etykieta.append(pole, suwak);
      wiersz.append(nazwa, etykieta);
      kontener.append(wiersz);
    }
  }

  async function rysujDziennik(dziala, ust) {
    const lista = $('dziennik');
    lista.replaceChildren();
    $('zablokowane').hidden = true;
    $('oczyszczone').hidden = true;
    if (!dziala || !karta) {
      $('podsumowanie').hidden = true;
      $('dziennik-sekcja').hidden = true;
      return;
    }
    const klucz = `karta-${karta.id}`;
    const rekord = (await chrome.storage.session.get(klucz))[klucz];

    // Zablokowane żądania liczy Chrome; do panelu mamy dostęp po kliknięciu ikony (uprawnienie activeTab).
    let zablokowane = null;
    let oczyszczone = null;
    try {
      const { rulesMatchedInfo } = await chrome.declarativeNetRequest.getMatchedRules({ tabId: karta.id, minTimeStamp: rekord?.od || 0 });
      zablokowane = rulesMatchedInfo.filter((r) => ['reklamy', 'sledzenie'].includes(r.rule.rulesetId)).length;
      oczyszczone = rulesMatchedInfo.filter((r) => r.rule.rulesetId === 'linki').length;
    } catch (e) { /* bez dostępu do karty (np. panel otwarty w osobnej karcie) pomijamy ten licznik */ }
    if (zablokowane) { $('zablokowane').textContent = CS.t('p_zablokowane', zablokowane); $('zablokowane').hidden = false; }
    if (oczyszczone) { $('oczyszczone').textContent = CS.t('p_oczyszczone', oczyszczone); $('oczyszczone').hidden = false; }
    $('podsumowanie').hidden = !(zablokowane || oczyszczone);

    const zdarzenia = rekord?.zdarzenia || [];
    for (const z of [...zdarzenia].reverse()) {
      const element = document.createElement('li');
      element.textContent = opisZdarzenia(z);
      lista.append(element);
    }
    $('dziennik-sekcja').hidden = !zdarzenia.length;
    if (!zdarzenia.length && !zablokowane && !oczyszczone && ust.wlaczone) {
      $('status').textContent = CS.t('p_status_nic');
      $('status').hidden = false;
    }
  }

  // Tekst wiersza dziennika; zdarzenia zbiorcze (ukryto N elementów) niosą liczbę, zgody cookies nazwę okna.
  function opisZdarzenia(z) {
    const klucz = z.modul === 'cookies' || z.modul === 'wideo' ? `z_${z.modul}_${z.rodzaj}` : `z_ukryto_${z.opis || z.modul}`;
    const tekst = CS.t(klucz, z.modul === 'cookies' ? z.opis : z.liczba);
    return tekst === klucz ? `${z.modul}: ${z.rodzaj} ${z.opis}` : tekst;
  }

  // Zgłoszenie problemu otwiera gotowe zgłoszenie na GitHubie; użytkownik widzi je przed wysłaniem, nic nie leci samo.
  function przygotujZgloszenie(ust) {
    const repozytorium = CS.LINKI.zgloszenia;
    $('zglos').hidden = !(repozytorium && host);
    $('zglos').onclick = () => {
      const wersja = chrome.runtime.getManifest().version;
      const wylaczone = MODULY_STRONY.filter((m) => !ust.moduly[m]).join(', ') || '-';
      const tresc = `Strona: ${host}\nWersja: ${wersja}\nPrzeglądarka: ${navigator.userAgent}\nModuły wyłączone globalnie: ${wylaczone}\n\nCo nie działa:\n`;
      const adres = `${repozytorium.replace(/\/$/, '')}/new?title=${encodeURIComponent(`Problem na ${host}`)}&body=${encodeURIComponent(tresc)}`;
      chrome.tabs.create({ url: adres });
    };
  }

  $('wlaczone').addEventListener('change', () => CS.zapisz({ wlaczone: $('wlaczone').checked }));
  $('naStronie').addEventListener('change', () => CS.zapisz((u) => {
    if ($('naStronie').checked) delete u.wylaczoneStrony[host];
    else u.wylaczoneStrony[host] = ['*'];
  }));
  chrome.storage.onChanged.addListener((zmiany, obszar) => {
    if (obszar === 'local' && zmiany.ustawienia) rysuj();
  });
  rysuj();
})();
