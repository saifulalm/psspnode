/**
 * Spikat — bangun PDF invoice (satu + rekap) dari payload API.
 *
 * Jalankan dari root monorepo:
 *   node server/scripts/spike-invoice-pdf.mjs
 *   node node_modules/tsx/dist/cli.mjs server/scripts/spike-bangun-invoice-pdf.ts
 *
 * Output: <tmpdir>/spike/invoice-pdf/{satu-id,rekap-id}.pdf
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  buatPdfInvoice,
  buatPdfRekapInvoice,
  type BarisInvoicePdf,
  type RincianInvoicePdf,
} from '../../web/src/features/pembayaran/invoicePdf';
import { pilihKamus, type Bahasa, type KunciTerjemah } from '../../web/src/i18n/kamus';

const OUT = join(tmpdir(), 'spike', 'invoice-pdf');
mkdirSync(OUT, { recursive: true });

/** Bahasa dokumen (ID | EN). */
const BAHASA = (process.env.BAHASA ?? 'id') as Bahasa;

const payload = JSON.parse(readFileSync(join(OUT, 'payload.json'), 'utf-8')) as {
  baris: BarisInvoicePdf[];
  rincian: Record<string, RincianInvoicePdf>;
};

/** Terjemahan dari kamus. */
const kamus = pilihKamus(BAHASA) as Record<string, string>;
const t = (kunci: KunciTerjemah, vars?: Record<string, string | number>): string => {
  const teks = kamus[kunci] ?? kunci;
  if (!vars) return teks;
  return teks.replace(/\{(\w+)\}/g, (utuh, nama) =>
    nama in vars ? String(vars[nama]) : utuh,
  );
};

const petaRincian = new Map<number, RincianInvoicePdf>(
  Object.entries(payload.rincian).map(([k, v]) => [Number(k), v]),
);

console.log('bahasa:', BAHASA, 'baris:', payload.baris.length);

// PDF satu invoice — baris pertama yang punya invoice.
const denganInvoice = payload.baris.find((b) => b.invoice_link);
if (denganInvoice) {
  const byte = buatPdfInvoice(
    denganInvoice,
    petaRincian.get(denganInvoice.id),
    t,
    BAHASA,
  );
  const target = join(OUT, `satu-${denganInvoice.id}-${BAHASA}.pdf`);
  writeFileSync(target, byte);
  console.log('PDF satu ditulis:', target, byte.length, 'byte');
}

// PDF rekap gabungan.
const byteRekap = buatPdfRekapInvoice(payload.baris, petaRincian, t, BAHASA, {
  filter: 'Semua data',
  waktu: new Date().toISOString(),
});
const targetRekap = join(OUT, `rekap-${BAHASA}.pdf`);
writeFileSync(targetRekap, byteRekap);
console.log('PDF rekap ditulis:', targetRekap, byteRekap.length, 'byte');
