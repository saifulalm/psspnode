/**
 * Uji keamanan isolated — memeriksa invariants row-scope pada endpoint
 * analytics dashboard. Dijalankan manual (bukan bagian test suite).
 *
 *Jalankan: node scripts/verify-scope-analytics.mjs
 */
import { prisma } from '../src/lib/prisma.js';
import { buildApp } from '../src/app.js';

const app = buildApp();

/** Basis URL API — default 4000 (legacy), bisa dioverride lewat env. */
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:4000';

async function login(username, password) {
  const response = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!response.ok) throw new Error(`Login gagal: ${username}`);
  // Semua cookie dikumpulkan — server butuh `pssp.sid` (sesi) DAN
  // `csrf_token`. Hanya mengambil cookie pertama akan kehilangan sesi.
  const setCookie = response.headers.getSetCookie?.() ?? [];
  const cookie = setCookie.map((item) => item.split(';')[0]).join('; ');
  const body = await response.json();
  return { cookie, permissions: body.data.permissions };
}

async function analytics(cookie, query = '') {
  const response = await fetch(`${BASE_URL}/api/dashboard/analytics${query}`, {
    headers: { Cookie: cookie },
  });
  return { status: response.status, body: await response.json() };
}

const admin = await login('admin@pssp.ac.id', 'Admin123!');
const prov = await login('provinsi@pssp.ac.id', 'Provinsi123!');
const kab = await login('kabkota@pssp.ac.id', 'Kabkota123!');

console.log('=== A. permissions payload ===');
console.log('admin.home   =', JSON.stringify(admin.permissions.home));
console.log('prov.home    =', JSON.stringify(prov.permissions.home));
console.log('kab.home     =', JSON.stringify(kab.permissions.home));
console.log('admin punya "siswa"?', 'siswa' in admin.permissions);
console.log('prov punya "siswa"? ', 'siswa' in prov.permissions);

// Cek tidak ada halaman role-only yang bocor ke role non-admin.
const adminOnly = ['users', 'roles', 'role_permissions', 'audit_log'];
for (const halaman of adminOnly) {
  const punyaProv = halaman in prov.permissions;
  console.log(`prov punya "${halaman}"?`, punyaProv, '(legacy: semua role punya users.list)');
}

console.log('\n=== B. row-scope analytics ===');
const provTanpaFilter = await analytics(prov.cookie);
console.log('prov tanpa filter  :', JSON.stringify({
  totalSiswa: provTanpaFilter.body.data?.totalSiswa,
  perProvinsi: provTanpaFilter.body.data?.perProvinsi?.map((r) => r.provinsi),
}));

const provFilterLain = await analytics(prov.cookie, '?provinsi=Jawa%20Barat');
console.log('prov filter JawaBarat:', JSON.stringify({
  totalSiswa: provFilterLain.body.data?.totalSiswa,
  perProvinsi: provFilterLain.body.data?.perProvinsi,
}));

const kabTanpaFilter = await analytics(kab.cookie);
console.log('kab tanpa filter   :', JSON.stringify({
  totalSiswa: kabTanpaFilter.body.data?.totalSiswa,
  perProvinsi: kabTanpaFilter.body.data?.perProvinsi?.map((r) => r.provinsi),
}));

const adminSemua = await analytics(admin.cookie);
console.log('admin semua        :', JSON.stringify({
  totalSiswa: adminSemua.body.data?.totalSiswa,
  perProvinsi: adminSemua.body.data?.perProvinsi?.map((r) => r.provinsi),
}));

console.log('\n=== C. tanpa login ===');
const tanpaLogin = await fetch(`${BASE_URL}/api/dashboard/analytics`);
console.log('status =', tanpaLogin.status, '(harus 401)');

console.log('\n=== D. role tak dikenal (fail-closed) ===');
const { isAllowed } = await import('@pssp/shared');
console.log("isAllowed('hacker','siswa','list') =", isAllowed('hacker', 'siswa', 'list'), '(harus false)');
console.log("isAllowed('hacker','home','list')   =", isAllowed('hacker', 'home', 'list'), '(harus false)');

console.log('\n=== E. ROLE_PAGES tak berubah vs legacy fixture ===');
const { ROLE_PAGES } = await import('@pssp/shared');
const fs = await import('node:fs');
const fixture = JSON.parse(
  fs.readFileSync(new URL('../../docs/legacy-acl-matrix.json', import.meta.url), 'utf8'),
);
let cocok = true;
for (const [role, pages] of Object.entries(ROLE_PAGES)) {
  if (JSON.stringify(pages) !== JSON.stringify(fixture[role])) {
    cocok = false;
    console.log('BEDA pada role', role);
  }
}
console.log('ROLE_PAGES identik dengan fixture legacy:', cocok);

await prisma.$disconnect();
process.exit(0);
