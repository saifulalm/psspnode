import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const q = (sql) => prisma.$queryRawUnsafe(sql);

function tampil(judul, rows) {
  console.log(`\n== ${judul} ==`);
  if (!rows.length) {
    console.log('(tidak ada)');
    return;
  }
  console.table(
    rows.map((r) =>
      Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v])),
    ),
  );
}

async function main() {
  tampil(
    'beasiswa per jenjang_pendidikan',
    await q(`SELECT COALESCE(jenjang_pendidikan,'(kosong)') jenjang, COUNT(*) total
             FROM beasiswa WHERE deleted_at IS NULL GROUP BY jenjang_pendidikan ORDER BY total DESC`),
  );
  tampil(
    'beasiswa per degree_en',
    await q(`SELECT COALESCE(degree_en,'(kosong)') degree, COUNT(*) total
             FROM beasiswa WHERE deleted_at IS NULL GROUP BY degree_en ORDER BY total DESC`),
  );
  tampil(
    'kandidat duplikat beasiswa (siswa+jenjang+kampus+jurusan)',
    await q(`SELECT siswa_id, jenjang_pendidikan, universitas, jurusan, COUNT(*) jml,
                    STRING_AGG(id::text, ',' ORDER BY id) ids
             FROM beasiswa WHERE deleted_at IS NULL
             GROUP BY siswa_id, jenjang_pendidikan, universitas, jurusan
             HAVING COUNT(*) > 1 ORDER BY jml DESC LIMIT 30`),
  );
  tampil(
    'kandidat duplikat siswa (nama+nik)',
    await q(`SELECT LOWER(TRIM(nama)) nama, COALESCE(nik,'') nik, COUNT(*) jml,
                    STRING_AGG(id::text, ',' ORDER BY id) ids
             FROM siswa WHERE deleted_at IS NULL
             GROUP BY LOWER(TRIM(nama)), COALESCE(nik,'') HAVING COUNT(*) > 1
             ORDER BY jml DESC LIMIT 30`),
  );
  tampil(
    'kandidat duplikat pembayaran (siswa+tahun+semester+jenjang+invoice)',
    await q(`SELECT siswa_id, "Tahun_Akademik", "Semester", jenjang, "Invoice_Link", COUNT(*) jml,
                    STRING_AGG(id::text, ',' ORDER BY id) ids
             FROM pembayaran WHERE deleted_at IS NULL
             GROUP BY siswa_id, "Tahun_Akademik", "Semester", jenjang, "Invoice_Link"
             HAVING COUNT(*) > 1 ORDER BY jml DESC LIMIT 30`),
  );
  tampil(
    'kandidat duplikat dokumen (siswa+tahun+jenjang+invoice+transkrip)',
    await q(`SELECT siswa_id, "Tahun_Akademik", jenjang, "Invoice", "Transkrip", COUNT(*) jml,
                    STRING_AGG(id::text, ',' ORDER BY id) ids
             FROM dokumen WHERE deleted_at IS NULL
             GROUP BY siswa_id, "Tahun_Akademik", jenjang, "Invoice", "Transkrip"
             HAVING COUNT(*) > 1 ORDER BY jml DESC LIMIT 30`),
  );
  tampil(
    'kandidat duplikat dokumen_upload (siswa+tipe+file_path)',
    await q(`SELECT siswa_id, document_type_id, file_path, COUNT(*) jml,
                    STRING_AGG(id::text, ',' ORDER BY id) ids
             FROM dokumen_upload WHERE is_deleted = false
             GROUP BY siswa_id, document_type_id, file_path
             HAVING COUNT(*) > 1 ORDER BY jml DESC LIMIT 30`),
  );
  tampil(
    'dokumen tanpa jenjang',
    await q(`SELECT COUNT(*) total FROM dokumen WHERE deleted_at IS NULL AND (jenjang IS NULL OR jenjang='')`),
  );
  tampil(
    'dokumen_upload tanpa jenjang',
    await q(`SELECT COUNT(*) total FROM dokumen_upload WHERE is_deleted = false AND (jenjang IS NULL OR jenjang='')`),
  );
  tampil(
    'pembayaran tanpa jenjang',
    await q(`SELECT COUNT(*) total FROM pembayaran WHERE deleted_at IS NULL AND (jenjang IS NULL OR jenjang='')`),
  );
}

main()
  .catch((err) => {
    console.error('Audit gagal:', err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
