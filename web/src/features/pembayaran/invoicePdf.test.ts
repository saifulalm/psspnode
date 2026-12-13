/**
 * Uji penyusun & pembangun PDF invoice (R24).
 *
 * Fokus:
 * - struktur isi (KPI, tabel identitas/rincian/administrasi),
 * - kebaliran bilingual: label ID dan EN benar-benar berbeda,
 * - fallback saat rincian invoice tak terbaca,
 * - konsistensi format angka (tanda pisah, bukan "Rp 0" untuk null),
 * - rekap gabungan memuat satu bagian per invoice + daftar isi.
 */
import { describe, expect, it } from 'vitest';
import {
  buatPdfInvoice,
  buatPdfRekapInvoice,
  formatMataUang,
  formatNominal,
  namaBerkasInvoice,
  namaBerkasRekap,
  susunIsiInvoicePdf,
  susunIsiRekapInvoicePdf,
  type BarisInvoicePdf,
  type RincianInvoicePdf,
} from './invoicePdf';
import { pilihKamus, type Bahasa, type KunciTerjemah } from '../../i18n/kamus';

/** Terjemahan dari kamus untuk bahasa tertentu. */
function terjemah(bahasa: Bahasa) {
  const kamus = pilihKamus(bahasa) as Record<string, string>;
  return (kunci: KunciTerjemah, vars?: Record<string, string | number>): string => {
    const teks = kamus[kunci] ?? kunci;
    if (!vars) return teks;
    return teks.replace(/\{(\w+)\}/g, (utuh, nama) =>
      nama in vars ? String(vars[nama]) : utuh,
    );
  };
}

/** Baris pembayaran contoh. */
function barisContoh(overrides: Partial<BarisInvoicePdf> = {}): BarisInvoicePdf {
  return {
    id: 42,
    siswa_id: 7,
    tahun_akademik: 2024,
    semester: '1',
    jenjang: 'S1',
    nama_siswa: 'Yohana K',
    provinsi: 'Papua',
    kabkota: 'Kota Jayapura',
    transcript_link: 'uploads/files/transkript-42.pdf',
    tanggal_rilis_transcript: '2024-09-01',
    invoice_link: 'uploads/files/invoice-42.pdf',
    tanggal_rilis_invoice: '2024-08-15',
    total_invoice: 25_000_000,
    keterangan_invoice: 'Beasiswa Unggulan Papua',
    tanggal_pembayaran: '2024-09-10',
    bukti_pembayaran: 'uploads/files/bukti-42.png',
    status_pembayaran: 'Sudah Dibayar',
    aktif_record: true,
    dientry_oleh: 'operator.pssp',
    siswa: {
      nama: 'Yohana K',
      provinsi: 'Papua',
      kabkota: 'Kota Jayapura',
      nik: '987654321',
      email: 'yohana@example.ac.id',
      notelp: '0812xxxx',
      jkelamin: 'Perempuan',
    },
    ...overrides,
  };
}

/** Rincian invoice terbaca. */
function rincianContoh(overrides: Partial<RincianInvoicePdf> = {}): RincianInvoicePdf {
  return {
    tersedia: true,
    sumber: 'invoice-42.pdf',
    currency: 'USD',
    charges: 4500,
    credits: 4000,
    balance: 500,
    total: 4500,
    jenis: 'charges',
    total_invoice: 25_000_000,
    statement_date: '2024-08-10',
    due_date: '2024-09-01',
    due_date_text: 'Due Upon Receipt',
    invoice_number: 'INV-2024-0042',
    semester: 'Fall 2024',
    student_name: 'Yohana K',
    ...overrides,
  };
}

describe('formatNominal', () => {
  it('memakai pemisah ribuan gaya bahasa aktif', () => {
    expect(formatNominal(1_622, 'id')).toContain('1.622');
    expect(formatNominal(1_622, 'en')).toContain('1,622');
  });

  it('menulis tanda pisah — bukan "Rp 0" — untuk nilai kosong', () => {
    expect(formatNominal(null, 'id')).toBe('—');
    expect(formatNominal(undefined, 'en')).toBe('—');
    expect(formatNominal(Number.NaN, 'id')).toBe('—');
  });
});

