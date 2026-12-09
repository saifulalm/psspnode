import os from 'node:os';
import path from 'node:path';
import 'dotenv/config';
import { defineConfig } from 'vitest/config';

// Suite integrasi memanggil `resetDatabase()` yang mengosongkan semua tabel.
// Arahkan ke database test terpisah (`pssp_v2_test`) supaya `npm test` tidak
// pernah menghapus data aplikasi. Siapkan sekali dengan:
//   npm run db:test:setup
const urlAplikasi = process.env.DATABASE_URL ?? '';
if (urlAplikasi) {
  const url = new URL(urlAplikasi);
  if (!url.pathname.endsWith('_test')) {
    url.pathname = `${url.pathname}_test`;
  }
  process.env.DATABASE_URL = url.toString();
  process.env.NODE_ENV = 'test';
}

// Berkas unggahan test WAJIB di folder sementara. Sebelum ini, `afterAll`
// suite upload menghapus `server/uploads` — folder aset aplikasi sungguhan.
process.env.UPLOAD_ROOT = path.join(os.tmpdir(), 'pssp-test-uploads');

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts'],
    // Worker thread, bukan `forks`: pool `forks` membuat `child_process.fork`
    // yang diblokir pada beberapa mesin Windows (EPERM), sehingga suite tidak
    // bisa start sama sekali.
    //
    // `vmThreads`, bukan `threads`: dengan pool `threads` proses induk
    // sesekali mati SEGV di tengah suite (Node 26 + Prisma native engine per
    // worker). `vmThreads` tetap mengisolasi modul per berkas — isolasi ini
    // wajib karena test transaksi memakai `vi.mock` — tanpa menabrakkan
    // proses induk.
    pool: 'vmThreads',
    // Satu thread yang dipakai ulang: Prisma membuka engine native per
    // worker, dan puluhan worker paralel membuat proses induk crash (SEGV)
    // pada Windows. Vitest 4 memindahkan opsi pool ke level atas — dengan
    // `poolOptions`, setelan ini diabaikan dan crash kembali muncul.
    maxWorkers: 1,
    minWorkers: 1,
    // Semua test integrasi memakai database yang sama (`pssp_v2`).
    // Menjalankan file test secara paralel menyebabkan race: `resetDatabase()`
    // di satu file menghapus user yang sedang dipakai file lain.
    fileParallelism: false,
    sequence: { concurrent: false },
  },
});
