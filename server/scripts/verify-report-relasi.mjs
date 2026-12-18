/**
 * Verifikasi LIVE engine relasi Report Center (R27).
 *
 * Menjalankan query nyata ke server hidup dengan data PostgreSQL sungguhan:
 * - dimensi relasi naik (`siswa.provinsi`) dibaca dari tabel `siswa`,
 *   bukan snapshot `beasiswa.provinsi` yang bisa basi.
 * - metrik relasi anak (`siswa.pembayaran.total_invoice`) dijumlahkan
 *   di level baris anak.
 * - join by name (katalog `universitas`) cocok pada nama ternormalisasi.
 * - row-scope tetap fail-closed di jalur relasi.
 *
 * Jalankan: BASE_URL=http://localhost:4010 node scripts/verify-report-relasi.mjs
 */
import { PrismaClient } from '@prisma/client';

const BASE = process.env.BASE_URL ?? 'http://localhost:4000';
const prisma = new PrismaClient();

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
 * @param {string} email Email user.
 * @param {string} password Password user.
 */
async function login(email, password) {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: email, password }),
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

// ── Data nyata: ambil satu siswa beserta pembayaran & beacons ──────────────
const siswa = await prisma.siswa.findFirst({
  where: { deleted_at: null },
  include: {
    pembayaranSiswa: true,
    beasiswaSiswa: true,
  },
});
const pembayaran = siswa?.pembayaranSiswa ?? [];
const totalAnak = pembayaran.reduce((jumlah, item) => jumlah + Number(item.total_invoice ?? 0), 0);

// ── Dimensi naik: `siswa.provinsi` vs snapshot `beasiswa.provinsi` ─────────
const admin = await login('admin@pssp.ac.id', 'Admin123!');
const naik = await query(admin.cookie, {
  dataset: 'beasiswa',
  dimensi: ['siswa.provinsi'],
  kolom: [],
  metrik: [{ field: '_baris', agregat: 'count' }],
  filter: [],
});

const barisNaik = naik.body?.data?.baris ?? [];
const labelNaik = barisNaik.map((baris) => baris.nilai[0]);
const adaSnapshot = labelNaik.some((label) => String(label).startsWith('Provinsi '));

catat(
  'dimensi relasi naik terbaca dari tabel siswa',
  naik.status === 200 && barisNaik.length > 0,
  `${barisNaik.length} baris`,
);
catat(
  'label snapshot basi tak bocor ke dimensi relasi',
  !adaSnapshot,
  adaSnapshot ? `ada label "Provinsi ..."` : 'bersih',
);

// Bandingkan dengan snapshot natively: hitung berapa baris beda.
const snapshot = await query(admin.cookie, {
  dataset: 'beasiswa',
  dimensi: ['provinsi'],
  kolom: [],
  metrik: [{ field: '_baris', agregat: 'count' }],
  filter: [],
});
const barisSnapshot = snapshot.body?.data?.baris ?? [];
catat(
  'snapshot native tetap tersedia (parity R26)',
  snapshot.status === 200 && barisSnapshot.length > 0,
  `${barisSnapshot.length} baris`,
);

// ── Metrik anak: jumlahkan di level baris anak ────────────────────────────
const anak = await query(admin.cookie, {
  dataset: 'beasiswa',
  dimensi: ['siswa.provinsi'],
  kolom: [],
  metrik: [{ field: 'siswa.pembayaran.total_invoice', agregat: 'sum' }],
  filter: [],
});
const barisAnak = anak.body?.data?.baris ?? [];
const totalAnakServer = barisAnak.reduce(
  (jumlah, baris) => jumlah + Number(baris.metrik[0] ?? 0),
  0,
);
catat(
  'metrik relasi anak teragregasi (sum di level baris anak)',
  anak.status === 200 && totalAnakServer > 0,
  `server=${totalAnakServer}`,
);

