import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { forbidden } from '../lib/errors';
import { writeAudit } from './audit.service';
import { infoBerkas } from './upload.service';

/**
 * Service akses dokumen — mengatur bagaimana berkas siswa boleh DIBUKA
 * dari halaman viewer.
 *
 * Tiga mode unduh (`mode_unduh`):
 * - `bebas`          — berkas boleh diunduh langsung dari viewer.
 * - `perlu_password` — unduh wajib memakai kata sandi administrator
 *                      (default; paling aman).
 * - `diblokir`       — berkas hanya boleh dilihat, tak pernah diunduh.
 *
 * Kata sandi unduh disimpan sebagai hash bcrypt di
 * `dokumen_akses_pengaturan.password_hash`. Administrator menyetelnya dari
 * halaman pengaturan; tanpa kata sandi terpasang, unduhan terkunci rapat.
 *
 * DUA jenis akses:
 * - **pratinjau** — berkas dialirkan `inline` untuk viewer di dalam
 *   aplikasi. Tidak butuh kata sandi; pengguna yang sudah login dan
 *   punya akses ke berkas boleh melihatnya.
 * - **unduh** — berkas disimpan pengguna. Butuh kata sandi administrator
 *   dan tiket sekali pakai.
 *
 * Tiket `unduh` mengikat nama berkas + ukuran + mtime (cap jari), jadi
 * berkas yang tergantikan di disk otomatis membatalkan tiket lama.
 */

/** Mode unduh yang sah. */
export type ModeUnduh = 'bebas' | 'perlu_password' | 'diblokir';

/** Tujuan tiket. */
export type TujuanTiket = 'pratinjau' | 'unduh';

/** Bentuk pengaturan yang dikirim ke UI. */
export interface PengaturanAksesDokumen {
  mode_unduh: ModeUnduh;
  izinkan_klik_kanan: boolean;
  masa_tiket_detik: number;
  /** TRUE bila kata sandi unduh sudah disetel (hash TIDAK pernah dikirim). */
  ada_password: boolean;
  catatan: string | null;
  updated_at: string | null;
  updated_by: number | null;
}

const MODE_SAH: readonly ModeUnduh[] = ['bebas', 'perlu_password', 'diblokir'];

/** Nilai default bila baris pengaturan belum ada. */
const DEFAULT_PENGATURAN: PengaturanAksesDokumen = {
  mode_unduh: 'perlu_password',
  izinkan_klik_kanan: false,
  masa_tiket_detik: 120,
  ada_password: false,
  catatan: null,
  updated_at: null,
  updated_by: null,
};

/**
 * Baca pengaturan akses dokumen (baris tunggal `id = 1`).
 *
 * Aman dipanggil walau tabel belum dibuat — jatuh ke default
 * `perlu_password` (paling aman) supaya viewer tidak pernah mengizinkan
 * unduh karena skema yang tertinggal.
 */
export async function bacaPengaturanAksesDokumen(): Promise<PengaturanAksesDokumen> {
  try {
    const rows = await prisma.$queryRaw<
      {
        mode_unduh: string;
        password_hash: string | null;
        izinkan_klik_kanan: boolean;
        masa_tiket_detik: number;
        catatan: string | null;
        updated_at: Date | null;
        updated_by: bigint | null;
      }[]
    >`SELECT mode_unduh, password_hash, izinkan_klik_kanan, masa_tiket_detik, catatan, updated_at, updated_by
      FROM dokumen_akses_pengaturan WHERE id = 1`;
    const row = rows[0];
    if (!row) return DEFAULT_PENGATURAN;
    return {
      mode_unduh: MODE_SAH.includes(row.mode_unduh as ModeUnduh)
        ? (row.mode_unduh as ModeUnduh)
        : 'perlu_password',
      izinkan_klik_kanan: row.izinkan_klik_kanan,
      masa_tiket_detik: row.masa_tiket_detik,
      ada_password: Boolean(row.password_hash),
      catatan: row.catatan,
      updated_at: row.updated_at ? row.updated_at.toISOString() : null,
      updated_by: row.updated_by === null ? null : Number(row.updated_by),
    };
  } catch {
    return DEFAULT_PENGATURAN;
  }
}

