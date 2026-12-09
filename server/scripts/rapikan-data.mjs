import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

/**
 * Merapikan data hasil impor dataset PSSP:
 * 1. Menyatukan label jenjang yang tidak konsisten ("PROFESI" -> "Profesi").
 * 2. Menormalkan `degree_en` (apostrof melengkung, varian "Llicense").
 * 3. Menggabungkan baris `pembayaran` kembar per (siswa, tahun, semester, jenjang):
 *    baris yang memisahkan invoice dan transkrip digabung ke satu baris, sisanya
 *    di-soft-delete (deleted_at), bukan dihapus permanen.
 *
 * Aman dijalankan berulang. Default dry-run; gunakan `--apply` untuk menulis.
 */

const prisma = new PrismaClient();
const APPLY = process.argv.includes('--apply');

const JENJANG_ALIAS = {
  PROFESI: 'Profesi',
};

const DEGREE_ALIAS = {
  Llicense: 'License',
  Licensure: 'License',
};

const DEGREE_DARI_JENJANG = {
  S1: "Bachelor's Degree",
  S2: "Master's Degree",
  S3: 'Doctoral Degree',
  D3: 'Diploma (D3)',
  D4: 'Applied Bachelor (D4)',
  Profesi: 'Professional Degree',
  'Associate Degree': 'Associate Degree',
  Lisensi: 'License',
  'S2/PPDS': 'Specialist Degree',
  'D4 Profesi Ners': 'Applied Bachelor (D4)',
  'S1 + Profesi Apoteker': 'Professional Degree',
};

const FIELD_GABUNG = [
  'nama_siswa',
  'provinsi',
  'transcript_link',
  'tanggal_rilis_transcript',
  'invoice_link',
  'tanggal_rilis_invoice',
  'total_invoice',
  'keterangan_invoice',
  'tanggal_pembayaran',
  'bukti_pembayaran',
  'status_pembayaran',
  'dientry_oleh',
];

const kosong = (v) => v === null || v === undefined || v === '';

function nilaiSama(a, b) {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (typeof a === 'object' && a !== null && 'toString' in a) return a.toString() === String(b);
  return a === b;
}

function jumlahTerisi(row) {
  return FIELD_GABUNG.filter((f) => !kosong(row[f])).length;
}

async function normalisasiLabel() {
  const perbaikan = [];

  for (const [dari, ke] of Object.entries(JENJANG_ALIAS)) {
    const kena = await prisma.beasiswa.findMany({
      where: { jenjang_pendidikan: dari, deleted_at: null },
      select: { id: true },
    });
    if (kena.length) perbaikan.push({ tabel: 'beasiswa.jenjang_pendidikan', dari, ke, jumlah: kena.length });
    if (APPLY && kena.length) {
      await prisma.beasiswa.updateMany({ where: { jenjang_pendidikan: dari }, data: { jenjang_pendidikan: ke } });
    }
  }

  const degrees = await prisma.beasiswa.groupBy({
    by: ['degree_en'],
    where: { deleted_at: null },
    _count: { _all: true },
  });
  for (const { degree_en, _count } of degrees) {
    if (kosong(degree_en)) continue;
    const rapih = DEGREE_ALIAS[degree_en] ?? degree_en.replace(/[\u2018\u2019]/g, "'");
    if (rapih !== degree_en) {
      perbaikan.push({ tabel: 'beasiswa.degree_en', dari: degree_en, ke: rapih, jumlah: _count._all });
      if (APPLY) await prisma.beasiswa.updateMany({ where: { degree_en }, data: { degree_en: rapih } });
    }
  }

  const tanpaDegree = await prisma.beasiswa.findMany({
    where: { deleted_at: null, OR: [{ degree_en: null }, { degree_en: '' }] },
    select: { id: true, jenjang_pendidikan: true },
  });
  for (const row of tanpaDegree) {
    const isi = DEGREE_DARI_JENJANG[row.jenjang_pendidikan];
    if (!isi) continue;
    perbaikan.push({
      tabel: 'beasiswa.degree_en',
      dari: '(kosong)',
      ke: `${isi} [${row.jenjang_pendidikan}]`,
      jumlah: 1,
    });
    if (APPLY) await prisma.beasiswa.update({ where: { id: row.id }, data: { degree_en: isi } });
  }

  return perbaikan;
}

