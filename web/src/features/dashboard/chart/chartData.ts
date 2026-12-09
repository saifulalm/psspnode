/**
 * Perhitungan chart dashboard — modul PURE.
 *
 * Tidak mengimpor React, three, atau DOM: seluruh fungsi di sini bisa diuji
 * penuh di jsdom tanpa WebGL. Layer render (SVG/three) hanya "menerjemahkan"
 * hasil fungsi-fungsi ini.
 */

/** Satu titik data chart. */
export interface ChartDatum {
  /** Label yang ditampilkan (nama provinsi, status, bulan). */
  label: string;
  /** Nilai absolut. */
  value: number;
  /** Warna dalam format hex. */
  color: string;
}

/** Palet Cerulean legacy — warna chart mengikuti tema shell. */
const WARNA_UTAMA = '#2FA4E7';
const WARNA_GELAP = '#033C73';
const WARNA_TERANG = '#54b4eb';

/** Warna khas per status siswa (paritas badge legacy). */
const WARNA_STATUS: Record<string, string> = {
  Aktif: '#2FA4E7',
  Wisuda: '#73A839',
  'Tidak Aktif': '#C71C22',
  Arsip: '#868e96',
};

/** Nama bulan Bahasa Indonesia untuk label tren. */
const NAMA_BULAN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

/**
 * Susun skala warna Cerulean berdasarkan nilai terhadap nilai maksimum.
 *
 * `max` nol atau tak valid → warna utama (tak ada divide-by-zero).
 *
 * @param value Nilai saat ini.
 * @param max Nilai maksimum pembanding.
 */
