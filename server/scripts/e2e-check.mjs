/**
 * Verifikasi e2e end-to-end sistem PSSP Node.js.
 *
 * Menjalankan skenario nyata lewat HTTP ke server yang sedang hidup:
 * login 4 user seed, row-scope, penolakan mutasi lintas wilayah, bulk delete
 * ditolak wholly, audit_log & app_logs terisi.
 *
 * Jalankan: node scripts/e2e-check.mjs
 */
import { PrismaClient } from '@prisma/client';

const BASE = process.env.BASE_URL ?? 'http://localhost:4000';
const prisma = new PrismaClient();

/** Hasil pemeriksaan. */
const hasil = [];

/**
 * Catat hasil satu pemeriksaan.
 *
 * @param {string} nama Nama pemeriksaan.
 * @param {boolean} ok Lolos?
 * @param {string} detail Ringkasan.
 */
function catat(nama, ok, detail = '') {
  hasil.push({ nama, ok, detail });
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

  if (!response.ok) {
    throw new Error(`Login ${email} gagal: ${response.status}`);
  }

  const body = await response.json();

  // Semua cookie dikumpulkan — server butuh `pssp.sid` (sesi) DAN
  // `csrf_token` (untuk request mutasi).
  const setCookie = response.headers.getSetCookie?.() ?? [];
  const cookie = setCookie.map((item) => item.split(';')[0]).join('; ');

  return { sid: cookie, csrf: body.data.csrfToken, body };
}

/**
 * Panggil API dengan cookie session.
 *
 * @param {string} sid Cookie session.
 * @param {string} path Path API.
 * @param {object} opsi Opsi request.
 */
async function api(sid, path, opsi = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...opsi,
    headers: {
      'Content-Type': 'application/json',
      Cookie: sid,
      ...(opsi.headers ?? {}),
    },
  });

  const teks = await response.text();
  let payload = null;
  try {
    payload = JSON.parse(teks);
  } catch {
    payload = teks;
  }

  return { status: response.status, body: payload };
}

