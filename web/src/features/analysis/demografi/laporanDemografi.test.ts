import { describe, it, expect } from 'vitest';
import {
  buatPdfDemografi,
  susunBarisCsvDemografi,
  susunIsiLaporanDemografi,
} from './laporanDemografi';
import { KAMUS } from '../../../i18n/kamus';
import type { DashboardDemografi } from './demografiData';

/**
 * Kontrak ekspor dashboard demografi (R25).
 *
 * Yang dijaga:
 * - **Angka PDF/CSV = angka payload** (tak ada angka yang dihitung ulang).
 * - **Label bilingual**: seluruh label lewat `t()`, jadi ikut bahasa.
 * - **Tak ada RAW KEY** di keluaran (kunci i18n yang hilang akan muncul
 *   sebagai `demografi.pdf.judul` di PDF — dan itu tak tertangkap test lain).
 */

const PAYLOAD: DashboardDemografi = {
  kpi: {
    penerimaBeasiswa: 1622,
    barisBeasiswa: 1702,
    negaraTujuan: 17,
    universitas: 283,
    provinsiAsal: 8,
    asalDaerah: 36,
    pertumbuhanTahun: { tahun: 2022, nilai: 12, sebelum: 58, delta: -46 },
  },
  petaNegara: {
    total: 1702,
    daftar: [
      { nama: 'Indonesia', namaGeo: 'Indonesia', total: 1017, porsi: 59.8 },
      { nama: 'United States', namaGeo: 'United States of America', total: 421, porsi: 24.7 },
    ],
  },
  petaKabkota: {
    total: 1685,
    daftar: [
      {
        nama: 'Kota Jayapura',
        namaGeo: 'kota jayapura',
        provinsi: 'Papua',
        total: 430,
        porsi: 25.5,
      },
      {
        nama: 'Kabupaten Jayapura',
        namaGeo: 'jayapura',
        provinsi: 'Papua',
        total: 236,
        porsi: 14,
      },
    ],
  },
  perJenjang: [{ label: 'S1', total: 1289, porsi: 75.7 }],
  perGender: [
    { label: 'Wanita', total: 204, porsi: 54.7 },
    { label: 'Pria', total: 169, porsi: 45.3 },
  ],
  perProvinsi: [{ label: 'Papua', total: 899, porsi: 52.8 }],
  ipk: {
    total: 314,
    rerata: 2.94,
    simpangan: 0.568,
    histogram: [
      { batas: '0,0', min: 0, maks: 0.5, total: 0 },
      { batas: '0,5', min: 0.5, maks: 1, total: 3 },
      { batas: '1,0', min: 1, maks: 1.5, total: 9 },
      { batas: '1,5', min: 1.5, maks: 2, total: 4 },
      { batas: '2,0', min: 2, maks: 2.5, total: 43 },
      { batas: '2,5', min: 2.5, maks: 3, total: 138 },
      { batas: '3,0', min: 3, maks: 3.5, total: 116 },
      { batas: '3,5', min: 3.5, maks: 4, total: 66 },
    ],
    kategori: [
      { label: 'Sangat Memuaskan', total: 66, porsi: 17.4 },
      { label: 'Memuaskan', total: 116, porsi: 30.6 },
      { label: 'Cukup', total: 138, porsi: 36.4 },
      { label: 'Perlu Perhatian', total: 59, porsi: 15.6 },
    ],
    tanpaIpk: 1308,
  },
  keberlanjutan: {
    total: 1622,
    kategori: [
      { label: 'Cuti/Penangguhan', total: 94, porsi: 5.8 },
      { label: 'Perpanjangan/Evaluasi', total: 49, porsi: 3 },
      { label: 'Wisuda/Lulus', total: 344, porsi: 21.2 },
      { label: 'Aktif Studi', total: 568, porsi: 35 },
      { label: 'Belum Terdata', total: 567, porsi: 35 },
    ],
    tepatWaktu: { ya: 202, tidak: 56, belum: 1364, persen: 78 },
  },
  basis: {
    penerima: 'siswa',
    jenjang: 'siswa',
    negara: 'siswa',
    gender: 'siswa',
    provinsi: 'siswa',
    ipk: 'siswa',
    keberlanjutan: 'siswa',
  },
  opsi: {
    program: ['Beasiswa Siswa Unggul Papua'],
    tahunAngkatan: [2020, 2021],
    jenjang: ['S1', 'S2'],
    negara: ['Indonesia'],
    provinsi: ['Papua'],
    kabkota: ['Kota Jayapura'],
  },
};

