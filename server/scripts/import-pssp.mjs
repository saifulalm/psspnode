/**
 * Impor dataset PSSP (`dataset_PSSP.csv`) ke database.
 *
 * Sumber: satu baris header (91 kolom) + satu baris per (siswa x jenjang).
 * Bagian pertama (kolom 0-46) berisi data siswa/beasiswa; bagian dokumen dan
 * transkrip (kolom 47+) diabaikan pada jalur ini.
 *
 *   node scripts/import-pssp.mjs --file <path.csv> [--jalankan] [--keputusan <json>]
 *
 * ATURAN PENTING
 * - Tanpa `--jalankan`, skrip hanya MENGHITUNG (dry-run). Tidak ada satu baris
 *   pun yang ditulis. Meny-chip `--jalankan` berarti menulis ke database.
 * - Menulis hanya boleh ke database `pssp_v2` (produksi, tahap terpisah) atau
 *   `pssp_v2_import_test` (salinan uji). Database lain — termasuk `pssp_v2_test`
 *   yang dipakai suite vitest — ditolak.
 * - Baris yang ditahan perencana hanya boleh ditulis bila pemilik data
 *   menandainya di berkas keputusan, dan SHA-256 sumber pada berkas itu harus
 *   cocok dengan sumber yang sedang diimpor.
 * - Semua mutasi + `audit_log` + `app_logs` ditulis dalam SATU transaksi.
 *   Kegagalan apa pun membatalkan seluruh impor, bukan sebagian.
 * - Master `universitas`/`jurusan` tidak pernah dibuat baru pada jalur ini.
 * - `backfillJenjang()` TIDAK dijalankan: data audit menunjukkan tidak ada
 *   kolom `jenjang` yang kosong pada pembayaran/dokumen/dokumen_upload. Fungsi
 *   itu tidak dipanggil dari jalur ini; flag `--backfill` sengaja dihapus
 *   karena sebelumnya hanya mencetak peringatan tanpa melakukan apa pun.
 *
 * Aturan identitas dan target dijelaskan di
 * docs/superpowers/specs/2026-12-12-impor-staging-pssp-design.md
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { parseCsv } from './lib/csv.mjs';
import { bacaKeputusan, PATH_DEFAULT, bolehTulis } from './lib/keputusan-impor.mjs';
import { prepareState, rencanakanPspp } from './lib/impor-pssp.mjs';
import { auditDanTerapkan, bacaNamaDatabase } from './lib/jalur-tulis.mjs';

const prisma = new PrismaClient();

const args = process.argv.slice(2);
const opt = { file: null, jalankan: false, keputusan: null };
for (let i = 0; i < args.length; i += 1) {
  const a = args[i];
  if (a === '--file') opt.file = args[++i];
  else if (a === '--jalankan') opt.jalankan = true;
  else if (a === '--keputusan') opt.keputusan = args[++i];
  else {
    console.error(`argumen tidak dikenal: ${a}`);
    process.exit(2);
  }
}
if (!opt.file) {
  console.error(
    'pemakaian: node scripts/import-pssp.mjs --file <dataset_PSSP.csv> [--jalankan] [--keputusan <json>]',
  );
  process.exit(2);
}

/** Database yang boleh disentuh oleh jalur tulis. */
const DB_DIBOLEHKAN = ['pssp_v2', 'pssp_v2_import_test'];

/** Baca seluruh data yang dibutuhkan perencana dari database. */
async function bacaState() {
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

async function main() {
  const isi = await readFile(opt.file, 'utf8');
  const sha = createHash('sha256').update(isi).digest('hex');

  const semua = parseCsv(isi.replace(/^\uFEFF/, ''));
  const header = semua.shift() ?? [];
  const baris = semua.filter((r) => r.some((v) => String(v).trim() !== ''));

  const state = await bacaState();
  const { rencana, ringkas } = rencanakanPspp({ header, baris, state });

  console.log('Rekonsiliasi');
  console.log(`  sumber sha256      : ${sha}`);
  console.log(`  baris nonkosong    : ${baris.length}`);
  console.log(`  diproses           : ${ringkas.diproses}`);
  console.log(`  ditahan            : ${ringkas.ditahan}`);
  console.log(`  dilewati          : ${ringkas.dilewati}`);
  for (const [alasan, jumlah] of Object.entries(ringkas.alasan).sort((a, b) => b[1] - a[1])) {
    console.log(`    - ${alasan}: ${jumlah}`);
  }

  if (!opt.jalankan) {
    console.log('');
    console.log('DRY-RUN — tidak ada yang ditulis. Tambahkan --jalankan untuk menulis.');
    return;
  }

  // --- Pengaman nama database ---
  const namaDb = await bacaNamaDatabase(prisma);
  if (!DB_DIBOLEHKAN.includes(namaDb)) {
    throw new Error(
      `jalur tulis ditolak: nama database "${namaDb}" tidak ada di daftar yang diizinkan ` +
        `(${DB_DIBOLEHKAN.join(', ')})`,
    );
  }
  console.log('');
  console.log(`Menulis ke database: ${namaDb}`);

  // --- Berkas keputusan pemilik ---
  const pathKeputusan = opt.keputusan ?? PATH_DEFAULT;
  const { disetujui, meta } = await bacaKeputusan(pathKeputusan, sha);
  console.log(`  keputusan          : ${pathKeputusan}`);
  console.log(
    `  disetujui oleh     : ${meta.disetujuiOleh ?? '(tidak diisi)'} pada ${meta.disetujuiPada ?? '(tidak diisi)'}`,
  );

  const { lolos, ditolak } = bolehTulis(rencana, disetujui);
  console.log(`  baris ditulis      : ${lolos.length}`);
  console.log(`  baris ditolak      : ${ditolak.length}`);

  // --- Terapkan dalam satu transaksi ---
  const hasil = await auditDanTerapkan(prisma, lolos, { namaDb });
  console.log('');
  console.log('Impor selesai');
  console.log(`  siswa diperbarui   : ${hasil.siswaDiperbarui}`);
  console.log(`  beasiswa diperbarui: ${hasil.beasiswaDiperbarui}`);
  console.log(`  baris audit        : ${hasil.jumlahAudit}`);
}

main()
  .catch((err) => {
    console.error(`Impor gagal: ${err instanceof Error ? err.message : err}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
