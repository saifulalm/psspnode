import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { parseArgs, resolveFromServer } from './dump-to-json.mjs';

/**
 * Impor hasil konversi `dump-to-json.mjs` ke database aplikasi.
 *
 * Sifat:
 * - Idempoten: setiap baris di-upsert berdasarkan `id` legacy.
 * - Tahan data yatim: baris dengan `siswa_id`/`document_type_id` yang tidak
 *   ada di database dilewati dan dicatat di laporan, bukan menggagalkan impor.
 * - Urutan FK: dokumen_tipe → dokumen → dokumen_upload → pembayaran.
 *
 * Pemakaian:
 *   node scripts/import-dump.mjs --dry-run
 *   node scripts/import-dump.mjs
 *   node scripts/import-dump.mjs --file reports/dump-legacy.json
 */

const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const prisma = new PrismaClient();

const BULAN = {
  januari: 0,
  februari: 1,
  maret: 2,
  april: 3,
  mei: 4,
  juni: 5,
  juli: 6,
  agustus: 7,
  september: 8,
  oktober: 9,
  november: 10,
  desember: 11,
};

/** Tanggal legacy: ISO datetime, "7 Mei 2025", "Seumur Hidup" → null. */
export function parseTanggal(nilai) {
  if (nilai === null || nilai === undefined) return null;
  const teks = String(nilai).trim();
  if (!teks || /^seumur hidup$/i.test(teks) || /^0000-00-00/.test(teks)) {
    return null;
  }

  if (/^\d{4}-\d{2}-\d{2}/.test(teks)) {
    const iso = new Date(teks.replace(' ', 'T'));
    return Number.isNaN(iso.getTime()) ? null : iso;
  }

  const cocok = teks.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (cocok) {
    const bulan = BULAN[cocok[2].toLowerCase()];
    if (bulan === undefined) return null;
    return new Date(Date.UTC(Number(cocok[3]), bulan, Number(cocok[1])));
  }

  return null;
}

/** Angka legacy: "1,500.00", "1500", "Rp 1.500,00" → string desimal. */
export function parseDesimal(nilai) {
  if (nilai === null || nilai === undefined) return null;
  let teks = String(nilai).trim();
  if (!teks) return null;

  teks = teks.replace(/[^\d.,-]/g, '');
  if (!teks) return null;

  const komaTerakhir = teks.lastIndexOf(',');
  const titikTerakhir = teks.lastIndexOf('.');

  if (komaTerakhir >= 0 && titikTerakhir >= 0) {
    if (komaTerakhir > titikTerakhir) {
      teks = teks.replace(/\./g, '').replace(',', '.');
    } else {
      teks = teks.replace(/,/g, '');
    }
  } else if (komaTerakhir >= 0) {
    const desimal = teks.split(',').pop() ?? '';
    teks = desimal.length === 2
      ? `${teks.slice(0, komaTerakhir).replace(/\./g, '')}.${desimal}`
      : teks.replace(/,/g, '');
  }

  const angka = Number(teks);
  return Number.isFinite(angka) ? angka.toString() : null;
}

/** "Y" → true, "N"/kosong → false. */
export function parseBoolean(nilai) {
  if (nilai === null || nilai === undefined) return false;
  return ['1', 'y', 'ya', 'true', 't'].includes(String(nilai).trim().toLowerCase());
}

