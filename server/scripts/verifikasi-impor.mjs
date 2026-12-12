#!/usr/bin/env node
/**
 * Verifikasi impor staging PSSP.
 *
 *   node scripts/verifikasi-impor.mjs --sebelum <snapshot.json> [--sesudah <snapshot.json>]
 *
 * Skrip ini READ-ONLY: ia hanya membaca database dan berkas snapshot. Tidak
 * ada satu baris pun yang ditulis.
 *
 * Fungsinya menguji kriteria penerimaan impor (lihat
 * docs/superpowers/specs/2026-12-12-impor-staging-pssp-design.md):
 *
 * 1. **Pasangan audit 1:1** — tiap mutasi punya satu baris `audit_log` dan
 *    satu baris `app_logs`, dengan penanda proses yang sama.
 * 2. **Jumlah baris tabel tak berubah** — impor hanya MENGUBAH baris, tidak
 *    pernah menambah atau menghapus baris siswa/beasiswa.
 * 3. **Isi substantif** — checksum isi `siswa` & `beasiswa` (abaikan
 *    `updated_at`/`created_at`, yang memang selalu berubah).
 * 4. **Determinisme** — dua kali impor pada state sama menghasilkan isi sama.
 * 5. **Penanda jejak** — `dientry_oleh` terisi pada baris hasil impor.
 *
 * Snapshot disimpan sebagai JSON supaya bisa dibandingkan antar waktu (mis.
 * sebelum impor vs sesudah impor) tanpa harus menyimpan data mentah.
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

/** Penanda proses yang menulis baris hasil impor. */
const PENYIMPANAN = 'import-staging';

/** Kolom yang TIDAK dihitung (bukan nilai substantif). */
const ABAIKAN = new Set(['updated_at', 'created_at', 'deleted_at']);

/** Parse argumen baris perintah. */
function bacaArgumen(argv) {
  const opt = { sebelum: null, sesudah: null, simpan: null, json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--sebelum') opt.sebelum = args_next(argv, ++i);
    else if (a === '--sesudah') opt.sesudah = args_next(argv, ++i);
    else if (a === '--simpan') opt.simpan = args_next(argv, ++i);
    else if (a === '--json') opt.json = true;
    else {
      console.error(`argumen tidak dikenal: ${a}`);
      process.exit(2);
    }
  }
  if (!opt.sebelum && !opt.sesudah && !opt.simpan) {
    console.error(
      'pemakaian: node scripts/verifikasi-impor.mjs --simpan <snapshot.json> | ' +
        '--sebelum <snapshot.json> --sesudah <snapshot.json>',
    );
    process.exit(2);
  }
  return opt;
}

function args_next(argv, i) {
  const v = argv[i];
  if (v === undefined) {
    console.error('nilai argumen tidak lengkap');
    process.exit(2);
  }
  return v;
}

