import bcrypt from 'bcryptjs';
import type { CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { AppError } from '../lib/errors';
import { cariSiswaByEmail, pastikanAkunSiswa } from './siswa-akun.service';

/**
 * Normalisasi prefix hash bcrypt.
 *
 * Legacy PHP memakai `$2y$`, Node bcryptjs hanya menerima `$2a$`/`$2b$`.
 * Menukar prefix (bukan isi hash) menghasilkan hash yang tetap valid.
 */
export function normalizeBcryptHash(hash: string): string {
  if (/^\$2y\$/.test(hash)) return `$2b$${hash.slice(4)}`;
  if (/^\$2a\$/.test(hash)) return `$2b$${hash.slice(4)}`;
  return hash;
}

/** Pesan error tunggal untuk seluruh kegagalan login (tidak membocorkan email terdaftar). */
const INVALID_CREDENTIALS = 'Email atau password salah';

/**
 * `account_status` yang diizinkan login — paritas dengan legacy
 * `IndexController::login_user()` yang menerima `active` **dan** `pending`.
 */
const LOGIN_ALLOWED_ACCOUNT_STATUS = ['active', 'pending'] as const;

/**
 * Hash bcrypt "dummy" untuk penyamaan waktu respons.
 *
 * PENTING: hash ini harus valid (60 karakter, format bcrypt) — kalau tidak,
 * `bcrypt.compare` menolak seketika (< 1 ms) sehingga user tak dikenal
 * membalas jauh lebih cepat daripada user terdaftar, dan itu membocorkan
 * keberadaan akun lewat selisih waktu.
 */
const DUMMY_BCRYPT_HASH = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

/**
 * Login: verifikasi kredensial dan kembalikan profil user.
 *
 * Paritas legacy `IndexController::login_user()`:
 * - kredensial dicocokkan ke `name` (username) **atau** `email` — form login
 *   legacy berlabel "Username Or Email",
 * - `account_status` `active` maupun `pending` sama-sama diizinkan,
 * - `email_status` belum `verified` → ditolak dengan kode khusus.
 *
 * User yang di-soft-delete, berstatus non-aktif, atau belum terverifikasi
 * emailnya dianggap gagal login.
 *
 * MODE SISWA (beda dari petugas): alamat login adalah EMAIL profil peserta.
 * Bila peserta dengan email itu belum punya akun, akun dibuat otomatis dengan
 * kata sandi awal `Pssp123` dan flag `must_change_password` — jadi siswa bisa
 * langsung masuk tanpa menunggu administrator, tapi WAJIB mengganti kata
 * sandi pada masuk pertama.
 *
 * @param opsi.mode `petugas` (default) menerima username ATAU email;
 *                   `siswa` hanya menerima email dan hanya akun role `siswa`.
 */
export async function login(
  username: string,
  password: string,
  opsi: { mode?: 'petugas' | 'siswa' } = {},
): Promise<CurrentUser> {
  const identitas = username.trim();
  const modeSiswa = opsi.mode === 'siswa';

  // Mode siswa sengaja TIDAK mencocokkan `name`: nama yang kebetulan
  // berbentuk email tidak boleh membuka jalur siswa.
  if (modeSiswa && !identitas.includes('@')) {
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
  }

  if (modeSiswa) {
    return loginSiswa(identitas, password);
  }

  // Cari berdasarkan email ATAU username (nama). Legacy memakai
  // `where("name", $username)->orWhere("email", $username)`.
  const user = await prisma.users.findFirst({
    where: {
      OR: [
        { email: { equals: identitas, mode: 'insensitive' } },
        { name: { equals: identitas, mode: 'insensitive' } },
      ],
      deleted_at: null,
    },
  });

  if (!user) {
    // Tetap lakukan dummy compare agar waktu respons tidak membocorkan keberadaan akun.
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
  }

  // Email belum diverifikasi — legacy mengarahkan user ke halaman verifikasi.
  // Sistem baru belum punya alur kirim email, jadi ditolak dengan kode
  // khusus supaya pesan ke user jelas (bukan "password salah").
  if ((user.email_status ?? '').toLowerCase() !== 'verified') {
    throw new AppError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Email Anda belum diverifikasi. Silakan hubungi administrator untuk verifikasi.',
    );
  }

  // Status akun: `active` dan `pending` sama-sama boleh login (paritas legacy).
  const statusAkun = (user.account_status ?? '').toLowerCase();
  if (!LOGIN_ALLOWED_ACCOUNT_STATUS.includes(statusAkun as 'active' | 'pending')) {
    throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
  }

  const valid = await bcrypt.compare(password, normalizeBcryptHash(user.password));
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
  }

  // Mode siswa hanya untuk akun role `siswa`. Akun petugas (atau role lain)
  // ditolak di sini — sesi BELUM dibuat, jadi tak ada sesi baru.
  if (modeSiswa && user.roles.trim().toLowerCase() !== 'siswa') {
    throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
  }

  return toCurrentUser(user);
}

