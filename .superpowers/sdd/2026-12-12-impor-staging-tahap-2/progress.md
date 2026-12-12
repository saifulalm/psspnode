# Ledger — Impor Staging PSSP Tahap 2 (jalur tulis)

Tugas: mengimplementasikan jalur tulis impor `dataset_PSSP` ke PostgreSQL
`pssp_v2` sesuai
`docs/superpowers/specs/2026-12-12-impor-staging-pssp-design.md`.

Tanggal: 2026-12-12
Status: **selesai — terverifikasi pada database uji `pssp_v2_import_test`, lalu
dijalankan ke `pssp_v2` (produksi) pada 2026-12-12**

---

## R1 — Putusan yang diambil di sesi ini

### R1.1 — Perencana wajib membedakan ID siswa dan ID beasiswa

Baris rencana sekarang membawa **dua id terpisah**:

| Field | Arti | Dipakai untuk |
|---|---|---|
| `siswaId` | id baris `siswa` | pembaruan tabel `siswa` |
| `target.id` | id baris `beasiswa` | pembaruan tabel `beasiswa` |

**Ruling:** kedua id tidak boleh pernah dicampur. `beasiswa.id` dan `siswa.id`
adalah dua baris tabel yang berbeda, tidak ada hubungannya.

### R1.2 — Bug yang ditemukan & diperbaiki

Audit jalur tulis menemukan **empat** kelas kesalahan, semuanya would've
menimpa orang yang salah atau menggagalkan seluruh impor:

| # | Bug | Dampak | Perbaikan |
|---|---|---|---|
| 1 | `jalur-tulis.mjs` memakai `item.target.id` (id **beasiswa**) untuk `tx.siswa.update()` | menulis ke siswa yang salah | pakai `item.siswaId` |
| 2 | Perencana tidak pernah menyertakan `siswaId` pada baris `diproses` (0 dari 1.642 baris) | `siswaId` undefined → `BigInt(undefined)` → crash | `siswaId` diisi di semua baris |
| 3 | NIK placeholder `-` dipakai sebagai kunci pencocokan | 11 baris sumber semuanya menunjuk satu siswa (id 168); 10 di antaranya salah ditahan `nik-beda-nama` | placeholder dikeluarkan dari peta NIK (`prepareState` + `nikPencocok`) |
| 4 | Bentrok nilai UNIQUE (`siswa.nik`, `siswa.email`) tidak dideteksi | menulis email milik siswa lain → error constraint → **seluruh 1.648 baris** gagal | deteksi di perencana, alasan `nik-bentrok-unik` / `email-bentrok-unik` |

### R1.3 — Konflik tulis pada kolom siswa ditahan, bukan "yang terakhir menang"

Satu siswa boleh punya beberapa baris sumber (jenjang S1 + S2 + Profesi). Kalau
dua baris menulis kolom yang sama dengan nilai berbeda, hanya satu yang bisa
menang, dan "terakhir menang" berarti urutan file menentukan isi database.

**Ruling:** SEMUA baris yang bertabrakan ditahan dengan alasan
`konflik-tulis-siswa`. Patch `beasiswa` baris tersebut tetap ditulis (target
beasiswa unik per baris, jadi tidak bertabrakan).

### R1.4 — Pencocokan jenjang dibuat peka huruf besar-kecil

Sumber memakai `PROFESI`, database memakai `Profesi` untuk jenjang yang sama.
Tanpa normalisasi, baris tersebut kehilangan targetnya dan salah dilaporkan
sebagai `kandidat-baru` padahal baris itu sudah ada.

**Ruling:** perbandingan jenjang untuk pencocokan target memakai
`toLowerCase()`. `jenjangKanonik` **tetap tidak** dipakai untuk pencocokan
(ia memetakan banyak jenjang berbeda ke "Lainnya" → bisa collide pada satu
target, kelas kesalahan paling berbahaya).

### R1.5 — `degree_en` tidak lagi disalin dari sumber

Kolom `Degree (English)` di sumber memakai tanda kutip tipografis
(`Bachelor’s Degree`) dan memuat salah ketik (`Llicense`, 3 baris). Database
memakai kutip ASCII. Menyalinnya berarti menyimpan nilai yang berbeda dari
seluruh baris lain dan bergerak terus-menerus.

**Ruling:** `degree_en` SELALU diturunkan dari `DEGREE_EN[jenjangKanonik(...)]`.
Nilai `Lisensi` juga dikoreksi dari `Licensure` → `License` (nilai yang sudah
dipakai 6 baris di database).

