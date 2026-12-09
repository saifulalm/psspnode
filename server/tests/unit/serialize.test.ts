import { describe, it, expect } from 'vitest';
import { Prisma } from '@prisma/client';
import { serialize } from '../../src/lib/serialize';

/**
 * Kontrak serialisasi response API.
 *
 * Prisma memakai `Decimal` untuk kolom numerik presisi (IPK, biaya). Objek
 * Decimal hasil query Prisma adalah instance `Prisma.Decimal` — bentuk
 * internal `{s, e, d}` yang TIDAK bisa di-`JSON.stringify` menjadi angka.
 * Tanpa penanganan khusus, sisi web menampilkan `NaN` untuk kolom IPK.
 *
 * Test ini memakai `Prisma.Decimal` sungguhan (bukan tiruan) supaya
 * bentuk datanya pasti sama dengan yang dipakai di produksi.
 */
describe('serialize — kolom Decimal Prisma', () => {
  it('mengubah Decimal menjadi number', () => {
    const hasil = serialize({ ipk: new Prisma.Decimal(3.5) }) as { ipk: unknown };

    expect(typeof hasil.ipk).toBe('number');
    expect(hasil.ipk).toBe(3.5);
  });

  it('mempertahankan presisi untuk nilai desimal', () => {
    const hasil = serialize({ ipk: new Prisma.Decimal(2.5) }) as { ipk: unknown };
    expect(hasil.ipk).toBe(2.5);
  });

  it('mengubah nilai besar (biaya pendidikan) dengan benar', () => {
    const hasil = serialize({ biaya: new Prisma.Decimal(12000000) }) as { biaya: unknown };
    expect(hasil.biaya).toBe(12000000);
  });

  it('menyentions Decimal di dalam array dan objek bersarang', () => {
    const hasil = serialize({
      rows: [{ ipk: new Prisma.Decimal(3.5) }],
    }) as { rows: { ipk: unknown }[] };

    expect(hasil.rows[0].ipk).toBe(3.5);
  });

  it('tidak mengubah angka biasa, string, null, dan boolean', () => {
    expect(serialize(3.5)).toBe(3.5);
    expect(serialize('S1')).toBe('S1');
    expect(serialize(null)).toBeNull();
    expect(serialize(true)).toBe(true);
  });

  it('BigInt tetap menjadi number', () => {
    expect(serialize(1739n)).toBe(1739);
  });

  it('Decimal negatif mempertahankan tanda', () => {
    const hasil = serialize({ nilai: new Prisma.Decimal(-2.25) }) as { nilai: unknown };
    expect(hasil.nilai).toBe(-2.25);
  });
});
