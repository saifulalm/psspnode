/**
 * Bangun asset statis `public/geo/indonesia-provinsi.json` dari dua sumber:
 *
 * 1. superpikar/indonesia-geojson (BAKOSURTANAL 1:250.000 / growasia) —
 *    outline 34 provinsi pra-pemekaran 2022.
 * 2. ardian28/GeoJson-Indonesia-38-Provinsi (batas Kemendagri, 38 provinsi) —
 *    dipakai HANYA untuk enam provinsi di Pulau Papua, supaya empat provinsi
 *    hasil pemekaran (Papua Tengah, Papua Selatan, Papua Pegunungan, Papua
 *    Barat Daya) punya polygon sendiri, bukan cuma gelembung di atas laut.
 *
 * Keluaran:
 * - properties diringkas jadi `{ name, slug }`,
 * - geometri diseragamkan ke `MultiPolygon`,
 * - koordinat dibulatkan ke 4 desimal (±11 m) — cukup untuk globe dan peta
 *   datar, sementara detail garis pantai tidak hilang,
 * - titik berurutan yang identik dibuang supaya path SVG tidak membengkak.
 *
 * Jalankan: `node scripts/build-geojson.mjs`
 * Berkas mentah diunduh otomatis bila belum ada (butuh jaringan).
 */
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const direktoriGeo = join(here, '..', 'public', 'geo');

/** Desimal koordinat keluaran. */
const DESIMAL = 4;

/** Sumber mentah + berkas lokalnya. */
const SUMBER = {
  dasar: {
    berkas: 'indo-raw.json',
    url: 'https://raw.githubusercontent.com/superpikar/indonesia-geojson/master/indonesia.geojson',
    nama: (fitur) => fitur.properties?.state,
  },
  papua: {
    berkas: 'ardian-raw.json',
    url: 'https://raw.githubusercontent.com/ardian28/GeoJson-Indonesia-38-Provinsi/main/Provinsi/38%20Provinsi%20Indonesia%20-%20Provinsi.json',
    nama: (fitur) => fitur.properties?.PROVINSI,
  },
};

/**
 * Provinsi yang diambil dari sumber `papua` (batas Kemendagri), menggantikan
 * outline pra-2022 di sumber dasar.
 */
const PROVINSI_PAPUA = new Set([
  'Papua',
  'Papua Barat',
  'Papua Tengah',
  'Papua Selatan',
  'Papua Pegunungan',
  'Papua Barat Daya',
]);

/** Unduh berkas mentah bila belum ada. */
async function pastikanMentah(kunci) {
  const sumber = SUMBER[kunci];
  const jalur = join(direktoriGeo, sumber.berkas);
  if (existsSync(jalur)) return JSON.parse(readFileSync(jalur, 'utf8'));

  const res = await fetch(sumber.url);
  if (!res.ok) throw new Error(`Unduh ${sumber.url} gagal (${res.status})`);
  const teks = await res.text();
  writeFileSync(jalur, teks);
  return JSON.parse(teks);
}

/** Bulatkan pasangan [lon, lat] ke `DESIMAL` desimal. */
function bulat(titik) {
  const faktor = 10 ** DESIMAL;
  return [
    Math.round(titik[0] * faktor) / faktor,
    Math.round(titik[1] * faktor) / faktor,
  ];
}

/** Bersihkan satu ring: bulatkan, buang titik kembar berurutan, tutup ring. */
function bersihkanRing(ring) {
  const hasil = [];
  for (const titik of ring) {
    if (!Array.isArray(titik) || titik.length < 2) continue;
    const bulatTitik = bulat(titik);
    const terakhir = hasil[hasil.length - 1];
    if (terakhir && terakhir[0] === bulatTitik[0] && terakhir[1] === bulatTitik[1]) continue;
    hasil.push(bulatTitik);
  }

  if (hasil.length < 3) return null;

  const awal = hasil[0];
  const akhir = hasil[hasil.length - 1];
  if (awal[0] !== akhir[0] || awal[1] !== akhir[1]) hasil.push([awal[0], awal[1]]);

  return hasil.length >= 4 ? hasil : null;
}