### R1.6 — Jejak audit harus bisa dicari

Sebelumnya `penyimpan` dihitung lalu dibuang (`changed_by: null`,
`user_id: null`, `request_url: null`) — jejak impor tak bisa dibedakan dari
mutasi aplikasi biasa.

**Ruling:** penanda proses `import-staging` (nilai yang sudah dipakai
`import-staging.mjs` dan sudah ada di 363 baris `siswa`) ditulis ke
`audit_log.changed_by`, `app_logs.user_id`, dan `app_logs.request_url`
(`import:<tabel>`). Kolom `dientry_oleh` pada `siswa` & `beasiswa` juga
diisi nilai yang sama.

### R1.7 — `jenjang-berbeda-kampus-sama` sebagai alasan tersendiri

Baris yang punya beasiswa di kampus yang sama tapi jenjang berbeda (mis.
sumber `Associate Degree`, database `D3`) ditahan dengan alasan baru, bukan
`kandidat-baru` — supaya pemilik data bisa membedakannya dari peserta yang
benar-benar belum ada.

### R1.8 — Flag `--backfill` dihapus

Flag itu hanya mencetak peringatan tanpa melakukan apa pun (no-op yang
menipu). `backfillJenjang()` memang tak perlu dijalankan (audit menunjukkan
`jenjang IS NULL` = 0 pada `pembayaran`/`dokumen`/`dokumen_upload`), jadi
flag-nya dihapus daripada dipertahankan sebagai hiasan.

### R1.9 — Angka rekonsiliasi dikunci ulang

Aturan R1.2–R1.4 mengubah pengelompokan baris. Angka lama (diproses 1.642 /
ditahan 48) tidak berlaku lagi. Angka final (§R2) dihitung ulang oleh
perencana dan mengikat spec §3.

---

## R2 — Angka rekonsiliasi final (SHA-256 `e2d77b18…`)

Sumber: `dataset_PSSP`, 1.813 baris nonkosong, 91 kolom.

| Kategori | Jumlah |
|---|---:|
| Diproses | **1.650** |
| Ditahan | **40** |
| Dilewati | **123** |
| **Total** | **1.813** |

| Alasan | Jumlah |
|---|---:|
| `tanpa-nama` | 123 |
| `fallback-jenjang` | 15 |
| `target-berulang` | 15 |
| `master-belum-ada` | 5 |
| `konflik-tulis-siswa` | 4 |
| `nik-duplikat-sumber` | 2 |
| `jenjang-berbeda-kampus-sama` | 1 |

Perubahan terhadap hitungan pertama (diproses 1.642 / ditahan 48):

- **+10** baris `nik-beda-nama` palsu hilang (akibat R1.2 placeholder).
- **+1** baris `kandidat-baru` → kini `jenjang-berbeda-kampus-sama`.
- **+2** baris `kandidat-baru` → kini `diproses` (baris 417 & 1193; keduanya
  memang ada di DB —{id 358} & {id 17693} — dan sebelumnya salah hilang
  targetnya karena perbandingan jenjang peka huruf besar-kecil).
- **−4** baris `konflik-tulis-siswa` (baris 1182 & 1662 → 4 baris karena
  masing-masing siswa punya 2 baris sumber yang bertabrakan).

---

## R3 — Bukti verifikasi

Semua dijalankan terhadap `pssp_v2_import_test` (salinan dari bundel backup
`pssp-20261210-104817`), bukan terhadap `pssp_v2`.

| Kriteria | Perintah | Hasil |
|---|---|---|
| Rekonsiliasi utuh | `laporan-rekonsiliasi.mjs` | 1.650 + 40 + 123 = **1.813** ✓ |
| Uji unit | `vitest run tests/unit/impor-pssp.test.ts` | **27/27** ✓ |
| Suite server | `vitest run` | **340/340** ✓ (42 file) |
| Lint | `npm run lint` | 0 error ✓ |
| Build | `npm run build` | LOLOS ✓ |
| Impor nyata | `import-pssp.mjs --jalankan` (DB uji) | 1.648 baris ditulis, 3.292 jejak audit ✓ |
| Pasangan audit | hitung `audit_log` vs `app_logs` | 3.292 : 3.292 = **1:1** ✓ |
| Baris tak bertambah | `count(*)` | siswa 1.612 → 1.612 · beasiswa 1.691 → 1.691 ✓ |
| Produksi tak tersentuh | hitung pada `pssp_v2` | `audit_log` 3.107 · `app_logs` 3.651 · 0 baris `import-staging` ✓ |
| Idempotensi | impor kedua, bandingkan SHA-256 isi `siswa`+`beasiswa` (abaikan `updated_at`/`created_at`) | hash **identik** ✓ |
| Pemulihan | stub `audit-impor.mjs` melempar | importer gagal · checksum **identik** · 0 baris tersisa ✓ |

