/**
 * Script verifikasi seed — mencetak ringkasan jumlah baris per tabel dan
 * memeriksa login keempat user seed lewat service auth.
 *
 * Jalankan: `node scripts/verify-seed.mjs` (dari folder `server`).
 * Exit code 0 = semua pemeriksaan lolos, 1 = ada yang gagal.
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

/**
 * Nama model Prisma untuk tiap tabel yang dilaporkan.
 * Prisma memakai nama model (PascalCase), bukan nama tabel (snake_case).
 */
const MODELS = [
  ['users', 'users'],
  ['roles', 'roles'],
  ['role_permissions', 'rolePermission'],
  ['siswa', 'siswa'],
  ['beasiswa', 'beasiswa'],
  ['universitas', 'universitas'],
  ['jurusan', 'jurusan'],
  ['m_provinsi', 'mProvinsi'],
  ['m_kabkota', 'mKabkota'],
  ['m_semester', 'mSemester'],
  ['m_tahun_akademik', 'mTahunAkademik'],
  ['audit_log', 'auditLog'],
  ['app_logs', 'appLogs'],
];

/** Kredensial yang harus bisa login. */
const KREDENSIAL = [
  { email: 'admin@pssp.ac.id', password: 'Admin123!' },
  { email: 'siswa@pssp.ac.id', password: 'Siswa123!' },
  { email: 'provinsi@pssp.ac.id', password: 'Provinsi123!' },
  { email: 'kabkota@pssp.ac.id', password: 'Kabkota123!' },
];

/** Hitung jumlah baris tiap tabel yang terdaftar. */
async function hitungBaris() {
  const hasil = {};
  for (const [tabel, model] of MODELS) {
    hasil[tabel] = await prisma[model].count();
  }
  return hasil;
}

/** Periksa apakah hash password user cocok dengan password seed. */
async function periksaLogin(email, password) {
  const user = await prisma.users.findFirst({ where: { email } });
  if (!user) return { email, ok: false, alasan: 'user tidak ditemukan' };

  const hash = user.password.replace(/^\$2y\$/, '$2b$').replace(/^\$2a\$/, '$2b$');
  const cocok = await bcrypt.compare(password, hash);
  return {
    email,
    ok: cocok,
    alasan: cocok ? null : 'password tidak cocok',
    roles: user.roles,
    provinsi: user.provinsi,
    kabkota: user.kabkota,
  };
}

/** Titik masuk utama. */
async function main() {
  console.log('=== Ringkasan jumlah baris ===');
  const baris = await hitungBaris();
  for (const [tabel, jumlah] of Object.entries(baris)) {
    console.log(`  ${tabel.padEnd(20)} = ${jumlah}`);
  }

  console.log('\n=== Pemeriksaan login ===');
  let gagal = 0;
  for (const item of KREDENSIAL) {
    const hasil = await periksaLogin(item.email, item.password);
    if (!hasil.ok) gagal += 1;
    console.log(
      `  ${hasil.ok ? 'OK  ' : 'GAGAL'} ${hasil.email}` +
        (hasil.roles ? ` (roles=${hasil.roles}, provinsi=${hasil.provinsi}, kabkota=${hasil.kabkota})` : ` — ${hasil.alasan}`),
    );
  }

  console.log('\n=== Pemeriksaan cakupan data ===');
  const cek = [
    ['siswa >= 8', baris.siswa >= 8],
    ['beasiswa >= 8', baris.beasiswa >= 8],
    ['roles = 7', baris.roles === 7],
    ['role_permissions >= 98', baris.role_permissions >= 98],
    ['m_provinsi >= 3', baris.m_provinsi >= 3],
    ['m_kabkota >= 3', baris.m_kabkota >= 3],
    ['m_semester >= 1', baris.m_semester >= 1],
    ['m_tahun_akademik >= 2', baris.m_tahun_akademik >= 2],
  ];
  for (const [label, ok] of cek) {
    if (!ok) gagal += 1;
    console.log(`  ${ok ? 'OK  ' : 'GAGAL'} ${label}`);
  }

  await prisma.$disconnect();

  if (gagal > 0) {
    console.error(`\nVerifikasi GAGAL: ${gagal} pemeriksaan tidak lolos.`);
    process.exit(1);
  }

  console.log('\nVerifikasi LOLOS: seed lengkap dan keempat user bisa login.');
}

main().catch(async (error) => {
  console.error('Verifikasi gagal:', error);
  await prisma.$disconnect();
  process.exit(1);
});