async function gabungPembayaran() {
  const grup = await prisma.$queryRaw`
    SELECT siswa_id, "Tahun_Akademik" AS tahun, "Semester" AS semester, jenjang, COUNT(*) AS jml
    FROM pembayaran
    WHERE deleted_at IS NULL
    GROUP BY siswa_id, "Tahun_Akademik", "Semester", jenjang
    HAVING COUNT(*) > 1
    ORDER BY siswa_id`;

  const ringkasan = [];
  for (const g of grup) {
    const rows = await prisma.pembayaran.findMany({
      where: {
        siswa_id: g.siswa_id,
        tahun_akademik: g.tahun,
        semester: g.semester,
        jenjang: g.jenjang,
        deleted_at: null,
      },
      orderBy: { id: 'asc' },
    });

    const konflik = [];
    for (const f of FIELD_GABUNG.filter((x) => x !== 'dientry_oleh')) {
      const unik = [...new Set(rows.map((r) => r[f]).filter((v) => !kosong(v)))];
      const beda = unik.filter((v, i) => unik.findIndex((w) => nilaiSama(v, w)) === i);
      if (beda.length > 1) konflik.push(`${f}: ${beda.map((v) => String(v)).join(' | ')}`);
    }
    if (konflik.length) {
      ringkasan.push({ siswa_id: Number(g.siswa_id), ids: rows.map((r) => Number(r.id)), aksi: 'dilewati', alasan: konflik.join('; ') });
      continue;
    }

    const urut = [...rows].sort((a, b) => {
      if (a.aktif_record !== b.aktif_record) return a.aktif_record ? -1 : 1;
      const selisih = jumlahTerisi(b) - jumlahTerisi(a);
      if (selisih !== 0) return selisih;
      return Number(a.id) - Number(b.id);
    });
    const [utama, ...sisa] = urut;

    const data = {};
    for (const f of FIELD_GABUNG) {
      if (!kosong(utama[f])) continue;
      const isi = sisa.find((r) => !kosong(r[f]));
      if (isi) data[f] = isi[f];
    }
    if (!utama.aktif_record && rows.some((r) => r.aktif_record)) data.aktif_record = true;

    const buang = sisa.filter((r) => r.id !== utama.id).map((r) => r.id);

    ringkasan.push({
      siswa_id: Number(g.siswa_id),
      ids: rows.map((r) => Number(r.id)),
      aksi: 'gabung',
      disimpan: Number(utama.id),
      dinonaktifkan: buang.map(Number),
      fieldDiisi: Object.keys(data),
    });

    if (APPLY) {
      await prisma.$transaction(async (tx) => {
        if (Object.keys(data).length) {
          await tx.pembayaran.update({ where: { id: utama.id }, data });
        }
        await tx.pembayaran.updateMany({
          where: { id: { in: buang } },
          data: { deleted_at: new Date(), aktif_record: false },
        });
      });
    }
  }
  return ringkasan;
}

async function main() {
  console.log(APPLY ? 'MODE: APPLY (menulis ke database)' : 'MODE: DRY-RUN (tidak menulis)');

  const label = await normalisasiLabel();
  console.log('\n== Normalisasi label ==');
  console.table(label.length ? label : [{ info: 'tidak ada perubahan label' }]);

  const gabung = await gabungPembayaran();
  console.log('\n== Gabung baris pembayaran kembar ==');
  console.table(gabung.length ? gabung : [{ info: 'tidak ada grup kembar' }]);

  const grupSisa = await prisma.$queryRaw`
    SELECT siswa_id, "Tahun_Akademik" AS tahun, "Semester" AS semester, jenjang
    FROM pembayaran WHERE deleted_at IS NULL
    GROUP BY siswa_id, "Tahun_Akademik", "Semester", jenjang
    HAVING COUNT(*) > 1`;
  let identik = 0;
  for (const g of grupSisa) {
    const rows = await prisma.pembayaran.findMany({
      where: { siswa_id: g.siswa_id, tahun_akademik: g.tahun, semester: g.semester, jenjang: g.jenjang, deleted_at: null },
    });
    const bentrok = FIELD_GABUNG.filter((f) => f !== 'dientry_oleh').some(
      (f) => [...new Set(rows.map((r) => r[f]).filter((v) => !kosong(v)))].length > 1,
    );
    if (!bentrok) identik += 1;
  }
  console.log(`\nGrup pembayaran identik yang masih kembar: ${identik}`);
  console.log('(Grup lain dengan semester sama tetap disimpan karena isinya berbeda — invoice, nominal, atau tanggal.)');

  if (!APPLY) console.log('\nJalankan ulang dengan --apply untuk menyimpan perubahan.');
}

main()
  .catch((err) => {
    console.error('Perapian gagal:', err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
