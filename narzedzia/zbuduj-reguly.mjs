#!/usr/bin/env node
// Buduje zestawy reguł declarativeNetRequest (rozszerzenie/reguly/*.json) z publicznych list EasyList i EasyPrivacy
// (licencja: GPLv3+ albo CC BY-SA 3.0, do wyboru; patrz rozszerzenie/LISTY-LICENCJE.txt).
//
// Z list bierzemy tylko reguły „domena razem z poddomenami" (||domena^), wiernie razem z opcjami typu żądania
// i „third-party". Reguły ze ścieżkami, wyrażeniami regularnymi i warunkami na stronę (domain=) pomijamy:
// bez obsługi wyjątków z list łatwo byłoby przez nie psuć strony.
//
// Użycie:  bash narzedzia/pobierz-listy.sh  (pobranie do narzedzia/cache), potem  node narzedzia/zbuduj-reguly.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const KATALOG = path.dirname(fileURLToPath(import.meta.url));
const CACHE = path.join(KATALOG, 'cache');
const WYJSCIE = path.join(KATALOG, '..', 'rozszerzenie', 'reguly');

// Ile domen mieści jedna reguła (dłuższe listy dzielimy na kilka reguł).
const DOMEN_W_REGULE = 2000;

const TYPY_ABP = {
  script: 'script', image: 'image', stylesheet: 'stylesheet', css: 'stylesheet', font: 'font', object: 'object',
  media: 'media', xmlhttprequest: 'xmlhttprequest', xhr: 'xmlhttprequest', subdocument: 'sub_frame', frame: 'sub_frame',
  ping: 'ping', other: 'other', websocket: 'websocket',
};
// Bez main_frame: wejście wprost na stronę reklamodawcy nie jest blokowane.
const WSZYSTKIE_TYPY = ['sub_frame', 'stylesheet', 'script', 'image', 'font', 'object', 'xmlhttprequest', 'ping', 'media', 'websocket', 'other'];

// Domeny, których nigdy nie blokujemy, nawet gdy leżą pod blokowaną domeną nadrzędną: okna zgód (ich blokada psuje
// strony i moduł cookies), logowanie, płatności, captcha, podstawowe CDN-y i osadzane odtwarzacze.
const NIGDY_NIE_BLOKUJ = [
  // okna zgód (CMP)
  'cookielaw.org', 'onetrust.com', 'cookiebot.com', 'usercentrics.eu', 'usercentrics.com', 'didomi.io', 'privacy-center.org',
  'privacy-mgmt.com', 'sourcepoint.com', 'sp-prod.net', 'consensu.org', 'iubenda.com', 'termly.io', 'osano.com', 'trustarc.com',
  'truste.com', 'cookieyes.com', 'cookie-script.com', 'cookiescript.info', 'cookiefirst.com', 'consentmanager.net',
  'cmp.quantcast.com', 'consent.google.com', 'fundingchoicesmessages.google.com', 'civiccomputing.com', 'axept.io',
  // logowanie, płatności, captcha
  'accounts.google.com', 'apis.google.com', 'gstatic.com', 'recaptcha.net', 'hcaptcha.com', 'challenges.cloudflare.com',
  'paypal.com', 'paypalobjects.com', 'stripe.com', 'stripe.network', 'braintreegateway.com', 'adyen.com', 'klarna.com',
  'przelewy24.pl', 'payu.pl', 'payu.com', 'blik.com', 'tpay.com', 'paynow.pl', 'dotpay.pl', 'connect.facebook.net',
  'platform.twitter.com', 'appleid.apple.com', 'login.microsoftonline.com', 'login.live.com', 'auth0.com', 'okta.com',
  // podstawowe zasoby i osadzane odtwarzacze
  'cloudflare.com', 'cdnjs.cloudflare.com', 'jsdelivr.net', 'unpkg.com', 'googleapis.com', 'googleusercontent.com', 'ytimg.com',
  'typekit.net', 'fontawesome.com', 'bootstrapcdn.com', 'jquery.com', 'youtube.com', 'youtube-nocookie.com', 'vimeo.com',
  'vimeocdn.com', 'twitch.tv', 'spotify.com', 'soundcloud.com', 'googletagmanager.com', 'gravatar.com', 'wp.com',
];

