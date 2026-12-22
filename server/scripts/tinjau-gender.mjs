#!/usr/bin/env node
/**
 * Skrip tinjauan gender — mempersingkat pengisian manual.
 *
 * LATAR BELAKANG
 * Dari 1.622 siswa, 1.249 belum punya `jkelamin` di sumber mana pun:
 * - `beasiswa.jenis_kelamin` hanya terisi 388 baris (373 siswa, sama persis
 *   dengan `siswa.jkelamin` — tidak ada tambahan),
 * - NIK di DB adalah data dummy berurutan (…0001, …0003) sehingga aturan
 *   digit ke-7 (perempuan = tanggal+40) TIDAK berlaku,
 * - 79 XLSX arsip & 69 berkas KTP tidak memuat gender yang bisa dibaca mesin
 *   (KTP berupa scan tanpa lapisan teks),
 * - inferensi dari nama depan hanya 90,9% akurat pada 9,8% cakupan —
 *   cukup untuk MENEBAK, tidak cukup untuk menulis otomatis.
 *
 * Karena itu skrip ini TIDAK mengubah DB. Ia menghasilkan berkas CSV
 * berurutan prioritas supaya admin bisa memverifikasi cepat, lalu
 * mengisinya lewat form siswa atau lewat `--terapkan`.
 *
 * PEMAKAIAN
 *   node scripts/tinjau-gender.mjs                    # tulis CSV tinjauan
 *   node scripts/tinjau-gender.mjs --terapkan         # isi dari CSV yang sudah dikoreksi
 *   node scripts/tinjau-gender.mjs --batas 200        # batasi jumlah baris
 */
import { PrismaClient } from '@prisma/client';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const prisma = new PrismaClient();
const AKAR = path.resolve(import.meta.dirname, '..');
const CSV = path.join(AKAR, 'reports', 'tinjauan-gender.csv');

/** Ambil argumen sederhana `--nama nilai` atau flag boolean. */
function arg(nama, bawaan = null) {
  const i = process.argv.indexOf(`--${nama}`);
  if (i === -1) return bawaan;
  const nilai = process.argv[i + 1];
  return nilai && !nilai.startsWith('--') ? nilai : true;
}

/** Nama depan ternormalisasi (kata pertama, hanya huruf). */
const depan = (nama) =>
  String(nama ?? '')
    .trim()
    .toLowerCase()
    .split(/\s+/)[0]
    ?.replace(/[^a-z]/g, '') ?? '';

/**
 * Nama belakang/marga ternormalisasi (kata terakhir, hanya huruf).
 *
 * Dipakai sebagai sinyal KEDUA: pada nama Papua/Indonesia marga sering
 * dipakai bersama lintas keluarga, sehingga marga yang konsisten satu
 * gender pada siswa berlabel menambah cakupan tebakan.
 */
