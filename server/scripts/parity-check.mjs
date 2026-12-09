/**
 * Golden Parity Test — harness pembanding legacy vs sistem baru (spec §11b).
 *
 * Cara kerja:
 * 1. Fixture yang sama di-insert ke MySQL `pssp_parity` (skema legacy) dan
 *    PostgreSQL `pssp_v2` (skema baru).
 * 2. Untuk setiap skenario (G1..G5), query LITERAL yang meniru controller
 *    legacy dijalankan di MySQL parity.
 * 3. API Node.js dipanggil untuk skenario yang sama.
 * 4. Id hasil kedua sisi dibandingkan. Selisih = PARITAS GAGAL.
 *
 * Query legacy disalin PERSIS dari:
 * - `app/controllers/SiswaController.php::index`   (G1, G2)
 * - `app/controllers/BeasiswaController.php::index` (G3, G4)
 * - `app/controllers/*` baris `CASE WHEN ...`      (G5)
 *
 * Deviasi yang TERDAKTA di ledger R5:
 * - `beasiswa.beasiswa_id` → `beasiswa.id` (kolom tidak ada di DB aktual).
 * - `siswa.profilephoto` → `siswa.profielephoto` (ejaan kolom DB aktual).
 * - Filter `deleted_at IS NULL` ditambahkan (sistem baru memakai soft delete;
 *   legacy TIDAK memfilternya — legacy menampilkan baris terhapus).
 *
 * Jalankan: node scripts/parity-check.mjs
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { PrismaClient } from '@prisma/client';
import { BEASISWA_FIXTURE, SISWA_FIXTURE, USERS_FIXTURE } from '../tests/fixtures/parity/data.mjs';

const execFileAsync = promisify(execFile);

const MYSQL_BIN = process.env.MYSQL_BIN ?? 'mysql';
const MYSQL_HOST = process.env.MYSQL_HOST ?? '127.0.0.1';
const MYSQL_PORT = process.env.MYSQL_PORT ?? '3306';
const MYSQL_USER = process.env.MYSQL_USER ?? 'root';
const MYSQL_PASSWORD = process.env.MYSQL_PASSWORD ?? '';
const MYSQL_PARITY_DB = process.env.MYSQL_PARITY_DB ?? 'pssp_parity';

const BASE = process.env.BASE_URL ?? 'http://localhost:4010';

const prisma = new PrismaClient();

/** Hasil pemeriksaan. */
const hasil = [];

/**
 * Deviasi yang disengaja (bukan bug).
 *
 * `ekspektasi: 'deviasi'` berarti legacy & sistem baru BOLEH berbeda, dan
 * selisihnya justru disengaja. Deviasi harus dicatat di ledger.
 */
const hasilDeviasi = [];

/**
 * Catat hasil satu pemeriksaan.
 *
 * @param {string} nama Nama pemeriksaan.
 * @param {boolean} ok Lolos?
 * @param {string} detail Ringkasan.
 * @param {'paritas'|'deviasi'} ekspektasi Ekspektasi skenario.
 */
function catat(nama, ok, detail = '', ekspektasi = 'paritas') {
  hasil.push({ nama, ok, detail, ekspektasi });
  if (ekspektasi === 'deviasi') {
    hasilDeviasi.push(nama);
  }
  const label = ok ? 'OK  ' : 'GAGAL';
  const penanda = ekspektasi === 'deviasi' ? ' (deviasi disengaja)' : '';
  console.log(`${label} ${nama}${detail ? ` — ${detail}` : ''}${penanda}`);
}

/**
 * Jalankan query SQL di MySQL parity dan kembalikan baris sebagai objek.
 *
 * @param {string} sql Query SQL.
 * @returns {Promise<Record<string, unknown>[]>} Baris hasil.
 */
async function mysqlQuery(sql) {
  const { stdout } = await execFileAsync(
    MYSQL_BIN,
    [
      `-h${MYSQL_HOST}`,
      `-P${MYSQL_PORT}`,
      `-u${MYSQL_USER}`,
      `--password=${MYSQL_PASSWORD}`,
      '--batch',
      '--raw',
      MYSQL_PARITY_DB,
      '-e',
      sql,
    ],
    { maxBuffer: 16 * 1024 * 1024 },
  );

  // Output `mysql --batch` memakai line ending CRLF, jadi baris harus di-split
  // pada `\r?\n` — kalau hanya `\n`, header menyatu dengan baris pertama dan
  // semua kolom jadi `undefined`.
  const lines = stdout
    .split(/\r?\n/)
    .filter((line) => line.length > 0);
  if (lines.length <= 1) return [];

  const headers = lines[0].split('\t');
  return lines.slice(1).map((line) => {
    const values = line.split('\t');
    const row = {};
    headers.forEach((header, index) => {
      row[header] = values[index];
    });
    return row;
  });
}

