/**
 * Bangun asset statis untuk peta dashboard analisis (R25).
 *
 * 1. `web/public/geo/world-50m.json` — TopoJSON dunia dari `world-atlas@2`
 *    (Natural Earth 1:50m). Dipakai peta choropleth negara tujuan.
 *    Catatan: 110m TIDAK memuat `Singapore` (salah satu negara tujuan di DB),
 *    jadi 50m yang dipakai.
 *
 * 2. `web/public/geo/kabupaten-titik.json` — titik (centroid) per
 *    kabupaten/kota dari GeoJSON batas desa/kelurahan 38 provinsi
 *    (`ardian28/GeoJson-Indonesia-38-Provinsi`). Dipakai bubble konsentrasi
 *    pada peta asal mahasiswa.
 *
 * Sumber mentah diunduh ke `TMPDIR`; hanya asset akhir yang masuk repo.
 *
 * Jalankan: node scripts/build-peta-demografi.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const direktoriGeo = join(here, '..', 'public', 'geo');
const cache = join(tmpdir(), 'pssp-peta-demografi');

/** Sumber asset dunia. */
const DUNIA = {
  berkas: 'countries-50m.json',
  url: 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json',
};

/** Sumber asset batas desa/kelurahan 38 provinsi. */
const DESA = {
  berkas: 'kabupaten-38.json',
  url: 'https://raw.githubusercontent.com/ardian28/GeoJson-Indonesia-38-Provinsi/main/Kabupaten/38%20Provinsi%20Indonesia%20-%20Kabupaten.json',
};

/** Ambil berkas dari cache lokal; unduh bila belum ada. */
async function ambil({ berkas, url }) {
  const tujuan = join(cache, berkas);
  if (existsSync(tujuan)) return tujuan;
  mkdirSync(cache, { recursive: true });
  const respons = await fetch(url);
  if (!respons.ok) throw new Error(`Gagal unduh ${url} (${respons.status})`);
  writeFileSync(tujuan, Buffer.from(await respons.arrayBuffer()));
  return tujuan;
}

/**
 * Hitung centroid (rata-rata lon/lat) dari satu geometri GeoJSON.
 *
 * Rata-rata mentah cukup untuk titik bubble — Indonesia Raya nol inventions
 * tidak immoral, dan centroid geometri lebih stabil daripada bounding box
 * untuk wilayah tidak simetris.
 */
function centroid(geometri) {
  /** Kumpulan seluruh titik koordinat pada geometri. */
  const titik = [];
  const ambilPoin = (koordinat) => {
    if (typeof koordinat[0] === 'number') {
      titik.push(koordinat);
      return;
    }
    for (const anak of koordinat) ambilPoin(anak);
  };

  if (!geometri) return null;
  if (geometri.type === 'Polygon') ambilPoin(geometri.coordinates);
  else if (geometri.type === 'MultiPolygon') ambilPoin(geometri.coordinates);
  else return null;

  if (titik.length === 0) return null;
  const jumlah = titik.length;
  const lon = titik.reduce((n, p) => n + p[0], 0) / jumlah;
  const lat = titik.reduce((n, p) => n + p[1], 0) / jumlah;
  return [Number(lon.toFixed(4)), Number(lat.toFixed(4))];
}

/** Bangun titik per kabupaten/kota dari GeoJSON 38 provinsi. */
function bangunTitikKabkota(payload) {
  /** Akumulator: nama → { lon, lat, jumlah, provinsi }. */
  const peta = new Map();

  for (const fitur of payload.features ?? []) {
    const props = fitur.properties ?? {};
    const namaKabkota = props.WADMKK;
    const namaProvinsi = props.WADMPR;
    if (!namaKabkota || !namaProvinsi) continue;
    // "Area Tidak Terdefinisi" bukan wilayah nyata.
    if (namaKabkota === 'Area Tidak Terdefinisi') continue;

    const titik = centroid(fitur.geometry);
    if (!titik) continue;

    const kunci = `${namaProvinsi}|${namaKabkota}`;
    const ada = peta.get(kunci);
    if (!ada) {
      peta.set(kunci, {
        nama: namaKabkota,
        provinsi: namaProvinsi,
        lon: titik[0],
        lat: titik[1],
        jumlah: 1,
      });
      continue;
    }
    // Rata-rata titik dari seluruh desa/kelurahan dalam satu kabupaten.
    ada.lon = Number(((ada.lon * ada.jumlah + titik[0]) / (ada.jumlah + 1)).toFixed(4));
    ada.lat = Number(((ada.lat * ada.jumlah + titik[1]) / (ada.jumlah + 1)).toFixed(4));
    ada.jumlah += 1;
  }

  return [...peta.values()]
    .map((item) => ({
      nama: item.nama,
      provinsi: item.provinsi,
      lon: item.lon,
      lat: item.lat,
    }))
    .sort((a, b) => a.nama.localeCompare(b.nama));
}

async function main() {
  mkdirSync(direktoriGeo, { recursive: true });

  // ——— 1. Peta dunia ———
  const berkasDunia = await ambil(DUNIA);
  const dunia = readFileSync(berkasDunia);
  writeFileSync(join(direktoriGeo, 'world-50m.json'), dunia);
  const jumlahNegara = JSON.parse(dunia.toString('utf8')).objects.countries.geometries.length;
  console.log(`world-50m.json  : ${jumlahNegara} negara, ${(dunia.length / 1024).toFixed(0)} KB`);

  // ——— 2. Titik kabupaten/kota ———
  const berkasDesa = await ambil(DESA);
  const desa = JSON.parse(readFileSync(berkasDesa, 'utf8'));
  const titik = bangunTitikKabkota(desa);
  const keluaran = JSON.stringify({ titik }, null, 0);
  writeFileSync(join(direktoriGeo, 'kabupaten-titik.json'), keluaran);
  console.log(
    `kabupaten-titik.json: ${titik.length} kabupaten/kota, ${(keluaran.length / 1024).toFixed(1)} KB`,
  );

  // Sanity check: 12 kabupaten/kota teratas di DB harus punya titik.
  const target = [
    'Jayapura',
    'Merauke',
    'Mimika',
    'Tolikara',
    'Jayawijaya',
    'Yahukimo',
    'Nabire',
    'Biak Numfor',
    'Pegunungan Bintang',
    'Kepulauan Yapen',
    'Lanny Jaya',
    'Puncak Jaya',
  ];
  const ada = target.filter((n) => titik.some((t) => t.nama === n));
  console.log(`kabupaten kota target punya titik: ${ada.length}/${target.length}`);
  const hilang = target.filter((n) => !titik.some((t) => t.nama === n));
  if (hilang.length > 0) console.log(`  tanpa titik: ${hilang.join(', ')}`);
}

main().catch((galat) => {
  console.error(galat);
  process.exit(1);
});
