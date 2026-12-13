/**
 * Normalisasi wilayah — satu sumber kebenaran untuk server dan web.
 *
 * Data impor (`pssp_v2`) menyimpan nama wilayah dengan awalan ("Provinsi
 * Papua", "Kabupaten Yalimo") sementara baris seed memakai nama polos
 * ("Papua", "Jayapura"). Tanpa normalisasi, satu wilayah terpecah jadi
 * beberapa label dan pencocokan `equals` gagal — role `provinsi` untuk
 * Papua hanya melihat 4 dari 547 baris wilayahnya sendiri.
 *
 * Modul ini HANYA dipakai untuk baca & agregasi. Nilai tersimpan di
 * database tidak diubah oleh modul ini (perbaikan data adalah urusan
 * skrip rapikan-data terpisah).
 */

/** Label untuk nilai wilayah yang kosong di sumber data. */
export const LABEL_TIDAK_DIISI = '(Tidak Diisi)';

/** Awalan nama provinsi pada data impor. */
const PREFIX_PROVINSI = /^provinsi\s+/i;

/** Awalan nama kabupaten/kota pada data impor. */
const PREFIX_KABUPATEN = /^kabupaten\s+/i;
const PREFIX_KOTA = /^kota\s+/i;

/**
 * Alias ejaan kabupaten/kota → nama kanonik.
 *
 * HANYA berisi pasangan yang terbukti menunjuk wilayah yang sama:
 * - "Kep Yapen" = singkatan "Kepulauan Yapen" (16 baris ↔ 40 baris)
 * - "Peg Bintang" = singkatan "Pegunungan Bintang" (2 baris ↔ 54 baris)
 *
 * TIDAK berisi (sengaja):
 * - "Deiyai" vs "Dogiyai" — dua wilayah berbeda di Papua Tengah; tak ada
 *   referensi peta di repo ini yang membuktikannya sama.
 * - "Kabupaten Jayapura" vs "Kota Jayapura" — dua jenis wilayah berbeda.
 */
const ALIAS_KABKOTA: Record<string, string> = {
  'KEP YAPEN': 'Kepulauan Yapen',
  'PEG BINTANG': 'Pegunungan Bintang',
};

/**
 * Ejaan alternatif (display) untuk setiap nama kanonik.
 *
 * Dipakai `varianKabkota` untuk membangun daftar nilai mentah yang boleh
 * dianggap satu wilayah. Kunci = nama kanonik, nilai = daftar ejaan lain.
 */
const EJAAN_LAIN_KABKOTA: Record<string, string[]> = {
  'Kepulauan Yapen': ['Kabupaten Kep Yapen'],
  'Pegunungan Bintang': ['Kabupaten Peg Bintang'],
};

/**
 * Alias untuk nilai polos (tanpa "Kabupaten "/"Kota ").
 *
 * `Jayapura` polos dipakai oleh data seed & user role `kabkota`. Data impor
 * menyimpan regency-nya sebagai "Kabupaten Jayapura" (211 baris) dan kota
 * terpisah sebagai "Kota Jayapura" (398 baris). Polos "Jayapura" dipetakan
 * ke regency — BUKAN ke kota — supaya penyamaan wilayah tidak pernah
 * menggabungkan "Kabupaten Jayapura" dengan "Kota Jayapura".
 */
const ALIAS_KABKOTA_POLOS: Record<string, string> = {
  JAYAPURA: 'Kabupaten Jayapura',
};

/** Rapikan spasi ganda dan potong tepi. */
function rapikan(teks: string): string {
  return teks.replace(/\s+/g, ' ').trim();
}

/**
 * Kapitalisasi seluruh kata HANYA bila teksnya seluruhnya huruf kecil.
 *
 * Tujuannya perbaiki ejaan huruf kecil ("jayapura" → "Jayapura") tanpa
 * merusak nama resmi yang memakai huruf kapital campuran ("DKI Jakarta").
 */
function kapitalkanBila(teks: string): string {
  if (!/[a-z]/.test(teks)) return teks;
  if (/[A-Z]/.test(teks)) return teks;
  return teks
    .split(' ')
    .map((kata) => (kata ? kata.charAt(0).toUpperCase() + kata.slice(1) : kata))
    .join(' ');
}

/**
 * Normalisasi nama provinsi: buang awalan "Provinsi ", rapikan spasi.
 *
 * @param nama Nilai provinsi apa adanya (boleh null).
 */
export function normalisasiProvinsi(nama: string | null | undefined): string {
  const mentah = rapikan(nama ?? '');
  if (!mentah) return '';
  const teks = rapikan(mentah.replace(PREFIX_PROVINSI, ''));
  if (!teks) return '';
  return kapitalkanBila(teks);
}

/** Jenis wilayah kabupaten/kota pada nilai mentah. */
export type JenisKabkota = 'kabupaten' | 'kota' | 'polos';

/**
 * Deteksi jenis wilayah dari awalan nilai mentah.
 *
 * Nilai polos (`Jayapura`) dikembalikan apa adanya — pemanggil yang
 * memutuskan (lihat `aliasKabkota`).
 */
export function jenisKabkota(nama: string | null | undefined): JenisKabkota {
  const teks = rapikan(nama ?? '');
  if (PREFIX_KABUPATEN.test(teks)) return 'kabupaten';
  if (PREFIX_KOTA.test(teks)) return 'kota';
  return 'polos';
}

