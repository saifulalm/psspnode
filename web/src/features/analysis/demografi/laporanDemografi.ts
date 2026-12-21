/**
 * Ekspor laporan dashboard analisis & demografi (R25) — PDF + CSV.
 *
 * Prinsip yang dipegang (ruling permanen ekspor dokumen PSSP):
 * - **Ekspor dibangun di KLIEN**, bukan server. Server tak tahu bahasa
 *   pengguna, jadi label harus lewat `t()` supaya ikut bahasa topbar.
 * - **Angka berasal dari payload yang sama** dengan yang tampil di layar —
 *   jadi PDF/CSV tak mungkin berbeda dari UI.
 * - Tanpa dependensi baru: PDF memakai penulis milik repo (`laporanPdf.ts`),
 *   CSV memakai `unduhCsv` (`lib/unduh.ts`).
 *
 * Modul ini PURE: tanpa React, tanpa jaringan, tanpa DOM.
 */
import {
  buatPdfLaporan,
  formatAngka,
  formatPersen,
  type BagianLaporan,
  type IsiLaporan,
  type ItemGrafik,
  type KotakKpi,
  type NadaGrafik,
} from '../laporanPdf';
import type { DashboardDemografi, SebaranItem } from './demografiData';
import { terjemahLabel } from './labelTaksonomi';
import type { KunciTerjemah } from '../../../i18n/kamus';

/** Fungsi terjemahan (sama dengan yang dihasilkan `useI18n`). */
export type Terjemah = (
  kunci: KunciTerjemah,
  vars?: Record<string, string | number>,
) => string;

/** Jumlah baris tabel per sebaran (isi penuh di PDF, tapi dibatasi biar terbaca). */
const BARIS_TABEL = 12;

/** Warna nada grafik per urutan — teratas aksen, sisanya lembut. */
function nadaUntuk(i: number): NadaGrafik {
  if (i === 0) return 'aksen';
  if (i < 3) return 'kuat';
  return 'lembut';
}

/** Ubah sebaran (label) menjadi item grafik. */
function itemGrafik(sebaran: SebaranItem[], t: Terjemah, batas = 8): ItemGrafik[] {
  return sebaran.slice(0, batas).map((item, i) => ({
    label: terjemahLabel(item.label, t),
    nilai: item.total,
    tampil: `${formatAngka(item.total)} (${formatPersen(item.porsi)}%)`,
    nada: nadaUntuk(i),
  }));
}

/**
 * Ubah sebaran peta (yang memakai `nama`, bukan `label`) menjadi item grafik.
 *
 * Entri peta negara & kab/kota TAKAN punya field `label` — makanya fungsi
 * terpisah, jangan pakai `itemGrafik` untuk mereka.
 */
function itemGrafikPeta(
  sebaran: Array<{ nama: string; total: number; porsi: number }>,
  batas = 8,
): ItemGrafik[] {
  return sebaran.slice(0, batas).map((item, i) => ({
    label: item.nama,
    nilai: item.total,
    tampil: `${formatAngka(item.total)} (${formatPersen(item.porsi)}%)`,
    nada: nadaUntuk(i),
  }));
}

/** Kotak KPI ringkasan (5 KPI utama + jumlah baris). */
function kotakKpi(data: DashboardDemografi, t: Terjemah): KotakKpi[] {
  return [
    {
      label: t('demografi.kpi.penerima'),
      nilai: formatAngka(data.kpi.penerimaBeasiswa),
      satuan: t('demografi.kpi.penerimaCatatan', {
        baris: formatAngka(data.kpi.barisBeasiswa),
      }),
    },
    {
      label: t('demografi.kpi.negara'),
      nilai: formatAngka(data.kpi.negaraTujuan),
    },
    {
      label: t('demografi.kpi.universitas'),
      nilai: formatAngka(data.kpi.universitas),
    },
    {
      label: t('demografi.kpi.provinsi'),
      nilai: formatAngka(data.kpi.provinsiAsal),
    },
    {
      label: t('demografi.kpi.daerah'),
      nilai: formatAngka(data.kpi.asalDaerah),
    },
  ];
}