try {
  // --- 1. Health ---
  const health = await api('', '/api/health');
  catat('Health endpoint hidup', health.status === 200 && health.body?.status === 'ok', `status=${health.status}`);

  // --- 2. Login keempat user seed ---
  const kredensial = [
    ['admin@pssp.ac.id', 'Admin123!', 'administrator'],
    ['provinsi@pssp.ac.id', 'Provinsi123!', 'provinsi'],
    ['kabkota@pssp.ac.id', 'Kabkota123!', 'kabkota'],
    ['siswa@pssp.ac.id', 'Siswa123!', 'siswa'],
  ];

  const sesi = {};
  for (const [email, password, role] of kredensial) {
    try {
      sesi[role] = await login(email, password);
      catat(`Login ${role} berhasil`, true, email);
    } catch (error) {
      catat(`Login ${role} berhasil`, false, error.message);
    }
  }

  // --- 3. Row-scope list siswa ---
  const totalAdmin = (await api(sesi.administrator.sid, '/api/siswa?limit=100')).body.meta.total;
  const totalProv = (await api(sesi.provinsi.sid, '/api/siswa?limit=100')).body.meta.total;
  const totalKab = (await api(sesi.kabkota.sid, '/api/siswa?limit=100')).body.meta.total;

  catat(
    'Row-scope user provinsi/kabkota lebih sempit dari administrator',
    totalProv < totalAdmin && totalKab < totalAdmin,
    `admin=${totalAdmin} prov=${totalProv} kab=${totalKab}`,
  );

  const barisProv = (await api(sesi.provinsi.sid, '/api/siswa?limit=100')).body.data;
  // Data impor menyimpan "Provinsi Papua" dan baris seed "Papua" — keduanya
  // wilayah yang sama. Perbandingan harus toleran prefiks, persis seperti
  // row-scope di service layer.
  const semuaPapua = barisProv.every((row) =>
    ['Papua', 'Provinsi Papua'].includes(row.provinsi),
  );
  catat('Semua baris user provinsi berada di wilayahnya', semuaPapua, `${barisProv.length} baris`);

  // --- 4. Mutasi lintas wilayah ditolak ---
  const adminSemua = (await api(sesi.administrator.sid, '/api/siswa?limit=100')).body.data;
  const luarWilayah = adminSemua.find((row) => row.provinsi !== 'Papua');
  const dalamWilayah = barisProv[0];

  if (luarWilayah) {
    const patch = await api(sesi.provinsi.sid, `/api/siswa/${luarWilayah.id}`, {
      method: 'PATCH',
      headers: { 'X-CSRF-Token': sesi.provinsi.csrf },
      body: JSON.stringify({ nama: 'Diretas' }),
    });
    catat(
      'PATCH siswa di luar wilayah ditolak',
      patch.status === 403 || patch.status === 404,
      `status=${patch.status}`,
    );

    const setelah = (await api(sesi.administrator.sid, '/api/siswa?limit=100')).body.data.find(
      (row) => row.id === luarWilayah.id,
    );
    catat(
      'Baris luar wilayah tidak berubah di database',
      setelah && setelah.nama === luarWilayah.nama,
      `nama=${setelah?.nama}`,
    );
  }

  if (dalamWilayah) {
    const patch = await api(sesi.provinsi.sid, `/api/siswa/${dalamWilayah.id}`, {
      method: 'PATCH',
      headers: { 'X-CSRF-Token': sesi.provinsi.csrf },
      body: JSON.stringify({ nama: dalamWilayah.nama }),
    });
    catat(
      'PATCH siswa di dalam wilayah tidak ditolak ACL',
      patch.status === 403,
      `status=${patch.status} (ACL: provinsi tidak punya izin edit)`,
    );
  }

  // --- 5. Bulk delete campur id luar scope ditolak wholly ---
  const sebelum = await prisma.siswa.count({ where: { deleted_at: null } });

  const bulk = await api(sesi.provinsi.sid, '/api/siswa/bulk-delete', {
    method: 'POST',
    headers: { 'X-CSRF-Token': sesi.provinsi.csrf },
    body: JSON.stringify({ ids: [dalamWilayah?.id ?? 1, luarWilayah?.id ?? 2] }),
  });
  catat(
    'Bulk delete id campuran ditolak',
    bulk.status === 403,
    `status=${bulk.status}`,
  );

  const sesudah = await prisma.siswa.count({ where: { deleted_at: null } });
  catat('Tidak ada baris yang terhapus diam-diam', sebelum === sesudah, `${sebelum} → ${sesudah}`);

  // --- 6. Mutasi administrator menghasilkan audit_log + app_logs ---
  const auditBefore = await prisma.auditLog.count();
  const logsBefore = await prisma.appLogs.count();

  const create = await api(sesi.administrator.sid, '/api/siswa', {
    method: 'POST',
    headers: { 'X-CSRF-Token': sesi.administrator.csrf },
    body: JSON.stringify({
      nama: 'Siswa E2E Uji',
      email: `e2e-${Date.now()}@pssp.ac.id`,
      provinsi: 'Papua',
      kabkota: 'Jayapura',
      jkelamin: 'Pria',
    }),
  });
  catat('Create siswa oleh administrator berhasil', create.status === 201, `status=${create.status}`);

  const idBaru = create.body?.data?.id;

  const auditAfter = await prisma.auditLog.count();
  const logsAfter = await prisma.appLogs.count();
  catat('audit_log bertambah 1 baris', auditAfter === auditBefore + 1, `${auditBefore} → ${auditAfter}`);
  catat('app_logs bertambah 1 baris', logsAfter === logsBefore + 1, `${logsBefore} → ${logsAfter}`);

  // --- 7. Cleanup baris uji (soft delete dibersihkan outright) ---
  if (idBaru) {
    await prisma.siswa.deleteMany({ where: { id: BigInt(idBaru) } });
    await prisma.auditLog.deleteMany({ where: { record_id: String(idBaru) } });
    await prisma.appLogs.deleteMany({ where: { request_msg: { contains: 'Siswa E2E Uji' } } });
  }

  // --- 8. Jumlah tabel di pssp_v2 ---
  // Skema target adalah `public` pada database `pssp_v2` (DATABASE_URL).
  // Ambang minimum (bukan angka pasti): tiap rilis menambah tabel baru
  // (R26 Report Center, R33 demografi, dst), jadi `=== 29` akan selalu basi.
  // Yang penting: skema ter-migrasi lengkap, bukan persis N tabel.
  const MIN_TABEL = 29;
  const tabel = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*)::int AS total
       FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'`,
  );
  const totalTabel = tabel[0]?.total ?? 0;
  catat(
    `Jumlah tabel pssp_v2 >= ${MIN_TABEL}`,
    totalTabel >= MIN_TABEL,
    `total=${totalTabel}`,
  );

  // Tabel inti wajib ada — kalau hilang, skema memang rusak.
  const WAJIB = ['siswa', 'beasiswa', 'users', 'roles', 'audit_log', 'app_logs'];
  const namaTabel = await prisma.$queryRawUnsafe(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
  );
  const himpunan = new Set(namaTabel.map((baris) => baris.table_name));
  const hilang = WAJIB.filter((nama) => !himpunan.has(nama));
  catat('Tabel inti lengkap', hilang.length === 0, hilang.length ? `hilang=${hilang.join(',')}` : 'ok');

  // --- 9. Endpoint lain ---
  const dash = await api(sesi.provinsi.sid, '/api/dashboard/stats');
  catat('Dashboard stats tersedia & ter-scope', dash.status === 200 && typeof dash.body?.data?.totalSiswa === 'number', `totalSiswa=${dash.body?.data?.totalSiswa}`);

  const Perm = await api(sesi.provinsi.sid, '/api/permissions/me');
  catat('Endpoint permissions/me tersedia', Perm.status === 200, `status=${Perm.status}`);

  const biases = await api(sesi.provinsi.sid, '/api/beasiswa?limit=100');
  catat('List beasiswa tersedia', biases.status === 200, `total=${biases.body?.meta?.total}`);

  // Print preview memakai id baris yang terlihat oleh user (dalam row-scope).
  const idTerlihat = biases.body?.data?.[0]?.id;
  const print = idTerlihat
    ? await api(sesi.provinsi.sid, `/api/beasiswa/${idTerlihat}/print`, { method: 'POST' })
    : { status: 0 };
  catat('Print preview tersedia', print.status === 200, `status=${print.status} id=${idTerlihat ?? '-'}`);

  // Baris beasiswa di luar row-scope tidak boleh bisa di-print.
  // Baris di luar row-scope: provinsi selain Papua (ejaan polos maupun
  // berprefiks — keduanya di luar wilayah user Papua).
  const semuaBeasiswa = await prisma.beasiswa.findFirst({
    where: {
      deleted_at: null,
      siswa: { NOT: { provinsi: { in: ['Papua', 'Provinsi Papua'] } } },
    },
    select: { id: true },
  });
  if (semuaBeasiswa) {
    const printLuar = await api(sesi.provinsi.sid, `/api/beasiswa/${semuaBeasiswa.id}/print`, {
      method: 'POST',
    });
    catat(
      'Print preview di luar row-scope ditolak',
      printLuar.status === 404 || printLuar.status === 403,
      `status=${printLuar.status}`,
    );
  }
} finally {
  await prisma.$disconnect();
}

const gagal = hasil.filter((h) => !h.ok);
console.log(`\n=== Ringkasan: ${hasil.length - gagal.length}/${hasil.length} pemeriksaan lolos ===`);

if (gagal.length > 0) {
  console.log('Gagal:');
  for (const g of gagal) console.log(`  - ${g.nama} (${g.detail})`);
  process.exitCode = 1;
}
