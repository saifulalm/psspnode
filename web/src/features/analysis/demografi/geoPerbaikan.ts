/**
 * Normalisasi orientasi ring GeoJSON Indonesia.
 *
 * MASALAH YANG DISELESAIKAN
 * -------------------------
 * Asset `web/public/geo/indonesia-provinsi.json` (38 provinsi) TIDAK seragam:
 * 32 fitur punya ring luar berorientasi **positif** (mengikuti konvensi
 * asset), tapi 6 fitur — Papua, Papua Barat, Papua Barat Daya, Papua
 * Pegunungan, Papua Selatan, Papua Tengah — berorientasi **negatif**.
 *
 * `d3-geo` membaca ring dengan orientasi berlawanan sebagai "lubang"
 * (hole), sehingga ke-6 fitur itu digambar sebagai komplemen bola bumi —
 * bukan provinsi. Gejala nyata di browser:
 * - `path.bounds()` untuk fitur "Papua" bernilai ±3500 piksel (bukan ±40
 *   seperti fitur lain),
 * - di layar hanya Papua yang tampil; Sumatra/Jawa terpotong keluar
 *   viewport,
 * - bubble kab/kota menumpuk di tengah peta yang salah.
 *
 * SOLUSI
 * ------
 * `perbaikiOrientasiRing` menyamakan orientasi tiap fitur pada konvensi
 * asset (ring luar positif, ring dalam/lubang negatif). Yang dibalik hanya
 * ring yang menyimpang — jadi bentuk provinsi tak berubah, hanya arah
 * lubangnya yang tertukar.
 *
 * Modul ini PURE — tanpa DOM, tanpa jaringan — supaya bisa diuji langsung.
 */

/** Geometri GeoJSON yang mungkin muncul. */
type Geometri =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] };

/**
 * Luas bertanda (shoelace) satu ring.
 *
 * Negatif = satu arah, positif = arah sebaliknya. Yang penting di sini
 * hanya tanda relatif antar ring, bukan nilai mutlak.
 */
function luasBertanda(ring: number[][]): number {
  let luas = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    luas += (x2 - x1) * (y2 + y1);
  }
  return luas;
}

/**
 * Arah yang diharapkan untuk sebuah ring.
 *
 * Ring LUAR harus positif; ring DALAM (lubang) harus negatif — supaya
 * `d3-geo` membaca lubang sebagai lubang, bukan sebagai provinsi.
 *
 * @param ring         Koordinat ring (lintasan tertutup).
 * @param ringLuar     True untuk ring luar poligon.
 */
function perbaikiRing(ring: number[][], ringLuar: boolean): number[][] {
  const luas = luasBertanda(ring);
  if (luas === 0) return ring;
  const positif = luas > 0;
  // Ring luar → positif; ring dalam → negatif.
  const perluDibalik = ringLuar ? !positif : positif;
  return perluDibalik ? [...ring].reverse() : ring;
}

/**
 * Perbaiki orientasi semua ring pada satu geometri.
 *
 * @param geometri Geometri GeoJSON.
 */
export function perbaikiOrientasiRing(geometri: Geometri): Geometri {
  if (geometri.type === 'Polygon') {
    return {
      type: 'Polygon',
      coordinates: geometri.coordinates.map((ring, index) =>
        perbaikiRing(ring, index === 0),
      ),
    };
  }

  return {
    type: 'MultiPolygon',
    coordinates: geometri.coordinates.map((poligon) =>
      poligon.map((ring, index) => perbaikiRing(ring, index === 0)),
    ),
  };
}

/**
 * Perbaiki orientasi ring pada seluruh fitur sebuah FeatureCollection.
 *
 * Parameter `fitur` dibiarkan bertipe longgar supaya fungsi ini bisa
 * dipakai tanpa Kast ke tipe GeoJSON tertentu.
 *
 * @param fitur Fitur GeoJSON apa pun (punya `geometry`).
 */
export function perbaikiFitur<T extends { geometry: Geometri }>(fitur: T): T {
  return {
    ...fitur,
    geometry: perbaikiOrientasiRing(fitur.geometry),
  };
}
