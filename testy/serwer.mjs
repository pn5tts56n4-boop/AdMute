// Serwer atrap stron do testów. Chrome jest uruchamiany z --host-resolver-rules="MAP * 127.0.0.1", więc każda nazwa
// (także prawdziwe domeny reklamowe, banków czy YouTube) trafia tutaj i można sprawdzić, które żądania doszły.
import http from 'node:http';
import https from 'node:https';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const KATALOG = path.join(path.dirname(fileURLToPath(import.meta.url)), 'strony');
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

export function uruchomSerwer({ klucz, certyfikat }) {
  const trafienia = [];   // { host, sciezka }
  const obsluz = (schemat) => (zadanie, odpowiedz) => {
    const adres = new URL(zadanie.url, 'http://x');
    const host = (zadanie.headers.host || '').split(':')[0];
    const port = (zadanie.headers.host || '').split(':')[1] || '';
    trafienia.push({ host, sciezka: adres.pathname });
    const wyslij = (typ, tresc) => { odpowiedz.writeHead(200, { 'Content-Type': typ, 'Cache-Control': 'no-store' }); odpowiedz.end(tresc); };
    if (adres.pathname === '/ad.js') return wyslij('application/javascript', 'window.__zaladowane = window.__zaladowane || {}; window.__zaladowane[location.hostname] = 1;');
    if (adres.pathname === '/zasob.js') return wyslij('application/javascript', '');
    if (adres.pathname === '/piksel.gif') return wyslij('image/gif', GIF);
    if (adres.pathname === '/ramka.html') return wyslij('text/html; charset=utf-8', '<!doctype html><body>ramka');
    const plik = path.join(KATALOG, adres.pathname.replace(/^\/+/, '') || 'pusta.html');
    if (!plik.startsWith(KATALOG) || !existsSync(plik)) {
      odpowiedz.writeHead(404, { 'Content-Type': 'text/plain' });
      return odpowiedz.end('nie ma');
    }
    const tresc = readFileSync(plik, 'utf8').replaceAll('{{PORT}}', port).replaceAll('{{SCHEMAT}}', schemat);
    return wyslij('text/html; charset=utf-8', tresc);
  };
  const http1 = http.createServer(obsluz('http'));
  const http2 = https.createServer({ key: klucz, cert: certyfikat }, obsluz('https'));
  return new Promise((rozwiaz) => {
    http1.listen(0, '127.0.0.1', () => http2.listen(0, '127.0.0.1', () => rozwiaz({
      port: http1.address().port,
      portHttps: http2.address().port,
      trafienia,
      zamknij: () => { http1.close(); http2.close(); http1.closeAllConnections?.(); http2.closeAllConnections?.(); },
    })));
  });
}
