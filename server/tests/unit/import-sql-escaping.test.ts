import { describe, it, expect } from 'vitest';
import { buildInsert } from '../../scripts/import-to-postgres.mjs';

/**
 * Kontrak keamanan statement SQL hasil import.
 *
 * `buildInsert` memakai `$executeRawUnsafe` (wajib, karena nama kolom quirky
 * legacy seperti `profielephoto` harus dipertahankan persis). Karena itu
 * SETIAP identifier (nama tabel & nama kolom) wajib di-escape sendiri.
 *
 * Nilai (value) sudah aman karena di-kutip dan single quote di-double.
 */
/**
 * Buang seluruh identifier SQL yang ter-kuote dengan benar dari statement.
 *
 * Identifier PostgreSQL: `"..."`, dengan kutip di dalam ditulis `""`.
 * Regex ini hanya cocok bila kutip sudah ter-pairing — kalau escaping salah,
 * identifier tidak akan terhapus dan sisipan akan terlihat di sisa statement.
 */
function stripQuotedIdentifiers(sql: string): string {
  return sql.replace(/"(?:[^"]|"")*"/g, 'IDENTIFIER');
}

describe('buildInsert — escaping identifier', () => {
  it('meng-escape nama kolom berisi tanda kutip ganda', () => {
    const sql = buildInsert('siswa', { 'evil") VALUES (1,2,3); --': 'x' });

    // Nama kolom harus menjadi identifier utuh, bukan menutup kutip.
    expect(sql).toContain('"evil"") VALUES (1,2,3); --"');
    // Setelah identifier dibuang, tidak boleh ada sisa penyisipan SQL.
    expect(stripQuotedIdentifiers(sql)).not.toMatch(/[;]|--/);
  });

  it('meng-escape nama tabel berisi tanda kutip ganda', () => {
    const sql = buildInsert('siswa"; DROP TABLE users; --', { nama: 'x' });

    expect(sql).toContain('"siswa""; DROP TABLE users; --"');
    expect(stripQuotedIdentifiers(sql)).not.toMatch(/[;]|--/);
  });

  it('menolak nama kolom/tabel yang memuat null byte', () => {
    expect(() => buildInsert('siswa\u0000x', { nama: 'a' })).toThrow(/nama tabel/i);
    expect(() => buildInsert('siswa', { 'na\u0000ma': 'a' })).toThrow(/nama kolom/i);
  });

  it('nilai string tetap di-kutip dengan single quote di-double', () => {
    const sql = buildInsert('siswa', { nama: "O'Brien" });

    expect(sql).toContain("'O''Brien'");
  });

  it('nilai null ditulis sebagai NULL, bukan string "null"', () => {
    const sql = buildInsert('siswa', { nama: null });

    expect(sql).toContain('VALUES (NULL)');
  });

  it('nilai angka dan boolean ditulis tanpa kutip', () => {
    const sql = buildInsert('siswa', { id: 7, aktif: true });

    expect(sql).toContain('VALUES (7, TRUE)');
  });
});
