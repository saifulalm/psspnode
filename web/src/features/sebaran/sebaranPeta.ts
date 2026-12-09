import {
  computeProvinceCenters,
  normalizeProvinceName,
  toRings,
  type GeoFeature,
  type GeoProvince,
} from '../dashboard/globe/geo';

/**
 * Geometri peta datar Sebaran Siswa — modul PURE (tanpa React/DOM).
 *
 * Sumber outline: `/geo/indonesia-provinsi.json` — 34 provinsi dari
 * superpikar/indonesia-geojson (BAKOSURTANAL/growasia) ditambah enam provinsi
 * Pulau Papua dari batas Kemendagri (ardian28/GeoJson-Indonesia-38-Provinsi),
 * jadi seluruh 38 provinsi punya polygon. `PUSAT_TAMBAHAN` tetap disimpan
 * sebagai jaring pengaman bila asset peta kelak kembali tanpa provinsi
 * pemekaran: datanya muncul sebagai gelembung, bukan hilang dari peta.
 */

/** Prefiks yang dipakai data staging pada kolom provinsi (`Provinsi Papua`). */
const PREFIX_PROVINSI = /^provinsi\s+/i;

/**
 * Ejaan lain nama provinsi → kunci asset peta.
 *
 * Data siswa bisa memakai nama resmi (`DKI Jakarta`, `Daerah Istimewa
 * Yogyakarta`) sementara asset peta memakai nama pendek (`Jakarta Raya`,
 * `Yogyakarta`). Kedua sisi dilewatkan fungsi ini supaya tetap bertemu.
 */
const ALIAS_PROVINSI: Record<string, string> = {
  'DKI JAKARTA': 'JAKARTA RAYA',
  JAKARTA: 'JAKARTA RAYA',
  'DAERAH KHUSUS IBUKOTA JAKARTA': 'JAKARTA RAYA',
  'DAERAH ISTIMEWA YOGYAKARTA': 'YOGYAKARTA',
  'DI YOGYAKARTA': 'YOGYAKARTA',
  'DAERAH ISTIMEWA JOGJAKARTA': 'YOGYAKARTA',
  'BANGKA BELITUNG': 'BANGKA-BELITUNG',
  'KEPULAUAN BANGKA BELITUNG': 'BANGKA-BELITUNG',
};

/** Buang prefiks "Provinsi " dan rapikan spasi ganda. */
export function namaProvinsiBersih(nama: string): string {
  return nama.trim().replace(PREFIX_PROVINSI, '').replace(/\s+/g, ' ');
}

/** Kunci pencocokan provinsi: tanpa prefiks, huruf kapital, spasi tunggal. */
export function kunciProvinsi(nama: string): string {
  const kunci = normalizeProvinceName(namaProvinsiBersih(nama));
  return ALIAS_PROVINSI[kunci] ?? kunci;
}

/**
 * Titik pusat provinsi yang belum ada polygon-nya di asset GeoJSON.
 * Koordinat [lon, lat] — perkiraan pusat wilayah administratif.
 */
export const PUSAT_TAMBAHAN: Record<string, [number, number]> = {
  'PAPUA TENGAH': [136.2, -4.4],
  'PAPUA SELATAN': [139.4, -7.6],
  'PAPUA PEGUNUNGAN': [138.5, -4.3],
  'PAPUA BARAT DAYA': [132.2, -0.9],
};

/** Satu provinsi siap digambar. */
export interface ProvinsiPeta {
  /** Nama asli dari GeoJSON. */
  nama: string;
  /** Kunci pencocokan (`kunciProvinsi`). */
  kunci: string;
  /** Path SVG. */
  d: string;
  /** Titik pusat pada koordinat SVG. */
  cx: number;
  cy: number;
}

