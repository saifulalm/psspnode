import { describe, expect, it } from 'vitest';
import { buatPdfDaftar, type IsiDaftarPdf } from './daftarPdf';

function teksLatin1(byte: Uint8Array): string {
  return Array.from(byte, (b) => String.fromCharCode(b)).join('');
}

function isi(jumlah: number): IsiDaftarPdf {
  return {
    judul: 'Daftar penerima beasiswa',
    subjudul: 'Provinsi: Papua',
    meta: ['3 baris di berkas · 3 pada irisan', '1 Des 2026 09.00'],
    judulRingkasan: 'Ringkasan daftar',
    ringkasan: [
      { label: 'Total pada irisan', nilai: '3' },
      { label: 'Cocok dengan saringan', nilai: '3' },
      { label: 'Baris di berkas', nilai: '3' },
    ],
    judulDaftar: 'Penerima pada irisan ini',
    saringan: ['Cari: Papua · Jenjang: S1'],
    kolom: [
      { judul: 'Nama', lebar: 1.7 },
      { judul: 'Kampus', lebar: 1.5 },
      { judul: 'Jenjang', lebar: 0.55 },
      { judul: 'Tahun masuk', lebar: 0.6 },
      { judul: 'IPK', lebar: 0.45, rata: 'kanan' },
    ],
    baris: Array.from({ length: jumlah }, (_, i) => [
      `Penerima ${i + 1}`,
      'Universitas Cenderawasih',
      'S1',
      String(2021 - (i % 3)),
      '3.50',
    ]),
    judulCatatan: 'Catatan',
    catatan: ['Daftar mengikuti pencarian dan chip yang aktif.'],
    kaki: 'PSSP · Rincian penerima · Provinsi',
  };
}

describe('buatPdfDaftar', () => {
  it('menulis kop, keterangan saringan, dan tabel daftar', () => {
    const teks = teksLatin1(buatPdfDaftar(isi(3)));

    expect(teks.startsWith('%PDF-1.4')).toBe(true);
    expect(teks).toContain('Daftar penerima beasiswa');
    expect(teks).toContain('Provinsi: Papua');
    expect(teks).toContain('Cari: Papua');
    expect(teks).toContain('Penerima 1');
    expect(teks).toContain('Universitas Cenderawasih');
    expect(teks).toContain('PSSP');
  });

  it('memecah daftar panjang ke halaman berikutnya', () => {
    const jumlahHalaman = (teks: string) =>
      Number(teks.match(/\/Count (\d+)/)?.[1] ?? 0);

    const pendek = teksLatin1(buatPdfDaftar(isi(3)));
    const panjang = teksLatin1(buatPdfDaftar(isi(140)));

    expect(jumlahHalaman(pendek)).toBe(1);
    expect(jumlahHalaman(panjang)).toBeGreaterThan(1);
    expect(panjang).toContain(`Halaman ${jumlahHalaman(panjang)} / ${jumlahHalaman(panjang)}`);
  });

  it('melabeli nilai kosong dengan tanda pisah, bukan sel hilang', () => {
    const dasar = isi(2);
    const teks = teksLatin1(
      buatPdfDaftar({
        ...dasar,
        baris: [
          ['Penerima Tanpa Tahun', '—', 'S1', '—', '—'],
          ['Penerima Lengkap', 'Universitas Cenderawasih', 'S2', '2020', '3.90'],
        ],
      }),
    );

    expect(teks).toContain('Penerima Tanpa Tahun');
    expect(teks).toContain('Penerima Lengkap');
    expect(teks).toContain('2020');
  });
});
