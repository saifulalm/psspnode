/**
 * Impor dataset PSSP (dataset_PSSP.csv) ke database.
 *
 * Sumber: satu baris header (91 kolom) + satu baris per (siswa x jenjang).
 * Bagian pertama (kolom 0-46) berisi data siswa/beasiswa; bagian dokumen dan
 * transkrip (kolom 47+) kosong pada dataset ini.
 *
 *   node scripts/import-pssp.mjs --file <path.csv> [--dry-run] [--skip-backfill]
 *
 * Sifat impor:
 * - idempoten: siswa dicocokkan lewat NIK lalu nama, beasiswa lewat
 *   (siswa, jenjang, universitas); menjalankan ulang hanya memperbarui.
 * - nilai kosong pada CSV tidak menimpa data yang sudah ada.
 * - setelah impor, kolom `jenjang` pada pembayaran/dokumen/dokumen_upload diisi
 *   dari beasiswa siswa (tahun akademik dipakai untuk memilih jenjang bila
 *   siswa punya lebih dari satu).
 */
import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { kunciNama, parseAngka, parseCsv, parseTanggal } from './lib/csv.mjs';

const prisma = new PrismaClient();

const args = process.argv.slice(2);
const opt = { file: null, dryRun: false, skipBackfill: false };
for (let i = 0; i < args.length; i += 1) {
  const a = args[i];
  if (a === '--file') opt.file = args[++i];
  else if (a === '--dry-run') opt.dryRun = true;
  else if (a === '--skip-backfill') opt.skipBackfill = true;
  else {
    console.error(`argumen tidak dikenal: ${a}`);
    process.exit(2);
  }
}
if (!opt.file) {
  console.error('pemakaian: node scripts/import-pssp.mjs --file <dataset_PSSP.csv> [--dry-run]');
  process.exit(2);
}

const HEADER_WAJIB = ['Nama Siswa', 'NIK', 'Jenjang Pendidikan', 'Universitas', 'Jurusan'];
const KOLOM = {
  nama: 2, nik: 3, tanggalLahir: 4, jenisKelamin: 5, provinsi: 6, asalDaerah: 7,
  jenjang: 8, degreeEn: 9, universitas: 10, negaraBagian: 11, statusSiswa: 12, negara: 13,
  email: 14, emailAkademik: 15, jurusan: 16, jurusanIndo: 17, catatanStatus: 18,
  tanggalTranskrip: 19, periodeTranskrip: 20, ipSemester: 21, ipk: 22,
  tahunMulai: 23, tahunAkhir: 24, estimasiKelulusan: 25, tanggalLulus: 26,
  tepatWaktu: 27, invoice: 28, invoiceTerbaru: 29, programBeasiswa: 30,
  hasilEvaluasi: 31, rekomendasi: 32, website: 33, mataUang: 34,
  biayaHidup: 35, biayaPendidikan: 36, norekSiswa: 37, alamatUniversitas: 38,
  norekUniversitas: 39, statusBeasiswa: 40, sksDitempuh: 41, sksLulus: 42,
  statusAkademik: 43, finalTranscript: 44, ijazah: 45, panduanKurikulum: 46,
};

const DEGREE_EN = {
  S1: "Bachelor's Degree",
  S2: "Master's Degree",
  S3: 'Doctoral Degree',
  D3: 'Diploma (D3)',
  D4: 'Applied Bachelor (D4)',
  Profesi: 'Professional Degree',
  Lisensi: 'Licensure',
  'Associate Degree': 'Associate Degree',
};

const KANONIK = [
  [/^S1\b/, 'S1'],
  [/^S2\b/, 'S2'],
  [/^S3\b/, 'S3'],
  [/^D3\b/, 'D3'],
  [/^D4\b/, 'D4'],
  [/^Profesi/i, 'Profesi'],
  [/^Lisensi/i, 'Lisensi'],
  [/^Associate/i, 'Associate Degree'],
];

export function jenjangKanonik(jenjang) {
  const teks = String(jenjang ?? '').trim();
  if (!teks) return 'Lainnya';
  for (const [pola, kode] of KANONIK) if (pola.test(teks)) return kode;
  return 'Lainnya';
}

const teks = (v) => {
  const s = String(v ?? '').trim();
  return s ? s : null;
};
const angka = (v) => {
  const n = parseAngka(v);
  return n === null ? null : n;
};
const bulat = (v) => {
  const n = angka(v);
  return n === null ? null : Math.round(n);
};

/** Hanya nilai yang tidak kosong — supaya impor ulang tidak menghapus data. */
function tanpaKosong(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) if (v !== null && v !== undefined && v !== '') out[k] = v;
  return out;
}

