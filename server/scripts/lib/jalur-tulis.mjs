/**
 * Jalur tulis impor: menerapkan rencana ke database dalam SATU transaksi.
 *
 * Aturan:
 * - Semua mutasi + `audit_log` + `app_logs` berada dalam satu `$transaction`.
 *   Kegagalan apa pun (termasuk kegagalan pencatatan audit) membatalkan
 *   seluruh impor, bukan sebagian.
 * - Setiap mutasi menulis satu baris `app_logs` dan satu baris `audit_log`
 *   di transaksi yang sama. Jejak audit ditautkan lewat `dientry_oleh`.
 * - Kolom yang nilainya kosong pada sumber tidak pernah ditulis, sehingga
 *   impor ulang tidak menghapus data lama.
 */
import { PENYIMPANAN, tulisAudit } from './audit-impor.mjs';

/** Batas waktu transaksi (ms). Impor ~1.800 baris butuh waktu. */
const TIMEOUT_TRANSAKSI = 600000;
const MAXWAIT_TRANSAKSI = 30000;

/**
 * Baca nama database yang sedang terhubung.
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @returns {Promise<string>}
 */
export async function bacaNamaDatabase(prisma) {
  const [baris] = await prisma.$queryRawUnsafe('SELECT current_database() AS nama');
  return String(baris.nama);
}

/**
 * Terapkan rencana ke database dalam satu transaksi.
 *
 * @param {import('@prisma/client').PrismaClient} prisma
 * @param {object[]} rencana baris yang lolos penyaringan
 * @returns {Promise<{siswaDiperbarui:number, beasiswaDiperbarui:number, jumlahAudit:number}>}
 */
export async function auditDanTerapkan(prisma, rencana, opsi = {}) {
  const hasil = { siswaDiperbarui: 0, beasiswaDiperbarui: 0, jumlahAudit: 0 };

  await prisma.$transaction(
    async (tx) => {
      for (const item of rencana) {
        // ID siswa dan ID beasiswa adalah DUA id yang berbeda. Memakai
        // `item.target.id` (id beasiswa) untuk pembaruan tabel `siswa` menulis
        // ke siswa yang salah. `item.siswaId` adalah satu-satunya id yang
        // benar untuk tabel `siswa`.
        const idSiswa = BigInt(item.siswaId);
        const idBeasiswa = BigInt(item.target.id);

        // --- Siswa ---
        if (Object.keys(item.patchSiswa ?? {}).length) {
          const lama = await tx.siswa.findUnique({
            where: { id: idSiswa },
            select: {
              id: true,
              nama: true,
              nik: true,
              email: true,
              provinsi: true,
              kabkota: true,
              jkelamin: true,
              tanggallahir: true,
            },
          });
          // `dientry_oleh` ditulis memakai nilai yang sudah dipakai importer
          // lain di database (`import-staging`), supaya baris hasil impor bisa
          // dikenali tanpa harus membaca jejak audit.
          const dataSiswa = { ...item.patchSiswa, dientry_oleh: PENYIMPANAN, updated_at: new Date() };
          await tx.siswa.update({ where: { id: idSiswa }, data: dataSiswa });
          await tulisAudit(tx, {
            table: 'siswa',
            action: 'UPDATE',
            recordId: String(idSiswa),
            oldData: lama,
            newData: dataSiswa,
          });
          hasil.siswaDiperbarui += 1;
          hasil.jumlahAudit += 1;
        }

        // --- Beasiswa ---
        if (Object.keys(item.patchBeasiswa ?? {}).length) {
          const lama = await tx.beasiswa.findUnique({
            where: { id: idBeasiswa },
            select: { id: true, nama_siswa: true, jenjang_pendidikan: true, universitas: true },
          });
          const dataBeasiswa = { ...item.patchBeasiswa, dientry_oleh: PENYIMPANAN, updated_at: new Date() };
          await tx.beasiswa.update({ where: { id: idBeasiswa }, data: dataBeasiswa });
          await tulisAudit(tx, {
            table: 'beasiswa',
            action: 'UPDATE',
            recordId: String(idBeasiswa),
            oldData: lama,
            newData: dataBeasiswa,
          });
          hasil.beasiswaDiperbarui += 1;
          hasil.jumlahAudit += 1;
        }
      }
    },
    { timeout: TIMEOUT_TRANSAKSI, maxWait: MAXWAIT_TRANSAKSI },
  );

  return hasil;
}
