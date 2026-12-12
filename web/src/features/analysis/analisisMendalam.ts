import type { KunciTerjemah } from '../../i18n/kamus';

/**
 * Logika analisis mendalam halaman Analysis: perbandingan irisan filter
 * terhadap seluruh data (before/after), momentum tren, dan wawasan otomatis
 * beserta rekomendasinya.
 *
 * Semua angka berasal dari payload `/api/dashboard/analytics` — modul ini
 * tidak menghitung ulang agregat, hanya menurunkan delta, porsi, dan
 * kelengkapan. Ambang batas diekspor agar dapat diuji dan diubah sadar.
 */

export interface Sebaran {
  total: number;
}

export interface AngkaAnalitik {
  totalSiswa: number;
  totalBeasiswa: number;
  totalUniversitas: number;
  rerataIpk: number | null;
  totalBiaya: number;
  totalRealisasi: number;
  sumberBiaya?: 'kolom' | 'invoice';
  jumlahInvoice?: number;
  invoiceTerbaca?: number;
  invoiceLunas?: number;
  perProvinsi: { provinsi: string; total: number }[];
  perStatusSiswa: { status_siswa: string; total: number }[];
  perStatusBeasiswa: { status_beasiswa: string; total: number }[];
  perJenjang: { jenjang: string; total: number }[];
  perNegara: { negara: string; total: number }[];
  trenBulanan: { bulan: string; total: number }[];
}

export type IdMetrik = 'siswa' | 'beasiswa' | 'universitas' | 'ipk' | 'biaya' | 'realisasi';

export interface BarisBanding {
  id: IdMetrik;
  /** Nilai pada irisan filter aktif. */
  sekarang: number | null;
  /** Nilai pada seluruh data (tanpa filter). */
  dasar: number | null;
  /** sekarang − dasar. */
  selisih: number | null;
  /** selisih / dasar × 100. */
  persen: number | null;
  /** sekarang / dasar × 100 — porsi irisan atas keseluruhan. */
  porsi: number | null;
}

export type TingkatWawasan = 'risiko' | 'perhatian' | 'kuat';

export interface PesanWawasan {
  kunci: KunciTerjemah;
  vars?: Record<string, string | number>;
}

export interface Wawasan {
  id: string;
  tingkat: TingkatWawasan;
  judul: PesanWawasan;
  uraian: PesanWawasan;
  rekomendasi: PesanWawasan;
}

/** Label baris "kosong" yang dipakai server untuk kolom tak terisi. */
export const LABEL_KOSONG = '(Tidak Diisi)';

/** Ambang kelengkapan: di atas ini sebuah kolom dianggap berisiko. */
export const AMBANG_KOSONG = 15;
/** Ambang konsentrasi dua provinsi terbesar. */
export const AMBANG_KONSENTRASI = 70;
/** Ambang pembacaan invoice. */
export const AMBANG_INVOICE_TERBACA = 90;
/** Ambang invoice lunas. */
export const AMBANG_INVOICE_LUNAS = 80;
/** Target rata-rata IPK program. */
export const TARGET_IPK = 3;

const URUTAN_TINGKAT: Record<TingkatWawasan, number> = {
  risiko: 0,
  perhatian: 1,
  kuat: 2,
};

function persenDari(bagian: number, total: number): number | null {
  if (!Number.isFinite(total) || total <= 0) return null;
  return Math.round((bagian / total) * 1000) / 10;
}

/** Jumlah baris dengan label kosong pada satu sebaran. */
export function jumlahKosong(sebaran: { total: number }[]): number {
  return sebaran
    .filter((baris) => Object.values(baris as Record<string, unknown>).some((nilai) => nilai === LABEL_KOSONG))
    .reduce((n, baris) => n + baris.total, 0);
}

/** Porsi (%) baris kosong atas seluruh baris sebaran. */
export function porsiKosong(sebaran: { total: number }[]): number | null {
  const total = sebaran.reduce((n, baris) => n + baris.total, 0);
  return persenDari(jumlahKosong(sebaran), total);
}

/** Selisih tiga bulan terakhir terhadap tiga bulan sebelumnya. */
export function momentumTren(tren: { bulan: string; total: number }[]): {
  sekarang: number;
  sebelumnya: number;
  selisih: number;
  persen: number | null;
} {
  const urut = [...tren].sort((a, b) => a.bulan.localeCompare(b.bulan));
  const sekarang = urut.slice(-3).reduce((n, baris) => n + baris.total, 0);
  const sebelumnya = urut.slice(-6, -3).reduce((n, baris) => n + baris.total, 0);
  return {
    sekarang,
    sebelumnya,
    selisih: sekarang - sebelumnya,
    persen: persenDari(sekarang - sebelumnya, sebelumnya),
  };
}

