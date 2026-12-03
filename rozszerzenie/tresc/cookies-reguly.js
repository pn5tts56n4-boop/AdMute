// Dane dla odrzuc.js: znane okna zgody (CMP) oraz frazy przycisków w kilku językach.
// Frazy porównujemy po normalizacji tekstu (małe litery, bez znaków diakrytycznych),
// więc „Odrzuć wszystkie" zapisujemy tu jako „odrzuc wszystkie".

// Znane okna zgody. Wszystkie pola poza nazwą są opcjonalne.
//   korzen      – element okna; na czas pracy jest przezroczysty, a przyciski szukamy w nim
//   tlo         – osobny element z przyciemnieniem tła okna (też przezroczysty i chowany razem z oknem)
//   widoczne    – true: nie robimy okna przezroczystego (np. YouTube ma tło poza oknem i by „gasło" bez okna)
//   cien        – okno siedzi w otwartym shadow DOM korzenia
//   odrzuc      – selektory przycisków odmowy
//   ustawienia  – selektory przycisków otwierających ustawienia
//   zapisz      – selektory przycisków zapisujących wybór (klikane po odznaczeniu wszystkich opcji)
// Okna spoza tej listy obsługuje szukanie po tekście przycisków (FRAZY niżej).
const REGULY = [
  { nazwa: 'OneTrust', korzen: '#onetrust-consent-sdk',
    odrzuc: ['#onetrust-reject-all-handler', '.ot-pc-refuse-all-handler'],
    ustawienia: ['#onetrust-pc-btn-handler'],
    zapisz: ['.save-preference-btn-handler'] },
  { nazwa: 'Cookiebot', korzen: '#CybotCookiebotDialog', tlo: '#CybotCookiebotDialogBodyUnderlay',
    odrzuc: ['#CybotCookiebotDialogBodyButtonDecline'],
    ustawienia: ['#CybotCookiebotDialogBodyButtonDetails'],
    zapisz: ['#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowallSelection'] },
  { nazwa: 'Didomi', korzen: '#didomi-host',
    odrzuc: ['#didomi-notice-disagree-button'],
    ustawienia: ['#didomi-notice-learn-more-button'] },
  { nazwa: 'Usercentrics', korzen: '#usercentrics-root', cien: true,
    odrzuc: ['[data-testid="uc-deny-all-button"]'],
    ustawienia: ['[data-testid="uc-more-button"]'],
    zapisz: ['[data-testid="uc-save-button"]'] },
  { nazwa: 'Quantcast', korzen: '.qc-cmp2-container' },
  { nazwa: 'Sourcepoint', korzen: 'div[id^="sp_message_container_"]',
    odrzuc: ['button.sp_choice_type_REJECT_ALL'],
    zapisz: ['button.sp_choice_type_SAVE_AND_EXIT'] },
  { nazwa: 'Google Funding Choices', korzen: '.fc-consent-root',
    odrzuc: ['.fc-cta-do-not-consent'],
    ustawienia: ['.fc-cta-manage-options'] },
  { nazwa: 'CookieYes', korzen: '.cky-consent-container',
    odrzuc: ['.cky-btn-reject'],
    ustawienia: ['.cky-btn-customize'],
    zapisz: ['.cky-btn-preferences'] },
  { nazwa: 'Complianz', korzen: '#cmplz-cookiebanner-container',
    odrzuc: ['.cmplz-btn.cmplz-deny'],
    ustawienia: ['.cmplz-btn.cmplz-view-preferences'],
    zapisz: ['.cmplz-btn.cmplz-save-preferences'] },
  { nazwa: 'TrustArc', korzen: '#consent_blackbar',
    odrzuc: ['#truste-consent-required'] },
  { nazwa: 'iubenda', korzen: '#iubenda-cs-banner',
    odrzuc: ['.iubenda-cs-reject-btn'],
    ustawienia: ['.iubenda-cs-customize-btn'] },
  { nazwa: 'Cookie Script', korzen: '#cookiescript_injected',
    odrzuc: ['#cookiescript_reject'] },
  { nazwa: 'Termly', korzen: '#termly-code-snippet-support',
    odrzuc: ['[data-tid="banner-decline"]'],
    ustawienia: ['[data-tid="banner-preferences"]'] },
  { nazwa: 'Osano', korzen: '.osano-cm-window',
    odrzuc: ['.osano-cm-denyAll'],
    ustawienia: ['.osano-cm-manage'] },
  { nazwa: 'Axeptio', korzen: '#axeptio_overlay',
    odrzuc: ['#axeptio_btn_dismiss'] },
  { nazwa: 'Klaro', korzen: '.klaro',
    odrzuc: ['.cn-decline', '.cm-btn-decline'] },
  { nazwa: 'Cookie Notice', korzen: '#cookie-notice',
    odrzuc: ['#cn-refuse-cookie'] },
  { nazwa: 'WebToffee', korzen: '#cookie-law-info-bar',
    odrzuc: ['#wt-cli-reject-btn'] },
  { nazwa: 'CookieFirst', korzen: '#cookiefirst-root',
    odrzuc: ['[data-cookiefirst-action="reject"]'] },
  { nazwa: 'consentmanager', korzen: '#cmpwrapper', cien: true,
    odrzuc: ['.cmpboxbtnno'] },
  // Duże serwisy z własnymi oknami zgody.
  { nazwa: 'Google', odrzuc: ['#W0wltc'] },
  { nazwa: 'YouTube', korzen: 'ytd-consent-bump-v2-lightbox', widoczne: true },
  { nazwa: 'Meta', odrzuc: ['[data-cookiebanner="accept_only_essential_button"]'] },
  { nazwa: 'X', korzen: '[data-testid="BottomBar"]' },
  { nazwa: 'LinkedIn', korzen: '#artdeco-global-alert-container', odrzuc: ['button[action-type="DENY"]'] },
  { nazwa: 'Amazon', korzen: '#sp-cc', odrzuc: ['#sp-cc-rejectall-link'] },
];