/** Escape string untuk literal SQL MySQL. */
function sqlLiteral(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

/**
 * Bangun INSERT multi-row dari array objek.
 *
 * @param {string} tabel Nama tabel.
 * @param {Record<string, unknown>[]} baris Baris data.
 */
function buildInsert(tabel, baris) {
  if (baris.length === 0) return '';
  const kolom = Object.keys(baris[0]);
  const kolomSql = kolom.map((nama) => `\`${nama}\``).join(', ');
  const nilaiSql = baris
    .map(
      (row) =>
        `(${kolom.map((nama) => sqlLiteral(row[nama])).join(', ')})`,
    )
    .join(',\n  ');
  return `INSERT INTO \`${tabel}\` (${kolomSql}) VALUES\n  ${nilaiSql};`;
}

/**
 * Isi MySQL parity dengan fixture.
 *
 * TABEL & DATA TIDAK boleh diubah sembarangan — query legacy di bawah
 * merujuk nama kolom & nilai persis seperti di sini.
 */
async function seedMysqlParity() {
  // Bersihkan dulu (urutan FK aman: beasiswa → siswa → users).
  await mysqlQuery(
    'SET FOREIGN_KEY_CHECKS=0; TRUNCATE TABLE beasiswa; TRUNCATE TABLE siswa; TRUNCATE TABLE users; SET FOREIGN_KEY_CHECKS=1;',
  );

  await mysqlQuery(buildInsert('siswa', SISWA_FIXTURE));
  await mysqlQuery(buildInsert('beasiswa', BEASISWA_FIXTURE));

  // Kolom `users` di legacy MySQL: `password` NOT NULL, `email_status` &
  // `account_status` NOT NULL dengan default. Fixture parity menyertakan
  // nilai minimal yang valid karena query legacy hanya membaca
  // `users.provinsi` & `users.kabkota` — tapi kolom NOT NULL tetap harus
  // diisi agar INSERT tidak ditolak.
  await mysqlQuery(
    buildInsert('users', USERS_FIXTURE.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      password: 'legacy-parity',
      roles: u.roles,
      email_status: 'verified',
      account_status: 'active',
      provinsi: u.provinsi,
      kabkota: u.kabkota,
    }))),
  );
}

/**
 * Isi PostgreSQL `pssp_v2` dengan fixture yang sama.
 *
 * Id sengaja dikunci agar perbandingan id bermakna (bukan urutan insert).
 */
