import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { AppError } from '../lib/errors';
import { writeAudit } from './audit.service';

/**
 * Akun login siswa yang lahir dari profil peserta.
 *
 * Aturan main:
 * - alamat login siswa adalah EMAIL profil (`siswa.email`), bukan username;
 *   siswa yang emailnya kosong diabaikan (tidak dibuatkan akun),
 * - kata sandi awal semua akun baru adalah `Pssp123` dan WAJIB diganti
 *   pada masuk pertama — ditegakkan server lewat flag
 *   `users.must_change_password`,
 * - akun lama tidak pernah diubah: akun yang sudah ada hanya DITAUTKAN
 *   ke baris `siswa` bila emailnya cocok.
 */

/** Kata sandi awal untuk akun siswa yang baru dibuat dari profil. */
export const PASSWORD_AWAL_SISWA = 'Pssp123';

/** Jumlah digit bcrypt — sama dengan `auth.service` & `password-reset.service`. */
const BCRYPT_ROUNDS = 10;

/** Konteks request untuk pencatatan audit. */
export interface AkunSiswaContext {
  /** Alamat IP server. */
  serverIp?: string | null;
  /** URL request. */
  requestUrl?: string | null;
  /**
   * Id akun yang melakukan aksi (administrator). Bila kosong, audit memakai
   * akun yang baru dibuat — dipakai untuk bootstrap otomatis saat login.
   */
  aktorId?: number | null;
}

/**
 * Cari baris `siswa` berdasarkan email profil (case-insensitive).
 *
 * Hanya peserta yang belum di-soft-delete dan punya email yang bisa
 * dipakai — email kosong berarti profil belum lengkap, akunnya
 * diabaikan sampai administrator melengkapinya.
 *
 * @param email Alamat email yang diketik pengguna.
 */
export async function cariSiswaByEmail(email: string) {
  const bersih = email.trim();
  if (!bersih.includes('@')) return null;

  return prisma.siswa.findFirst({
    where: {
      email: { equals: bersih, mode: 'insensitive' },
      deleted_at: null,
    },
  });
}

/**
 * Pastikan peserta punya satu akun login role `siswa`.
 *
 * Perilaku (idempoten, aman diulang):
 * 1. peserta sudah punya `user_id` → akun yang ada dikembalikan apa adanya,
 * 2. ada akun lain dengan email sama → akun itu DITAUTKAN ke peserta
 *    (akun lama tidak diubah, hanya relasinya),
 * 3. belum ada akun → dibuat baru: kata sandi awal `Pssp123` +
 *    `must_change_password = true`.
 *
 * @param siswaId Id baris `siswa`.
 * @param konteks Konteks audit.
 */
export async function pastikanAkunSiswa(
  siswaId: number,
  konteks: AkunSiswaContext = {},
): Promise<{ id: number; dibuat: boolean }> {
  const siswa = await prisma.siswa.findFirst({
    where: { id: BigInt(siswaId), deleted_at: null },
  });
  if (!siswa) {
    throw new AppError(404, 'SISWA_NOT_FOUND', 'Data peserta tidak ditemukan.');
  }
  if (!siswa.email) {
    throw new AppError(
      422,
      'SISWA_EMAIL_MISSING',
      'Profil peserta belum punya alamat email, jadi akun login belum bisa dibuat.',
    );
  }

  // 1. Sudah punya akun → tak ada yang perlu diubah.
  if (siswa.user_id) {
    const linked = await prisma.users.findFirst({
      where: { id: siswa.user_id, deleted_at: null },
    });
    if (linked) return { id: Number(linked.id), dibuat: false };
  }

  // 2. Akun dengan email sama sudah ada → tautkan, jangan buat baru.
  //    Hanya akun role `siswa` yang boleh ditautkan: akun petugas dengan
  //    email sama BUKAN akun siswa (menautkannya memberi jalur akses
  //    yang tak evaluasi), jadi tolak.
  const existing = await prisma.users.findFirst({
    where: { email: { equals: siswa.email, mode: 'insensitive' }, deleted_at: null },
  });
  if (existing && existing.roles.trim().toLowerCase() !== 'siswa') {
    throw new AppError(
      409,
      'EMAIL_TAK_TERSEDIA',
      'Email tersebut sudah dipakai akun dengan role lain. Hubungi administrator.',
    );
  }
  if (existing) {
    await prisma.$transaction(async (tx) => {
      await tx.siswa.update({ where: { id: siswa.id }, data: { user_id: existing.id } });
      await writeAudit({
        table: 'siswa',
        action: 'UPDATE',
        recordId: String(siswa.id),
        oldData: { user_id: null },
        newData: { user_id: String(existing.id) },
        userId: konteks.aktorId ?? Number(existing.id),
        serverIp: konteks.serverIp ?? null,
        requestUrl: konteks.requestUrl ?? null,
        tx,
      });
    });
    return { id: Number(existing.id), dibuat: false };
  }

  // 3. Buat akun baru dengan kata sandi awal + wajib ganti saat masuk pertama.
  const hash = await bcrypt.hash(PASSWORD_AWAL_SISWA, BCRYPT_ROUNDS);

  const dibuat = await prisma.$transaction(async (tx) => {
    const user = await tx.users.create({
      data: {
        name: siswa.nama,
        email: siswa.email as string,
        password: hash,
        phone: siswa.notelp,
        roles: 'siswa',
        provinsi: siswa.provinsi,
        kabkota: siswa.kabkota,
        account_status: 'active',
        email_status: 'verified',
        must_change_password: true,
      },
    });

    await tx.siswa.update({ where: { id: siswa.id }, data: { user_id: user.id } });

    await writeAudit({
      table: 'users',
      action: 'INSERT',
      recordId: String(user.id),
      // Hash password TIDAK pernah ditulis ke log.
      newData: {
        name: user.name,
        email: user.email,
        roles: user.roles,
        siswa_id: String(siswa.id),
        mustChangePassword: true,
      },
      userId: konteks.aktorId ?? Number(user.id),
      serverIp: konteks.serverIp ?? null,
      requestUrl: konteks.requestUrl ?? null,
      tx,
    });

    return user;
  });

  return { id: Number(dibuat.id), dibuat: true };
}
