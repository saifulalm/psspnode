import { z } from 'zod';

/**
 * Skema validasi form Pembayaran (Invoice & Transkrip).
 *
 * Cerminan dari `pembayaranSchema` di server
 * (`server/src/services/pembayaran.mutation.service.ts`) supaya kesalahan
 * tertangkap lebih awal — server tetap menjadi penjaga terakhir.
 *
 * PENTING (sama seperti modul `beasiswa`):
 * - kolom opsional yang form kirim sebagai string kosong (`''`) harus
 *   dianggap "tidak diisi", bukan error;
 * - nilai TIDAK dikoerce menjadi angka di sisi klien — form menyimpan string
 *   apa adanya (input = output), server yang mengonversi ke tipe kolomnya.
 */

/**
 * Kolom opsional boleh dikosongkan — string kosong adalah nilai sah.
 *
 * @param skema Skema dasar kolom opsional.
 */
const opsional = <T extends z.ZodTypeAny>(skema: T) => z.union([z.literal(''), skema]);

/**
 * Kolom numerik opsional — tetap string di sisi klien, tapi hanya boleh
 * berisi angka dan berada di dalam rentang.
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
 * Kolom tanggal opsional — format `YYYY-MM-DD`.
 *
 * Kosong berarti belum diisi (kolomnya nullable di database).
 */
const tanggal = z
  .string()
  .superRefine((nilai, ctx) => {
    if (nilai.trim() === '') return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nilai.trim())) {
      ctx.addIssue({ code: 'custom', message: 'Format tanggal harus YYYY-MM-DD' });
    }
  });

/**
 * Nilai `Status_Pembayaran` — PERSIS sama dengan legacy.
 *
 * Sumber: `app/views/partials/pembayaran/belum_dibayar.php:201-209`.
 */
export const STATUS_PEMBAYARAN = [
  'Belum Dibayar',
  'Siap Dibayar',
  'Sudah Dibayar',
] as const;

/** Tipe nilai status pembayaran. */
export type StatusPembayaran = (typeof STATUS_PEMBAYARAN)[number];

/**
 * Skema form Pembayaran (create & edit).
 *
 * Kolom `siswa_id` & `dientry_oleh` WAJIB (parity legacy `rules_array`).
 * Sisanya opsional — kolomnya nullable di database.
 *
 * CATATAN: `status_pembayaran` sengaja bertipe `string` (bukan enum
 * ketat) di sisi klien — form menyimpan string apa adanya (input =
 * output), dan PENEGAKAN nilai yang sah tetap milik server (3 nilai
 * legacy: "Belum Dibayar", "Siap Dibayar", "Sudah Dibayar"). Menolak
 * di klien dengan enum ketat akan membuat form tak bisa menampilkan
 * nilai lama yang tak dikenal.
 */
export const pembayaranFormSchema = z.object({
  siswa_id: z.coerce.number().int().positive('Siswa wajib dipilih'),
  tahun_akademik: opsional(angka(3000, 1900)).optional(),
  semester: opsional(z.string().max(32)).optional(),
  transcript_link: opsional(z.string().max(1024)).optional(),
  tanggal_rilis_transcript: opsional(tanggal).optional(),
  invoice_link: opsional(z.string().max(1024)).optional(),
  tanggal_rilis_invoice: opsional(tanggal).optional(),
  total_invoice: opsional(angka()).optional(),
  keterangan_invoice: opsional(z.string().max(1024)).optional(),
  tanggal_pembayaran: opsional(tanggal).optional(),
  bukti_pembayaran: opsional(z.string().max(1024)).optional(),
  status_pembayaran: opsional(z.string().max(50)).optional(),
  aktif_record: z.boolean().optional(),
  dientry_oleh: z.string().trim().min(1, 'Dientry Oleh wajib diisi'),
});

/** Tipe nilai form Pembayaran. */
export type PembayaranFormValues = z.infer<typeof pembayaranFormSchema>;

/**
 * Nilai default form Pembayaran — string kosong supaya input selalu
 * controlled.
 */
export const KOSONG_PEMBAYARAN: PembayaranFormValues = {
  siswa_id: 0,
  tahun_akademik: '',
  semester: '',
  transcript_link: '',
  tanggal_rilis_transcript: '',
  invoice_link: '',
  tanggal_rilis_invoice: '',
  total_invoice: '',
  keterangan_invoice: '',
  tanggal_pembayaran: '',
  bukti_pembayaran: '',
  status_pembayaran: '',
  aktif_record: true,
  dientry_oleh: '',
};

/**
 * Ubah nilai form jadi payload API.
 *
 * Field kosong dibuang — server memperlakukan `''` sebagai "null" untuk
 * kolom teks, tapi membuangnya lebih bersih dan menghindari galat
 * validasi pada kolom numerik.
 *
 * @param values Nilai form.
 */
export function toPembayaranPayload(
  values: PembayaranFormValues,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    siswa_id: values.siswa_id,
    dientry_oleh: values.dientry_oleh,
  };

  const opsionalTeks: (keyof PembayaranFormValues)[] = [
    'semester',
    'transcript_link',
    'tanggal_rilis_transcript',
    'invoice_link',
    'tanggal_rilis_invoice',
    'keterangan_invoice',
    'tanggal_pembayaran',
    'bukti_pembayaran',
    'status_pembayaran',
  ];

  for (const field of opsionalTeks) {
    const nilai = values[field];
    if (typeof nilai === 'string' && nilai.trim() !== '') {
      payload[field] = nilai.trim();
    }
  }

  // Numerik: string kosong dibuang, sisanya dikirim sebagai string —
  // server yang mengonversi (kirim sebagai number dari klien berisiko
  // kehilangan presisi & membingungkan zod).
  for (const field of ['tahun_akademik', 'total_invoice'] as const) {
    const nilai = values[field];
    if (typeof nilai === 'string' && nilai.trim() !== '') {
      payload[field] = nilai.trim();
    }
  }

  if (values.aktif_record !== undefined) {
    payload.aktif_record = values.aktif_record;
  }

  return payload;
}