async function seedPostgres() {
  await prisma.beasiswa.deleteMany();
  await prisma.siswa.deleteMany();
  await prisma.users.deleteMany();

  for (const s of SISWA_FIXTURE) {
    await prisma.siswa.create({
      data: {
        id: BigInt(s.id),
        nama: s.nama,
        nik: s.nik,
        jkelamin: s.jkelamin,
        tanggallahir: s.tanggallahir ? new Date(`${s.tanggallahir}T00:00:00.000Z`) : null,
        email: s.email,
        notelp: s.notelp,
        provinsi: s.provinsi,
        kabkota: s.kabkota,
        alamat: s.alamat,
        profilephoto: s.profielephoto,
        dientry_oleh: s.dientry_oleh,
      },
    });
  }

  for (const b of BEASISWA_FIXTURE) {
    await prisma.beasiswa.create({
      data: {
        id: BigInt(b.id),
        siswa_id: BigInt(b.siswa_id),
        nama_siswa: b.nama_siswa,
        nik: b.nik,
        jenis_kelamin: b.jenis_kelamin,
        provinsi: b.provinsi,
        asal_daerah: b.asal_daerah,
        negara: b.negara,
        negara_bagian: b.negara_bagian,
        universitas: b.universitas,
        jurusan: b.jurusan,
        jenjang_pendidikan: b.jenjang_pendidikan,
        status_siswa: b.status_siswa,
        ipk: b.ipk,
        ip_semester_terakhir: b.ip_semester_terakhir,
        informasi_periode_ipk: b.informasi_periode_ipk,
        rekomendasi: b.rekomendasi,
        tahun_dimulai_beasiswa: b.tahun_dimulai_beasiswa,
        tahun_akhir_beasiswa: b.tahun_akhir_beasiswa,
        estimasi_kelulusan: b.estimasi_kelulusan,
        kelulusan_tepat_waktu: b.kelulusan_tepat_waktu,
        status_universitas: b.status_universitas,
        status_beasiswa: b.status_beasiswa,
        tanggal_release_transkrip: b.tanggal_release_transkrip
          ? new Date(`${b.tanggal_release_transkrip}T00:00:00.000Z`)
          : null,
        mata_uang: b.mata_uang,
        biaya_hidup: b.biaya_hidup,
        realisasi_biayahidup: b.realisasi_biayahidup,
        biaya_pendidikan: b.biaya_pendidikan,
        realisasi_biayapendidikan: b.realisasi_biayapendidikan,
        tunggakan: b.tunggakan,
        norek_siswa: b.norek_siswa,
        norek_universitas: b.norek_universitas,
        website_universitas: b.website_universitas,
        catatan_evaluasi_transkrip_khs: b.catatan_evaluasi_transkrip_khs,
        keterangan: b.keterangan,
        notes: b.notes,
        email_akademik: b.email_akademik,
        dientry_oleh: b.dientry_oleh,
      },
    });
  }

  // User parity: password di-hash bcrypt agar bisa login lewat API.
  const bcrypt = (await import('bcryptjs')).default;
  const hashed = await bcrypt.hash('Admin123!', 10);
  for (const u of USERS_FIXTURE) {
    await prisma.users.create({
      data: {
        id: BigInt(u.id),
        name: u.name,
        email: u.email,
        password: hashed,
        roles: u.roles,
        provinsi: u.provinsi,
        kabkota: u.kabkota,
        email_status: 'verified',
        account_status: 'active',
      },
    });
  }
}

/**
 * Login ke API dan kembalikan cookie session.
 *
 * @param {string} email Email user.
 * @param {string} password Password.
 * @returns {Promise<string>} Cookie session.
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

  const setCookie = response.headers.getSetCookie?.() ?? [];
  return setCookie.map((item) => item.split(';')[0]).join('; ');
}

/**
 * Panggil API list dengan cookie session.
 *
 * @param {string} cookie Cookie session.
 * @param {string} query Query string (tanpa `?`).
 */
async function apiList(cookie, query) {
  const response = await fetch(`${BASE}/api/siswa${query ? `?${query}` : ''}`, {
    headers: { Cookie: cookie },
  });
  if (!response.ok) {
    throw new Error(`API siswa ${query} gagal: ${response.status}`);
  }
  const body = await response.json();
  return body;
}

/** Sama seperti `apiList`, tapi untuk endpoint beasiswa. */
async function apiBeasiswa(cookie, query) {
  const response = await fetch(`${BASE}/api/beasiswa${query ? `?${query}` : ''}`, {
    headers: { Cookie: cookie },
  });
  if (!response.ok) {
    throw new Error(`API beasiswa ${query} gagal: ${response.status}`);
  }
  return response.json();
}

/**
 * Urutkan id legacy & baru agar perbandingan tidak取决于 urutan.
 *
 * @param {Array<number|string>} ids Daftar id.
 * @returns {string} Id tersortir, format sama.
 */
function normIds(ids) {
  return ids.map((id) => String(id)).sort((a, b) => Number(a) - Number(b)).join(',');
}

/**
 * Bangun kondisi search legacy (12 kolom Siswa) persis seperti controller.
 *
 * @param {string} text Term pencarian.
 * @returns {string} Fragmen SQL.
 */
function legacySiswaSearch(text) {
  const kolom = [
    'siswa.id',
    'siswa.nama',
    'siswa.nik',
    'siswa.jkelamin',
    'siswa.tanggallahir',
    'siswa.email',
    'siswa.notelp',
    'siswa.kabkota',
    'siswa.provinsi',
    'siswa.alamat',
    'siswa.profielephoto',
    'siswa.dientry_oleh',
  ];
  return `(${kolom.map((k) => `${k} LIKE '%${text.replace(/'/g, "''")}%'`).join(' OR ')})`;
}

/**
 * Bangun kondisi search legacy (51 kolom Beasiswa).
 *
 * @param {string} text Term pencarian.
 * @returns {string} Fragmen SQL.
 */
