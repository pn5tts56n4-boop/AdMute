// Reklamy wideo na YouTube: wycisza dźwięk reklamy i przywraca go po niej; opcjonalnie przyspiesza reklamę
// albo prosi tło o kliknięcie „Pomiń". Niczego nie blokuje w sieci, więc YouTube nie widzi blokera.
// Przewijanie reklamy na koniec sprawdzono wcześniej i odrzucono: YouTube zostawia wtedy planszę reklamodawcy.
(async function () {
  // Nazwy sprawdzone w kodzie odtwarzacza YouTube (base.js) 19.11.2026.
  const PRZYCISKI_POMIN = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
  ].join(',');
  // Odstęp między kolejnymi próbami kliknięcia, gdyby pierwsza nie zadziałała.
  const ODSTEP_PROB_MS = 2000;
  // Najszybsze tempo, jakie dopuszcza Chrome.
  const TEMPO_REKLAMY = 16;

  const host = CS.hostStrony();
  let ust = await CS.wczytaj();

  let wyciszony = null;      // film wyciszony przez ten skrypt
  let przyspieszony = null;  // { video, tempo }: film przyspieszony przez ten skrypt i jego dawne tempo
  let obserwowany = null;    // odtwarzacz, którego zmiany śledzimy
  let poprosonoO = 0;        // kiedy ostatnio poprosiliśmy o kliknięcie „Pomiń"
  let zgloszona = false;     // czy bieżąca reklama jest już w dzienniku
  const obserwator = new MutationObserver(sprawdz);

  // Zmiana ustawień (np. wyłączenie modułu) działa od razu, bez przeładowania strony.
  chrome.storage.onChanged.addListener((zmiany, obszar) => {
    if (obszar !== 'local' || !zmiany.ustawienia) return;
    CS.wczytaj().then((nowe) => { ust = nowe; sprawdz(); });
  });

  function widoczny(el) {
    return el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
  }

  function pominReklame() {
    // Przycisk bywa też poza odtwarzaczem (wariant „detached"), więc szukamy na całej stronie.
    const pomin = [...document.querySelectorAll(PRZYCISKI_POMIN)].find(widoczny);
    if (!pomin || Date.now() - poprosonoO < ODSTEP_PROB_MS) return;
    poprosonoO = Date.now();
    // Zwykłe pomin.click() YouTube ignoruje, więc klika tło prawdziwym kliknięciem myszy (jeśli użytkownik przyznał uprawnienie).
    chrome.runtime.sendMessage({ typ: 'pomin' }).catch(() => {});
  }

  function przywroc() {
    if (wyciszony) { wyciszony.muted = false; wyciszony = null; }
    if (przyspieszony) { przyspieszony.video.playbackRate = przyspieszony.tempo; przyspieszony = null; }
  }

  function sprawdz() {
    const player = document.querySelector('#movie_player');
    if (!player) return;

    // Reaguj od razu, gdy YouTube przełącza odtwarzacz na reklamę.
    if (player !== obserwowany) {
      obserwator.disconnect();
      obserwator.observe(player, { attributes: true, attributeFilter: ['class'] });
      obserwowany = player;
    }

    const video = player.querySelector('video');
    const reklama = CS.czyModulAktywny(ust, 'wideo', host) && player.classList.contains('ad-showing');

    if (!reklama) {
      przywroc();
      zgloszona = false;
      poprosonoO = 0;
      return;
    }
    const opcje = ust.wideo;
    let zrobiono = null;
    if (video && opcje.wyciszaj && !video.muted) { video.muted = true; wyciszony = video; zrobiono = 'wyciszono'; }
    if (video && opcje.przyspieszaj) {
      if (!przyspieszony) { przyspieszony = { video, tempo: video.playbackRate }; zrobiono ||= 'przyspieszono'; }
      if (video.playbackRate !== TEMPO_REKLAMY) video.playbackRate = TEMPO_REKLAMY;
    }
    if (opcje.klikajPomin) pominReklame();
    if (zrobiono && !zgloszona) {
      zgloszona = true;
      CS.zglos('wideo', zrobiono, '');
    }
  }

  // Zapasowe sprawdzanie: przycisk „Pomiń" pojawia się bez zmiany klasy odtwarzacza.
  setInterval(sprawdz, 250);
  sprawdz();
})();
