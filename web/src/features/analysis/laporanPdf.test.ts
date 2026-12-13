import { describe, expect, it } from 'vitest';
import { buatPdfLaporan, bungkusTeks, keWinAnsi, lebarTeks, type IsiLaporan } from './laporanPdf';

function laporan(barisTabel: number): IsiLaporan {
  return {
    judul: 'Laporan Analisis Beasiswa PSSP',
    subjudul: 'Sebaran penerima dan rekomendasi.',
    meta: ['Filter aktif: Semua data', 'Dibuat 12 Desember 2026'],
    judulRingkasan: 'Ringkasan',
    judulWawasan: 'Wawasan & rekomendasi',
    judulCatatan: 'Catatan metodologi',
    labelRekomendasi: 'Rekomendasi',
    ringkasan: [
      { label: 'Siswa unik', nilai: '1.691' },
      { label: 'Rata-rata IPK', nilai: '2,92' },
    ],
    bagian: [
      {
        judul: 'Sebaran per provinsi',
        tabel: {
          kolom: [
            { judul: 'Provinsi', lebar: 3 },
            { judul: 'Beasiswa', lebar: 1, rata: 'kanan' },
            { judul: 'Porsi', lebar: 1, rata: 'kanan' },
          ],
          baris: Array.from({ length: barisTabel }, (_, i) => [
            `Provinsi ${i + 1}`,
            String(100 - i),
            '12,4%',
          ]),
        },
      },
    ],
    wawasan: [
      {
        tingkat: 'risiko',
        judul: 'Status beasiswa kosong',
        uraian: 'Sebagian besar baris belum mengisi status beasiswa.',
        rekomendasi: 'Lengkapi status lewat Data Entry.',
      },
    ],
    catatan: ['Sumber: /api/dashboard/analytics.'],
    kaki: 'PSSP · Laporan analisis beasiswa',
  };
}

function teksLatin1(byte: Uint8Array): string {
  return Array.from(byte, (b) => String.fromCharCode(b)).join('');
}

describe('buatPdfLaporan', () => {
  it('menghasilkan berkas PDF 1.4 utuh dengan footer halaman', () => {
    const teks = teksLatin1(buatPdfLaporan(laporan(3)));

    expect(teks.startsWith('%PDF-1.4')).toBe(true);
    expect(teks.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(teks).toContain('/Type /Catalog');
    expect(teks).toContain('/BaseFont /Helvetica');
    expect(teks).toContain('Halaman 1 / 1');
    expect(teks).toContain('Laporan Analisis Beasiswa PSSP');
    expect(teks).toContain('Rekomendasi');
  });

  it('memecah tabel panjang menjadi beberapa halaman', () => {
    const teks = teksLatin1(buatPdfLaporan(laporan(120)));
    const jumlah = Number(teks.match(/\/Count (\d+)/)?.[1] ?? 0);

    expect(jumlah).toBeGreaterThan(1);
    expect(teks).toContain(`Halaman 1 / ${jumlah}`);
    expect(teks).toContain(`Halaman ${jumlah} / ${jumlah}`);
    // Setiap halaman punya objek Page dan stream isi.
    expect(teks.match(/\/Type \/Page\b/g)).toHaveLength(jumlah);
  });

  it('menulis offset xref yang menunjuk awal setiap objek', () => {
    const teks = teksLatin1(buatPdfLaporan(laporan(2)));
    const awalXref = Number(teks.match(/startxref\n(\d+)/)?.[1] ?? -1);

    expect(teks.slice(awalXref, awalXref + 4)).toBe('xref');
    expect(teks).toContain('0000000000 65535 f ');
  });
});

describe('keWinAnsi', () => {
  it('memetakan tanda baca WinAnsi dan mengganti karakter asing', () => {
    expect(keWinAnsi('·—€Rp')).toBe('\u00b7\u0097\u0080Rp');
    expect(keWinAnsi('beasiswa 月')).toBe('beasiswa ?');
  });
});

describe('bungkusTeks', () => {
  it('tidak pernah melewati lebar yang diminta', () => {
    const baris = bungkusTeks('Penerima beasiswa dari Provinsi Papua Pegunungan', 120, 9);

    expect(baris.length).toBeGreaterThan(1);
    for (const teks of baris) {
      expect(lebarTeks(teks, 9)).toBeLessThanOrEqual(120);
    }
    expect(baris.join(' ')).toBe('Penerima beasiswa dari Provinsi Papua Pegunungan');
  });

  it('memotong kata yang lebih panjang dari satu baris', () => {
    const baris = bungkusTeks('x'.repeat(200), 60, 9);

    expect(baris.length).toBeGreaterThan(1);
    for (const teks of baris) {
      expect(lebarTeks(teks, 9)).toBeLessThanOrEqual(60);
    }
  });
});

describe('daftar isi laporan', () => {
  /** Laporan dengan daftar isi dan beberapa bagian berlabel. */
  function laporanDenganDaftarIsi(): IsiLaporan {
    const isi = laporan(3);
    isi.judulDaftarIsi = 'Daftar isi';
    isi.kpi = [
      { label: 'Peserta', nilai: '720', satuan: 'peserta unik' },
      { label: 'Biaya', nilai: 'Rp 291.000.000', satuan: 'tercatat' },
    ];
    isi.bagian = [
      { judul: 'Sebaran kabupaten/kota', kunci: 'kabkota', tabel: isi.bagian[0].tabel },
      { judul: 'Sebaran kampus', kunci: 'kampus', tabel: isi.bagian[0].tabel },
      { judul: 'Tren bulanan', kunci: 'tren', tabel: isi.bagian[0].tabel },
    ];
    isi.daftarIsi = [
      { nomor: '1', judul: 'Ringkasan', halaman: '?', kunci: 'ringkasan' },
      { nomor: '2', judul: 'Sebaran kabupaten/kota', halaman: '?', kunci: 'kabkota' },
      { nomor: '3', judul: 'Sebaran kampus', halaman: '?', kunci: 'kampus' },
      { nomor: '4', judul: 'Tren bulanan', halaman: '?', kunci: 'tren' },
      { nomor: '5', judul: 'Wawasan & rekomendasi', halaman: '?', kunci: 'wawasan' },
    ];
    return isi;
  }

  it('mengisi nomor halaman daftar isi dengan hasil pengukuran', () => {
    const teks = teksLatin1(buatPdfLaporan(laporanDenganDaftarIsi()));

    // Nomor halaman harus berupa angka, bukan placeholder "?".
    expect(teks).not.toContain('(?) Tj ET');
    const barisDaftarIsi = teks.split('\n').filter((baris) => baris.includes(') Tj ET'));
    const nomor = barisDaftarIsi.filter((baris) => /\(\d\) Tj ET$/.test(baris));
    expect(nomor.length).toBeGreaterThanOrEqual(4);
  });

  it('menaruh isi laporan pada halaman tersendiri setelah daftar isi', () => {
    const teks = teksLatin1(buatPdfLaporan(laporanDenganDaftarIsi()));
    const jumlah = Number(teks.match(/\/Count (\d+)/)?.[1] ?? 0);

    // Sampul + daftar isi + isi laporan → minimal 3 halaman.
    expect(jumlah).toBeGreaterThanOrEqual(3);
  });

  it('mempertahankan kompatibilitas saat daftar isi kosong', () => {
    const isi = laporan(3);
    isi.daftarIsi = [];
    const teks = teksLatin1(buatPdfLaporan(isi));

    expect(teks.startsWith('%PDF-1.4')).toBe(true);
    expect(teks.trimEnd().endsWith('%%EOF')).toBe(true);
  });
});
