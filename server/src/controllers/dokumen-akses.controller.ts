import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import {
  AppError,
  badRequest,
  forbidden,
  notFound,
} from '../lib/errors';
import { prisma } from '../lib/prisma';
import {
  bacaPengaturanAksesDokumen,
  bersihkanTiketKedaluwarsa,
  buatTiket,
  setelPasswordUnduh,
  simpanPengaturanAksesDokumen,
  verifikasiPasswordUnduh,
  type ModeUnduh,
  type PengaturanAksesDokumen,
} from '../services/dokumen-akses.service';
import { isPlainFilename, infoBerkas } from '../services/upload.service';
import { writeAudit } from '../services/audit.service';
import { assertFileWithinScope } from './upload.controller';

/**
 * Controller pengaturan akses dokumen.
 *
 * Tiga hal yang dilayani:
 * 1. administrator membaca/menyimpan aturan unduh,
 * 2. pengguna memverifikasi kata sandi untuk memperoleh tiket unduh,
 * 3. pengguna menukar tiket dengan tautan unduh sekali pakai.
 */

/** Body simpan pengaturan yang sudah divalidasi zod. */
interface BodyPengaturan {
  mode_unduh: ModeUnduh;
  izinkan_klik_kanan?: boolean;
  masa_tiket_detik?: number;
  catatan?: string | null;
}

/** GET /api/dokumen-akses/pengaturan — aturan aktif (semua pengguna login). */
export async function bacaPengaturanHandler(_req: Request, res: Response): Promise<void> {
  res.json({ data: await bacaPengaturanAksesDokumen() });
}

/** PUT /api/dokumen-akses/pengaturan — ubah aturan (khusus administrator). */
export async function simpanPengaturanHandler(req: Request, res: Response): Promise<void> {
  const body = (req as Request & { validatedBody: BodyPengaturan }).validatedBody;
  const data = await simpanPengaturanAksesDokumen(req.user!.id, body);
  res.json({ data });
}

/**
 * PUT /api/dokumen-akses/password — setel kata sandi unduh (administrator).
 *
 * Kata sandi baru langsung di-hash bcrypt; plaintext tak pernah disimpan.
 * Kosongkan `password` untuk mengunci unduhan (mode `perlu_password`
 * tanpa kata sandi = unduhan mati).
 */
export async function setelPasswordHandler(req: Request, res: Response): Promise<void> {
  const body = (req as Request & { validatedBody: { password: string } }).validatedBody;
  const user = req.user!;

  if (body.password.length > 0) {
    await setelPasswordUnduh(user.id, body.password);
    await writeAudit({
      table: 'dokumen_akses_pengaturan',
      action: 'UPDATE',
      recordId: 'password',
      newData: { password_changed: true },
      userId: user.id,
      serverIp: req.ip ?? null,
      requestUrl: req.originalUrl ?? null,
    });
  } else {
    // Kosong = cabut kata sandi → unduhan terkunci.
    await prisma.$executeRaw`
      UPDATE dokumen_akses_pengaturan
      SET password_hash = NULL, updated_by = ${BigInt(user.id)}, updated_at = CURRENT_TIMESTAMP
      WHERE id = 1`;
  }

  res.json({ data: await bacaPengaturanAksesDokumen() });
}

/**
 * POST /api/dokumen-akses/verifikasi — tukar kata sandi unduh dengan tiket.
 *
 * Kata sandi yang diterima adalah KATA SANDI UNDUH yang disetel
 * administrator di halaman pengaturan (`dokumen_akses_pengaturan.password_hash`)
 * — bukan kata sandi akun pengguna. Siapa pun yang login dan lolos
 * row-scope boleh mengunduh bila tahu kata sandi unduh tersebut.
 */
export async function verifikasiUnduhHandler(req: Request, res: Response): Promise<void> {
  const body = (req as Request & { validatedBody: { filename: string; password: string } })
    .validatedBody;
  const user = req.user!;

  const aturan = await bacaPengaturanAksesDokumen();
  if (aturan.mode_unduh === 'diblokir') {
    throw forbidden('Unduhan dokumen dinonaktifkan oleh administrator.');
  }
  if (!aturan.ada_password) {
    throw forbidden('Kata sandi unduh belum disetel administrator.');
  }

  const cocok = await verifikasiPasswordUnduh(body.password);
  if (!cocok) {
    throw new AppError(401, 'INVALID_PASSWORD', 'Kata sandi unduh salah.');
  }

  const filename = body.filename;
  if (!isPlainFilename(filename)) {
    throw badRequest('Nama berkas tidak valid.');
  }
  // Cari berkas di backend AKTIF (disk atau object storage).
  const berkas = await infoBerkas(filename);
  if (!berkas) throw notFound('Berkas tidak ditemukan');

  // Row-scope tetap ditegakkan: tiket bukan jalan pintas lintas wilayah.
  await assertFileWithinScope(filename, user);

  const token = await buatTiket(
    filename,
    berkas.capJari,
    aturan.masa_tiket_detik,
    user.id,
    'unduh',
  );

  await writeAudit({
    table: 'dokumen_akses_tiket',
    action: 'INSERT',
    recordId: filename,
    newData: { filename, mode: aturan.mode_unduh },
    userId: user.id,
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl ?? null,
  });

  await bersihkanTiketKedaluwarsa();

  res.json({
    data: {
      token,
      kedaluwarsa_detik: aturan.masa_tiket_detik,
      url: `/api/uploads/${encodeURIComponent(filename)}?unduh=1&tiket=${token}`,
    },
  });
}

/**
 * GET /api/dokumen-akses/tautan/:filename — tautan unduh siap pakai.
 *
 * Dipakai UI untuk tombol "Unduh" setelah pengaturan mode `bebas`, atau
 * untuk administrator yang ingin membagikan tautan sementara.
 */
export async function tautanUnduhHandler(req: Request, res: Response): Promise<void> {
  const user = req.user!;
  const filename = String(req.params.filename ?? '');

  if (!isPlainFilename(filename)) throw badRequest('Nama berkas tidak valid.');
  const berkas = await infoBerkas(filename);
  if (!berkas) throw notFound('Berkas tidak ditemukan');

  await assertFileWithinScope(filename, user);

  const aturan: PengaturanAksesDokumen = await bacaPengaturanAksesDokumen();
  if (aturan.mode_unduh === 'diblokir') {
    throw forbidden('Unduhan dokumen dinonaktifkan oleh administrator.');
  }
  if (aturan.mode_unduh === 'perlu_password') {
    throw forbidden('Unduhan dokumen memerlukan kata sandi administrator.');
  }

  const token = await buatTiket(
    filename,
    berkas.capJari,
    aturan.masa_tiket_detik,
    user.id,
    'unduh',
  );

  res.json({
    data: {
      url: `/api/uploads/${encodeURIComponent(filename)}?unduh=1&tiket=${token}`,
      kedaluwarsa_detik: aturan.masa_tiket_detik,
    },
  });
}