/** Hasil proyeksi seluruh peta. */
export interface PetaIndonesia {
  /** `viewBox` SVG, mis. `0 0 1000 385`. */
  viewBox: string;
  /** Lebar kanvas SVG. */
  lebar: number;
  /** Tinggi kanvas SVG. */
  tinggi: number;
  /** Provinsi berurutan sesuai data. */
  provinsi: ProvinsiPeta[];
  /** Parameter proyeksi — dipakai memetakan titik di luar GeoJSON. */
  proyeksi: {
    minLon: number;
    maxLon: number;
    minLat: number;
    maxLat: number;
    skala: number;
  };
}

/** Proyeksikan satu titik [lon, lat] ke koordinat SVG peta. */
export function proyeksiTitik(peta: PetaIndonesia, lon: number, lat: number): [number, number] {
  return [
    bulat(PADDING + (lon - peta.proyeksi.minLon) * peta.proyeksi.skala),
    bulat(PADDING + (peta.proyeksi.maxLat - lat) * peta.proyeksi.skala),
  ];
}

/** Lebar kanvas SVG (px internal, bukan piksel layar). */
const LEBAR = 1000;

/** Padding kanvas SVG. */
const PADDING = 16;

/** Buang noise koordinat supaya path tidak membengkak. */
function bulat(nilai: number): number {
  return Math.round(nilai * 10) / 10;
}

/**
 * Proyeksikan GeoJSON provinsi menjadi peta SVG datar.
 *
 * Proyeksi equirectangular sederhana — cukup akurat untuk kepulauan yang
 * membentang di sekitar ekuator, dan stabil terhadap zoom CSS.
 *
 * @param provinsi Provinsi hasil `toRings` (dari `fetch` GeoJSON).
 * @param pusatTambahan Titik pusat provinsi tanpa polygon.
 */
export function bangunPeta(
  provinsi: GeoProvince[],
  pusatTambahan: Record<string, [number, number]> = PUSAT_TAMBAHAN,
): PetaIndonesia {
  let minLon = Number.POSITIVE_INFINITY;
  let maxLon = Number.NEGATIVE_INFINITY;
  let minLat = Number.POSITIVE_INFINITY;
  let maxLat = Number.NEGATIVE_INFINITY;

  for (const item of provinsi) {
    for (const polygon of item.rings) {
      for (const ring of polygon) {
        for (const [lon, lat] of ring) {
          if (lon < minLon) minLon = lon;
          if (lon > maxLon) maxLon = lon;
          if (lat < minLat) minLat = lat;
          if (lat > maxLat) maxLat = lat;
        }
      }
    }
  }

  if (!Number.isFinite(minLon) || !Number.isFinite(minLat)) {
    return {
      viewBox: `0 0 ${LEBAR} 400`,
      lebar: LEBAR,
      tinggi: 400,
      provinsi: [],
      proyeksi: { minLon: 95, maxLon: 141, minLat: -11, maxLat: 6, skala: 21 },
    };
  }

  const skala = (LEBAR - PADDING * 2) / Math.max(1, maxLon - minLon);
  const tinggi = Math.round((maxLat - minLat) * skala + PADDING * 2);

  const proyeksi = (lon: number, lat: number): [number, number] => [
    bulat(PADDING + (lon - minLon) * skala),
    bulat(PADDING + (maxLat - lat) * skala),
  ];

  const pusat = { ...computeProvinceCenters(provinsi), ...pusatTambahan };

  const hasil: ProvinsiPeta[] = provinsi.map((item) => {
    const bagian: string[] = [];
    for (const polygon of item.rings) {
      for (const ring of polygon) {
        if (ring.length < 3) continue;
        const titik = ring.map(([lon, lat]) => proyeksi(lon, lat).join(' '));
        bagian.push(`M${titik.join('L')}Z`);
      }
    }

    const kunci = kunciProvinsi(item.name);
    const titikPusat = pusat[kunci] ?? [minLon + (maxLon - minLon) / 2, minLat + (maxLat - minLat) / 2];
    const [cx, cy] = proyeksi(titikPusat[0], titikPusat[1]);

    return { nama: item.name, kunci, d: bagian.join(''), cx, cy };
  });

  return {
    viewBox: `0 0 ${LEBAR} ${tinggi}`,
    lebar: LEBAR,
    tinggi,
    provinsi: hasil,
    proyeksi: { minLon, maxLon, minLat, maxLat, skala },
  };
}

