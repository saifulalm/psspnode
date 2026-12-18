import { unduhCsv } from '../../lib/unduh';
import { buatPdfLaporan, type IsiLaporan } from '../analysis/laporanPdf';
import type { HasilPivot } from './reportData';

/**
 * Ekspor Report Center (R26) — PDF + CSV.
 *
 * Prinsip yang sama dengan ekspor R25:
 * - **Dibangun di KLIEN** — server tak tahu bahasa pengguna.
 * - **Angka dari payload yang sama** dengan yang tampil di layar — PDF/CSV
 *   tak mungkin berbeda dari UI.
 * - Tanpa dependensi baru: PDF pakai `buatPdfLaporan` (penulis milik
 *   repo), CSV pakai `unduhCsv` (`lib/unduh.ts`).
 *
 * Modul ini PURE: tanpa React, tanpa jaringan.
 */

/** Fungsi terjemahan (sama dengan hasil `useI18n`). */
export type Terjemah = (
  kunci: string,
  vars?: Record<string, string | number>,
) => string;

/** Opsi ekspor pivot. */
export interface OpsiEkspor {
  /** Judul laporan (dipakai di kop PDF & nama berkas). */
  judul: string;
  /** Subjudul laporan. */
  subjudul: string;
  /** Hasil pivot dari server. */
  hasil: HasilPivot;
  /** Label kolom pertama (dimensi baris). */
  labelDimensi: string;
  /** Label metrik utama. */
  labelMetrik: string;
  /** Bahasa aktif untuk format angka. */
  bahasa: 'id' | 'en';
  /** Fungsi terjemahan (label siap pakai). */
  t: Terjemah;
}

/**
 * Format angka sesuai bahasa.
 *
 * @param nilai Angka (boleh null).
 * @param bahasa Bahasa aktif.
 * @param desimal Jumlah desimal.
 */
function fmt(nilai: number | null, bahasa: 'id' | 'en', desimal = 0): string {
  if (nilai === null || !Number.isFinite(nilai)) return '—';
  return new Intl.NumberFormat(bahasa === 'en' ? 'en-GB' : 'id-ID', {
    minimumFractionDigits: desimal,
    maximumFractionDigits: desimal,
  }).format(nilai);
}

/**
 * Deskripsi baris pivot — label dimensi digabung dengan " / ".
 *
 * @param baris Satu baris pivot.
 */
function labelBaris(baris: { nilai: string[] }): string {
  return baris.nilai.join(' / ');
}

/**
 * Bangun kepala & baris tabel CSV.
 *
 * Kalau ada dimensi kolom, tabel di-flatten: satu baris per kombinasi
 * label baris + label kolom. Sel kosong ditandai "—" (tak ada data).
 *
 * @param opsi Opsi ekspor.
 */
function bangunTabel({
  hasil,
  labelDimensi,
  labelMetrik,
  bahasa,
}: OpsiEkspor): { kepala: string[]; baris: string[][] } {
  const labelKolom = hasil.kolom[0]?.nilai ?? [];
  const adaKolom = labelKolom.length > 0;

  if (!adaKolom) {
    return {
      kepala: [labelDimensi, labelMetrik],
      baris: hasil.baris.map((baris) => [
        labelBaris(baris),
        fmt(baris.sel[0]?.[0] ?? null, bahasa),
      ]),
    };
  }

  const kepala = [labelDimensi, ...labelKolom.map((kolom) => `${labelMetrik} - ${kolom}`)];
  const baris = hasil.baris.map((baris) => [
    labelBaris(baris),
    ...labelKolom.map((_, index) => fmt(baris.sel[0]?.[index] ?? null, bahasa)),
  ]);

  return { kepala, baris };
}

/**
 * Unduh pivot sebagai CSV (UTF-8 + BOM).
 *
 * @param opsi Opsi ekspor.
 */