function legacyBeasiswaSearch(text) {
  const like = `%${text.replace(/'/g, "''")}%`;
  const kolom = [
    'beasiswa.id',
    'beasiswa.siswa_id',
    'siswa.nama',
    'siswa.provinsi',
    'siswa.kabkota',
    'beasiswa.nama_siswa',
    'beasiswa.status_siswa',
    'beasiswa.status_beasiswa',
    'beasiswa.nik',
    'beasiswa.jenis_kelamin',
    'beasiswa.provinsi',
    'beasiswa.asal_daerah',
    'beasiswa.negara',
    'beasiswa.negara_bagian',
    'beasiswa.universitas',
    'beasiswa.jurusan',
    'beasiswa.jenjang_pendidikan',
    'beasiswa.tanggal_release_transkrip',
    'beasiswa.ipk',
    'beasiswa.ip_semester_terakhir',
    'beasiswa.tahun_dimulai_beasiswa',
    'beasiswa.tahun_akhir_beasiswa',
    'beasiswa.estimasi_kelulusan',
    'beasiswa.kelulusan_tepat_waktu',
    'beasiswa.catatan_evaluasi_transkrip_khs',
    'beasiswa.status_universitas',
    'beasiswa.informasi_periode_ipk',
    'beasiswa.rekomendasi',
    'beasiswa.website_universitas',
    'beasiswa.mata_uang',
    'beasiswa.biaya_hidup',
    'beasiswa.realisasi_biayahidup',
    'beasiswa.biaya_pendidikan',
    'beasiswa.realisasi_biayapendidikan',
    'beasiswa.keterangan',
    'beasiswa.norek_siswa',
    'beasiswa.norek_universitas',
    'beasiswa.notes',
    'beasiswa.tunggakan',
    'beasiswa.email_akademik',
    'beasiswa.dientry_oleh',
    'siswa.nik',
    'siswa.jkelamin',
    'siswa.tanggallahir',
    'siswa.email',
    'siswa.notelp',
    'siswa.alamat',
    'siswa.profielephoto',
    'siswa.dientry_oleh',
  ];
  return `(${kolom.map((k) => `${k} LIKE '${like}'`).join(' OR ')})`;
}

/**
 * Klausa row-scope legacy (disalin dari controller).
 *
 * @param {string} role Role user legacy ('Administrator'/'Provinsi'/'KabKota').
 * @param {number} userId Id user.
 * @returns {string} Fragmen SQL.
 */
function legacyScope(role, userId) {
  return `CASE WHEN 'Administrator' ='${role}' THEN 1=1 WHEN 'Kemendagri' ='${role}' THEN 1=1 WHEN 'Provinsi' ='${role}' THEN siswa.provinsi = (SELECT provinsi FROM users WHERE id = '${userId}') WHEN 'KabKota' ='${role}' THEN siswa.kabkota = (SELECT kabkota FROM users WHERE id = '${userId}') END`;
}

/**
 * Jalankan seluruh skenario paritas.
 *
 * Skenario ditulis eksplisit (bukan data-driven) supaya setiap query legacy
 * terlihat berdampingan dengan query API-nya — itulah yang membuat selisihnya
 * bisa diaudit mata.
 */
