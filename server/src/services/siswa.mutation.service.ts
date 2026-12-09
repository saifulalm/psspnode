import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { type CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { conflict, forbidden, notFound } from '../lib/errors';
import { isWithinScope } from './scope.service';
import { writeAudit } from './audit.service';

/**
 * Service mutasi Siswa (create / update / soft delete / bulk delete).
 *
 * Aturan penting:
 * - Soft delete — baris tetap ada, `deleted_at` di-*fill*.
 * - Row-scope berlaku di DALAM server: baris milik wilayah lain tidak bisa
 *   disentuh lewat URL langsung (bukan hanya disembunyikan di UI).
 * - Setiap mutasi menulis `audit_log` + `app_logs` (lihat `audit.service`).
 */

/**
 * Kolom opsional sering dikirim sebagai string kosong (`''`) oleh form web
 * saat pengguna tidak mengisi field tersebut. String kosong harus dianggap
 * "tidak diisi", bukan error — kalau tidak, penyimpanan ditolak padahal
 * pengguna memang tidak mengisi field itu.
 *
 * @param nilai Nilai mentah dari body request.
 */
const emptyToUndefined = (nilai: unknown) => {
  if (typeof nilai !== 'string') return nilai;
  const trimmed = nilai.trim();
  return trimmed === '' ? undefined : trimmed;
};

/** Skema validasi body create/update Siswa. */
export const siswaSchema = z.object({
  nama: z.string().trim().min(1, 'Nama wajib diisi'),
  nik: z.preprocess(emptyToUndefined, z.string().max(32).optional()),
  jkelamin: z.preprocess(emptyToUndefined, z.enum(['Pria', 'Wanita']).optional()),
  tanggallahir: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
  email: z.string().trim().email('Format email tidak valid'),
  notelp: z.preprocess(emptyToUndefined, z.string().max(20).optional()),
  provinsi: z.string().trim().min(1, 'Provinsi wajib diisi'),
  kabkota: z.preprocess(emptyToUndefined, z.string().optional()),
  alamat: z.preprocess(emptyToUndefined, z.string().optional()),
  profilephoto: z.preprocess(emptyToUndefined, z.string().optional()),
  dientry_oleh: z.preprocess(emptyToUndefined, z.string().optional()),
});

/**
 * Skema validasi body update Siswa.
 *
 * Semua field opsional — hanya field yang dikirim yang diubah (PATCH semantics).
 */
export const siswaUpdateSchema = siswaSchema.partial();

/** Skema validasi body bulk delete. */
export const bulkDeleteSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1, 'Minimal satu id harus dipilih'),
});

/** Data Siswa yang diinput pengguna. */
export type SiswaInput = z.infer<typeof siswaSchema>;

/** Konteks mutasi (user, IP, URL) untuk pencatatan audit. */
export interface MutationContext {
  user: Pick<CurrentUser, 'id' | 'roles' | 'provinsi' | 'kabkota'>;
  serverIp?: string | null;
  requestUrl?: string | null;
}

/** Ubah input API menjadi data kolom tabel `siswa`. */
function toDbData(input: SiswaInput): Prisma.SiswaUncheckedCreateInput {
  return {
    nama: input.nama,
    nik: input.nik ?? null,
    jkelamin: input.jkelamin ?? null,
    tanggallahir: input.tanggallahir ?? null,
    email: input.email,
    notelp: input.notelp ?? null,
    provinsi: input.provinsi,
    kabkota: input.kabkota ?? null,
    alamat: input.alamat ?? null,
    profilephoto: input.profilephoto ?? null,
    dientry_oleh: input.dientry_oleh ?? null,
    created_at: new Date(),
    updated_at: new Date(),
  };
}

/** Ambil baris siswa yang masih aktif (belum soft-deleted). */
async function findActiveSiswa(id: number) {
  return prisma.siswa.findFirst({
    where: { id: BigInt(id), deleted_at: null },
  });
}

/**
 * Buat siswa baru.
 *
 * @throws conflict bila email sudah dipakai.
 */
