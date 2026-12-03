// Selektory CSS elementów, które chowamy na stronach: puste miejsca po reklamach i uciążliwe okna znanych dostawców.
// Zasada: tylko selektory, które nie trafiają w zwykłą treść stron (identyfikatory i klasy dostawców, nie ogólne słowa).
// Każdy selektor trafia do osobnej reguły CSS, więc jeden błędny nie psuje pozostałych.
const KOSMETYKA = {
  reklamy: [
    'ins.adsbygoogle', 'ins[data-adsbygoogle-status]', '.google-auto-placed', 'amp-ad', 'amp-embed[type="taboola"]',
    'amp-embed[type="outbrain"]', 'div[id^="div-gpt-ad"]', 'div[id^="google_ads_iframe"]', 'iframe[id^="google_ads_iframe"]',
    'iframe[src*="googlesyndication.com"]', 'iframe[src*="doubleclick.net"]', 'iframe[src*="adnxs.com"]',
    'iframe[src*="adform.net"]', 'iframe[src*="criteo.com"]', 'iframe[src*="amazon-adsystem.com"]',
    'iframe[src*="smartadserver.com"]', 'iframe[src*="teads.tv"]', 'iframe[src*="rubiconproject.com"]',
    'iframe[src*="pubmatic.com"]', 'iframe[src*="openx.net"]', 'iframe[src*="adocean.pl"]', 'iframe[src*="taboola.com"]',
    'iframe[src*="outbrain.com"]', '#taboola-below-article-thumbnails', 'div[id^="taboola-"]', '.trc_rbox_container',
    '.OUTBRAIN', '.ob-widget', '.ob-smartfeed-wrapper',
  ],
  uciazliwosci: {
    // Okna zapisu na newsletter i promocje znanych dostawców (resztę łapie ogólne wykrywanie w kosmetyka.js).
    nakladki: [
      '#privy-container', '.wisepops-root', 'div[id^="wisepops-"]', '[id^="sleeknote-"]', '.sleeknote', '#hellobar-container',
      '.leadinModal', '.leadinModal-overlay', '#hs-web-interactives-top-anchor', '.formkit-modal', '#ouibounce-modal',
      'div[aria-label="POPUP Form"]',
    ],
    // Okno „Zaloguj się przez Google" wyskakujące na stronie (przycisk logowania na samej stronie zostaje).
    logowanieGoogle: [
      '#credential_picker_container', '#credential_picker_iframe', 'iframe[src^="https://accounts.google.com/gsi/iframe/select"]',
    ],
    // Zachęty do włączenia powiadomień push rysowane przez stronę (okienko samej przeglądarki to ustawienie Chrome).
    powiadomienia: [
      '#onesignal-slidedown-container', '#onesignal-popover-container', '.onesignal-slidedown-container',
      '.onesignal-popover-container', '#onesignal-bell-container', '.onesignal-bell-container',
    ],
    // Paski „zainstaluj aplikację".
    aplikacje: ['.smartbanner', '#smartbanner', '.smartbanner-show'],
    // Czaty i widżety pomocy; domyślnie wyłączone, bo bywają potrzebne do kontaktu ze sklepem.
    czaty: [
      '#intercom-container', '.intercom-lightweight-app', '#drift-widget-container', '#drift-frame-controller',
      '#hubspot-messages-iframe-container', '#crisp-chatbox', '.crisp-client', '#tawkchat-container',
      'iframe[src*="tawk.to"]', '#tidio-chat', '#tidio-chat-iframe', '#chat-widget-container', '#livechat-compact-container',
      '#fc_frame', 'iframe#launcher', 'iframe#webWidget', '#smartsupp-widget-container', '#chat-application', '#habla_window_div',
    ],
  },
};