/**
 * Setel kata sandi unduh (hash bcrypt) — khusus administrator.
 *
 * @param userId ID administrator.
 * @param password Kata sandi baru (plaintext, langsung di-hash).
 */
export async function setelPasswordUnduh(userId: number, password: string): Promise<void> {
  const hash = await bcrypt.hash(password, 10);
  await prisma.$executeRaw`
    UPDATE dokumen_akses_pengaturan
    SET password_hash = ${hash}, updated_by = ${BigInt(userId)}, updated_at = CURRENT_TIMESTAMP
    WHERE id = 1`;
}

/**
 * Verifikasi kata sandi unduh terhadap hash tersimpan.
 *
 * @param password Kata sandi yang diuji.
 * @returns TRUE bila cocok.
 */
export async function verifikasiPasswordUnduh(password: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ password_hash: string | null }[]>`
    SELECT password_hash FROM dokumen_akses_pengaturan WHERE id = 1`;
  const hash = rows[0]?.password_hash;
  if (!hash) return false; // belum disetel → unduhan tetap terkunci
  return bcrypt.compare(password, hash.replace(/^\$2y\$/, '$2b$'));
}

/**
 * Simpan pengaturan akses dokumen — khusus administrator.
 *
 * @param userId ID administrator yang mengubah.
 * @param input Nilai baru.
 */
