/**
 * Seed database render legacy PSSP (MySQL `pssp_render`).
 *
 * TuJUAN: menyamakan ISI yang dirender oleh legacy PHP dan aplikasi Node.js
 * baru, sehingga perbandingan visual (parity) dilakukan terhadap data yang
 * identik — bukan data acak.
 *
 * Database `pssp_render` = salinan DDL `pssp` (legacy) yang dipakai HANYA
 * oleh harness render visual. Database `pssp` (legacy asli) dan `pssp_parity`
 * (parity harness R5) TIDAK disentuh.
 *
 * MySQL diakses lewat binary `mysql.exe` (bukan driver `mysql2`) — konsisten
 * dengan ruling R5.2: menambah dependency Node berarti mengubah daftar versi
 * yang dikunci spec §10b. Harness CLI, bukan bagian runtime aplikasi.
 */

import { execFileSync } from 'node:child_process';
import { SISWA_FIXTURE, BEASISWA_FIXTURE } from './data.mjs';

const MYSQL = process.env.MYSQL_BIN
  || 'C:/laragon/bin/mysql/mysql-8.4.3-winx64/bin/mysql.exe';
const DB = 'pssp_render';

/** Jalankan SQL lewat `mysql.exe --batch --raw`. */
function sql(statement) {
  return execFileSync(
    MYSQL,
    ['-uroot', '--batch', '--raw', DB, '-e', statement],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
}

/** Escape string untuk SQL literal (single quote di-double). */
function q(value) {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
}

/** Password bcrypt legacy-compatible untuk user render. */
const PASSWORD_HASH = '$2y$10$abcdefghijklmnopqrstuv01A0Y3m5Rq8XwLz2Cw7dN4bFj6gHk9sT2u';

/** Daftar tabel yang dibersihkan sebelum seed (urutan FK). */
const TABLES = [
  'users', 'siswa', 'beasiswa', 'universitas',
  'm_provinsi', 'm_kabkota', 'm_semester', 'm_tahun_akademik',
];

function seed() {
  // 1. Bersihkan tabel (urutan FK aman: anak lebih dulu).
  sql(`SET FOREIGN_KEY_CHECKS=0; ${TABLES.map((t) => `TRUNCATE TABLE \`${t}\`;`).join(' ')} SET FOREIGN_KEY_CHECKS=1;`);

  // 2. Master wilayah.
  const prov = ['Papua', 'Maluku', 'Jawa Barat', 'DKI Jakarta'];
  prov.forEach((nama, i) => {
    sql(`INSERT INTO m_provinsi (kode, nama) VALUES (${i + 1}, ${q(nama)});`);
  });
  const kab = [
    ['Jayapura', 'Papua'], ['Merauke', 'Papua'],
    ['Ambon', 'Maluku'], ['Bandung', 'Jawa Barat'], ['Jakarta Pusat', 'DKI Jakarta'],
  ];
  kab.forEach(([nama, provName], i) => {
    const kodeProv = prov.indexOf(provName) + 1;
    sql(`INSERT INTO m_kabkota (kode, nama, kode_provinsi) VALUES (${i + 1}, ${q(nama)}, ${kodeProv});`);
  });

  // 3. Users — hanya 1 (administrator) cukup untuk baseline visual.
  sql(`INSERT INTO users (id, name, email, password, email_status, account_status, roles, provinsi, kabkota)
       VALUES (1, 'admin', 'admin@render.test', ${q(PASSWORD_HASH)}, 'verified', 'active', 'administrator', NULL, NULL);`);

  // 4. Siswa
  for (const s of SISWA_FIXTURE) {
    sql(`INSERT INTO siswa (id, nama, nik, jkelamin, tanggallahir, email, notelp, provinsi, kabkota, alamat, profielephoto, dientry_oleh)
         VALUES (${s.id}, ${q(s.nama)}, ${q(s.nik)}, ${q(s.jkelamin)}, ${q(s.tanggallahir)}, ${q(s.email)}, ${q(s.notelp)}, ${q(s.provinsi)}, ${q(s.kabkota)}, ${q(s.alamat)}, ${q(s.profielephoto)}, ${q(s.dientry_oleh)});`);
  }

  // 5. Beasiswa
  const B = BEASISWA_FIXTURE[0];
  const cols = Object.keys(B).filter((k) => k !== 'id');
  for (const b of BEASISWA_FIXTURE) {
    const values = cols.map((c) => {
      const v = b[c];
      return typeof v === 'number' ? String(v) : q(v);
    });
    sql(`INSERT INTO beasiswa (id, ${cols.join(', ')}) VALUES (${b.id}, ${values.join(', ')});`);
  }

  // 6. Universitas — kolom legacy bernama `Nama_Universitas` (kapitalisasi campuran).
  const uni = [
    'Universitas Cenderawasih',
    'Universitas Merauke',
    'Universitas Pattimura',
    'Universitas Padjadjaran',
  ];
  uni.forEach((nama, i) => {
    sql(`INSERT INTO universitas (id, \`Nama_Universitas\`, Status_Universitas) VALUES (${i + 1}, ${q(nama)}, 'Aktif');`);
  });

  const out = sql(`SELECT
      (SELECT COUNT(*) FROM siswa) AS siswa,
      (SELECT COUNT(*) FROM beasiswa) AS beasiswa,
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM universitas) AS universitas,
      (SELECT COUNT(*) FROM m_provinsi) AS provinsi;`).trim();
  console.log('SEED RENDER OK:', out.replace(/\r?\n/g, ' | '));
}

seed();
