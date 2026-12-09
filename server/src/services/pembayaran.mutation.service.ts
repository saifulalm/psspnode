import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { type CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { forbidden, notFound } from '../lib/errors';
import { writeAudit } from './audit.service';
import { buildPembayaranScopePredicate, isWithinScope } from './scope.service';
import { STATUS_PEMBAYARAN } from './pembayaran.service';

/**
 * Service mutasi Pembayaran (Invoice & Transkrip) — create / update /
 * soft delete + print preview.
 *
 * Aturan penting (paritas dengan modul `beasiswa`):
 * - Soft delete — baris tetap ada, `deleted_at` di-*fill*.
 * - Row-scope mengikuti `siswa.provinsi` / `siswa.kabkota` (legacy memakai
 *   kolom siswa, bukan kolom `pembayaran.Provinsi` yang bisa stale).
 * - Setiap mutasi menulis `audit_log` + `app_logs` dalam satu transaksi.
 */

/**
 * Kolom opsional yang form kirim sebagai string kosong (`''`) dianggap
 * "tidak diisi" — sama seperti modul `siswa`.
 *
 * @param nilai Nilai mentah dari body request.
 */
const emptyToUndefined = (nilai: unknown) => {
  if (typeof nilai !== 'string') return nilai;
  const trimmed = nilai.trim();
  return trimmed === '' ? undefined : trimmed;
};

/**
 * Kolom tanggal opsional.
 *
 * Kolom `*_Timestamp` di database bertipe `timestamp without time zone`.
 * Form mengirim `YYYY-MM-DD` — dikonversi ke tengah malam UTC agar tidak
 * bergeser hari karena zona waktu server.
 */
const tanggalOpsional = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD')
    .transform((nilai) => new Date(`${nilai}T00:00:00.000Z`))
    .optional(),
);

/**
 * Skema validasi body create Pembayaran.
 *
 * WAJIB: `siswa_id` (parity legacy `rules_array`), `Tahun_Akademik` opsional
 * tapi harus numerik, `dientry_oleh` wajib (parity legacy).
 */
export const pembayaranSchema = z.object({
  siswa_id: z.coerce.number().int().positive('Siswa wajib dipilih'),
  tahun_akademik: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1900, 'Tahun akademik tidak valid').max(3000).optional(),
  ),
  semester: z.preprocess(emptyToUndefined, z.string().max(32).optional()),
  nama_siswa: z.preprocess(emptyToUndefined, z.string().max(255).optional()),
  provinsi: z.preprocess(emptyToUndefined, z.string().max(255).optional()),
  transcript_link: z.preprocess(emptyToUndefined, z.string().max(1024).optional()),
  tanggal_rilis_transcript: tanggalOpsional,
  invoice_link: z.preprocess(emptyToUndefined, z.string().max(1024).optional()),
  tanggal_rilis_invoice: tanggalOpsional,
  total_invoice: z.preprocess(emptyToUndefined, z.coerce.number().optional()),
  keterangan_invoice: z.preprocess(emptyToUndefined, z.string().max(1024).optional()),
  tanggal_pembayaran: tanggalOpsional,
  bukti_pembayaran: z.preprocess(emptyToUndefined, z.string().max(1024).optional()),
  status_pembayaran: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .max(50)
      .refine(
        (nilai) =>
          STATUS_PEMBAYARAN.some((item) => item.toLowerCase() === nilai.toLowerCase()),
        { message: `Status pembayaran harus salah satu dari: ${STATUS_PEMBAYARAN.join(', ')}` },
      )
      .transform((nilai) => {
        const kanonik = STATUS_PEMBAYARAN.find(
          (item) => item.toLowerCase() === nilai.toLowerCase(),
        );
        return kanonik ?? nilai;
      })
      .optional(),
  ),
  aktif_record: z.preprocess(emptyToUndefined, z.boolean().optional()),
  dientry_oleh: z.string().trim().min(1, 'Dientry Oleh wajib diisi'),
});

/** Skema validasi body update Pembayaran — semua field opsional (PATCH). */
export const pembayaranUpdateSchema = pembayaranSchema.partial();

/** Data Pembayaran yang diinput pengguna. */
export type PembayaranInput = z.infer<typeof pembayaranSchema>;

/** Konteks mutasi (user, IP, URL) untuk pencatatan audit. */
export interface PembayaranMutationContext {
  user: Pick<CurrentUser, 'id' | 'roles' | 'provinsi' | 'kabkota'>;
  serverIp?: string | null;
  requestUrl?: string | null;
}

