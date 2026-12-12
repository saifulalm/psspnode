#!/usr/bin/env node
/**
 * Verifikasi isi impor: apakah nilai yang tertulis di database benar-benar
 * cocok dengan nilai di sumber CSV untuk setiap baris yang diproses?
 *
 *   node scripts/verifikasi-isi-impor.mjs <dataset_PSSP.csv>
 *
 * Skrip ini READ-ONLY: ia hanya membaca CSV dan database. Tidak ada satu baris
 * pun yang ditulis.
 *
 * Berbeda dengan `verifikasi-impor.mjs` (yang membandingkan snapshot sebelum
 * vs sesudah), skrip ini membandingkan nilai yang SEHARUSNYA tertulis dengan
 * nilai yang NYATA tertulis — per baris, per kolom. Ini bukti paling kuat
 * bahwa yang ditulis ke database benar-benar data yang dimaksud, bukan hanya
 * bahwa "terjadi perubahan".
 *
 * Yang dibandingkan hanya kolom yang ada di patch. Kolom yang tidak ada di
 * patch tidak boleh berubah — itu diperiksa `verifikasi-impor.mjs` lewat
 * checksum isi.
 *
 * Kode keluar: 0 bila semua cocok, 1 bila ada yang tidak cocok.
 */
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { parseCsv } from './lib/csv.mjs';
import { prepareState, rencanakanPspp } from './lib/impor-pssp.mjs';

const file = process.argv[2];
if (!file) {
  console.error('pemakaian: node scripts/verifikasi-isi-impor.mjs <dataset_PSSP.csv>');
  process.exit(2);
}
const isi = await readFile(file, 'utf8');
const semua = parseCsv(isi.replace(/^\uFEFF/, ''));
const header = semua.shift();
const baris = semua.filter((r) => r.some((v) => String(v).trim() !== ''));

const prisma = new PrismaClient();
const siswa = await prisma.siswa.findMany({
  where: { deleted_at: null },
  select: { id: true, nama: true, nik: true, email: true, provinsi: true, kabkota: true, jkelamin: true, tanggallahir: true, notelp: true, alamat: true },
});
const beasiswa = await prisma.beasiswa.findMany({
  where: { deleted_at: null },
  select: { id: true, siswa_id: true, jenjang_pendidikan: true, universitas: true },
});
const universitas = await prisma.universitas.findMany({ where: { deleted_at: null }, select: { nama_universitas: true } });
const jurusan = await prisma.jurusan.findMany({
  where: { deleted_at: null },
  select: { jurusan: true, universitas: { select: { nama_universitas: true } } },
});

const state = prepareState(
  siswa,
  beasiswa,
  universitas.map((u) => u.nama_universitas),
  jurusan.map((j) => ({ nama_universitas: j.universitas.nama_universitas, jurusan: j.jurusan })),
);

const { rencana } = rencanakanPspp({ header, baris, state });
const diproses = rencana.filter((r) => r.aksi === 'diproses');

// Ambil data yang tertulis di DB untuk semua target.
const idSiswa = [...new Set(diproses.map((r) => r.siswaId))].map(BigInt);
const idBea = [...new Set(diproses.map((r) => BigInt(r.target.id)))];

const siswaDb = new Map(
  (await prisma.siswa.findMany({ where: { id: { in: idSiswa } } })).map((s) => [String(s.id), s]),
);
const beaDb = new Map(
  (await prisma.beasiswa.findMany({ where: { id: { in: idBea } } })).map((b) => [String(b.id), b]),
);

// Kolom yang dibandingkan + cara normalisasinya.
const KOLOM_SISWA = [
  ['nama', 'nama'],
  ['nik', 'nik'],
  ['email', 'email'],
  ['provinsi', 'provinsi'],
  ['kabkota', 'kabkota'],
  ['jkelamin', 'jkelamin'],
  ['tanggallahir', 'tanggallahir'],
  ['notelp', 'notelp'],
  ['alamat', 'alamat'],
];
const KOLOM_BEA = [
  ['nama_siswa', 'nama_siswa'],
  ['nik', 'nik'],
  ['jenis_kelamin', 'jenis_kelamin'],
  ['provinsi', 'provinsi'],
  ['asal_daerah', 'asal_daerah'],
  ['negara', 'negara'],
  ['negara_bagian', 'negara_bagian'],
  ['universitas', 'universitas'],
  ['jurusan', 'jurusan'],
  ['jenjang_pendidikan', 'jenjang_pendidikan'],
  ['degree_en', 'degree_en'],
  ['jurusan_indo', 'jurusan_indo'],
  ['status_siswa', 'status_siswa'],
  ['email_akademik', 'email_akademik'],
  ['program_beasiswa', 'program_beasiswa'],
  ['catatan_status_siswa', 'catatan_status_siswa'],
  ['hasil_evaluasi', 'hasil_evaluasi'],
  ['invoice_terbaru', 'invoice_terbaru'],
  ['status_akademik', 'status_akademik'],
  ['final_transcript', 'final_transcript'],
  ['ijazah_diploma', 'ijazah_diploma'],
  ['panduan_kurikulum', 'panduan_kurikulum'],
];

const fmt = (v) => {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
};

let cekSiswa = 0;
let salahSiswa = 0;
const contohSiswa = [];
let cekBea = 0;
let salahBea = 0;
const contohBea = [];

for (const r of diproses) {
  // --- siswa ---
  const s = siswaDb.get(r.siswaId);
  for (const [kolomPatch, kolomDb] of KOLOM_SISWA) {
    const diharapkan = r.patchSiswa[kolomPatch];
    if (diharapkan === undefined) continue;
    cekSiswa += 1;
    const aktual = s ? fmt(s[kolomDb]) : '(siswa hilang)';
    if (aktual !== fmt(diharapkan)) {
      salahSiswa += 1;
      if (contohSiswa.length < 6) {
        contohSiswa.push({ baris: r.baris, kolom: kolomDb, diharapkan: fmt(diharapkan), aktual });
      }
    }
  }
  // --- beasiswa ---
  const b = beaDb.get(String(r.target.id));
  for (const [kolomPatch, kolomDb] of KOLOM_BEA) {
    const diharapkan = r.patchBeasiswa[kolomPatch];
    if (diharapkan === undefined) continue;
    cekBea += 1;
    const aktual = b ? fmt(b[kolomDb]) : '(beasiswa hilang)';
    if (aktual !== fmt(diharapkan)) {
      salahBea += 1;
      if (contohBea.length < 6) {
        contohBea.push({ baris: r.baris, kolom: kolomDb, diharapkan: fmt(diharapkan), aktual });
      }
    }
  }
}

console.log('=== VERIFIKASI ISI (baris per baris) ===');
console.log(`baris diproses        : ${diproses.length}`);
console.log(`perbandingan siswa    : ${cekSiswa} | tidak cocok: ${salahSiswa}`);
console.log(`perbandingan beasiswa : ${cekBea} | tidak cocok: ${salahBea}`);
if (contohSiswa.length) console.log('contoh siswa:', JSON.stringify(contohSiswa, null, 1));
if (contohBea.length) console.log('contoh beasiswa:', JSON.stringify(contohBea, null, 1));
const ok = salahSiswa === 0 && salahBea === 0;
console.log(`\nISI COCOK SEMUA? ${ok ? 'YA' : 'TIDAK'}`);

await prisma.$disconnect();
process.exit(ok ? 0 : 1);