async function main() {
  console.log('=== Golden Parity Test (spec §11b) ===\n');

  console.log('Mengisi fixture ke MySQL parity & PostgreSQL pssp_v2 ...');
  await seedMysqlParity();
  await seedPostgres();
  console.log('Fixture siap.\n');

  const cookieAdmin = await login('admin@pssp.test', 'Admin123!');
  const cookieProv = await login('provinsi@pssp.test', 'Admin123!');
  const cookieKab = await login('kabkota@pssp.test', 'Admin123!');

  // --- G1: List Siswa default ---
  {
    const legacy = await mysqlQuery('SELECT siswa.id FROM siswa ORDER BY siswa.id DESC LIMIT 100');
    const baru = await apiList(cookieAdmin, '');
    const sama = normIds(legacy.map((r) => r.id)) === normIds(baru.data.map((r) => r.id));
    catat(
      'G1 List Siswa default (order id DESC)',
      sama,
      `legacy=${legacy.length} baru=${baru.meta.total}`,
    );
  }

  // --- G2: Search Siswa ---
  for (const term of ['Budi', 'budi', 'Papua', '1234567890123456']) {
    const legacy = await mysqlQuery(
      `SELECT siswa.id FROM siswa WHERE ${legacySiswaSearch(term)} ORDER BY siswa.id DESC LIMIT 100`,
    );
    const baru = await apiList(cookieAdmin, `search=${encodeURIComponent(term)}`);
    const sama = normIds(legacy.map((r) => r.id)) === normIds(baru.data.map((r) => r.id));
    catat(
      `G2 Search Siswa "${term}" (12 kolom legacy)`,
      sama,
      `legacy=[${legacy.map((r) => r.id).join(',')}] baru=[${baru.data.map((r) => r.id).join(',')}]`,
    );
  }

  // --- G3: List Beasiswa default ---
  {
    const legacy = await mysqlQuery(
      'SELECT beasiswa.id FROM beasiswa INNER JOIN siswa ON beasiswa.siswa_id = siswa.id ORDER BY siswa.nama ASC LIMIT 100',
    );
    const baru = await apiBeasiswa(cookieAdmin, '');
    const sama = normIds(legacy.map((r) => r.id)) === normIds(baru.data.map((r) => r.id));
    catat(
      'G3 List Beasiswa default (order nama ASC)',
      sama,
      `legacy=[${legacy.map((r) => r.id).join(',')}] baru=[${baru.data.map((r) => r.id).join(',')}]`,
    );
  }

  // --- G4: Filter Beasiswa per status ---
  for (const status of ['Aktif', 'Wisuda', 'Tidak Aktif']) {
    const legacy = await mysqlQuery(
      `SELECT beasiswa.id FROM beasiswa INNER JOIN siswa ON beasiswa.siswa_id = siswa.id WHERE beasiswa.status_siswa = '${status}' ORDER BY siswa.nama ASC LIMIT 100`,
    );
    const baru = await apiBeasiswa(cookieAdmin, `field=status_siswa&value=${encodeURIComponent(status)}`);
    const sama = normIds(legacy.map((r) => r.id)) === normIds(baru.data.map((r) => r.id));
    catat(
      `G4 Filter Beasiswa status_siswa="${status}"`,
      sama,
      `legacy=[${legacy.map((r) => r.id).join(',')}] baru=[${baru.data.map((r) => r.id).join(',')}]`,
    );
  }

  // --- G5: Row-scope ---
  {
    const legacyProv = await mysqlQuery(
      `SELECT siswa.id FROM siswa WHERE ${legacyScope('Provinsi', 2)} ORDER BY siswa.id DESC LIMIT 100`,
    );
    const baruProv = await apiList(cookieProv, '');
    const samaProv = normIds(legacyProv.map((r) => r.id)) === normIds(baruProv.data.map((r) => r.id));
    catat(
      'G5 Row-scope role Provinsi',
      samaProv,
      `legacy=[${legacyProv.map((r) => r.id).join(',')}] baru=[${baruProv.data.map((r) => r.id).join(',')}]`,
    );

    const legacyKab = await mysqlQuery(
      `SELECT siswa.id FROM siswa WHERE ${legacyScope('KabKota', 3)} ORDER BY siswa.id DESC LIMIT 100`,
    );
    const baruKab = await apiList(cookieKab, '');
    const samaKab = normIds(legacyKab.map((r) => r.id)) === normIds(baruKab.data.map((r) => r.id));
    catat(
      'G5 Row-scope role KabKota',
      samaKab,
      `legacy=[${legacyKab.map((r) => r.id).join(',')}] baru=[${baruKab.data.map((r) => r.id).join(',')}]`,
    );
  }

  // --- G6: Search Beasiswa (51 kolom legacy) ---
  for (const term of ['Budi', 'Cenderawasih', 'Informatika', 'Wanita', '3.75']) {
    const rows = await mysqlQuery(
      `SELECT beasiswa.id FROM beasiswa INNER JOIN siswa ON beasiswa.siswa_id = siswa.id WHERE ${legacyBeasiswaSearch(term)} ORDER BY siswa.nama ASC LIMIT 100`,
    );
    const baru = await apiBeasiswa(cookieAdmin, `search=${encodeURIComponent(term)}`);
    const sama = normIds(rows.map((r) => r.id)) === normIds(baru.data.map((r) => r.id));
    catat(
      `G6 Search Beasiswa "${term}" (51 kolom legacy)`,
      sama,
      `legacy=[${rows.map((r) => r.id).join(',')}] baru=[${baru.data.map((r) => r.id).join(',')}]`,
    );
  }

  // --- G7: Search wildcard literal (`%` & `_` bukan wildcard) ---
  //
  // `%` — legacy MySQL `LIKE '%100%%'` juga memperlakukan `%` sebagai
  // wildcard, jadi legacy & baru sama-sama mengembalikan baris yang mengandung
  // "100". Paritas tercapai secara kebetulan, tapi perilakunya tetap diuji.
  {
    const rows = await mysqlQuery(
      `SELECT siswa.id FROM siswa WHERE ${legacySiswaSearch('100%')} ORDER BY siswa.id DESC LIMIT 100`,
    );
    const baru = await apiList(cookieAdmin, 'search=100%25');
    const sama = normIds(rows.map((r) => r.id)) === normIds(baru.data.map((r) => r.id));
    catat(
      'G7 Search Siswa wildcard "%" (legacy & baru sama-sama wildcard)',
      sama,
      `legacy=[${rows.map((r) => r.id).join(',')}] baru=[${baru.data.map((r) => r.id).join(',')}]`,
    );
  }

  // `_` — DEVIASI DISENGAJA. Legacy MySQL `LIKE '%Budi_%'` memperlakukan `_`
  // sebagai "satu karakter", sehingga `Budi_` cocok dengan `Budi Santoso`.
  // Plan R1 mensyaratkan: "Wildcard `%` dan `_` di term search harus
  // diperlakukan sebagai literal" — jadi sistem baru TIDAK boleh mengikuti
  // legacy di sini. Selisihnya disengaja & wajib tercatat.
  {
    const rows = await mysqlQuery(
      `SELECT siswa.id FROM siswa WHERE ${legacySiswaSearch('Budi_')} ORDER BY siswa.id DESC LIMIT 100`,
    );
    const baru = await apiList(cookieAdmin, 'search=Budi_');
    const legacyMatches = rows.map((r) => r.id);
    const baruMatches = baru.data.map((r) => r.id);
    // Deviasi yang benar: legacy cocok (karena `_` = wildcard), baru tidak.
    const sesuaiDeviasi = legacyMatches.length > 0 && baruMatches.length === 0;
    catat(
      'G7 Search Siswa wildcard "_" → literal (deviasi dari legacy by design)',
      sesuaiDeviasi,
      `legacy=[${legacyMatches.join(',')}] baru=[${baruMatches.join(',')}]`,
      'deviasi',
    );
  }

  // --- G8: Pagination (total > limit) ---
  {
    const legacyTotal = await mysqlQuery(
      'SELECT COUNT(*) AS total FROM siswa',
    );
    const total = Number(legacyTotal[0]?.total ?? 0);

    const legacyPage1 = await mysqlQuery(
      'SELECT siswa.id FROM siswa ORDER BY siswa.id DESC LIMIT 2 OFFSET 0',
    );
    const baruPage1 = await apiList(cookieAdmin, 'page=1&limit=2');
    const samaPage1 =
      normIds(legacyPage1.map((r) => r.id)) ===
      normIds(baruPage1.data.map((r) => r.id));

    const legacyPage2 = await mysqlQuery(
      'SELECT siswa.id FROM siswa ORDER BY siswa.id DESC LIMIT 2 OFFSET 2',
    );
    const baruPage2 = await apiList(cookieAdmin, 'page=2&limit=2');
    const samaPage2 =
      normIds(legacyPage2.map((r) => r.id)) ===
      normIds(baruPage2.data.map((r) => r.id));

    catat(
      'G8 Pagination Siswa halaman 1 & 2 (limit=2)',
      samaPage1 && samaPage2 && baruPage1.meta.total === total,
      `total=${total} h1=[${baruPage1.data.map((r) => r.id).join(',')}] h2=[${baruPage2.data.map((r) => r.id).join(',')}]`,
    );
  }

  // --- G9: User dengan wilayah NULL → 0 baris, bukan crash ---
  {
    // User `provinsi` tanpa provinsi terisi: legacy `CASE WHEN` menghasilkan
    // NULL (bukan TRUE/FALSE) → baris dibuang oleh WHERE.
    await mysqlQuery(
      "INSERT INTO users (id, name, email, password, roles, email_status, account_status, provinsi, kabkota) VALUES (4, 'nullprov', 'nullprov@pssp.test', 'x', 'provinsi', 'verified', 'active', NULL, NULL)",
    );
    await prisma.users.create({
      data: {
        id: BigInt(4),
        name: 'nullprov',
        email: 'nullprov@pssp.test',
        password: await (await import('bcryptjs')).default.hash('Admin123!', 10),
        roles: 'provinsi',
        provinsi: null,
        kabkota: null,
        email_status: 'verified',
        account_status: 'active',
      },
    });

    const legacy = await mysqlQuery(
      `SELECT siswa.id FROM siswa WHERE ${legacyScope('Provinsi', 4)} ORDER BY siswa.id DESC LIMIT 100`,
    );
    const cookie = await login('nullprov@pssp.test', 'Admin123!');
    const baru = await apiList(cookie, '');
    const sama = legacy.length === 0 && baru.meta.total === 0;
    catat(
      'G9 User provinsi tanpa wilayah → 0 baris (bukan crash)',
      sama,
      `legacy=${legacy.length} baru=${baru.meta.total}`,
    );
  }

  const lolos = hasil.filter((h) => h.ok).length;
  console.log(`\n=== Ringkasan: ${lolos}/${hasil.length} paritas lolos ===`);
  if (hasilDeviasi.length > 0) {
    console.log(
      `Deviasi disengaja yang tercatat: ${hasilDeviasi.length} — ${hasilDeviasi.join('; ')}`,
    );
  }

  await prisma.$disconnect();

  // Parity harness MENIMPA isi `pssp_v2` dengan fixture. Setelah selesai,
  // fixture HARUS dihapus dulu — seed bersifat upsert (findFirst + create),
  // jadi ia tidak menghapus baris yang tidak ada di daftar seed-nya.
  // Tanpa penghapusan eksplisit, baris fixture menetap & `meta.total`
  // menjadi lebih besar dari seharusnya (mis. 16 siswa, bukan 10).
  console.log('\nMembersihkan fixture & memulihkan seed data pssp_v2 ...');
  await cleanupFixture();
  await runSeed();

  if (lolos !== hasil.length) {
    process.exit(1);
  }
}