/**
 * Normalisasi nama kabupaten/kota: buang awalan "Kabupaten "/"Kota ".
 *
 * @param nama Nilai kabupaten/kota apa adanya (boleh null).
 */
export function normalisasiKabkota(nama: string | null | undefined): string {
  const mentah = rapikan(nama ?? '');
  if (!mentah) return '';
  const teks = rapikan(mentah.replace(PREFIX_KABUPATEN, '').replace(PREFIX_KOTA, ''));
  if (!teks) return '';
  return kapitalkanBila(teks);
}

/**
 * Nama kanonik kabupaten/kota (tanpa awalan jenis wilayah).
 *
 * "Kabupaten Kep Yapen" → "Kepulauan Yapen"; "Kabupaten Peg Bintang" →
 * "Pegunungan Bintang". Nilai yang tak dikenal apa adanya (minus kapitalisasi).
 *
 * @param nama Nilai kabupaten/kota apa adanya.
 */
export function aliasKabkota(nama: string | null | undefined): string {
  const polos = normalisasiKabkota(nama);
  if (!polos) return '';
  const alias = ALIAS_KABKOTA[polos.toUpperCase()];
  return alias ?? kapitalkanBila(polos);
}

/**
 * Kunci perbandingan wilayah: huruf kecil, spasi tunggal, tanpa awalan.
 *
 * Dipakai untuk mencocokkan dua nilai wilayah yang mungkin berbeda ejaan.
 */
export function kunciWilayah(nama: string | null | undefined): string {
  return normalisasiKabkota(nama).toLowerCase();
}

/**
 * Nama provinsi untuk tampilan di UI ("Papua Pegunungan").
 *
 * @param nama Nilai provinsi apa adanya.
 */
export function namaProvinsiTampil(nama: string | null | undefined): string {
  return normalisasiProvinsi(nama);
}

/**
 * Semua ejaan mentah yang boleh dianggap milik satu wilayah provinsi.
 *
 * "Papua" → ["Papua", "Provinsi Papua"]. Bila nilai sudah berprefiks,
 * prefiks kedua tidak dibuat (tak boleh jadi "Provinsi Provinsi Papua").
 *
 * @param nama Nama wilayah dari user/filter.
 */
export function varianProvinsi(nama: string | null | undefined): string[] {
  const polos = normalisasiProvinsi(nama);
  if (!polos) return [];
  const denganPrefiks = `Provinsi ${polos}`;
  if (polos.toLowerCase() === denganPrefiks.toLowerCase()) return [polos];
  return [polos, denganPrefiks];
}

/**
 * Grup varian mentah untuk satu wilayah kabupaten/kota.
 *
 * "Kabupaten Kepulauan Yapen" → ["Kabupaten Kepulauan Yapen", "Kabupaten Kep
 * Yapen"]. "Kota Jayapura" hanya miliknya sendiri — tak pernah digabung
 * dengan "Kabupaten Jayapura".
 *
 * Nilai polos ("Jayapura") menghasilkan DUA varian: nilai polos itu sendiri
 * (dipakai baris seed) dan bentuk regency ("Kabupaten Jayapura") — tapi BUKAN
 * "Kota Jayapura". Tanpa mempertahankan nilai polos, baris seed dengan
 * `kabkota` polos ikut hilang dari scope.
 *
 * @param nama Nama wilayah dari user/filter.
 */
export function varianKabkota(nama: string | null | undefined): string[] {
  const mentah = rapikan(nama ?? '');
  if (!mentah) return [];

  const jenis = jenisKabkota(mentah);
  const polos = normalisasiKabkota(mentah);

  // Nilai polos → pakai alias eksplisit (Jayapura → Kabupaten Jayapura) dan
  // pertahankan nilai polosnya sendiri sebagai varian tambahan.
  if (jenis === 'polos') {
    const target = ALIAS_KABKOTA_POLOS[polos.toUpperCase()];
    if (!target) return [mentah];
    const varian = [mentah, ...varianKabkota(target)];
    return [...new Set(varian)];
  }

  const kanonik = aliasKabkota(mentah);
  const awalan = jenis === 'kota' ? 'Kota' : 'Kabupaten';
  const utama = `${awalan} ${kanonik}`;

  // Cari ejaan lain yang terbukti wilayah sama (hanya untuk "Kabupaten",
  // sebab "Kota" tak punya pasangan singkatan di data).
  const varian = [utama];
  if (jenis === 'kabupaten') {
    for (const ejaan of EJAAN_LAIN_KABKOTA[kanonik] ?? []) {
      if (!varian.includes(ejaan)) varian.push(ejaan);
    }
  }

  return varian;
}

/**
 * Label kanonik untuk ditampilkan (jenis ikut dikembalikan).
 *
 * "Kabupaten Kep Yapen" → "Kabupaten Kepulauan Yapen".
 *
 * @param nama Nilai kabupaten/kota apa adanya.
 */
export function namaKabkotaTampil(nama: string | null | undefined): string {
  const mentah = rapikan(nama ?? '');
  if (!mentah) return '';
  const jenis = jenisKabkota(mentah);
  const kanonik = aliasKabkota(mentah);
  if (jenis === 'polos') {
    const target = ALIAS_KABKOTA_POLOS[kanonik.toUpperCase()];
    return target ?? kanonik;
  }
  return `${jenis === 'kota' ? 'Kota' : 'Kabupaten'} ${kanonik}`;
}
