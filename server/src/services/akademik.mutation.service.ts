import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import type { CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { conflict, notFound } from '../lib/errors';
import { writeAudit } from './audit.service';

/**
 * Mutasi katalog akademik: Universitas & Jurusan.
 *
 * Aturan yang dijaga:
 * - nama kampus unik tanpa memandang kapitalisasi (paritas `nama_universitas`
 *   di legacy yang dipakai sebagai kunci relasi),
 * - jurusan unik di dalam satu universitas,
 * - hapus = soft delete (`deleted_at`) supaya relasi beasiswa lama tetap utuh,
 * - setiap mutasi dicatat di `app_logs` + `audit_log` lewat `writeAudit`.
 */

/** Konteks audit sebuah mutasi. */
export interface AkademikMutationContext {
  user: CurrentUser;
  serverIp?: string | null;
  requestUrl?: string | null;
}

const teksOpsional = z
  .string()
  .trim()
  .max(255, 'Maksimal 255 karakter')
  .transform((nilai) => (nilai === '' ? null : nilai))
  .nullish();

const emailOpsional = z
  .string()
  .trim()
  .max(255)
  .refine((nilai) => nilai === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(nilai), {
    message: 'Format email tidak valid',
  })
  .transform((nilai) => (nilai === '' ? null : nilai))
  .nullish();

/** Body POST/PATCH universitas. */
export const universitasSchema = z.object({
  nama_universitas: z
    .string()
    .trim()
    .min(2, 'Nama universitas minimal 2 karakter')
    .max(255, 'Nama universitas maksimal 255 karakter'),
  status_universitas: teksOpsional,
  website_universitas: teksOpsional,
  negara: teksOpsional,
  negara_bagian: teksOpsional,
  alamat_pos_universitas: teksOpsional,
  nomor_telepon: teksOpsional,
  pic_internasional_nama: teksOpsional,
  pic_internasional_jabatan: teksOpsional,
  pic_internasional_email: emailOpsional,
  pic_internasional_no_telp: teksOpsional,
  pic_keuangan_nama: teksOpsional,
  pic_keuangan_jabatan: teksOpsional,
  pic_keuangan_email: emailOpsional,
  pic_keuangan_no_telp: teksOpsional,
  norek_universitas: teksOpsional,
  admin_kemahasiswaan: teksOpsional,
  kontak_darurat_nama: teksOpsional,
  kontak_darurat_no_telp: teksOpsional,
  kontak_darurat_relasi: teksOpsional,
  dokumen_mo_u_lo_i: teksOpsional,
});

/** Body PATCH universitas: semua kolom opsional. */
export const universitasUpdateSchema = universitasSchema.partial();

/** Body POST jurusan. */
export const jurusanSchema = z.object({
  universitas_id: z
    .string()
    .regex(/^\d+$/, 'Universitas wajib dipilih')
    .describe('ID universitas'),
  jurusan: z
    .string()
    .trim()
    .min(2, 'Nama jurusan minimal 2 karakter')
    .max(255, 'Nama jurusan maksimal 255 karakter'),
  panduan_kurikulum: teksOpsional,
});

/** Body PATCH jurusan: semua kolom opsional. */
export const jurusanUpdateSchema = jurusanSchema.partial();

export type UniversitasInput = z.infer<typeof universitasSchema>;
export type UniversitasUpdateInput = z.infer<typeof universitasUpdateSchema>;
export type JurusanInput = z.infer<typeof jurusanSchema>;
export type JurusanUpdateInput = z.infer<typeof jurusanUpdateSchema>;

/** Kolom universitas yang boleh dikirim klien. */
type DataUniversitas = Omit<Prisma.UniversitasUncheckedCreateInput, 'nama_universitas'> & {
  nama_universitas?: string;
};

/** Susun kolom universitas yang dikirim, dengan tipe Prisma yang benar. */
function dataUniversitas(input: Partial<UniversitasInput>): DataUniversitas {
  const data: DataUniversitas = {};
  if (input.nama_universitas !== undefined) data.nama_universitas = input.nama_universitas;
  if (input.status_universitas !== undefined) data.status_universitas = input.status_universitas;
  if (input.website_universitas !== undefined) {
    data.website_universitas = input.website_universitas;
  }
  if (input.negara !== undefined) data.negara = input.negara;
  if (input.negara_bagian !== undefined) data.negara_bagian = input.negara_bagian;
  if (input.alamat_pos_universitas !== undefined) {
    data.alamat_pos_universitas = input.alamat_pos_universitas;
  }
  if (input.nomor_telepon !== undefined) data.nomor_telepon = input.nomor_telepon;
  if (input.pic_internasional_nama !== undefined) {
    data.pic_internasional_nama = input.pic_internasional_nama;
  }
  if (input.pic_internasional_jabatan !== undefined) {
    data.pic_internasional_jabatan = input.pic_internasional_jabatan;
  }
  if (input.pic_internasional_email !== undefined) {
    data.pic_internasional_email = input.pic_internasional_email;
  }
  if (input.pic_internasional_no_telp !== undefined) {
    data.pic_internasional_no_telp = input.pic_internasional_no_telp;
  }
  if (input.pic_keuangan_nama !== undefined) data.pic_keuangan_nama = input.pic_keuangan_nama;
  if (input.pic_keuangan_jabatan !== undefined) {
    data.pic_keuangan_jabatan = input.pic_keuangan_jabatan;
  }
  if (input.pic_keuangan_email !== undefined) data.pic_keuangan_email = input.pic_keuangan_email;
  if (input.pic_keuangan_no_telp !== undefined) {
    data.pic_keuangan_no_telp = input.pic_keuangan_no_telp;
  }
  if (input.norek_universitas !== undefined) data.norek_universitas = input.norek_universitas;
  if (input.admin_kemahasiswaan !== undefined) {
    data.admin_kemahasiswaan = input.admin_kemahasiswaan;
  }
  if (input.kontak_darurat_nama !== undefined) {
    data.kontak_darurat_nama = input.kontak_darurat_nama;
  }
  if (input.kontak_darurat_no_telp !== undefined) {
    data.kontak_darurat_no_telp = input.kontak_darurat_no_telp;
  }
  if (input.kontak_darurat_relasi !== undefined) {
    data.kontak_darurat_relasi = input.kontak_darurat_relasi;
  }
  if (input.dokumen_mo_u_lo_i !== undefined) data.dokumen_mo_u_lo_i = input.dokumen_mo_u_lo_i;
  return data;
}

/** Parse id BigInt dari string angka; `null` bila tidak sah. */
function parseBigInt(raw: string | number): bigint | null {
  const teks = String(raw);
  if (!/^\d+$/.test(teks)) return null;
  try {
    return BigInt(teks);
  } catch {
    return null;
  }
}

/** Cek bentrok nama kampus (case-insensitive), kecuali baris `kecualiId`. */
async function pastikanNamaKampusUnik(nama: string, kecualiId?: bigint): Promise<void> {
  const bentrok = await prisma.universitas.findFirst({
    where: {
      deleted_at: null,
      nama_universitas: { equals: nama, mode: 'insensitive' },
      ...(kecualiId === undefined ? {} : { id: { not: kecualiId } }),
    },
    select: { id: true, nama_universitas: true },
  });
  if (bentrok) {
    throw conflict(`Universitas "${bentrok.nama_universitas}" sudah terdaftar`);
  }
}

/** Buat universitas baru. */
export async function createUniversitas(
  input: UniversitasInput,
  context: AkademikMutationContext,
): Promise<{ id: number }> {
  await pastikanNamaKampusUnik(input.nama_universitas);

  const row = await prisma.universitas.create({
    data: {
      ...dataUniversitas(input),
      nama_universitas: input.nama_universitas,
      dientry_oleh: String(context.user.id),
      created_at: new Date(),
      updated_at: new Date(),
    },
  });

  await writeAudit({
    table: 'universitas',
    action: 'INSERT',
    recordId: Number(row.id),
    newData: row,
    userId: context.user.id,
    serverIp: context.serverIp,
    requestUrl: context.requestUrl,
  });

  return { id: Number(row.id) };
}

/** Perbarui universitas. */
export async function updateUniversitas(
  id: number,
  input: UniversitasUpdateInput,
  context: AkademikMutationContext,
): Promise<{ id: number }> {
  const bigId = parseBigInt(id);
  const lama = bigId
    ? await prisma.universitas.findFirst({ where: { id: bigId, deleted_at: null } })
    : null;
  if (!lama) throw notFound(`Universitas dengan id ${id} tidak ditemukan`);

  if (input.nama_universitas !== undefined) {
    await pastikanNamaKampusUnik(input.nama_universitas, lama.id);
  }

  const row = await prisma.universitas.update({
    where: { id: lama.id },
    data: { ...dataUniversitas(input), updated_at: new Date() },
  });

  await writeAudit({
    table: 'universitas',
    action: 'UPDATE',
    recordId: Number(row.id),
    oldData: lama,
    newData: row,
    userId: context.user.id,
    serverIp: context.serverIp,
    requestUrl: context.requestUrl,
  });

  return { id: Number(row.id) };
}

/** Soft delete universitas beserta jurusannya. */
export async function deleteUniversitas(
  id: number,
  context: AkademikMutationContext,
): Promise<{ id: number }> {
  const bigId = parseBigInt(id);
  const lama = bigId
    ? await prisma.universitas.findFirst({ where: { id: bigId, deleted_at: null } })
    : null;
  if (!lama) throw notFound(`Universitas dengan id ${id} tidak ditemukan`);

  const sekarang = new Date();
  await prisma.$transaction([
    prisma.universitas.update({
      where: { id: lama.id },
      data: { deleted_at: sekarang, updated_at: sekarang },
    }),
    prisma.jurusan.updateMany({
      where: { universitas_id: lama.id, deleted_at: null },
      data: { deleted_at: sekarang, updated_at: sekarang },
    }),
  ]);

  await writeAudit({
    table: 'universitas',
    action: 'DELETE',
    recordId: Number(lama.id),
    oldData: lama,
    userId: context.user.id,
    serverIp: context.serverIp,
    requestUrl: context.requestUrl,
  });

  return { id: Number(lama.id) };
}

/** Buat jurusan baru pada universitas yang masih aktif. */
export async function createJurusan(
  input: JurusanInput,
  context: AkademikMutationContext,
): Promise<{ id: number }> {
  const universitasId = parseBigInt(input.universitas_id);
  const universitas = universitasId
    ? await prisma.universitas.findFirst({ where: { id: universitasId, deleted_at: null } })
    : null;
  if (!universitas) throw notFound(`Universitas dengan id ${input.universitas_id} tidak ditemukan`);

  const sudahAda = await prisma.jurusan.findFirst({
    where: {
      universitas_id: universitas.id,
      deleted_at: null,
      jurusan: { equals: input.jurusan, mode: 'insensitive' },
    },
    select: { id: true, jurusan: true },
  });
  if (sudahAda) {
    throw conflict(`Jurusan "${sudahAda.jurusan}" sudah ada di ${universitas.nama_universitas}`);
  }

  const row = await prisma.jurusan.create({
    data: {
      universitas_id: universitas.id,
      jurusan: input.jurusan,
      panduan_kurikulum: input.panduan_kurikulum ?? null,
      created_at: new Date(),
      updated_at: new Date(),
    },
  });

  await writeAudit({
    table: 'jurusan',
    action: 'INSERT',
    recordId: Number(row.id),
    newData: row,
    userId: context.user.id,
    serverIp: context.serverIp,
    requestUrl: context.requestUrl,
  });

  return { id: Number(row.id) };
}

/** Perbarui jurusan. */
export async function updateJurusan(
  id: number,
  input: JurusanUpdateInput,
  context: AkademikMutationContext,
): Promise<{ id: number }> {
  const bigId = parseBigInt(id);
  const lama = bigId ? await prisma.jurusan.findFirst({ where: { id: bigId, deleted_at: null } }) : null;
  if (!lama) throw notFound(`Jurusan dengan id ${id} tidak ditemukan`);

  const universitasId =
    input.universitas_id === undefined ? lama.universitas_id : parseBigInt(input.universitas_id);
  if (!universitasId) throw notFound(`Universitas dengan id ${input.universitas_id} tidak ditemukan`);

  const universitas = await prisma.universitas.findFirst({
    where: { id: universitasId, deleted_at: null },
    select: { id: true, nama_universitas: true },
  });
  if (!universitas) throw notFound(`Universitas dengan id ${input.universitas_id} tidak ditemukan`);

  const namaBaru = input.jurusan ?? lama.jurusan;
  const sudahAda = await prisma.jurusan.findFirst({
    where: {
      universitas_id: universitas.id,
      deleted_at: null,
      jurusan: { equals: namaBaru, mode: 'insensitive' },
      id: { not: lama.id },
    },
    select: { jurusan: true },
  });
  if (sudahAda) {
    throw conflict(`Jurusan "${sudahAda.jurusan}" sudah ada di ${universitas.nama_universitas}`);
  }

  const row = await prisma.jurusan.update({
    where: { id: lama.id },
    data: {
      ...(input.jurusan === undefined ? {} : { jurusan: input.jurusan }),
      ...(input.universitas_id === undefined ? {} : { universitas_id: universitas.id }),
      ...(input.panduan_kurikulum === undefined
        ? {}
        : { panduan_kurikulum: input.panduan_kurikulum }),
      updated_at: new Date(),
    },
  });

  await writeAudit({
    table: 'jurusan',
    action: 'UPDATE',
    recordId: Number(row.id),
    oldData: lama,
    newData: row,
    userId: context.user.id,
    serverIp: context.serverIp,
    requestUrl: context.requestUrl,
  });

  return { id: Number(row.id) };
}

/** Soft delete jurusan. */
export async function deleteJurusan(
  id: number,
  context: AkademikMutationContext,
): Promise<{ id: number }> {
  const bigId = parseBigInt(id);
  const lama = bigId ? await prisma.jurusan.findFirst({ where: { id: bigId, deleted_at: null } }) : null;
  if (!lama) throw notFound(`Jurusan dengan id ${id} tidak ditemukan`);

  const sekarang = new Date();
  await prisma.jurusan.update({
    where: { id: lama.id },
    data: { deleted_at: sekarang, updated_at: sekarang },
  });

  await writeAudit({
    table: 'jurusan',
    action: 'DELETE',
    recordId: Number(lama.id),
    oldData: lama,
    userId: context.user.id,
    serverIp: context.serverIp,
    requestUrl: context.requestUrl,
  });

  return { id: Number(lama.id) };
}
