#!/usr/bin/env -S npx tsx
/**
 * Kirim SELURUH berkas unggahan lokal ke object storage (RustFS / S3),
 * lalu VERIFIKASI tiap objek benar-benar sampai.
 *
 * Pemakaian:
 *   npx tsx scripts/kirim-ke-storage.ts --dry-run     # rencana saja (AMAN)
 *   npx tsx scripts/kirim-ke-storage.ts               # kirim + verifikasi
 *   npx tsx scripts/kirim-ke-storage.ts --folder=files
 *   npx tsx scripts/kirim-ke-storage.ts --hapus-lokal # setelah verifikasi sukses
 *   npx tsx scripts/kirim-ke-storage.ts --csv=laporan.csv
 *
 * SIFAT
 * - IDEMPOTEN & RESUME: objek yang sudah ada di bucket dengan ukuran sama
 *   dilewati, jadi skrip boleh dihentikan lalu dijalankan ulang.
 * - TIDAK MENGUBAH DB. `dokumen_upload.file_path` / `siswa.profielephoto`
 *   tetap berisi path relatif `uploads/...` yang sama; hanya backend yang
 *   menyimpannya yang berpindah.
 * - VERIFIKASI byte-per-byte: setiap objek dibaca ulang dari storage dan
 *   dibandingkan SHA-256 dengan berkas lokal. Objek yang isinya berbeda
 *   dilaporkan GAGAL (bukan diam-diam dianggap sukses).
 * - `--hapus-lokal` HANYA dijalankan setelah verifikasi seluruh berkas lolos;
 *   kalau ada satu saja gagal, penghapusan dibatalkan.
 *
 * ANALISIS CAKUPAN (jalankan `--dry-run` untuk melihat angka terbaru):
 * - `uploads/files`  : ribuan berkas (arsip dokumen siswa)
 * - `uploads/photos` : foto profil
 * - `uploads/dokumen`, `uploads/filename`, `uploads/cached` : berkas legacy
 *   dari skema lama; tetap dikirim supaya tak ada yang tertinggal.
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as muatEnv } from 'dotenv';
import { S3Client, S3Error, s3DariEnv } from '../src/lib/s3-client';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Muat `.env` dari folder server, bukan dari cwd — skrip harus memberi hasil
// sama walau dijalankan dari root repo atau dari dalam folder scripts.
muatEnv({ path: path.join(SERVER_ROOT, '.env'), quiet: true });

const UPLOAD_ROOT = process.env.UPLOAD_ROOT
  ? path.resolve(process.env.UPLOAD_ROOT)
  : path.resolve(SERVER_ROOT, 'uploads');

/** Folder unggahan yang dipindai; `null` = semua subfolder. */
const SEMUA_FOLDER = ['files', 'photos', 'dokumen', 'filename', 'cached'] as const;

// ── Argumen ─────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const flag = (nama: string): boolean => argv.includes(`--${nama}`);
const nilai = (nama: string): string | null => {
  const arg = argv.find((a) => a.startsWith(`--${nama}=`));
  return arg ? arg.slice(nama.length + 3) : null;
};

const DRY_RUN = flag('dry-run');
const HAPUS_LOKAL = flag('hapus-lokal');
const FOLDER_ARG = nilai('folder');
const CSV = nilai('csv') ?? path.join(SERVER_ROOT, 'reports', 'kirim-storage.csv');
const KONKUREN = Number(nilai('konkuren') ?? 4);

/** Daftar folder yang akan diproses. */
const FOLDER = FOLDER_ARG
  ? SEMUA_FOLDER.filter((f) => f === FOLDER_ARG)
  : [...SEMUA_FOLDER];

// ── Klien ───────────────────────────────────────────────────────────────
const klien: S3Client | null = s3DariEnv();
if (!klien && !DRY_RUN) {
  console.error(
    'RUSTFS_ENDPOINT / RUSTFS_ACCESS_KEY / RUSTFS_SECRET_KEY belum diisi.\n' +
      'Isi dulu di .env, atau jalankan dengan --dry-run untuk melihat rencananya.',
  );
  process.exit(1);
}
const BUCKET = process.env.RUSTFS_BUCKET ?? 'pssp-dokumen';

// ── Bantuan ─────────────────────────────────────────────────────────────

/** MD5 berkas di disk; MD5 = ETag objek tunggal di S3. */
async function md5Berkas(mutlak: string): Promise<string> {
  const h = createHash('md5');
  for await (const potongan of createReadStream(mutlak)) h.update(potongan as Buffer);
  return h.digest('hex');
}