export async function createSiswa(
  input: SiswaInput,
  context: MutationContext,
): Promise<{ id: number; data: unknown }> {
  const duplikat = await prisma.siswa.findFirst({
    where: { email: { equals: input.email, mode: 'insensitive' }, deleted_at: null },
  });
  if (duplikat) {
    throw conflict(`Email ${input.email} sudah digunakan oleh siswa lain`);
  }

  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.siswa.create({ data: toDbData(input) });

    // Audit ditulis di transaksi yang SAMA — kalau penulisan audit gagal,
    // perubahan data ikut dibatalkan (tidak ada data berubah tanpa jejak).
    await writeAudit({
      table: 'siswa',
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
 * Perbarui siswa.
 *
 * @throws notFound bila baris tidak ada / sudah dihapus.
 * @throws forbidden bila baris berada di luar wilayah user.
 */
export async function updateSiswa(
  id: number,
  input: Partial<SiswaInput>,
  context: MutationContext,
): Promise<{ id: number; data: unknown }> {
  const baris = await findActiveSiswa(id);
  if (!baris) {
    throw notFound(`Siswa dengan id ${id} tidak ditemukan`);
  }
  if (!isWithinScope(context.user, baris)) {
    throw forbidden('Data siswa ini berada di luar wilayah kerja Anda');
  }

  // Email ganda (pada baris lain) ditolak.
  if (input.email) {
    const duplikat = await prisma.siswa.findFirst({
      where: {
        email: { equals: input.email, mode: 'insensitive' },
        deleted_at: null,
        id: { not: BigInt(id) },
      },
    });
    if (duplikat) {
      throw conflict(`Email ${input.email} sudah digunakan oleh siswa lain`);
    }
  }

  const data: Prisma.SiswaUncheckedUpdateInput = { updated_at: new Date() };
  if (input.nama !== undefined) data.nama = input.nama;
  if (input.nik !== undefined) data.nik = input.nik;
  if (input.jkelamin !== undefined) data.jkelamin = input.jkelamin;
  if (input.tanggallahir !== undefined) data.tanggallahir = input.tanggallahir;
  if (input.email !== undefined) data.email = input.email;
  if (input.notelp !== undefined) data.notelp = input.notelp;
  if (input.provinsi !== undefined) data.provinsi = input.provinsi;
  if (input.kabkota !== undefined) data.kabkota = input.kabkota;
  if (input.alamat !== undefined) data.alamat = input.alamat;
  if (input.profilephoto !== undefined) data.profilephoto = input.profilephoto;
  if (input.dientry_oleh !== undefined) data.dientry_oleh = input.dientry_oleh;

  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.siswa.update({ where: { id: BigInt(id) }, data });

    await writeAudit({
      table: 'siswa',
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
 * Soft delete satu siswa.
 *
 * @throws notFound bila baris tidak ada / sudah dihapus.
 * @throws forbidden bila baris berada di luar wilayah user.
 */
export async function deleteSiswa(id: number, context: MutationContext): Promise<{ id: number }> {
  const baris = await findActiveSiswa(id);
  if (!baris) {
    throw notFound(`Siswa dengan id ${id} tidak ditemukan`);
  }
  if (!isWithinScope(context.user, baris)) {
    throw forbidden('Data siswa ini berada di luar wilayah kerja Anda');
  }

  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.siswa.update({
      where: { id: BigInt(id) },
      data: { deleted_at: new Date(), updated_at: new Date() },
    });

    await writeAudit({
      table: 'siswa',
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
 * Soft delete banyak siswa sekaligus.
 *
 * Validasi dilakukan untuk **seluruh** id sebelum ada baris yang dihapus:
 * bila satu id berada di luar wilayah user, seluruh batch ditolak (wholly)
 * supaya tidak ada penghapusan sebagian yang tidak dilaporkan.
 */
export async function bulkDeleteSiswa(
  ids: number[],
  context: MutationContext,
): Promise<{ deleted: number }> {
  const baris = await prisma.siswa.findMany({
    where: { id: { in: ids.map((id) => BigInt(id)) }, deleted_at: null },
  });

  const ditemukan = new Set(baris.map((row) => Number(row.id)));
  const hilang = ids.filter((id) => !ditemukan.has(id));
  if (hilang.length > 0) {
    throw notFound(`Siswa dengan id ${hilang.join(', ')} tidak ditemukan`);
  }

  const luarScope = baris.filter((row) => !isWithinScope(context.user, row));
  if (luarScope.length > 0) {
    throw forbidden(
      `Sebagian data berada di luar wilayah kerja Anda (id: ${luarScope
        .map((row) => Number(row.id))
        .join(', ')}). Tidak ada data yang dihapus.`,
    );
  }

  const now = new Date();
  const deleted = await prisma.$transaction(async (tx) => {
    const row = await tx.siswa.updateMany({
      where: { id: { in: ids.map((id) => BigInt(id)) }, deleted_at: null },
      data: { deleted_at: now, updated_at: now },
    });

    // Satu baris audit per id agar jejaknya bisa ditelusuri per dokumen.
    // Ditulis di transaksi yang sama — kegagalan audit membatalkan hapus.
    for (const id of ids) {
      const lama = baris.find((item) => Number(item.id) === id);
      await writeAudit({
        table: 'siswa',
        action: 'DELETE',
        recordId: id,
        oldData: lama,
        newData: { id, deleted_at: now.toISOString() },
        userId: context.user.id,
        serverIp: context.serverIp,
        requestUrl: context.requestUrl,
        tx,
      });
    }

    return row.count;
  });

  return { deleted };
}
