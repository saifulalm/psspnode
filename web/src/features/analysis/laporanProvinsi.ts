import { buatPdfLaporan, type IsiLaporan, type BagianLaporan } from './laporanPdf';
import type { LembarProvinsi, Sebaran } from './lembarProvinsi';
import type { KunciTerjemah } from '../../i18n/kamus';

/**
 * Susun isi PDF laporan satu provinsi.
 *
 * Memakai generator PDF yang sudah ada (`laporanPdf.ts`) — tak ada dependensi
 * baru. Isinya: ringkasan KPI, tabel sebaran (kab/kota, kampus, jurusan,
 * gender, status, negara, jenjang, program), dan kelengkapan data.
 *
 * @param lembar Payload lembar provinsi.
 * @param t Fungsi terjemahan dari `useI18n`.
 */
export function susunIsiLaporanProvinsi(
  lembar: LembarProvinsi,
  t: (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string,
): IsiLaporan {
  /** Baris tabel dari sebaran — dibatasi 12 baris teratas. */
  const baris = (sebaran: Sebaran[], batas = 12): string[][] =>
    sebaran.slice(0, batas).map((item) => [item.label, String(item.total), `${item.porsi}%`]);

  const kolomSebaran = [
    { judul: t('analisis.provinsi.laporanBagianKabkota'), lebar: 3 },
    { judul: t('analisis.kolomBeasiswa'), lebar: 1, rata: 'kanan' as const },
    { judul: t('analisis.laporanKolomPorsi'), lebar: 1, rata: 'kanan' as const },
  ];

  const bagian: BagianLaporan[] = [
    {
      judul: t('analisis.provinsi.laporanBagianKabkota'),
      tabel: { kolom: kolomSebaran, baris: baris(lembar.perKabkota) },
    },
    {
      judul: t('analisis.provinsi.laporanBagianKampus'),
      tabel: { kolom: kolomSebaran, baris: baris(lembar.perKampus) },
    },
    {
      judul: t('analisis.provinsi.laporanBagianJurusan'),
      tabel: { kolom: kolomSebaran, baris: baris(lembar.perJurusan) },
    },
    {
      judul: t('analisis.provinsi.laporanBagianGender'),
      tabel: { kolom: kolomSebaran, baris: baris(lembar.perGender) },
    },
    {
      judul: t('analisis.provinsi.laporanBagianStatus'),
      tabel: { kolom: kolomSebaran, baris: baris(lembar.perStatusSiswa) },
    },
    {
      judul: t('analisis.provinsi.laporanBagianNegara'),
      tabel: { kolom: kolomSebaran, baris: baris(lembar.perNegara) },
    },
    {
      judul: t('analisis.provinsi.laporanBagianJenjang'),
      tabel: {
        kolom: kolomSebaran,
        baris: baris(
          lembar.perJenjang.map((item) => ({
            label: item.jenjang,
            total: item.total,
            porsi: item.porsi,
          })),
        ),
      },
    },
    {
      judul: t('analisis.provinsi.laporanBagianProgram'),
      tabel: { kolom: kolomSebaran, baris: baris(lembar.perProgram) },
    },
  ];

  const kelengkapan = lembar.kelengkapan;
  bagian.push({
    judul: t('analisis.provinsi.laporanBagianKelengkapan'),
    tabel: {
      kolom: [
        { judul: t('analisis.provinsi.kelengkapanKolomNama'), lebar: 3 },
        { judul: t('analisis.provinsi.kelengkapanKolomTerisi'), lebar: 1, rata: 'kanan' },
        { judul: t('analisis.provinsi.kelengkapanKolomTotal'), lebar: 1, rata: 'kanan' },
        { judul: t('analisis.laporanKolomPorsi'), lebar: 1, rata: 'kanan' },
      ],
      baris: [
        [
          t('analisis.provinsi.kelengkapanLabel.kabkota'),
          String(kelengkapan.kabkota.terisi),
          String(kelengkapan.kabkota.total),
          `${kelengkapan.kabkota.persen}%`,
        ],
        [
          t('analisis.provinsi.kelengkapanLabel.gender'),
          String(kelengkapan.gender.terisi),
          String(kelengkapan.gender.total),
          `${kelengkapan.gender.persen}%`,
        ],
        [
          t('analisis.provinsi.kelengkapanLabel.ipk'),
          String(kelengkapan.ipk.terisi),
          String(kelengkapan.ipk.total),
          `${kelengkapan.ipk.persen}%`,
        ],
        [
          t('analisis.provinsi.kelengkapanLabel.tahunMulai'),
          String(kelengkapan.tahunMulai.terisi),
          String(kelengkapan.tahunMulai.total),
          `${kelengkapan.tahunMulai.persen}%`,
        ],
        [
          t('analisis.provinsi.kelengkapanLabel.kelulusanTepatWaktu'),
          String(kelengkapan.kelulusanTepatWaktu.terisi),
          String(kelengkapan.kelulusanTepatWaktu.total),
          `${kelengkapan.kelulusanTepatWaktu.persen}%`,
        ],
      ],
    },
  });

  return {
    judul: t('analisis.provinsi.laporanJudulPdf', { provinsi: lembar.provinsi }),
    subjudul: t('analisis.provinsi.laporanSubjudulPdf', { provinsi: lembar.provinsi }),
    meta: [
      t('analisis.provinsi.laporanCatatan1'),
      t('analisis.laporanMetaWaktu', { waktu: new Date().toLocaleString('id-ID') }),
    ],
    judulRingkasan: t('analisis.provinsi.laporanRingkasan'),
    judulWawasan: t('analisis.provinsi.wawasanJudul'),
    judulCatatan: t('analisis.laporanBagianCatatan'),
    labelRekomendasi: t('analisis.insight.saranLabel'),
    ringkasan: [
      { label: t('analisis.provinsi.kpiPeserta'), nilai: String(lembar.kpi.peserta) },
      { label: t('analisis.provinsi.kpiBaris'), nilai: String(lembar.kpi.barisBeasiswa) },
      { label: t('analisis.provinsi.kpiKampus'), nilai: String(lembar.kpi.kampus) },
      { label: t('analisis.provinsi.kpiJurusan'), nilai: String(lembar.kpi.jurusan) },
      { label: t('analisis.provinsi.kpiIpk'), nilai: lembar.kpi.ipk?.toFixed(2) ?? '-' },
      { label: t('analisis.provinsi.kpiBiaya'), nilai: String(lembar.kpi.biaya) },
      { label: t('analisis.provinsi.kpiRealisasi'), nilai: String(lembar.kpi.realisasi) },
      { label: t('analisis.provinsi.kpiTunggakan'), nilai: String(lembar.kpi.tunggakan) },
    ],
    bagian,
    wawasan: [],
    catatan: [
      t('analisis.provinsi.laporanCatatan1'),
      t('analisis.provinsi.laporanCatatan2'),
      t('analisis.provinsi.laporanCatatan3'),
    ],
    kaki: t('analisis.provinsi.laporanKaki', { provinsi: lembar.provinsi }),
  };
}

/**
 * Bangun byte PDF laporan provinsi.
 *
 * @param lembar Payload lembar provinsi.
 * @param t Fungsi terjemahan dari `useI18n`.
 */
export function buatPdfProvinsi(
  lembar: LembarProvinsi,
  t: (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string,
): Uint8Array {
  return buatPdfLaporan(susunIsiLaporanProvinsi(lembar, t));
}