export async function simpanPengaturanAksesDokumen(
  userId: number,
  input: {
    mode_unduh: ModeUnduh;
    izinkan_klik_kanan?: boolean;
    masa_tiket_detik?: number;
    catatan?: string | null;
  },
): Promise<PengaturanAksesDokumen> {
  const lama = await bacaPengaturanAksesDokumen();
  const izinkan = input.izinkan_klik_kanan ?? lama.izinkan_klik_kanan;
  const masa = input.masa_tiket_detik ?? lama.masa_tiket_detik;
  const catatan = input.catatan === undefined ? lama.catatan : input.catatan;

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      INSERT INTO dokumen_akses_pengaturan
        (id, mode_unduh, izinkan_klik_kanan, masa_tiket_detik, catatan, updated_by, updated_at)
      VALUES (1, ${input.mode_unduh}, ${izinkan}, ${masa}, ${catatan}, ${BigInt(userId)}, CURRENT_TIMESTAMP)
      ON CONFLICT (id) DO UPDATE SET
        mode_unduh = EXCLUDED.mode_unduh,
        izinkan_klik_kanan = EXCLUDED.izinkan_klik_kanan,
        masa_tiket_detik = EXCLUDED.masa_tiket_detik,
        catatan = EXCLUDED.catatan,
        updated_by = EXCLUDED.updated_by,
        updated_at = CURRENT_TIMESTAMP`;
    await writeAudit({
      tx,
      userId,
      table: 'dokumen_akses_pengaturan',
      action: 'UPDATE',
      recordId: '1',
      oldData: lama,
      newData: {
        mode_unduh: input.mode_unduh,
        izinkan_klik_kanan: izinkan,
        masa_tiket_detik: masa,
        catatan,
      },
    });
  });

  return bacaPengaturanAksesDokumen();
}

/**
 * Cap jari (fingerprint) berkas — mengikat tiket ke isi berkas.
 *
 * Menerima SIDIK JARI yang sudah dinormalisasi `infoBerkas()` (backend
 * disk: path+mtime; backend S3: ETag), jadi nilai ini sama-sama sah
 * untuk kedua backend.
 *
 * @param sidikJari Sidik jari dari `infoBerkas().capJari`.
 */
export function capJariBerkas(sidikJari: string): string {
  return createHash('sha256').update(sidikJari).digest('hex').slice(0, 32);
}

/**
 * Terbitkan tiket untuk satu berkas.
 *
 * @param filename Nama berkas polos.
 * @param sidikJari Sidik jari dari `infoBerkas().capJari`.
 * @param masaDetik Masa berlaku (detik).
 * @param userId Pembuat tiket.
 * @param tujuan Tujuan tiket.
 * @returns Token tiket (opaque).
 */
export async function buatTiket(
  filename: string,
  sidikJari: string,
  masaDetik: number,
  userId: number,
  tujuan: TujuanTiket,
): Promise<string> {
  const token = randomBytes(24).toString('hex');
  const capJari = capJariBerkas(sidikJari);
  const kedaluwarsa = new Date(
    Date.now() + Math.max(15, Math.min(masaDetik, 900)) * 1000,
  );

  await prisma.$executeRaw`
    INSERT INTO dokumen_akses_tiket (token, filename, cap_jari, tujuan, dibuat_oleh, kedaluwarsa_pada)
    VALUES (${token}, ${filename}, ${capJari}, ${tujuan}, ${BigInt(userId)}, ${kedaluwarsa})`;

  return token;
}

/**
 * Terbitkan tiket untuk satu berkas.
 *
 * Tiket sekali pakai: baris dihapus begitu dipakai, supaya tautan tak
 * bisa disebar ulang.
 *
 * @param token Token tiket.
 * @param filename Nama berkas yang diminta.
 * @param tujuan Tujuan yang harus cocok.
 * @returns TRUE bila tiket sah.
 */
export async function pakaiTiket(
  token: string,
  filename: string,
  tujuan: TujuanTiket,
): Promise<boolean> {
  if (!token || !/^[a-f0-9]{48}$/.test(token)) return false;

  const rows = await prisma.$queryRaw<
    { cap_jari: string; kedaluwarsa_pada: Date }[]
  >`SELECT cap_jari, kedaluwarsa_pada FROM dokumen_akses_tiket
    WHERE token = ${token} AND filename = ${filename} AND tujuan = ${tujuan}`;
  const tiket = rows[0];
  if (!tiket) return false;

  // Sekali pakai — hapus tanpa memandang hasil validasi berikutnya.
  await prisma.$executeRaw`DELETE FROM dokumen_akses_tiket WHERE token = ${token}`;

  if (tiket.kedaluwarsa_pada.getTime() < Date.now()) return false;

  // Cap jari dihitung ulang dari backend AKTIF (disk atau S3) — bukan
  // dari path disk, karena pada backend S3 berkas tak ada di disk.
  const info = await infoBerkas(filename);
  if (!info) return false;

  return capJariBerkas(info.capJari) === tiket.cap_jari;
}

/** Tiket kedaluwarsa yang boleh dibersihkan (retensi 1 jam). */
export async function bersihkanTiketKedaluwarsa(): Promise<void> {
  try {
    await prisma.$executeRaw`DELETE FROM dokumen_akses_tiket
      WHERE kedaluwarsa_pada < NOW() - INTERVAL '1 hour'`;
  } catch {
    /* pembersihan best-effort — jangan gagalkan permintaan */
  }
}

/**
 * Pastikan permintaan UNDUH berkas diizinkan pengaturan.
 *
 * Dipakai `GET /api/uploads/:filename?unduh=1`. Tanpa tiket `unduh` yang
 * sah, unduhan ditolak — termasuk saat mode `diblokir` yang berarti
 * berkas hanya boleh dilihat.
 *
 * @param filename Nama berkas.
 * @param tiket Token tiket unduh dari query.
 */
export async function pastikanUnduhDiizinkan(
  filename: string,
  tiket: string | null,
): Promise<void> {
  const aturan = await bacaPengaturanAksesDokumen();
  if (aturan.mode_unduh === 'bebas') return;

  if (aturan.mode_unduh === 'diblokir') {
    throw forbidden('Unduhan dokumen dinonaktifkan oleh administrator.');
  }

  const sah = tiket ? await pakaiTiket(tiket, filename, 'unduh') : false;
  if (!sah) {
    throw forbidden(
      'Unduhan dokumen memerlukan kata sandi administrator. Minta tautan unduh dari administrator.',
    );
  }
}

