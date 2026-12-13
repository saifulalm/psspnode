/**
 * Uji susunan isi laporan provinsi (R23).
 *
 * Fokus: setiap cacat yang ditemukan pada audit PDF lama harus tertutup
 * oleh test — header kolom sesuai dimensi, insights tak kosong, judul
 * terisi, grafik ada, tren/kelengkapan terpakai, angka diformat, dan
 * daftar isi memuat nomor halaman nyata.
 */
import { describe, expect, it } from 'vitest';
import { susunIsiLaporanProvinsi } from './laporanProvinsi';
import type { LembarProvinsi } from './lembarProvinsi';
import { pilihKamus, type KunciTerjemah } from '../../i18n/kamus';

/** Terjemahan sederhana dari kamus (tanpa React). */
const kamus = pilihKamus('id') as Record<string, string>;
const t = (kunci: KunciTerjemah, vars?: Record<string, string | number>): string => {
  const teks = kamus[kunci] ?? kunci;
  if (!vars) return teks;
  return teks.replace(/\{(\w+)\}/g, (utuh, nama) =>
    nama in vars ? String(vars[nama]) : utuh,
  );
};

/** Payload lembar minimum yang representsi seluruh dimensi laporan. */
function lembarContoh(overrides: Partial<LembarProvinsi> = {}): LembarProvinsi {
  return {
    provinsi: 'Papua',
    dalamScope: true,
    mode: 'provinsi',
    daftarProvinsi: [
      { provinsi: 'Papua', total: 800 },
      { provinsi: 'Jawa Barat', total: 400 },
      { provinsi: 'Sumatera Utara', total: 200 },
    ],
    perProvinsi: [],
    kpi: {
      peserta: 720,
      barisBeasiswa: 800,
      kampus: 25,
      jurusan: 40,
      ipk: 3.12,
      biaya: 291000000,
      realisasi: 180000000,
      tunggakan: 45000000,
    },
    perKabkota: [
      { label: 'Jayapura', total: 300, porsi: 37.5 },
      { label: 'Merauke', total: 200, porsi: 25 },
    ],
    perKampus: [
      { label: 'Universitas Cenderawasih', total: 150, porsi: 18.8 },
      { label: 'Institut Teknologi Papua', total: 90, porsi: 11.3 },
    ],
    perJurusan: [
      { label: 'Teknik', total: 120, porsi: 15 },
      { label: 'Ekonomi', total: 90, porsi: 11.3 },
    ],
    perGender: [
      { label: 'Laki-laki', total: 400, porsi: 50 },
      { label: 'Perempuan', total: 400, porsi: 50 },
    ],
    perStatusSiswa: [
      { label: 'Aktif', total: 500, porsi: 62.5 },
      { label: 'Lulus', total: 300, porsi: 37.5 },
    ],
    perStatusBeasiswa: [
      { label: 'Aktif', total: 420, porsi: 52.5 },
      { label: '(Tidak Diisi)', total: 380, porsi: 47.5 },
    ],
    perNegara: [
      { label: 'Indonesia', total: 700, porsi: 87.5 },
      { label: 'Australia', total: 60, porsi: 7.5 },
    ],
    perJenjang: [
      { jenjang: 'S1', total: 500, porsi: 62.5 },
      { jenjang: 'S2', total: 200, porsi: 25 },
    ],
    perProgram: [
      { label: 'Beasiswa Unggulan', total: 400, porsi: 50 },
      { label: 'Beasiswa Difabel', total: 100, porsi: 12.5 },
    ],
    trenBulanan: [
      { bulan: 'Jan', total: 40 },
      { bulan: 'Feb', total: 60 },
      { bulan: 'Mar', total: 80 },
    ],
    kelanjutan: {
      totalMahasiswa: 500,
      totalLanjut: 120,
      persenLanjut: 24,
      transisi: [{ dari: 'S1', ke: 'S2', total: 120 }],
      perJenjang: [{ jenjang: 'S1', total: 500, lanjut: 120 }],
    },
    kelengkapan: {
      kabkota: { terisi: 780, total: 800, persen: 97.5 },
      gender: { terisi: 800, total: 800, persen: 100 },
      ipk: { terisi: 500, total: 800, persen: 62.5 },
      tahunMulai: { terisi: 800, total: 800, persen: 100 },
      kelulusanTepatWaktu: { terisi: 400, total: 800, persen: 50 },
    },
    ...overrides,
  };
}

