/**
 * Pengujian fungsi murni `katalogJurusanLogic`:
 * agregasi jurusan sebagai 1 program studi -> banyak universitas,
 * agregasi sebaran negara dan indeks Jenjang Pendidikan unik.
 */

import { describe, expect, it } from 'vitest';
import {
  agregasiKatalog,
  agregasiSebaranNegara,
  kunciNama,
  UniversitaJurusan,
  pusatKoordinat,
  type BeasiswaKatalogBaris,
  type JurusanBarisBackend,
  type UniversitasCatalogRow,
} from './katalogJurusanLogic';

const jurusanMentah: JurusanBarisBackend[] = [
  {
    id: 1,
    jurusan: 'Teknik Mesin',
    panduan_kurikulum: null,
    universitas_id: 10,
    universitas: 'Universitas Indonesia',
    negara: 'Indonesia',
    status_universitas: 'Aktif',
    mahasiswaAktif: 120,
  },
  {
    id: 2,
    jurusan: 'Teknik Mesin',
    panduan_kurikulum: null,
    universitas_id: 11,
    universitas: 'Universitas Gadjah Mada',
    negara: 'Indonesia',
    status_universitas: 'Aktif',
    mahasiswaAktif: 90,
  },
  {
    id: 3,
    jurusan: 'Teknik Informatika',
    panduan_kurikulum: null,
    universitas_id: 12,
    universitas: 'Universitas Australia',
    negara: 'Australia',
    status_universitas: 'Aktif',
    mahasiswaAktif: 150,
  },
];

const universitasMentah: UniversitasCatalogRow[] = [
  { id: 10, nama_universitas: 'Universitas Indonesia', negara: 'Indonesia', negara_bagian: 'Jakarta', status_universitas: 'Aktif' },
  { id: 11, nama_universitas: 'Universitas Gadjah Mada', negara: 'Indonesia', negara_bagian: 'Yogyakarta', status_universitas: 'Aktif' },
  { id: 12, nama_universitas: 'Universitas Australia', negara: 'Australia', negara_bagian: 'Victoria', status_universitas: 'Aktif' },
];

const beasiswaMentah: BeasiswaKatalogBaris[] = [
  { universitas: 'Universitas Indonesia', jurusan: 'Teknik Mesin', jenjang_pendidikan: 'S1', status_siswa: 'Aktif' },
  { universitas: 'Universitas Indonesia', jurusan: 'Teknik Mesin', jenjang_pendidikan: 'S2', status_siswa: 'Aktif' },
  { universitas: 'Universitas Gadjah Mada', jurusan: 'Teknik Mesin', jenjang_pendidikan: 'S1', status_siswa: 'Aktif' },
  { universitas: 'Universitas Australia', jurusan: 'Teknik Informatika', jenjang_pendidikan: 'S2', status_siswa: 'Aktif' },
];

describe('kunciNama', () => {
  it('normalisasi spasi berlebih dan huruf besar', () => {
    expect(kunciNama('  Teknik   Mesin ')).toBe('teknik mesin');
    expect(kunciNama(null)).toBe('');
  });
});

describe('pusatKoordinat', () => {
  it('menghitung rata-rata semua titik koordinat polygon', () => {
    const geo = {
      type: 'Polygon',
      coordinates: [[[0, 0], [2, 0], [2, 2], [0, 2]]],
    };
    expect(pusatKoordinat(geo.coordinates)).toEqual([1, 1]);
  });

  it('mengembalikan null jika tidak ada titik numerik valid', () => {
    expect(pusatKoordinat([[1, 'a'], [2]])).toBeNull();
  });
});

describe('agregasiKatalog (1 Jurusan -> Banyak Universitas)', () => {
  const hasil = agregasiKatalog(jurusanMentah, universitasMentah, beasiswaMentah);

  it('menyusun 2 jurusan unik dengan daftar universitas teraggregasi', () => {
    expect(hasil).toHaveLength(2);
    const teknik = hasil.find((item) => item.nama === 'Teknik Mesin')!;
    expect(teknik.jumlahUniversitas).toBe(2);
    expect(teknik.jumlahNegara).toBe(1); // kedua negara kampus = Indonesia
    expect(teknik.totalMahasiswa).toBe(210);
    const namaUni = teknik.universitas.map((u: UniversitaJurusan) => u.nama_universitas).sort();
    expect(namaUni).toEqual(['Universitas Gadjah Mada', 'Universitas Indonesia']);
  });

  it('menangkap Jenjang Pendidikan unik per kombinasi universitas+jurusan', () => {
    const teknik = hasil.find((item) => item.nama === 'Teknik Mesin')!;
    expect(teknik.jenjang.sort()).toEqual(['S1', 'S2']);
    const uniIndonesia = teknik.universitas.find((u: UniversitaJurusan) => u.nama_universitas === 'Universitas Indonesia')!;
    expect(uniIndonesia.jenjangPendidikan.sort()).toEqual(['S1', 'S2']);
  });

  it('menghitung Jenjang dari Beasiswa non-aktif diabaikan', () => {
    const beasiswaDenganNonAktif: BeasiswaKatalogBaris[] = [
      { universitas: 'Universitas Australia', jurusan: 'Teknik Informatika', jenjang_pendidikan: 'S1', status_siswa: 'Tidak Aktif' },
    ];
    const hasilB = agregasiKatalog(jurusanMentah, universitasMentah, beasiswaDenganNonAktif);
    const teknikInformatika = hasilB.find((item) => item.nama === 'Teknik Informatika')!;
    expect(teknikInformatika.jenjang).toEqual([]);
  });

  it('status badge mengambil status paling sering', () => {
    const teknik = hasil.find((item) => item.nama === 'Teknik Mesin')!;
    expect(teknik.status).toBe('Aktif');
  });
});

describe('agregasiSebaranNegara', () => {
  it('menghitung jumlah unik universitas per negara', () => {
    const sebaran = agregasiSebaranNegara(universitasMentah);
    const indonesia = sebaran.find((s) => s.negara === 'Indonesia')!;
    const australia = sebaran.find((s) => s.negara === 'Australia')!;
    expect(indonesia.jumlahUniversitas).toBe(2);
    expect(australia.jumlahUniversitas).toBe(1);
    expect(sebaran).toHaveLength(2);
  });
});
