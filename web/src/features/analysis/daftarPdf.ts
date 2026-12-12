/**
 * PDF daftar penerima pada panel rincian Analysis.
 *
 * Memakai penulis PDF yang sama dengan laporan (`laporanPdf`) supaya kop,
 * warna, dan pembagian halamannya seragam; modul ini hanya menyusun isinya.
 * Daftar mengikuti pencarian + chip yang aktif, bukan seluruh irisan.
 */
import { buatPdfLaporan, type KolomTabel } from './laporanPdf';

export interface IsiDaftarPdf {
  judul: string;
  subjudul: string;
  meta: string[];
  judulRingkasan: string;
  ringkasan: { label: string; nilai: string }[];
  judulDaftar: string;
  /** Baris keterangan saringan aktif di bawah judul daftar. */
  saringan: string[];
  kolom: KolomTabel[];
  baris: string[][];
  judulCatatan: string;
  catatan: string[];
  kaki: string;
}

export function buatPdfDaftar(isi: IsiDaftarPdf): Uint8Array {
  return buatPdfLaporan({
    judul: isi.judul,
    subjudul: isi.subjudul,
    meta: isi.meta,
    judulRingkasan: isi.judulRingkasan,
    ringkasan: isi.ringkasan,
    bagian: [
      {
        judul: isi.judulDaftar,
        paragraf: isi.saringan,
        tabel: { kolom: isi.kolom, baris: isi.baris },
      },
    ],
    judulWawasan: '',
    labelRekomendasi: '',
    wawasan: [],
    judulCatatan: isi.judulCatatan,
    catatan: isi.catatan,
    kaki: isi.kaki,
  });
}
