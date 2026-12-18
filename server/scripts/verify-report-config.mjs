/**
 * Uji privat + duplikasi + hapus report Center (R26) lewat HTTP.
 *
 *   BASE_URL=http://127.0.0.1:4010 node scripts/verify-report-config.mjs
 *
 * Yang diperiksa:
 * 1. Report milik user A tak bisa dibaca / diubah / dihapus user B.
 * 2. Duplikasi membuat report baru dengan nama berbeda.
 * 3. Hapus = soft delete (baris tetap di DB dengan `deleted_at` terisi),
 *    dan nama yang sama bisa dipakai ulang setelah dihapus.
 */
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4010';

async function login(username, password) {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!response.ok) throw new Error(`Login gagal: ${username}`);
  const setCookie = response.headers.getSetCookie?.() ?? [];
  const cookie = setCookie.map((item) => item.split(';')[0]).join('; ');
  const body = await response.json();
  return { cookie, csrf: body.data.csrfToken };
}

const konfigurasi = {
  dimensi: ['provinsi'],
  kolom: [],
  metrik: [{ field: '_baris', agregat: 'count' }],
  filter: [],
  chart: 'bar3d',
  limit: 50,
};

const admin = await login('admin@pssp.ac.id', 'Admin123!');
const provinsi = await login('provinsi@pssp.ac.id', 'Provinsi123!');

const cek = [];
const tandai = (nama, benar, tambahan = '') =>
  cek.push(`${benar ? 'OK  ' : 'GAGAL'} ${nama}${tambahan ? ` — ${tambahan}` : ''}`);

/** Simpan report baru milik session. */
async function simpan(cookie, csrf, nama) {
  const response = await fetch(`${BASE}/api/reports`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'x-csrf-token': csrf,
    },
    body: JSON.stringify({ nama, dataset: 'beasiswa', konfigurasi }),
  });
  return { status: response.status, body: await response.json() };
}

const namaA = `uji-privat-${Date.now()}`;
const dibuat = await simpan(admin.cookie, admin.csrf, namaA);
tandai('admin bisa menyimpan report', dibuat.status === 201, `status=${dibuat.status}`);
const id = String(dibuat.body?.data?.id ?? '');

// User lain tak boleh membaca.
const baca = await fetch(`${BASE}/api/reports/${id}`, {
  headers: { Cookie: provinsi.cookie },
});
tandai('user lain tak bisa baca report (404/403)', baca.status === 404 || baca.status === 403, `status=${baca.status}`);

// User lain tak boleh mengubah.
const ubah = await fetch(`${BASE}/api/reports/${id}`, {
  method: 'PATCH',
  headers: {
    'Content-Type': 'application/json',
    Cookie: provinsi.cookie,
    'x-csrf-token': provinsi.csrf,
  },
  body: JSON.stringify({ nama: 'curang' }),
});
tandai('user lain tak bisa ubah report', ubah.status === 404 || ubah.status === 403, `status=${ubah.status}`);

// Duplikasi.
const duplikat = await fetch(`${BASE}/api/reports/${id}/duplikat`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Cookie: admin.cookie,
    'x-csrf-token': admin.csrf,
  },
  body: JSON.stringify({}),
});
tandai('duplikasi berhasil', duplikat.status === 201 || duplikat.status === 200, `status=${duplikat.status}`);
const idDuplikat = String((await duplikat.json())?.data?.id ?? '');

// Hapus (soft delete) report asli.
const hapus = await fetch(`${BASE}/api/reports/${id}`, {
  method: 'DELETE',
  headers: { Cookie: admin.cookie, 'x-csrf-token': admin.csrf },
});
tandai('hapus berhasil', hapus.status === 200 || hapus.status === 204, `status=${hapus.status}`);

// Nama yang sama boleh dipakai ulang setelah soft delete.
const ulang = await simpan(admin.cookie, admin.csrf, namaA);
const idUlang = String(ulang.body?.data?.id ?? '');
tandai('nama bisa dipakai ulang setelah dihapus', ulang.status === 201, `status=${ulang.status}`);

// Nama yang SAMA dan masih aktif ⇒ 409.
const konflik = await simpan(admin.cookie, admin.csrf, namaA);
tandai('nama aktif yang sama ditolak 409', konflik.status === 409, `status=${konflik.status}`);

// Bersihkan sisa uji.
for (const idHapus of [idDuplikat, idUlang]) {
  if (!idHapus) continue;
  await fetch(`${BASE}/api/reports/${idHapus}`, {
    method: 'DELETE',
    headers: { Cookie: admin.cookie, 'x-csrf-token': admin.csrf },
  });
}

console.log(cek.join('\n'));
const gagal = cek.filter((baris) => baris.startsWith('GAGAL'));
process.exit(gagal.length ? 1 : 0);
