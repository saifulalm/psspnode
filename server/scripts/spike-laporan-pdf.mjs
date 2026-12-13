/**
 * Spikat — ambil payload lembar provinsi dari API dev & simpan sebagai JSON.
 *
 * Jalankan dari root monorepo:
 *   node server/scripts/spike-laporan-pdf.mjs
 *
 * Output: <tmpdir>/spike/payload.json
 *
 * Env:
 *   API_BASE   — basis URL API dev (default http://127.0.0.1:4010)
 *   MODE       — `semua` (default) atau `provinsi`
 *   PROVINSI   — nama provinsi untuk mode `provinsi` (default Papua)
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

/** Basis URL API dev (port 4010 pada checkout ini). */
const API = process.env.API_BASE ?? 'http://127.0.0.1:4010';
/** Mode lembar: `semua` (lintas provinsi) atau `provinsi`. */
const MODE = process.env.MODE ?? 'semua';
/** Nama provinsi untuk mode `provinsi`. */
const PROVINSI = process.env.PROVINSI ?? 'Papua';
const OUT = join(tmpdir(), 'spike');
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

/** Susun query mode lembar. */
const query =
  MODE === 'semua'
    ? 'mode=semua'
    : `mode=provinsi&provinsi=${encodeURIComponent(PROVINSI)}`;

const res = await fetch(`${API}/api/dashboard/analytics/provinsi?${query}`, {
  headers: { Cookie: cookie },
});
if (!res.ok) throw new Error(`analytics gagal: ${res.status}`);
const payload = await res.json();
const lembar = payload.data;
console.log('provinsi:', lembar.provinsi, 'mode:', lembar.mode);
console.log('kpi:', JSON.stringify(lembar.kpi));

writeFileSync(join(OUT, 'payload.json'), JSON.stringify(lembar, null, 2), 'utf-8');
console.log('payload ditulis:', join(OUT, 'payload.json'));