/** Fungsi terjemahan miniature yang meniru `useI18n` (ganti `{var}`). */
function terjemah(
  bahasa: 'id' | 'en',
): (kunci: keyof typeof KAMUS.id, vars?: Record<string, string | number>) => string {
  const kamus = KAMUS[bahasa] as Record<string, string>;
  return (kunci, vars) => {
    const teks = kamus[kunci] ?? kunci;
    if (!vars) return teks;
    return teks.replace(/\{(\w+)\}/g, (utuh, nama: string) =>
      nama in vars ? String(vars[nama]) : utuh,
    );
  };
}

/** Ekstrak teks dari byte PDF sederhana (stream tak terkompresi di sini). */
function teksPdf(byte: Uint8Array): string {
  return new TextDecoder('latin1').decode(byte);
}

describe('Ekspor dashboard demografi', () => {
  it('menyusun isi laporan dengan bagian lengkap', () => {
    const isi = susunIsiLaporanDemografi(PAYLOAD, terjemah('id'));

    expect(isi.judul).toBe(
      'Laporan Analisis & Demografi Penerima Beasiswa',
    );
    expect(isi.bagian.length).toBe(5);
    expect(isi.kpi?.length).toBe(5);
    // Setiap bagian punya kunci stabil — tanpa itu daftar isi tak bisa
    // memetakan nomor halaman.
    for (const bagian of isi.bagian) {
      expect(bagian.kunci).toBeTruthy();
    }
  });

  it('daftar isi memuat semua bagian', () => {
    const isi = susunIsiLaporanDemografi(PAYLOAD, terjemah('id'));
    const kunciIsi = isi.daftarIsi?.map((item) => item.kunci) ?? [];
    for (const bagian of isi.bagian) {
      expect(kunciIsi).toContain(bagian.kunci);
    }
  });

  it('membangun PDF yang valid dan memuat angka KPI', () => {
    const byte = buatPdfDemografi(PAYLOAD, terjemah('id'));
    const teks = teksPdf(byte);

    expect(byte.byteLength).toBeGreaterThan(1000);
    expect(teks.startsWith('%PDF-')).toBe(true);
    // Angka KPI peserta (1.622) & baris (1.702) harus muncul di dokumen.
    expect(teks).toContain('1.622');
    expect(teks).toContain('1.702');
  });

  it('PDF bilingual: label Indonesia dan Inggris berbeda', () => {
    const id = teksPdf(buatPdfDemografi(PAYLOAD, terjemah('id')));
    const en = teksPdf(buatPdfDemografi(PAYLOAD, terjemah('en')));

    expect(id).toContain('Penerima Beasiswa');
    expect(en).toContain('Scholarship Recipients');
    // Judul dokumen berbeda antar bahasa.
    expect(id).not.toBe(en);
  });

  it('PDF tak memuat RAW KEY i18n', () => {
    const id = teksPdf(buatPdfDemografi(PAYLOAD, terjemah('id')));
    const en = teksPdf(buatPdfDemografi(PAYLOAD, terjemah('en')));

    expect(id).not.toMatch(/demografi\.[a-zA-Z.]+/);
    expect(en).not.toMatch(/demografi\.[a-zA-Z.]+/);
  });

  it('CSV memuat kolom bagian,label,total,persen dan seluruh dimensi', () => {
    const baris = susunBarisCsvDemografi(PAYLOAD, terjemah('id'));

    expect(baris.length).toBeGreaterThan(10);
    // Semua baris punya 4 kolom.
    for (const b of baris) {
      expect(b.length).toBe(4);
    }
    // KPI penerima ikut.
    const kpi = baris.find((b) => b[1] === 'Penerima Beasiswa');
    expect(kpi).toBeDefined();
    expect(kpi?.[2]).toBe('1622');
    // Baris tak possesses persentase → kolom persen kosong, bukan "NaN".
    for (const b of baris) {
      expect(b[3]).not.toBe('NaN');
    }
  });
});
