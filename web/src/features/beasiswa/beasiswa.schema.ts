import { z } from 'zod';
import { STATUS_BEASISWA, STATUS_SISWA } from '@pssp/shared';

/**
 * Skema validasi form Beasiswa (langkah "Data Beasiswa" pada wizard peserta).
 *
 * Cerminan dari `beasiswaSchema` di server
 * (`server/src/services/beasiswa.mutation.service.ts`) supaya kesalahan
 * tertangkap lebih awal — server tetap menjadi penjaga terakhir.
 *
 * PENTING:
 * - kolom opsional yang form kirim sebagai string kosong (`''`) harus
 *   dianggap "tidak diisi", bukan error;
 * - nilai TIDAK dikoerce menjadi angka di sisi klien — form tetap menyimpan
 *   string apa adanya (input = output), sedangkan server yang mengonversi
 *   ke tipe kolomnya. Kalau dikoerce di klien, angka `0` jadi ambigu dengan
 *   "belum diisi".
 */

/**
 * Kolom opsional boleh dikosongkan oleh pengguna, dan form mengirimnya sebagai
 * string kosong (`''`). Skema ini menerima `''` sebagai nilai yang sah.
 *
 * @param skema Skema dasar kolom opsional.
 */
const opsional = <T extends z.ZodTypeAny>(skema: T) => z.union([z.literal(''), skema]);

/**
 * Kolom numerik opsional — tetap berupa string di sisi klien, tapi hanya
 * boleh berisi angka (dengan tanda desimal) dan berada di dalam rentang.
 *
 * Batas hanya dipasang bila memang ada di server (`ipk` dibatasi 0–4),
 * supaya klien tidak menolak nilai yang sah menurut server.
 *
 * @param maksimal Nilai terbesar yang boleh (tanpa batas bila undefined).
 * @param minimal Nilai terkecil yang boleh (tanpa batas bila undefined).
 */
const angka = (maksimal?: number, minimal?: number) =>
  z.string().superRefine((nilai, ctx) => {
    if (nilai.trim() === '') return;
    if (!/^-?\d+([.,]\d+)?$/.test(nilai.trim())) {
      ctx.addIssue({ code: 'custom', message: 'Harus berupa angka' });
      return;
    }
    const hasil = Number(nilai.replace(',', '.'));
    if (maksimal !== undefined && hasil > maksimal) {
      ctx.addIssue({
        code: 'custom',
        message: `Nilai tidak boleh lebih dari ${maksimal}`,
      });
    }
    if (minimal !== undefined && hasil < minimal) {
      ctx.addIssue({
        code: 'custom',
        message: `Nilai tidak boleh kurang dari ${minimal}`,
      });
    }
  });

/**
 * Skema form Beasiswa (create & edit).
 *
 * CATATAN PENTING soal field "wajib":
 * - Legacy (`app/views/partials/beasiswa/add.php`) menandai sebagian field
 *   dengan bintang merah sebagai PETUNJUK, tapi tidak menegakkan itu di
 *   server — kolom `beasiswa` di database semuanya nullable kecuali
 *   `siswa_id`.
 * - Server Node (`beasiswaSchema`) likewise hanya mewajibkan `siswa_id`.
 *
 * Karena itu skema ini TIDAK menolak field kosong: Uninstalling form
 * legacy (yang sudah bisa menyimpan data kosong) dengan membuat
 * penyimpanannya ditolak adalah perubahan perilaku yang tidak diminta.
 * Penegakan tetap milik server.
 */
