#!/usr/bin/env node
// Rysuje ikony rozszerzenia (rozszerzenie/ikony/16|32|48|128.png) bez żadnych bibliotek: zaokrąglony kwadrat
// z gradientem i białą „iskrą" (symbol czystości). Wygładzanie krawędzi przez uśrednianie podpróbek.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const WYJSCIE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'rozszerzenie', 'ikony');
const PODPROBKI = 4;

const tablicaCrc = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bufor) => {
  let c = 0xffffffff;
  for (const b of bufor) c = tablicaCrc[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function fragment(typ, dane) {
  const naglowek = Buffer.alloc(8);
  naglowek.writeUInt32BE(dane.length, 0);
  naglowek.write(typ, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([naglowek.subarray(4), dane])), 0);
  return Buffer.concat([naglowek, dane, crc]);
}
function png(rozmiar, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(rozmiar, 0);
  ihdr.writeUInt32BE(rozmiar, 4);
  ihdr[8] = 8; ihdr[9] = 6;   // 8 bitów na kanał, RGBA
  const wiersze = Buffer.alloc(rozmiar * (rozmiar * 4 + 1));
  for (let y = 0; y < rozmiar; y++) {
    wiersze[y * (rozmiar * 4 + 1)] = 0;
    rgba.copy(wiersze, y * (rozmiar * 4 + 1) + 1, y * rozmiar * 4, (y + 1) * rozmiar * 4);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), fragment('IHDR', ihdr),
    fragment('IDAT', deflateSync(wiersze, { level: 9 })), fragment('IEND', Buffer.alloc(0))]);
}

// Czy punkt (u, v) w kwadracie jednostkowym leży w zaokrąglonym kwadracie.
function wKwadracie(u, v, promien) {
  const qx = Math.abs(u - 0.5) - (0.5 - promien);
  const qy = Math.abs(v - 0.5) - (0.5 - promien);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - promien <= 0;
}
// Cztery ramiona „iskry": krzywa o wykładniku mniejszym od 1 daje wklęsłe boki.
const wIskrze = (dx, dy, r) => (Math.abs(dx) / r) ** 0.6 + (Math.abs(dy) / r) ** 0.6 <= 1;

function kolor(u, v) {
  if (!wKwadracie(u, v, 0.22)) return [0, 0, 0, 0];
  if (wIskrze(u - 0.45, v - 0.55, 0.32) || wIskrze(u - 0.76, v - 0.27, 0.12)) return [255, 255, 255, 255];
  const t = v;   // gradient od jasnego turkusu (góra) do ciemnego (dół)
  return [Math.round(20 + (15 - 20) * t), Math.round(184 + (118 - 184) * t), Math.round(166 + (110 - 166) * t), 255];
}

mkdirSync(WYJSCIE, { recursive: true });
for (const rozmiar of [16, 32, 48, 128]) {
  const bufor = Buffer.alloc(rozmiar * rozmiar * 4);
  for (let y = 0; y < rozmiar; y++) {
    for (let x = 0; x < rozmiar; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let i = 0; i < PODPROBKI; i++) {
        for (let j = 0; j < PODPROBKI; j++) {
          const [pr, pg, pb, pa] = kolor((x + (i + 0.5) / PODPROBKI) / rozmiar, (y + (j + 0.5) / PODPROBKI) / rozmiar);
          r += pr * pa; g += pg * pa; b += pb * pa; a += pa;
        }
      }
      const n = PODPROBKI * PODPROBKI;
      const o = (y * rozmiar + x) * 4;
      bufor[o] = a ? Math.round(r / a) : 0;
      bufor[o + 1] = a ? Math.round(g / a) : 0;
      bufor[o + 2] = a ? Math.round(b / a) : 0;
      bufor[o + 3] = Math.round(a / n);
    }
  }
  writeFileSync(path.join(WYJSCIE, `${rozmiar}.png`), png(rozmiar, bufor));
}
console.log('ikony: 16, 32, 48, 128');
