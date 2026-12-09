import { describe, it, expect } from 'vitest';
import { Prisma } from '@prisma/client';
import { decimalToNumber, isDecimalPayload } from '../../src/lib/decimal';

/**
 * Kontrak konversi Decimal Prisma.
 *
 * Helper ini dipakai dua tempat: response API (`lib/serialize.ts`) dan
 * penulisan audit (`services/audit.service.ts`, kolom JSONB `audit_log`).
 * Kalau Decimal tak jadi number, sisi web membaca `NaN` dan mutasi gagal
 * HTTP 500 karena JSONB menolak objek `{s,e,d}`.
 */
describe('lib/decimal — konversi Prisma.Decimal', () => {
  it('mengenali objek Decimal Prisma', () => {
    expect(isDecimalPayload(new Prisma.Decimal(3.5))).toBe(true);
  });

  it('tidak mengenali nilai biasa sebagai Decimal', () => {
    expect(isDecimalPayload(3.5)).toBe(false);
    expect(isDecimalPayload('3.5')).toBe(false);
    expect(isDecimalPayload(null)).toBe(false);
    expect(isDecimalPayload(undefined)).toBe(false);
    expect(isDecimalPayload([1, 2, 3])).toBe(false);
    // Objek `{s,e,d}` memang bentuk Decimal (mis. setelah JSON.parse) —
    // objek itu WAJIB dikenali agar fallback bisa mengonversinya.
    expect(isDecimalPayload({ s: 1, e: 0, d: [3] })).toBe(true);
  });

  it('mengubah Decimal menjadi number yang tepat', () => {
    const kasus: [number, number][] = [
      [3, 3],
      [3.5, 3.5],
      [2.5, 2.5],
      [0.75, 0.75],
      [0.1, 0.1],
      [12000000, 12000000],
      [12345678.9, 12345678.9],
      [-2.25, -2.25],
    ];

    for (const [masuk, harapan] of kasus) {
      const hasil = decimalToNumber(new Prisma.Decimal(masuk));
      expect(hasil).toBeCloseTo(harapan, 6);
    }
  });

  it('fallback objek Decimal tanpa method tetap benar', () => {
    // Objek Decimal yang sudah kehilangan method (setelah JSON.parse).
    expect(decimalToNumber({ s: 1, e: 0, d: [3, 5000000] })).toBeCloseTo(3.5, 6);
    expect(decimalToNumber({ s: 1, e: -1, d: [7500000] })).toBeCloseTo(0.75, 6);
    expect(decimalToNumber({ s: 1, e: 7, d: [1, 2000000] })).toBeCloseTo(12000000, 6);
    expect(decimalToNumber({ s: -1, e: 0, d: [2, 2500000] })).toBeCloseTo(-2.25, 6);
  });

  it('hasilnya bisa di-JSON.stringify tanpa objek Decimal', () => {
    const teks = JSON.stringify({ ipk: decimalToNumber(new Prisma.Decimal(3.5)) });
    expect(teks).toBe('{"ipk":3.5}');
  });
});
