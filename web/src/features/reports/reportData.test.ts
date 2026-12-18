import { describe, it, expect } from 'vitest';
import {
  AGREGAT_EN,
  AGREGAT_ID,
  formatAngka,
  kunciFilter,
  kunciSemuaFilter,
  labelField,
  labelFieldRelasi,
  labelMetrik,
  operatorTersedia,
} from './reportData';

/**
 * Uji helper Report Center (R26).
 *
 * Fokus: label bilingual jatuh ke `label`/`labelEn` bila kunci i18n tak
 * terdaftar, dan format angka mengikuti bahasa aktif.
 */

describe('Helper data Report Center', () => {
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
    const field = {
      field: 'provinsi',
      label: 'Provinsi',
      labelEn: 'Province',
      kunci: 'laporan.field.provinsi',
    };
    expect(
      labelField(field, 'id', (kunci) =>
        kunci === 'laporan.field.provinsi' ? 'Wilayah' : kunci,
      ),
    ).toBe('Wilayah');
  });

  it('label field jatuh ke label/labelEn bila kunci tak terdaftar', () => {
    const field = {
      field: 'ipk',
      label: 'IPK',
      labelEn: 'GPA',
      kunci: 'tidak.ada.kunci',
    };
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
    const angka = {
      field: 'ipk',
      alamat: 'ipk',
      sumber: 'beasiswa',
      sumberLabel: 'Beasiswa',
      sumberLabelEn: 'Scholarship',
      sisi: 'native' as const,
      kolom: 'ipk',
      klasifikasi: 'metrik' as const,
      tipe: 'angka' as const,
      label: 'IPK',
      labelEn: 'GPA',
      agregat: [] as never,
    };
    expect(operatorTersedia(angka)).toContain('between');
    expect(operatorTersedia(angka)).not.toContain('contains');
  });

  it('label field relasi menambahkan nama tabel sumber', () => {
    const relasi = {
      field: 'provinsi',
      alamat: 'siswa.provinsi',
      sumber: 'siswa',
      sumberLabel: 'Siswa',
      sumberLabelEn: 'Student',
      sisi: 'naik' as const,
      kolom: 'provinsi',
      klasifikasi: 'dimensi' as const,
      tipe: 'teks' as const,
      label: 'Provinsi',
      labelEn: 'Province',
      agregat: [] as never,
    };
    expect(labelFieldRelasi(relasi, 'id')).toBe('Provinsi · Siswa');
    expect(labelFieldRelasi(relasi, 'en')).toBe('Province · Student');
    expect(labelFieldRelasi({ ...relasi, sisi: 'native' }, 'id')).toBe('Provinsi');
  });
});
