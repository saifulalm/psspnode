/**
 * Logika murni (tanpa React, tanpa DOM) untuk halaman Katalog Jurusan.
 *
 * Mengubah data mentah dari server menjadi bentuk dinamis yang dipakai
 * komponen halaman:
 * - Agregasi `1 Jurusan -> Banyak Universitas` (grupir berdasarkan nama
 *   program studi yang sama).
 * - Agregasi sebaran negara global dari daftar universitas.
 * - Indeks Jenjang Pendidikan unik per kombinasi (universitas, jurusan).
 */

import {
  UniversitasCatalogRow,
  JurusanBarisBackend,
  BeasiswaKatalogBaris,
  UniversitaJurusan,
  JurusanCatalogItem,
  SebaranNegaraJurusan,
} from './types';

export type {
  UniversitasCatalogRow,
  JurusanBarisBackend,
  BeasiswaKatalogBaris,
  UniversitaJurusan,
  JurusanCatalogItem,
  SebaranNegaraJurusan,
} from './types';

export function kunciNama(nilai: string | null | undefined): string {
  return (nilai ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function rapikanNama(nilai: string | null | undefined): string {
  return (nilai ?? '').trim().replace(/\s+/g, ' ');
}

interface StatusCounter {
  status: string;
  jumlah: number;
}

interface GroupIntern {
  nama: string;
  id: number;
  unis: Map<number, UniversitaJurusan>;
  mahasiswa: number;
  statusCounter: Map<string, number>;
  jenjang: Set<string>;
}

/** Tambahkan hitungan status untuk menentukan badge status terbanyak. */
function catatStatus(counter: Map<string, number>, status: string | null | undefined): void {
  const nilai = status?.trim();
  if (!nilai) return;
  // Simpan nilai status asli (bukan normalisasi lowercase).
  counter.set(nilai, (counter.get(nilai) ?? 0) + 1);
}

/** Ambil status paling sering sebagai label badge (fallback: 'Aktif'). */
function ambilStatusPalingSering(counter: Map<string, number>): string {
  let terpilih: StatusCounter | null = null;
  for (const [status, jumlah] of counter) {
    if (!terpilih || jumlah > terpilih.jumlah) terpilih = { status, jumlah };
  }
  return terpilih ? terpilih.status : 'Aktif';
}

/** Titik pusat dari koordinat GeoJSON (Polygon / MultiPolygon): rata-rata
 *  semua titik [lon, lat] yang valid ditemukan. */
export function pusatKoordinat(koordinat: unknown): [number, number] | null {
  if (!Array.isArray(koordinat)) return null;

  let totalLon = 0;
  let totalLat = 0;
  let jumlah = 0;

  const perjelajah = (node: unknown): void => {
    if (!Array.isArray(node)) return;
    if (node.length === 2 && typeof node[0] === 'number' && typeof node[1] === 'number') {
      totalLon += node[0];
      totalLat += node[1];
      jumlah += 1;
      return;
    }
    for (const child of node) perjelajah(child);
  };

  perjelajah(koordinat);
  if (jumlah === 0) return null;
  return [totalLon / jumlah, totalLat / jumlah];
}

/** Indeks Jenjang Pendidikan unik per kombinasi universitas+jurusan. */
function bangunIndeksJenjang(
  beasiswaRows: BeasiswaKatalogBaris[] = [],
): Map<string, Set<string>> {
  const indeks = new Map<string, Set<string>>();
  for (const row of beasiswaRows) {
    // Hanya baris dengan status Aktif (atau tidak disebut) dihitung sebagai sumber Jenjang.
    const aktif = !row.status_siswa || /^aktif/i.test(row.status_siswa.trim());
    if (!aktif) continue;
    const jenjang = (row.jenjang_pendidikan ?? '').trim();
    if (!jenjang) continue;
    const kunci = `${kunciNama(row.universitas)}||${kunciNama(row.jurusan)}`;
    let bucket = indeks.get(kunci);
    if (!bucket) {
      bucket = new Set();
      indeks.set(kunci, bucket);
    }
    bucket.add(jenjang);
  }
  return indeks;
}

/** Bangkitkan daftar entri UniversitaJurusan untuk satu grup jurusan. */
function daftarUniversitasGrup(
  unis: Map<number, UniversitaJurusan>,
): UniversitaJurusan[] {
  return [...unis.values()].sort((a, b) =>
    a.nama_universitas.localeCompare(b.nama_universitas, 'id'),
  );
}

/**
 * Kelompokkan baris jurusan mentah menjadi `JurusanCatalogItem[]`.
 *
 * Setiap `jurusan` baris dipertahankan sebagai program studi unik; beberapa
 * baris yang memiliki nama program studi yang sama dikelompokkan menjadi satu
 * item jurusan yang membawa banyak entri universitas (1-to-Many).
 */
export function agregasiKatalog(
  jurusanRows: JurusanBarisBackend[],
  universitasRows: UniversitasCatalogRow[],
  beasiswaRows: BeasiswaKatalogBaris[] = [],
): JurusanCatalogItem[] {
  // Peta lookup universitas.
  const univById = new Map<number, UniversitasCatalogRow>();
  const univByName = new Map<string, UniversitasCatalogRow>();
  for (const uni of universitasRows) {
    univById.set(uni.id, uni);
    univByName.set(kunciNama(uni.nama_universitas), uni);
  }

  const indeksJenjang = bangunIndeksJenjang(beasiswaRows);

  const groups = new Map<string, GroupIntern>();
  for (const row of jurusanRows) {
    const key = kunciNama(row.jurusan);
    let g = groups.get(key);
    if (!g) {
      g = {
        nama: rapikanNama(row.jurusan),
        id: row.id,
        unis: new Map<number, UniversitaJurusan>(),
        mahasiswa: 0,
        statusCounter: new Map<string, number>(),
        jenjang: new Set<string>(),
      };
      groups.set(key, g);
    }

    // Cari entri universitas sebelum & setelah kunci id/nama.
    const uniRecord =
      univById.get(row.universitas_id) ?? univByName.get(kunciNama(row.universitas));

    const idUni = uniRecord?.id ?? row.universitas_id;
    let unis = g.unis.get(idUni);
    if (!unis) {
      unis = {
        nama_universitas: rapikanNama(uniRecord?.nama_universitas ?? row.universitas),
        negara: uniRecord?.negara ?? row.negara ?? null,
        negara_bagian: uniRecord?.negara_bagian ?? null,
        status_universitas: uniRecord?.status_universitas ?? row.status_universitas ?? null,
        jenjangPendidikan: [],
        totalMahasiswa: 0,
      };
      g.unis.set(idUni, unis);
    }
    if (row.mahasiswaAktif) g.mahasiswa += row.mahasiswaAktif;
    unis.totalMahasiswa += row.mahasiswaAktif ?? 0;
    catatStatus(g.statusCounter, uniRecord?.status_universitas ?? row.status_universitas);

    // Nilai Jenjang Pendidikan unik untuk kombinasi (universitas, jurusan).
    const kunciJenjang = `${kunciNama(uniRecord?.nama_universitas ?? row.universitas)}||${key}`;
    const bucketJenjang = indeksJenjang.get(kunciJenjang);
    if (bucketJenjang) {
      for (const jenjang of bucketJenjang) g.jenjang.add(jenjang);
      unis.jenjangPendidikan = [...bucketJenjang].sort((a, b) => a.localeCompare(b, 'id'));
    }
  }

  const hasil: JurusanCatalogItem[] = [];
  for (const g of groups.values()) {
    const unis = daftarUniversitasGrup(g.unis);
    const negaraUnik = new Set(
      unis.map((u) => kunciNama(u.negara)).filter((k) => k !== ''),
    );
    hasil.push({
      id: g.id,
      nama: g.nama,
      status: ambilStatusPalingSering(g.statusCounter),
      jenjang: [...g.jenjang].sort((a, b) => a.localeCompare(b, 'id')),
      jumlahUniversitas: unis.length,
      jumlahNegara: negaraUnik.size,
      totalMahasiswa: g.mahasiswa,
      universitas: unis,
    });
  }

  hasil.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  return hasil;
}

/** Agregasi sebaran negara dari daftar entitas universitas (default peta). */
export function agregasiSebaranNegara(
  universitasRows: UniversitasCatalogRow[],
): SebaranNegaraJurusan[] {
  const perNegara = new Map<string, Set<string>>();
  for (const uni of universitasRows) {
    if (!uni.negara) continue;
    let bucket = perNegara.get(uni.negara);
    if (!bucket) {
      bucket = new Set();
      perNegara.set(uni.negara, bucket);
    }
    bucket.add(rapikanNama(uni.nama_universitas));
  }
  const hasil: SebaranNegaraJurusan[] = [];
  for (const [negara, namaSet] of perNegara) {
    hasil.push({ negara, jumlahUniversitas: namaSet.size });
  }
  hasil.sort((a, b) => b.jumlahUniversitas - a.jumlahUniversitas || a.negara.localeCompare(b.negara, 'id'));
  return hasil;
}