const rodzajeDomen = new Set(NIGDY_NIE_BLOKUJ);
const czyPoprawnaDomena = (d) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) && !/^\d+(\.\d+)+$/.test(d) && !d.includes('..');

// Zwraca { warianty: Map(domena -> Map(sygnatura -> {trzecia, typy})), wyjatki: Set(domena) }.
function wczytajListe(plik) {
  const warianty = new Map();
  const wyjatki = new Set();
  let wszystkich = 0;
  for (let linia of readFileSync(path.join(CACHE, plik), 'utf8').split(/\r?\n/)) {
    linia = linia.trim();
    if (!linia || linia[0] === '!' || linia[0] === '[') continue;
    wszystkich++;
    if (/#[@?$%]?#/.test(linia)) continue;   // reguły kosmetyczne
    if (linia.startsWith('@@')) {
      // Liczą się tylko wyjątki bezwarunkowe; te z domain= dotyczą wybranych stron, a document/elemhide nie dotyczą blokowania żądań.
      const w = linia.match(/^@@\|\|([a-z0-9.-]+)\^?(?:\$(.*))?$/i);
      if (w && !/(^|,)(domain=|document|elemhide|generichide|genericblock|popup|~?third-party)/i.test(w[2] || '')) wyjatki.add(w[1].toLowerCase());
      continue;
    }
    const m = linia.match(/^\|\|([a-z0-9][a-z0-9.-]*\.[a-z0-9-]+)\^(?:\$([a-z0-9,_-]+))?$/i);
    if (!m) continue;
    const domena = m[1].toLowerCase();
    if (!czyPoprawnaDomena(domena)) continue;
    const opis = opcjeNaSygnature(m[2] ? m[2].toLowerCase().split(',') : []);
    if (!opis) continue;
    const klucz = `${opis.trzecia ? 1 : 0}|${opis.typy.join(',')}`;
    if (!warianty.has(domena)) warianty.set(domena, new Map());
    warianty.get(domena).set(klucz, opis);
  }
  return { warianty, wyjatki, wszystkich };
}

function opcjeNaSygnature(opcje) {
  let trzecia = false;
  const typy = new Set();
  for (const o of opcje) {
    if (o === 'third-party' || o === '3p') trzecia = true;
    else if (o === 'important') continue;
    else if (o in TYPY_ABP) typy.add(TYPY_ABP[o]);
    else return null;   // opcja, której nie umiemy wiernie odwzorować: pomijamy całą regułę
  }
  return { trzecia, typy: [...typy].sort() };
}

// Zamienia warianty na reguły DNR. `zajete` to domeny z innych zestawów (nie powtarzamy ich).
function zbudujReguly(wczytane, poczatekId, zajete) {
  const grupy = new Map();   // sygnatura -> { opis, domeny }
  const wyjatki = new Set(wczytane.flatMap((l) => [...l.wyjatki]));
  let uzyte = 0;
  for (const lista of wczytane) {
    for (const [domena, warianty] of lista.warianty) {
      if (wyjatki.has(domena) || rodzajeDomen.has(domena) || zajete.has(domena)) continue;
      for (const [klucz, opis] of warianty) {
        if (!grupy.has(klucz)) grupy.set(klucz, { opis, domeny: new Set() });
        grupy.get(klucz).domeny.add(domena);
      }
      uzyte++;
    }
  }
  const reguly = [];
  const domenyWszystkie = new Set();
  let id = poczatekId;
  for (const klucz of [...grupy.keys()].sort()) {
    const { opis, domeny } = grupy.get(klucz);
    const lista = [...domeny].sort();
    lista.forEach((d) => domenyWszystkie.add(d));
    for (let i = 0; i < lista.length; i += DOMEN_W_REGULE) {
      const warunek = { requestDomains: lista.slice(i, i + DOMEN_W_REGULE) };
      if (opis.trzecia) warunek.domainType = 'thirdParty';
      warunek.resourceTypes = opis.typy.length ? opis.typy : WSZYSTKIE_TYPY;
      warunek.excludedRequestDomains = NIGDY_NIE_BLOKUJ;
      reguly.push({ id: id++, priority: 1, action: { type: 'block' }, condition: warunek });
    }
  }
  return { reguly, domeny: domenyWszystkie, uzyte };
}

// Dodatkowo: duże sieci reklamowe i śledzące, które listy blokują głównie regułami ze ścieżkami (zob. nagłówek pliku).
// Własny wybór; lista zawiera tylko domeny, które służą reklamie i śledzeniu, nie działaniu stron.
const DODATKOWE_REKLAMY = [
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'adservice.google.com', 'adservice.google.pl',
  'adservice.google.de', 'adservice.google.co.uk', 'adservice.google.fr', '2mdn.net', 'moatads.com', 'adsafeprotected.com',
  'doubleverify.com', 'amazon-adsystem.com', 'adsrvr.org', 'rubiconproject.com', 'pubmatic.com', 'openx.net', 'casalemedia.com',
  'smartadserver.com', 'adform.net', 'teads.tv', 'mgid.com', 'adnxs.com', 'criteo.com', 'criteo.net', 'taboola.com',
  'outbrain.com', 'media.net', 'adskeeper.com', 'revcontent.com', 'sharethrough.com', 'triplelift.com', 'gumgum.com',
  'yieldmo.com', '33across.com', 'bidswitch.net', 'contextweb.com', 'lijit.com', 'sovrn.com', 'indexww.com', 'ligatus.com',
  'zemanta.com', 'adition.com', 'connatix.com', 'onetag-sys.com', 'adocean.pl', 'adocean-global.com', 'gemius.pl', 'gemius.com',
];
const DODATKOWE_SLEDZENIE = [
  'google-analytics.com', 'analytics.google.com', 'stats.g.doubleclick.net', 'scorecardresearch.com', 'quantserve.com',
  'quantcount.com', 'hotjar.com', 'hotjar.io', 'mouseflow.com', 'crazyegg.com', 'fullstory.com', 'clarity.ms', 'segment.io',
  'segment.com', 'mixpanel.com', 'amplitude.com', 'heap.io', 'heapanalytics.com', 'krxd.net', 'bluekai.com', 'demdex.net',
  'everesttech.net', 'mathtag.com', 'rlcdn.com', 'id5-sync.com', 'liadm.com', 'agkn.com', 'exelator.com', 'adsymptotic.com',
  'bat.bing.com', 'px.ads.linkedin.com', 'snap.licdn.com', 'analytics.tiktok.com', 'ads-twitter.com', 'static.ads-twitter.com',
  'pixel.facebook.com', 'tr.snapchat.com', 'sc-static.net', 'nr-data.net',
];

// Zamienia własną listę domen na ten sam kształt, co wczytana lista (blokada w żądaniach firm trzecich, wszystkie typy).
function listaZDomen(domeny) {
  const warianty = new Map(domeny.map((d) => [d, new Map([['1|', { trzecia: true, typy: [] }]])]));
  return { warianty, wyjatki: new Set(), wszystkich: domeny.length };
}

// ---------- czyste linki ----------
// Parametry śledzące, które usuwamy z adresów (tylko takie, których nazwy nie mają innego, zwykłego zastosowania).
const PARAMETRY = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id', 'utm_name', 'utm_cid', 'utm_reader',
  'utm_viz_id', 'utm_pubreferrer', 'utm_swu', 'utm_brand', 'utm_social', 'utm_social-type',
  'fbclid', 'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'gad_source', 'gad_campaignid', 'msclkid', 'yclid', 'twclid', 'ttclid',
  'li_fat_id', 'igshid', 'igsh', 'srsltid', 'epik', 'rb_clickid', 'oly_anon_id', 'oly_enc_id', 'vero_id', 'vero_conv',
  'mc_cid', 'mc_eid', 'mkt_tok', '_hsenc', '_hsmi', '__hstc', '__hssc', '__hsfp', 'hsa_acc', 'hsa_cam', 'hsa_grp', 'hsa_ad',
  'hsa_src', 'hsa_tgt', 'hsa_kw', 'hsa_mt', 'hsa_net', 'hsa_ver', '_ga', '_gl', 'ga_source', 'ga_medium', 'ga_term',
  'ga_content', 'ga_campaign', 'ga_place', 'elqtrackid', 'elqtrack', 'elqaid', 'elqat', 'pk_campaign', 'pk_kwd', 'pk_source',
  'pk_medium', 'piwik_campaign', 'piwik_kwd', 'mtm_campaign', 'mtm_source', 'mtm_medium', 'mtm_keyword', 'mtm_content',
  'fb_action_ids', 'fb_action_types', 'fb_source', 'fb_ref', 'ref_src', 'ml_subscriber', 'ml_subscriber_hash',
  'ncid', 'ocid', 'wickedid', 's_kwcid',
];