const stat = {
  baris: 0,
  siswaBaru: 0,
  siswaNIK: 0,
  siswaNama: 0,
  beasiswaBaru: 0,
  beasiswaUpdate: 0,
  universitasBaru: 0,
  jurusanBaru: 0,
  emailBentrok: 0,
  tanpaJenjang: 0,
  jenjang: new Map(),
};

function hitungJenjang(j) {
  const kunci = teks(j) ?? '(kosong)';
  stat.jenjang.set(kunci, (stat.jenjang.get(kunci) ?? 0) + 1);
}

async function main() {
  const csv = await readFile(opt.file, 'utf8');
  const semua = parseCsv(csv);
  const header = semua.shift() ?? [];
  for (const nama of HEADER_WAJIB) {
    if (!header.includes(nama)) throw new Error(`kolom "${nama}" tidak ada di header CSV`);
  }
  const data = semua.filter((r) => r.some((v) => String(v).trim() !== ''));

  const universitasCache = new Map();
  const jurusanCache = new Map();
  const emailTerpakai = new Set(
    (await prisma.siswa.findMany({ where: { email: { not: null } }, select: { email: true, id: true } }))
      .map((s) => String(s.email).toLowerCase()),
  );

  for (const r of data) {
    stat.baris += 1;
    const nama = teks(r[KOLOM.nama]);
    if (!nama) continue;
    const nik = teks(r[KOLOM.nik]);
    const jenjang = teks(r[KOLOM.jenjang]);
    hitungJenjang(jenjang);
    if (!jenjang) stat.tanpaJenjang += 1;

    const namaUniv = teks(r[KOLOM.universitas]);
    let universitasId = null;
    if (namaUniv) {
      const kunci = namaUniv.toLowerCase();
      universitasId = universitasCache.get(kunci) ?? null;
      if (!universitasId) {
        const ada = await prisma.universitas.findFirst({
          where: { nama_universitas: { equals: namaUniv, mode: 'insensitive' }, deleted_at: null },
          select: { id: true },
        });
        if (ada) universitasId = ada.id;
        else if (!opt.dryRun) {
          const baru = await prisma.universitas.create({
            data: tanpaKosong({
              nama_universitas: namaUniv,
              negara: teks(r[KOLOM.negara]),
              negara_bagian: teks(r[KOLOM.negaraBagian]),
              website_universitas: teks(r[KOLOM.website]),
              alamat_universitas: teks(r[KOLOM.alamatUniversitas]),
              norek_universitas: teks(r[KOLOM.norekUniversitas]),
            }),
            select: { id: true },
          });
          universitasId = baru.id;
          stat.universitasBaru += 1;
        } else {
          stat.universitasBaru += 1;
          universitasId = -1n;
        }
        if (universitasId) universitasCache.set(kunci, universitasId);
      }
    }

    const namaJurusan = teks(r[KOLOM.jurusan]);
    let jurusan = null;
    if (namaJurusan) {
      jurusan = namaJurusan;
      if (universitasId && universitasId > 0n) {
        const kunci = `${universitasId}|${namaJurusan.toLowerCase()}`;
        if (!jurusanCache.has(kunci)) {
          const ada = await prisma.jurusan.findFirst({
            where: { universitas_id: universitasId, jurusan: { equals: namaJurusan, mode: 'insensitive' }, deleted_at: null },
            select: { id: true },
          });
          if (ada) jurusanCache.set(kunci, ada.id);
          else if (!opt.dryRun) {
            const baru = await prisma.jurusan.create({
              data: { universitas_id: universitasId, jurusan: namaJurusan, panduan_kurikulum: teks(r[KOLOM.panduanKurikulum]) },
              select: { id: true },
            });
            jurusanCache.set(kunci, baru.id);
            stat.jurusanBaru += 1;
          } else {
            stat.jurusanBaru += 1;
          }
        }
      }
    }

    let siswa = nik
      ? await prisma.siswa.findUnique({ where: { nik }, select: { id: true, nama: true, email: true } })
      : null;
    if (siswa) stat.siswaNIK += 1;
    if (!siswa) {
      siswa = await prisma.siswa.findFirst({
        where: { nama: { equals: nama, mode: 'insensitive' } },
        select: { id: true, nama: true, email: true },
      });
      if (siswa) stat.siswaNama += 1;
    }

    const emailBaru = teks(r[KOLOM.email]);
    const emailSendiri = Boolean(emailBaru && siswa?.email && siswa.email.toLowerCase() === emailBaru.toLowerCase());
    const emailBoleh = Boolean(emailBaru && (emailSendiri || !emailTerpakai.has(emailBaru.toLowerCase())));
    if (emailBaru && !emailBoleh) stat.emailBentrok += 1;
    const dataSiswa = tanpaKosong({
      nik,
      email: emailBoleh ? emailBaru : null,
      jkelamin: teks(r[KOLOM.jenisKelamin]) === 'Wanita' ? 'Wanita' : teks(r[KOLOM.jenisKelamin]) === 'Pria' ? 'Pria' : null,
      tanggallahir: parseTanggal(r[KOLOM.tanggalLahir]),
      provinsi: teks(r[KOLOM.provinsi]),
    });

    if (!siswa) {
      stat.siswaBaru += 1;
      if (!opt.dryRun) {
        siswa = await prisma.siswa.create({
          data: { nama, ...dataSiswa },
          select: { id: true, nama: true, email: true },
        });
        if (siswa.email) emailTerpakai.add(String(siswa.email).toLowerCase());
      } else {
        siswa = { id: -1n, nama, email: null };
      }
    } else if (!opt.dryRun && Object.keys(dataSiswa).length) {
      await prisma.siswa.update({ where: { id: siswa.id }, data: dataSiswa });
      if (dataSiswa.email) emailTerpakai.add(dataSiswa.email.toLowerCase());
    }

    const dataBeasiswa = tanpaKosong({
      nama_siswa: nama,
      nik,
      jenis_kelamin: dataSiswa.jkelamin ?? null,
      provinsi: teks(r[KOLOM.provinsi]),
      asal_daerah: teks(r[KOLOM.asalDaerah]),
      negara: teks(r[KOLOM.negara]),
      negara_bagian: teks(r[KOLOM.negaraBagian]),
      universitas: namaUniv,
      jurusan,
      jenjang_pendidikan: jenjang,
      degree_en: teks(r[KOLOM.degreeEn]) ?? DEGREE_EN[jenjangKanonik(jenjang)] ?? null,
      jurusan_indo: teks(r[KOLOM.jurusanIndo]),
      status_siswa: teks(r[KOLOM.statusSiswa]),
      ipk: angka(r[KOLOM.ipk]),
      ip_semester_terakhir: angka(r[KOLOM.ipSemester]),
      informasi_periode_ipk: teks(r[KOLOM.periodeTranskrip]),
      rekomendasi: teks(r[KOLOM.rekomendasi]),
      tahun_dimulai_beasiswa: bulat(r[KOLOM.tahunMulai]),
      tahun_akhir_beasiswa: bulat(r[KOLOM.tahunAkhir]),
      estimasi_kelulusan: bulat(r[KOLOM.estimasiKelulusan]),
      kelulusan_tepat_waktu: (() => {
        const v = teks(r[KOLOM.tepatWaktu]);
        if (!v) return null;
        return /^y(a)?$/i.test(v) ? 'Ya' : /^t/i.test(v) ? 'Tidak' : null;
      })(),
      status_beasiswa: teks(r[KOLOM.statusBeasiswa]),
      tanggal_release_transkrip: parseTanggal(r[KOLOM.tanggalTranskrip]),
      mata_uang: teks(r[KOLOM.mataUang]),
      biaya_hidup: angka(r[KOLOM.biayaHidup]),
      biaya_pendidikan: angka(r[KOLOM.biayaPendidikan]),
      norek_siswa: teks(r[KOLOM.norekSiswa]),
      norek_universitas: teks(r[KOLOM.norekUniversitas]),
      website_universitas: teks(r[KOLOM.website]),
      email_akademik: teks(r[KOLOM.emailAkademik]),
      program_beasiswa: teks(r[KOLOM.programBeasiswa]),
      catatan_status_siswa: teks(r[KOLOM.catatanStatus]),
      tanggal_lulus: parseTanggal(r[KOLOM.tanggalLulus]),
      hasil_evaluasi: teks(r[KOLOM.hasilEvaluasi]),
      invoice_terakhir: teks(r[KOLOM.invoice]),
      total_sks_ditempuh: bulat(r[KOLOM.sksDitempuh]),
      total_sks_lulus: bulat(r[KOLOM.sksLulus]),
      status_akademik: teks(r[KOLOM.statusAkademik]),
      final_transcript: teks(r[KOLOM.finalTranscript]),
      ijazah_diploma: teks(r[KOLOM.ijazah]),
      panduan_kurikulum: teks(r[KOLOM.panduanKurikulum]),
      invoice_terbaru: teks(r[KOLOM.invoiceTerbaru]),
    });

    if (siswa.id < 0n) {
      stat.beasiswaBaru += 1;
      continue;
    }

    const milikSiswa = await prisma.beasiswa.findMany({
      where: { siswa_id: siswa.id, deleted_at: null },
      select: { id: true, jenjang_pendidikan: true, universitas: true },
    });
    const samaLapisan = milikSiswa.find(
      (b) => (b.jenjang_pendidikan ?? '') === (jenjang ?? '') &&
        (b.universitas ?? '').toLowerCase() === (namaUniv ?? '').toLowerCase(),
    );
    const satuBaris = milikSiswa.length === 1 &&
      (milikSiswa[0].jenjang_pendidikan ?? '') === (jenjang ?? '')
      ? milikSiswa[0]
      : null;
    const target = samaLapisan ?? satuBaris;

    if (target) {
      stat.beasiswaUpdate += 1;
      if (!opt.dryRun) {
        await prisma.beasiswa.update({
          where: { id: target.id },
          data: { ...dataBeasiswa, updated_at: new Date() },
        });
      }
    } else {
      stat.beasiswaBaru += 1;
      if (!opt.dryRun) {
        await prisma.beasiswa.create({
          data: { ...dataBeasiswa, siswa_id: siswa.id, created_at: new Date() },
        });
      }
    }
  }

  if (!opt.dryRun && !opt.skipBackfill) await backfillJenjang();
  laporkan();
}

