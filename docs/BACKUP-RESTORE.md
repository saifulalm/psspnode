# Backup dan Restore PSSP

Panduan ini menjelaskan cara mengemas data PSSP (database + folder unggahan) menjadi satu
bundel, memindahkannya ke server, dan memulihkannya sampai aplikasi bisa login dan membuka
berkas. Semua langkah di bawah sudah diuji pada data produksi saat ini: 12.430 baris di 28
tabel dan 3.765 berkas unggahan.

Skrip yang dipakai:

| Berkas | Fungsi |
|---|---|
| `server/scripts/backup.mjs` | Menulis bundel: `database.json`, `schema.sql`, `uploads.tar.gz`, `manifest.json` |
| `server/scripts/restore.mjs` | Memeriksa checksum, membuat tabel bila perlu, mengimpor baris, mengekstrak berkas, mencocokkan jumlah |
| `server/scripts/lib/ddl.mjs` | Membaca struktur tabel dari katalog PostgreSQL dan menyusun DDL untuk `schema.sql` |

Keduanya hanya membutuhkan Node.js dan `tar`. Tidak perlu `pg_dump`, `mysqldump`, atau alat
lain, sehingga bisa dijalankan di mana pun aplikasi ini bisa berjalan.

## 1. Membuat bundel backup

Jalankan dari folder `pssp-nodejs/server`:

```bash
npm run db:backup
```

Hasilnya satu folder baru:

```
server/backups/pssp-20261209-113045/
  database.json      seluruh baris, per tabel, urut induk -> anak
  schema.sql         struktur tabel, enum, foreign key, dan index
  uploads.tar.gz     isi folder unggahan apa adanya
  manifest.json      waktu, jumlah baris/berkas, ukuran, sha256

`schema.sql` dibuat dari katalog PostgreSQL saat backup, karena proyek ini tidak menyimpan
folder `prisma/migrations`. Dengan berkas ini restore di server baru tidak perlu `db push`:
tabel dibuat otomatis bila database tujuan masih kosong.
```

Perkiraan ukuran pada data sekarang: `database.json` ± 8 MB, `uploads.tar.gz` ± 1,4 GB.
Prosesnya beberapa menit, tergantung kecepatan disk.

Opsi yang tersedia:

```bash
# hanya database (cepat, untuk uji skema)
node scripts/backup.mjs --skip-files --out /tmp/pssp-db

# hanya berkas
node scripts/backup.mjs --skip-files=false --skip-db

# folder unggahan di lokasi lain
node scripts/backup.mjs --uploads /var/www/pssp/uploads

# jangan sertakan tabel sessions (sesi lama tidak perlu dibawa)
node scripts/backup.mjs --exclude sessions
```

`UPLOAD_ROOT` di environment juga dihormati bila folder unggahan tidak berada di
`server/uploads`.

## 2. Memindahkan bundel ke server

Bundel berisi data pribadi siswa, jadi perlakukan seperti data produksi: jangan masuk repo
(folder `server/backups/` sudah ada di `.gitignore`), dan sebaiknya dienkripsi saat transit.

```bash
# dari komputer ini ke server
scp -r server/backups/pssp-20261209-113045 user@server:/srv/pssp-backup/

# atau dengan rsync, lebih tahan putus
rsync -avh --progress server/backups/pssp-20261209-113045/ user@server:/srv/pssp-backup/pssp-20261209-113045/
```

Bila ingin dienkripsi (opsional, `age` atau `gpg`):

```bash
age -p -o pssp-20261209.tar.gz.age <(tar -cf - -C server/backups/pssp-20261209-113045 .)
# di server: age -d -o pssp.tar.gz pssp-20261209.tar.gz.age && tar -xf pssp.tar.gz
```

## 3. Restore di server baru

Urutan ini mengasumsikan server baru belum punya data.

