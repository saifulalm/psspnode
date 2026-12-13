/**
 * Susun isi PDF "Laporan Analisis Beasiswa PSSP".
 *
 * Semua angka diambil dari `LembarProvinsi` — payload yang sama dengan yang
 * dipakai halaman `/analysis`, jadi PDF tak mungkin berbeda dari layar.
 *
 * Modul ini PURE: tak ada React, tak ada jaringan, tak ada DOM. Seluruh
 * keluaran berupa objek `IsiLaporan` yang lalu di-render `laporanPdf.ts`.
 */
import {
  buatPdfLaporan,
  formatAngka,
  formatPersen,
  formatRupiah,
  type BagianLaporan,
  type IsiLaporan,
  type ItemGrafik,
  type KotakKpi,
  type NadaGrafik,
  type WawasanLaporan,
} from './laporanPdf';
import type { KelengkapanProvinsi, LembarProvinsi, Sebaran } from './lembarProvinsi';
import { AMBANG_KOSONG, susunWawasanProvinsi, type Wawasan } from './wawasanProvinsi';
import type { KunciTerjemah } from '../../i18n/kamus';

/** Fungsi terjemahan (sama dengan yang dihasilkan `useI18n`). */
type Terjemah = (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string;

/** Jumlah baris tabel yang ditampilkan per sebaran. */
const BARIS_TABEL = 10;
/** Jumlah item grafik yang ditampilkan. */
const ITEM_GRAFIK = 8;

/**
 * Nada warna untuk item sebaran.
 *
 * Item pertama (teratas) memakai aksen; sisanya memakai nada lembut yang
 * mengikuti "kekuatan" — makin kecil porsi, makin redup. Ini membuat grafik
 * terbaca sebagai hierarki, bukan sekadar daftar.
 */
function nadaUntuk(i: number, total: number): NadaGrafik {
  if (i === 0) return 'aksen';
  if (total <= 1) return 'aksen';
  // Tiga teratas pakai nada kuat, sisanya lembut.
  if (i < 3) return 'kuat';
  return 'lembut';
}

/** Ubah sebaran menjadi item grafik (label, nilai, teks tampil). */
function itemGrafik(sebaran: Sebaran[], batas = ITEM_GRAFIK): ItemGrafik[] {
  return sebaran.slice(0, batas).map((baris, i) => ({
    label: baris.label,
    nilai: baris.total,
    tampil: `${formatAngka(baris.total)} (${formatPersen(baris.porsi)}%)`,
    nada: nadaUntuk(i, sebaran.length),
  }));
}

/**
 * Kolom tabel sebaran — judul kolom pertama **harus sesuai dimensinya**.
 *
 * Versi lama memakai satu `kolomSebaran` untuk semua tabel, sehingga tabel
 * kampus/jurusan/gender ikut berheader "Sebaran kabupaten/kota".
 */
function kolomSebaran(
  t: Terjemah,
  judulDimensi: string,
  judulJumlah = 'analisis.kolomBeasiswa',
): { judul: string; lebar: number; rata?: 'kiri' | 'kanan' }[] {
  return [
    { judul: t(judulDimensi as KunciTerjemah), lebar: 3 },
    { judul: t(judulJumlah as KunciTerjemah), lebar: 1, rata: 'kanan' },
    { judul: t('analisis.laporanKolomPorsi'), lebar: 1, rata: 'kanan' },
  ];
}

/** Baris tabel dari sebaran, dibatasi jumlah baris. */
function barisTabel(sebaran: Sebaran[], batas = BARIS_TABEL): string[][] {
  return sebaran.slice(0, batas).map((item) => [
    item.label,
    formatAngka(item.total),
    `${formatPersen(item.porsi)}%`,
  ]);
}

/**
 * Satu bagian sebaran lengkap: grafik + tabel.
 *
 * @param judul Judul bagian.
 * @param judulKolom Kunci kamus untuk judul kolom pertama.
 * @param sebaran Data sebaran.
 * @param t Fungsi terjemahan.
 * @param jenis Grafik: `bar` atau `donut`.
 */
function bagianSebaran(
  judul: string,
  kunci: string,
  judulKolom: KunciTerjemah,
  sebaran: Sebaran[],
  t: Terjemah,
  jenis: 'bar' | 'donut' = 'bar',
): BagianLaporan {
  return {
    judul,
    kunci,
    grafik: {
      jenis,
      item: itemGrafik(sebaran),
      catatan: t('analisis.provinsi.laporanCatatanGrafik'),
    },
    tabel: {
      kolom: kolomSebaran(t, judulKolom),
      baris: barisTabel(sebaran),
    },
  };
}

/** Daftar dimensi kelengkapan beserta labelnya. */
const DIMENSI_KELENGKAPAN: { kunci: keyof KelengkapanProvinsi; label: KunciTerjemah }[] = [
  { kunci: 'kabkota', label: 'analisis.provinsi.kelengkapanLabel.kabkota' },
  { kunci: 'gender', label: 'analisis.provinsi.kelengkapanLabel.gender' },
  { kunci: 'ipk', label: 'analisis.provinsi.kelengkapanLabel.ipk' },
  { kunci: 'tahunMulai', label: 'analisis.provinsi.kelengkapanLabel.tahunMulai' },
  {
    kunci: 'kelulusanTepatWaktu',
    label: 'analisis.provinsi.kelengkapanLabel.kelulusanTepatWaktu',
  },
];

/** Item progress bar kelengkapan data. */
function itemKelengkapan(lembar: LembarProvinsi, t: Terjemah): ItemGrafik[] {
  return DIMENSI_KELENGKAPAN.map((dimensi) => {
    const nilai = lembar.kelengkapan[dimensi.kunci];
    return {
      label: t(dimensi.label),
      nilai: nilai.persen,
      tampil: `${formatPersen(nilai.persen)}% (${formatAngka(nilai.terisi)} / ${formatAngka(nilai.total)})`,
      nada: nilai.persen < AMBANG_KOSONG ? ('risiko' as const) : ('kuat' as const),
    };
  });
}

/** Terjemahkan insight `wawasanProvinsi` ke format kartu laporan. */
function terjemahWawasan(daftar: Wawasan[], t: Terjemah): WawasanLaporan[] {
  return daftar.map((w) => ({
    tingkat: w.tingkat,
    judul: t(w.judul.kunci, w.judul.vars),
    uraian: t(w.uraian.kunci, w.uraian.vars),
    rekomendasi: t(w.rekomendasi.kunci, w.rekomendasi.vars),
  }));
}

/** Kotak KPI ringkasan eksekutif. */
function kotakKpi(lembar: LembarProvinsi, t: Terjemah): KotakKpi[] {
  const kpi = lembar.kpi;
  return [
    {
      label: t('analisis.provinsi.kpiPeserta'),
      nilai: formatAngka(kpi.peserta),
      satuan: t('analisis.provinsi.kpiPesertaSatuan'),
    },
    {
      label: t('analisis.provinsi.kpiBaris'),
      nilai: formatAngka(kpi.barisBeasiswa),
      satuan: t('analisis.provinsi.kpiBarisSatuan'),
    },
    {
      label: t('analisis.provinsi.kpiKampus'),
      nilai: formatAngka(kpi.kampus),
      satuan: t('analisis.provinsi.kpiKampusSatuan'),
    },
    {
      label: t('analisis.provinsi.kpiJurusan'),
      nilai: formatAngka(kpi.jurusan),
      satuan: t('analisis.provinsi.kpiJurusanSatuan'),
    },
    {
      label: t('analisis.provinsi.kpiIpk'),
      nilai: kpi.ipk === null ? '-' : kpi.ipk.toFixed(2),
      satuan: t('analisis.provinsi.kpiIpkSatuan'),
    },
    {
      label: t('analisis.provinsi.kpiBiaya'),
      nilai: formatRupiah(kpi.biaya),
      satuan: t('analisis.provinsi.kpiBiayaSatuan'),
    },
    {
      label: t('analisis.provinsi.kpiRealisasi'),
      nilai: formatRupiah(kpi.realisasi),
      satuan: t('analisis.provinsi.kpiRealisasiSatuan'),
    },
    {
      label: t('analisis.provinsi.kpiTunggakan'),
      nilai: formatRupiah(kpi.tunggakan),
      satuan: t('analisis.provinsi.kpiTunggakanSatuan'),
    },
  ];
}

/**
 * Susun isi PDF laporan satu provinsi (mode `provinsi`).
 *
 * @param lembar Payload lembar provinsi.
 * @param t Fungsi terjemahan.
 */
export function susunIsiLaporanProvinsi(lembar: LembarProvinsi, t: Terjemah): IsiLaporan {
  const modeSemua = lembar.mode === 'semua';
  const namaWilayah = modeSemua
    ? t('analisis.provinsi.laporanWilayahSemua')
    : lembar.provinsi;

  const bagian: BagianLaporan[] = [];

  // --- Perbandingan antar provinsi (khusus mode `semua`) ---------------------
  if (modeSemua && lembar.perProvinsi.length > 0) {
    bagian.push({
      judul: t('analisis.provinsi.laporanBagianPerbandingan'),
      kunci: 'perbandingan',
      paragraf: [t('analisis.provinsi.laporanPerbandinganCatatan')],
      grafik: {
        jenis: 'bar',
        item: lembar.perProvinsi.slice(0, ITEM_GRAFIK).map((baris, i) => ({
          label: baris.provinsi,
          nilai: baris.barisBeasiswa,
          tampil: `${formatAngka(baris.barisBeasiswa)} (${formatPersen(baris.porsi)}%)`,
          nada: nadaUntuk(i, lembar.perProvinsi.length),
        })),
        // Grafik & tabel memakai angka yang sama: jumlah BARIS beasiswa.
        catatan: t('analisis.provinsi.laporanCatatanGrafik'),
      },
      tabel: {
        kolom: kolomSebaran(t, 'analisis.provinsi.laporanKolomProvinsi'),
        baris: lembar.perProvinsi.slice(0, BARIS_TABEL).map((baris) => [
          baris.provinsi,
          formatAngka(baris.barisBeasiswa),
          `${formatPersen(baris.porsi)}%`,
        ]),
      },
    });
  }

  // --- Profil wilayah (mode `provinsi`) ------------------------------------
  // Menampilkan posisi provinsi terpilih di antara provinsi yang terlihat
  // akun, memakai `daftarProvinsi` (mode `semua` memakai perbandingan).
  if (!modeSemua && lembar.daftarProvinsi.length > 0) {
    const totalBaris = lembar.daftarProvinsi.reduce((n, item) => n + item.total, 0);
    const urutan = [...lembar.daftarProvinsi].sort((a, b) => b.total - a.total);
    const posisi = urutan.findIndex((item) => item.provinsi === lembar.provinsi);
    bagian.push({
      judul: t('analisis.provinsi.laporanBagianProfilWilayah'),
      kunci: 'profilWilayah',
      paragraf: [
        t('analisis.provinsi.laporanProfilWilayahCatatan', {
          provinsi: lembar.provinsi,
          peringkat: posisi >= 0 ? String(posisi + 1) : '-',
          jumlah: String(urutan.length),
        }),
      ],
      grafik: {
        jenis: 'bar',
        item: urutan.slice(0, ITEM_GRAFIK).map((item, i) => ({
          label: item.provinsi,
          nilai: item.total,
          tampil: `${formatAngka(item.total)} (${formatPersen(
            totalBaris > 0 ? (item.total / totalBaris) * 100 : 0,
          )}%)`,
          nada: item.provinsi === lembar.provinsi ? ('aksen' as const) : nadaUntuk(i, urutan.length),
        })),
        catatan: t('analisis.provinsi.laporanCatatanGrafik'),
      },
      tabel: {
        kolom: kolomSebaran(t, 'analisis.provinsi.laporanKolomProvinsi'),
        baris: urutan.slice(0, BARIS_TABEL).map((item) => [
          item.provinsi,
          formatAngka(item.total),
          `${formatPersen(totalBaris > 0 ? (item.total / totalBaris) * 100 : 0)}%`,
        ]),
      },
    });
  }

  // --- Sebaran territorial -------------------------------------------------
  bagian.push(
    bagianSebaran(
      t('analisis.provinsi.laporanBagianKabkota'),
      'kabkota',
      'analisis.provinsi.laporanKolomKabkota',
      lembar.perKabkota,
      t,
    ),
  );

  // --- Institusi & bidang studi --------------------------------------------
  bagian.push(
    bagianSebaran(
      t('analisis.provinsi.laporanBagianKampus'),
      'kampus',
      'analisis.provinsi.laporanKolomKampus',
      lembar.perKampus,
      t,
    ),
  );
  bagian.push(
    bagianSebaran(
      t('analisis.provinsi.laporanBagianJurusan'),
      'jurusan',
      'analisis.provinsi.laporanKolomJurusan',
      lembar.perJurusan,
      t,
    ),
  );

  // --- Komposisi peserta ----------------------------------------------------
  bagian.push(
    bagianSebaran(
      t('analisis.provinsi.laporanBagianGender'),
      'gender',
      'analisis.provinsi.laporanKolomGender',
      lembar.perGender,
      t,
      'donut',
    ),
  );
  bagian.push(
    bagianSebaran(
      t('analisis.provinsi.laporanBagianStatus'),
      'statusSiswa',
      'analisis.provinsi.laporanKolomStatusSiswa',
      lembar.perStatusSiswa,
      t,
      'donut',
    ),
  );
  bagian.push(
    bagianSebaran(
      t('analisis.provinsi.laporanBagianStatusBeasiswa'),
      'statusBeasiswa',
      'analisis.provinsi.laporanKolomStatusBeasiswa',
      lembar.perStatusBeasiswa,
      t,
    ),
  );

  // --- Studi di luar negeri ------------------------------------------------
  bagian.push(
    bagianSebaran(
      t('analisis.provinsi.laporanBagianNegara'),
      'negara',
      'analisis.provinsi.laporanKolomNegara',
      lembar.perNegara,
      t,
    ),
  );

  // --- Jenjang & program ----------------------------------------------------
  const jenjang = lembar.perJenjang.map((item) => ({
    label: item.jenjang,
    total: item.total,
    porsi: item.porsi,
  }));
  bagian.push(
    bagianSebaran(
      t('analisis.provinsi.laporanBagianJenjang'),
      'jenjang',
      'analisis.provinsi.laporanKolomJenjang',
      jenjang,
      t,
    ),
  );
  bagian.push(
    bagianSebaran(
      t('analisis.provinsi.laporanBagianProgram'),
      'program',
      'analisis.provinsi.laporanKolomProgram',
      lembar.perProgram,
      t,
    ),
  );

  // --- Tren & kelanjutan ----------------------------------------------------
  if (lembar.trenBulanan.length > 0) {
    bagian.push({
      judul: t('analisis.provinsi.laporanBagianTren'),
      kunci: 'tren',
      grafik: {
        jenis: 'garis',
        item: lembar.trenBulanan.map((bulan) => ({
          label: bulan.bulan,
          nilai: bulan.total,
        })),
        catatan: t('analisis.provinsi.laporanCatatanTren'),
      },
      tabel: {
        kolom: kolomSebaran(t, 'analisis.provinsi.laporanKolomBulan'),
        baris: lembar.trenBulanan.slice(0, BARIS_TABEL).map((bulan) => [
          bulan.bulan,
          formatAngka(bulan.total),
          '-',
        ]),
      },
    });
  }

  if (lembar.kelanjutan.transisi.length > 0) {
    bagian.push({
      judul: t('analisis.provinsi.laporanBagianKelanjutan'),
      kunci: 'kelanjutan',
      paragraf: [
        t('analisis.provinsi.laporanKelanjutanCatatan', {
          persen: formatPersen(lembar.kelanjutan.persenLanjut),
          total: formatAngka(lembar.kelanjutan.totalMahasiswa),
        }),
      ],
      tabel: {
        kolom: [
          { judul: t('analisis.provinsi.laporanKolomDari'), lebar: 2 },
          { judul: t('analisis.provinsi.laporanKolomKe'), lebar: 2 },
          { judul: t('analisis.provinsi.laporanKolomJumlah'), lebar: 1, rata: 'kanan' },
        ],
        baris: lembar.kelanjutan.transisi.slice(0, BARIS_TABEL).map((tr) => [
          tr.dari,
          tr.ke,
          formatAngka(tr.total),
        ]),
      },
    });
  }

  // --- Kualitas data --------------------------------------------------------
  bagian.push({
    judul: t('analisis.provinsi.laporanBagianKelengkapan'),
    kunci: 'kelengkapan',
    paragraf: [t('analisis.provinsi.laporanKelengkapanCatatan')],
    grafik: {
      jenis: 'progress',
      item: itemKelengkapan(lembar, t),
      catatan: t('analisis.provinsi.laporanCatatanKelengkapan'),
    },
    tabel: {
      kolom: [
        { judul: t('analisis.provinsi.kelengkapanKolomNama'), lebar: 3 },
        { judul: t('analisis.provinsi.kelengkapanKolomTerisi'), lebar: 1, rata: 'kanan' },
        { judul: t('analisis.provinsi.kelengkapanKolomTotal'), lebar: 1, rata: 'kanan' },
        { judul: t('analisis.laporanKolomPorsi'), lebar: 1, rata: 'kanan' },
      ],
      baris: DIMENSI_KELENGKAPAN.map((dimensi) => {
        const nilai = lembar.kelengkapan[dimensi.kunci];
        return [
          t(dimensi.label),
          formatAngka(nilai.terisi),
          formatAngka(nilai.total),
          `${formatPersen(nilai.persen)}%`,
        ];
      }),
    },
  });

  // --- Wawasan --------------------------------------------------------------
  const wawasan = terjemahWawasan(susunWawasanProvinsi(lembar), t);

  // --- Daftar isi -----------------------------------------------------------
  // Nomor halaman di sini adalah TEBAKAN; `buatPdfLaporan` mengukurnya
  // ulang lewat dua-pass render lalu menimpanya dengan angka sebenarnya.
  const daftarIsi = [
    {
      nomor: '1',
      judul: t('analisis.provinsi.laporanJudulRingkasan'),
      halaman: '2',
      kunci: 'ringkasan',
    },
    ...bagian.map((bagianItem, i) => ({
      nomor: String(i + 2),
      judul: bagianItem.judul,
      halaman: '-',
      kunci: bagianItem.kunci,
    })),
    {
      nomor: String(bagian.length + 2),
      judul: t('analisis.provinsi.laporanJudulWawasan'),
      halaman: '-',
      kunci: 'wawasan',
    },
    {
      nomor: String(bagian.length + 3),
      judul: t('analisis.provinsi.laporanJudulCatatan'),
      halaman: '-',
      kunci: 'catatan',
    },
  ];

  return {
    judul: t('analisis.provinsi.laporanJudulPdf', { provinsi: namaWilayah }),
    subjudul: t('analisis.provinsi.laporanSubjudulPdf', { provinsi: namaWilayah }),
    meta: [
      t('analisis.provinsi.laporanCatatan1'),
      t('analisis.laporanMetaWaktu', { waktu: new Date().toLocaleString('id-ID') }),
    ],
    judulDaftarIsi: t('analisis.provinsi.laporanJudulDaftarIsi'),
    daftarIsi,
    judulRingkasan: t('analisis.provinsi.laporanJudulRingkasan'),
    kpi: kotakKpi(lembar, t),
    judulWawasan: t('analisis.provinsi.laporanJudulWawasan'),
    judulCatatan: t('analisis.provinsi.laporanJudulCatatan'),
    labelRekomendasi: t('analisis.insight.saranLabel'),
    ringkasan: [],
    bagian,
    wawasan,
    catatan: [
      t('analisis.provinsi.laporanCatatan1'),
      t('analisis.provinsi.laporanCatatan2'),
      t('analisis.provinsi.laporanCatatan3'),
    ],
    kaki: t('analisis.provinsi.laporanKaki', { provinsi: namaWilayah }),
  };
}

/**
 * Bangun byte PDF laporan.
 *
 * @param lembar Payload lembar provinsi.
 * @param t Fungsi terjemahan.
 */
export function buatPdfProvinsi(lembar: LembarProvinsi, t: Terjemah): Uint8Array {
  return buatPdfLaporan(susunIsiLaporanProvinsi(lembar, t));
}
