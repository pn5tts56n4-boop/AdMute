// Wycisza i opcjonalnie przyspiesza reklamy wideo.
(async function () {
  // Najszybsze tempo, jakie dopuszcza Chrome.
  const TEMPO_REKLAMY = 16;

  const host = CS.hostStrony();
  let ust = await CS.wczytaj();

  let wyciszony = null;      // film wyciszony przez ten skrypt
  let przyspieszony = null;  // { video, tempo }: film przyspieszony przez ten skrypt i jego dawne tempo
  let obserwowany = null;    // odtwarzacz, którego zmiany śledzimy
  let zgloszona = false;     // czy bieżąca reklama jest już w dzienniku
  const obserwator = new MutationObserver(sprawdz);

  // Zmiana ustawień (np. wyłączenie modułu) działa od razu, bez przeładowania strony.
  chrome.storage.onChanged.addListener((zmiany, obszar) => {
    if (obszar !== 'local' || !zmiany.ustawienia) return;
    CS.wczytaj().then((nowe) => { ust = nowe; sprawdz(); });
  });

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
      return;
    }
    const opcje = ust.wideo;
    let zrobiono = null;
    if (video && opcje.wyciszaj && !video.muted) { video.muted = true; wyciszony = video; zrobiono = 'wyciszono'; }
    if (video && opcje.przyspieszaj) {
      if (!przyspieszony) { przyspieszony = { video, tempo: video.playbackRate }; zrobiono ||= 'przyspieszono'; }
      if (video.playbackRate !== TEMPO_REKLAMY) video.playbackRate = TEMPO_REKLAMY;
    }
    if (zrobiono && !zgloszona) {
      zgloszona = true;
      CS.zglos('wideo', zrobiono, '');
    }
  }

  setInterval(sprawdz, 250);
  sprawdz();
})();
