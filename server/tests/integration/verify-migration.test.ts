import { describe, it, expect } from 'vitest';
import {
  detectSourceType,
  diffCounts,
  findOrphans,
  planImportOrder,
  summarizeSource,
  type SeedPayload,
} from '../../src/services/migration.service';

/**
 * Kontrak pipeline migrasi:
 * - sumber dideteksi otomatis (seed JSON / mysqldump / dump SQL),
 * - urutan import mengikuti dependensi FK,
 * - verifikasi membandingkan jumlah baris sumber vs tujuan,
 * - selisih jumlah baris dan FK orphan dilaporkan sebagai temuan.
 */

/** Payload seed contoh: dua tabel sederhana. */
const SEED: SeedPayload = {
  tables: {
    siswa: [
      { id: 1, nama: 'Budi', provinsi: 'Jawa Barat' },
      { id: 2, nama: 'Siti', provinsi: 'Maluku' },
    ],
    beasiswa: [{ id: 1, siswa_id: 1, status_siswa: 'Aktif' }],
  },
};

describe('detectSourceType', () => {
  it('mengenali seed JSON', () => {
    expect(detectSourceType('data/seed.json')).toBe('seed-json');
  });

  it('mengenali file mysqldump', () => {
    expect(detectSourceType('dump.sql')).toBe('mysqldump');
  });

  it('mengenali file SQL umum sebagai mysqldump', () => {
    expect(detectSourceType('backup.sql.gz')).toBe('mysqldump');
  });

  it('menolak tipe sumber yang tidak dikenal', () => {
    expect(() => detectSourceType('data.bin')).toThrow(/tidak dikenali/i);
  });
});

describe('summarizeSource', () => {
  it('menghitung jumlah baris per tabel', () => {
    const ringkasan = summarizeSource(SEED);
    expect(ringkasan.siswa).toBe(2);
    expect(ringkasan.beasiswa).toBe(1);
  });

  it('menolak payload seed yang tidak punya key tables', () => {
    expect(() => summarizeSource({} as SeedPayload)).toThrow(/tables/i);
  });
});

describe('planImportOrder', () => {
  it('menaruh tabel induk sebelum tabel anak', () => {
    const urutan = planImportOrder(
      Object.keys(SEED.tables),
      [
        { child: 'beasiswa', parent: 'siswa', childColumn: 'siswa_id', parentColumn: 'id' },
      ],
    );

    expect(urutan.indexOf('siswa')).toBeLessThan(urutan.indexOf('beasiswa'));
  });

  it('menjaga semua tabel tercakup', () => {
    const urutan = planImportOrder(['a', 'b', 'c'], []);
    expect([...urutan].sort()).toEqual(['a', 'b', 'c']);
  });

  it('melempar error bila ada siklus dependensi', () => {
    expect(() =>
      planImportOrder(
        ['a', 'b'],
        [
          { child: 'a', parent: 'b', childColumn: 'b_id', parentColumn: 'id' },
          { child: 'b', parent: 'a', childColumn: 'a_id', parentColumn: 'id' },
        ],
      ),
    ).toThrow(/siklus|cycle/i);
  });
});

describe('diffCounts', () => {
  it('lolos bila jumlah baris sumber dan tujuan sama', () => {
    const hasil = diffCounts({ siswa: 2, beasiswa: 1 }, { siswa: 2, beasiswa: 1 });
    expect(hasil.ok).toBe(true);
    expect(hasil.differences).toHaveLength(0);
  });

  it('mendeteksi selisih jumlah baris', () => {
    const hasil = diffCounts({ siswa: 2, beasiswa: 1 }, { siswa: 2, beasiswa: 0 });

    expect(hasil.ok).toBe(false);
    expect(hasil.differences).toHaveLength(1);
    expect(hasil.differences[0].table).toBe('beasiswa');
    expect(hasil.differences[0].source).toBe(1);
    expect(hasil.differences[0].target).toBe(0);
  });

  it('mendeteksi tabel yang hanya ada di sumber', () => {
    const hasil = diffCounts({ siswa: 2, extra: 5 }, { siswa: 2 });
    expect(hasil.ok).toBe(false);
    expect(hasil.differences.some((d) => d.table === 'extra')).toBe(true);
  });
});

describe('findOrphans', () => {
  it('menemukan baris anak yang induknya tidak ada', () => {
    const hasil = findOrphans(
      [
        { child: 'beasiswa', parent: 'siswa', childColumn: 'siswa_id', parentColumn: 'id' },
      ],
      {
        siswa: [{ id: 1 }],
        beasiswa: [{ id: 1, siswa_id: 1 }, { id: 2, siswa_id: 99 }],
      },
    );

    expect(hasil).toHaveLength(1);
    expect(hasil[0].child).toBe('beasiswa');
    expect(hasil[0].childId).toBe(2);
    expect(hasil[0].missingParentId).toBe(99);
  });

  it('tidak menemukan orphan bila semua induk ada', () => {
    const hasil = findOrphans(
      [
        { child: 'beasiswa', parent: 'siswa', childColumn: 'siswa_id', parentColumn: 'id' },
      ],
      {
        siswa: [{ id: 1 }],
        beasiswa: [{ id: 1, siswa_id: 1 }],
      },
    );

    expect(hasil).toHaveLength(0);
  });

  it('mengabaikan baris anak dengan FK kosong', () => {
    const hasil = findOrphans(
      [
        { child: 'beasiswa', parent: 'siswa', childColumn: 'siswa_id', parentColumn: 'id' },
      ],
      {
        siswa: [{ id: 1 }],
        beasiswa: [{ id: 1, siswa_id: null }],
      },
    );

    expect(hasil).toHaveLength(0);
  });
});
