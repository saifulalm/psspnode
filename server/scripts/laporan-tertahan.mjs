#!/usr/bin/env node
/**
 * Laporan baris TERTahan — bahan keputusan pemilik data.
 *
 *   node scripts/laporan-tertahan.mjs --file <dataset_PSSP.csv> [--out <dir>]
 *
 * Skrip ini READ-ONLY: hanya membaca CSV dan database, lalu menulis laporan.
 * Tidak ada satu baris pun yang ditulis ke database.
 *
 * Laporan ini menjawab satu pertanyaan: **baris mana yang tidak ditulis, dan
 * apa yang harus diputuskan manusia untuk masing-masingnya.**
 *
 * Identitas mentah peserta (nama, NIK, email, rekening) TIDAK dicatat. Yang
 * dicatat: nomor baris, kategori alasan, dan ringkasan non-identitas.
 *
 * Keluaran:
 * - `<out>/baris-tertahan-<8 char sha>.md`   — tabel per kategori
 * - `<out>/baris-tertahan-<8 char sha>.json` — daftar nomor baris per kategori
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { parseCsv } from './lib/csv.mjs';
import { prepareState, rencanakanPspp } from './lib/impor-pssp.mjs';
import { PETA_PSSP, petaIndeks } from './lib/peta-kolom.mjs';

/**
 * Penjelasan tiap alasan penahanan — apa masalahnya dan apa keputusannya.
 *
 * Ditulis sebagai bahasa pemilik data, bukan bahasa implementasi.
 */