```bash
# 1. aplikasi dan dependensi
git clone <repo> /var/www/psspnode && cd /var/www/psspnode
npm ci                      # memasang dependensi SEMUA workspace (server + web)
#    postinstall root otomatis menjalankan `prisma generate`. Jalankan selalu dari
#    root: `npm ci` di dalam server/ atau web/ saja menghasilkan node_modules parsial
#    (modul hoist seperti recharts, dan Prisma Client, tak terpasang).
#    CATATAN: postinstall TIDAK pernah menimpa server/.env yang sudah ada.

# 2. konfigurasi
cd server
#    `npm ci` di atas sudah menjalankan postinstall: menyalin .env.example -> .env
#    bila belum ada, lalu meng-generate Prisma Client. Isi DATABASE_URL dsb:
#    DATABASE_URL harus menunjuk database kosong yang akan diisi, mis.
#    [hidden: stored credential]://user:pass@127.0.0.1:5432/pssp_v2
nano .env

# 3. siapkan Prisma Client (tanpa mengubah database)
#    Postinstall sudah mengurusnya; jalankan lagi bila .env baru saja diisi.
npm run db:generate --workspace=server
#    Tabel TIDAK perlu dibuat manual: schema.sql di dalam bundel dipakai restore.mjs
#    untuk membuat 28 tabel, 13 enum, dan 11 foreign key saat database masih kosong.

# 4. periksa bundel tanpa menulis apa pun
node scripts/restore.mjs /srv/pssp-backup/pssp-20261209-113045 --dry-run

# 5. pulihkan database dan berkas
node scripts/restore.mjs /srv/pssp-backup/pssp-20261209-113045 --yes

# 6. build dan jalankan
npm run build
npm start
```

Skrip `deploy/deploy.sh` menjalankan urutan install/build otomatis (`npm ci` →
`prisma generate` → sinkronisasi skema → `npm run build` → restart
`pssp.service`). Jalankan dari akar repo: `bash deploy/deploy.sh` (di server:
`/var/www/psspnode`). Pakai bila tidak ingin menjalankan langkah manual di atas
satu per satu.

Langkah sinkronisasi skema (`npm run db:ensure-schema --workspace=server`) wajib
ada. Proyek tak menyimpan `prisma/migrations`, jadi skema dikelola lewat DDL
idempoten; server yang basis datanya di-restore sebelum commit terakhir akan
balas `500 INTERNAL_ERROR` di setiap endpoint yang menyentuh DB.

`restore.mjs` bekerja dengan urutan yang aman:

1. menghitung sha256 `database.json`, `schema.sql`, dan `uploads.tar.gz` lalu membandingkannya
   dengan manifest;
2. menolak menulis bila database tujuan sudah berisi baris, kecuali `--force`;
3. membuat tabel dari `schema.sql` bila database tujuan masih kosong (atau melewatinya bila
   sudah ada tabel), lalu menyiapkan enum, primary key, unique, foreign key, dan index;
4. mengimpor tabel dari induk ke anak (users -> siswa -> beasiswa -> pembayaran -> dokumen);
5. menyetel ulang sequence id (PostgreSQL), supaya insert baru tidak bentrok;
6. mencocokkan jumlah baris hasil impor dengan manifest; berhenti dengan error bila beda;
7. mengekstrak `uploads.tar.gz`; bila folder tujuan sudah berisi, folder lama diganti nama
   menjadi `uploads.bak-<waktu>` (tidak dihapus) dan hanya dilakukan dengan `--force`.

## 4. Verifikasi setelah restore

Angka acuan pada bundel 9 Desember 2026:

| Tabel | Baris |
|---|---|
| siswa | 363 |
| beasiswa | 363 |
| pembayaran | 2.317 |
| dokumen | 362 |
| dokumen_upload | 1.451 |
| universitas | 56 |
| jurusan | 271 |
| users | 4 |

Berkas: 3.765 file, ± 1,6 GB.

Pemeriksaan minimal:

```bash
curl -s localhost:4010/api/health            # {"status":"ok",...}

# login administrator
curl -s -X POST localhost:4010/api/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"admin@pssp.ac.id","password":"<password>"}' | head -c 200
```

Lalu di browser:

1. buka daftar siswa, cari satu nama dari data lama, buka detailnya;
2. buka salah satu pembayaran dan klik tautan invoice PDF — harus terbuka dari folder unggahan;
3. buka Sebaran Siswa, pastikan total provinsi sama dengan daftar siswa pada filter yang sama;
4. login sebagai siswa dan pastikan portal menampilkan data siswa tersebut.

Bila semua itu benar, data dan aset sudah pulih sepenuhnya.

## 5. Backup rutin

Contoh cron harian pukul 02.00, menyimpan 7 hari terakhir:

