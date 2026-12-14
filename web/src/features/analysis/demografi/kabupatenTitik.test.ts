import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  cariTitikKabkota,
  petaTitikKabkota,
  radiusBubble,
  type TitikKabkota,
} from './kabupatenTitik';

/**
 * Kontrak resolver nama kabupaten/kota.
 *
 * Yang dijaga:
 * - "Kabupaten X" dan "Kota X" TIDAK boleh resolve ke titik yang sama
 *   (bubble melompat ke koordinat Salah),
 * - alias singkatan ("Kep Yapen" → "Kepulauan Yapen") tetap resolve,
 * - nama tanpa pasangan asset tak menghasilkan bubble (bukan koordinat asal),
 * - radius bubble grows proporsional terhadap nilai.
 */

// Asset asli repo — diuji terhadap data nyata, bukan fixture buatan.
const ASSET: TitikKabkota[] = JSON.parse(
  readFileSync(resolve(__dirname, '../../../../public/geo/kabupaten-titik.json'), 'utf8'),
).titik;

describe('cariTitikKabkota', () => {
  it('menemukan nama yang persis sama dengan asset', () => {
    const titik = cariTitikKabkota('Kota Jayapura', ASSET);
    expect(titik).not.toBeNull();
    expect(titik?.nama).toBe('Kota Jayapura');
  });

  it('membuang awalan Kabupaten untuk mencari titik', () => {
    const titik = cariTitikKabkota('Kabupaten Keerom', ASSET);
    expect(titik?.nama).toBe('Keerom');
  });

  it('TIDAK menggabungkan Kabupaten Jayapura dengan Kota Jayapura', () => {
    // Ini inti kontrak: dua wilayah berbeda, dua koordinat berbeda.
    const regency = cariTitikKabkota('Kabupaten Jayapura', ASSET);
    const kota = cariTitikKabkota('Kota Jayapura', ASSET);

    expect(regency).not.toBeNull();
    expect(kota).not.toBeNull();
    expect(regency?.nama).not.toBe(kota?.nama);
    expect(regency?.lon).not.toBe(kota?.lon);
  });

  it('menerapkan alias singkatan ke nama baku asset', () => {
    const titik = cariTitikKabkota('Kabupaten Kep Yapen', ASSET);
    expect(titik?.nama).toBe('Kepulauan Yapen');
  });

  it('menerapkan alias "Peg Bintang"', () => {
    const titik = cariTitikKabkota('Kabupaten Peg Bintang', ASSET);
    expect(titik?.nama).toBe('Pegunungan Bintang');
  });

  it('mengembalikan null untuk nama tanpa pasangan asset', () => {
    // "Kabupaten -" adalah nilai rusak di data — tak boleh dapat koordinat.
    expect(cariTitikKabkota('Kabupaten -', ASSET)).toBeNull();
    expect(cariTitikKabkota('Kabupaten Tidak Ada Sama Sekali', ASSET)).toBeNull();
  });

  it('mengembalikan null untuk nama kosong', () => {
    expect(cariTitikKabkota('', ASSET)).toBeNull();
    expect(cariTitikKabkota('   ', ASSET)).toBeNull();
  });

  it('menemukan seluruh nama kab/kota yang ada di asset', () => {
    // Sanity: aset harus punya(memuat) nama yang foreseeable.
    const samples = [
      'Kabupaten Jayawijaya',
      'Kabupaten Mimika',
      'Kabupaten Tolikara',
      'Kota Sorong',
      'Kabupaten Mamberamo Tengah',
    ];
    for (const nama of samples) {
      expect(cariTitikKabkota(nama, ASSET), nama).not.toBeNull();
    }
  });
});

describe('petaTitikKabkota', () => {
  it('hanya memuat nama yang punya pasangan asset', () => {
    const peta = petaTitikKabkota(
      ['Kabupaten Jayapura', 'Kota Jayapura', 'Kabupaten Tidak Ada'],
      ASSET,
    );
    expect(peta.size).toBe(2);
    expect(peta.has('Kabupaten Tidak Ada')).toBe(false);
  });
});

describe('radiusBubble', () => {
  it('memberi radius minimum pada nilai 0', () => {
    expect(radiusBubble(0, 100)).toBe(3);
  });

  it('memberi radius maksimum pada nilai tertinggi', () => {
    expect(radiusBubble(100, 100)).toBe(22);
  });

  it('grows monotonic saat nilai naik', () => {
    const kecil = radiusBubble(10, 100);
    const besar = radiusBubble(50, 100);
    expect(besar).toBeGreaterThan(kecil);
  });

  it('grows dengan akar nilai supaya AREA bulatan proporsional', () => {
    // Radius harus ~ akar dari rasio, bukan linier.
    const harapan = 3 + Math.sqrt(0.25) * (22 - 3);
    expect(radiusBubble(25, 100)).toBeCloseTo(harapan, 5);
  });

  it('aman saat maksimum 0 (tak ada data)', () => {
    expect(radiusBubble(5, 0)).toBe(3);
  });
});
