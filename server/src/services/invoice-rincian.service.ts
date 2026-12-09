import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { SERVER_ROOT } from '../lib/serverRoot';

/**
 * Rincian nominal yang dibaca dari berkas invoice PDF.
 *
 * Nilai ini BUKAN data baru: semuanya hasil pembacaan teks invoice asli
 * (`scripts/extract-invoice-rincian.py`). Baris yang tidak terbaca tetap
 * kosong supaya UI tidak menampilkan angka karangan.
 */
export interface RincianInvoice {
  /** Total tagihan (Total Charges) bila tertulis di invoice. */
  charges: number | null;
  /** Kredit/beasiswa yang tercantum (Total Credits). */
  credits: number | null;
  /** Sisa tagihan (Term Balance / Amount Due). */
  balance: number | null;
  /** Angka yang paling mendekati "total invoice": charges, lalu balance. */
  total: number | null;
  /** Asal `total`: `charges` (tagihan) atau `balance` (sisa tagihan). */
  jenis: 'charges' | 'balance' | null;
  currency: string;
  /** Nama berkas invoice sumber. */
  file: string;
  /** Tanggal terbit invoice (ISO `YYYY-MM-DD`) bila terbaca. */
  statement_date?: string | null;
  /** Jatuh tempo (ISO) bila invoice mencantumkan tanggal pasti. */
  due_date?: string | null;
  /** Jatuh tempo apa adanya (mis. "Due Upon Receipt"). */
  due_date_text?: string | null;
  /** Nomor invoice yang tercetak. */
  invoice_number?: string | null;
  /** Semester yang tercetak, mis. "Spring 2024". */
  semester?: string | null;
  /** Nama mahasiswa pada invoice (bukan nama rekening bank). */
  student_name?: string | null;
}

const DATA_PATH = path.join(SERVER_ROOT, 'data', 'invoice-rincian.json');

let cache: Map<string, RincianInvoice> | null = null;

function muat(): Map<string, RincianInvoice> {
  if (cache) return cache;
  cache = new Map();
  if (existsSync(DATA_PATH)) {
    try {
      const isi = JSON.parse(readFileSync(DATA_PATH, 'utf8')) as Record<string, RincianInvoice>;
      for (const [kunci, nilai] of Object.entries(isi)) cache.set(kunci.toLowerCase(), nilai);
    } catch {
      // Berkas rusak/kosong: biarkan peta kosong, UI memakai tautan PDF.
    }
  }
  return cache;
}

/** Ambil nama berkas dari nilai kolom link (bisa path atau URL). */
export function namaBerkasLink(link: string | null | undefined): string | null {
  if (!link) return null;
  const bersih = String(link).trim().replace(/\\+/g, '/');
  if (!bersih) return null;
  const tanpaQuery = bersih.split(/[?#]/)[0];
  const nama = tanpaQuery.split('/').pop();
  if (!nama) return null;
  try {
    return decodeURIComponent(nama);
  } catch {
    return nama;
  }
}

/**
 * Cari rincian nominal untuk sebuah invoice.
 *
 * @param link Nilai `pembayaran.invoice_link`.
 * @returns Rincian bila invoice terbaca, `null` bila tidak.
 */
export function getRincianInvoice(link: string | null | undefined): RincianInvoice | null {
  const nama = namaBerkasLink(link);
  if (!nama) return null;
  return muat().get(nama.toLowerCase()) ?? null;
}
