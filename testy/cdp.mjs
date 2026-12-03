// Minimalny klient Chrome DevTools Protocol przez potok (fd 3/4). Chrome 158 ignoruje --load-extension, więc
// rozszerzenie wczytujemy poleceniem CDP Extensions.loadUnpacked (wymaga --enable-unsafe-extension-debugging).
import { spawn } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';

export const CHROME = process.env.TEST_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const pauza = (ms) => new Promise((r) => setTimeout(r, ms));

export class Chrome {
  constructor(proces) {
    this.proces = proces;
    this.nastepny = 1;
    this.oczekujace = new Map();
    this.sluchacze = new Set();
    this.bufor = '';
    this.dekoder = new StringDecoder('utf8');
    proces.stdio[4].on('data', (d) => this.#dane(d));
    proces.stdout.resume();   // bez odbierania wyjścia Chrome test by wisiał
    proces.stderr.resume();
  }

  static uruchom({ profil, argumenty = [] }) {
    const proces = spawn(CHROME, [
      '--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging',
      `--user-data-dir=${profil}`, '--no-first-run', '--no-default-browser-check', '--mute-audio',
      '--disable-background-networking', '--window-size=1280,900', ...(process.env.TEST_KONTENER === '1' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), ...argumenty,
    ], { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] });
    return new Chrome(proces);
  }

  #dane(kawalek) {
    this.bufor += this.dekoder.write(kawalek);
    let i;
    while ((i = this.bufor.indexOf('\0')) >= 0) {
      const tekst = this.bufor.slice(0, i);
      this.bufor = this.bufor.slice(i + 1);
      if (tekst) this.#obsluz(JSON.parse(tekst));
    }
  }

  #obsluz(m) {
    if (m.id !== undefined) {
      const o = this.oczekujace.get(m.id);
      this.oczekujace.delete(m.id);
      if (!o) return;
      if (m.error) o.odrzuc(new Error(`${o.metoda}: ${m.error.message}`));
      else o.rozwiaz(m.result);
    } else {
      for (const s of this.sluchacze) s(m);
    }
  }

  wyslij(metoda, parametry = {}, sessionId) {
    const id = this.nastepny++;
    const wiadomosc = { id, method: metoda, params: parametry };
    if (sessionId) wiadomosc.sessionId = sessionId;
    return new Promise((rozwiaz, odrzuc) => {
      this.oczekujace.set(id, { rozwiaz, odrzuc, metoda });
      this.proces.stdio[3].write(`${JSON.stringify(wiadomosc)}\0`);
    });
  }

  async otworz(url = 'about:blank') {
    const { targetId } = await this.wyslij('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.wyslij('Target.attachToTarget', { targetId, flatten: true });
    const karta = new Karta(this, targetId, sessionId);
    await karta.przygotuj();
    if (url !== 'about:blank') await karta.idz(url);
    return karta;
  }

  async zamknij() {
    try { await this.wyslij('Browser.close'); } catch (e) { /* Chrome i tak się zamyka */ }
    await Promise.race([new Promise((r) => this.proces.once('exit', r)), pauza(4000)]);
    if (this.proces.exitCode === null) this.proces.kill('SIGKILL');
  }
}

export class Karta {
  constructor(chrome, targetId, sessionId) {
    this.chrome = chrome;
    this.targetId = targetId;
    this.sessionId = sessionId;
    this.wyjatki = [];   // nieprzechwycone wyjątki i błędy konsoli tej karty
    chrome.sluchacze.add((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') this.wyjatki.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') this.wyjatki.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    });
  }

  wyslij(metoda, parametry = {}) { return this.chrome.wyslij(metoda, parametry, this.sessionId); }

  async przygotuj() {
    await this.wyslij('Page.enable');
    await this.wyslij('Runtime.enable');
  }

  // Przechodzi pod adres i czeka na załadowanie strony (po ewentualnych przekierowaniach).
  async idz(url, ms = 20000) {
    const zaladowano = new Promise((rozwiaz, odrzuc) => {
      const czas = setTimeout(() => { this.chrome.sluchacze.delete(sluchacz); odrzuc(new Error(`nie załadowano: ${url}`)); }, ms);
      const sluchacz = (m) => {
        if (m.sessionId === this.sessionId && m.method === 'Page.loadEventFired') {
          clearTimeout(czas);
          this.chrome.sluchacze.delete(sluchacz);
          rozwiaz();
        }
      };
      this.chrome.sluchacze.add(sluchacz);
    });
    zaladowano.catch(() => {});   // gdyby czas minął już w trakcie nawigacji, błąd zgłosimy dopiero poniżej
    const wynik = await this.wyslij('Page.navigate', { url });
    if (wynik.errorText) throw new Error(`${url}: ${wynik.errorText}`);
    await zaladowano;
  }

  async ew(wyrazenie) {
    const { result, exceptionDetails } = await this.wyslij('Runtime.evaluate', { expression: wyrazenie, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(`${exceptionDetails.exception?.description || exceptionDetails.text}\n  w: ${wyrazenie.slice(0, 200)}`);
    return result.value;
  }

  // Czeka, aż wyrażenie da prawdę (wyjątki w międzyczasie ignorujemy, strona może jeszcze się ładować); zwraca jego wartość.
  async czekaj(wyrazenie, ms = 8000, opis = wyrazenie) {
    const koniec = Date.now() + ms;
    let ostatnia;
    while (Date.now() < koniec) {
      try {
        ostatnia = await this.ew(wyrazenie);
        if (ostatnia) return ostatnia;
      } catch (e) {
        ostatnia = `wyjątek: ${e.message.split('\n')[0]}`;
      }
      await pauza(150);
    }
    throw new Error(`przekroczono czas oczekiwania na: ${opis} (ostatnio: ${JSON.stringify(ostatnia)})`);
  }

  async mysz(typ, x, y) {
    await this.wyslij('Input.dispatchMouseEvent', { type: typ, x, y, button: typ === 'mouseMoved' ? 'none' : 'left', clickCount: typ === 'mouseMoved' ? 0 : 1 });
  }

  async kliknij(x, y) {
    await this.mysz('mouseMoved', x, y);
    await this.mysz('mousePressed', x, y);
    await this.mysz('mouseReleased', x, y);
  }

  async zamknij() {
    await this.chrome.wyslij('Target.closeTarget', { targetId: this.targetId }).catch(() => {});
  }
}

export { pauza };