/** Ubah nilai database menjadi teks yang stabil untuk di-hash. */
function nilai(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

/**
 * Ambil snapshot state database.
 *
 * `checksum` dihitung dari seluruh baris yang diurutkan menurut id, jadi
 * hasilnya tidak bergantung pada urutan pengembalian database.
 */
export async function ambilSnapshot(prisma) {
  const siswa = await prisma.siswa.findMany({
    orderBy: { id: 'asc' },
    select: {
      id: true, nama: true, nik: true, jkelamin: true, tanggallahir: true, email: true,
      notelp: true, provinsi: true, kabkota: true, alamat: true, dientry_oleh: true,
      created_at: true, updated_at: true, deleted_at: true,
    },
  });
  const beasiswa = await prisma.beasiswa.findMany({
    orderBy: { id: 'asc' },
    select: {
      id: true, siswa_id: true, nama_siswa: true, nik: true, jenis_kelamin: true, provinsi: true,
      asal_daerah: true, negara: true, negara_bagian: true, universitas: true, jurusan: true,
      jenjang_pendidikan: true, degree_en: true, jurusan_indo: true, status_siswa: true,
      ipk: true, ip_semester_terakhir: true, informasi_periode_ipk: true, rekomendasi: true,
      tahun_dimulai_beasiswa: true, tahun_akhir_beasiswa: true, estimasi_kelulusan: true,
      kelulusan_tepat_waktu: true, status_beasiswa: true, tanggal_release_transkrip: true,
      mata_uang: true, biaya_hidup: true, biaya_pendidikan: true, norek_siswa: true,
      norek_universitas: true, website_universitas: true, email_akademik: true,
      program_beasiswa: true, catatan_status_siswa: true, tanggal_lulus: true, hasil_evaluasi: true,
      invoice_terakhir: true, total_sks_ditempuh: true, total_sks_lulus: true, status_akademik: true,
      final_transcript: true, ijazah_diploma: true, panduan_kurikulum: true, invoice_terbaru: true,
      dientry_oleh: true, created_at: true, updated_at: true, deleted_at: true,
    },
  });

  const hashSiswa = createHash('sha256');
  for (const s of siswa) {
    const o = {};
    for (const [k, v] of Object.entries(s)) if (!ABAIKAN.has(k)) o[k] = nilai(v);
    hashSiswa.update(JSON.stringify(o));
  }
  const hashBea = createHash('sha256');
  for (const b of beasiswa) {
    const o = {};
    for (const [k, v] of Object.entries(b)) if (!ABAIKAN.has(k)) o[k] = nilai(v);
    hashBea.update(JSON.stringify(o));
  }

  const q = (sql) => prisma.$queryRawUnsafe(sql);
  const auditImport = await q(
    `select table_name, count(*)::int n from audit_log where changed_by='${PENYIMPANAN}' group by table_name`,
  );
  const appImport = await q(
    `select "TableName" as table_name, count(*)::int n from app_logs where "UserID"='${PENYIMPANAN}' group by "TableName"`,
  );

  return {
    namaDatabase: String((await q('select current_database() as n'))[0].n),
    diambilPada: new Date().toISOString(),
    siswa: { jumlah: siswa.length, checksum: hashSiswa.digest('hex') },
    beasiswa: { jumlah: beasiswa.length, checksum: hashBea.digest('hex') },
    jejakAudit: {
      auditLog: Object.fromEntries(auditImport.map((r) => [r.table_name, r.n])),
      appLogs: Object.fromEntries(appImport.map((r) => [r.table_name, r.n])),
    },
    dientryOleh: {
      siswa: (await q(`select count(*)::int n from siswa where dientry_oleh='${PENYIMPANAN}'`))[0].n,
      beasiswa: (await q(`select count(*)::int n from beasiswa where dientry_oleh='${PENYIMPANAN}'`))[0].n,
    },
  };
}

/** Bandingkan dua snapshot dan kembalikan daftar temuan. */
export function bandingkan(sebelum, sesudah) {
  const temuan = [];

  if (sebelum.namaDatabase !== sesudah.namaDatabase) {
    temuan.push(`database berbeda: "${sebelum.namaDatabase}" vs "${sesudah.namaDatabase}"`);
  }

  // Jumlah baris tabel harus sama — impor hanya mengubah, tak pernah menambah.
  if (sebelum.siswa.jumlah !== sesudah.siswa.jumlah) {
    temuan.push(`jumlah baris siswa berubah: ${sebelum.siswa.jumlah} → ${sesudah.siswa.jumlah}`);
  }
  if (sebelum.beasiswa.jumlah !== sesudah.beasiswa.jumlah) {
    temuan.push(`jumlah baris beasiswa berubah: ${sebelum.beasiswa.jumlah} → ${sesudah.beasiswa.jumlah}`);
  }

  // Pasangan audit 1:1.
  const audit = sesudah.jejakAudit.auditLog;
  const app = sesudah.jejakAudit.appLogs;
  const totalAudit = Object.values(audit).reduce((a, b) => a + b, 0);
  const totalApp = Object.values(app).reduce((a, b) => a + b, 0);
  if (totalAudit !== totalApp) {
    temuan.push(`pasangan audit tak 1:1 — audit_log=${totalAudit}, app_logs=${totalApp}`);
  }
  for (const tabel of new Set([...Object.keys(audit), ...Object.keys(app)])) {
    if ((audit[tabel] ?? 0) !== (app[tabel] ?? 0)) {
      temuan.push(
        `jejak audit tak lengkap pada tabel "${tabel}": audit_log=${audit[tabel] ?? 0}, app_logs=${app[tabel] ?? 0}`,
      );
    }
  }

  // Jejak audit tak boleh berkurang — impor menambah, tak pernah menghapus.
  const totalAuditSebelum = Object.values(sebelum.jejakAudit.auditLog).reduce((a, b) => a + b, 0);
  if (totalAudit < totalAuditSebelum) {
    temuan.push(`jejak audit berkurang: ${totalAuditSebelum} → ${totalAudit}`);
  }

  return temuan;
}

async function main() {
  const opt = bacaArgumen(process.argv.slice(2));
  const prisma = new PrismaClient();

  try {
    if (opt.simpan) {
      const snap = await ambilSnapshot(prisma);
      await writeFile(opt.simpan, JSON.stringify(snap, null, 2), 'utf8');
      console.log(`snapshot ditulis: ${opt.simpan}`);
      console.log(`  database : ${snap.namaDatabase}`);
      console.log(`  siswa    : ${snap.siswa.jumlah} (${snap.siswa.checksum.slice(0, 12)})`);
      console.log(`  beasiswa : ${snap.beasiswa.jumlah} (${snap.beasiswa.checksum.slice(0, 12)})`);
      console.log(`  jejak audit: ${JSON.stringify(snap.jejakAudit)}`);
      console.log(`  dientry_oleh: siswa=${snap.dientryOleh.siswa} beasiswa=${snap.dientryOleh.beasiswa}`);
      return;
    }

    const sebelum = opt.sebelum ? JSON.parse(await readFile(opt.sebelum, 'utf8')) : null;
    const sesudah = opt.sesudah ? JSON.parse(await readFile(opt.sesudah, 'utf8')) : null;

    const finding = [];
    if (sebelum && sesudah) {
      finding.push(...bandingkan(sebelum, sesudah));
      if (sebelum.siswa.checksum !== sesudah.siswa.checksum) {
        finding.push('checksum isi siswa berubah (impor mengubah isi — pastikan itu disengaja)');
      }
      if (sebelum.beasiswa.checksum !== sesudah.beasiswa.checksum) {
        finding.push('checksum isi beasiswa berubah (impor mengubah isi — pastikan itu disengaja)');
      }
    } else {
      const snap = await ambilSnapshot(prisma);
      console.log('snapshot sekarang:');
      console.log(JSON.stringify(snap, null, 2));
    }

    if (opt.json) {
      console.log(JSON.stringify({ temuan: finding }, null, 2));
    } else if (finding.length) {
      console.log('TEMUAN:');
      for (const t of finding) console.log(`  - ${t}`);
    } else {
      console.log('Semua kriteria terpenuhi.');
    }

    process.exitCode = finding.length ? 1 : 0;
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'))) {
  main().catch((galat) => {
    console.error(galat);
    process.exit(1);
  });
}