### R3.1 — Detail idempotensi

Impor pertama menulis 1.644 baris `siswa` + 1.648 baris `beasiswa`.
Impor kedua menulis 338 baris `siswa` + 1.648 baris `beasiswa` (baris `siswa`
menurun karena aturan "hanya isi kolom kosong" sudah terpenuhi pada impor
pertama). Hash isi tetap sama:

```
siswaHash    7368922321f4a76ab8e473a5a29725d50ba1f99d3e9b89daa0434ef6cda72493
beasiswaHash 5baba664ca6dc747000edb61118e036db7b629e4c373dd59fec1cade389fa743
```

Ditambah baris `audit_log`/`app_logs` dan menyentuh `updated_at` — itu
diizinkan oleh spec §6.0 butir 11. Yang diukur adalah nilai substantif.

### R3.2 — Detail pemulihan

Stub `audit-impor.mjs` yang melempar membuat importer berhenti dengan
`Impor gagal: STUB UJI: pencatatan audit gagal`. Snapshot sebelum/sesudah
identik pada keenam metrik (jumlah `siswa`, `beasiswa`, `audit_log`,
`app_logs`, checksum isi `siswa`, checksum isi `beasiswa`). Tidak ada baris
yang tersisa tertulis — seluruh transaksi terbatalkan.

### R3.3 — Jumlah `konflik-tulis-siswa` BERBEDA antar database: itu benar

Konflik `konflik-tulis-siswa` muncul **2 baris** saat dry-run terhadap
`pssp_v2` (produksi) tapi **4 baris** terhadap `pssp_v2_import_test` (salinan
bundel 10 Des). Itu bukan bug — itu konsekuensi aturan "baris beridentitas
lemah hanya boleh mengisi kolom yang masih kosong".

Siswa id 180 (`Stevinus Tabuni`) punya dua baris sumber:

| Baris | Bukti | Sumber `kabkota` | Perilaku |
|---|---|---|---|
| 212 | NIK | `Kabupaten Jayapura` | boleh menimpa |
| 1106 | nama | `Kota Jayapura` | hanya boleh mengisi kolom kosong |

- Di **produksi**, `kabkota` siswa 180 sudah terisi `Kabupaten Jayapura`.
  Baris 212 menulis nilai yang sama (aman); baris 1106 menemukan kolom sudah
  terisi jadi patch-nya kosong → **tidak ada bentrok** → 2 baris konflik.
- Di **salinan uji** (bundel 10 Des), `kabkota` siswa 180 masih `NULL`.
  Baris 212 mengisi `Kabupaten Jayapura`; baris 1106 juga mengisi kolom
  (masih kosong saat kedua baris dihitung) dengan `Kota Jayapura` → dua nilai
  berbeda untuk kolom yang sama → **kedua baris ditahan** → 4 baris konflik.

Konsekuensinya: **hasil dry-run bergantung pada state database**, bukan
sekadar pada file sumber. Ini memang perilaku yang diinginkan — bentrok
harus terlihat dan ditahan, bukan "yang terakhir menang". Yang penting
adalah perilaku tersebut **deterministik untuk state yang sama**: dua kali
dry-run pada database yang sama menghasilkan angka yang sama.

> Catatan: dataset `current-pssp.csv` memuat baris 212 dan 1106 dengan
> `kabkota` yang saling berbeda untuk orang yang sama. Ini pertanyaan untuk
> pemilik data (§10) — bukan sesuatu yang boleh diputuskan importer.

### R3.4 — Verifikasi determinisme

Dry-run dijalankan dua kali terhadap `pssp_v2_import_test` (state sama,
setelah impor) → jumlah & kategori identik. Terhadap `pssp_v2` (state
berbeda) → angka berbeda sesuai penjelasan R3.3.

---

## R8 — Impor ke produksi (`pssp_v2`), 2026-12-12

Tahap 2 yang tadinya hanya terverifikasi di database uji dijalankan ke
`pssp_v2` (produksi) setelah prasyarat berikut terpenuhi:

### R8.1 — Prasyarat & urutannya

