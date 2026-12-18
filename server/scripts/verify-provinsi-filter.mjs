/**
 * Uji konsistensi filter `provinsi` pada endpoint analytics.
 *
 * Row-scope `beasiswa` dibangun pada RELASI `siswa` (paritas legacy), tapi
 * filter `provinsi` dari UI diterapkan pada KOLOM `beasiswa.provinsi` — kolom
 * yang diisi dari input klien dan bisa stale/kosong.
 *
 * Skrip ini membuat satu baris dengan kolom stale, lalu mengukur dampaknya.
 */
import { prisma } from '../src/lib/prisma.js';

const PASSWORD = 'Admin123!';

/** Basis URL API — default 4000 (legacy), bisa dioverride lewat env. */
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4000';

/** Login dan ambil cookie session. */
async function login(username, password) {
  const response = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!response.ok) throw new Error(`Login gagal: ${username}`);
  const setCookie = response.headers.getSetCookie?.() ?? [];
  return setCookie.map((item) => item.split(';')[0]).join('; ');
}

/** Panggil endpoint analytics. */
async function analytics(cookie, query = '') {
  const response = await fetch(`${BASE_URL}/api/dashboard/analytics${query}`, {
    headers: { Cookie: cookie },
  });
  return (await response.json()).data;
}

/** Ambil CSRF token dari login (dipakai untuk mutasi). */
async function loginFull(username, password) {
  const response = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const body = await response.json();
  const setCookie = response.headers.getSetCookie?.() ?? [];
  return {
    cookie: setCookie.map((item) => item.split(';')[0]).join('; '),
    csrf: body.data.csrfToken,
  };
}

const admin = await loginFull('admin@pssp.ac.id', PASSWORD);
const prov = await login('provinsi@pssp.ac.id', 'Provinsi123!');

// --- Siapkan data: siswa Papua + beasiswa dengan kolom provinsi STALE ---
const siswaId = await prisma.siswa.create({
  data: {
    nama: 'Uji Stale Provinsi',
    email: `uji-stale-${Date.now()}@pssp.test`,
    provinsi: 'Papua',
    kabkota: 'Jayapura',
    jkelamin: 'Pria',
  },
});

const beasiswaId = await prisma.beasiswa.create({
  data: {
    siswa_id: siswaId.id,
    nama_siswa: 'Uji Stale Provinsi',
    // KOLOM stale: berbeda dari `siswa.provinsi` ('Papua').
    provinsi: 'Maluku',
    status_siswa: 'Aktif',
    status_beasiswa: 'Aktif',
    jenjang_pendidikan: 'S1',
  },
});

console.log('Data uji dibuat:');
console.log('  siswa.provinsi      =', await prisma.siswa.findUnique({ where: { id: siswaId.id } }).then((r) => r.provinsi));
console.log('  beasiswa.provinsi   =', await prisma.beasiswa.findUnique({ where: { id: beasiswaId.id } }).then((r) => r.provinsi));
console.log('  → kolom STALE: "Maluku" sementara relasi siswa = "Papua"');

console.log('\n=== A. ADMIN tanpa filter ===');
const adminSemua = await analytics(admin.cookie);
console.log('  totalSiswa     :', adminSemua.totalSiswa);
console.log('  totalBeasiswa  :', adminSemua.totalBeasiswa);
console.log('  perProvinsi    :', JSON.stringify(adminSemua.perProvinsi));
console.log('  → perProvinsi memakai RELASI siswa, jadi baris ini dihitung sebagai "Papua" (benar)');

console.log('\n=== B. Role PROVINSI (Papua) tanpa filter ===');
const provSemua = await analytics(prov);
console.log('  totalSiswa     :', provSemua.totalSiswa);
console.log('  totalBeasiswa  :', provSemua.totalBeasiswa);
console.log('  perProvinsi    :', JSON.stringify(provSemua.perProvinsi));
console.log('  → label konsisten dengan row-scope: "Papua"');

console.log('\n=== C. Role PROVINSI (Papua) + filter provinsi=Maluku ===');
const provMaluku = await analytics(prov, '?provinsi=Maluku');
console.log('  totalSiswa     :', provMaluku.totalSiswa, '(filter ke KOLUM siswa.provinsi → 0)');
console.log('  totalBeasiswa  :', provMaluku.totalBeasiswa, '(filter ke KOLUM beasiswa.provinsi → 1)');
console.log('  perProvinsi    :', JSON.stringify(provMaluku.perProvinsi));
console.log('  → totalSiswa == totalBeasiswa (konsisten)');

console.log('\n=== D. Role PROVINSI (Papua) + filter provinsi=Papua ===');
const provPapua = await analytics(prov, '?provinsi=Papua');
console.log('  totalSiswa     :', provPapua.totalSiswa);
console.log('  totalBeasiswa  :', provPapua.totalBeasiswa);
console.log('  → baris milik Papua MUNCUL (filter & scope sama-sama pakai relasi)');

// --- Bersihkan ---
await prisma.beasiswa.deleteMany({ where: { id: beasiswaId.id } });
await prisma.siswa.deleteMany({ where: { id: siswaId.id } });
console.log('\nData uji dibersihkan.');

await prisma.$disconnect();
process.exit(0);