/** Isi kolom `jenjang` pada pembayaran/dokumen/berkas dari beasiswa siswa. */
async function backfillJenjang() {
  const sesi = [
    ['pembayaran', '"Tahun_Akademik"'],
    ['dokumen', '"Tahun_Akademik"'],
    ['dokumen_upload', 'tahun_akademik'],
  ];

  for (const [tabel, kolomTahun] of sesi) {
    const hasil = await prisma.$executeRawUnsafe(`
      UPDATE "${tabel}" t
      SET jenjang = x.jenjang
      FROM (
        SELECT d.id, (
          SELECT b.jenjang_pendidikan
          FROM beasiswa b
          WHERE b.siswa_id = d.siswa_id AND b.deleted_at IS NULL AND b.jenjang_pendidikan IS NOT NULL
          ORDER BY
            (b.tahun_dimulai_beasiswa IS NOT NULL
              AND b.tahun_dimulai_beasiswa <= NULLIF(regexp_replace(d.${kolomTahun}::text, '\\D', '', 'g'), '')::int
              AND (b.tahun_akhir_beasiswa IS NULL
                OR b.tahun_akhir_beasiswa >= NULLIF(regexp_replace(d.${kolomTahun}::text, '\\D', '', 'g'), '')::int)) DESC NULLS LAST,
            b.tahun_akhir_beasiswa DESC NULLS LAST,
            b.id DESC
          LIMIT 1
        ) AS jenjang
        FROM "${tabel}" d
        WHERE d.jenjang IS NULL
      ) x
      WHERE t.id = x.id AND x.jenjang IS NOT NULL
    `);
    console.log(`  jenjang ${tabel}: ${hasil} baris terisi`);
  }
}

