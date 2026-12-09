import { createReadStream, existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './dump-to-json.mjs';

/**
 * Ringkasan berkas unggahan legacy + penyalinan aset ke folder server.
 *
 * Sumber referensi: hasil `dump-to-json.mjs` (kolom tautan di pembayaran,
 * dokumen, dan dokumen_upload) serta folder `uploads/files` & `uploads/photos`
 * milik aplikasi lama.
 *
 * Nama berkas dipertahankan persis seperti sebelumnya karena URL
 * `/api/uploads/<nama>` dan data DB merujuk nama tersebut.
 *
 * Pemakaian:
 *   node scripts/sync-uploads.mjs --manifest
 *   node scripts/sync-uploads.mjs --copy
 *   node scripts/sync-uploads.mjs --copy --source "D:/laragon/www/pssp-dev/uploads"
 */

const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DUMP_JSON = path.join(SERVER_DIR, 'reports', 'dump-legacy.json');
const MANIFEST = path.join(SERVER_DIR, 'reports', 'upload-manifest.csv');
const TUJUAN = path.join(SERVER_DIR, 'uploads');

/** Kolom yang berisi tautan berkas. */
const KOLOM_BERKAS = {
  pembayaran: ['invoice_link', 'transcript_link', 'bukti_pembayaran'],
  dokumen: [
    'ktp',
    'ferpa',
    'i20',
    'passport',
    'visa',
    'surat_sponsor',
    'panduan_kurikulum',
    'transkrip',
    'link_transkrip',
    'invoice',
    'link_invoice',
  ],
  dokumen_upload: ['filename'],
};

function bersihkanPath(nilai) {
  if (nilai === null || nilai === undefined) return null;
  const teks = String(nilai).trim();
  if (!teks) return null;
  return teks.replace(/\\+/g, '/').replace(/^\.\//, '');
}

/** Nilai dianggap berkas bila punya ekstensi atau berada di folder uploads/. */
function terlihatBerkas(nilai) {
  const teks = bersihkanPath(nilai);
  if (!teks) return null;
  const berEkstensi = /\.[a-z0-9]{2,5}(\s|$)/i.test(teks);
  if (!teks.includes('/') && !berEkstensi) return null;
  return teks;
}

function pecahBerkas(nilai) {
  const teks = terlihatBerkas(nilai);
  if (!teks) return [];
  return teks
    .split(',')
    .map((bagian) => bagian.trim())
    .filter(Boolean)
    .filter((bagian) => /\.[a-z0-9]{2,5}$/i.test(bagian) || bagian.includes('/'));
}

function jenisFolder(jalur) {
  return /(^|\/)photos(\/|$)/i.test(jalur) ? 'photos' : 'files';
}

function csvEscape(nilai) {
  const teks = nilai === null || nilai === undefined ? '' : String(nilai);
  return /[",\n]/.test(teks) ? `"${teks.replace(/"/g, '""')}"` : teks;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const sumber = path.resolve(
    args.source ? String(args.source) : path.join(SERVER_DIR, '..', '..', 'uploads'),
  );
  const manifestPath = args.out ? path.resolve(String(args.out)) : MANIFEST;

  if (!existsSync(DUMP_JSON)) {
    console.error(`JSON dump tidak ditemukan: ${DUMP_JSON}`);
    console.error('Jalankan dulu: node scripts/dump-to-json.mjs');
    process.exit(1);
  }

  const payload = JSON.parse(await readFile(DUMP_JSON, 'utf8'));
  const tables = payload.tables ?? {};

  /** @type {Map<string, {nama:string,folder:string,referensi:string[],sumber:string|null}>} */
  const berkas = new Map();

  for (const [tabel, kolomList] of Object.entries(KOLOM_BERKAS)) {
    for (const baris of tables[tabel] ?? []) {
      for (const kolom of kolomList) {
        for (const jalur of pecahBerkas(baris[kolom])) {
          const nama = path.posix.basename(jalur);
          if (!nama) continue;
          const folder = jenisFolder(jalur);
          const kunci = `${folder}/${nama}`;
          if (!berkas.has(kunci)) {
            berkas.set(kunci, {
              nama,
              folder,
              referensi: [],
              sumber: null,
            });
          }
          berkas.get(kunci).referensi.push(`${tabel}:${baris.id}:${kolom}`);
        }
      }
    }
  }

  for (const item of berkas.values()) {
    for (const kandidat of [
      path.join(sumber, item.folder, item.nama),
      path.join(sumber, item.nama),
    ]) {
      if (existsSync(kandidat)) {
        item.sumber = kandidat;
        break;
      }
    }
  }

  const barisCsv = [
    [
      'tabel_baris_kolom',
      'nama_berkas',
      'folder',
      'ada_di_lama',
      'nama_tujuan',
      'path_tujuan',
      'aksi',
    ],
  ];
  for (const item of [...berkas.values()].sort((a, b) => a.nama.localeCompare(b.nama))) {
    barisCsv.push([
      item.referensi.join('|'),
      item.nama,
      item.folder,
      item.sumber ? 'ya' : 'tidak',
      item.nama,
      `uploads/${item.folder}/${item.nama}`,
      item.sumber ? 'salin' : 'perlu_berkas_manual',
    ]);
  }

  await mkdir(path.dirname(manifestPath), { recursive: true });
  await writeFile(manifestPath, barisCsv.map((r) => r.map(csvEscape).join(',')).join('\n'), 'utf8');

  const ada = [...berkas.values()].filter((b) => b.sumber).length;
  const hilang = berkas.size - ada;

  console.log(`Manifest : ${manifestPath}`);
  console.log(`Berkas unik: ${berkas.size} (ada ${ada}, hilang ${hilang})`);
  console.log(`Sumber   : ${sumber}`);

  if (!args.copy) {
    console.log('Jalankan dengan --copy untuk menyalin berkas yang tersedia.');
    return;
  }

  let disalin = 0;
  let dilewati = 0;
  for (const item of berkas.values()) {
    if (!item.sumber) continue;
    const folderTujuan = path.join(TUJUAN, item.folder);
    await mkdir(folderTujuan, { recursive: true });
    const tujuan = path.join(folderTujuan, item.nama);
    if (existsSync(tujuan)) {
      dilewati += 1;
      continue;
    }
    await copyFile(item.sumber, tujuan);
    disalin += 1;
  }

  console.log(`Disalin  : ${disalin} berkas, dilewati (sudah ada): ${dilewati}`);
  console.log(`Hilang   : ${hilang} berkas tidak ada di folder lama — catat di manifest.`);
}

main().catch((error) => {
  console.error('Sinkronisasi unggahan gagal:', error);
  process.exit(1);
});

// Dipakai juga sebagai modul (tidak ada ekspor tambahan).
export { KOLOM_BERKAS, terlihatBerkas };
