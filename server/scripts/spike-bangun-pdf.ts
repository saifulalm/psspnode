/**
 * Spikat — bangun PDF laporan provinsi dari payload API, pakai generator
 * yang ada (`laporanPdf.ts` + `laporanProvinsi.ts`).
 *
 * Jalankan dari root monorepo:
 *   node node_modules/tsx/dist/cli.mjs server/scripts/spike-bangun-pdf.ts
 *
 * Output: <tmpdir>/spike/laporan-provinsi.pdf
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { susunIsiLaporanProvinsi, buatPdfProvinsi } from '../../web/src/features/analysis/laporanProvinsi';
import { pilihKamus } from '../../web/src/i18n/kamus';

const OUT = join(tmpdir(), 'spike');
mkdirSync(OUT, { recursive: true });

const payload = JSON.parse(readFileSync(join(OUT, 'payload.json'), 'utf-8'));
const t = (kunci: string, vars?: Record<string, string | number>) => {
  const kamus = pilihKamus('id') as Record<string, string>;
  const teks = kamus[kunci] ?? kunci;
  if (!vars) return teks;
  return teks.replace(/\{(\w+)\}/g, (utuh, nama) =>
    nama in vars ? String(vars[nama]) : utuh,
  );
};

// Bentuk payload minimum agar kompilasi TypeScript tidak complained.
const lembar = payload as never;
const isi = susunIsiLaporanProvinsi(lembar, t as never);
console.log('judul:', isi.judul);
console.log('ringkasan:', isi.ringkasan.length, 'item');
console.log('bagian:', isi.bagian.map((b) => b.judul).join(' | '));
console.log('wawasan:', isi.wawasan.length);

const byte = buatPdfProvinsi(lembar, t as never);
const target = join(OUT, 'laporan-provinsi.pdf');
writeFileSync(target, byte);
console.log('PDF ditulis:', target, byte.length, 'byte');
