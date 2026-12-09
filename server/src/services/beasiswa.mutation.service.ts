import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { type CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { forbidden, notFound } from '../lib/errors';
import { writeAudit } from './audit.service';
import { buildRelationScopePredicate, isWithinScope } from './scope.service';

/**
 * Service mutasi Beasiswa (create / update / soft delete) + print preview.
 *
 * Aturan penting:
 * - Soft delete — baris tetap ada, `deleted_at` di-*fill*.
 * - Row-scope mengikuti `siswa.provinsi` / `siswa.kabkota` (legacy memakai
 *   kolom siswa, bukan kolom beasiswa). Row-scope ditegakkan di DALAM
 *   service, bukan hanya lewat ACL di route — supaya baris milik wilayah
 *   lain tidak bisa disentuh lewat URL langsung.
 * - Setiap mutasi menulis `audit_log` + `app_logs`.
 */

/** Skema validasi body create Beasiswa. */
export const beasiswaSchema = z.object({
  siswa_id: z.coerce.number().int().positive('Siswa wajib dipilih'),
  nama_siswa: z.string().trim().optional(),
  nik: z.string().trim().optional(),
  jenis_kelamin: z.enum(['Pria', 'Wanita']).optional(),
  provinsi: z.string().trim().optional(),
  asal_daerah: z.string().trim().optional(),
  negara: z.string().trim().optional(),
  negara_bagian: z.string().trim().optional(),
  universitas: z.string().trim().optional(),
  jurusan: z.string().trim().optional(),
  jenjang_pendidikan: z.string().trim().optional(),
  status_siswa: z.string().trim().optional(),
  ipk: z.coerce.number().min(0).max(4).optional(),
  ip_semester_terakhir: z.coerce.number().min(0).max(4).optional(),
  informasi_periode_ipk: z.string().trim().optional(),
  rekomendasi: z.string().trim().optional(),
  tahun_dimulai_beasiswa: z.coerce.number().int().optional(),
  tahun_akhir_beasiswa: z.coerce.number().int().optional(),
  estimasi_kelulusan: z.coerce.number().int().optional(),
  kelulusan_tepat_waktu: z.enum(['Ya', 'Tidak']).optional(),
  status_universitas: z.string().trim().optional(),
  status_beasiswa: z.string().trim().optional(),
  tanggal_release_transkrip: z.coerce.date().optional(),
  mata_uang: z.string().trim().optional(),
  biaya_hidup: z.coerce.number().optional(),
  realisasi_biayahidup: z.coerce.number().optional(),
  biaya_pendidikan: z.coerce.number().optional(),
  realisasi_biayapendidikan: z.coerce.number().optional(),
  tunggakan: z.coerce.number().optional(),
  norek_siswa: z.string().trim().optional(),
  norek_universitas: z.string().trim().optional(),
  website_universitas: z.string().trim().optional(),
  catatan_evaluasi_transkrip_khs: z.string().trim().optional(),
  keterangan: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  email_akademik: z.string().trim().email('Format email tidak valid').optional().or(z.literal('')),
  dientry_oleh: z.string().trim().optional(),
});

/** Skema validasi body update Beasiswa — semua field opsional (PATCH). */
export const beasiswaUpdateSchema = beasiswaSchema.partial();

/** Data Beasiswa yang diinput pengguna. */
export type BeasiswaInput = z.infer<typeof beasiswaSchema>;

/** Konteks mutasi (user, IP, URL) untuk pencatatan audit. */
export interface BeasiswaMutationContext {
  user: Pick<CurrentUser, 'id' | 'roles' | 'provinsi' | 'kabkota'>;
  serverIp?: string | null;
  requestUrl?: string | null;
}

/** Daftar kolom yang boleh diisi beserta nilainya. */
const FILLABLE_COLUMNS = [
  'nama_siswa',
  'nik',
  'jenis_kelamin',
  'provinsi',
  'asal_daerah',
  'negara',
  'negara_bagian',
  'universitas',
  'jurusan',
  'jenjang_pendidikan',
  'status_siswa',
  'ipk',
  'ip_semester_terakhir',
  'informasi_periode_ipk',
  'rekomendasi',
  'tahun_dimulai_beasiswa',
  'tahun_akhir_beasiswa',
  'estimasi_kelulusan',
  'kelulusan_tepat_waktu',
  'status_universitas',
  'status_beasiswa',
  'tanggal_release_transkrip',
  'mata_uang',
  'biaya_hidup',
  'realisasi_biayahidup',
  'biaya_pendidikan',
  'realisasi_biayapendidikan',
  'tunggakan',
  'norek_siswa',
  'norek_universitas',
  'website_universitas',
  'catatan_evaluasi_transkrip_khs',
  'keterangan',
  'notes',
  'email_akademik',
  'dientry_oleh',
] as const;

/**
 * Ubah input API menjadi data kolom tabel `beasiswa`.
 * Field yang tidak dikirim dibiarkan `undefined` agar tidak menimpa nilai lama.
 */
function toDbData(input: BeasiswaInput): Prisma.BeasiswaUncheckedCreateInput {
  const data: Record<string, unknown> = {
    siswa_id: BigInt(input.siswa_id),
    created_at: new Date(),
    updated_at: new Date(),
  };

  for (const column of FILLABLE_COLUMNS) {
    const value = input[column];
    if (value === undefined) continue;
    data[column] = value === '' ? null : value;
  }

  return data as unknown as Prisma.BeasiswaUncheckedCreateInput;
}

/** Ambil baris beasiswa aktif beserta relasi siswa-nya. */
async function findActiveBeasiswa(id: number) {
  return prisma.beasiswa.findFirst({
    where: { id: BigInt(id), deleted_at: null },
    include: { siswa: true },
  });
}

/**
 * Pastikan siswa yang dirujuk berada di dalam wilayah user.
 *
 * Beasiswa tidak punya kolom wilayah sendiri — row-scope dibangun dari
 * relasi `siswa`. Jadi validasi dilakukan terhadap data siswa tujuan.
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
 * Pastikan baris beasiswa (beserta siswanya) berada di dalam wilayah user.
 *
 * @throws forbidden bila baris berada di luar wilayah user.
 */
function assertBeasiswaWithinScope(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
  baris: { siswa: { provinsi: string | null; kabkota: string | null } },
): void {
  assertSiswaWithinScope(user, baris.siswa);
}

/**
 * Buat beasiswa baru.
 *
 * @throws notFound bila siswa yang dirujuk tidak ada.
 * @throws forbidden bila siswa berada di luar wilayah user.
 */
export async function createBeasiswa(
  input: BeasiswaInput,
  context: BeasiswaMutationContext,
): Promise<{ id: number; data: unknown }> {
  const siswa = await prisma.siswa.findFirst({
    where: { id: BigInt(input.siswa_id), deleted_at: null },
  });
  if (!siswa) {
    throw notFound(`Siswa dengan id ${input.siswa_id} tidak ditemukan`);
  }

  // Siswa tujuan harus berada di wilayah user — termasuk untuk administrator
  // yang scope-nya kosong, supaya record tidak pernah menempel ke siswa
  // wilayah lain tanpa sengaja.
  assertSiswaWithinScope(context.user, siswa);

  const row = await prisma.beasiswa.create({ data: toDbData(input) });

  await writeAudit({
    table: 'beasiswa',
    action: 'INSERT',
    recordId: Number(row.id),
    newData: row,
    userId: context.user.id,
    serverIp: context.serverIp,
    requestUrl: context.requestUrl,
  });

  return { id: Number(row.id), data: row };
}

/**
 * Perbarui beasiswa.
 *
 * @throws notFound bila baris tidak ada / sudah dihapus.
 * @throws forbidden bila baris (atau siswa tujuan) berada di luar wilayah user.
 */
export async function updateBeasiswa(
  id: number,
  input: Partial<BeasiswaInput>,
  context: BeasiswaMutationContext,
): Promise<{ id: number; data: unknown }> {
  const baris = await findActiveBeasiswa(id);
  if (!baris) {
    throw notFound(`Beasiswa dengan id ${id} tidak ditemukan`);
  }

  // Baris yang mau diubah harus milik wilayah user.
  assertBeasiswaWithinScope(context.user, baris);

  const data: Record<string, unknown> = { updated_at: new Date() };
  if (input.siswa_id !== undefined) {
    const siswa = await prisma.siswa.findFirst({
      where: { id: BigInt(input.siswa_id), deleted_at: null },
    });
    if (!siswa) {
      throw notFound(`Siswa dengan id ${input.siswa_id} tidak ditemukan`);
    }
    // Siswa tujuan baru juga harus berada di wilayah user — memindahkan
    // record ke siswa provinsi lain harus ditolak.
    assertSiswaWithinScope(context.user, siswa);
    data.siswa_id = BigInt(input.siswa_id);
  }

  for (const column of FILLABLE_COLUMNS) {
    const value = input[column];
    if (value === undefined) continue;
    data[column] = value === '' ? null : value;
  }

  const row = await prisma.beasiswa.update({
    where: { id: BigInt(id) },
    data: data as unknown as Prisma.BeasiswaUncheckedUpdateInput,
  });

  await writeAudit({
    table: 'beasiswa',
    action: 'UPDATE',
    recordId: id,
    oldData: baris,
    newData: row,
    userId: context.user.id,
    serverIp: context.serverIp,
    requestUrl: context.requestUrl,
  });

  return { id: Number(row.id), data: row };
}

/**
 * Soft delete satu beasiswa.
 *
 * @throws notFound bila baris tidak ada / sudah dihapus.
 * @throws forbidden bila baris berada di luar wilayah user.
 */
export async function deleteBeasiswa(
  id: number,
  context: BeasiswaMutationContext,
): Promise<{ id: number }> {
  const baris = await findActiveBeasiswa(id);
  if (!baris) {
    throw notFound(`Beasiswa dengan id ${id} tidak ditemukan`);
  }

  // Baris yang mau dihapus harus milik wilayah user.
  assertBeasiswaWithinScope(context.user, baris);

  const row = await prisma.beasiswa.update({
    where: { id: BigInt(id) },
    data: { deleted_at: new Date(), updated_at: new Date() },
  });

  await writeAudit({
    table: 'beasiswa',
    action: 'DELETE',
    recordId: id,
    oldData: baris,
    newData: row,
    userId: context.user.id,
    serverIp: context.serverIp,
    requestUrl: context.requestUrl,
  });

  return { id: Number(row.id) };
}

/**
 * Ambil satu beasiswa untuk print preview.
 *
 * Mengembalikan `null` bila baris tidak ada atau berada di luar wilayah user.
 */
export async function findBeasiswaForPrint(
  id: number,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<{
  id: number;
  data: Record<string, unknown>;
  siswa: Record<string, unknown>;
} | null> {
  const scope = buildRelationScopePredicate<Prisma.BeasiswaWhereInput>(user);
  const row = await prisma.beasiswa.findFirst({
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