// Każdy parametr ma własną, krótką regułę: wyrażenie regularne z wieloma nazwami naraz przekracza limit Chrome
// (2 KB po skompilowaniu) i cała reguła zostaje po cichu pominięta.
function regulyLinkow() {
  const wzor = (nazwa) => `^https?://[^#]*[?&]${nazwa}=`;
  const reguly = PARAMETRY.map((nazwa, i) => ({
    id: 10 + i,
    priority: 200,
    action: { type: 'redirect', redirect: { transform: { queryTransform: { removeParams: [nazwa] } } } },
    condition: { regexFilter: wzor(nazwa), resourceTypes: ['main_frame', 'sub_frame'], requestMethods: ['get'] },
  }));
  // Linki udostępniania YouTube mają w adresie identyfikator udostępniającego; usuwamy go tylko tam.
  for (const [i, nazwa] of ['si', 'pp'].entries()) {
    reguly.push({
      id: 500 + i,
      priority: 200,
      action: { type: 'redirect', redirect: { transform: { queryTransform: { removeParams: [nazwa] } } } },
      condition: { regexFilter: wzor(nazwa), requestDomains: ['youtube.com', 'youtu.be'], resourceTypes: ['main_frame'], requestMethods: ['get'] },
    });
  }
  return reguly;
}