```cron
0 2 * * * cd /srv/pssp/pssp-nodejs/server && npm run db:backup >> /var/log/pssp-backup.log 2>&1
0 3 * * * find /srv/pssp/pssp-nodejs/server/backups -maxdepth 1 -name 'pssp-*' -mtime +7 -exec rm -rf {} +
```

Simpan salinan di mesin lain (rsync/scp) — backup yang hanya ada di server yang sama tidak
melindungi dari kegagalan disk.

## 6. Bila ada masalah

| Gejala | Sebab dan tindakan |
|---|---|
| `sha256 berbeda dari manifest` | Bundel rusak saat transfer. Salin ulang; jangan restore paksa. |
| `database tujuan sudah berisi` | Target bukan database kosong. Pakai database baru, atau `--force` bila memang ingin menimpa (baris lama dihapus, berkas lama diganti nama). |
| `jumlah baris tidak cocok` | Impor berhenti di tengah (koneksi putus). Kosongkan tabel lalu ulangi; impor bersifat idempoten per bundel karena id dipertahankan. |
| `duplicate key value violates unique constraint` | Sequence belum maju (biasanya hanya bila impor dilakukan manual). Jalankan ulang `restore.mjs`, langkah 5 memperbaikinya otomatis. |
| `database tujuan belum punya tabel dan bundel ini tidak menyertakan schema.sql` | Bundel dibuat dengan versi skrip lama. Buat ulang bundel dengan `npm run db:backup`, atau jalankan `schema.sql` manual: `psql "$DATABASE_URL" -f schema.sql`. |
| `relation "..." does not exist` saat aplikasi berjalan | Aplikasi menunjuk database lain. Samakan `DATABASE_URL` dengan database hasil restore. |
| `folder tujuan sudah berisi` | Ada unggahan lama di server. Pindahkan dulu, atau `--force` agar folder lama disimpan sebagai `uploads.bak-<waktu>`. |
| `tar keluar dengan kode 2` | `tar` tidak tersedia. Di Debian/Ubuntu: `apt-get install tar`; di Windows, `tar` sudah ada sejak Windows 10. |
| Restore berjalan tetapi halaman kosong | Cek `DATABASE_URL` mengarah ke database hasil restore dan `npm run build` sudah dijalankan. |
| `npm run build` gagal ratusan `TS2307 Cannot find module 'recharts'` (web) | Dependensi belum terpasang lengkap. Jalankan `npm ci` dari **root** repo, bukan di dalam `web/`. |
| `tsc` gagal ratusan `TS2694 ... has no exported member 'SiswaWhereInput'` (server) | Prisma Client belum ter-generate (stub throw). Jalankan `npm run db:generate --workspace=server`, atau `npm ci` dari root (postinstall mengurusnya). |
| `npm start` gagal `@prisma/client did not initialize yet` | Sama seperti di atas: jalankan `npm run db:generate --workspace=server` setelah `npm ci`. |
| Semua endpoint yang menyentuh DB balas `500 INTERNAL_ERROR` (login, dashboard, dsb), tapi `/api/health` tetap `200` | **Skema database tertinggal dari kode.** Proyek tak menyimpan `prisma/migrations` — skema dikelola lewat DDL idempoten, jadi tiap deploy wajib menyinkronkan skema. Jalankan `npm run db:ensure-schema --workspace=server`. Gejala khas: Prisma memilih semua kolom saat query, jadi satu kolom/tabel yang belum ada (mis. `users.must_change_password`, `forum_*`, `report_configs`) membuat seluruh query pada tabel itu gagal dengan `P2022`. |
| `P2022 The column ... does not exist in the current database` | Jalankan `npm run db:ensure-schema --workspace=server` — skrip itu menjalankan seluruh `ensure-*.mjs` dan aman diulang. |

## 7. Catatan keamanan

- Bundel berisi nama, kontak, dan dokumen pribadi siswa. Simpan hanya di lokasi terbatas,
  enkripsi saat keluar dari server, dan hapus setelah restore diverifikasi.
- `database.json` memuat hash password dan isi tabel `sessions` (bila tidak dikecualikan).
  Jangan mengunggahnya ke layanan publik atau ke repo.
- Setelah restore di server baru, ganti `SESSION_SECRET` agar sesi lama tidak berlaku, dan
  minta pengguna mengganti password bila bundel sempat berpindah tangan.