const PENJELASAN = {
  'tanpa-nama': {
    judul: 'Baris tanpa nama peserta',
    masalah:
      'Baris sumber hanya berisi kolom `id` dan `siswa_id` — tanpa nama. Tidak ada yang bisa dicocokkan.',
    keputusan: 'Tidak ada keputusan yang perlu diambil. Baris ini dilewati importer.',
  },
  'fallback-jenjang': {
    judul: 'Jenjang tidak cocok, memakai fallback',
    masalah:
      'Kombinasi (siswa, jenjang, kampus) tidak ditemukan di database. Impor memakai fallback "siswa ini punya tepat satu beasiswa dengan jenjang sama", yang bisa menunjuk beasiswa yang keliru.',
    keputusan:
      'Verifikasi manual: apakah baris ini sebenarnya memuat beasiswa yang sama dengan yang tercatat, atau beasiswa berbeda?',
  },
  'target-berulang': {
    judul: 'Satu baris beasiswa ditulis oleh lebih dari satu baris sumber',
    masalah:
      'Beberapa baris sumber menunjuk ID beasiswa yang sama. Kalau ditulis apa adanya, baris terakhir menimpa baris sebelumnya — hasil database bergantung pada urutan file.',
    keputusan:
      'Tentukan urutan penulisan yang benar, atau tentukan baris mana yang benar dan sisanya dibuang.',
  },
  'master-belum-ada': {
    judul: 'Kampus atau jurusan belum ada di master',
    masalah:
      'Nama kampus/jurusan di sumber tidak ada di tabel master. Jalur impor tidak pernah membuat master baru.',
    keputusan:
      'Tambahkan dulu ke master `universitas`/`jurusan` — termasuk jika penamaannya berbeda — lalu jalankan impor ulang.',
  },
  'nik-duplikat-sumber': {
    judul: 'NIK yang sama muncul di beberapa baris sumber',
    masalah:
      'Dua baris sumber memakai NIK identik, jadi NIK tidak bisa dipakai untuk menentukan siapa yang mana. Nama pada kedua baris berbeda.',
    keputusan: 'Tentukan baris mana yang benar, dan perbaiki NIK pada baris yang salah di sumber.',
  },
  'konflik-tulis-siswa': {
    judul: 'Dua baris sumber menulis kolom siswa yang sama dengan nilai berbeda',
    masalah:
      'Satu orang punya beberapa baris sumber (mis. S1 + S2). Dua baris itu mengisi kolom yang sama dengan nilai berbeda — misalnya `kabkota` "Kabupaten X" vs "Kota X".',
    keputusan: 'Tentukan nilai mana yang benar untuk kolom itu, lalu perbaiki di sumber.',
  },
  'jenjang-berbeda-kampus-sama': {
    judul: 'Jenjang berbeda pada kampus yang sama',
    masalah:
      'Siswa ini sudah punya beasiswa di kampus yang sama, tapi jenjangnya berbeda dari sumber. Sumber dan database berbeda label jenjang untuk baris yang mungkin sebenarnya sama.',
    keputusan:
      'Periksa apakah ini baris yang sama dengan label jenjang berbeda (kemungkinan) atau beasiswa kedua yang sah (butuh pembuatan baris baru).',
  },
  'nik-beda-nama': {
    judul: 'NIK dan nama menunjuk orang berbeda',
    masalah:
      'NIK sumber menunjuk satu orang, tapi nama sumber menunjuk orang lain di database. Menulisnya bisa menimpa data orang yang salah.',
    keputusan:
      'Tentukan orang yang benar: perbaiki NIK di sumber, atau perbaiki nama di sumber. Jangan biarkan keduanya salah.',
  },
  'email-bentrok-unik': {
    judul: 'Email sudah dipakai siswa lain',
    masalah:
      'Email pada baris ini sudah dimiliki siswa lain, dan `siswa.email` punya index unik. Menulisnya akan menggagalkan seluruh impor.',
    keputusan: 'Kosongkan email pada baris ini di sumber, atau perbaiki email yang bentrok.',
  },
  'nik-bentrok-unik': {
    judul: 'NIK sudah dipakai siswa lain',
    masalah:
      'NIK pada baris ini sudah dimiliki siswa lain, dan `siswa.nik` punya index unik. Menulisnya akan menggagalkan seluruh impor.',
    keputusan: 'Kosongkan NIK pada baris ini di sumber, atau perbaiki NIK yang bentrok.',
  },
  'nama-ambigu': {
    judul: 'Nama cocok dengan lebih dari satu siswa',
    masalah: 'Nama sumber cocok dengan beberapa baris di database, jadi targetnya tidak tunggal.',
    keputusan: 'Tentukan siswa yang benar lewat NIK atau atribut lain.',
  },
  'nik-ambigu': {
    judul: 'NIK cocok dengan lebih dari satu siswa',
    masalah: 'NIK sumber cocok dengan beberapa baris di database, jadi targetnya tidak tunggal.',
    keputusan: 'Perbaiki NIK di sumber supaya unik.',
  },
  'siswa-tidak-ditemukan': {
    judul: 'Peserta tidak ada di database',
    masalah:
      'Tidak ada siswa di database yang cocok dengan nama (atau NIK) pada baris ini, dan jalur impor tidak pernah membuat siswa baru.',
    keputusan:
      'Buat baris siswa-nya lebih dulu di aplikasi, lalu jalankan impor ulang. Jalur impor sengaja tidak membuat siswa baru.',
  },
  'tanpa-jenjang': {
    judul: 'Jenjang pendidikan kosong',
    masalah: 'Kolom `Jenjang Pendidikan` kosong di sumber, padahal `beasiswa.jenjang_pendidikan` tidak boleh kosong.',
    keputusan: 'Isi jenjang di sumber, atau putuskan nilai jenjang yang benar.',
  },
};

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
    console.error(
      'pemakaian: node scripts/laporan-tertahan.mjs --file <dataset_PSSP.csv> [--out <dir>]',
    );
    process.exit(2);
  }
  return opt;
}

const opt = bacaArgumen(process.argv.slice(2));
const isi = await readFile(opt.file, 'utf8');
const sha = createHash('sha256').update(isi).digest('hex');
const semua = parseCsv(isi.replace(/^\uFEFF/, ''));
const header = semua.shift();
const baris = semua.filter((r) => r.some((v) => String(v).trim() !== ''));