/**
 * Pemetaan nama field API → nama field Prisma.
 *
 * PENTING: Prisma memakai nama field **snake_case** (mapping ke nama kolom
 * DB yang kapitalisasi campuran lewat `@map`). Jadi yang ditulis di sini
 * adalah `tahun_akademik`, bukan `Tahun_Akademik` — memakai nama kolom DB
 * akan ditolak Prisma (tipe `WhereInput` tak punya properti itu).
 */
const FILLABLE_COLUMNS: Record<string, string> = {
  tahun_akademik: 'tahun_akademik',
  semester: 'semester',
  nama_siswa: 'nama_siswa',
  provinsi: 'provinsi',
  transcript_link: 'transcript_link',
  tanggal_rilis_transcript: 'tanggal_rilis_transcript',
  invoice_link: 'invoice_link',
  tanggal_rilis_invoice: 'tanggal_rilis_invoice',
  total_invoice: 'total_invoice',
  keterangan_invoice: 'keterangan_invoice',
  tanggal_pembayaran: 'tanggal_pembayaran',
  bukti_pembayaran: 'bukti_pembayaran',
  status_pembayaran: 'status_pembayaran',
  aktif_record: 'aktif_record',
  dientry_oleh: 'dientry_oleh',
};

/**
 * Ubah input API menjadi data kolom tabel `pembayaran`.
 *
 * Kolom snapshot `Nama_Siswa` & `Provinsi` **diturunkan dari relasi
 * `siswa`**, bukan dari input klien — sumber tunggal = tabel `siswa`.
 * Snapshot yang diisi manual bisa stale, dan stale-lah yang membuat data
 * "tidak terbaca detail" di halaman profil.
 */
function toDbData(
  input: PembayaranInput,
  siswa: { nama: string; provinsi: string | null },
): Prisma.PembayaranUncheckedCreateInput {
  const data: Record<string, unknown> = {
    siswa_id: BigInt(input.siswa_id),
    created_at: new Date(),
    updated_at: new Date(),
  };

  for (const [field, column] of Object.entries(FILLABLE_COLUMNS)) {
    const value = input[field as keyof PembayaranInput];
    if (value === undefined) continue;
    data[column] = value === '' ? null : value;
  }

  // Snapshot selalu mengikuti data peserta — bukan input manual.
  data.nama_siswa = siswa.nama;
  data.provinsi = siswa.provinsi ?? null;

  // `Aktif_Record` default legacy = "Y".
  if (data.aktif_record === undefined) {
    data.aktif_record = true;
  }

  return data as unknown as Prisma.PembayaranUncheckedCreateInput;
}

/** Ambil baris pembayaran aktif beserta relasi siswa-nya. */
async function findActivePembayaran(id: number) {
  return prisma.pembayaran.findFirst({
    where: { id: BigInt(id), deleted_at: null },
    include: { siswa: true },
  });
}

/**
 * Pastikan siswa yang dirujuk berada di dalam wilayah user.
 *
 * Pembayaran tidak punya kolom wilayah sendiri yang bisa dipercaya —
 * row-scope dibangun dari relasi `siswa`.
 *
 * @throws forbidden bila siswa berada di luar wilayah user.
 */
function assertSiswaWithinScope(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
  siswa: { provinsi: string | null; kabkota: string | null },
): void {
  if (!isWithinScope(user, siswa)) {
    throw forbidden('Data siswa berada di luar wilayah Anda');
  }
}

/**
 * Buat pembayaran baru.
 *
 * @throws notFound bila siswa yang dirujuk tidak ada.
 * @throws forbidden bila siswa berada di luar wilayah user.
 */
export async function createPembayaran(
  input: PembayaranInput,
  context: PembayaranMutationContext,
): Promise<{ id: number; data: unknown }> {
  const siswa = await prisma.siswa.findFirst({
    where: { id: BigInt(input.siswa_id), deleted_at: null },
  });
  if (!siswa) {
    throw notFound(`Siswa dengan id ${input.siswa_id} tidak ditemukan`);
  }

  assertSiswaWithinScope(context.user, siswa);

  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.pembayaran.create({
      data: toDbData(input, { nama: siswa.nama, provinsi: siswa.provinsi }),
    });

    // Audit ditulis di transaksi yang SAMA — kalau penulisan audit gagal,
    // perubahan data ikut dibatalkan (tidak ada data berubah tanpa jejak).
    await writeAudit({
      table: 'pembayaran',
      action: 'INSERT',
      recordId: Number(created.id),
      newData: created,
      userId: context.user.id,
      serverIp: context.serverIp,
      requestUrl: context.requestUrl,
      tx,
    });

    return created;
  });

  return { id: Number(row.id), data: row };
}