/** Normalisasi path legacy: "uploads\\/files\\a.pdf" → "uploads/files/a.pdf". */
export function normalisasiPath(nilai) {
  if (!nilai) return null;
  const teks = String(nilai).trim();
  if (!teks) return null;
  return teks.replace(/\\+/g, '/').replace(/^\.\//, '');
}

/** Ambil path berkas pertama dari kolom yang bisa berisi banyak berkas. */
export function pathPertama(nilai) {
  const teks = normalisasiPath(nilai);
  if (!teks) return null;
  const [pertama] = teks.split(',');
  return pertama?.trim() || null;
}

/** Nama berkas dari path legacy (dipakai `berkasHref` di web). */
export function namaBerkas(nilai) {
  const jalur = pathPertama(nilai);
  if (!jalur) return null;
  return path.posix.basename(jalur) || null;
}

function teksAtauNull(nilai) {
  if (nilai === null || nilai === undefined) return null;
  const teks = String(nilai).trim();
  return teks === '' ? null : teks;
}

function bigintAtauNull(nilai) {
  if (nilai === null || nilai === undefined || nilai === '') return null;
  const angka = Number(nilai);
  return Number.isFinite(angka) ? BigInt(Math.trunc(angka)) : null;
}

function intAtauNull(nilai) {
  if (nilai === null || nilai === undefined || nilai === '') return null;
  const angka = Number.parseInt(String(nilai), 10);
  return Number.isFinite(angka) ? angka : null;
}

/** Slug kode tipe agar unik dan stabil. */
function kodeTipe(nama, id) {
  const dasar = String(nama ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return dasar || `TIPE_${id}`;
}

async function ambilSiswaIds() {
  const baris = await prisma.siswa.findMany({ select: { id: true } });
  return new Set(baris.map((s) => s.id.toString()));
}

async function imporTipe(rows, laporan, dryRun) {
  let ok = 0;
  for (const row of rows) {
    const id = bigintAtauNull(row.id);
    const nama = teksAtauNull(row.name);
    if (!id || !nama) {
      laporan.skipped.push({ table: 'dokumen_tipe', id: row.id, reason: 'id/nama kosong' });
      continue;
    }
    if (!dryRun) {
      await prisma.dokumenTipe.upsert({
        where: { id },
        update: { nama_tipe: nama },
        create: {
          id,
          nama_tipe: nama,
          kode_tipe: kodeTipe(nama, id),
          is_required: false,
        },
      });
    }
    ok += 1;
  }
  return ok;
}

async function imporDokumen(rows, siswaIds, laporan, dryRun) {
  let ok = 0;
  for (const row of rows) {
    const id = bigintAtauNull(row.dokumen_id ?? row.id);
    const siswaId = bigintAtauNull(row.siswa_id);
    if (!id) {
      laporan.skipped.push({ table: 'dokumen', id: row.dokumen_id, reason: 'id kosong' });
      continue;
    }
    if (!siswaId || !siswaIds.has(siswaId.toString())) {
      laporan.skipped.push({
        table: 'dokumen',
        id: String(row.dokumen_id ?? row.id),
        reason: `siswa_id ${row.siswa_id} tidak ada`,
      });
      continue;
    }

    const data = {
      siswa_id: siswaId,
      ktp: teksAtauNull(row.KTP),
      ferpa: teksAtauNull(row.FERPA),
      i20: teksAtauNull(row.I20),
      passport: teksAtauNull(row.Passport),
      visa: teksAtauNull(row.Visa),
      surat_sponsor: teksAtauNull(row.SuratSponsor),
      panduan_kurikulum: teksAtauNull(row.Panduan_Kurikulum),
      tahun_akademik: teksAtauNull(row.Tahun_Akademik),
      transkrip: teksAtauNull(row.Transkrip),
      link_transkrip: teksAtauNull(row.Link_Transkrip),
      tanggal_transkrip: parseTanggal(row.Tanggal_Transkrip),
      status_transkrip: teksAtauNull(row.Status_Transkrip),
      invoice: teksAtauNull(row.Invoice),
      link_invoice: teksAtauNull(row.Link_Invoice),
      tanggal_invoice: parseTanggal(row.Tanggal_Invoice),
      status_invoice: teksAtauNull(row.Status_Invoice),
      keterangan: teksAtauNull(row.Keterangan),
      provinsi: teksAtauNull(row.Provinsi),
      nama_siswa: teksAtauNull(row.Nama_Siswa),
      nik: teksAtauNull(row.NIK),
      dientry_oleh: teksAtauNull(row.dientry_oleh),
    };

    if (!dryRun) {
      await prisma.dokumen.upsert({
        where: { id },
        update: data,
        create: { id, ...data },
      });
    }
    ok += 1;
  }
  return ok;
}

async function imporUpload(rows, siswaIds, tipeIds, laporan, dryRun) {
  let ok = 0;
  for (const row of rows) {
    const id = bigintAtauNull(row.id);
    const siswaId = bigintAtauNull(row.siswa_id);
    const tipeId = bigintAtauNull(row.document_type_id);
    const jalur = pathPertama(row.filename);
    const nama = namaBerkas(row.filename);

    if (!id) {
      laporan.skipped.push({ table: 'dokumen_upload', id: row.id, reason: 'id kosong' });
      continue;
    }
    if (!siswaId || !siswaIds.has(siswaId.toString())) {
      laporan.skipped.push({
        table: 'dokumen_upload',
        id: String(row.id),
        reason: `siswa_id ${row.siswa_id} tidak ada`,
      });
      continue;
    }
    if (!tipeId || !tipeIds.has(tipeId.toString())) {
      laporan.skipped.push({
        table: 'dokumen_upload',
        id: String(row.id),
        reason: `document_type_id ${row.document_type_id} tidak ada`,
      });
      continue;
    }
    if (!nama || !jalur) {
      laporan.skipped.push({
        table: 'dokumen_upload',
        id: String(row.id),
        reason: 'filename kosong',
      });
      continue;
    }

    const data = {
      siswa_id: siswaId,
      document_type_id: tipeId,
      tahun_akademik: intAtauNull(row.tahun_akademik),
      semester: teksAtauNull(row.semester),
      filename: nama,
      original_filename: teksAtauNull(row.filename),
      file_path: jalur,
      issue_date: parseTanggal(row.issue_date),
      expiry_date: parseTanggal(row.expiry_date),
      status: teksAtauNull(row.status),
      notes: teksAtauNull(row.notes),
      ip: parseDesimal(row.IP),
      ipk: parseDesimal(row.IPK),
      dientry_oleh: teksAtauNull(row.dientry_oleh),
      created_at: parseTanggal(row.date_created),
      updated_at: parseTanggal(row.date_updated),
      date_deleted: parseTanggal(row.date_deleted),
      is_deleted: parseBoolean(row.is_deleted),
    };

    if (!dryRun) {
      await prisma.dokumenUpload.upsert({
        where: { id },
        update: data,
        create: { id, ...data },
      });
    }
    ok += 1;
  }
  return ok;
}

async function imporPembayaran(rows, siswaIds, laporan, dryRun) {
  let ok = 0;
  for (const row of rows) {
    const id = bigintAtauNull(row.id);
    const siswaId = bigintAtauNull(row.siswa_id);

    if (!id) {
      laporan.skipped.push({ table: 'pembayaran', id: row.id, reason: 'id kosong' });
      continue;
    }
    if (!siswaId || !siswaIds.has(siswaId.toString())) {
      laporan.skipped.push({
        table: 'pembayaran',
        id: String(row.id),
        reason: `siswa_id ${row.siswa_id} tidak ada`,
      });
      continue;
    }

    const data = {
      siswa_id: siswaId,
      tahun_akademik: intAtauNull(row.Tahun_Akademik),
      semester: teksAtauNull(row.Semester),
      nama_siswa: teksAtauNull(row.Nama_Siswa),
      provinsi: teksAtauNull(row.Provinsi),
      transcript_link: teksAtauNull(row.Transcript_Link),
      tanggal_rilis_transcript: parseTanggal(row.Tanggal_Rilis_Transcript),
      invoice_link: teksAtauNull(row.Invoice_Link),
      tanggal_rilis_invoice: parseTanggal(row.Tanggal_Rilis_Invoice),
      total_invoice: parseDesimal(row.Total_Invoice),
      keterangan_invoice: teksAtauNull(row.Keterangan_Invoice),
      tanggal_pembayaran: parseTanggal(row.Tanggal_Pembayaran),
      bukti_pembayaran: teksAtauNull(row.Bukti_Pembayaran),
      status_pembayaran: teksAtauNull(row.Status_Pembayaran),
      aktif_record: parseBoolean(row.Aktif_Record),
      dientry_oleh: teksAtauNull(row.dientry_oleh),
    };

    if (!dryRun) {
      await prisma.pembayaran.upsert({
        where: { id },
        update: data,
        create: { id, ...data },
      });
    }
    ok += 1;
  }
  return ok;
}

async function resetSequence(tabel) {
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('"${tabel}"', 'id'),
       COALESCE((SELECT MAX(id) FROM "${tabel}"), 1), true)`,
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const sumber = resolveFromServer(args.file ?? 'reports/dump-legacy.json');
  const laporanPath = resolveFromServer(args.report ?? 'reports/import-dump-report.json');
  const dryRun = Boolean(args['dry-run']);

  if (!existsSync(sumber)) {
    console.error(`JSON dump tidak ditemukan: ${sumber}`);
    console.error('Jalankan dulu: node scripts/dump-to-json.mjs');
    process.exit(1);
  }

  const payload = JSON.parse(await readFile(sumber, 'utf8'));
  const tables = payload.tables ?? {};

  const siswaIds = await ambilSiswaIds();
  const tipeRows = await prisma.dokumenTipe.findMany({ select: { id: true } });
  const tipeIds = new Set(tipeRows.map((t) => t.id.toString()));

  const laporan = {
    source: path.basename(sumber),
    dryRun,
    startedAt: new Date().toISOString(),
    tables: {},
    skipped: [],
  };

  const hasil = {};
  hasil.dokumen_tipe = await imporTipe(tables.dokumen_tipe ?? [], laporan, dryRun);
  laporan.tables.dokumen_tipe = { total: (tables.dokumen_tipe ?? []).length, ok: hasil.dokumen_tipe };

  const tipeSetelah = dryRun
    ? tipeIds
    : new Set((await prisma.dokumenTipe.findMany({ select: { id: true } })).map((t) => t.id.toString()));

  hasil.dokumen = await imporDokumen(tables.dokumen ?? [], siswaIds, laporan, dryRun);
  laporan.tables.dokumen = { total: (tables.dokumen ?? []).length, ok: hasil.dokumen };

  hasil.dokumen_upload = await imporUpload(
    tables.dokumen_upload ?? [],
    siswaIds,
    tipeSetelah,
    laporan,
    dryRun,
  );
  laporan.tables.dokumen_upload = {
    total: (tables.dokumen_upload ?? []).length,
    ok: hasil.dokumen_upload,
  };

  hasil.pembayaran = await imporPembayaran(tables.pembayaran ?? [], siswaIds, laporan, dryRun);
  laporan.tables.pembayaran = { total: (tables.pembayaran ?? []).length, ok: hasil.pembayaran };

  if (!dryRun) {
    for (const tabel of ['dokumen_tipe', 'dokumen', 'dokumen_upload', 'pembayaran']) {
      await resetSequence(tabel);
    }
  }

  laporan.finishedAt = new Date().toISOString();
  await mkdir(path.dirname(laporanPath), { recursive: true });
  await writeFile(laporanPath, JSON.stringify(laporan, null, 2), 'utf8');

  const jumlahSkipped = laporan.skipped.length;
  console.log(`${dryRun ? 'DRY RUN' : 'IMPOR SELESAI'}`);
  for (const [tabel, info] of Object.entries(laporan.tables)) {
    console.log(`  ${tabel}: ${info.ok}/${info.total} baris`);
  }
  console.log(`  dilewati: ${jumlahSkipped} baris → ${laporanPath}`);

  await prisma.$disconnect();
}

const dijalankanLangsung = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (dijalankanLangsung) {
  main().catch(async (error) => {
    console.error('Impor dump gagal:', error);
    await prisma.$disconnect();
    process.exit(1);
  });
}

export { SERVER_DIR };