/** Seragamkan geometri apa pun menjadi `MultiPolygon` yang sudah dibersihkan. */
function keMultiPolygon(geometri) {
  if (!geometri || !Array.isArray(geometri.coordinates)) return null;

  const polygons =
    geometri.type === 'Polygon' ? [geometri.coordinates] : geometri.coordinates;
  if (!Array.isArray(polygons)) return null;

  const hasil = [];
  for (const polygon of polygons) {
    if (!Array.isArray(polygon)) continue;
    const rings = polygon.map(bersihkanRing).filter(Boolean);
    if (rings.length > 0) hasil.push(rings);
  }

  return hasil.length > 0 ? hasil : null;
}

/** Slug URL stabil dari nama provinsi. */
function slugDari(nama) {
  return `indonesia-${nama
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')}`;
}

/** Ambil fitur dari satu sumber sebagai `{ name, slug, geometry }`. */
function ambilFitur(data, sumber, filter = () => true) {
  const hasil = [];
  for (const fitur of data?.features ?? []) {
    const nama = sumber.nama(fitur);
    if (!nama || !filter(nama)) continue;

    const coordinates = keMultiPolygon(fitur.geometry);
    if (!coordinates) {
      console.warn(`lewati ${nama}: geometri tidak dikenali`);
      continue;
    }

    hasil.push({
      type: 'Feature',
      properties: { name: nama, slug: fitur.properties?.slug ?? slugDari(nama) },
      geometry: { type: 'MultiPolygon', coordinates },
    });
  }
  return hasil;
}

/** Hitung jumlah titik geometri (untuk laporan). */
function jumlahTitik(geometri) {
  let total = 0;
  const hitung = (simpul) => {
    if (typeof simpul[0] === 'number') {
      total += 1;
      return;
    }
    for (const anak of simpul) hitung(anak);
  };
  hitung(geometri.coordinates);
  return total;
}

async function main() {
  const dasar = await pastikanMentah('dasar');
  const papua = await pastikanMentah('papua');

  const fiturDasar = ambilFitur(dasar, SUMBER.dasar, (nama) => !PROVINSI_PAPUA.has(nama));
  const fiturPapua = ambilFitur(papua, SUMBER.papua, (nama) => PROVINSI_PAPUA.has(nama));

  const hilang = [...PROVINSI_PAPUA].filter(
    (nama) => !fiturPapua.some((fitur) => fitur.properties.name === nama),
  );
  if (hilang.length > 0) throw new Error(`Provinsi Papua tidak ditemukan: ${hilang.join(', ')}`);

  const features = [...fiturDasar, ...fiturPapua].sort((a, b) =>
    a.properties.name.localeCompare(b.properties.name, 'id'),
  );

  const asset = { type: 'FeatureCollection', features };
  const json = JSON.stringify(asset);
  writeFileSync(join(direktoriGeo, 'indonesia-provinsi.json'), json);

  for (const sumber of Object.values(SUMBER)) {
    const jalur = join(direktoriGeo, sumber.berkas);
    if (existsSync(jalur)) unlinkSync(jalur);
  }

  const titik = features.reduce((total, fitur) => total + jumlahTitik(fitur.geometry), 0);
  console.log(`fitur: ${features.length}`);
  console.log(`titik: ${titik}`);
  console.log(`ukuran: ${(Buffer.byteLength(json) / 1024).toFixed(1)} KB`);
  console.log(`papua dari Kemendagri: ${fiturPapua.map((f) => f.properties.name).join(', ')}`);
}

main().catch((galat) => {
  console.error('Build geojson gagal:', galat.message);
  process.exitCode = 1;
});