// ---------- główna część ----------
mkdirSync(WYJSCIE, { recursive: true });
const zapisz = (nazwa, reguly) => writeFileSync(path.join(WYJSCIE, nazwa), JSON.stringify(reguly));

const easylist = wczytajListe('easylist.txt');
const easyprivacy = wczytajListe('easyprivacy.txt');

const reklamy = zbudujReguly([easylist, listaZDomen(DODATKOWE_REKLAMY)], 1000, new Set());
const sledzenie = zbudujReguly([easyprivacy, listaZDomen(DODATKOWE_SLEDZENIE)], 5000, reklamy.domeny);
zapisz('reklamy.json', reklamy.reguly);
zapisz('sledzenie.json', sledzenie.reguly);
zapisz('linki.json', regulyLinkow());

for (const [nazwa, lista, wynik] of [['reklamy (EasyList)', easylist, reklamy], ['sledzenie (EasyPrivacy)', easyprivacy, sledzenie]]) {
  console.log(`${nazwa}: linii ${lista.wszystkich}, domen w pliku ${lista.warianty.size}, wyjątków ${lista.wyjatki.size}, `
    + `użytych domen ${wynik.uzyte}, reguł DNR ${wynik.reguly.length}`);
}
console.log(`linki: ${PARAMETRY.length + 2} reguł`);