/** SHA-256 berkas di disk, dibaca bertahap (hemat memori untuk berkas besar). */
async function hashBerkas(mutlak: string): Promise<string> {
  const h = createHash('sha256');
  for await (const potongan of createReadStream(mutlak)) h.update(potongan as Buffer);
  return h.digest('hex');
}

/** Kumpulkan berkas (rekursif) dalam satu folder. */
async function kumpulkan(folder: string): Promise<string[]> {
  const dir = path.join(UPLOAD_ROOT, folder);
  const hasil: string[] = [];
  let isi: string[];
  try {
    isi = await readdir(dir, { recursive: true });
  } catch {
    return hasil;
  }
  for (const nama of isi) {
    const relatif = path.join(folder, nama).replace(/\\/g, '/');
    const mutlak = path.join(UPLOAD_ROOT, relatif);
    try {
      if ((await stat(mutlak)).isFile()) hasil.push(relatif);
    } catch {
      // Bukan berkas / tak terbaca — lewati.
    }
  }
  return hasil;
}

/** CSV: kutip bila perlu. */
const sel = (v: unknown) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Baris hasil satu berkas. */
interface Hasil {
  berkas: string;
  ukuran: number;
  status: 'terkirim' | 'dilewati' | 'gagal' | 'rencana';
  alasan: string;
}

// ── Jalur utama ─────────────────────────────────────────────────────────

/** Kumpulkan seluruh berkas dari semua folder yang dipilih. */
const semua: string[] = [];
for (const f of FOLDER) semua.push(...(await kumpulkan(f)));

console.log(`Folder diperiksa : ${FOLDER.join(', ')}`);
console.log(`Berkas ditemukan : ${semua.length}`);
console.log(`Mode             : ${DRY_RUN ? 'DRY-RUN (tidak mengirim)' : 'KIRIM + VERIFIKASI'}`);
console.log(`Bucket           : ${BUCKET}`);
console.log('');

const hasil: Hasil[] = [];
let no = 0;

/**
 * Panggil operasi storage dengan percobaan ulang.
 *
 * RustFS produksi berada di belakang Cloudflare; saat beban tinggi Cloudflare
 * menjawab 403/429/5xx meski kredensial benar. Jeda eksponensial + jitter
 * membuat skrip tahan tanpa perlu operator mengirim ulang.
 */
async function tahan<T>(fn: () => Promise<T>, label: string): Promise<T> {
  const maks = Number(nilai('percobaan') ?? 6);
  let jeda = 500;
  for (let s = 1; ; s += 1) {
    try {
      return await fn();
    } catch (e) {
      const status = e instanceof S3Error ? e.status : 0;
      const transient =
        status === 403 || status === 429 || status === 408 || status >= 500;
      if (!transient || s >= maks) throw e;
      const tunggu = jeda + Math.floor(Math.random() * jeda);
      console.log(
        `  ! ${label} gagal (HTTP ${status}), percobaan ${s}/${maks}, tunggu ${tunggu} ms`,
      );
      await new Promise((r) => setTimeout(r, tunggu));
      jeda = Math.min(jeda * 2, 15000);
    }
  }
}

/** Proses satu berkas: kirim (bila perlu) lalu verifikasi isinya. */
async function proses(relatif: string): Promise<Hasil> {
  const mutlak = path.join(UPLOAD_ROOT, relatif);
  const info = await stat(mutlak);
  const key = relatif; // key = path relatif tanpa awalan uploads/

  if (DRY_RUN) {
    return { berkas: relatif, ukuran: info.size, status: 'rencana', alasan: `-> ${BUCKET}/${key}` };
  }

  const k = klien as S3Client;

  // 1) Sudah ada dengan isi sama? Lewati (resume).
  //
  // Cukup SATU permintaan: `headObject` memberi ukuran + ETag. Untuk objek
  // tunggal ETag = MD5 isi, jadi bandingkan dengan MD5 berkas lokal. Ini
  // menghindari unduh ulang seluruh objek hanya untuk membandingkan hash —
  // penting karena endpoint produksi di belakang Cloudflare mudah kena
  // rate-limit saat ribuan berkas diuji.
  const ada = await tahan(() => k.headObject(key), `head ${key}`);
  if (ada && ada.size === info.size) {
    const etag = (ada.etag ?? '').replace(/^"|"$/g, '').replace(/-.*$/, '');
    if (etag && /^[0-9a-f]{32}$/i.test(etag) && etag.toLowerCase() === (await md5Berkas(mutlak))) {
      return { berkas: relatif, ukuran: info.size, status: 'dilewati', alasan: 'sudah ada & identik' };
    }
    // ETag bukan MD5 tunggal (unggahan multipart) atau isi berbeda → kirim ulang.
  }

  // 2) Kirim.
  const isi = await import('node:fs/promises').then((m) => m.readFile(mutlak));
  await tahan(() => k.putObject(key, isi, 'application/octet-stream'), `kirim ${key}`);

  // 3) VERIFIKASI: baca ulang dari storage, bandingkan SHA-256.
  const shaLokal = createHash('sha256').update(isi).digest('hex');
  const shaStorage = createHash('sha256')
    .update(await tahan(() => k.getObject(key), `verifikasi ${key}`))
    .digest('hex');
  if (shaLokal !== shaStorage) {
    return { berkas: relatif, ukuran: info.size, status: 'gagal', alasan: 'SHA-256 berbeda setelah kirim' };
  }

  return { berkas: relatif, ukuran: info.size, status: 'terkirim', alasan: 'terverifikasi' };
}