| # | Prasyarat | Bukti |
|---|---|---|
| 1 | Backup pra-impor | `server/backups/pssp-preimport-20261212/` — 28 tabel, 16.109 baris, `database.json` + `schema.sql` + `manifest.json` |
| 2 | Kunci sumber terverifikasi | SHA-256 sumber `e2d77b18…` cocok dengan `sumberSha256` di berkas keputusan |
| 3 | Dry-run terhadap produksi | 1.650 diproses · 40 ditahan · 123 dilewati (1.813 total) |
| 4 | Berkas keputusan | `server/data/keputusan-impor.json` — daftar `disetujui` **kosong**, jadi hanya baris yang tak dipertanyakan yang ditulis |
| 5 | Eksekusi | `node scripts/import-pssp.mjs --file <csv> --jalankan` → 1.650 baris ditulis, 3.222 jejak audit, **satu transaksi** |

Backup pra-impor disimpan di luar Git (`server/backups/` sudah ada di
`.gitignore`) dan menjadi kriteria rollback: bila verifikasi pasca-impor
gagal, `restore.mjs` dengan bundel itu mengembalikan `pssp_v2` ke state
sebelum impor.

### R8.2 — Hasil impor produksi

```
baris ditulis      : 1650
baris ditolak      : 40
siswa diperbarui   : 1572
beasiswa diperbarui: 1650
baris audit        : 3222
```

### R8.3 — Verifikasi pasca-impor (produksi)

| Kriteria | Hasil |
|---|---|
| Pasangan audit 1:1 | `audit_log` 3.222 = `app_logs` 3.222 (siswa 1.572 · beasiswa 1.650) ✓ |
| Jumlah baris tabel tak berubah | siswa 1.612 → 1.612 · beasiswa 1.691 → 1.691 ✓ |
| Penanda jejak | `dientry_oleh='import-staging'`: siswa 1.596 · beasiswa 1.650 ✓ |
| **Isi per-baris cocok dengan sumber** | **18.719 perbandingan (1.662 siswa + 17.057 beasiswa) — 0 tidak cocok** ✓ |
| Struktur database utuh | 28 tabel · pembayaran 2.317 · dokumen 362 · users 4 ✓ |
| Aplikasi sehat | `GET /api/health` → 200 `{"status":"ok"}` ✓ |
| Idempotensi | impor kedua pada DB uji menghasilkan hash isi identik ✓ |

Verifikasi isi per-baris (`scripts/verifikasi-isi-impor.mjs`) adalah bukti
paling kuat: ia membandingkan nilai yang **seharusnya** tertulis dengan nilai
yang **nyata** tertulis, per baris per kolom — bukan sekadar "terjadi
perubahan".

### R8.4 — Alat verifikasi yang dibuat jadi permanen

Semula skrip verifikasi ditulis sekali-pakai (di-`_probe-*.mjs`) lalu
dihapus. Sekarang keduanya alat permanen di repo:

| Skrip | Fungsi |
|---|---|
| `scripts/verifikasi-impor.mjs` | snapshot sebelum/sesudah + uji kriteria penerimaan (pasangan audit, jumlah baris, jejak). `--simpan <file>` untuk menyimpan snapshot |
| `scripts/verifikasi-isi-impor.mjs` | bandingkan nilai yang tertulis vs yang seharusnya tertulis, per baris per kolom. Kode keluar 1 bila ada yang tidak cocok |
| `scripts/laporan-tertahan.mjs` | laporan Markdown + JSON per kategori penahanan, dengan penjelasan masalah & keputusan yang dibutuhkan — untuk pemilik data |

Ditambahkan juga skrip npm: `impor:pssp`, `impor:pssp:rekonsiliasi`,
`impor:pssp:tertahan`, `impor:pssp:verifikasi`, `impor:pssp:verifikasi-isi`.

### R8.5 — 40 baris yang tertahan

Laporan: `scripts/laporan-tertahan.mjs` → `baris-tertahan-<sha>.md`.

| Kategori | Jumlah |
|---|---:|
| `fallback-jenjang` | 15 |
| `target-berulang` | 15 |
| `master-belum-ada` | 5 |
| `nik-duplikat-sumber` | 2 |
| `konflik-tulis-siswa` | 2 |
| `jenjang-berbeda-kampus-sama` | 1 |

