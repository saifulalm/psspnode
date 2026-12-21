import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../src/lib/prisma';

/**
 * Helper test: menyiapkan user uji langsung di database.
 *
 * Password disimpan dengan hash bcryptbcrypt (prefix `$2b$`) supaya
 * `auth.service` bisa menguji verifikasi password.
 */

/** Bersihkan seluruh tabel uji (urutan aman terhadap FK). */
export async function resetDatabase(): Promise<void> {
  // `report_configs` punya FK ke `users` ⇒ harus dihapus lebih dulu.
  await prisma.reportConfig.deleteMany();
  await prisma.beasiswa.deleteMany();
  await prisma.dokumen.deleteMany();
  await prisma.dokumenUpload.deleteMany();
  await prisma.indeksAkademik.deleteMany();
  await prisma.pembayaran.deleteMany();
  // `siswa_akses` & `dokumen_upload` punya FK ke `siswa` ⇒ dihapus lebih dulu.
  await prisma.$executeRawUnsafe('DELETE FROM siswa_akses');
  await prisma.siswa.deleteMany();
  await prisma.jurusan.deleteMany();
  await prisma.universitas.deleteMany();
  await prisma.rolePermission.deleteMany();
  await prisma.$executeRawUnsafe('DELETE FROM forum_posting WHERE parent_id IS NOT NULL');
  await prisma.$executeRawUnsafe('DELETE FROM forum_posting');
  // Kategori forum dipulihkan ke nilai seed: test moderasi mengubah nama &
  // urutan, dan perubahan itu akan merusak test lain pada run berikutnya.
  await prisma.$executeRawUnsafe(`
    UPDATE forum_kategori AS k SET nama = s.nama, deskripsi = s.deskripsi, urutan = s.urutan
    FROM (VALUES
      ('umum', 'Umum', 'Diskusi bebas seputar program beasiswa PSSP.', 1),
      ('beasiswa', 'Beasiswa', 'Pendaftaran, persyaratan, dan pengumuman beasiswa.', 2),
      ('akademik', 'Akademik', 'Perkuliahan, KRS, IPK, dan urusan kampus.', 3),
      ('kampus', 'Kehidupan Kampus', 'Asrama, organisasi, dan keseharian mahasiswa.', 4)
    ) AS s(slug, nama, deskripsi, urutan) WHERE k.slug = s.slug`);
  // Pengaturan forum juga diubah test moderasi.
  await prisma.$executeRawUnsafe(`DELETE FROM forum_pengaturan`);
  await prisma.users.deleteMany();
  // `dokumen_tipe` tak dihapus sebelumnya ⇒ baris `kode_tipe` yang dibuat
  // test unggahan tertinggal di run berikutnya dan bentrok UNIQUE.
  await prisma.dokumenTipe.deleteMany();
}

/**
 * Buat user uji dengan role & wilayah tertentu.
 *
 * `account_status` dan `email_status` bisa dioverride untuk menguji
 * paritas aturan login legacy.
 */
export async function createUser(options: {
  email: string;
  password: string;
  roles: string;
  provinsi?: string | null;
  kabkota?: string | null;
  name?: string;
  account_status?: string;
  email_status?: string;
}): Promise<{ id: number; email: string; password: string; roles: string }> {
  const hashed = await bcrypt.hash(options.password, 10);
  const user = await prisma.users.create({
    data: {
      name: options.name ?? options.email,
      email: options.email,
      password: hashed,
      roles: options.roles,
      provinsi: options.provinsi ?? null,
      kabkota: options.kabkota ?? null,
      email_status: options.email_status ?? 'verified',
      account_status: options.account_status ?? 'active',
    },
  });

  return {
    id: Number(user.id),
    email: user.email,
    password: options.password,
    roles: user.roles,
  };
}

/** Buat user dengan hash bcrypt ber-prefix `$2y$` (format legacy PHP). */
export async function createUserWithLegacyHash(options: {
  email: string;
  password: string;
  roles: string;
}): Promise<void> {
  const hashed = await bcrypt.hash(options.password, 10);
  const legacyHash = hashed.replace(/^\$2b\$/, '$2y$');

  await prisma.users.create({
    data: {
      name: options.email,
      email: options.email,
      password: legacyHash,
      roles: options.roles,
      email_status: 'verified',
      account_status: 'active',
    },
  });
}

/** Buat siswa uji. */
export async function createSiswa(options: {
  nama: string;
  email: string;
  provinsi?: string | null;
  kabkota?: string | null;
  nik?: string | null;
  jkelamin?: 'Pria' | 'Wanita' | null;
  /** Akun login yang memiliki baris ini (kolom `siswa.user_id`). */
  user_id?: number | null;
  alamat?: string | null;
  notelp?: string | null;
}): Promise<number> {
  const siswa = await prisma.siswa.create({
    data: {
      nama: options.nama,
      email: options.email,
      provinsi: options.provinsi ?? null,
      kabkota: options.kabkota ?? null,
      nik: options.nik ?? null,
      jkelamin: options.jkelamin ?? null,
      user_id: options.user_id === undefined || options.user_id === null ? null : BigInt(options.user_id),
      alamat: options.alamat ?? null,
      notelp: options.notelp ?? null,
    },
  });
  return Number(siswa.id);
}

/** Buat beasiswa uji (butuh siswa yang sudah ada). */
export async function createBeasiswa(options: {
  siswa_id: number;
  nama_siswa: string;
  provinsi?: string | null;
  status_siswa?: string | null;
  status_beasiswa?: string | null;
  jenjang_pendidikan?: string | null;
  ipk?: number | null;
  biaya_pendidikan?: number | null;
  realisasi_biayapendidikan?: number | null;
  universitas?: string | null;
  jurusan?: string | null;
  program_beasiswa?: string | null;
  tahun_dimulai_beasiswa?: number | null;
}): Promise<number> {
  const beasiswa = await prisma.beasiswa.create({
    data: {
      siswa_id: BigInt(options.siswa_id),
      nama_siswa: options.nama_siswa,
      provinsi: options.provinsi ?? null,
      status_siswa: options.status_siswa ?? 'Aktif',
      status_beasiswa: options.status_beasiswa ?? 'Aktif',
      jenjang_pendidikan: options.jenjang_pendidikan ?? null,
      ipk: options.ipk ?? null,
      biaya_pendidikan: options.biaya_pendidikan ?? null,
      realisasi_biayapendidikan: options.realisasi_biayapendidikan ?? null,
      universitas: options.universitas ?? null,
      jurusan: options.jurusan ?? null,
      program_beasiswa: options.program_beasiswa ?? null,
      tahun_dimulai_beasiswa: options.tahun_dimulai_beasiswa ?? null,
    },
  });
  return Number(beasiswa.id);
}

/** Token unik untuk email uji. */
export function uniqueEmail(prefix = 'uji'): string {
  return `${prefix}-${randomUUID()}@pssp.test`;
}