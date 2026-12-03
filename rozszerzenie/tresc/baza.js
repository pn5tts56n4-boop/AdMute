// Pierwszy skrypt każdej strony (tylko okno główne): zgłasza tłu nową stronę, żeby dziennik zdarzeń karty zaczął się od nowa.
(function () {
  if (window !== window.top) return;
  try {
    chrome.runtime.sendMessage({ typ: 'strona', host: CS.hostStrony() }).catch(() => {});
  } catch (e) { /* rozszerzenie zostało właśnie przeładowane */ }
})();
