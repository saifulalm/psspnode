/**
 * Verifikasi LIVE visual 4D waktu (R28).
 *
 * Memastikan server mengirim matriks pivot yang bisa di-reshape jadi
 * volume 3D:
 * - kolom pivot bertipe `tahun` (sumbu waktu),
 * - nilai kolom terurut kronologis,
 * - sel `null` berarti tak ada baris (bukan 0),
 * - row-scope tetap fail-closed di jalur waktu.
 *
 * Jalankan: BASE_URL=http://localhost:4010 node scripts/verify-report-waktu.mjs
 */
const BASE = process.env.BASE_URL ?? 'http://localhost:4010';

const hasil = [];

/**
 * Catat hasil satu pemeriksaan.
 *
 * @param {string} nama Nama pemeriksaan.
 * @param {boolean} ok Lolos?
 * @param {string} detail Ringkasan.
 */
function catat(nama, ok, detail = '') {
  hasil.push({ nama, ok });
  console.log(`${ok ? 'OK  ' : 'GAGAL'} ${nama}${detail ? ` — ${detail}` : ''}`);
}

/**
 * Login dan simpan cookie session.
 *
 * @param {string} username Email user.
 * @param {string} password Password user.
 */
async function login(username, password) {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const cookie = (response.headers.getSetCookie?.() ?? [])
    .map((item) => item.split(';')[0])
    .join('; ');
  return { cookie, status: response.status };
}

/**
 * Jalankan query report.
 *
 * @param {string} cookie Cookie session.
 * @param {object} body Payload query.
 */
async function query(cookie, body) {
  const response = await fetch(`${BASE}/api/reports/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

// ── Query nyata: pembayaran per tahun akademik per provinsi ───────────────
const admin = await login('admin@pssp.ac.id', 'Admin123!');

const nyata = await query(admin.cookie, {
  dataset: 'pembayaran',
  dimensi: ['siswa.provinsi'],
  kolom: ['tahun_akademik'],
  metrik: [{ field: 'total_invoice', agregat: 'sum' }],
  filter: [],
});

catat(
  'query pivot waktu berhasil',
  nyata.status === 200,
  `status=${nyata.status}`,
);

const kolom = nyata.body?.data?.kolom?.[0];
const baris = nyata.body?.data?.baris ?? [];

catat(
  'kolom pivot membawa tipe `tahun` (sumbu waktu)',
  kolom?.tipe === 'tahun',
  `tipe=${kolom?.tipe}`,
);

const tahun = kolom?.nilai ?? [];
const urut = [...tahun].sort((a, b) => Number(a) - Number(b));
catat(
  'nilai kolom terurut kronologis',
  tahun.length > 1 && tahun.join(',') === urut.join(','),
  `${tahun.join(',')}`,
);

catat(
  'matriks punya beberapa entitas (sumbu X)',
  baris.length > 1,
  `${baris.length} entitas`,
);

// Sel null = tak ada baris, bukan 0.
let adaNull = false;
let adaNol = false;
for (const item of baris) {
  for (const angka of item.sel[0] ?? []) {
    if (angka === null) adaNull = true;
    if (angka === 0) adaNol = true;
  }
}
catat(
  'sel null di|praktek ada sebagai "tak ada baris"',
  adaNull,
  adaNull ? 'ditemukan' : 'tidak ada sel null pada data ini',
);

// ── Row-scope di jalur waktu ──────────────────────────────────────────────
const prov = await login('provinsi@pssp.ac.id', 'Provinsi123!');
const scoped = await query(prov.cookie, {
  dataset: 'pembayaran',
  dimensi: ['siswa.provinsi'],
  kolom: ['tahun_akademik'],
  metrik: [{ field: 'total_invoice', agregat: 'sum' }],
  filter: [],
});
const barisScoped = scoped.body?.data?.baris ?? [];
const semuaPapua = barisScoped.every((item) => item.nilai[0] === 'Papua');
catat(
  'row-scope provinsi di jalur waktu tetap sempit',
  scoped.status === 200 && barisScoped.length > 0 && semuaPapua,
  `entitas=${barisScoped.map((b) => b.nilai[0]).join(',')}`,
);

const siswa = await login('siswa@pssp.ac.id', 'Siswa123!');
const scopedSiswa = await query(siswa.cookie, {
  dataset: 'pembayaran',
  dimensi: ['siswa.provinsi'],
  kolom: ['tahun_akademik'],
  metrik: [{ field: 'total_invoice', agregat: 'sum' }],
  filter: [],
});
catat(
  'role siswa = 0 baris di jalur waktu (fail-closed)',
  scopedSiswa.status === 200 && (scopedSiswa.body?.data?.baris ?? []).length === 0,
  `status=${scopedSiswa.status}`,
);

// ── Total metrik = total invoice di DB (tak ada duplikasi) ────────────────
const totalServer = baris.reduce(
  (jumlah, item) => jumlah + Number(item.metrik?.[0] ?? 0),
  0,
);
const { PrismaClient } = await import('@prisma/client');
const prisma = new PrismaClient();
const agregat = await prisma.pembayaran.aggregate({
  _sum: { total_invoice: true },
  where: { deleted_at: null },
});
const totalDb = Number(agregat._sum.total_invoice ?? 0);
await prisma.$disconnect();
catat(
  'total metrik = total invoice di DB',
  Math.abs(totalServer - totalDb) < 1,
  `server=${totalServer} db=${totalDb}`,
);

// ── Ringkasan ─────────────────────────────────────────────────────────────
const lolos = hasil.filter((item) => item.ok).length;
console.log(`\n=== Ringkasan: ${lolos}/${hasil.length} pemeriksaan lolos ===`);
process.exit(lolos === hasil.length ? 0 : 1);