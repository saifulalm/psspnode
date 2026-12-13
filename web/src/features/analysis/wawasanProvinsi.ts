import type { KunciTerjemah } from '../../i18n/kamus';
import type { KelengkapanProvinsi, LembarProvinsi, Sebaran } from './lembarProvinsi';

/**
 * Wawasan otomatis per provinsi.
 *
 * Modul ini PURE (tanpa React/DOM, tanpa jaringan): semua angka berasal dari
 * payload lembar provinsi. Ambang batas diekspor agar dapat diuji dan diubah
 * sadar.
 *
 * Prinsipnya sama dengan modul EJI global (wawasan atas irisan agregat),
 * tetapi dimensinya disesuaikan per-provinsi: kelengkapan data, konsentrasi
 * wilayah, konsentrasi kampus, mutu akademik, dan kelanjutan jenjang.
 */

/** Tingkat kewaspadaan. */
export type TingkatWawasan = 'risiko' | 'perhatian' | 'kuat';

/** Pesan wawasan — memakai kunci kamus agar bisa diterjemahkan. */
export interface PesanWawasan {
  kunci: KunciTerjemah;
  vars?: Record<string, string | number>;
}

/** Satu kartu wawasan. */
export interface Wawasan {
  id: string;
  tingkat: TingkatWawasan;
  judul: PesanWawasan;
  uraian: PesanWawasan;
  rekomendasi: PesanWawasan;
}

/** Ambang kelengkapan data (%) — di atas ini sebuah kolom berisiko. */
export const AMBANG_KOSONG = 15;
/** Ambang konsentrasi satu wilayah terhadap total provinsi. */
export const AMBANG_KONSENTRASI = 60;
/** Target rata-rata IPK program. */
export const TARGET_IPK = 3;

const URUTAN_TINGKAT: Record<TingkatWawasan, number> = {
  risiko: 0,
  perhatian: 1,
  kuat: 2,
};

/** Persen dari bagian terhadap total; null bila total tak valid. */
function persenDari(bagian: number, total: number): number | null {
  if (!Number.isFinite(total) || total <= 0) return null;
  return Math.round((bagian / total) * 1000) / 10;
}

/** Label baris "kosong" yang dipakai server untuk kolom tak terisi. */
export const LABEL_KOSONG = '(Tidak Diisi)';

/** Porsi (%) baris kosong atas seluruh baris sebaran. */
export function porsiKosong(sebaran: Sebaran[]): number | null {
  const total = sebaran.reduce((n, baris) => n + baris.total, 0);
  const kosong = sebaran
    .filter((baris) => baris.label === LABEL_KOSONG)
    .reduce((n, baris) => n + baris.total, 0);
  return persenDari(kosong, total);
}

/** Rasio realisasi terhadap biaya tercatat (persen); null bila tak ada biaya. */
export function rasioRealisasi(biaya: number, realisasi: number): number | null {
  return persenDari(realisasi, biaya);
}

/**
 * Susun wawasan per provinsi dari kelengkapan data, konsentrasi wilayah,
 * konsentrasi kampus, mutu akademik, dan kelanjutan jenjang.
 *
 * Urutan hasil: risiko, perhatian, lalu kekuatan — pemanggil memotong
 * seperlunya.
 *
 * @param lembar Payload lembar provinsi.
 */