export const beasiswaFormSchema = z.object({
  nama_siswa: z.string().trim().optional(),
  nik: opsional(z.string().max(32)).optional(),
  jenis_kelamin: opsional(z.enum(['Pria', 'Wanita'])).optional(),
  provinsi: opsional(z.string()).optional(),
  negara: opsional(z.string()).optional(),
  negara_bagian: opsional(z.string()).optional(),
  universitas: opsional(z.string()).optional(),
  jurusan: opsional(z.string()).optional(),
  jenjang_pendidikan: opsional(z.string()).optional(),
  status_siswa: opsional(z.enum(STATUS_SISWA)).optional(),
  status_beasiswa: opsional(z.enum(STATUS_BEASISWA)).optional(),
  status_universitas: opsional(z.enum(['Aktif', 'Tidak Aktif'])).optional(),
  ipk: opsional(angka(4, 0)).optional(),
  ip_semester_terakhir: opsional(angka(4, 0)).optional(),
  informasi_periode_ipk: opsional(z.string()).optional(),
  rekomendasi: opsional(z.string()).optional(),
  tahun_dimulai_beasiswa: opsional(angka()).optional(),
  tahun_akhir_beasiswa: opsional(angka()).optional(),
  estimasi_kelulusan: opsional(angka()).optional(),
  kelulusan_tepat_waktu: opsional(z.enum(['Ya', 'Tidak'])).optional(),
  tanggal_release_transkrip: opsional(z.string()).optional(),
  mata_uang: opsional(z.string()).optional(),
  biaya_hidup: opsional(angka()).optional(),
  realisasi_biayahidup: opsional(angka()).optional(),
  biaya_pendidikan: opsional(angka()).optional(),
  realisasi_biayapendidikan: opsional(angka()).optional(),
  tunggakan: opsional(angka()).optional(),
  norek_siswa: opsional(z.string()).optional(),
  norek_universitas: opsional(z.string()).optional(),
  website_universitas: opsional(z.string()).optional(),
  catatan_evaluasi_transkrip_khs: opsional(z.string()).optional(),
  keterangan: opsional(z.string()).optional(),
  notes: opsional(z.string()).optional(),
  email_akademik: opsional(z.string().email('Format email tidak valid')).optional(),
  dientry_oleh: opsional(z.string()).optional(),
});

/**
 * Tipe nilai form Beasiswa (kelompok jenjang pertama).
 */
export type BeasiswaFormValues = z.infer<typeof beasiswaFormSchema>;

/**
 * Tipe nilai form Beasiswa LENGKAP — kelompok jenjang pertama + kedua.
 *
 * Field jenjang kedua berprefiks `kedua_` dan semuanya opsional.
 */
export type BeasiswaFormLengkapValues = z.infer<typeof beasiswaFormLengkapSchema>;

/** Nilai default form Beasiswa — string kosong supaya input selalu controlled. */
export const KOSONG_BEASISWA: BeasiswaFormValues = {
  nama_siswa: '',
  nik: '',
  jenis_kelamin: '',
  provinsi: '',
  negara: '',
  negara_bagian: '',
  universitas: '',
  jurusan: '',
  jenjang_pendidikan: '',
  status_siswa: '',
  status_beasiswa: '',
  status_universitas: '',
  ipk: '',
  ip_semester_terakhir: '',
  informasi_periode_ipk: '',
  rekomendasi: '',
  tahun_dimulai_beasiswa: '',
  tahun_akhir_beasiswa: '',
  estimasi_kelulusan: '',
  kelulusan_tepat_waktu: '',
  tanggal_release_transkrip: '',
  mata_uang: '',
  biaya_hidup: '',
  realisasi_biayahidup: '',
  biaya_pendidikan: '',
  realisasi_biayapendidikan: '',
  tunggakan: '',
  norek_siswa: '',
  norek_universitas: '',
  website_universitas: '',
  catatan_evaluasi_transkrip_khs: '',
  keterangan: '',
  notes: '',
  email_akademik: '',
  dientry_oleh: '',
};

/**
 * Nama field Beasiswa yang WAJIB diisi pada langkah "Data Beasiswa".
 *
 * Daftar mengikuti field bertanda bintang pada legacy
 * `app/views/partials/beasiswa/add.php`.
 */
export const BEASISWA_REQUIRED_FIELDS = [
  'nama_siswa',
  'status_siswa',
  'universitas',
  'negara',
  'negara_bagian',
  'jurusan',
  'jenjang_pendidikan',
] as const;

/**
 * Field kelompok JENJANG KEDUA (R13).
 *
 * Sifat: opsional. Bila seluruhnya kosong, wizard hanya membuat SATU baris
 * `beasiswa` (perilaku R12). Bila ada isinya, pemanggil membuat DUA baris
 * untuk satu peserta — karena tabel `beasiswa` punya FK `siswa_id` TANPA
 * constraint UNIQUE, satu peserta memang boleh punya S1 sekaligus S2.
 *
 * Prefix `kedua_` dipakai supaya field-nya bisa hidup di SATU form RHF
 * tanpa bentrok dengan kelompok pertama.
 */