function laporkan() {
  const urut = [...stat.jenjang.entries()].sort((a, b) => b[1] - a[1]);
  const kanonik = new Map();
  for (const [nama, jumlah] of urut) {
    const k = jenjangKanonik(nama === '(kosong)' ? '' : nama);
    kanonik.set(k, (kanonik.get(k) ?? 0) + jumlah);
  }
  console.log('');
  console.log(opt.dryRun ? 'DRY-RUN — tidak ada yang ditulis' : 'Impor selesai');
  console.log(`  baris CSV          : ${stat.baris}`);
  console.log(`  siswa baru         : ${stat.siswaBaru}`);
  console.log(`  siswa cocok NIK    : ${stat.siswaNIK}`);
  console.log(`  siswa cocok nama   : ${stat.siswaNama}`);
  console.log(`  beasiswa baru      : ${stat.beasiswaBaru}`);
  console.log(`  beasiswa diperbarui: ${stat.beasiswaUpdate}`);
  console.log(`  universitas baru   : ${stat.universitasBaru}`);
  console.log(`  jurusan baru       : ${stat.jurusanBaru}`);
  if (stat.emailBentrok) console.log(`  email bentrok      : ${stat.emailBentrok} baris dilewati (sudah dipakai siswa lain)`);
  console.log('  jenjang (dataset)  :');
  for (const [nama, jumlah] of urut) console.log(`    ${nama.padEnd(24)} ${jumlah}`);
  console.log('  kelompok jenjang   :', [...kanonik.entries()].map(([k, v]) => `${k}=${v}`).join(', '));
}

main()
  .catch((err) => {
    console.error(`Impor gagal: ${err instanceof Error ? err.message : err}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
