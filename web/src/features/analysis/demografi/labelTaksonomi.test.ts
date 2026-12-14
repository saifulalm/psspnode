import { describe, it, expect } from 'vitest';
import { terjemahLabel, terjemahSebaran } from './labelTaksonomi';
import { KAMUS } from '../../../i18n/kamus';

/**
 * Kontrak terjemahan label taksonomi dashboard demografi (R25).
 *
 * Kategori keberlanjutan & IPK berasal dari server dalam Bahasa Indonesia.
 * Kalau diteruskan apa adanya, mode English menampilkan campuran dua bahasa
 * di panel, legenda, PDF, dan CSV.
 */

type Terjemah = (
  kunci: keyof typeof KAMUS.id,
  vars?: Record<string, string | number>,
) => string;

/** Fungsi terjemahan miniature yang meniru `useI18n`. */
function terjemah(bahasa: 'id' | 'en'): Terjemah {
  const kamus = KAMUS[bahasa] as Record<string, string>;
  return (kunci, vars) => {
    const teks = kamus[kunci] ?? kunci;
    if (!vars) return teks;
    return teks.replace(/\{(\w+)\}/g, (utuh, nama: string) =>
      nama in vars ? String(vars[nama]) : utuh,
    );
  };
}

describe('terjemahLabel', () => {
  it('menerjemahkan kategori keberlanjutan', () => {
    const en = terjemah('en');
    expect(terjemahLabel('Wisuda/Lulus', en)).toBe('Graduated');
    expect(terjemahLabel('Aktif Studi', en)).toBe('Active Study');
    expect(terjemahLabel('Belum Terdata', en)).toBe('Not Recorded');
    expect(terjemahLabel('Cuti/Penangguhan', en)).toBe('Leave/Suspension');
    expect(terjemahLabel('Perpanjangan/Evaluasi', en)).toBe('Renewal/Evaluation');
  });

  it('menerjemahkan kategori IPK', () => {
    const en = terjemah('en');
    expect(terjemahLabel('Sangat Memuaskan', en)).toBe('Excellent');
    expect(terjemahLabel('Perlu Perhatian', en)).toBe('Needs Attention');
  });

  it('mode Indonesia mengembalikan label yang sama', () => {
    const id = terjemah('id');
    expect(terjemahLabel('Wisuda/Lulus', id)).toBe('Wisuda/Lulus');
    expect(terjemahLabel('Cukup', id)).toBe('Cukup');
  });

  it('label tak dikenal diteruskan apa adanya (tak hilang)', () => {
    const en = terjemah('en');
    expect(terjemahLabel('Associate Degree', en)).toBe('Associate Degree');
  });
});

describe('terjemahSebaran', () => {
  it('menerjemahkan label tanpa mengubah angka', () => {
    const daftar = [
      { label: 'Wisuda/Lulus', total: 344, porsi: 20.2 },
      { label: 'Aktif Studi', total: 568, porsi: 33.4 },
    ];
    const hasil = terjemahSebaran(daftar, terjemah('en'));

    expect(hasil[0].label).toBe('Graduated');
    expect(hasil[0].total).toBe(344);
    expect(hasil[0].porsi).toBe(20.2);
    expect(hasil[1].label).toBe('Active Study');
  });

  it('daftar kosong menghasilkan daftar kosong', () => {
    expect(terjemahSebaran([], terjemah('en'))).toEqual([]);
  });
});