const prisma = new PrismaClient();
try {
  const siswa = await prisma.siswa.findMany({
    where: { deleted_at: null },
    select: {
      id: true, nama: true, nik: true, email: true, provinsi: true, kabkota: true,
      jkelamin: true, tanggallahir: true, notelp: true, alamat: true,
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

  const state = prepareState(
    siswa,
    beasiswa,
    universitas.map((u) => u.nama_universitas),
    jurusan.map((j) => ({ nama_universitas: j.universitas.nama_universitas, jurusan: j.jurusan })),
  );
  const { rencana, ringkas } = rencanakanPspp({ header, baris, state });

  const tertahan = rencana.filter((r) => r.aksi === 'ditahan');

  // Kelompokkan per alasan.
  const perAlasan = new Map();
  for (const r of tertahan) {
    const kunci = r.alasan ?? 'tidak-diproses';
    if (!perAlasan.has(kunci)) perAlasan.set(kunci, []);
    perAlasan.get(kunci).push(r);
  }

  const { indeks } = petaIndeks(header, PETA_PSSP, { pakaiPosisi: false });
  const ambil = (r, k) => String(r[indeks[k]] ?? '').trim();

  // --- JSON ---
  const json = {
    sumber: { berkas: path.basename(opt.file), sha256: sha, barisNonkosong: baris.length },
    ringkas,
    tertahan: [...perAlasan.entries()]
      .map(([alasan, daftar]) => ({
        alasan,
        jumlah: daftar.length,
        penjelasan: PENJELASAN[alasan] ?? null,
        baris: daftar.map((r) => r.baris),
        detail: daftar.map((r) => ({
          baris: r.baris,
          bukti: r.bukti ?? null,
          jenjang: ambil(baris[r.baris - 1], 'jenjang') || null,
          universitas: ambil(baris[r.baris - 1], 'universitas') || null,
          jurusan: ambil(baris[r.baris - 1], 'jurusan') || null,
        })),
      }))
      .sort((a, b) => b.jumlah - a.jumlah),
  };

  // --- Markdown ---
  const md = [];
  md.push('# Baris yang TERTahan — keputusan pemilik data');
  md.push('');
  md.push('Laporan ini **tidak memuat identitas peserta**: hanya nomor baris, kategori, dan ringkasan.');
  md.push('');
  md.push(`- Berkas sumber: \`${path.basename(opt.file)}\``);
  md.push(`- SHA-256 sumber: \`${sha}\``);
  md.push(`- Baris nonkosong: ${baris.length}`);
  md.push(`- Baris diproses: ${ringkas.diproses}`);
  md.push(`- **Baris tertahan: ${ringkas.ditahan}**`);
  md.push('');
  md.push('## Ringkasan per kategori');
  md.push('');
  md.push('| Kategori | Jumlah |');
  md.push('|---|---:|');
  for (const [alasan, daftar] of [...perAlasan.entries()].sort((a, b) => b[1].length - a[1].length)) {
    md.push(`| \`${alasan}\` | ${daftar.length} |`);
  }
  md.push('');

  for (const [alasan, daftar] of [...perAlasan.entries()].sort((a, b) => b[1].length - a[1].length)) {
    const info = PENJELASAN[alasan];
    md.push(`## ${info?.judul ?? alasan}`);
    md.push('');
    md.push(`**Alasan teknis:** \`${alasan}\` · **Jumlah:** ${daftar.length}`);
    md.push('');
    if (info) {
      md.push(`**Masalah.** ${info.masalah}`);
      md.push('');
      md.push(`**Keputusan yang dibutuhkan.** ${info.keputusan}`);
      md.push('');
    }
    md.push('| Baris | Bukti | Jenjang | Universitas | Jurusan |');
    md.push('|---:|---|---|---|---|');
    for (const r of daftar) {
      const raw = baris[r.baris - 1];
      md.push(
        `| ${r.baris} | ${r.bukti ?? '—'} | ${ambil(raw, 'jenjang') || '—'} | ` +
          `${ambil(raw, 'universitas') || '—'} | ${ambil(raw, 'jurusan') || '—'} |`,
      );
    }
    md.push('');
  }

  md.push('## Cara memproses keputusan');
  md.push('');
  md.push('1. Perbaiki sumber (CSV) atau master (`universitas`/`jurusan`) sesuai keputusan.');
  md.push('2. Catat nomor baris yang disetujui beserta alasannya di berkas keputusan:');
  md.push('   `server/data/keputusan-impor.json` (tidak masuk Git).');
  md.push('3. Jalankan ulang impor. Berkas keputusan terikat pada SHA-256 sumber —');
  md.push('   bila sumber berubah, keputusan lama tidak berlaku dan harus diulang.');
  md.push('');

  const dir = opt.out ?? path.resolve('laporan');
  await mkdir(dir, { recursive: true });
  const stem = path.join(dir, `baris-tertahan-${sha.slice(0, 8)}`);
  await writeFile(`${stem}.json`, JSON.stringify(json, null, 2), 'utf8');
  await writeFile(`${stem}.md`, md.join('\n'), 'utf8');

  console.log('laporan baris tertahan ditulis:');
  console.log(`  ${stem}.json`);
  console.log(`  ${stem}.md`);
  console.log(`  tertahan=${ringkas.ditahan} dari ${baris.length} baris nonkosong`);
  for (const [alasan, daftar] of [...perAlasan.entries()].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`  - ${alasan}: ${daftar.length}`);
  }
} finally {
  await prisma.$disconnect();
}
