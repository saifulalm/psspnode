import { describe, it, expect } from 'vitest';
import {
  normalisasiProvinsi,
  normalisasiKabkota,
  aliasKabkota,
  kunciWilayah,
  namaProvinsiTampil,
  namaKabkotaTampil,
  varianProvinsi,
  varianKabkota,
  jenisKabkota,
} from '../src/wilayah';

/**
 * Normalisasi wilayah — data impor `pssp_v2` memakai awalan, data seed
 * memakai nama polos. Modul ini menyatukan keduanya supaya role
 * `provinsi` untuk Papua melihat SELURUH baris wilayahnya (bukan 4 dari
 * 547) dan supaya label agregat tak terpecah jadi beberapa label.
 */
describe('normalisasiProvinsi', () => {
  it('buang awalan "Provinsi "', () => {
    expect(normalisasiProvinsi('Provinsi Papua')).toBe('Papua');
    expect(normalisasiProvinsi('Papua')).toBe('Papua');
    expect(normalisasiProvinsi('  Provinsi   Papua   Tengah ')).toBe('Papua Tengah');
  });

  it('ragam huruf kecil diperbaiki, huruf kapital campuran dipertahankan', () => {
    expect(normalisasiProvinsi('jayapura')).toBe('Jayapura');
    expect(normalisasiProvinsi('DKI Jakarta')).toBe('DKI Jakarta');
  });

  it('nilai kosong menghasilkan string kosong', () => {
    expect(normalisasiProvinsi(null)).toBe('');
    expect(normalisasiProvinsi(undefined)).toBe('');
    expect(normalisasiProvinsi('   ')).toBe('');
  });
});

describe('normalisasiKabkota & aliasKabkota', () => {
  it('buang awalan "Kabupaten "/"Kota "', () => {
    expect(normalisasiKabkota('Kabupaten Yalimo')).toBe('Yalimo');
    expect(normalisasiKabkota('Kota Jayapura')).toBe('Jayapura');
  });

  it('alias ejaan yang terbukti sama wilayah', () => {
    expect(aliasKabkota('Kabupaten Kep Yapen')).toBe('Kepulauan Yapen');
    expect(aliasKabkota('Kabupaten Kepulauan Yapen')).toBe('Kepulauan Yapen');
    expect(aliasKabkota('Kabupaten Peg Bintang')).toBe('Pegunungan Bintang');
  });

  it('Deiyai dan Dogiyai TIDAK digabung (wilayah berbeda)', () => {
    expect(aliasKabkota('Kabupaten Deiyai')).toBe('Deiyai');
    expect(aliasKabkota('Kabupaten Dogiyai')).toBe('Dogiyai');
  });

  it('Kabupaten Jayapura dan Kota Jayapura TIDAK digabung', () => {
    expect(namaKabkotaTampil('Kabupaten Jayapura')).toBe('Kabupaten Jayapura');
    expect(namaKabkotaTampil('Kota Jayapura')).toBe('Kota Jayapura');
  });
});

describe('jenisKabkota & kunciWilayah', () => {
  it('deteksi jenis wilayah dari awalan', () => {
    expect(jenisKabkota('Kabupaten Yalimo')).toBe('kabupaten');
    expect(jenisKabkota('Kota Jayapura')).toBe('kota');
    expect(jenisKabkota('Jayapura')).toBe('polos');
  });

  it('kunci perbandingan lowercase tanpa awalan', () => {
    expect(kunciWilayah('Kabupaten Yalimo')).toBe('yalimo');
    expect(kunciWilayah('Kota Yalimo')).toBe('yalimo');
  });
});

describe('varianProvinsi', () => {
  it('nama polos mendapat dua ejaan (polos + prefiks)', () => {
    expect(varianProvinsi('Papua')).toEqual(['Papua', 'Provinsi Papua']);
  });

  it('nama berprefiks tak mendapat prefiks ganda', () => {
    expect(varianProvinsi('Provinsi Papua')).toEqual(['Papua', 'Provinsi Papua']);
  });

  it('nilai kosong tidak menghasilkan varian', () => {
    expect(varianProvinsi('')).toEqual([]);
  });
});

describe('varianKabkota', () => {
  it('kabupaten dengan ejaan singkatan ikut digabung', () => {
    expect(varianKabkota('Kabupaten Kepulauan Yapen')).toContain('Kabupaten Kep Yapen');
    expect(varianKabkota('Kabupaten Pegunungan Bintang')).toContain(
      'Kabupaten Peg Bintang',
    );
  });

  it('Kota Jayapura tak pernah digabung dengan Kabupaten Jayapura', () => {
    expect(varianKabkota('Kota Jayapura')).toEqual(['Kota Jayapura']);
    expect(varianKabkota('Kabupaten Jayapura')).toEqual(['Kabupaten Jayapura']);
  });

  it('nilai polos "Jayapura" dipetakan ke regency (bukan kota)', () => {
    // Nilai polos sendiri tetap dipertahankan — baris seed memakai bentuk
    // polos, jadi menghilangkannya membuat baris seed hilang dari scope.
    expect(varianKabkota('Jayapura')).toEqual(['Jayapura', 'Kabupaten Jayapura']);
    // "Kota Jayapura" tetap tak ikut — dua jenis wilayah berbeda.
    expect(varianKabkota('Jayapura')).not.toContain('Kota Jayapura');
  });
});

describe('namaProvinsiTampil & namaKabkotaTampil', () => {
  it('label UI tanpa awalan provinsi', () => {
    expect(namaProvinsiTampil('Provinsi Papua Pegunungan')).toBe('Papua Pegunungan');
  });

  it('label UI kabupaten mempertahankan jenis wilayah', () => {
    expect(namaKabkotaTampil('Kabupaten Kep Yapen')).toBe('Kabupaten Kepulauan Yapen');
    expect(namaKabkotaTampil('Jayapura')).toBe('Kabupaten Jayapura');
  });
});
