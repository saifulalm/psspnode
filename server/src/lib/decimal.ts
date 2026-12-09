/**
 * Konversi nilai Prisma Decimal menjadi number.
 *
 * Prisma memakai `Decimal` untuk kolom numerik presisi (`ipk`, `biaya_*`,
 * `realisasi_*`). Bentuk internalnya `{s, e, d}` — BUKAN angka biasa:
 *
 * - `s` = tanda (−1 / 1),
 * - `e` = eksponen desimal,
 * - `d` = digit-digit significand **dikelompokkan per desimal**
 *   (contoh `3.5` → `d = [3, 5000000]`, `0.75` → `d = [7500000]`).
 *
 * Karena `d` bukan daftar digit per satuan, digit tidak boleh dijahit
 * langsung untuk membentuk angka.
 *
 * Modul ini dipakai dua tempat yang butuh JSON-safe:
 * - `lib/serialize.ts` — response API,
 * - `services/audit.service.ts` — kolom JSONB `audit_log`.
 *
 * Tanpa konversi ini, `JSON.stringify` menghasilkan objek `{s,e,d}` yang
 * ditolak PostgreSQL untuk kolom JSONB → mutasi gagal HTTP 500, dan sisi
 * web membaca `NaN` untuk kolom numerik.
 */

/** Bentuk internal `Prisma.Decimal` — `{s, e, d}`. */
export interface DecimalPayload {
  /** Tanda (−1 / 1). */
  s: number;
  /** Eksponen desimal. */
  e: number;
  /** Digit-digit significand, dikelompokkan per desimal. */
  d: number[];
  /** Konversi resmi Decimal ke number (bila objek masih utuh). */
  toNumber?: () => number;
}

/**
 * Deteksi nilai Decimal Prisma.
 *
 * Bentuk tiga kunci numerik `s`, `e`, `d` ini TIDAK muncul pada nilai JSON
 * biasa, jadi pemeriksaan ini aman.
 *
 * @param value Nilai yang diperiksa.
 */
export function isDecimalPayload(value: unknown): value is DecimalPayload {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.s === 'number' &&
    typeof candidate.e === 'number' &&
    Array.isArray(candidate.d) &&
    candidate.d.every((digit) => typeof digit === 'number')
  );
}

/**
 * Ubah `Prisma.Decimal` menjadi angka desimal biasa.
 *
 * Jalur utama memakai `toNumber()` resmi Decimal. Bila objeknya sudah
 * kehilangan method (mis. setelah melewati `JSON.parse`), dipakai
 * fallback: `d` digabung menjadi string digit, lalu titik desimal
 * disisipkan pada posisi `e + 1`.
 *
 * @param payload Bentuk internal Decimal.
 */
export function decimalToNumber(payload: DecimalPayload): number {
  if (typeof payload.toNumber === 'function') {
    const angka = payload.toNumber();
    if (!Number.isNaN(angka)) {
      return angka;
    }
  }

  const digit = payload.d.join('');
  const posisi = payload.e + 1;
  let teks: string;
  if (posisi <= 0) {
    teks = `0.${'0'.repeat(-posisi)}${digit}`;
  } else if (posisi >= digit.length) {
    teks = `${digit}${'0'.repeat(posisi - digit.length)}`;
  } else {
    teks = `${digit.slice(0, posisi)}.${digit.slice(posisi)}`;
  }

  const angka = Number(teks);
  return payload.s < 0 ? -angka : angka;
}