/**
 * Login siswa — alamat login adalah EMAIL profil peserta.
 *
 * Alur:
 * 1. cari baris `siswa` berdasarkan email profil,
 * 2. bila belum punya akun → buat otomatis (kata sandi awal `Pssp123`,
 *    `must_change_password = true`),
 * 3. verifikasi kata sandi seperti login biasa.
 *
 * Pesan error tetap tunggal (`INVALID_CREDENTIALS`) supaya tak membocorkan
 * email mana yang terdaftar.
 *
 * @param email Email profil yang diketik.
 * @param password Kata sandi yang diketik.
 */
async function loginSiswa(email: string, password: string): Promise<CurrentUser> {
  const siswa = await cariSiswaByEmail(email);

  // Akun siswa LAMA boleh tetap masuk walau baris `siswa`-nya belum ada
  // (akun lama tidak boleh ikut berubah). Profil dipakai untuk membuat
  // akun baru, bukan untuk memblokir akun yang sudah ada.
  if (!siswa) {
    const userLama = await prisma.users.findFirst({
      where: {
        email: { equals: email, mode: 'insensitive' },
        roles: { equals: 'siswa', mode: 'insensitive' },
        deleted_at: null,
      },
    });

    if (!userLama) {
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
    }

    return verifikasiSiswa(userLama, password);
  }

  // Belum punya akun → buat sekarang dengan kata sandi awal.
  // Kegagalan di sini (mis. email bentrok dengan akun role lain) tak boleh
  // membocorkan informasi soal email mana yang terdaftar — jadi dikembalikan
  // sebagai kredensial tak sah, sama seperti kasus lain.
  if (!siswa.user_id) {
    try {
      await pastikanAkunSiswa(Number(siswa.id));
    } catch {
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
    }
  }

  const user = await prisma.users.findFirst({
    where: {
      email: { equals: email, mode: 'insensitive' },
      deleted_at: null,
    },
  });

  if (!user) {
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
  }

  return verifikasiSiswa(user, password);
}

/**
 * Verifikasi kata sandi akun siswa + cek status akun.
 *
 * @param user Baris `users` kandidat.
 * @param password Kata sandi yang diketik.
 */
async function verifikasiSiswa(
  user: {
    id: bigint;
    name: string;
    email: string;
    password: string;
    roles: string;
    provinsi: string | null;
    kabkota: string | null;
    profile_photo: string | null;
    must_change_password: boolean;
    email_status?: string | null;
    account_status?: string | null;
  },
  password: string,
): Promise<CurrentUser> {
  if (user.roles.trim().toLowerCase() !== 'siswa') {
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
  }

  if ((user.email_status ?? '').toLowerCase() !== 'verified') {
    throw new AppError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Email Anda belum diverifikasi. Silakan hubungi administrator untuk verifikasi.',
    );
  }

  const statusAkun = (user.account_status ?? '').toLowerCase();
  if (!LOGIN_ALLOWED_ACCOUNT_STATUS.includes(statusAkun as 'active' | 'pending')) {
    await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
    throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
  }

  const valid = await bcrypt.compare(password, normalizeBcryptHash(user.password));
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS);
  }

  return toCurrentUser(user);
}

/** Ambil profil user berdasarkan id (dipakai `GET /api/auth/me`). */
export async function getUserById(id: number): Promise<CurrentUser | null> {
  const user = await prisma.users.findFirst({
    where: { id: BigInt(id), deleted_at: null },
  });
  return user ? toCurrentUser(user) : null;
}

/** Petakan baris `users` menjadi bentuk `CurrentUser` yang dipakai di seluruh API. */
export function toCurrentUser(user: {
  id: bigint;
  name: string;
  email: string;
  roles: string;
  provinsi: string | null;
  kabkota: string | null;
  profile_photo: string | null;
  must_change_password?: boolean | null;
}): CurrentUser {
  return {
    id: Number(user.id),
    name: user.name,
    email: user.email,
    roles: user.roles.trim().toLowerCase() as CurrentUser['roles'],
    provinsi: user.provinsi,
    kabkota: user.kabkota,
    profile_photo: user.profile_photo,
    wajib_ganti_password: user.must_change_password === true,
  };
}