/**
 * Baris tabel sebaran (label, jumlah, porsi).
 *
 * Label taksonomi (kategori keberlanjutan & IPK) diterjemahkan dulu — kalau
 * tidak, PDF/CSV mode English memuat campuran dua bahasa.
 */
function barisTabel(
  sebaran: SebaranItem[],
  t: Terjemah,
  batas = BARIS_TABEL,
): string[][] {
  return sebaran.slice(0, batas).map((item) => [
    terjemahLabel(item.label, t),
    formatAngka(item.total),
    `${formatPersen(item.porsi)}%`,
  ]);
}

/** Baris tabel sebaran peta — nama wilayah sebagai label. */
function barisTabelPeta(
  sebaran: Array<{ nama: string; total: number; porsi: number }>,
  batas = BARIS_TABEL,
): string[][] {
  return sebaran.slice(0, batas).map((item) => [
    item.nama,
    formatAngka(item.total),
    `${formatPersen(item.porsi)}%`,
  ]);
}

/**
 * Susun isi PDF laporan demografi.
 *
 * @param data Payload dashboard demografi (satu request = satu sumber angka).
 * @param t    Fungsi terjemahan.
 */
export function susunIsiLaporanDemografi(
  data: DashboardDemografi,
  t: Terjemah,
): IsiLaporan {
  const bagian: BagianLaporan[] = [
    {
      judul: t('demografi.pdf.bagianNegara'),
      kunci: 'negara',
      paragraf: [t('demografi.pdf.catatanNegara', { total: formatAngka(data.petaNegara.total) })],
      grafik: {
        jenis: 'bar',
        item: itemGrafikPeta(data.petaNegara.daftar),
        catatan: t('demografi.pdf.sumberNegara'),
      },
      tabel: {
        kolom: [
          { judul: t('demografi.pdf.kolomNegara'), lebar: 3 },
          { judul: t('demografi.pdf.kolomJumlah'), lebar: 1, rata: 'kanan' },
          { judul: t('analisis.laporanKolomPorsi'), lebar: 1, rata: 'kanan' },
        ],
        baris: barisTabelPeta(data.petaNegara.daftar),
      },
    },
    {
      judul: t('demografi.pdf.bagianKabkota'),
      kunci: 'kabkota',
      paragraf: [
        t('demografi.pdf.catatanKabkota', { total: formatAngka(data.petaKabkota.total) }),
      ],
      grafik: {
        jenis: 'bar',
        item: itemGrafikPeta(data.petaKabkota.daftar),
        catatan: t('demografi.pdf.sumberKabkota'),
      },
      tabel: {
        kolom: [
          { judul: t('demografi.pdf.kolomKabkota'), lebar: 3 },
          { judul: t('demografi.pdf.kolomProvinsi'), lebar: 2 },
          { judul: t('demografi.pdf.kolomJumlah'), lebar: 1, rata: 'kanan' },
          { judul: t('analisis.laporanKolomPorsi'), lebar: 1, rata: 'kanan' },
        ],
        baris: data.petaKabkota.daftar.slice(0, BARIS_TABEL).map((item) => [
          item.nama,
          item.provinsi,
          formatAngka(item.total),
          `${formatPersen(item.porsi)}%`,
        ]),
      },
    },
    {
      judul: t('demografi.pdf.bagianDemografi'),
      kunci: 'demografi',
      grafik: {
        jenis: 'donut',
        item: itemGrafik(data.perJenjang, t),
        catatan: t('demografi.jenjang.catatan'),
      },
      tabel: {
        kolom: [
          { judul: t('demografi.pdf.kolomLabel'), lebar: 3 },
          { judul: t('demografi.pdf.kolomJumlah'), lebar: 1, rata: 'kanan' },
          { judul: t('analisis.laporanKolomPorsi'), lebar: 1, rata: 'kanan' },
        ],
        baris: [
          ...barisTabel(data.perJenjang, t).map((b) => [`${t('demografi.jenjang.judul')} — ${b[0]}`, b[1], b[2]]),
          ...barisTabel(data.perGender, t).map((b) => [`${t('demografi.gender.judul')} — ${b[0]}`, b[1], b[2]]),
          ...barisTabel(data.perProvinsi, t).map((b) => [`${t('demografi.provinsi.judul')} — ${b[0]}`, b[1], b[2]]),
        ],
      },
    },
    {
      judul: t('demografi.pdf.bagianIpk'),
      kunci: 'ipk',
      paragraf: [
        t('demografi.ipk.catatan', {
          total: formatAngka(data.ipk.total),
          rerata: data.ipk.rerata !== null ? String(data.ipk.rerata) : '-',
        }),
      ],
      grafik: {
        jenis: 'bar',
        // R33: grafik PDF ikut panel di layar — 4 kategori capaian, bukan
        // histogram 8 bin (grafik & tabel harus angka yang SAMA).
        item: data.ipk.kategori.map((item) => ({
          label: terjemahLabel(item.label, t),
          nilai: item.total,
          tampil: `${item.porsi}%`,
          nada: 'aksen' as NadaGrafik,
        })),
        catatan: t('demografi.ipk.catatan', {
          total: formatAngka(data.ipk.total),
          rerata: data.ipk.rerata !== null ? String(data.ipk.rerata) : '-',
        }),
      },
      tabel: {
        kolom: [
          { judul: t('demografi.pdf.kolomLabel'), lebar: 3 },
          { judul: t('demografi.pdf.kolomJumlah'), lebar: 1, rata: 'kanan' },
          { judul: t('analisis.laporanKolomPorsi'), lebar: 1, rata: 'kanan' },
        ],
        // Peserta tanpa IPK tetap tampil sebagai baris "Kosong / -" supaya
        // total tabel = jumlah peserta, sama seperti panel di layar.
        baris: [
          ...barisTabel(data.ipk.kategori, t),
          [
            t('demografi.ipk.rentangKosong'),
            formatAngka(data.ipk.tanpaIpk),
            '—',
          ],
        ],
      },
    },
    {
      judul: t('demografi.pdf.bagianKeberlanjutan'),
      kunci: 'keberlanjutan',
      paragraf: [
        t('demografi.keberlanjutan.catatan', {
          total: formatAngka(data.keberlanjutan.total),
        }),
      ],
      grafik: {
        jenis: 'donut',
        item: itemGrafik(data.keberlanjutan.kategori, t),
        catatan: t('demografi.keberlanjutan.judul'),
      },
      tabel: {
        kolom: [
          { judul: t('demografi.pdf.kolomLabel'), lebar: 3 },
          { judul: t('demografi.pdf.kolomJumlah'), lebar: 1, rata: 'kanan' },
          { judul: t('analisis.laporanKolomPorsi'), lebar: 1, rata: 'kanan' },
        ],
        baris: [
          ...barisTabel(data.keberlanjutan.kategori, t),
          [
            t('demografi.tepatWaktu.ya'),
            formatAngka(data.keberlanjutan.tepatWaktu.ya),
            `${formatPersen(data.keberlanjutan.tepatWaktu.persen)}%`,
          ],
          [
            t('demografi.tepatWaktu.tidak'),
            formatAngka(data.keberlanjutan.tepatWaktu.tidak),
            '-',
          ],
          [
            t('demografi.tepatWaktu.belum'),
            formatAngka(data.keberlanjutan.tepatWaktu.belum),
            '-',
          ],
        ],
      },
    },
  ];

  // Daftar isi — nomor halaman diukur ulang oleh `buatPdfLaporan` (dua-pass).
  const daftarIsi = [
    {
      nomor: '1',
      judul: t('demografi.pdf.judulRingkasan'),
      halaman: '2',
      kunci: 'ringkasan',
    },
    ...bagian.map((item, i) => ({
      nomor: String(i + 2),
      judul: item.judul,
      halaman: '-',
      kunci: item.kunci,
    })),
  ];

  return {
    judul: t('demografi.pdf.judul'),
    subjudul: t('demografi.pdf.subjudul'),
    meta: [
      t('demografi.pdf.metaFilter', { filter: t('demografi.pdf.metaTanpaFilter') }),
      t('analisis.laporanMetaWaktu', { waktu: new Date().toLocaleString('id-ID') }),
    ],
    judulDaftarIsi: t('demografi.pdf.judulDaftarIsi'),
    daftarIsi,
    judulRingkasan: t('demografi.pdf.judulRingkasan'),
    kpi: kotakKpi(data, t),
    judulWawasan: '',
    judulCatatan: t('demografi.pdf.judulCatatan'),
    labelRekomendasi: '',
    ringkasan: [],
    bagian,
    wawasan: [],
    catatan: [
      t('demografi.satuan.penerima', {
        peserta: formatAngka(data.kpi.penerimaBeasiswa),
        baris: formatAngka(data.kpi.barisBeasiswa),
      }),
      t('demografi.satuan.baris'),
      t('demografi.satuan.gender'),
      t('demografi.pdf.catatanAkhir'),
    ],
    kaki: t('demografi.pdf.kaki'),
  };
}

