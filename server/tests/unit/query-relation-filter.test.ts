import { describe, it, expect } from 'vitest';
import { buildListQuery } from '../../src/repositories/query';

/**
 * Kontrak filter per-field yang diterapkan ke KOLOM RELASI.
 *
 *ibeasiswa.provinsi` adalah kolom **snapshot** yang diisi dari input klien —
 * bisa stale/kosong setelah siswa dipindah wilayah. Row-scope legacy
 * (dan agregasi dashboard `perProvinsi`) memakai RELASI `siswa.provinsi`.
 *
 * Supaya globe, KPI, dan drill-down konsisten, filter `provinsi` pada
 * tabel beasiswa harus memakai relasi yang sama — bukan kolom stale.
 */
describe('buildListQuery — filter via relasi', () => {
  /** Opsi dasar: filter per-field biasa. */
  const DASAR = {
    searchableColumns: ['nama_siswa'],
    allowedOrderColumns: ['nama_siswa'],
    defaultOrder: { nama_siswa: 'asc' } as Record<string, 'asc' | 'desc'>,
  };

  it('memfilter provinsi lewat relasi siswa bila relationFilters diisi', () => {
    const hasil = buildListQuery({
      ...DASAR,
      filters: { provinsi: 'Papua' },
      relationFilters: { provinsi: { relation: 'siswa', column: 'provinsi' } },
    });

    const where = hasil.where as Record<string, unknown>;
    const serialized = JSON.stringify(where);

    // Filter WAJIB berada di dalam objek relasi `siswa`.
    expect(serialized).toContain('"siswa"');
    expect(where).toHaveProperty('siswa');
    const relasi = (where.siswa as Record<string, unknown>) as Record<string, unknown>;
    expect(relasi.provinsi).toEqual({ equals: 'Papua', mode: 'insensitive' });

    // Kolom stale `beasiswa.provinsi` tak boleh jadi dasar filter —
    // artinya `where.provinsi` (level teratas) harus kosong.
    expect(where.provinsi).toBeUndefined();
  });

  it('tanpa relationFilters, filter memakai kolom tabel (perilaku lama)', () => {
    const hasil = buildListQuery({
      ...DASAR,
      filters: { provinsi: 'Papua' },
    });

    const serialized = JSON.stringify(hasil.where);
    expect(serialized).toContain('"provinsi":{"equals":"Papua","mode":"insensitive"}');
    expect(serialized).not.toContain('siswa');
  });

  it('filter relasi tetap case-insensitive seperti filter kolom', () => {
    const hasil = buildListQuery({
      ...DASAR,
      filters: { provinsi: 'papua' },
      relationFilters: { provinsi: { relation: 'siswa', column: 'provinsi' } },
    });

    const serialized = JSON.stringify(hasil.where);
    expect(serialized.toLowerCase()).toContain('papua');
    expect(serialized).toContain('insensitive');
  });

  it('filter relasi yang nilainya kosong diabaikan', () => {
    const hasil = buildListQuery({
      ...DASAR,
      filters: { provinsi: '' },
      relationFilters: { provinsi: { relation: 'siswa', column: 'provinsi' } },
    });

    expect(hasil.where).toEqual({});
  });
});