/**
 * Bandingkan irisan filter aktif dengan seluruh data.
 * Saat filter kosong, kedua sisi identik sehingga delta nol.
 */
export function bandingkanIrisan(irisan: AngkaAnalitik, dasar: AngkaAnalitik): BarisBanding[] {
  const pasangan: { id: IdMetrik; sekarang: number | null; dasar: number | null }[] = [
    { id: 'siswa', sekarang: irisan.totalSiswa, dasar: dasar.totalSiswa },
    { id: 'beasiswa', sekarang: irisan.totalBeasiswa, dasar: dasar.totalBeasiswa },
    { id: 'universitas', sekarang: irisan.totalUniversitas, dasar: dasar.totalUniversitas },
    { id: 'ipk', sekarang: irisan.rerataIpk, dasar: dasar.rerataIpk },
    { id: 'biaya', sekarang: irisan.totalBiaya, dasar: dasar.totalBiaya },
    { id: 'realisasi', sekarang: irisan.totalRealisasi, dasar: dasar.totalRealisasi },
  ];

  return pasangan.map(({ id, sekarang, dasar: nilaiDasar }) => {
    const selisih = sekarang === null || nilaiDasar === null ? null : sekarang - nilaiDasar;
    return {
      id,
      sekarang,
      dasar: nilaiDasar,
      selisih,
      persen: selisih === null || nilaiDasar === null ? null : persenDari(selisih, nilaiDasar),
      porsi: sekarang === null || nilaiDasar === null ? null : persenDari(sekarang, nilaiDasar),
    };
  });
}

/** Dua provinsi terbesar, untuk mengukur konsentrasi sebaran. */
function duaTeratas(perProvinsi: { provinsi: string; total: number }[]) {
  const urut = [...perProvinsi].sort((a, b) => b.total - a.total);
  return { pertama: urut[0] ?? null, kedua: urut[1] ?? null };
}

/**
 * Susun wawasan program dari kelengkapan data, konsentrasi sebaran,
 * keuangan invoice, mutu akademik, dan momentum tren.
 *
 * Urutan hasil: risiko, perhatian, lalu kekuatan — pemanggil memotong
 * seperlunya.
 */