/**
 * Parse payload GeoJSON mentah menjadi `GeoProvince[]` yang siap dipetakan.
 *
 * Fitur tanpa nama atau tanpa geometri yang dikenali dilewati — bukan
 * melempar error, karena satu fitur rusak tidak boleh mengosongkan peta.
 *
 * @param payload Body JSON dari `/geo/indonesia-provinsi.json`.
 */
export function parseGeoProvinsi(payload: unknown): GeoProvince[] {
  const features =
    payload && typeof payload === 'object' && Array.isArray((payload as { features?: unknown }).features)
      ? ((payload as { features: GeoFeature[] }).features)
      : [];

  const hasil: GeoProvince[] = [];
  for (const fitur of features) {
    const nama = fitur?.properties?.name;
    if (!nama) continue;
    const rings = toRings(fitur.geometry);
    if (!rings || rings.length === 0) continue;
    hasil.push({ name: nama, slug: fitur.properties?.slug ?? '', rings });
  }
  return hasil;
}

/**
 * Satu garis graticule (lintang/bujur) di atas kanvas peta.
 *
 * `tegas` dipakai untuk ekuator supaya pusat Indonesia tidak tenggelam di
 * antara garis bantu lainnya.
 */
export interface GarisKisi {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tegas: boolean;
}

/**
 * Bangun garis lintang/bujur setiap `jarak` derajat di dalam kanvas peta.
 *
 * Fungsi murni: masukan peta hasil `bangunPeta`, keluaran segmen garis siap
 * digambar sebagai `<line>`. Semua garis dipotong ke batas kanvas sehingga
 * tidak ada coretan di luar bidang peta.
 *
 * @param peta Peta hasil `bangunPeta`.
 * @param jarak Jarak antar garis dalam derajat (default 5°).
 */
export function bangunGraticule(peta: PetaIndonesia, jarak = 5): GarisKisi[] {
  const { minLon, maxLon, minLat, maxLat } = peta.proyeksi;
  if (![minLon, maxLon, minLat, maxLat].every(Number.isFinite) || jarak <= 0) return [];

  const garis: GarisKisi[] = [];

  const mulaiLon = Math.ceil(minLon / jarak) * jarak;
  for (let lon = mulaiLon; lon <= maxLon; lon += jarak) {
    const [x] = proyeksiTitik(peta, lon, maxLat);
    if (x < 0 || x > peta.lebar) continue;
    garis.push({ x1: x, y1: 0, x2: x, y2: peta.tinggi, tegas: false });
  }

  const mulaiLat = Math.ceil(minLat / jarak) * jarak;
  for (let lat = mulaiLat; lat <= maxLat; lat += jarak) {
    const [, y] = proyeksiTitik(peta, minLon, lat);
    if (y < 0 || y > peta.tinggi) continue;
    garis.push({ x1: 0, y1: y, x2: peta.lebar, y2: y, tegas: lat === 0 });
  }

  return garis;
}

/**
 * Label gugus pulau — membantu membaca peta tanpa menambah legenda panjang.
 * Ukuran dan warnanya sengaja di bawah ambang data (lihat `PETA.mapLabel`).
 */
export const LABEL_GUGUS: { teks: string; lon: number; lat: number }[] = [
  { teks: 'SUMATERA', lon: 101.6, lat: 0.6 },
  { teks: 'JAWA', lon: 110.1, lat: -7.35 },
  { teks: 'KALIMANTAN', lon: 113.6, lat: 0.2 },
  { teks: 'SULAWESI', lon: 121.2, lat: -1.6 },
  { teks: 'MALUKU', lon: 128.2, lat: -3 },
  { teks: 'NUSA TENGGARA', lon: 121.2, lat: -9.6 },
  { teks: 'PAPUA', lon: 137.6, lat: -4.4 },
];