const belakang = (nama) => {
  const kata = String(nama ?? '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  return kata.length > 1 ? kata[kata.length - 1].replace(/[^a-z]/g, '') : '';
};

/**
 * Bangun kamus gender dari siswa yang SUDAH berlabel.
 *
 * Menghasilkan dua kamus:
 * - `depan`: kata pertama → gender (akurasi uji-silang 90,9%).
 * - `belakang`: marga → gender (sinyal tambahan, keyakinan lebih rendah).
 *
 * Entri ambigu (muncul di kedua gender) DIBUANG — terbukti menimbulkan
 * salah tebak seperti "joan" (Pria) yang ditebak Wanita.
 */
async function kamusGender() {
  const berlabel = await prisma.siswa.findMany({
    where: { deleted_at: null, jkelamin: { not: null } },
    select: { nama: true, jkelamin: true },
  });

  const petaDepan = new Map();
  const petaBelakang = new Map();
  for (const s of berlabel) {
    const kd = depan(s.nama);
    if (kd) {
      const isi = petaDepan.get(kd) ?? { Pria: 0, Wanita: 0 };
      isi[s.jkelamin] += 1;
      petaDepan.set(kd, isi);
    }
    const kb = belakang(s.nama);
    if (kb) {
      const isi = petaBelakang.get(kb) ?? { Pria: 0, Wanita: 0 };
      isi[s.jkelamin] += 1;
      petaBelakang.set(kb, isi);
    }
  }

  /** Sisakan entri yang tegas satu gender saja. */
  const tegas = (peta) => {
    const hasil = new Map();
    for (const [k, isi] of peta) {
      if (isi.Pria > 0 && isi.Wanita > 0) continue;
      hasil.set(k, isi.Pria > 0 ? 'Pria' : 'Wanita');
    }
    return hasil;
  };

  return { depan: tegas(petaDepan), belakang: tegas(petaBelakang), jumlahLatih: berlabel.length };
}

/** CSV: kutip bila perlu. */
const sel = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Parser CSV sederhana (cukup untuk berkas yang skrip ini tulis sendiri). */
function bacaCsv(teks) {
  const baris = [];
  let isi = [];
  let buf = '';
  let dalamKutip = false;

  for (let i = 0; i < teks.length; i += 1) {
    const c = teks[i];
    if (dalamKutip) {
      if (c === '"' && teks[i + 1] === '"') {
        buf += '"';
        i += 1;
      } else if (c === '"') dalamKutip = false;
      else buf += c;
    } else if (c === '"') dalamKutip = true;
    else if (c === ',') {
      isi.push(buf);
      buf = '';
    } else if (c === '\n') {
      isi.push(buf);
      baris.push(isi);
      isi = [];
      buf = '';
    } else if (c !== '\r') buf += c;
  }
  if (buf || isi.length) {
    isi.push(buf);
    baris.push(isi);
  }
  return baris;
}

/** Mode 1: hasilkan CSV tinjauan. */
async function buatTinjauan() {
  const batas = Number(arg('batas', 0)) || 0;
  const { depan: kamusDepan, belakang: kamusBelakang, jumlahLatih } = await kamusGender();

  const tanpa = await prisma.siswa.findMany({
    where: { deleted_at: null, jkelamin: null },
    select: {
      id: true,
      nama: true,
      nik: true,
      provinsi: true,
      kabkota: true,
      email: true,
      beasiswaSiswa: {
        where: { deleted_at: null },
        select: { universitas: true, jenjang_pendidikan: true, negara: true },
        take: 1,
      },
    },
    orderBy: { nama: 'asc' },
  });

  const baris = tanpa.map((s) => {
    // Tebakan bertingkat: nama depan dulu (paling akurat), lalu marga.
    const tebakDepan = kamusDepan.get(depan(s.nama)) ?? '';
    const tebakBelakang = belakang(s.nama) ? kamusBelakang.get(belakang(s.nama)) ?? '' : '';
    const tebak = tebakDepan || tebakBelakang;

    return {
      siswa_id: String(s.id),
      nama: s.nama,
      tebakan: tebak,
      // "tinggi" = dari nama depan (uji-silang 90,9%).
      // "sedang" = dari marga saja (sinyal tambahan, wajib dicek).
      // "rendah" = tidak ada dasar.
      keyakinan: tebakDepan ? 'tinggi' : tebakBelakang ? 'sedang' : 'rendah',
      // Alasan tebakan — supaya admin tahu apa yang harus diverifikasi.
      dasar: tebakDepan ? 'nama depan' : tebakBelakang ? `marga "${belakang(s.nama)}"` : '',
      provinsi: s.provinsi ?? '',
      kabkota: s.kabkota ?? '',
      universitas: s.beasiswaSiswa[0]?.universitas ?? '',
      jenjang: s.beasiswaSiswa[0]?.jenjang_pendidikan ?? '',
      negara: s.beasiswaSiswa[0]?.negara ?? '',
      // Kolom yang DIISI ADMIN: Pria / Wanita (kosongkan bila ragu).
      gender_final: '',
    };
  });

  // Urutkan: keyakinan tertinggi dulu → admin dapat hasil terbanyak di awal.
  const bobot = { tinggi: 0, sedang: 1, rendah: 2 };
  baris.sort((a, b) =>
    bobot[a.keyakinan] === bobot[b.keyakinan]
      ? a.nama.localeCompare(b.nama)
      : bobot[a.keyakinan] - bobot[b.keyakinan],
  );

  const dipakai = batas ? baris.slice(0, batas) : baris;
  const header = Object.keys(baris[0] ?? { siswa_id: '', nama: '' });
  const teks =
    [header.join(','), ...dipakai.map((r) => header.map((h) => sel(r[h])).join(','))].join('\r\n') + '\r\n';

  await writeFile(CSV, teks, 'utf8');

  const tinggi = baris.filter((r) => r.keyakinan === 'tinggi').length;
  const sedang = baris.filter((r) => r.keyakinan === 'sedang').length;
  console.log(
    JSON.stringify(
      {
        berkas: CSV,
        siswa_tanpa_gender: baris.length,
        ditulis: dipakai.length,
        tebakan_nama_depan: tinggi,
        tebakan_marga: sedang,
        ada_tebakan: tinggi + sedang,
        perlu_manual: baris.length - tinggi - sedang,
        catatan:
          `Tebakan dibangun dari ${jumlahLatih} siswa berlabel. ` +
          'Kolom "dasar" menjelaskan asal tebakan. Isi gender_final lalu jalankan --terapkan.',
      },
      null,
      2,
    ),
  );
}

/** Mode 2: terapkan hasil koreksi dari CSV. */
async function terapkan() {
  const teks = await readFile(CSV, 'utf8');
  const [header, ...baris] = bacaCsv(teks);
  const iId = header.indexOf('siswa_id');
  const iGender = header.indexOf('gender_final');

  if (iId === -1 || iGender === -1) {
    throw new Error('CSV tidak memuat kolom siswa_id / gender_final.');
  }

  let diisi = 0;
  let dilewati = 0;
  for (const r of baris) {
    const nilai = String(r[iGender] ?? '').trim();
    if (nilai !== 'Pria' && nilai !== 'Wanita') {
      if (nilai) dilewati += 1;
      continue;
    }
    // Hanya mengisi yang MASIH kosong — tidak menimpa data yang sudah ada.
    const hasil = await prisma.siswa.updateMany({
      where: { id: BigInt(r[iId]), jkelamin: null, deleted_at: null },
      data: { jkelamin: nilai },
    });
    if (hasil.count) diisi += 1;
  }

  console.log(JSON.stringify({ diisi, dilewati_nilai_tidak_sah: dilewati, berkas: CSV }, null, 2));
}

const mode = arg('terapkan', false);
try {
  if (mode) await terapkan();
  else await buatTinjauan();
} finally {
  await prisma.$disconnect();
}