// Ramka z oknem zgody (np. Sourcepoint) ma w adresie jedno z tych słów; w innych ramkach nie działamy.
const RAMKA_ZGODY = /consent|cmp|cookie|gdpr|privacy|sourcepoint|didomi|onetrust|cookiebot|usercentrics|quantcast|trustarc|truste|iubenda|consensu|datenschutz|sp_message/i;

// Strony, które w całości są oknem zgody (np. consent.google.com).
const STRONA_ZGODY = /^(consent|guce)\./i;

const FRAZY = {
  // Odmowa: „Odrzuć wszystkie", „Tylko niezbędne", „Kontynuuj bez akceptowania" itp.
  odrzuc: new RegExp([
    // polski
    '^(odrzuc|odmow|odmawiam|nie zgadzam sie|nie wyrazam zgody|nie akceptuje|nie zezwalam|nie, dziekuje|nie dziekuje)',
    'tylko( na)? (niezbedn|wymagan|konieczn|podstawow|techniczn)',
    'bez (akceptowania|akceptacji|zgody|zgadzania sie)',
    // angielski
    '^(reject|decline|deny|refuse|disagree|opt out|no thanks|no, thanks|do not (accept|consent|agree|allow|sell|share)|i (do not|don\'t) (accept|agree|consent))',
    '(only|just)( (allow|accept|use|save|the|strictly))* (necessary|essential|required|functional)',
    '(necessary|essential|required)( cookies)? only',
    'continue without (accepting|agreeing|consent)',
    // niemiecki
    '^(alle )?(ablehnen|verweigern)',
    '^nur (notwendige|erforderliche|essenzielle|essentielle|technisch notwendige|funktionale)',
    '^(nicht zustimmen|widersprechen)',
    'ohne (zustimmung|einwilligung)',
    // francuski
    '^(tout )?refuser',
    '^(je refuse|non merci)',
    '^continuer sans accepter',
    '^(uniquement|seulement) (les )?(cookies )?(necessaires|essentiels|obligatoires)',
    // hiszpański
    '^(rechazar|denegar|no acepto)',
    '^solo (las |los )?(cookies )?(necesarias|necesarios|esenciales)',
    '^continuar sin aceptar',
    // włoski
    '^(rifiuta|rifiuto|non accetto)',
    '^solo (i )?(cookie )?(necessari|essenziali|tecnici)',
    '^continua senza accettare',
    // niderlandzki
    '^(alles )?(weigeren|afwijzen)',
    '^alleen (de )?(noodzakelijke|essentiele|functionele)',
    '^nee,? bedankt',
    // portugalski
    '^(rejeitar|recusar|nao aceito)',
    '^apenas (os )?(cookies )?(necessarios|essenciais)',
    // czeski i słowacki
    '^(odmitnout|odmietnut)',
    '^(pouze|jen) (nezbytne|nutne)',
    '^iba (nevyhnutne|potrebne)',
  ].join('|')),

  // Przycisk otwierający ustawienia („Dostosuj", „Zarządzaj", „More options"...). Słowa mówiące wprost o ustawieniach
  // liczą się w całym napisie; słowa-czasowniki („dostosuj", „personalizuj"...) tylko na jego początku, bo w środku
  // zdania to zwykle opis celu („Tworzenie profili w celu spersonalizowanych reklam"), a nie przycisk.
  ustawienia: new RegExp([
    'ustawien|preferencj|settings|preferences|einstellungen|impostazioni|instellingen|ajustes|preferencias|preferenze|voorkeuren|parametr|definicoes',
    '^(dostosuj|dostosowa|zarzadzaj|personaliz|konfiguruj|wiecej opcji|inne opcje|opcje zaawansowane|wiecej szczegolow)',
    '^(customi[sz]e|configure|manage (cookies|preferences|options|choices|consent)|more options|your choices|cookie options|privacy options)',
    '^(anpassen|verwalten|mehr optionen|individuell)',
    '^(personnaliser|gerer|plus d\'options)',
    '^(configurar|personalizar|gestionar|mas opciones)',
    '^(personalizza|gestisci|piu opzioni)',
    '^(aanpassen|beheren|meer opties)',
    '^(mais opcoes|gerir)',
    '^(opcje|szczegoly|options|details|show details|manage|optionen|opzioni|choisir)$',
  ].join('|')),

  // Przycisk zapisujący wybór po odznaczeniu opcji („Zapisz", „Potwierdź mój wybór", „Allow selection").
  zapisz: new RegExp([
    '^(zapisz|potwierdz|zatwierdz|zaakceptuj wybrane|akceptuj wybrane|zezwol na (wybor|wybrane|zaznaczone))',
    '^(save|confirm|apply|submit|accept (selected|selection|my choices|current)|allow (selection|selected))',
    '^(speichern|bestatigen|auswahl (bestatigen|speichern|erlauben|zulassen))',
    '^(enregistrer|valider|confirmer|accepter (la )?selection)',
    '^(guardar|confirmar|aceptar (la )?seleccion)',
    '^(salva|conferma|accetta (la )?selezione)',
    '^(opslaan|bevestigen|selectie (accepteren|opslaan))',
  ].join('|')),

  // Guard: przycisk związany z płatnością, logowaniem albo ofertą („dowiedz się więcej") nigdy nie jest przyciskiem zgód.
  // Niektóre serwisy łączą „odmowę" z subskrypcją: „Odrzucam zgody i płacę od 5,75 zł", „Reject all and subscribe",
  // „Odrzucam i chcę dowiedzieć się więcej" (WP: otwiera tylko ofertę płatną). Takiej decyzji nie podejmujemy za użytkownika.
  platne: /platn|plac[eiu]|\bzl\b|pln\b|€|\beur\b|subskry|abonament|prenumerat|subscri|\bpay\b|payment|premium|ad-?free|ad-?lite|bez reklam|per month|miesiac|\/ ?mo\b|zaloguj|log ?in\b|sign ?in\b|zarejestruj|register|\bkup\b|\bbuy\b|purchase|abonn|abbonar|suscri|dowiedz\w* sie wiecej|learn more|find out more|read more/,

  // Guard: tekst z „wszystkie" nigdy nie jest przyciskiem zapisu („Zapisz i zaakceptuj wszystkie").
  wszystkie: /wszystk|\ball\b|\balle\b|\balles\b|\btout|\btod[oa]s?\b|\btutt[oi]\b/,

  // Guard: przycisk akceptacji nigdy nie jest przyciskiem ustawień („Akceptuj ustawienia").
  akceptacja: /^(akcept|zaakcept|zgadzam|zgoda|zezwol|zezwalam|przyjmuje|przyjmij|accept|agree|allow|i agree|got it|ok$|okay|akzeptieren|alle akzeptieren|zustimmen|accepter|j'accepte|aceptar|acepto|accetta|accetto|akkoord|aceitar)/,

  // Nazwa opcji, której nie wolno odznaczać (a zwykle i tak nie da się jej wyłączyć).
  niezbedne: /niezbedn|wymagan|konieczn|zawsze (aktywn|wlaczon)|necessary|essential|required|always (active|on)|strictly|notwendig|erforderlich|obligatoire|necessaire|essentiel|necesari|esencial|necessari|essenziali|noodzakelijk|essencia/,
};

// Słowa, po których poznajemy, że to okno dotyczy zgód (liczone po normalizacji).
const SLOWA_ZGODY = /cookie|ciasteczk|consent|zgod|rodo|gdpr|prywatnos|privacy|datenschutz|confidentialit|privacidad|privacidade|riservatezza/;
// Słowa wymagane do schowania okna: sama „prywatność" bywa w oknach logowania.
const SLOWA_COOKIE = /cookie|ciasteczk/;
// Słowa wymagane przy oknach znalezionych tylko po przycisku odmowy (bez nakładki): tu nie wystarczy „prywatność" ani „zgoda".
const SLOWA_ZGODY_MOCNE = /cookie|ciasteczk|consent|gdpr|rodo|datenschutz/;