/**
 * Perbarui pembayaran.
 *
 * @throws notFound bila baris tidak ada / sudah dihapus.
 * @throws forbidden bila baris (atau siswa tujuan) berada di luar wilayah user.
 */
export async function updatePembayaran(
  id: number,
  input: Partial<PembayaranInput>,
  context: PembayaranMutationContext,
): Promise<{ id: number; data: unknown }> {
  const baris = await findActivePembayaran(id);
  if (!baris) {
    throw notFound(`Pembayaran dengan id ${id} tidak ditemukan`);
  }

  assertSiswaWithinScope(context.user, baris.siswa);

  let siswaTujuan = baris.siswa;

  const data: Record<string, unknown> = { updated_at: new Date() };

  if (input.siswa_id !== undefined) {
    const siswa = await prisma.siswa.findFirst({
      where: { id: BigInt(input.siswa_id), deleted_at: null },
    });
    if (!siswa) {
      throw notFound(`Siswa dengan id ${input.siswa_id} tidak ditemukan`);
    }
    // Siswa tujuan baru juga harus berada di wilayah user.
    assertSiswaWithinScope(context.user, siswa);
    data.siswa_id = BigInt(input.siswa_id);
    siswaTujuan = siswa;
  }

  for (const [field, column] of Object.entries(FILLABLE_COLUMNS)) {
    const value = input[field as keyof PembayaranInput];
    if (value === undefined) continue;
    data[column] = value === '' ? null : value;
  }

  // Snapshot selalu mengikuti data peserta (bukan input manual).
  data.nama_siswa = siswaTujuan.nama;
  data.provinsi = siswaTujuan.provinsi ?? null;

  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.pembayaran.update({
      where: { id: BigInt(id) },
      data: data as unknown as Prisma.PembayaranUncheckedUpdateInput,
    });

    await writeAudit({
      table: 'pembayaran',
      action: 'UPDATE',
      recordId: id,
      oldData: baris,
      newData: updated,
      userId: context.user.id,
      serverIp: context.serverIp,
      requestUrl: context.requestUrl,
      tx,
    });

    return updated;
  });

  return { id: Number(row.id), data: row };
}

/**
 * Soft delete satu pembayaran.
 *
 * @throws notFound bila baris tidak ada / sudah dihapus.
 * @throws forbidden bila baris berada di luar wilayah user.
 */
export async function deletePembayaran(
  id: number,
  context: PembayaranMutationContext,
): Promise<{ id: number }> {
  const baris = await findActivePembayaran(id);
  if (!baris) {
    throw notFound(`Pembayaran dengan id ${id} tidak ditemukan`);
  }

  assertSiswaWithinScope(context.user, baris.siswa);

  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.pembayaran.update({
      where: { id: BigInt(id) },
      data: { deleted_at: new Date(), updated_at: new Date() },
    });

    await writeAudit({
      table: 'pembayaran',
      action: 'DELETE',
      recordId: id,
      oldData: baris,
      newData: updated,
      userId: context.user.id,
      serverIp: context.serverIp,
      requestUrl: context.requestUrl,
      tx,
    });

    return updated;
  });

  return { id: Number(row.id) };
}

/**
 * Ambil satu pembayaran untuk print preview.
 *
 * Mengembalikan `null` bila baris tidak ada atau berada di luar wilayah user.
 */
export async function findPembayaranForPrint(
  id: number,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<{
  id: number;
  data: Record<string, unknown>;
  siswa: Record<string, unknown>;
} | null> {
  const scope = buildPembayaranScopePredicate<Prisma.PembayaranWhereInput>(user);
  const row = await prisma.pembayaran.findFirst({
    where: { AND: [{ id: BigInt(id), deleted_at: null }, scope] },
    include: { siswa: true },
  });

  if (!row) return null;

  const { siswa, ...resto } = row;
  return {
    id: Number(row.id),
    data: resto as unknown as Record<string, unknown>,
    siswa: siswa as unknown as Record<string, unknown>,
  };
}