export function susunWawasan(angka: AngkaAnalitik): Wawasan[] {
  const daftar: Wawasan[] = [];
  const total = angka.totalBeasiswa;

  const kosongStatusBeasiswa = porsiKosong(angka.perStatusBeasiswa);
  if (kosongStatusBeasiswa !== null && kosongStatusBeasiswa >= AMBANG_KOSONG) {
    daftar.push({
      id: 'status-beasiswa',
      tingkat: 'risiko',
      judul: { kunci: 'analisis.insight.statusBeasiswa.judul' },
      uraian: { kunci: 'analisis.insight.statusBeasiswa.uraian', vars: { persen: kosongStatusBeasiswa } },
      rekomendasi: { kunci: 'analisis.insight.statusBeasiswa.saran' },
    });
  }

  const kosongStatusSiswa = porsiKosong(angka.perStatusSiswa);
  if (kosongStatusSiswa !== null && kosongStatusSiswa >= AMBANG_KOSONG) {
    daftar.push({
      id: 'status-siswa',
      tingkat: 'risiko',
      judul: { kunci: 'analisis.insight.statusSiswa.judul' },
      uraian: { kunci: 'analisis.insight.statusSiswa.uraian', vars: { persen: kosongStatusSiswa } },
      rekomendasi: { kunci: 'analisis.insight.statusSiswa.saran' },
    });
  }

  if (angka.rerataIpk === null) {
    daftar.push({
      id: 'ipk-kosong',
      tingkat: 'risiko',
      judul: { kunci: 'analisis.insight.ipkKosong.judul' },
      uraian: { kunci: 'analisis.insight.ipkKosong.uraian' },
      rekomendasi: { kunci: 'analisis.insight.ipkKosong.saran' },
    });
  } else if (angka.rerataIpk < TARGET_IPK) {
    daftar.push({
      id: 'ipk-rendah',
      tingkat: 'perhatian',
      judul: { kunci: 'analisis.insight.ipkRendah.judul' },
      uraian: {
        kunci: 'analisis.insight.ipkRendah.uraian',
        vars: { ipk: angka.rerataIpk.toFixed(2), target: TARGET_IPK.toFixed(2) },
      },
      rekomendasi: { kunci: 'analisis.insight.ipkRendah.saran' },
    });
  }

  const { pertama, kedua } = duaTeratas(angka.perProvinsi);
  const totalProvinsi = angka.perProvinsi.reduce((n, baris) => n + baris.total, 0);
  const konsentrasi = persenDari((pertama?.total ?? 0) + (kedua?.total ?? 0), totalProvinsi);
  if (konsentrasi !== null && konsentrasi >= AMBANG_KONSENTRASI) {
    daftar.push({
      id: 'konsentrasi',
      tingkat: 'perhatian',
      judul: { kunci: 'analisis.insight.konsentrasi.judul' },
      uraian: {
        kunci: 'analisis.insight.konsentrasi.uraian',
        vars: {
          persen: konsentrasi,
          pertama: pertama?.provinsi ?? '',
          kedua: kedua?.provinsi ?? '',
        },
      },
      rekomendasi: { kunci: 'analisis.insight.konsentrasi.saran' },
    });
  }

  const jumlahInvoice = angka.jumlahInvoice ?? 0;
  if (jumlahInvoice > 0) {
    const terbaca = persenDari(angka.invoiceTerbaca ?? 0, jumlahInvoice);
    if (terbaca !== null && terbaca < AMBANG_INVOICE_TERBACA) {
      daftar.push({
        id: 'invoice-terbaca',
        tingkat: 'perhatian',
        judul: { kunci: 'analisis.insight.invoiceTerbaca.judul' },
        uraian: {
          kunci: 'analisis.insight.invoiceTerbaca.uraian',
          vars: { persen: terbaca, jumlah: jumlahInvoice },
        },
        rekomendasi: { kunci: 'analisis.insight.invoiceTerbaca.saran' },
      });
    }
    const lunas = persenDari(angka.invoiceLunas ?? 0, jumlahInvoice);
    if (lunas !== null && lunas < AMBANG_INVOICE_LUNAS) {
      daftar.push({
        id: 'invoice-lunas',
        tingkat: 'risiko',
        judul: { kunci: 'analisis.insight.invoiceLunas.judul' },
        uraian: {
          kunci: 'analisis.insight.invoiceLunas.uraian',
          vars: { persen: lunas, jumlah: jumlahInvoice },
        },
        rekomendasi: { kunci: 'analisis.insight.invoiceLunas.saran' },
      });
    }
  }

  if (angka.sumberBiaya === 'kolom' && angka.totalBiaya === 0 && total > 0) {
    daftar.push({
      id: 'biaya-kosong',
      tingkat: 'risiko',
      judul: { kunci: 'analisis.insight.biayaKosong.judul' },
      uraian: { kunci: 'analisis.insight.biayaKosong.uraian' },
      rekomendasi: { kunci: 'analisis.insight.biayaKosong.saran' },
    });
  }

  const kosongJenjang = porsiKosong(angka.perJenjang);
  if (kosongJenjang !== null && kosongJenjang >= AMBANG_KOSONG) {
    daftar.push({
      id: 'jenjang-kosong',
      tingkat: 'perhatian',
      judul: { kunci: 'analisis.insight.jenjangKosong.judul' },
      uraian: { kunci: 'analisis.insight.jenjangKosong.uraian', vars: { persen: kosongJenjang } },
      rekomendasi: { kunci: 'analisis.insight.jenjangKosong.saran' },
    });
  }

  const kosongNegara = porsiKosong(angka.perNegara);
  if (kosongNegara !== null && kosongNegara >= AMBANG_KOSONG) {
    daftar.push({
      id: 'negara-kosong',
      tingkat: 'perhatian',
      judul: { kunci: 'analisis.insight.negaraKosong.judul' },
      uraian: { kunci: 'analisis.insight.negaraKosong.uraian', vars: { persen: kosongNegara } },
      rekomendasi: { kunci: 'analisis.insight.negaraKosong.saran' },
    });
  }

  const gerak = momentumTren(angka.trenBulanan);
  if (gerak.persen !== null && gerak.sebelumnya > 0) {
    const naik = gerak.persen >= 0;
    daftar.push({
      id: 'momentum',
      tingkat: naik ? 'kuat' : 'perhatian',
      judul: { kunci: naik ? 'analisis.insight.momentumNaik.judul' : 'analisis.insight.momentumTurun.judul' },
      uraian: {
        kunci: naik ? 'analisis.insight.momentumNaik.uraian' : 'analisis.insight.momentumTurun.uraian',
        vars: { persen: Math.abs(gerak.persen), sekarang: gerak.sekarang, sebelumnya: gerak.sebelumnya },
      },
      rekomendasi: { kunci: 'analisis.insight.momentum.saran' },
    });
  }

  if (daftar.length === 0) {
    daftar.push({
      id: 'lengkap',
      tingkat: 'kuat',
      judul: { kunci: 'analisis.insight.lengkap.judul' },
      uraian: { kunci: 'analisis.insight.lengkap.uraian', vars: { jumlah: total } },
      rekomendasi: { kunci: 'analisis.insight.lengkap.saran' },
    });
  }

  return daftar.sort((a, b) => URUTAN_TINGKAT[a.tingkat] - URUTAN_TINGKAT[b.tingkat]);
}
