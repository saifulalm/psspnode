/**
 * Serialisasi nilai database untuk response JSON.
 *
 * Prisma memakai `BigInt` untuk kolom `bigint` (PK legacy) dan `Decimal`
 * untuk kolom numerik presisi (IPK, biaya pendidikan). Keduanya tidak bisa
 * di-`JSON.stringify` apa adanya:
 *
 * - `BigInt` melempar `TypeError` saat di-stringify.
 * - `Decimal` menghasilkan objek `{s, e, d}` (bentuk internal Prisma),
 *   sehingga sisi web membaca `NaN` untuk kolom IPK.
 *
 * Keduanya dinormalisasi di sini, pada satu titik, supaya seluruh endpoint
 * konsisten.
 *
 * Konversi Decimal memakai helper bersama `lib/decimal.ts` — helper yang
 * sama dipakai `services/audit.service.ts` (kolom JSONB `audit_log`),
 * karena keduanya butuh JSON-safe untuk nilai yang sama.
 */

import { decimalToNumber, isDecimalPayload } from './decimal';

/**
 * Serialisasi nilai database untuk response JSON.
 *
 * @param value Nilai dari Prisma (BigInt / Decimal / Date / objek biasa).
 */
export function serialize<T>(value: T): unknown {
  if (typeof value === 'bigint') {
    return Number(value);
  }

  if (isDecimalPayload(value)) {
    return decimalToNumber(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => serialize(item));
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      result[key] = serialize(item);
    }
    return result;
  }

  return value;
}
