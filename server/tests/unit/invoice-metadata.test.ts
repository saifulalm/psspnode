import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AKAR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const data = JSON.parse(
  readFileSync(path.join(AKAR, 'data/invoice-rincian.json'), 'utf8'),
) as Record<
  string,
  {
    charges: number | null;
    balance: number | null;
    statement_date?: string | null;
    invoice_number?: string | null;
    semester?: string | null;
    student_name?: string | null;
  }
>;

const entri = Object.values(data);

function jumlah(kunci: 'statement_date' | 'invoice_number' | 'semester' | 'student_name'): number {
  return entri.filter((item) => Boolean(item[kunci])).length;
}

describe('metadata invoice yang terbaca dari PDF', () => {
  it('mencatat statement date untuk sebagian besar invoice', () => {
    expect(entri.length).toBeGreaterThan(300);
    expect(jumlah('statement_date')).toBeGreaterThanOrEqual(300);
  });

  it('mencatat nomor invoice dan semester', () => {
    expect(jumlah('invoice_number')).toBeGreaterThanOrEqual(250);
    expect(jumlah('semester')).toBeGreaterThanOrEqual(300);
  });

  it('menyimpan tanggal ISO yang valid dan angka lama tetap utuh', () => {
    const contoh = data['spring 2024 invoice - manufandu adelwesia grace.pdf'];
    expect(contoh.balance).toBe(17658.75);
    expect(contoh.statement_date).toBe('2024-05-10');
    expect(contoh.invoice_number).toBe('109814580202410');
    expect(contoh.semester).toBe('Spring 2024');
    const semuaTanggal = entri
      .map((item) => item.statement_date)
      .filter((nilai): nilai is string => Boolean(nilai));
    for (const nilai of semuaTanggal) {
      expect(Number.isNaN(new Date(nilai).getTime())).toBe(false);
    }
  });
});
