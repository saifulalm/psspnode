import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

/**
 * Impor dataset staging beasiswa (CSV) ke database.
 *
 * Sumber data: satu baris header, satu baris peta nama kolom, lalu data.
 * Impor bersifat idempoten: primary key mengikuti `id`/`siswa_id` dari CSV,
 * universitas dicocokkan lewat nama, jurusan lewat (universitas, jurusan).
 *
 * Pemakaian:
 *   node scripts/import-staging.mjs --file "D:/path/dataset_beasiswa.csv"
 *   node scripts/import-staging.mjs --file ... --dry-run
 */

const prisma = new PrismaClient();

/** Parser CSV RFC 4180 sederhana: kutip, koma, dan baris baru di dalam kutip. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let dalamKutip = false;

  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (dalamKutip) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          dalamKutip = false;
        }
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"') {
      dalamKutip = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\r') {
      continue;
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const BULAN = {
  januari: 0, februari: 1, maret: 2, april: 3, mei: 4, juni: 5,
  juli: 6, agustus: 7, september: 8, oktober: 9, november: 10, desember: 11,
};

/** "25 Juni 2025" / "2025-06-25" / "25/06/2025" -> Date, selain itu null. */
function parseTanggal(nilai) {
  const teks = (nilai ?? '').trim();
  if (!teks) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(teks);
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));

  const panjang = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec(teks);
  if (panjang) {
    const bulan = BULAN[panjang[2].toLowerCase()];
    if (bulan !== undefined) return new Date(Number(panjang[3]), bulan, Number(panjang[1]));
  }

  const pendek = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(teks);
  if (pendek) return new Date(Number(pendek[3]), Number(pendek[2]) - 1, Number(pendek[1]));

  return null;
}

function parseTahun(nilai) {
  const cocok = /(\d{4})/.exec((nilai ?? '').trim());
  return cocok ? Number(cocok[1]) : null;
}

function parseAngka(nilai) {
  const teks = (nilai ?? '').trim().replace(',', '.');
  if (!teks) return null;
  const angka = Number(teks);
  return Number.isFinite(angka) ? angka : null;
}

function rapi(nilai) {
  const teks = (nilai ?? '').replace(/\s+/g, ' ').trim();
  return teks === '' ? null : teks;
}

function rapiBaris(nilai) {
  const teks = (nilai ?? '').replace(/\r\n/g, '\n').trim();
  return teks === '' ? null : teks;
}

function jenisKelamin(nilai) {
  const teks = rapi(nilai)?.toLowerCase();
  if (teks === 'pria') return 'Pria';
  if (teks === 'wanita') return 'Wanita';
  return null;
}

function tepatWaktu(nilai) {
  const teks = rapi(nilai)?.toLowerCase();
  if (!teks) return null;
  if (teks === 'ya' || teks === 'y') return 'Ya';
  if (teks === 'tidak') return 'Tidak';
  return null;
}

