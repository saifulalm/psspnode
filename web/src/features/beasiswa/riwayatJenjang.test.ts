import { describe, it, expect } from 'vitest';
import {
  kelompokkanBerkasPerJenjang,
  kelompokkanPerJenjang,
  petunjukJenjangDariBerkas,
  rentangTahun,
  transaksiPerluDicek,
  urutTransaksiTerbaru,
  tahunAkademik,
} from './riwayatJenjang';

/**
 * Riwayat per jenjang.
 *
 * Satu peserta bisa punya S1 lalu S2. Riwayat harus dipisah per jenjang,
 * termasuk transaksi yang belum punya baris beasiswa, dan urutannya harus
 * dari semester terbaru.
 */
const BARIS = [
  {
    jenjang_pendidikan: 'S1',
    degree_en: null,
    universitas: 'Universitas Cenderawasih',
    jurusan: 'Teknik Informatika',
    tahun_dimulai_beasiswa: 2020,
    tahun_akhir_beasiswa: 2024,
    status_beasiswa: 'Selesai',
  },
  {
    jenjang_pendidikan: 'S2',
    degree_en: "Master's",
    universitas: 'Monash University',
    jurusan: 'Data Science',
    tahun_dimulai_beasiswa: 2024,
    tahun_akhir_beasiswa: 2026,
    status_beasiswa: 'Aktif',
  },
];

describe('riwayatJenjang', () => {
  it('mengelompokkan transaksi ke jenjang yang sama dan mengurutkan terbaru dulu', () => {
    const kelompok = kelompokkanPerJenjang(BARIS, [
      { id: 1, tahun_akademik: 2021, semester: 'Spring', jenjang: 'S1' },
      { id: 2, tahun_akademik: 2023, semester: 'Fall', jenjang: 'S1' },
      { id: 3, tahun_akademik: 2025, semester: 'Spring', jenjang: 'S2' },
    ]);

    expect(kelompok.map((k) => k.jenjang)).toEqual(['S1', 'S2']);
    expect(kelompok[0].transaksi.map((t) => t.id)).toEqual([2, 1]);
    expect(kelompok[1].transaksi.map((t) => t.id)).toEqual([3]);
    expect(kelompok[0].periode).toBe('2020–2024');
    expect(kelompok[1].gelar).toBe("Master's");
  });

  it('tetap menampilkan jenjang tanpa transaksi dan transaksi tanpa baris beasiswa', () => {
    const kelompok = kelompokkanPerJenjang([BARIS[0]], [
      { id: 9, tahun_akademik: 2025, semester: 'Fall', jenjang: 'S3' },
    ]);

    expect(kelompok).toHaveLength(2);
    expect(kelompok[0].transaksi).toHaveLength(0);
    expect(kelompok[1].jenjang).toBe('S3');
    expect(kelompok[1].universitas).toBeNull();
  });

  it('mengelompokkan dokumen per jenjang', () => {
    const kelompok = kelompokkanBerkasPerJenjang(BARIS, [
      { jenjang: 'S2', tahun_akademik: 2024 },
      { jenjang: 'S1', tahun_akademik: 2021 },
    ]);

    expect(kelompok[0].berkas).toHaveLength(1);
    expect(kelompok[0].jenjang).toBe('S1');
    expect(kelompok[1].berkas).toHaveLength(1);
  });

  it('membaca tahun akademik berbentuk "2024/2025" dan rentang tahun', () => {
    expect(tahunAkademik('2024/2025')).toBe(2024);
    expect(tahunAkademik(null)).toBeNull();
    expect(rentangTahun([2024, null, 2026])).toBe('2024–2026');
    expect(rentangTahun([2024])).toBe('2024');
    expect(rentangTahun([null])).toBeNull();
  });

  it('mengurutkan Fall sebelum Spring pada tahun yang sama', () => {
    const transaksi = [
      { id: 1, tahun_akademik: 2024, semester: 'Spring', jenjang: 'S1' },
      { id: 2, tahun_akademik: 2024, semester: 'Fall', jenjang: 'S1' },
    ];

    expect(transaksi.sort(urutTransaksiTerbaru).map((t) => t.id)).toEqual([2, 1]);
  });

  it('membaca petunjuk jenjang dari nama berkas', () => {
    expect(petunjukJenjangDariBerkas('Papuan Undergrad Jayapura W24 T&F.pdf')).toEqual({
      kode: 'S1',
      istilah: 'Undergraduate',
    });
    expect(petunjukJenjangDariBerkas('30463104_Rumadas_Aleida_Fall 2024.pdf')).toBeNull();
  });

  it('menandai transaksi yang berkasnya menyebut jenjang berbeda tanpa mengubah data', () => {
    const transaksi = [
      {
        id: 5,
        tahun_akademik: 2024,
        semester: 'Fall',
        jenjang: 'S2',
        invoice_link: 'Papuan Undergrad Jayapura Mainland W24 T&F.pdf',
      },
      {
        id: 6,
        tahun_akademik: 2024,
        semester: 'Fall',
        jenjang: 'S1',
        invoice_link: 'Undergrad invoice 2024.pdf',
      },
    ];

    const perluDicek = transaksiPerluDicek(transaksi);

    expect(perluDicek).toHaveLength(1);
    expect(perluDicek[0].transaksi.id).toBe(5);
    expect(perluDicek[0].petunjuk.kode).toBe('S1');
    expect(perluDicek[0].transaksi.jenjang).toBe('S2');
  });
});
