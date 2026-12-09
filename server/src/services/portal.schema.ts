import { z } from 'zod';

/**
 * Validasi isian "Lengkapi Profil" milik akun siswa.
 *
 * Hanya kolom yang boleh diubah sendiri oleh mahasiswa: kontak dan domisili.
 * Identitas akademik (nama, email login, NIK, status beasiswa) tetap wewenang
 * administrator, jadi tidak ada di skema ini dan diabaikan bila dikirim.
 */

/** Teks opsional: string kosong diperlakukan sebagai `null`. */
const teksOpsional = (maks: number) =>
  z
    .string()
    .trim()
    .max(maks, `Maksimal ${maks} karakter`)
    .transform((nilai) => (nilai === '' ? null : nilai))
    .nullable()
    .optional();

/** Tanggal lahir `YYYY-MM-DD`, harus tanggal nyata dan tidak di masa depan. */
const tanggalLahir = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD')
  .refine((nilai) => {
    const tanggal = new Date(`${nilai}T00:00:00Z`);
    return !Number.isNaN(tanggal.getTime()) && tanggal.toISOString().startsWith(nilai);
  }, 'Tanggal tidak valid')
  .refine((nilai) => new Date(`${nilai}T00:00:00Z`).getTime() <= Date.now(), 'Tanggal lahir tidak boleh di masa depan');

export const portalProfilSchema = z
  .object({
    notelp: z
      .string()
      .trim()
      .max(25, 'Maksimal 25 karakter')
      .regex(/^[0-9+()\-\s]*$/, 'Nomor telepon hanya boleh angka, spasi, +, -, dan tanda kurung')
      .transform((nilai) => (nilai === '' ? null : nilai))
      .nullable()
      .optional(),
    alamat: teksOpsional(300),
    provinsi: teksOpsional(80),
    kabkota: teksOpsional(80),
    jkelamin: z.enum(['Pria', 'Wanita'], { message: 'Pilih Pria atau Wanita' }).nullable().optional(),
    tanggallahir: tanggalLahir.nullable().optional(),
  })
  .refine((nilai) => Object.values(nilai).some((isi) => isi !== undefined), {
    message: 'Tidak ada data yang diubah',
  });

export type PortalProfilInput = z.infer<typeof portalProfilSchema>;
