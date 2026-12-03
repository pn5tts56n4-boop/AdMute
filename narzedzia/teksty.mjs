#!/usr/bin/env node
// Generuje rozszerzenie/_locales/{pl,en}/messages.json z jednej tabeli, żeby oba języki zawsze miały te same klucze.
// W tekstach {1} oznacza podstawienie (chrome.i18n.getMessage(klucz, wartosc)).
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const WYJSCIE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'rozszerzenie', '_locales');

// klucz: [polski, angielski]
const TEKSTY = {
  nazwaRozszerzenia: ['Czyste Strony', 'Clean Pages'],
  opisRozszerzenia: [
    'Odrzuca cookies, blokuje reklamy i śledzenie, wycisza reklamy wideo, chowa uciążliwe okna. Wszystko lokalnie.',
    'Rejects cookies, blocks ads and tracking, mutes video ads, hides annoying pop-ups. Everything stays on your device.',
  ],

  // panel ikony
  p_wlaczone_tytul: ['Włącz lub wyłącz rozszerzenie', 'Turn the extension on or off'],
  p_naStronie: ['Na tej stronie:', 'On this site:'],
  p_status_wylaczone: ['Rozszerzenie jest wyłączone.', 'The extension is turned off.'],
  p_status_strona_wylaczona: ['Na tej stronie rozszerzenie jest wyłączone.', 'The extension is off on this site.'],
  p_status_chroniona: [
    'Ta strona jest na liście chronionych (bank, płatności lub urząd), więc rozszerzenie niczego tu nie zmienia.',
    'This site is on the protected list (bank, payments or government), so the extension changes nothing here.',
  ],
  p_status_brak_strony: ['Na stronach przeglądarki rozszerzenie nie działa.', "The extension doesn't run on browser pages."],
  p_status_nic: ['Na tej stronie nic jeszcze nie trzeba było poprawiać.', 'Nothing has needed cleaning on this page yet.'],
  p_zablokowane: ['Zablokowane żądania reklam i śledzenia: {1}', 'Blocked ad and tracking requests: {1}'],
  p_oczyszczone: ['Oczyszczone linki: {1}', 'Cleaned links: {1}'],
  p_dziennik: ['Co zrobiono na tej stronie', 'What was done on this page'],
  p_problem: ['Coś nie działa', "Something's broken"],
  p_ukryj: ['Ukryj element', 'Hide an element'],
  p_ustawienia: ['Ustawienia', 'Settings'],
  p_wesprzyj: ['Wesprzyj projekt', 'Support the project'],
  p_problem_info: [
    'Wyłącz wybrane moduły tylko na tej stronie, odśwież ją i sprawdź, który przeszkadzał.',
    'Turn modules off on this site only, reload it and see which one was the culprit.',
  ],
  p_odswiez: ['Odśwież stronę', 'Reload page'],
  p_zglos: ['Zgłoś problem', 'Report a problem'],

  // dziennik zdarzeń
  z_cookies_odrzucono: ['Odrzucono zgody na cookies ({1})', 'Rejected cookie consent ({1})'],
  z_cookies_zapisano: ['Odznaczono opcje i zapisano wybór ({1})', 'Unticked options and saved the choice ({1})'],
  z_cookies_ukryto: ['Schowano baner, którego nie da się odrzucić ({1})', "Hid a banner that can't be rejected ({1})"],
  z_wideo_wyciszono: ['Wyciszono reklamę wideo', 'Muted a video ad'],
  z_wideo_przyspieszono: ['Przyspieszono reklamę wideo', 'Sped up a video ad'],
  z_ukryto_reklamy: ['Ukryto elementy reklamowe: {1}', 'Hid ad elements: {1}'],
  z_ukryto_uciazliwosci: ['Ukryto uciążliwe okna i elementy: {1}', 'Hid annoying pop-ups and elements: {1}'],
  z_ukryto_wlasne: ['Ukryto elementy wybrane przez Ciebie: {1}', 'Hid elements you picked: {1}'],
  z_ukryto_newsletter: ['Schowano okno z zapisem na newsletter: {1}', 'Hid a newsletter pop-up: {1}'],

  // wybór elementu
  wybor_podpowiedz: [
    'Kliknij element, który chcesz ukryć. Strzałka ↑ zaznacza szerszy, ↓ węższy, Esc anuluje.',
    'Click the element you want to hide. ↑ selects a wider one, ↓ a narrower one, Esc cancels.',
  ],
  wybor_ukryto: ['Element ukryty.', 'Element hidden.'],
  wybor_cofnij: ['Cofnij', 'Undo'],

  // moduły (panel i ustawienia)
  m_cookies: ['Zgody na cookies', 'Cookie consents'],
  md_cookies: [
    'Odrzuca opcjonalne zgody i zostawia tylko niezbędne. Nigdy nie klika „Akceptuj".',
    'Rejects optional consents and keeps only the necessary ones. Never clicks “Accept”.',
  ],
  m_reklamy: ['Reklamy i śledzenie', 'Ads and tracking'],
  md_reklamy: [
    'Blokuje znane sieci reklamowe i śledzące (EasyList, EasyPrivacy) oraz chowa puste miejsca po reklamach.',
    'Blocks known ad and tracking networks (EasyList, EasyPrivacy) and hides empty ad slots.',
  ],
  m_linki: ['Czyste linki', 'Clean links'],
  md_linki: [
    'Usuwa z adresów parametry śledzące (utm_*, fbclid, gclid i podobne) przed załadowaniem strony.',
    'Strips tracking parameters (utm_*, fbclid, gclid and similar) from addresses before the page loads.',
  ],
  m_wideo: ['Reklamy wideo (YouTube)', 'Video ads (YouTube)'],
  md_wideo: [
    'Wycisza dźwięk reklam na YouTube. Niczego nie blokuje w sieci, więc YouTube nie widzi blokera.',
    "Mutes ad sound on YouTube. Blocks nothing on the network, so YouTube can't see a blocker.",
  ],
  m_uciazliwosci: ['Uciążliwe okna i elementy', 'Annoying pop-ups and elements'],
  md_uciazliwosci: [
    'Chowa okna zapisu na newsletter, prośby o logowanie Google, zachęty do powiadomień i paski aplikacji.',
    'Hides newsletter pop-ups, Google sign-in prompts, notification nags and app banners.',
  ],

  // ustawienia
  o_tytul: ['Ustawienia', 'Settings'],
  o_poziom: ['Poziom ochrony', 'Protection level'],
  o_poziom_info: ['Gotowe zestawy ustawień. Szczegóły zmienisz poniżej.', 'Ready-made presets. You can fine-tune everything below.'],
  o_poziom_lekki: ['Lekki', 'Light'],
  o_poziom_lekki_opis: [
    'Cookies, czyste linki, uciążliwe okna i wyciszanie reklam wideo. Bez blokowania reklam i śledzenia.',
    'Cookies, clean links, annoying pop-ups and muting video ads. No ad and tracker blocking.',
  ],
  o_poziom_standard: ['Standard', 'Standard'],
  o_poziom_standard_opis: ['Wszystko poza czatami. Zalecany.', 'Everything except chat widgets. Recommended.'],
  o_poziom_scisly: ['Ścisły', 'Strict'],
  o_poziom_scisly_opis: [
    'Standard plus ukrywanie czatów i przyspieszanie reklam wideo. Częściej coś zepsuje.',
    'Standard plus hiding chat widgets and speeding up video ads. Breaks things more often.',
  ],
  o_moduly: ['Moduły', 'Modules'],
  o_wideo_tytul: ['Reklamy wideo', 'Video ads'],
  o_wideo_wyciszaj: ['Wyciszaj dźwięk reklamy', 'Mute ad sound'],
  o_wideo_przyspieszaj: ['Przyspieszaj reklamy (16×, eksperyment)', 'Speed up ads (16×, experimental)'],
  o_wideo_klikaj: ['Klikaj „Pomiń" automatycznie', 'Click “Skip” automatically'],
  o_wideo_klikaj_info: [
    'Wymaga uprawnienia „debugger": Chrome na chwilę pokaże pasek „rozpoczęto debugowanie". YouTube ignoruje kliknięcia ze skryptu, dlatego klik musi być prawdziwy.',
    'Needs the “debugger” permission: Chrome briefly shows a “started debugging” bar. YouTube ignores scripted clicks, so the click has to be real.',
  ],
  o_wideo_klikaj_odmowa: ['Uprawnienie nie zostało przyznane.', 'Permission was not granted.'],
  o_k_tytul: ['Co chować jako uciążliwe', 'What to hide as annoying'],
  o_k_nakladki: ['Okna z newsletterem i promocjami', 'Newsletter and promo pop-ups'],
  o_k_logowanieGoogle: ['Okno „Zaloguj się przez Google"', 'Google sign-in pop-up'],
  o_k_powiadomienia: ['Zachęty do powiadomień push', 'Push notification nags'],
  o_k_aplikacje: ['Paski „zainstaluj aplikację"', '“Install the app” banners'],
  o_k_czaty: ['Czaty i widżety pomocy', 'Chat and help widgets'],
  o_wyjatki_tytul: ['Wyjątki', 'Exceptions'],
  o_chron: ['Nic nie zmieniaj na stronach banków, płatności i urzędów', 'Change nothing on bank, payment and government sites'],
  o_chron_info: ['Chroni logowanie i płatności przed przypadkowym zepsuciem.', 'Protects logins and payments from accidental breakage.'],
  o_chron_lista: ['Pokaż listę chronionych domen', 'Show the list of protected domains'],
  o_wlasne_tytul: ['Własne wyjątki', 'Your exceptions'],
  o_wlasne_info: [
    'Domeny (np. mojbank.pl), na których rozszerzenie nic nie robi. Obejmują też poddomeny.',
    'Domains (e.g. mybank.com) where the extension does nothing. Subdomains included.',
  ],
  o_wlasne_placeholder: ['np. mojbank.pl', 'e.g. mybank.com'],
  o_wyjatek_blad: ['Wpisz poprawną domenę, np. mojbank.pl.', 'Enter a valid domain, e.g. mybank.com.'],
  o_dodaj: ['Dodaj', 'Add'],
  o_usun: ['Usuń', 'Remove'],
  o_wylaczone_tytul: ['Strony z wyłączonymi modułami', 'Sites with modules turned off'],
  o_wylaczone_info: [
    'Ustawiane przyciskiem „Coś nie działa" w panelu ikony.',
    'Set with the “Something’s broken” button in the toolbar popup.',
  ],
  o_wylaczone_cale: ['wszystko', 'everything'],
  o_pusto: ['Pusto.', 'Nothing here.'],
  o_ukryte_tytul: ['Ukryte elementy', 'Hidden elements'],
  o_ukryte_info: [
    'Elementy wskazane przyciskiem „Ukryj element" w panelu ikony.',
    'Elements picked with the “Hide an element” button in the toolbar popup.',
  ],
  o_dane_tytul: ['Dane', 'Data'],
  o_eksport: ['Eksportuj ustawienia', 'Export settings'],
  o_import: ['Importuj ustawienia', 'Import settings'],
  o_import_blad: ['Nie udało się wczytać pliku.', "Couldn't read the file."],
  o_import_ok: ['Ustawienia wczytane.', 'Settings imported.'],
  o_reset: ['Przywróć ustawienia domyślne', 'Restore default settings'],
  o_reset_pewny: ['Na pewno? Kliknij jeszcze raz', 'Sure? Click again'],
  o_stat_tytul: ['Statystyki', 'Statistics'],
  o_stat_info: ['Liczone tylko lokalnie, od instalacji.', 'Counted locally only, since installation.'],
  o_stat_cookies: ['Odrzucone zgody na cookies', 'Rejected cookie consents'],
  o_stat_cookies_ukryte: ['Schowane banery nie do odrzucenia', "Hidden banners that can't be rejected"],
  o_stat_wideo: ['Wyciszone lub przyspieszone reklamy wideo', 'Muted or sped-up video ads'],
  o_stat_elementy: ['Schowane elementy', 'Hidden elements'],
  o_stat_zeruj: ['Wyzeruj statystyki', 'Reset statistics'],
  o_o_tytul: ['O rozszerzeniu', 'About'],
  o_o_tekst: [
    'Czyste Strony niczego nie wysyła w sieć: nie ma kont, statystyk ani zdalnych skryptów. Ustawienia i liczniki zostają w tej przeglądarce.',
    'Clean Pages sends nothing over the network: no accounts, no analytics, no remote scripts. Settings and counters stay in this browser.',
  ],
  o_wersja: ['Wersja {1}', 'Version {1}'],
  o_listy: [
    'Listy blokowania: EasyList i EasyPrivacy (GPLv3+ lub CC BY-SA 3.0), zob. plik LISTY-LICENCJE.txt.',
    'Block lists: EasyList and EasyPrivacy (GPLv3+ or CC BY-SA 3.0), see LISTY-LICENCJE.txt.',
  ],
};

for (const [jezyk, indeks] of [['pl', 0], ['en', 1]]) {
  const wynik = {};
  for (const [klucz, wersje] of Object.entries(TEKSTY)) {
    const placeholders = {};
    // Dolar w tekście to w formacie Chrome „$$"; {n} zamieniamy na nazwany znacznik.
    const tekst = wersje[indeks].replace(/\$/g, '$$$$').replace(/\{(\d)\}/g, (_, n) => {
      placeholders[`p${n}`] = { content: `$${n}` };
      return `$P${n}$`;
    });
    wynik[klucz] = Object.keys(placeholders).length ? { message: tekst, placeholders } : { message: tekst };
  }
  const katalog = path.join(WYJSCIE, jezyk);
  mkdirSync(katalog, { recursive: true });
  writeFileSync(path.join(katalog, 'messages.json'), `${JSON.stringify(wynik, null, 2)}\n`);
}
console.log(`teksty: ${Object.keys(TEKSTY).length} kluczy w 2 językach`);