export function eksporCsv(opts: OpsiEkspor): void {
  const { kepala, baris } = bangunTabel(opts);
  const nama = `laporan-${opts.judul.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
  unduhCsv(nama, kepala, baris);
}

/**
 * Bangun isi PDF dari hasil pivot.
 *
 * @param opsi Opsi ekspor.
 */
export function bangunIsiPdf(opts: OpsiEkspor): IsiLaporan {
  const { hasil, bahasa, t } = opts;
  const { kepala, baris } = bangunTabel(opts);
  const labelKolom = hasil.kolom[0]?.nilai ?? [];

  // Subtotal per label baris ditandai "Subtotal" — supaya pembaca tahu angka
  // itu agregat lintas kolom, bukan salah satu kolom.
  //
  // Tanda "Σ" tak bisa dipakai: PDF memakai WinAnsiEncoding yang tak punya
  // glif itu, hasilnya literal "?" di dokumen.
  const labelSubtotal = t('laporan.pdf.subtotal');
  const barisSigma = hasil.baris.map((baris) => {
    const total = baris.metrik[0];
    return [
      labelBaris(baris),
      ...(labelKolom.length
        ? labelKolom.map((_, index) => fmt(baris.sel[0]?.[index] ?? null, bahasa))
        : []),
      `${labelSubtotal} ${fmt(total, bahasa)}`,
    ];
  });

  const kepalaSigma = [
    opts.labelDimensi,
    ...(labelKolom.length
      ? labelKolom.map((kolom) => `${opts.labelMetrik} - ${kolom}`)
      : []),
    `${opts.labelMetrik} - ${labelSubtotal}`,
  ];

  const isi: IsiLaporan = {
    judul: opts.judul,
    subjudul: opts.subjudul,
    meta: [
      `${t('laporan.meta.dataset')}: ${hasil.dataset}`,
      `${t('laporan.meta.baris')}: ${fmt(hasil.meta.barisTersaring, bahasa)}`,
      `${t('laporan.meta.total')}: ${fmt(hasil.total, bahasa)}`,
    ],
    judulRingkasan: t('laporan.pdf.ringkasan'),
    judulWawasan: t('laporan.pdf.catatanMetode'),
    judulCatatan: t('laporan.pdf.catatanMetode'),
    labelRekomendasi: t('laporan.pdf.rekomendasi'),
    ringkasan: [
      { label: t('laporan.meta.total'), nilai: fmt(hasil.total, bahasa) },
      {
        label: t('laporan.meta.barisTersaring'),
        nilai: fmt(hasil.meta.barisTersaring, bahasa),
      },
      {
        label: t('laporan.meta.barisDatar'),
        nilai: fmt(hasil.meta.barisDatar, bahasa),
      },
    ],
    wawasan: [],
    catatan: [
      t('laporan.pdf.catatanBasis', { basis: t(`laporan.pdf.basis.${hasil.basis}`) }),
    ],
    kaki: 'PSSP — Report Center',
    bagian: [
      {
        judul: t('laporan.pdf.tabelPivot'),
        tabel: { kolom: kepalaSigma.map((judul, index) => ({ judul, lebar: index === 0 ? 2 : 1, rata: index === 0 ? 'kiri' : 'kanan' })), baris: barisSigma },
      },
      {
        judul: t('laporan.pdf.tabelRingkas'),
        tabel: {
          kolom: kepala.map((judul, index) => ({
            judul,
            lebar: index === 0 ? 2 : 1,
            rata: index === 0 ? 'kiri' : 'kanan',
          })),
          baris,
        },
      },
    ],
  };

  return isi;
}

/**
 * Unduh pivot sebagai PDF.
 *
 * @param opsi Opsi ekspor.
 */
export function eksporPdf(opts: OpsiEkspor): void {
  const byte = buatPdfLaporan(bangunIsiPdf(opts));
  const nama = `laporan-${opts.judul.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`;
  const blob = new Blob([byte as unknown as BlobPart], { type: 'application/pdf' });
  const alamat = URL.createObjectURL(blob);
  const tautan = document.createElement('a');
  tautan.href = alamat;
  tautan.download = nama;
  document.body.appendChild(tautan);
  tautan.click();
  document.body.removeChild(tautan);
  window.setTimeout(() => URL.revokeObjectURL(alamat), 0);
}
