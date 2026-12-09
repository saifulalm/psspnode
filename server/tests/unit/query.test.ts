import { describe, it, expect } from 'vitest';
import { escapeLike, buildListQuery } from '../../src/repositories/query';
import { JENIS_KELAMIN } from '@pssp/shared';

/**
 * Kontrak query builder list:
 * - default pagination & order sesuai legacy,
 * - `orderby` di luar daftar yang diizinkan diabaikan (fallback default),
 * - wildcard `%` dan `_` pada term search diperlakukan sebagai literal.
 */
describe('buildListQuery', () => {
  const searchableColumns = ['nama', 'nik', 'email'] as const;

  it('menggunakan limit default 100 dan page default 1', () => {
    const result = buildListQuery({
      searchableColumns,
      allowedOrderColumns: ['id'],
      defaultOrder: { id: 'desc' },
    });

    expect(result.take).toBe(100);
    expect(result.skip).toBe(0);
  });

  it('menghitung skip dari page yang diminta', () => {
    const result = buildListQuery({
      searchableColumns,
      allowedOrderColumns: ['id'],
      defaultOrder: { id: 'desc' },
      page: 3,
      limit: 10,
    });

    expect(result.skip).toBe(20);
    expect(result.take).toBe(10);
  });

  it('membatasi limit maksimum 500', () => {
    const result = buildListQuery({
      searchableColumns,
      allowedOrderColumns: ['id'],
      defaultOrder: { id: 'desc' },
      limit: 100000,
    });

    expect(result.take).toBe(500);
  });

  it('mengabaikan orderby yang tidak ada di daftar kolom yang diizinkan', () => {
    const result = buildListQuery({
      searchableColumns,
      allowedOrderColumns: ['id', 'nama'],
      defaultOrder: { id: 'desc' },
      orderby: 'password',
      ordertype: 'asc',
    });

    expect(result.orderBy).toEqual({ id: 'desc' });
  });

  it('memakai orderby yang valid beserta arahnya', () => {
    const result = buildListQuery({
      searchableColumns,
      allowedOrderColumns: ['id', 'nama'],
      defaultOrder: { id: 'desc' },
      orderby: 'nama',
      ordertype: 'asc',
    });

    expect(result.orderBy).toEqual({ nama: 'asc' });
  });

  it('tanpa search tidak menghasilkan filter LIKE', () => {
    const result = buildListQuery({
      searchableColumns,
      allowedOrderColumns: ['id'],
      defaultOrder: { id: 'desc' },
    });

    expect(result.where).toEqual({});
  });

  it('search membangun OR antar kolom yang dapat dicari', () => {
    const result = buildListQuery({
      searchableColumns,
      allowedOrderColumns: ['id'],
      defaultOrder: { id: 'desc' },
      search: 'budi',
    });

    expect(result.where).toEqual({
      OR: [
        { nama: { contains: 'budi', mode: 'insensitive' } },
        { nik: { contains: 'budi', mode: 'insensitive' } },
        { email: { contains: 'budi', mode: 'insensitive' } },
      ],
    });
  });

  it('escapeLike menescape wildcard % dan _', () => {
    expect(escapeLike('100%')).toBe('100\\%');
    expect(escapeLike('a_b')).toBe('a\\_b');
    expect(escapeLike('100\\%')).toBe('100\\\\\\%');
    expect(escapeLike('budi')).toBe('budi');
  });

  it('search dengan % dan _ tetap memperlakukan karakter sebagai literal', () => {
    const result = buildListQuery({
      searchableColumns,
      allowedOrderColumns: ['id'],
      defaultOrder: { id: 'desc' },
      search: '100%',
    });

    expect(result.where).toEqual({
      OR: [
        { nama: { contains: '100\\%', mode: 'insensitive' } },
        { nik: { contains: '100\\%', mode: 'insensitive' } },
        { email: { contains: '100\\%', mode: 'insensitive' } },
      ],
    });
  });

  /**
   * MySQL legacy memakai collation `utf8_general_ci` — perbandingan teks
   * bersifat case-insensitive. PostgreSQL default-nya case-SENSITIVE, jadi
   * filter varchar harus eksplisit `mode: 'insensitive'` supaya paritas.
   */
  it('filter varchar memakai mode insensitive (paritas MySQL case-insensitive)', () => {
    const result = buildListQuery({
      searchableColumns,
      allowedOrderColumns: ['id'],
      defaultOrder: { id: 'desc' },
      filters: { provinsi: 'papua' },
    });

    expect(result.where).toEqual({
      provinsi: { equals: 'papua', mode: 'insensitive' },
    });
  });

  /**
   * Filter enum harus menerima huruf besar/kecil (MySQL ENUM case-insensitive)
   * dan TETAP memakai nilai kanonik (`Pria`, bukan `pria`) — nilai enum
   * PostgreSQL bersifat case-sensitive.
   */
  it('filter enum menganonicalkan nilai case-insensitive ke nilai enum MySQL', () => {
    const hasil = buildListQuery({
      searchableColumns,
      allowedOrderColumns: ['id'],
      defaultOrder: { id: 'desc' },
      enumFilterFields: { jkelamin: JENIS_KELAMIN },
      filters: { jkelamin: 'pria' },
    });

    expect(hasil.where).toEqual({ jkelamin: { equals: 'Pria' } });
  });

  it('filter enum menolak nilai yang tidak ada di daftar enum', () => {
    const hasil = buildListQuery({
      searchableColumns,
      allowedOrderColumns: ['id'],
      defaultOrder: { id: 'desc' },
      enumFilterFields: { jkelamin: JENIS_KELAMIN },
      filters: { jkelamin: 'INVALID' },
    });

    // Nilai tak dikenal diabaikan — filter tidak boleh menggagalkan seluruh query.
    expect(hasil.where).toEqual({});
  });

  it('filter enum menerima huruf kapital dan menganonicalkannya', () => {
    const hasil = buildListQuery({
      searchableColumns,
      allowedOrderColumns: ['id'],
      defaultOrder: { id: 'desc' },
      enumFilterFields: { jkelamin: JENIS_KELAMIN },
      filters: { jkelamin: 'WANITA' },
    });

    expect(hasil.where).toEqual({ jkelamin: { equals: 'Wanita' } });
  });
});