Baris-baris ini **tidak ditulis** dan menunggu keputusan pemilik data. Untuk
memprosesnya: perbaiki sumber atau master, catat nomor baris + alasan di
`server/data/keputusan-impor.json`, lalu jalankan impor ulang (berkas
keputusan terikat pada SHA-256 sumber — sumber berubah ⇒ keputusan lama tak
berlaku).

### R8.6 — Catatan: `parity-check.mjs` gagal di mesin ini

`npm run parity:check` gagal dengan `spawn mysql ENOENT` — MySQL tidak
terpasang di mesin ini. Itu tidak terkait perubahan impor (parity membandingkan
PostgreSQL dengan MySQL legacy). Tidak ada migrations/backend yang diubah,
jadi parity tidak bisa bergeser.

### R8.7 — Verifikasi ulang pada sesi lanjutan (2026-12-13)

Sesi sebelumnya berakhir sebelum commit terpasang. Verifikasi diulang dari nol
terhadap `pssp_v2` (produksi) untuk memastikan state yang diklaim benar-benar
ada, bukan sekadar catatan:

| Kriteria | Perintah | Hasil |
|---|---|---|
| Isi per-baris cocok dengan sumber | `verifikasi-isi-impor.mjs` | 1.650 baris · 1.662 + 17.057 = **18.719 perbandingan — 0 tidak cocok** ✓ |
| Pasangan audit 1:1 | `verifikasi-impor.mjs --simpan` | `audit_log` 3.222 · `app_logs` 3.222 (siswa 1.572 · beasiswa 1.650) ✓ |
| Jejak proses | query `audit_log.changed_by` | `import-staging` = **3.222** ✓ |
| Penanda baris | `dientry_oleh='import-staging'` | siswa 1.596 · beasiswa 1.650 ✓ |
| Jumlah baris tabel | `count(*)` | siswa 1.612 · beasiswa 1.691 ✓ |
| Struktur database | `information_schema.tables` | **28 tabel** ✓ |
| Baris lain utuh | `count(*)` | pembayaran 2.317 · dokumen 362 · users 4 ✓ |
| Laporan tertahan | `laporan-tertahan.mjs` | 40 baris: fallback-jenjang 15 · target-berulang 15 · master-belum-ada 5 · nik-duplikat-sumber 2 · konflik-tulis-siswa 2 · jenjang-berbeda-kampus-sama 1 ✓ |
| Unit test | `vitest run tests/unit/impor-pssp.test.ts` | **27/27** ✓ |
| Suite server | `vitest run` | **340/340** (42 file) ✓ |
| Suite web + shared | `npm run test` | web **454/454** (58 file) · shared **13/13** ✓ |
| Lint | `npm run lint` | 0 error (1 warning lama `upload.service.ts`) ✓ |
| Build | `npm run build` | LOLOS ✓ |
| Aplikasi sehat | `GET /api/health` | 200 `{"status":"ok"}` ✓ |

**Jebakan baru (terpindahkan):** server dev repo ini bind ke port **4010**,
bukan 4000 — port 4000 dipakai proses lain di mesin ini. Health check ke 4000
mengembalikan kosong (connection refused) dan terlihat seperti server mati,
padahal server berjalan normal di 4010. Always baca baris `"port"` dari log
startup sebelum concluding server tak jalan.

---

## R4 — Jebakan yang ditemukan (transferable)

- **ID berbeda tabel tak boleh dicampur dalam satu rencana.** `siswa.id` dan
  `beasiswa.id` sama-sama `BigInt` dan sama-sama "id baris" — kode yang
  memakai satu untuk keduanya lolos review mata. Perencana harus selalu
  membawa KEDUA id secara eksplisit.
- **Nilai UNIQUE di database harus dideteksi di lapisan sebelum tulis.**
  `siswa.nik` dan `siswa.email` punya index unik; menulis nilai milik orang
  lain menggagalkan SELURUH transaksi (bukan baris itu saja), karena impor
  sengaja satu transaksi.
- **Penanda bukan identitas.** NIK berupa `-` (dan nilai kosong) harus
  dikeluarkan dari peta pencocokan, bukan cuma dari validasi tulis.
  Database bisa saja punya baris dengan NIK persis `-`, dan itu berubah
  semua baris sumber bertanda `-` jadi menunjuk satu orang.
- **Perbandingan label sumber vs database harus disamakan normalisasinya.**
  Sumber `PROFESI` vs database `Profesi` → target hilang → baris dilaporkan
  sebagai "kandidat baru" padahal sudah ada. Gejalanya: jumlah
  `kandidat-baru` naik tanpa sebab.
