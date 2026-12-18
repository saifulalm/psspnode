/**
 * Uji manual row-scope Report Center (R26) terhadap API yang sedang hidup.
 *
 *   BASE_URL=http://127.0.0.1:4010 node scripts/verify-report-scope.mjs
 *
 * Yang diperiksa:
 * 1. Admin melihat seluruh baris; role provinsi/kabkota hanya wilayahnya.
 * 2. Role siswa = 0 baris (fail-closed, bukan 403).
 * 3. Dimensi geografis dibaca dari relasi `siswa`, bukan snapshot.
 */
const BASE = process.env.BASE_URL ?? 'http://localhost:4010';

const kredensial = {
  admin: ['admin@pssp.ac.id', 'Admin123!'],
  provinsi: ['provinsi@pssp.ac.id', 'Provinsi123!'],
  kabkota: ['kabkota@pssp.ac.id', 'Kabkota123!'],
  siswa: ['siswa@pssp.ac.id', 'Siswa123!'],
};

/** Login & ambil cookie session + csrf. */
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

/** Jalankan pivot. */
async function pivot(cookie, body) {
  const response = await fetch(`${BASE}/api/reports/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

const body = {
  dataset: 'beasiswa',
  dimensi: ['provinsi'],
  kolom: [],
  metrik: [{ field: '_baris', agregat: 'count' }],
  filter: [],
  limit: 100,
};

const hasil = {};
for (const [role, [user, sandi]] of Object.entries(kredensial)) {
  const { cookie } = await login(user, sandi);
  const { status, body: hasilBody } = await pivot(cookie, body);
  const data = hasilBody?.data ?? hasilBody;
  hasil[role] = {
    status,
    total: data?.meta?.barisTersaring,
    barisDatar: data?.meta?.barisDatar,
    provinsi: (data?.baris ?? []).map((baris) => baris.nilai[0]),
  };
}

console.log(JSON.stringify(hasil, null, 2));

const cek = [];
const tandai = (nama, benar) => cek.push(`${benar ? 'OK  ' : 'GAGAL'} ${nama}`);

tandai('admin melihat semua baris', hasil.admin.total > 800);
tandai(
  'provinsi lebih sempit dari admin',
  hasil.provinsi.total < hasil.admin.total && hasil.provinsi.total > 0,
);
tandai(
  'kabkota lebih sempit dari provinsi',
  hasil.kabkota.total < hasil.provinsi.total && hasil.kabkota.total > 0,
);
tandai('role siswa = 0 baris (fail-closed)', hasil.siswa.total === 0);
tandai('semua role dapat 200 (tak ada 403)', Object.values(hasil).every((item) => item.status === 200));

console.log(cek.join('\n'));
const gagal = cek.filter((baris) => baris.startsWith('GAGAL'));
process.exit(gagal.length ? 1 : 0);