/** Gelembung pada peta untuk satu provinsi berdata. */
export interface GelembungProvinsi {
  /** Nama provinsi dari API (boleh berprefiks "Provinsi "). */
  nama: string;
  /** Kunci pencocokan. */
  kunci: string;
  /** Jumlah mahasiswa aktif. */
  total: number;
  /** Jari-jari gelembung pada koordinat SVG. */
  r: number;
  /** Posisi SVG. */
  cx: number;
  cy: number;
  /** Provinsi punya polygon di asset peta. */
  berpolygon: boolean;
}

/**
 * Petakan data sebaran ke gelembung peta.
 *
 * Provinsi tanpa polygon (pemekaran 2022) tetap mendapat gelembung lewat
 * `PUSAT_TAMBAHAN`; provinsi yang sama sekali tidak dikenal dilewati dan
 * tetap muncul di baris peringkat.
 *
 * @param data Baris `perProvinsi` dari API.
 * @param peta Hasil `bangunPeta`.
 * @param radiusMaks Jari-jari gelembung terbesar.
 */
export function bangunGelembung(
  data: { provinsi: string; total: number }[],
  peta: PetaIndonesia,
  radiusMaks = 26,
): GelembungProvinsi[] {
  const perKunci = new Map(peta.provinsi.map((item) => [item.kunci, item]));
  const maks = data.reduce((nilai, item) => Math.max(nilai, item.total), 0);

  const hasil: GelembungProvinsi[] = [];
  for (const item of data) {
    if (item.total <= 0) continue;
    const kunci = kunciProvinsi(item.provinsi);
    const polygon = perKunci.get(kunci);
    const pusat = PUSAT_TAMBAHAN[kunci];
    if (!polygon && !pusat) continue;

    const rasio = maks > 0 ? Math.sqrt(item.total / maks) : 0;
    const r = Math.round((8 + (radiusMaks - 8) * rasio) * 10) / 10;

    let cx: number;
    let cy: number;
    if (polygon) {
      cx = polygon.cx;
      cy = polygon.cy;
    } else {
      [cx, cy] = proyeksiTitik(peta, pusat[0], pusat[1]);
    }

    hasil.push({
      nama: namaProvinsiBersih(item.provinsi),
      kunci,
      total: item.total,
      r,
      cx,
      cy,
      berpolygon: Boolean(polygon),
    });
  }

  return pisahkanGelembung(hasil.sort((a, b) => b.total - a.total));
}

/**
 * Dorong gelembung yang bertumpuk agar tidak saling menutup.
 *
 * Relaksasi sederhana: untuk setiap pasangan yang beririsan, geser keduanya
 * menjauh sepanjang garis pusatnya (setengah tumpang tindih masing-masing),
 * maksimal 40 putaran. Posisi akhir dibulatkan ke 0,1.
 *
 * @param gelembung Gelembung hasil hitung awal.
 */
export function pisahkanGelembung(gelembung: GelembungProvinsi[]): GelembungProvinsi[] {
  const hasil = gelembung.map((item) => ({ ...item }));

  for (let putaran = 0; putaran < 40; putaran += 1) {
    let bergeser = false;
    for (let i = 0; i < hasil.length; i += 1) {
      for (let j = i + 1; j < hasil.length; j += 1) {
        const a = hasil[i];
        const b = hasil[j];
        const dx = b.cx - a.cx;
        const dy = b.cy - a.cy;
        const jarak = Math.hypot(dx, dy) || 0.01;
        const minimum = a.r + b.r + 2;
        if (jarak >= minimum) continue;

        const dorong = (minimum - jarak) / 2;
        const nx = dx / jarak;
        const ny = dy / jarak;
        a.cx = bulat(a.cx - nx * dorong);
        a.cy = bulat(a.cy - ny * dorong);
        b.cx = bulat(b.cx + nx * dorong);
        b.cy = bulat(b.cy + ny * dorong);
        bergeser = true;
      }
    }
    if (!bergeser) break;
  }

  return hasil;
}