function kunci(nilai) {
  return (nilai ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Ubah baris CSV menjadi objek domain. */
function petaBaris(baris, index) {
  const ambil = (nama) => {
    const kolom = index[nama];
    return kolom === undefined ? '' : (baris[kolom] ?? '');
  };

  const universitas = rapi(ambil('Universitas'));
  const jurusan = rapi(ambil('Jurusan (Indonesia)')) ?? rapi(ambil('Jurusan'));
  const emailPribadi = rapi(ambil('Email Pribadi'));
  const nik = rapi(ambil('NIK'));
  const siswaId = Number(ambil('siswa_id'));
  const timestamp = parseTanggal(ambil('Timestamp')) ?? new Date();

  return {
    beasiswaId: Number(ambil('id')),
    siswa: {
      id: siswaId,
      nama: rapi(ambil('Nama Siswa')) ?? `Siswa ${siswaId}`,
      nik: nik === '-' || !/^\d{6,}$/.test(nik ?? '') ? null : nik,
      jkelamin: jenisKelamin(ambil('Jenis Kelamin')),
      tanggallahir: parseTanggal(ambil('Tanggal Lahir')),
      email: emailPribadi ?? `siswa${siswaId}@staging.pssp.ac.id`,
      provinsi: rapi(ambil('Provinsi')),
    },
    universitas: universitas
      ? {
          nama_universitas: universitas,
          negara: rapi(ambil('Negara')),
          negara_bagian: rapi(ambil('Negara Bagian')),
          website_universitas: rapi(ambil('Website Universitas')),
          alamat_pos_universitas: rapi(ambil('Alamat Universitas')),
          status_universitas: rapi(ambil('Status Universitas')),
        }
      : null,
    jurusan,
    beasiswa: {
      siswa_id: siswaId,
      nama_siswa: rapi(ambil('Nama Siswa')),
      nik,
      jenis_kelamin: jenisKelamin(ambil('Jenis Kelamin')),
      provinsi: rapi(ambil('Provinsi')),
      asal_daerah: rapi(ambil('Asal Daerah')),
      negara: rapi(ambil('Negara')),
      negara_bagian: rapi(ambil('Negara Bagian')),
      universitas,
      jurusan,
      jenjang_pendidikan: rapi(ambil('Jenjang Pendidikan')),
      status_siswa: rapi(ambil('Status Siswa')),
      ipk: parseAngka(ambil('IPK')),
      ip_semester_terakhir: parseAngka(ambil('IP Semester Terakhir')),
      informasi_periode_ipk: rapi(ambil('Periode Transkrip Terakhir')),
      rekomendasi: rapiBaris(ambil('Rekomendasi')),
      tahun_dimulai_beasiswa: parseTahun(ambil('Tahun Mulai Beasiswa')),
      tahun_akhir_beasiswa: parseTahun(ambil('Tahun Akhir Beasiswa')),
      estimasi_kelulusan: parseTahun(ambil('Estimasi Kelulusan')),
      kelulusan_tepat_waktu: tepatWaktu(ambil('Kelulusan Tepat Waktu')),
      status_universitas: rapi(ambil('Status Universitas')),
      status_beasiswa: rapi(ambil('Status Beasiswa')),
      tanggal_release_transkrip: parseTanggal(ambil('Tanggal Rilis Transkrip')),
      mata_uang: rapi(ambil('Mata Uang')),
      biaya_hidup: parseAngka(ambil('Biaya Hidup')),
      biaya_pendidikan: parseAngka(ambil('Biaya Pendidikan')),
      norek_siswa: rapiBaris(ambil('Nomor Rekening Siswa')),
      norek_universitas: rapiBaris(ambil('Nomor Rekening Universitas')),
      website_universitas: rapi(ambil('Website Universitas')),
      catatan_evaluasi_transkrip_khs: rapiBaris(ambil('Catatan Status Siswa')),
      keterangan: rapiBaris(ambil('Hasil Evaluasi Akademik')),
      notes: rapiBaris(ambil('Status Akademik')),
      email_akademik: rapi(ambil('Email Akademik')),
      created_at: timestamp,
      updated_at: timestamp,
      deleted_at: null,
    },
  };
}

function resolveCsvPath(file) {
  const kandidat = isAbsolute(file)
    ? [file]
    : [resolve(file), ...(process.env.INIT_CWD ? [resolve(process.env.INIT_CWD, file)] : [])];
  const ketemu = kandidat.find((path) => existsSync(path));
  if (ketemu) return ketemu;
  throw new Error(`File CSV tidak ditemukan. Dicoba: ${kandidat.join(' | ')}`);
}

export async function importStaging({ file, dryRun = false }) {
  const teks = await readFile(resolveCsvPath(file), 'utf8');
  const semua = parseCsv(teks.replace(/^\uFEFF/, ''));
  if (semua.length < 2) throw new Error('CSV kosong atau tanpa header');

  const index = Object.fromEntries(semua[0].map((nama, i) => [nama, i]));

  // Baris kedua adalah peta nama kolom (mis. siswa_id), bukan data.
  const data = semua
    .slice(2)
    .filter((baris) => baris.length > 1 && /^\d+$/.test((baris[0] ?? '').trim()));

  if (data.length === 0) throw new Error('Tidak ada baris data di CSV');

  const peta = data.map((baris, i) => {
    const item = petaBaris(baris, index);
    if (!Number.isFinite(item.beasiswaId) || !Number.isFinite(item.siswa.id)) {
      throw new Error(`Baris data ke-${i + 3} tidak punya id/siswa_id yang sah`);
    }
    return item;
  });

  const universitasUnik = new Map();
  const jurusanUnik = new Map();
  const nikDipakai = new Set();
  for (const item of peta) {
    if (item.universitas) {
      const kunciUni = kunci(item.universitas.nama_universitas);
      if (!universitasUnik.has(kunciUni)) universitasUnik.set(kunciUni, item.universitas);
    }
    if (item.universitas && item.jurusan) {
      jurusanUnik.set(`${kunci(item.universitas.nama_universitas)}|${kunci(item.jurusan)}`, true);
    }
    if (item.siswa.nik) {
      if (nikDipakai.has(item.siswa.nik)) item.siswa.nik = null;
      else nikDipakai.add(item.siswa.nik);
    }
  }

  const ringkas = {
    siswa: new Set(peta.map((item) => item.siswa.id)).size,
    beasiswa: peta.length,
    universitas: universitasUnik.size,
    jurusan: jurusanUnik.size,
  };

  if (dryRun) return ringkas;

  // 1. Universitas mitra.
  const idUniversitas = new Map();
  const sekarang = new Date();
  for (const [kunciUni, uni] of universitasUnik) {
    const ada = await prisma.universitas.findFirst({
      where: { nama_universitas: uni.nama_universitas, deleted_at: null },
      select: { id: true },
    });
    if (ada) {
      await prisma.universitas.update({
        where: { id: ada.id },
        data: { ...uni, updated_at: sekarang },
      });
      idUniversitas.set(kunciUni, ada.id);
    } else {
      const baru = await prisma.universitas.create({
        data: { ...uni, dientry_oleh: 'import-staging', created_at: sekarang, updated_at: sekarang },
        select: { id: true },
      });
      idUniversitas.set(kunciUni, baru.id);
    }
  }

  // 2. Jurusan per universitas.
  let jurusanDibuat = 0;
  for (const kunciJurusan of jurusanUnik.keys()) {
    const [kunciUni, ...sisa] = kunciJurusan.split('|');
    const namaJurusan = sisa.join('|');
    const universitasId = idUniversitas.get(kunciUni);
    if (!universitasId) continue;

    const item = peta.find(
      (baris) =>
        baris.universitas &&
        kunci(baris.universitas.nama_universitas) === kunciUni &&
        kunci(baris.jurusan) === namaJurusan,
    );
    if (!item) continue;

    const ada = await prisma.jurusan.findFirst({
      where: { universitas_id: universitasId, jurusan: item.jurusan, deleted_at: null },
      select: { id: true },
    });
    if (!ada) {
      await prisma.jurusan.create({
        data: {
          universitas_id: universitasId,
          jurusan: item.jurusan,
          created_at: sekarang,
          updated_at: sekarang,
        },
      });
      jurusanDibuat += 1;
    }
  }
  ringkas.jurusan = jurusanDibuat;

  // 3. Siswa (id mengikuti CSV supaya impor bisa diulang).
  const siswaTerlihat = new Set();
  let siswaDitulis = 0;
  for (const item of peta) {
    const { id, ...dataSiswa } = item.siswa;
    if (siswaTerlihat.has(id)) continue;
    siswaTerlihat.add(id);
    const idBig = BigInt(id);
    const ada = await prisma.siswa.findUnique({ where: { id: idBig } });
    if (ada) {
      await prisma.siswa.update({
        where: { id: idBig },
        data: { ...dataSiswa, updated_at: sekarang },
      });
    } else {
      await prisma.siswa.create({
        data: {
          id: idBig,
          ...dataSiswa,
          dientry_oleh: 'import-staging',
          created_at: sekarang,
          updated_at: sekarang,
        },
      });
    }
    siswaDitulis += 1;
  }
  ringkas.siswa = siswaDitulis;

  // 4. Beasiswa.
  for (const item of peta) {
    const idBig = BigInt(item.beasiswaId);
    await prisma.beasiswa.upsert({
      where: { id: idBig },
      create: { id: idBig, ...item.beasiswa },
      update: item.beasiswa,
    });
  }

  return ringkas;
}

const argumen = process.argv.slice(2);
const fileArg = argumen.indexOf('--file');
const file = fileArg >= 0 ? argumen[fileArg + 1] : null;

if (!file) {
  console.error('Pemakaian: node scripts/import-staging.mjs --file "path/ke/dataset.csv" [--dry-run]');
  process.exit(1);
}

try {
  const hasil = await importStaging({ file, dryRun: argumen.includes('--dry-run') });
  console.log('Impor staging selesai:', JSON.stringify(hasil));
  process.exit(0);
} catch (error) {
  console.error('Impor staging gagal:', error);
  process.exit(1);
} finally {
  await prisma.$disconnect();
}