/**
 * Bangun byte PDF laporan demografi.
 *
 * @param data Payload dashboard demografi.
 * @param t    Fungsi terjemahan.
 */
export function buatPdfDemografi(data: DashboardDemografi, t: Terjemah): Uint8Array {
  return buatPdfLaporan(susunIsiLaporanDemografi(data, t));
}

/**
 * Susun baris CSV — satu file, semua dimensi di-stack dengan kolom `bagian`.
 *
 * @param data Payload dashboard demografi.
 * @param t    Fungsi terjemahan.
 */
export function susunBarisCsvDemografi(
  data: DashboardDemografi,
  t: Terjemah,
): string[][] {
  const baris: string[][] = [];

  const dorong = (bagian: string, label: string, total: number, persen: number | null) => {
    baris.push([bagian, label, String(total), persen === null ? '' : String(persen)]);
  };

  // KPI
  dorong(t('demografi.pdf.bagianKpi'), t('demografi.kpi.penerima'), data.kpi.penerimaBeasiswa, null);
  dorong(t('demografi.pdf.bagianKpi'), t('demografi.kpi.negara'), data.kpi.negaraTujuan, null);
  dorong(t('demografi.pdf.bagianKpi'), t('demografi.kpi.universitas'), data.kpi.universitas, null);
  dorong(t('demografi.pdf.bagianKpi'), t('demografi.kpi.provinsi'), data.kpi.provinsiAsal, null);
  dorong(t('demografi.pdf.bagianKpi'), t('demografi.kpi.daerah'), data.kpi.asalDaerah, null);

  // Sebaran
  for (const item of data.petaNegara.daftar) {
    dorong(t('demografi.pdf.bagianNegara'), item.nama, item.total, item.porsi);
  }
  for (const item of data.petaKabkota.daftar) {
    dorong(t('demografi.pdf.bagianKabkota'), `${item.nama} — ${item.provinsi}`, item.total, item.porsi);
  }
  for (const item of data.perJenjang) {
    dorong(t('demografi.jenjang.judul'), item.label, item.total, item.porsi);
  }
  for (const item of data.perGender) {
    dorong(t('demografi.gender.judul'), item.label, item.total, item.porsi);
  }
  for (const item of data.perProvinsi) {
    dorong(t('demografi.provinsi.judul'), item.label, item.total, item.porsi);
  }
  for (const item of data.ipk.kategori) {
    dorong(t('demografi.ipk.judul'), terjemahLabel(item.label, t), item.total, item.porsi);
  }
  for (const item of data.keberlanjutan.kategori) {
    dorong(
      t('demografi.keberlanjutan.judul'),
      terjemahLabel(item.label, t),
      item.total,
      item.porsi,
    );
  }
  dorong(
    t('demografi.tepatWaktu.judul'),
    t('demografi.tepatWaktu.ya'),
    data.keberlanjutan.tepatWaktu.ya,
    data.keberlanjutan.tepatWaktu.persen,
  );
  dorong(
    t('demografi.tepatWaktu.judul'),
    t('demografi.tepatWaktu.tidak'),
    data.keberlanjutan.tepatWaktu.tidak,
    null,
  );
  dorong(
    t('demografi.tepatWaktu.judul'),
    t('demografi.tepatWaktu.belum'),
    data.keberlanjutan.tepatWaktu.belum,
    null,
  );

  return baris;
}
