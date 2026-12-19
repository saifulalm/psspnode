import { describe, it, expect } from 'vitest';
import {
  AGREGAT_EN,
  AGREGAT_ID,
  cariFieldSkema,
  cocokCariField,
  FIELD_BARIS,
  formatAngka,
  jumlahZona,
  kelompokField,
  kunciFilter,
  kunciSemuaFilter,
  labelField,
  labelFieldRelasi,
  labelMetrik,
  operatorTersedia,
  tambahKeZona,
  zonaDizinkan,
  zonaFieldTerpakai,
  type FieldReport,
  type SkemaDataset,
} from './reportData';

/**
 * Uji helper Report Center (R26 → R29).
 *
 * Fokus: label bilingual jatuh ke `label`/`labelEn` bila kunci i18n tak
 * terdaftar, format angka mengikuti bahasa aktif, dan helper panel field
 * (cari, kelompok, zona) bekerja untuk drag/klik/keyboard.
 */

/** Field dimensi native. */
const F_PROVINSI: FieldReport = {
  field: 'provinsi',
  alamat: 'provinsi',
  sumber: 'beasiswa',
  sumberLabel: 'Beasiswa',
  sumberLabelEn: 'Scholarship',
  sisi: 'native',
  kolom: 'provinsi',
  klasifikasi: 'dimensi',
  tipe: 'teks',
  label: 'Provinsi',
  labelEn: 'Province',
  kunci: 'laporan.field.provinsi',
  agregat: [],
};

/** Field metrik native. */
const F_IPK: FieldReport = {
  field: 'ipk',
  alamat: 'ipk',
  sumber: 'beasiswa',
  sumberLabel: 'Beasiswa',
  sumberLabelEn: 'Scholarship',
  sisi: 'native',
  kolom: 'ipk',
  klasifikasi: 'metrik',
  tipe: 'angka',
  label: 'IPK',
  labelEn: 'GPA',
  agregat: ['sum', 'avg'],
};

/** Field dimensi dari relasi (tabel siswa). */
const F_SISWA_PROVINSI: FieldReport = {
  field: 'provinsi',
  alamat: 'siswa.provinsi',
  sumber: 'beasiswa',
  sumberLabel: 'Beasiswa',
  sumberLabelEn: 'Scholarship',
  sisi: 'naik',
  kolom: 'provinsi',
  klasifikasi: 'dimensi',
  tipe: 'teks',
  label: 'Provinsi',
  labelEn: 'Province',
  agregat: [],
};

/** Field yang hanya boleh jadi filter (tak masuk daftar manual). */
const F_ID: FieldReport = {
  field: 'id',
  alamat: 'id',
  sumber: 'beasiswa',
  sumberLabel: 'Beasiswa',
  sumberLabelEn: 'Scholarship',
  sisi: 'native',
  kolom: 'id',
  klasifikasi: 'filter',
  tipe: 'angka',
  label: 'Id',
  labelEn: 'Id',
  agregat: [],
};

/** Skema minimal untuk uji. */
const SKEMA: SkemaDataset = {
  kunci: 'beasiswa',
  label: 'Beasiswa',
  labelEn: 'Scholarship',
  scope: 'relasi',
  basis: 'baris',
  dimensi: [F_PROVINSI, F_SISWA_PROVINSI],
  metrik: [F_IPK],
  filter: [F_PROVINSI, F_IPK, F_SISWA_PROVINSI, F_ID],
  geografi: ['provinsi'],
};

