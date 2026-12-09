import { z } from 'zod';
import { JENIS_KELAMIN } from '@pssp/shared';

/**
 * Skema validasi form Siswa di sisi klien.
 *
 * Cerminan dari `siswaSchema` di server (`siswa.mutation.service.ts`) supaya
 * kesalahan tertangkap lebih awal — server tetap menjadi penjaga terakhir.
 *
 * PENTING: kolom opsional yang form kirim sebagai string kosong (`''`)
 * harus dianggap "tidak diisi", bukan error. Karena itu setiap field opsional
 * memakai union `opsional()` yang menerima string kosong sebagai nilai sah.
 */

/**
 * Kolom opsional boleh dikosongkan oleh pengguna, dan form mengirimnya sebagai
 * string kosong (`''`). Skema ini menerima `''` sebagai nilai yang sah —
 * string kosong bukan error, tapi tetap diteruskan sebagai `''` supaya tipe
 * data form tetap sederhana (input = output).
 *
 * @param skema Skema dasar kolom opsional.
 */
const opsional = <T extends z.ZodTypeAny>(skema: T) => z.union([z.literal(''), skema]);

/** Skema form Siswa (create & edit). */
export const siswaFormSchema = z.object({
  nama: z.string().trim().min(1, 'Nama wajib diisi'),
  nik: opsional(z.string().max(32)).optional(),
  jkelamin: opsional(z.enum(JENIS_KELAMIN)).optional(),
  email: z.string().trim().email('Format email tidak valid'),
  notelp: opsional(z.string().max(20)).optional(),
  provinsi: z.string().trim().min(1, 'Provinsi wajib diisi'),
  kabkota: opsional(z.string()).optional(),
  alamat: opsional(z.string()).optional(),
  profilephoto: opsional(z.string()).optional(),
  dientry_oleh: opsional(z.string()).optional(),
});

/** Tipe nilai form Siswa. */
export type SiswaFormValues = z.infer<typeof siswaFormSchema>;