export function colorScale(value: number, max: number): string {
  if (!Number.isFinite(max) || max <= 0) return WARNA_UTAMA;

  const rasio = Math.min(1, Math.max(0, value / max));
  // Interpolasi dari gelap (#033C73) ke terang (#54b4eb) per kanal RGB.
  const awal = [0x03, 0x3c, 0x73];
  const akhir = [0x54, 0xb4, 0xeb];
  const kanal = awal.map((a, i) => Math.round(a + (akhir[i] - a) * rasio));

  return `#${kanal.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Bangun data bar chart per provinsi — urut descending by nilai.
 *
 * @param perProvinsi Agregasi per provinsi dari server.
 */
export function buildProvinceChart(
  perProvinsi: { provinsi: string; total: number }[],
): ChartDatum[] {
  const maks = perProvinsi.reduce((m, r) => Math.max(m, r.total), 0);

  return [...perProvinsi]
    .sort((a, b) => b.total - a.total || a.provinsi.localeCompare(b.provinsi))
    .map((row) => ({
      label: row.provinsi,
      value: row.total,
      color: colorScale(row.total, maks),
    }));
}

/**
 * Bangun data donut chart per status siswa.
 *
 * @param rows Agregasi per status siswa dari server.
 */
export function buildDonutChart(
  rows: { status_siswa: string; total: number }[],
): ChartDatum[] {
  const maks = rows.reduce((m, r) => Math.max(m, r.total), 0);

  return [...rows]
    .sort((a, b) => b.total - a.total || a.status_siswa.localeCompare(b.status_siswa))
    .map((row) => ({
      label: row.status_siswa,
      value: row.total,
      color: WARNA_STATUS[row.status_siswa] ?? colorScale(row.total, maks),
    }));
}

/**
 * Bangun data tren bulanan dengan label Bahasa Indonesia.
 *
 * @param trenBulanan Agregasi per bulan (format `YYYY-MM`) dari server.
 */
export function buildTrendChart(
  trenBulanan: { bulan: string; total: number }[],
): ChartDatum[] {
  const maks = trenBulanan.reduce((m, r) => Math.max(m, r.total), 0);

  return trenBulanan.map((row) => {
    // Format input `YYYY-MM` → tahun di bagian[0], bulan di bagian[1].
    const bagian = row.bulan.split('-');
    const tahun = bagian[0] ?? '';
    const indexBulan = Number(bagian[1]) - 1;
    const namaBulan = NAMA_BULAN[indexBulan] ?? bagian[1] ?? '';
    // Tahun ditampilkan 2 digit terakhir (2024 → "24").
    const tahunPendek = tahun.slice(-2);

    return {
      label: `${namaBulan} ${tahunPendek}`,
      value: row.total,
      color: colorScale(row.total, maks),
    };
  });
}

/**
 * Bangun chart perbandingan biaya pendidikan vs realisasi.
 *
 * @param totalBiaya Total biaya pendidikan tercatat.
 * @param totalRealisasi Total realisasi biaya pendidikan.
 */
export function buildCostChart(
  totalBiaya: number,
  totalRealisasi: number,
  label: { biaya: string; realisasi: string } = { biaya: 'Biaya', realisasi: 'Realisasi' },
): ChartDatum[] {
  const maks = Math.max(totalBiaya, totalRealisasi);

  return [
    { label: label.biaya, value: totalBiaya, color: WARNA_GELAP },
    { label: label.realisasi, value: totalRealisasi, color: WARNA_TERANG },
  ].map((d) => ({ ...d, color: maks > 0 ? d.color : WARNA_UTAMA }));
}

/**
 * Format nominal ringkas sadar mata uang untuk label chart.
 *
 * Rp 5.104.530.170 → "Rp5,1 miliar", US$ 5.104.530,17 → "$5,1 jt".
 *
 * @param nilai Nominal.
 * @param currency Kode mata uang ISO (default USD — invoice PSSP dalam USD).
 */
export function formatUangRingkas(nilai: number, currency = 'USD'): string {
  const kode = (currency || 'USD').toUpperCase();
  const simbol = kode === 'USD' ? '$' : kode === 'IDR' ? 'Rp' : `${kode} `;

  if (!Number.isFinite(nilai)) return `${simbol}0`;

  const absolut = Math.abs(nilai);
  const satuan =
    absolut >= 1_000_000_000
      ? { bagi: 1_000_000_000, s: 'miliar' }
      : absolut >= 1_000_000
        ? { bagi: 1_000_000, s: 'jt' }
        : absolut >= 1_000
          ? { bagi: 1_000, s: 'rb' }
          : null;

  if (!satuan) {
    return `${simbol}${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(nilai)}`;
  }

  const teks = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(
    nilai / satuan.bagi,
  );

  return `${simbol}${teks} ${satuan.s}`;
}

/**
 * Format angka rupiah dengan pemisah ribuan titik.
 *
 * @param nilai Nominal rupiah.
 */
/**
 * Susun label & posisi garis grid sumbu-Y.
 *
 * Sumbu-Y dimulai dari 0 (bukan nilai minimum data) supaya pembaca bisa
 * membandingkan tinggi antar-bulan tanpa menghitung manual. `y` adalah
 * INDEKS baris (0 = paling atas), konversi ke piksel dilakukan di
 * komponen chart.
 *
 * @param maks Nilai data terbesar.
 * @param jumlahGrid Jumlah interval (default 4 → 5 garis termasuk 0 & maks).
 */
export function buildYAxis(maks: number, jumlahGrid = 4): { nilai: number; y: number }[] {
  const atas = maks > 0 ? maks : 1;
  const langkah = atas / jumlahGrid;
  const hasil: { nilai: number; y: number }[] = [];

  // Array diurutkan dari nilai terkecil (0) ke terbesar — enak dibaca &
  // diuji. `y` adalah indeks baris dari ATAS (0 = paling atas), jadi
  // nilai terbesar diberi y=0 (baris teratas) dan nilai 0 diberi
  // y=jumlahGrid (baris terbawah).
  for (let i = 0; i <= jumlahGrid; i += 1) {
    hasil.push({
      nilai: Math.round(i * langkah * 100) / 100,
      y: jumlahGrid - i,
    });
  }

  return hasil;
}

export function formatRupiah(nilai: number): string {
  if (!Number.isFinite(nilai)) return 'Rp 0';

  return `Rp ${Math.round(nilai)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

/**
 * Format angka rupiah ringkas untuk label chart.
 *
 * Label chart punya ruang terbatas, jadi nilai Rp 259.000.000 ditulis
 * "Rp 259 jt" — cukup untuk dibaca tanpa memenuhi baris.
 *
 * @param nilai Nominal rupiah.
 */
export function formatRupiahRingkas(nilai: number): string {
  if (!Number.isFinite(nilai)) return 'Rp 0';

  // Pecah menjadi bagian desimal & satuan — bagian desimal dibuang kalau 0
  // supaya "Rp 259 jt", bukan "Rp 259,0 jt".
  const denganSatuan = (nilai: number, pembagi: number, satuan: string): string => {
    const hasil = nilai / pembagi;
    const bulat = Math.round(hasil * 10) / 10;
    const teks = Number.isInteger(bulat) ? String(bulat) : bulat.toFixed(1).replace('.', ',');

    return `Rp ${teks} ${satuan}`;
  };

  const absolut = Math.abs(nilai);
  if (absolut >= 1_000_000_000) return denganSatuan(nilai, 1_000_000_000, 'M');
  if (absolut >= 1_000_000) return denganSatuan(nilai, 1_000_000, 'jt');
  if (absolut >= 1_000) return denganSatuan(nilai, 1_000, 'rb');

  return formatRupiah(nilai);
}

/**
 * Format IPK dengan 2 desimal; `null` menjadi tanda hubung.
 *
 * @param ipk Nilai IPK atau null.
 */
export function formatIpk(ipk: number | null): string {
  if (ipk === null || !Number.isFinite(ipk)) return '-';

  return ipk.toFixed(2);
}