// Cross-check langsung ke DB: total seluruh baris pembayaran di DB.
const totalDb = await prisma.pembayaran.aggregate({
  _sum: { total_invoice: true },
  where: { deleted_at: null },
});
const sumDb = Number(totalDb._sum.total_invoice ?? 0);
catat(
  'total metrik anak = total invoice di DB',
  Math.abs(totalAnakServer - sumDb) < 1,
  `server=${totalAnakServer} db=${sumDb}`,
);

// ── Dimensi dari sisi anak ditolak (422) ──────────────────────────────────
const ditolak = await query(admin.cookie, {
  dataset: 'beasiswa',
  dimensi: ['siswa.pembayaran.total_invoice'],
  kolom: [],
  metrik: [{ field: '_baris', agregat: 'count' }],
  filter: [],
});
catat(
  'field sisi anak ditolak sebagai dimensi',
  ditolak.status === 422,
  `status=${ditolak.status}`,
);

// ── Join by name: katalog universitas ────────────────────────────────────
const katalog = await query(admin.cookie, {
  dataset: 'beasiswa',
  dimensi: ['katalog.negara'],
  kolom: [],
  metrik: [{ field: '_baris', agregat: 'count' }],
  filter: [],
});
const barisKatalog = katalog.body?.data?.baris ?? [];
const totalNegara = barisKatalog.reduce(
  (jumlah, baris) => jumlah + Number(baris.metrik[0] ?? 0),
  0,
);
const negeraAda = barisKatalog.some((baris) => baris.nilai[0] && baris.nilai[0] !== '—');
catat(
  'join by name katalog menghasilkan label negara',
  katalog.status === 200 && negeraAda && totalNegara > 0,
  `${barisKatalog.length} label`,
);

// ── Row-scope fail-closed di jalur relasi ─────────────────────────────────
const prov = await login('provinsi@pssp.ac.id', 'Provinsi123!');
const provQuery = await query(prov.cookie, {
  dataset: 'beasiswa',
  dimensi: ['siswa.provinsi'],
  kolom: [],
  metrik: [{ field: '_baris', agregat: 'count' }],
  filter: [],
});
const barisProv = provQuery.body?.data?.baris ?? [];
const totalProv = barisProv.reduce(
  (jumlah, baris) => jumlah + Number(baris.metrik[0] ?? 0),
  0,
);
const semuaPapua = barisProv.every((baris) => baris.nilai[0] === 'Papua');
catat(
  'row-scope provinsi di jalur relasi tetap sempit',
  provQuery.status === 200 && totalProv > 0 && semuaPapua,
  `total=${totalProv} label=${JSON.stringify(barisProv.map((b) => b.nilai[0]))}`,
);

const siswaUser = await login('siswa@pssp.ac.id', 'Siswa123!');
const siswaQuery = await query(siswaUser.cookie, {
  dataset: 'beasiswa',
  dimensi: ['siswa.provinsi'],
  kolom: [],
  metrik: [{ field: '_baris', agregat: 'count' }],
  filter: [],
});
catat(
  'role siswa = 0 baris di jalur relasi (fail-closed)',
  siswaQuery.status === 200 && (siswaQuery.body?.data?.baris ?? []).length === 0,
  `status=${siswaQuery.status}`,
);

// ── Alamat ngawur ditolak 422 ────────────────────────────────────────────
const ngawur = await query(admin.cookie, {
  dataset: 'beasiswa',
  dimensi: ['siswa.tabel_hantu'],
  kolom: [],
  metrik: [{ field: '_baris', agregat: 'count' }],
  filter: [],
});
catat('alamat relasi ngawur ⇒ 422', ngawur.status === 422, `status=${ngawur.status}`);

// ── Ringkasan ─────────────────────────────────────────────────────────────
const lolos = hasil.filter((item) => item.ok).length;
console.log(`\n=== Ringkasan: ${lolos}/${hasil.length} pemeriksaan lolos ===`);

await prisma.$disconnect();
process.exit(lolos === hasil.length ? 0 : 1);
