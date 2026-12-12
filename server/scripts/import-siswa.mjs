/**
 * Lengkapi identitas siswa (kab/kota, telepon, alamat, email, tanggal lahir,
 * jenis kelamin, provinsi) dari tab `dataset_siswa`.
 *
 *   node scripts/import-siswa.mjs --file <dataset_siswa.csv> [--dry-run] [--timpa]
 *
 * Berbeda dari import-pssp.mjs yang menangani siswa + beasiswa sekaligus, skrip
 * ini hanya menyentuh tabel siswa dan memakai pemetaan kolom berbasis nama
 * (lib/peta-kolom.mjs). Aturannya:
 * - siswa dicocokkan lewat kolom `siswa_id`, lalu NIK, lalu nama;
 * - hanya kolom yang masih kosong yang diisi, kecuali `--timpa`;
 * - baris yang tidak cocok dilaporkan, bukan dibuat baru.
 */
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { parseCsv } from './lib/csv.mjs';
import { patchUntuk, rencanakanSiswa } from './lib/impor-siswa.mjs';
import { PETA_SISWA } from './lib/peta-kolom.mjs';

const prisma = new PrismaClient();

const args = process.argv.slice(2);
const opt = { file: null, dryRun: false, timpa: false };
for (let i = 0; i < args.length; i += 1) {
  const a = args[i];
  if (a === '--file') opt.file = args[++i];
  else if (a === '--dry-run') opt.dryRun = true;
  else if (a === '--timpa') opt.timpa = true;
  else {
    console.error(`argumen tidak dikenal: ${a}`);
    process.exit(2);
  }
}
if (!opt.file) {
  console.error('pemakaian: node scripts/import-siswa.mjs --file <dataset_siswa.csv> [--dry-run] [--timpa]');
  process.exit(2);
}

const KOLOM_DB = PETA_SISWA.filter((e) => e.field).map((e) => e.field);

async function main() {
  const semua = parseCsv(await readFile(opt.file, 'utf8'));
  const header = semua.shift() ?? [];
  const baris = semua.filter((r) => r.some((v) => String(v).trim() !== ''));
  const { rencana, statistik, kolomHilang } = rencanakanSiswa(header, baris);

  const stat = { cocokId: 0, cocokNik: 0, cocokNama: 0, tidakCocok: 0, diperbarui: 0, tanpaPerubahan: 0, nikBentrok: 0 };
  const isiPer = new Map(KOLOM_DB.map((k) => [k, 0]));
  const contoh = [];

  for (const item of rencana) {
    let siswa = null;
    if (item.kunciId && /^\d+$/.test(item.kunciId)) {
      siswa = await prisma.siswa.findUnique({
        where: { id: BigInt(item.kunciId) },
        select: { id: true, nama: true, nik: true, ...Object.fromEntries(KOLOM_DB.map((k) => [k, true])) },
      });
      if (siswa) stat.cocokId += 1;
    }
    if (!siswa && item.nik) {
      siswa = await prisma.siswa.findUnique({
        where: { nik: item.nik },
        select: { id: true, nama: true, nik: true, ...Object.fromEntries(KOLOM_DB.map((k) => [k, true])) },
      });
      if (siswa) stat.cocokNik += 1;
    }
    if (!siswa && item.nama) {
      siswa = await prisma.siswa.findFirst({
        where: { nama: { equals: item.nama, mode: 'insensitive' } },
        select: { id: true, nama: true, nik: true, ...Object.fromEntries(KOLOM_DB.map((k) => [k, true])) },
      });
      if (siswa) stat.cocokNama += 1;
    }
    if (!siswa) {
      stat.tidakCocok += 1;
      continue;
    }

    const patch = patchUntuk(siswa, item.patch, opt.timpa);
    if (patch.nik) {
      const pemilik = await prisma.siswa.findUnique({ where: { nik: patch.nik }, select: { id: true } });
      if (pemilik && pemilik.id !== siswa.id) {
        delete patch.nik;
        stat.nikBentrok += 1;
      }
    }
    const jumlah = Object.keys(patch).length;
    if (!jumlah) {
      stat.tanpaPerubahan += 1;
      continue;
    }
    for (const k of Object.keys(patch)) isiPer.set(k, (isiPer.get(k) ?? 0) + 1);
    if (contoh.length < 5) contoh.push({ id: siswa.id.toString(), nama: siswa.nama, patch });
    stat.diperbarui += 1;
    if (!opt.dryRun) await prisma.siswa.update({ where: { id: siswa.id }, data: patch });
  }

  console.log('');
  console.log(opt.dryRun ? 'DRY-RUN — tidak ada yang ditulis' : 'Impor identitas siswa selesai');
  console.log(`  berkas        : ${opt.file}`);
  console.log(`  baris dibaca  : ${baris.length}`);
  console.log(`  cocok id      : ${stat.cocokId}`);
  console.log(`  cocok NIK     : ${stat.cocokNik}`);
  console.log(`  cocok nama    : ${stat.cocokNama}`);
  console.log(`  tidak cocok   : ${stat.tidakCocok}`);
  console.log(`  diperbarui    : ${stat.diperbarui}`);
  console.log(`  tanpa ubahan  : ${stat.tanpaPerubahan}`);
  if (stat.nikBentrok) console.log(`  NIK bentrok   : ${stat.nikBentrok} (dilewati, sudah dipakai siswa lain)`);
  if (kolomHilang.length) console.log(`  kolom hilang  : ${kolomHilang.join(', ')}`);

  console.log('\n  kolom (sheet terisi / kosong / tidak valid / diisi ke DB):');
  for (const e of PETA_SISWA.filter((x) => x.field)) {
    const s = statistik.get(e.field);
    console.log(
      `    ${e.field.padEnd(13)} ${String(s.terisi).padStart(4)} / ${String(s.kosong).padStart(4)} / ` +
        `${String(s.tidakValid).padStart(3)} / ${String(isiPer.get(e.field) ?? 0).padStart(4)}`,
    );
  }
  if (contoh.length) {
    console.log('\n  contoh perubahan:');
    for (const c of contoh) console.log(`    #${c.id} ${c.nama}: ${JSON.stringify(c.patch)}`);
  }
}

main()
  .catch((err) => {
    console.error(`Impor gagal: ${err instanceof Error ? err.message : err}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