- **`degree_en` jangan disalin dari sumber.** Sumber memuat tanda kutip
  tipografis & salah ketik; menyalinnya membuat baris bergerak terus.
  Nilai harus diturunkan dari kanonik yang sudah dipakai database.
- **Jejak audit tanpa penanda proses tak bisa dicari.** `changed_by: null`
  membuat baris impor indistinguishable dari mutasi aplikasi biasa.
- **Uji idempotensi harus mengukur ISI, bukan jumlah baris.** `updated_at`
  selalu berubah dan `audit_log` selalu bertambah; yang penting adalah
  checksum nilai substantif sebelum vs sesudah.
- **Uji pemulihan harus mengganti modul, bukan hanya hope.** Menempel stub
  yang melempar pada `audit-impor.mjs` membuktikan rollback tanpa perlu
  access ke database produksi.
- **Hasil dry-run bergantung pada state database, bukan hanya file sumber.**
  Aturan "hanya isi kolom kosong" membuat patch berbeda tergantung isi
  kolom di DB. Dua database dengan state berbeda bisa memberi jumlah baris
  tertahan berbeda untuk file sumber yang sama. Itu bukan bug — tapi
  laporan harus menyebut state yang dipakai, dan angkanya hanya boleh
  dibandingkan antar database dengan state yang sama.

---

## R5 — Yang TIDAK dikerjakan

> Catatan: butir "impor ke `pssp_v2`" di versi ledger sebelumnya sudah
> **selesai** — lihat §R8.

- **Tidak ada baris `ditahan` yang ditulis.** 40 baris tertahan menunggu
  keputusan pemilik data (§R8.5). Berkas keputusan
  `server/data/keputusan-impor.json` (tidak masuk Git) mengizinkan
  nomor baris + alasan saja.
- **Tab selain `dataset_PSSP` tidak diimpor.** `dataset_beasiswa` memang
  ditolak importer generik; memperbaikinya adalah pekerjaan terpisah.
- **Master `universitas`/`jurusan` tidak dibuat baru.** 5 baris tertahan
  dengan alasan `master-belum-ada`.
- **Tidak ada perubahan Prisma schema, API, atau `web/`.** Impor hanya
  menulis ke tabel `siswa` & `beasiswa` yang sudah ada.

---

## R6 — Perintah verifikasi

```bash
# Rekonsiliasi baca-saja (tidak menulis)
node server/scripts/laporan-rekonsiliasi.mjs --file <csv> --out <dir>

# Dry-run (tidak menulis)
cd server && node scripts/import-pssp.mjs --file <csv>

# Jalur tulis — hanya ke `pssp_v2` atau `pssp_v2_import_test`
cd server && DATABASE_URL="postgresql://…@127.0.0.1:5432/pssp_v2_import_test" \
  node scripts/import-pssp.mjs --file <csv> --jalankan

# Uji
cd server && npx vitest run tests/unit/impor-pssp.test.ts
cd server && npm run lint && npm run build
```

---

## R7 — Berkas yang disentuh

| Berkas | Status | Isi |
|---|---|---|
| `server/scripts/lib/impor-pssp.mjs` | baru | perencana murni (tanpa database) |
| `server/scripts/lib/audit-impor.mjs` | baru | `app_logs` + `audit_log` dalam transaksi mutasi |
| `server/scripts/lib/jalur-tulis.mjs` | baru | penerapan rencana dalam satu transaksi |
| `server/scripts/lib/keputusan-impor.mjs` | baru | berkas keputusan pemilik + penyaring baris |
| `server/scripts/laporan-rekonsiliasi.mjs` | baru | pelapor baca-saja (JSON + Markdown) |
| `server/scripts/import-pssp.mjs` | diubah | jalur tulis baru (dry-run bawaan) |
| `server/scripts/lib/peta-kolom.mjs` | diubah | opsi `pakaiPosisi` |
| `server/scripts/verifikasi-impor.mjs` | baru | snapshot + uji kriteria penerimaan impor |
| `server/scripts/verifikasi-isi-impor.mjs` | baru | bandingkan isi tertulis vs yang seharusnya (per baris/kolom) |
| `server/scripts/laporan-tertahan.mjs` | baru | laporan penahanan + keputusan yang dibutuhkan |
| `server/tests/unit/impor-pssp.test.ts` | baru | 27 uji aturan identitas & target |
| `server/package.json` | diubah | 5 skrip npm `impor:pssp:*` |
| `.gitignore` | diubah | `server/data/keputusan-impor.json` |