describe('Helper data Report Center', () => {
  it('grafik ringkasan memakai agregat server, melewati data kosong, dan mempertahankan nol', async () => {
    const modul = await import('./reportData');
    expect(modul.dataRingkasanGrafik([
      { nilai: ['Papua'], sel: [[null, 12]], metrik: [7] },
      { nilai: ['Maluku'], sel: [[null, null]], metrik: [null] },
      { nilai: ['Aceh'], sel: [[0, null]], metrik: [0] },
    ])).toEqual([{ label: 'Papua', nilai: 7 }, { label: 'Aceh', nilai: 0 }]);
  });
  it('kunci filter stabil & membedakan nilai berbeda', () => {
    expect(kunciFilter({ field: 'negara', op: 'eq', value: 'A' })).toBe(
      'negara:eq:A',
    );
    expect(
      kunciFilter({ field: 'negara', op: 'in', value: ['A', 'B'] }),
    ).toBe('negara:in:A|B');
    expect(kunciSemuaFilter([{ field: 'a', op: 'eq', value: 1 }])).toBe('a:eq:1');
  });

  it('label field memakai kunci i18n bila terjemahan tersedia', () => {
    expect(
      labelField(F_PROVINSI, 'id', (kunci) =>
        kunci === 'laporan.field.provinsi' ? 'Wilayah' : kunci,
      ),
    ).toBe('Wilayah');
  });

  it('label field jatuh ke label/labelEn bila kunci tak terdaftar', () => {
    const field = { ...F_IPK, kunci: 'tidak.ada.kunci' };
    expect(labelField(field, 'id', (kunci) => kunci)).toBe('IPK');
    expect(labelField(field, 'en', (kunci) => kunci)).toBe('GPA');
  });

  it('label metrik menggabungkan label field & agregasi', () => {
    const metrik = {
      field: 'ipk',
      label: 'IPK',
      labelEn: 'GPA',
      agregat: 'avg' as const,
      satuan: '',
    };
    expect(labelMetrik(metrik, 'id')).toBe('IPK · rata-rata');
    expect(labelMetrik(metrik, 'en')).toBe('GPA · average');
    expect(AGREGAT_ID.sum).toBe('total');
    expect(AGREGAT_EN.distinct).toBe('distinct count');
  });

  it('format angka mengikuti bahasa & null jadi tanda hubung', () => {
    expect(formatAngka(1702, 'id')).toBe('1.702');
    expect(formatAngka(1702, 'en')).toBe('1,702');
    expect(formatAngka(3.62, 'id', 2)).toBe('3,62');
    expect(formatAngka(null, 'id')).toBe('—');
  });

  it('operator filter sesuai tipe field', () => {
    expect(operatorTersedia(F_IPK)).toContain('between');
    expect(operatorTersedia(F_IPK)).not.toContain('contains');
  });

  it('label field relasi menambahkan nama tabel sumber', () => {
    expect(labelFieldRelasi(F_SISWA_PROVINSI, 'id')).toBe('Provinsi · Beasiswa');
    expect(labelFieldRelasi(F_SISWA_PROVINSI, 'en')).toBe('Province · Scholarship');
    expect(labelFieldRelasi(F_PROVINSI, 'id')).toBe('Provinsi');
  });

  // ── R29: panel field (cari, kelompok, zona) ──────────────────────────────

  it('pencarian field cocok pada label, nama, alamat, dan tabel asal', () => {
    expect(cocokCariField(F_PROVINSI, 'prov')).toBe(true);
    expect(cocokCariField(F_PROVINSI, 'Province')).toBe(true);
    expect(cocokCariField(F_PROVINSI, 'beasiswa')).toBe(true);
    expect(cocokCariField(F_PROVINSI, '')).toBe(true);
    expect(cocokCariField(F_PROVINSI, '  ')).toBe(true);
    expect(cocokCariField(F_PROVINSI, 'ipk')).toBe(false);
  });

  it('cariFieldSkema menemukan field lewat alamat relasi', () => {
    expect(cariFieldSkema(SKEMA, 'siswa.provinsi')?.field).toBe('provinsi');
    expect(cariFieldSkema(SKEMA, 'tidak.ada')).toBeUndefined();
    expect(cariFieldSkema(null, 'provinsi')).toBeUndefined();
  });

  it('zona yang menerima field mengikuti klasifikasi', () => {
    expect(zonaDizinkan(F_PROVINSI)).toEqual(['baris', 'kolom', 'filter']);
    expect(zonaDizinkan(F_IPK)).toEqual(['nilai', 'filter']);
    expect(zonaDizinkan(F_ID)).toEqual(['filter']);
  });

  it('zonaFieldTerpakai melaporkan zona aktif tiap field', () => {
    const konfig = {
      dimensi: ['provinsi'],
      kolom: ['siswa.provinsi'],
      metrik: [{ field: 'ipk', agregat: 'avg' as const }],
      filter: [{ field: 'id', op: 'gte' as const, value: 1 }],
    };
    expect(zonaFieldTerpakai('provinsi', konfig)).toEqual(['baris']);
    expect(zonaFieldTerpakai('siswa.provinsi', konfig)).toEqual(['kolom']);
    expect(zonaFieldTerpakai('ipk', konfig)).toEqual(['nilai']);
    expect(zonaFieldTerpakai('id', konfig)).toEqual(['filter']);
    expect(zonaFieldTerpakai('negara', konfig)).toEqual([]);
  });

  it('kelompokField mengelompokkan per tabel atau per klasifikasi', () => {
    const perTabel = kelompokField(SKEMA.filter, 'tabel', 'id', () => '');
    // Native → kunci dataset; field relasi → awalan alamat (`siswa`).
    expect(perTabel.map((grup) => grup.kunci).sort()).toEqual([
      'beasiswa',
      'siswa',
    ]);
    expect(perTabel.find((grup) => grup.kunci === 'beasiswa')?.fields).toHaveLength(3);

    const perKlasifikasi = kelompokField(SKEMA.filter, 'klasifikasi', 'id', () => '');
    expect(perKlasifikasi.map((grup) => grup.kunci).sort()).toEqual([
      'dimensi',
      'filter',
      'metrik',
    ]);
    expect(perKlasifikasi.find((grup) => grup.kunci === 'metrik')?.fields).toHaveLength(1);
  });

  // ── R29: tambahKeZona (aturan batas server) ──────────────────────────────

  it('tambahKeZona menolak field di zona yang tak diizinkan', () => {
    const kosong = { dimensi: [], kolom: [], metrik: [], filter: [] };
    // Metrik tak boleh jadi baris.
    expect(tambahKeZona(kosong, 'ipk', 'baris', F_IPK)).toEqual(kosong);
    // Dimensi tak boleh jadi nilai.
    expect(tambahKeZona(kosong, 'provinsi', 'nilai', F_PROVINSI)).toEqual(kosong);
    // Field berklasifikasi `filter` hanya boleh masuk zona filter.
    expect(tambahKeZona(kosong, 'id', 'baris', F_ID)).toEqual(kosong);
  });

  it('tambahKeZona memakai agregat/operator default dari metadata', () => {
    const kosong = { dimensi: [], kolom: [], metrik: [], filter: [] };
    expect(tambahKeZona(kosong, 'ipk', 'nilai', F_IPK).metrik).toEqual([
      { field: 'ipk', agregat: 'sum' },
    ]);
    expect(tambahKeZona(kosong, 'provinsi', 'filter', F_PROVINSI).filter).toEqual([
      { field: 'provinsi', op: 'eq', value: '' },
    ]);
  });

  it('tambahKeZona menghormati batas baris 2 / kolom 1 / nilai 4', () => {
    const duaBaris = { dimensi: ['a', 'b'], kolom: [], metrik: [], filter: [] };
    expect(tambahKeZona(duaBaris, 'c', 'baris', F_PROVINSI).dimensi).toEqual(['a', 'b']);

    const satuKolom = { dimensi: [], kolom: ['a'], metrik: [], filter: [] };
    // Kolom maks 1 — field baru MENGGANTI, bukan menumpuk.
    expect(tambahKeZona(satuKolom, 'b', 'kolom', F_PROVINSI).kolom).toEqual(['b']);

    const empatNilai = {
      dimensi: [],
      kolom: [],
      metrik: [
        { field: 'a', agregat: 'sum' as const },
        { field: 'b', agregat: 'sum' as const },
        { field: 'c', agregat: 'sum' as const },
        { field: 'd', agregat: 'sum' as const },
      ],
      filter: [],
    };
    expect(tambahKeZona(empatNilai, 'ipk', 'nilai', F_IPK).metrik).toHaveLength(4);
  });

  it('tambahKeZona menolak field yang sudah ada di zona itu', () => {
    const konfig = {
      dimensi: ['provinsi'],
      kolom: [],
      metrik: [{ field: 'ipk', agregat: 'avg' as const }],
      filter: [{ field: 'id', op: 'eq' as const, value: '1' }],
    };
    expect(tambahKeZona(konfig, 'provinsi', 'baris', F_PROVINSI)).toEqual(konfig);
    expect(tambahKeZona(konfig, 'ipk', 'nilai', F_IPK)).toEqual(konfig);
    expect(tambahKeZona(konfig, 'id', 'filter', F_ID)).toEqual(konfig);
  });

  it('tambahKeZona memakai FIELD_BARIS saat metadata tak tersedia', () => {
    const kosong = { dimensi: [], kolom: [], metrik: [], filter: [] };
    expect(tambahKeZona(kosong, FIELD_BARIS, 'nilai').metrik).toEqual([
      { field: '_baris', agregat: 'count' },
    ]);
    expect(jumlahZona(kosong, 'baris')).toBe(0);
    expect(jumlahZona({ ...kosong, kolom: ['a'] }, 'kolom')).toBe(1);
  });
});