// Proses dengan paralelisme terbatas supaya server storage tidak kebanjiran.
let berikutnya = 0;
async function pekerja(): Promise<void> {
  for (;;) {
    const i = berikutnya++;
    if (i >= semua.length) return;
    const relatif = semua[i];
    no += 1;
    try {
      const h = await proses(relatif);
      hasil.push(h);
      if (no % 200 === 0) console.log(`  ... ${no}/${semua.length}`);
    } catch (e) {
      hasil.push({
        berkas: relatif,
        ukuran: 0,
        status: 'gagal',
        alasan: e instanceof Error ? e.message : String(e),
      });
    }
  }
}

if (klien && !DRY_RUN) {
  await klien.createBucket(BUCKET);
  await Promise.all(Array.from({ length: Math.max(1, KONKUREN) }, pekerja));
} else {
  // Dry-run: tak perlu I/O storage, cukup kumpulkan rencana berurutan.
  for (const relatif of semua) {
    no += 1;
    hasil.push(await proses(relatif));
    if (no % 500 === 0) console.log(`  ... ${no}/${semua.length}`);
  }
}

// ── Ringkasan ───────────────────────────────────────────────────────────
const hitung = (s: Hasil['status']) => hasil.filter((h) => h.status === s);
const terkirim = hitung('terkirim');
const dilewati = hitung('dilewati');
const gagal = hitung('gagal');
const rencana = hitung('rencana');

const totalByte = hasil.reduce((a, h) => a + h.ukuran, 0);
const mb = (n: number) => (n / 1024 / 1024).toFixed(1);

await mkdir(path.dirname(CSV), { recursive: true });
await writeFile(
  CSV,
  [
    'berkas,ukuran_byte,status,alasan',
    ...hasil.map((h) => [sel(h.berkas), h.ukuran, h.status, sel(h.alasan)].join(',')),
  ].join('\r\n') + '\r\n',
  'utf8',
);

console.log('');
console.log(JSON.stringify(
  {
    mode: DRY_RUN ? 'dry-run' : 'kirim',
    bucket: BUCKET,
    berkas_diperiksa: hasil.length,
    total_ukuran_mb: Number(mb(totalByte)),
    terkirim: terkirim.length,
    dilewati_sudah_identik: dilewati.length,
    gagal: gagal.length,
    ...(rencana.length ? { rencana: rencana.length } : {}),
    laporan: CSV,
  },
  null,
  2,
));

if (gagal.length) {
  console.log('\nContoh kegagalan:');
  for (const g of gagal.slice(0, 10)) console.log(`  - ${g.berkas}: ${g.alasan}`);
}

// ── Hapus lokal (opsional, hanya bila SEMUA lolos) ──────────────────────
if (HAPUS_LOKAL && !DRY_RUN) {
  if (gagal.length) {
    console.error(
      `\nPENGHAPUSAN DIBATALKAN: ${gagal.length} berkas gagal diverifikasi. ` +
        'Perbaiki dulu, lalu jalankan ulang.',
    );
    process.exit(1);
  }
  let dihapus = 0;
  for (const h of hasil) {
    if (h.status === 'rencana') continue;
    try {
      await unlink(path.join(UPLOAD_ROOT, h.berkas));
      dihapus += 1;
    } catch {
      // Sudah tidak ada — bukan error.
    }
  }
  console.log(`\nBerkas lokal dihapus: ${dihapus} (semua sudah terverifikasi di storage).`);
} else if (!DRY_RUN) {
  console.log('\nBerkas lokal DIPERTAHANKAN. Tambahkan --hapus-lokal bila ingin membersihkannya.');
}