describe('formatMataUang', () => {
  it('memakai pemisah ribuan gaya en-US untuk dolar (tak ambigu dengan titik)', () => {
    // Format id-ID untuk USD ("US$10.891,00") membingungkan pembaca
    // Indonesia karena titik terbaca sebagai pemisah ribuan.
    expect(formatMataUang(4500, 'USD', 'en')).toContain('4,500');
    expect(formatMataUang(4500, 'USD', 'id')).toContain('4,500');
  });

  it('memakai gaya id-ID untuk mata uang non-dolar', () => {
    expect(formatMataUang(4500, 'IDR', 'id')).toContain('4.500');
  });

  it('fallback ke angka biasa bila kode mata uang tak dikenal', () => {
    expect(formatMataUang(1000, 'XXX', 'en')).toContain('1,000');
  });
});

describe('namaBerkasInvoice', () => {
  it('membuat nama berkas aman tanpa karakter terlarang', () => {
    const nama = namaBerkasInvoice(42, 'Yohana K /测试', 'id');

    expect(nama.endsWith('.pdf')).toBe(true);
    expect(nama).not.toMatch(/[\\/:*?"<>|]/);
    expect(nama).toContain('42');
  });
});

describe('namaBerkasRekap', () => {
  it('membedakan bahasa Indonesia dan Inggris', () => {
    expect(namaBerkasRekap(5, 'id')).toBe('rekap-invoice-5.pdf');
    expect(namaBerkasRekap(5, 'en')).toBe('invoice-summary-5.pdf');
  });
});

describe('susunIsiInvoicePdf', () => {
  it('menyusun KPI, tabel identitas, rincian, dan administrasi', () => {
    const isi = susunIsiInvoicePdf(barisContoh(), rincianContoh(), terjemah('id'), 'id');

    expect(isi.kpi?.length).toBe(6);
    expect(isi.bagian.map((b) => b.kunci)).toEqual(['identitas', 'rincian', 'administrasi']);
    expect(isi.judul).toBe('Invoice & Transkrip');
    expect(isi.subjudul).toContain('Yohana K');
  });

  it('memakai label Bahasa Inggris saat bahasa = en', () => {
    const isi = susunIsiInvoicePdf(barisContoh(), rincianContoh(), terjemah('en'), 'en');

    expect(isi.judul).toBe('Invoice & Transcript');
    const labelIdentitas = isi.bagian.find((b) => b.kunci === 'identitas')?.judul;
    expect(labelIdentitas).toBe('Participant identity');
    const headerKolom = isi.bagian.find((b) => b.kunci === 'identitas')?.tabel?.kolom[0]?.judul;
    expect(headerKolom).toBe('Field');
  });

  it('menulis nilai tak terbaca, bukan nol, saat rincian tak ada', () => {
    const isi = susunIsiInvoicePdf(barisContoh(), undefined, terjemah('id'), 'id');
    const nilai = isi.kpi?.map((k) => k.nilai) ?? [];

    expect(nilai).toContain('Tidak terbaca');
    expect(nilai).not.toContain('Rp 0');
  });

  it('menjelaskan sumber angka pada bagian rincian', () => {
    const isi = susunIsiInvoicePdf(barisContoh(), rincianContoh(), terjemah('id'), 'id');
    const rincianBagian = isi.bagian.find((b) => b.kunci === 'rincian');

    expect(rincianBagian?.paragraf?.[0]).toContain('invoice-42.pdf');
  });

  it('membuang baris kosong dari tabel detail', () => {
    const isi = susunIsiInvoicePdf(
      barisContoh({ keterangan_invoice: null, dientry_oleh: null }),
      rincianContoh(),
      terjemah('id'),
      'id',
    );
    const administrasi = isi.bagian.find((b) => b.kunci === 'administrasi');
    const label = administrasi?.tabel?.baris.map((r) => r[0]) ?? [];

    expect(label).not.toContain('Keterangan invoice');
    expect(label).not.toContain('Dientry oleh');
  });

  it('mempertahankan nilai status pembayaran apa adanya (cocok dengan filter)', () => {
    const isi = susunIsiInvoicePdf(barisContoh(), rincianContoh(), terjemah('en'), 'en');
    const status = isi.kpi?.find((k) => k.label === 'Payment status')?.nilai;

    expect(status).toBe('Sudah Dibayar');
  });
});

describe('susunIsiRekapInvoicePdf', () => {
  const baris = [
    barisContoh({ id: 1, nama_siswa: 'A', total_invoice: 10_000_000 }),
    barisContoh({ id: 2, nama_siswa: 'B', total_invoice: 20_000_000, status_pembayaran: 'Belum Dibayar' }),
  ];
  const rincian = new Map<number, RincianInvoicePdf>([[1, rincianContoh()]]);

  it('menghitung KPI agregat dari baris yang dipilih', () => {
    const isi = susunIsiRekapInvoicePdf(baris, rincian, terjemah('id'), 'id', {
      filter: 'Tanpa filter',
      waktu: '13 Desember 2026',
    });
    const cari = (label: string) => isi.kpi?.find((k) => k.label === label)?.nilai;

    expect(cari('Jumlah invoice')).toBe('2');
    expect(cari('Sudah dibayar')).toBe('1');
    expect(cari('Belum dibayar')).toBe('1');
    expect(cari('Total nilai invoice')).toContain('30.000.000');
  });

  it('memuat satu bagian per invoice dengan kunci unik', () => {
    const isi = susunIsiRekapInvoicePdf(baris, rincian, terjemah('id'), 'id', {
      filter: 'Tanpa filter',
      waktu: '13 Desember 2026',
    });

    expect(isi.bagian.map((b) => b.kunci)).toEqual(['rekap', 'invoice-1', 'invoice-2']);
    expect(isi.bagian.filter((b) => b.halamanBaru).length).toBe(2);
  });

  it('memuat daftar isi untuk rekap + tiap invoice', () => {
    const isi = susunIsiRekapInvoicePdf(baris, rincian, terjemah('id'), 'id', {
      filter: 'Tanpa filter',
      waktu: '13 Desember 2026',
    });

    expect(isi.daftarIsi?.length).toBe(3);
    expect(isi.daftarIsi?.map((d) => d.kunci)).toEqual(['rekap', 'invoice-1', 'invoice-2']);
  });

  it('mencatat filter aktif pada meta dokumen', () => {
    const isi = susunIsiRekapInvoicePdf(baris, rincian, terjemah('id'), 'id', {
      filter: 'Status: Sudah Dibayar',
      waktu: '13 Desember 2026',
    });

    expect(isi.meta.join(' ')).toContain('Status: Sudah Dibayar');
  });
});

describe('builder PDF', () => {
  it('menghasilkan PDF utuh untuk satu invoice', () => {
    const byte = buatPdfInvoice(barisContoh(), rincianContoh(), terjemah('id'), 'id');
    const teks = Array.from(byte, (b) => String.fromCharCode(b)).join('');

    expect(teks.startsWith('%PDF-1.4')).toBe(true);
    expect(teks.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(teks).toContain('Invoice & Transkrip');
    expect(teks).toContain('INV-2024-0042');
  });

  it('menghasilkan PDF utuh untuk rekap gabungan', () => {
    const baris = [barisContoh({ id: 1 }), barisContoh({ id: 2, nama_siswa: 'B' })];
    const byte = buatPdfRekapInvoice(
      baris,
      new Map([[1, rincianContoh()]]),
      terjemah('id'),
      'id',
      { filter: 'Tanpa filter', waktu: '13 Desember 2026' },
    );
    const teks = Array.from(byte, (b) => String.fromCharCode(b)).join('');

    expect(teks.startsWith('%PDF-1.4')).toBe(true);
    expect(teks).toContain('Rekap Invoice & Transkrip');
    expect(teks).toContain('Daftar isi');
    // Tiap invoice punya kop sendiri.
    expect(teks).toContain('Invoice \x97');
  });

  it('menulis isi Bahasa Inggris pada PDF berbahasa Inggris', () => {
    const byte = buatPdfInvoice(barisContoh(), rincianContoh(), terjemah('en'), 'en');
    const teks = Array.from(byte, (b) => String.fromCharCode(b)).join('');

    expect(teks).toContain('Invoice & Transcript');
    expect(teks).not.toContain('Identitas peserta');
  });
});