export function susunWawasanProvinsi(lembar: LembarProvinsi): Wawasan[] {
  const daftar: Wawasan[] = [];
  const kpi = lembar.kpi;
  const total = kpi.barisBeasiswa;

  // --- Kelengkapan data ----------------------------------------------------
  const dimensi: { kunci: string; nilai: KelengkapanProvinsi[keyof KelengkapanProvinsi] }[] = [
    { kunci: 'kabkota', nilai: lembar.kelengkapan.kabkota },
    { kunci: 'gender', nilai: lembar.kelengkapan.gender },
    { kunci: 'ipk', nilai: lembar.kelengkapan.ipk },
    { kunci: 'tahunMulai', nilai: lembar.kelengkapan.tahunMulai },
    { kunci: 'kelulusanTepatWaktu', nilai: lembar.kelengkapan.kelulusanTepatWaktu },
  ];
  for (const item of dimensi) {
    if (item.nilai.persen >= AMBANG_KOSONG) {
      daftar.push({
        id: `kelengkapan-${item.kunci}`,
        tingkat: 'risiko',
        judul: { kunci: 'analisis.provinsi.wawasan.kelengkapan.judul' },
        uraian: {
          kunci: 'analisis.provinsi.wawasan.kelengkapan.uraian',
          vars: { dimensi: item.kunci, persen: item.nilai.persen },
        },
        rekomendasi: { kunci: 'analisis.provinsi.wawasan.kelengkapan.saran' },
      });
    }
  }

  // --- Mutu akademik --------------------------------------------------------
  if (kpi.ipk === null) {
    daftar.push({
      id: 'ipk-kosong',
      tingkat: 'risiko',
      judul: { kunci: 'analisis.provinsi.wawasan.ipkKosong.judul' },
      uraian: { kunci: 'analisis.provinsi.wawasan.ipkKosong.uraian' },
      rekomendasi: { kunci: 'analisis.provinsi.wawasan.ipkKosong.saran' },
    });
  } else if (kpi.ipk < TARGET_IPK) {
    daftar.push({
      id: 'ipk-rendah',
      tingkat: 'perhatian',
      judul: { kunci: 'analisis.provinsi.wawasan.ipkRendah.judul' },
      uraian: {
        kunci: 'analisis.provinsi.wawasan.ipkRendah.uraian',
        vars: { ipk: kpi.ipk.toFixed(2), target: TARGET_IPK.toFixed(2) },
      },
      rekomendasi: { kunci: 'analisis.provinsi.wawasan.ipkRendah.saran' },
    });
  }

  // --- Konsentrasi wilayah --------------------------------------------------
  const kabkotaTeratas = [...lembar.perKabkota].sort((a, b) => b.total - a.total)[0];
  if (kabkotaTeratas && kabkotaTeratas.porsi >= AMBANG_KONSENTRASI) {
    daftar.push({
      id: 'konsentrasi-wilayah',
      tingkat: 'perhatian',
      judul: { kunci: 'analisis.provinsi.wawasan.konsentrasiWilayah.judul' },
      uraian: {
        kunci: 'analisis.provinsi.wawasan.konsentrasiWilayah.uraian',
        vars: { nama: kabkotaTeratas.label, persen: kabkotaTeratas.porsi },
      },
      rekomendasi: { kunci: 'analisis.provinsi.wawasan.konsentrasiWilayah.saran' },
    });
  }

  // --- Konsentrasi kampus ---------------------------------------------------
  const kampusTeratas = [...lembar.perKampus].sort((a, b) => b.total - a.total)[0];
  if (kampusTeratas && kampusTeratas.porsi >= AMBANG_KONSENTRASI) {
    daftar.push({
      id: 'konsentrasi-kampus',
      tingkat: 'perhatian',
      judul: { kunci: 'analisis.provinsi.wawasan.konsentrasiKampus.judul' },
      uraian: {
        kunci: 'analisis.provinsi.wawasan.konsentrasiKampus.uraian',
        vars: { nama: kampusTeratas.label, persen: kampusTeratas.porsi },
      },
      rekomendasi: { kunci: 'analisis.provinsi.wawasan.konsentrasiKampus.saran' },
    });
  }

  // --- Realisasi biaya ------------------------------------------------------
  const rasio = rasioRealisasi(kpi.biaya, kpi.realisasi);
  if (kpi.biaya > 0 && rasio !== null && rasio < 60) {
    daftar.push({
      id: 'realisasi-rendah',
      tingkat: 'risiko',
      judul: { kunci: 'analisis.provinsi.wawasan.realisasi.judul' },
      uraian: {
        kunci: 'analisis.provinsi.wawasan.realisasi.uraian',
        vars: { persen: rasio },
      },
      rekomendasi: { kunci: 'analisis.provinsi.wawasan.realisasi.saran' },
    });
  } else if (kpi.biaya > 0 && kpi.tunggakan > 0) {
    daftar.push({
      id: 'tunggakan',
      tingkat: 'perhatian',
      judul: { kunci: 'analisis.provinsi.wawasan.tunggakan.judul' },
      uraian: {
        kunci: 'analisis.provinsi.wawasan.tunggakan.uraian',
        vars: { jumlah: kpi.tunggakan },
      },
      rekomendasi: { kunci: 'analisis.provinsi.wawasan.tunggakan.saran' },
    });
  }

  // --- Kelanjutan jenjang ---------------------------------------------------
  if (lembar.kelanjutan.persenLanjut > 0 && lembar.kelanjutan.persenLanjut < 5) {
    daftar.push({
      id: 'kelanjutan-rendah',
      tingkat: 'perhatian',
      judul: { kunci: 'analisis.provinsi.wawasan.kelanjutan.judul' },
      uraian: {
        kunci: 'analisis.provinsi.wawasan.kelanjutan.uraian',
        vars: { persen: lembar.kelanjutan.persenLanjut },
      },
      rekomendasi: { kunci: 'analisis.provinsi.wawasan.kelanjutan.saran' },
    });
  }

  // --- Sebaran status -------------------------------------------------------
  const kosongStatus = porsiKosong(lembar.perStatusBeasiswa);
  if (kosongStatus !== null && kosongStatus >= AMBANG_KOSONG) {
    daftar.push({
      id: 'status-kosong',
      tingkat: 'risiko',
      judul: { kunci: 'analisis.provinsi.wawasan.status.judul' },
      uraian: {
        kunci: 'analisis.provinsi.wawasan.status.uraian',
        vars: { persen: kosongStatus },
      },
      rekomendasi: { kunci: 'analisis.provinsi.wawasan.status.saran' },
    });
  }

  if (daftar.length === 0) {
    daftar.push({
      id: 'lengkap',
      tingkat: 'kuat',
      judul: { kunci: 'analisis.provinsi.wawasan.lengkap.judul' },
      uraian: {
        kunci: 'analisis.provinsi.wawasan.lengkap.uraian',
        vars: { jumlah: total },
      },
      rekomendasi: { kunci: 'analisis.provinsi.wawasan.lengkap.saran' },
    });
  }

  return daftar.sort((a, b) => URUTAN_TINGKAT[a.tingkat] - URUTAN_TINGKAT[b.tingkat]);
}