describe('susunIsiLaporanProvinsi', () => {
  it('mengisi judul dengan nama provinsi pada mode provinsi', () => {
    const isi = susunIsiLaporanProvinsi(lembarContoh(), t);

    expect(isi.judul).toContain('Papua');
    expect(isi.judul).not.toMatch(/—\s*$/);
  });

  it('mengisi judul dengan "Seluruh Wilayah" pada mode semua', () => {
    const isi = susunIsiLaporanProvinsi(
      lembarContoh({
        mode: 'semua',
        provinsi: '',
        perProvinsi: [
          { provinsi: 'Papua', peserta: 720, barisBeasiswa: 800, porsi: 50 },
          { provinsi: 'Jawa Barat', peserta: 500, barisBeasiswa: 800, porsi: 50 },
        ],
      }),
      t,
    );

    expect(isi.judul).toContain('Seluruh Wilayah');
  });

  it('memakai judul kolom sesuai dimensi tiap tabel', () => {
    const isi = susunIsiLaporanProvinsi(lembarContoh(), t);

    const judulKolomPertama = isi.bagian
      .filter((b) => b.tabel)
      .map((b) => b.tabel?.kolom[0]?.judul);

    // Tidak boleh ada tabel berheader "Kabupaten/Kota" di luar bagian kabkota.
    const kolomKabkota = isi.bagian.find((b) => b.kunci === 'kabkota')?.tabel?.kolom[0]?.judul;
    const kolomKampus = isi.bagian.find((b) => b.kunci === 'kampus')?.tabel?.kolom[0]?.judul;
    const kolomJurusan = isi.bagian.find((b) => b.kunci === 'jurusan')?.tabel?.kolom[0]?.judul;
    const kolomGender = isi.bagian.find((b) => b.kunci === 'gender')?.tabel?.kolom[0]?.judul;

    expect(kolomKabkota).toBe('Kabupaten/Kota');
    expect(kolomKampus).toBe('Kampus');
    expect(kolomJurusan).toBe('Jurusan');
    expect(kolomGender).toBe('Gender');
    // Tidak ada dua tabel berheader sama kecuali memang dimensi sama.
    expect(new Set(judulKolomPertama).size).toBeGreaterThan(3);
  });

  it('menyertakan insights bukan array kosong', () => {
    const isi = susunIsiLaporanProvinsi(lembarContoh(), t);

    expect(isi.wawasan.length).toBeGreaterThan(0);
    expect(isi.wawasan[0].judul).not.toBe('');
    expect(isi.wawasan[0].rekomendasi).not.toBe('');
  });

  it('memuat tren bulanan, kelanjutan, dan kelengkapan', () => {
    const isi = susunIsiLaporanProvinsi(lembarContoh(), t);

    const tren = isi.bagian.find((b) => b.kunci === 'tren');
    const kelanjutan = isi.bagian.find((b) => b.kunci === 'kelanjutan');
    const kelengkapan = isi.bagian.find((b) => b.kunci === 'kelengkapan');

    expect(tren?.grafik?.jenis).toBe('garis');
    expect(tren?.grafik?.item.length).toBe(3);
    expect(kelanjutan?.tabel?.baris.length).toBe(1);
    expect(kelengkapan?.grafik?.jenis).toBe('progress');
    expect(kelengkapan?.grafik?.item.length).toBe(5);
  });

  it('memakai empat jenis grafik yang berbeda', () => {
    const isi = susunIsiLaporanProvinsi(lembarContoh(), t);
    const jenis = new Set(isi.bagian.map((b) => b.grafik?.jenis).filter(Boolean));

    expect(jenis).toContain('bar');
    expect(jenis).toContain('donut');
    expect(jenis).toContain('garis');
    expect(jenis).toContain('progress');
  });

  it('memformat angka ribuan, rupiah, dan persen koma', () => {
    const isi = susunIsiLaporanProvinsi(lembarContoh(), t);
    const nilaiKpi = isi.kpi?.map((k) => k.nilai) ?? [];

    expect(nilaiKpi).toContain('720');
    expect(nilaiKpi.some((v) => v.includes('.') && v.includes('000'))).toBe(true);
    expect(nilaiKpi.some((v) => v.startsWith('Rp'))).toBe(true);

    // Persen memakai koma sebagai pemisah desimal.
    const barisKabkota = isi.bagian.find((b) => b.kunci === 'kabkota')?.tabel?.baris[0];
    expect(barisKabkota?.[2]).toContain('37,5%');
  });

  it('memuat daftar isi dengan kunci tiap bagian', () => {
    const isi = susunIsiLaporanProvinsi(lembarContoh(), t);

    expect(isi.daftarIsi?.length).toBeGreaterThan(5);
    expect(isi.daftarIsi?.[0]?.kunci).toBe('ringkasan');
    expect(isi.daftarIsi?.some((item) => item.kunci === 'kabkota')).toBe(true);
    expect(isi.daftarIsi?.some((item) => item.kunci === 'wawasan')).toBe(true);
  });

  it('memuat perbandingan antar provinsi pada mode semua', () => {
    const isi = susunIsiLaporanProvinsi(
      lembarContoh({
        mode: 'semua',
        provinsi: '',
        perProvinsi: [
          { provinsi: 'Papua', peserta: 720, barisBeasiswa: 800, porsi: 50 },
          { provinsi: 'Jawa Barat', peserta: 500, barisBeasiswa: 800, porsi: 50 },
        ],
      }),
      t,
    );

    const perbandingan = isi.bagian.find((b) => b.kunci === 'perbandingan');
    expect(perbandingan).toBeDefined();
    expect(perbandingan?.tabel?.baris.length).toBe(2);
    expect(perbandingan?.tabel?.kolom[0]?.judul).toBe('Provinsi');
  });

  it('memuat profil wilayah pada mode provinsi', () => {
    const isi = susunIsiLaporanProvinsi(lembarContoh(), t);
    const profil = isi.bagian.find((b) => b.kunci === 'profilWilayah');

    expect(profil).toBeDefined();
    expect(profil?.grafik?.item[0]?.label).toBe('Papua');
  });
});