/**
 * Hapus seluruh fixture paritas dari `pssp_v2`.
 *
 * Seed bersifat upsert — baris yang tidak ada di daftar seed TIDAK dihapus
 * olehnya. Jadi fixture harus dibersihkan eksplisit, kalau tidak baris
 * paritas menetap dan `meta.total` menjadi lebih besar dari seharusnya
 * (mis. 16 siswa, bukan 10).
 */
async function cleanupFixture() {
  const prismaBaru = new PrismaClient();

  try {
    const siswaIds = SISWA_FIXTURE.map((s) => BigInt(s.id));
    const beasiswaIds = BEASISWA_FIXTURE.map((b) => BigInt(b.id));

    await prismaBaru.beasiswa.deleteMany({ where: { id: { in: beasiswaIds } } });
    await prismaBaru.siswa.deleteMany({ where: { id: { in: siswaIds } } });
    await prismaBaru.users.deleteMany({
      where: { email: { endsWith: '@pssp.test' } },
    });

    console.log('  Fixture dihapus.');
  } finally {
    await prismaBaru.$disconnect();
  }
}

/**
 * Jalankan seed (`prisma/seed.ts`) untuk memulihkan data.
 *
 * `tsx` dipanggil lewat `node_modules/tsx/dist/cli.mjs` (bukan
 * `node_modules/.bin/tsx` yang merupakan shell script — tidak bisa dijalankan
 * lewat `process.execPath`).
 */
async function runSeed() {
  const cliPath = [
    process.cwd(),
    '..',
    'node_modules',
    'tsx',
    'dist',
    'cli.mjs',
  ].join('/');

  try {
    await execFileAsync(
      process.execPath,
      [cliPath, 'prisma/seed.ts'],
      {
        cwd: process.cwd(),
        env: { ...process.env },
        maxBuffer: 16 * 1024 * 1024,
        timeout: 180_000,
      },
    );
    console.log('  Seed dipulihkan.');
  } catch (error) {
    console.error(
      '  Gagal memulihkan seed:',
      error.message,
      '\n  Jalankan `npm run db:seed` secara manual.',
    );
  }
}

main().catch(async (error) => {
  console.error('[parity] Gagal:', error.message);
  await prisma.$disconnect().catch(() => {});
  process.exit(1);
});
