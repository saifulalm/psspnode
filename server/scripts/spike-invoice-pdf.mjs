/**
 * Spikat — bangun PDF invoice dari payload API dev.
 *
 * Jalankan dari root monorepo:
 *   node server/scripts/spike-invoice-pdf.mjs      # ambil payload
 *   node node_modules/tsx/dist/cli.mjs server/scripts/spike-bangun-invoice-pdf.ts
 *
 * Output: <tmpdir>/spike/invoice-pdf/{satu,rekap}.pdf
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

/** Basis URL API dev (port 4010 pada checkout ini). */
const API = process.env.API_BASE ?? 'http://127.0.0.1:4010';
const OUT = join(tmpdir(), 'spike', 'invoice-pdf');
mkdirSync(OUT, { recursive: true });

/** Kredensial seed admin. */
const KREDENSIAL = { username: 'admin@pssp.ac.id', password: 'Admin123!' };

const login = await fetch(`${API}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(KREDENSIAL),
});
if (!login.ok) throw new Error(`login gagal: ${login.status}`);
const cookie = login.headers
  .getSetCookie()
  .map((c) => c.split(';')[0])
  .join('; ');

/** Ambil daftar pembayaran yang terlihat akun. */
const res = await fetch(`${API}/api/pembayaran?limit=200`, {
  headers: { Cookie: cookie },
});
if (!res.ok) throw new Error(`pembayaran gagal: ${res.status}`);
const payload = await res.json();
const semua = payload.data ?? [];
console.log('baris:', semua.length);

/**
 * Ambil rincian invoice tiap baris (bila ada).
 *
 * Rincian dibaca dari `server/data/invoice-rincian.json` — hanya baris
 * yang berkasnya ikut ter-ekstraksi yang punya angka.
 */
const rincian = {};
const baris = [];
for (const b of semua) {
  try {
    const r = await fetch(`${API}/api/pembayaran/${b.id}/rincian`, { headers: { Cookie: cookie } });
    if (!r.ok) continue;
    const data = (await r.json()).data;
    if (data?.tersedia) {
      rincian[b.id] = data;
      baris.push(b);
    }
  } catch {
    // Abaikan — baris tanpa rincian tak dipakai untuk sampel spike.
  }
}
console.log('dengan rincian terbaca:', baris.length);
if (baris.length === 0) throw new Error('tak ada baris dengan rincian terbaca');

// Batasi sampel — PDF rekap tak perlu hundreds baris; 5 invoice cukup
// untuk memeriksa kop per-bagian, daftar isi, dan paginasi.
const SAMPEL = Number(process.env.SAMPEL ?? 5);
const sampel = baris.slice(0, SAMPEL);

const muatan = { baris: sampel, rincian };
const target = join(OUT, 'payload.json');
writeFileSync(target, JSON.stringify(muatan, null, 2), 'utf-8');
console.log('payload ditulis:', target);
console.log('rincian terbaca:', Object.keys(rincian).length);
