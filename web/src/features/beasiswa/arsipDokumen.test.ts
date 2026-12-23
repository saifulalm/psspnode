import { describe, it, expect } from 'vitest';
import { susunArsip, saringArsip, ringkasArsip, labelBerkas, type SumberArsip } from './arsipDokumen';
import { kategoriTipe } from './UnggahDokumenModal';

/** Sumber kosong — semua baris tampil dengan tanda "-". */
function kosong(): SumberArsip {
  return { dokumen: [], unggahan: [], pembayaran: [], beasiswa: [] };
}

describe('arsipDokumen', () => {
  it('menyusun 3 kategori dengan baris kosong tetap tampil', () => {
    const seksi = susunArsip(kosong());
    expect(seksi.map((s) => s.kategori)).toEqual(['pribadi', 'beasiswa', 'akademik']);
    expect(seksi[0].baris.map((b) => b.jenis)).toEqual(['KTP', 'Paspor', 'Visa']);
    expect(seksi[2].baris.map((b) => b.jenis)).toEqual(['Transkrip', 'Invoice']);
    expect(ringkasArsip(seksi)).toEqual({ jenis: 10, berkas: 0 });
  });

  it('memetakan berkas dari 4 sumber tanpa duplikasi', () => {
    const seksi = susunArsip({
      dokumen: [
        {
          id: 1,
          ktp: 'KTP-001',
          ferpa: 'FERPA-001',
          i20: null,
          passport: null,
          visa: null,
          surat_sponsor: null,
          panduan_kurikulum: null,
          tahun_akademik: '2024/2025',
          transkrip: 'tr-2024.pdf',
          link_transkrip: null,
          tanggal_transkrip: null,
          status_transkrip: 'Selesai',
          invoice: null,
          link_invoice: null,
          tanggal_invoice: null,
          status_invoice: null,
          keterangan: null,
        },
      ],
      unggahan: [
        {
          id: 1,
          tipe: 'KTP',
          jenjang: null,
          tahun_akademik: null,
          semester: null,
          nama_berkas: 'KTP-001',
          nama_asli: 'KTP.pdf',
          tipe_berkas: 'application/pdf',
          ukuran_berkas: 100,
          tanggal_terbit: null,
          tanggal_kadaluarsa: null,
          status: null,
          catatan: null,
          ip: null,
          ipk: null,
          diunggah_pada: null,
        },
        {
          id: 2,
          tipe: 'Paspor',
          jenjang: null,
          tahun_akademik: null,
          semester: null,
          nama_berkas: 'paspor.pdf',
          nama_asli: 'Paspor.pdf',
          tipe_berkas: 'application/pdf',
          ukuran_berkas: 100,
          tanggal_terbit: '2024-01-01T00:00:00.000Z',
          tanggal_kadaluarsa: '2030-01-01T00:00:00.000Z',
          status: null,
          catatan: null,
          ip: null,
          ipk: null,
          diunggah_pada: null,
        },
      ],
      pembayaran: [
        {
          id: 5,
          tahun_akademik: 2024,
          semester: 'Ganjil',
          tanggal_rilis_transcript: null,
          tanggal_rilis_invoice: null,
          total_invoice: null,
          bukti_pembayaran: 'bukti.pdf',
          status_pembayaran: 'Lunas',
          invoice_link: 'invoice-2024.pdf',
        },
      ],
      beasiswa: [
        {
          id: 1,
          jenjang_pendidikan: 'S1',
          final_transcript: 'tr-final.pdf',
          ijazah_diploma: 'ijazah.pdf',
          panduan_kurikulum: null,
        },
      ],
    });

    // KTP dari dokumen & unggahan dengan nilai sama hanya muncul sekali.
    const ktp = seksi[0].baris[0];
    expect(ktp.berkas).toHaveLength(1);
    expect(ktp.berkas[0].nilai).toBe('KTP-001');

    const paspor = seksi[0].baris[1];
    expect(paspor.berkas[0].nilai).toBe('paspor.pdf');
    expect(paspor.tanggalPengeluaran).toBe('2024-01-01T00:00:00.000Z');

    const ijazah = seksi[1].baris.find((b) => b.kunci === 'beasiswa-ijazah')!;
    expect(ijazah.berkas[0].nilai).toBe('ijazah.pdf');

    const transkrip = seksi[2].baris[0];
    expect(transkrip.berkas.map((b) => b.nilai)).toEqual(['tr-2024.pdf', 'tr-final.pdf']);

    const invoice = seksi[2].baris[1];
    expect(invoice.berkas.map((b) => b.nilai)).toEqual(['invoice-2024.pdf', 'bukti.pdf']);
    // Sumber `dokumen` datang lebih dulu → tahun akademiknyalah yang dipakai.
    expect(invoice.semester).toBe('2024/2025');
    expect(invoice.keterangan).toBe('Lunas');

    expect(ringkasArsip(seksi).berkas).toBe(8);
  });

  it('saringArsip memfilter per kata kunci dan kategori', () => {
    const seksi = susunArsip(kosong());
    const cariKtp = saringArsip(seksi, 'ktp', 'semua');
    expect(cariKtp).toHaveLength(1);
    expect(cariKtp[0].baris.map((b) => b.jenis)).toEqual(['KTP']);

    const hanyaPribadi = saringArsip(seksi, '', 'pribadi');
    expect(hanyaPribadi.map((s) => s.kategori)).toEqual(['pribadi']);

    expect(saringArsip(seksi, 'tidak-ada', 'semua')).toEqual([]);
  });

  it('labelBerkas memotong nama panjang dan membuang path/query', () => {
    expect(labelBerkas('/uploads/files/ktp.pdf?v=2')).toBe('ktp.pdf');
    expect(labelBerkas('a'.repeat(40))).toBe(`${'a'.repeat(25)}…`);
  });

  it('kategoriTipe menurunkan kategori dari nama tipe dokumen', () => {
    expect(kategoriTipe('KTP', 'ktp')).toBe('pribadi');
    expect(kategoriTipe('Surat Sponsor', 'sponsor')).toBe('beasiswa');
    expect(kategoriTipe('Transkrip Nilai', 'transkrip')).toBe('akademik');
  });
});