export const BEASISWA_KEDUA_FIELDS = [
  'kedua_universitas',
  'kedua_jurusan',
  'kedua_jenjang_pendidikan',
  'kedua_negara',
  'kedua_negara_bagian',
  'kedua_ipk',
  'kedua_tahun_dimulai_beasiswa',
  'kedua_tahun_akhir_beasiswa',
  'kedua_status_beasiswa',
] as const;

/**
 * Field jenjang kedua pada skema form Beasiswa.
 *
 * Sengaja TIDAK divalidasi ketat: server hanya mewajibkan `siswa_id`,
 * jadi klien tak boleh lebih ketat dari server (lihat catatan di atas).
 */
const kelompokKedua = {
  kedua_universitas: opsional(z.string()),
  kedua_jurusan: opsional(z.string()),
  kedua_jenjang_pendidikan: opsional(z.string()),
  kedua_negara: opsional(z.string()),
  kedua_negara_bagian: opsional(z.string()),
  kedua_ipk: opsional(angka(4, 0)),
  kedua_tahun_dimulai_beasiswa: opsional(angka()),
  kedua_tahun_akhir_beasiswa: opsional(angka()),
  kedua_status_beasiswa: opsional(z.string()),
};

/**
 * Skema form Beasiswa LENGKAP — termasuk kelompok jenjang kedua (R13).
 *
 * Dipakai wizard peserta. Skema dasar (`beasiswaFormSchema`) tetap
 * tersedia untuk pemakaian lain.
 */
export const beasiswaFormLengkapSchema = beasiswaFormSchema.extend(kelompokKedua);

/**
 * Nilai default kelompok jenjang kedua — string kosong supaya input
 * selalu controlled.
 */
export const KOSONG_BEASISWA_KEDUA = {
  kedua_universitas: '',
  kedua_jurusan: '',
  kedua_jenjang_pendidikan: '',
  kedua_negara: '',
  kedua_negara_bagian: '',
  kedua_ipk: '',
  kedua_tahun_dimulai_beasiswa: '',
  kedua_tahun_akhir_beasiswa: '',
  kedua_status_beasiswa: '',
} as const;

/**
 * Cek apakah kelompok jenjang kedua terisi.
 *
 * Cukup satu field non-kosong ⇒ peserta punya jenjang kedua.
 *
 * @param values Nilai form.
 */
export function adaIsianJenjangKedua(
  values: Partial<Record<(typeof BEASISWA_KEDUA_FIELDS)[number], string>>,
): boolean {
  return BEASISWA_KEDUA_FIELDS.some((field) => {
    const nilai = values[field];
    return typeof nilai === 'string' && nilai.trim() !== '';
  });
}

/**
 * Pecah nilai form jadi dua payload `beasiswa`.
 *
 * Payload pertama = kelompok jenjang pertama; payload kedua = kelompok
 * jenjang kedua (hanya kalau terisi). Field `kedua_*` TIDAK ikut di
 * payload — pemanggil memakainya sebagai pemisah.
 *
 * @param values Nilai form gabungan.
 * @returns Array payload (panjang 1 atau 2).
 */
export function pecahJenjang(
  values: Record<string, unknown>,
): Array<Record<string, unknown>> {
  const payloadSatu: Record<string, unknown> = {};

  for (const [key, nilai] of Object.entries(values)) {
    if (key.startsWith('kedua_')) continue;
    if (nilai === undefined || nilai === '') continue;
    payloadSatu[key] = nilai;
  }

  const payloadDua: Record<string, unknown> = {};
  for (const field of BEASISWA_KEDUA_FIELDS) {
    const nilai = values[field];
    if (typeof nilai !== 'string' || nilai.trim() === '') continue;
    // Buang prefix `kedua_` → kembali ke nama kolom aslinya.
    payloadDua[field.replace('kedua_', '')] = nilai.trim();
  }

  return Object.keys(payloadDua).length > 0 ? [payloadSatu, payloadDua] : [payloadSatu];
}
