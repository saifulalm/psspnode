#!/usr/bin/env node
/**
 * Laporan rekonsiliasi impor `dataset_PSSP`.
 *
 *   node scripts/laporan-rekonsiliasi.mjs --file <dataset_PSSP.csv> [--out <dir>]
 *
 * Skrip ini READ-ONLY: ia hanya membaca CSV dan database, menghitung rencana,
 * lalu menulis laporan. Tidak ada satu baris pun yang ditulis ke database.
 *
 * Keluaran:
 * - `<out>/rekonsiliasi-<8 char sha>.json` — rencana lengkap per baris
 * - `<out>/rekonsiliasi-<8 char sha>.md`   — ringkasan yang bisa dibaca manusia
 *
 * Laporan TIDAK memuat identitas mentah peserta (nama, NIK, email, rekening).
 * Yang dicatat hanya nomor baris, kategori, alasan, dan bukti pencocokan.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { parseCsv } from './lib/csv.mjs';
import { prepareState, rencanakanPspp } from './lib/impor-pssp.mjs';

/** Parse argumen baris perintah. */
function bacaArgumen(argv) {
  const opt = { file: null, out: null };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--file') opt.file = argv[++i];
    else if (a === '--out') opt.out = argv[++i];
    else {
      console.error(`argumen tidak dikenal: ${a}`);
      process.exit(2);
    }
  }
  if (!opt.file) {
    console.error('pemakaian: node scripts/laporan-rekonsiliasi.mjs --file <dataset_PSSP.csv> [--out <dir>]');
    process.exit(2);
  }
  return opt;
}

/** Baca seluruh data yang dibutuhkan perencana dari database. */
async function bacaState(prisma) {
  const siswa = await prisma.siswa.findMany({
    where: { deleted_at: null },
    select: {
      id: true,
      nama: true,
      nik: true,
      email: true,
      provinsi: true,
      kabkota: true,
      jkelamin: true,
      tanggallahir: true,
      notelp: true,
      alamat: true,
    },
  });
  const beasiswa = await prisma.beasiswa.findMany({
    where: { deleted_at: null },
    select: { id: true, siswa_id: true, jenjang_pendidikan: true, universitas: true },
  });
  const universitas = await prisma.universitas.findMany({
    where: { deleted_at: null },
    select: { nama_universitas: true },
  });
  const jurusan = await prisma.jurusan.findMany({
    where: { deleted_at: null },
    select: { jurusan: true, universitas: { select: { nama_universitas: true } } },
  });
  return prepareState(
    siswa,
    beasiswa,
    universitas.map((u) => u.nama_universitas),
    jurusan.map((j) => ({ nama_universitas: j.universitas.nama_universitas, jurusan: j.jurusan })),
  );
}

/** Ringkasan Markdown tanpa identitas mentah. */
function markdownRingkas({ ringkas, sha, jumlahBaris, namaBerkas }) {
  const alasanBaris = Object.entries(ringkas.alasan).sort((a, b) => b[1] - a[1]);
  const baris = [
    '# Laporan rekonsiliasi impor `dataset_PSSP`',
    '',
    'Laporan ini **tidak memuat identitas peserta**: hanya nomor baris, kategori, dan alasan.',
    '',
    '- Berkas sumber: `' + namaBerkas + '`',
    `- SHA-256 sumber: \`${sha}\``,
    `- Baris nonkosong: ${jumlahBaris}`,
    '',
    '## Ringkasan',
    '',
    '| Kategori | Jumlah |',
    '|---|---:|',
    `| Diproses | ${ringkas.diproses} |`,
    `| Ditahan | ${ringkas.ditahan} |`,
    `| Dilewati | ${ringkas.dilewati} |`,
    `| **Total** | **${ringkas.total}** |`,
    '',
    '## Alasan penahanan dan pelewatan',
    '',
    '| Alasan | Jumlah |',
    '|---|---:|',
  ];
  for (const [alasan, jumlah] of alasanBaris) baris.push(`| \`${alasan}\` | ${jumlah} |`);
  baris.push('');
  return baris.join('\n');
}

async function main() {
  const opt = bacaArgumen(process.argv.slice(2));
  const isi = await readFile(opt.file, 'utf8');
  const sha = createHash('sha256').update(isi).digest('hex');

  const semua = parseCsv(isi.replace(/^\uFEFF/, ''));
  const header = semua.shift() ?? [];
  const baris = semua.filter((r) => r.some((v) => String(v).trim() !== ''));

  const prisma = new PrismaClient();
  let rencana;
  let ringkas;
  try {
    const state = await bacaState(prisma);
    ({ rencana, ringkas } = rencanakanPspp({ header, baris, state }));
  } finally {
    await prisma.$disconnect();
  }

  const dir = opt.out ?? path.resolve('laporan');
  await mkdir(dir, { recursive: true });
  const stem = path.join(dir, `rekonsiliasi-${sha.slice(0, 8)}`);

  const isiJson = {
    sumber: { berkas: path.basename(opt.file), sha256: sha, barisNonkosong: baris.length },
    ringkas,
    rencana: rencana.map((r) => ({
      baris: r.baris,
      aksi: r.aksi,
      alasan: r.alasan,
      bukti: r.bukti ?? null,
      target: r.target ?? null,
    })),
  };
  await writeFile(`${stem}.json`, JSON.stringify(isiJson, null, 2), 'utf8');
  await writeFile(
    `${stem}.md`,
    markdownRingkas({ ringkas, sha, jumlahBaris: baris.length, namaBerkas: path.basename(opt.file) }),
    'utf8',
  );

  console.log(`laporan rekonsiliasi ditulis:`);
  console.log(`  ${stem}.json`);
  console.log(`  ${stem}.md`);
  console.log(`  diproses=${ringkas.diproses} ditahan=${ringkas.ditahan} dilewati=${ringkas.dilewati} total=${ringkas.total}`);
  for (const [alasan, jumlah] of Object.entries(ringkas.alasan).sort((a, b) => b[1] - a[1])) {
    console.log(`  - ${alasan}: ${jumlah}`);
  }
}

main().catch((galat) => {
  console.error(galat);
  process.exit(1);
});
