# Rancangan Impor Data Staging PSSP (spesifikasi desain)

Status: **Tahap 2 (jalur tulis) selesai & terverifikasi** pada database uji
`pssp_v2_import_test`. Impor ke `pssp_v2` (produksi) **belum** dijalankan dan
masih butuh persetujuan terpisah. 40 baris tertahan menunggu keputusan
pemilik data (§10).

Tanggal: 2026-12-12
Sumber data: workbook Google Sheets *staging data* (dipanggil "staging data" pada pesan
pemilik), 10 tab, 5 di antaranya terlihat di menu.
Target data: PostgreSQL `pssp_v2` (skema `public`, 28 tabel) di `127.0.0.1`.

Ledger implementasi + bukti verifikasi:
`.superpowers/sdd/2026-12-12-impor-staging-tahap-2/progress.md`.

---

## 1. Tujuan dan alasan

Pemilik menyediakan workbook berisi data peserta beasiswa untuk dipetakan ke basis data
aplikasi PSSP Node.js. Pemetaan itu tidak boleh menimpa data orang atau beasiswa yang
salah. Karena itu pekerjaan ini dipecah dua:

1. **Rekonsiliasi** — membuktikan secara hitungan dan baris mana yang aman, mana yang
   perlu keputusan manusia. Tahap ini sudah dijalankan dan hasilnya di bagian 3.
2. **Impor** — menulis perubahan ke `pssp_v2`, hanya setelah aturan identitas disetujui
   dan terbukti pada salinan database uji.

Tahap 2 belum dijalankan. Dokumen ini merancang Tahap 2 dan mengunci Tahap 1 sebagai
batas bukti.

## 2. Batas bukti (apa yang benar-benar terverifikasi)

- Ekspor XLSX dan CSV dari workbook dapat diambil tanpa masuk akun. Sha256 CSV yang
  dipakai: `dataset_PSSP` = `e2d77b18e1bb0ebbd4eda702d6a18db244bdfa902e6ef382e786d958cab6f1c4`,
  `dataset_beasiswa` = `afa165d402cdacb857929905464a7ae28177b7541fd0207906bdebf425a43c27`.
  Sha256 itu sidik jari berkas, **bukan** ID revisi Google Drive. Ekspor ulang XLSX
  menghasilkan hash berbeda; itu sendiri bukan bukti data berubah.
- Simulasi memakai `node scripts/import-pssp.mjs --file <csv> --dry-run` dan
  `node scripts/import-staging.mjs --file <csv> --dry-run`. Keduanya tidak menulis.
- Pemeriksaan database memakai transaksi `SET TRANSACTION READ ONLY` terhadap `pssp_v2`
  di host lokal. Hitungan tabel sebelum dan sesudah simulasi sama
  (siswa 1.612 · beasiswa 1.691 · universitas 279 · jurusan 1.150 · dokumen 362 ·
  dokumen_upload 1.451 · pembayaran 2.317 · audit_log 3.107 · app_logs 3.651).
  Kesamaan hitungan **bukan** pembuktian bahwa setiap nilai kolom identik.
- Importer khusus PSSP hanya memproses `dataset_PSSP`. Importer generik
  (`import-staging.mjs`) menolak bentuk CSV `dataset_beasiswa` di baris 229
  (`Tidak ada baris data di CSV`) karena mengasumsikan baris kedua sebagai peta kolom.
- Yang **belum** terverifikasi: identitas orang pada 12 baris bertentangan, apakah
  dry-run sama persis dengan hasil impor nyata, apakah eksekusi kedua idempoten, dan
  perilaku pemulihan. Semua itu butuh pengujian mutasi pada database uji terpisah.

## 3. Hasil rekonsiliasi (ringkas, angka agregat)

> **Angka di bawah ini adalah hitungan AUDIT AWAL (aturan lama), bukan angka
> final.** Hitungan final dihitung ulang oleh perencana baru dan terkunci di
> §3.1. Perbedaan dijelaskan di §3.2.

| Pemeriksaan | Hasil |
|---|---|
| Masukan `dataset_PSSP` | 91 kolom, 1.813 baris nonkosong; 123 baris hanya berisi `id` + `siswa_id` (tanpa nama, dilewati importer) |
| Pemilihan siswa | 363 baris cocok via NIK, 1.327 via nama, 0 kandidat siswa baru |
| Identitas bertentangan | 12 baris: nama sheet berbeda dari nama pemilik NIK di DB. 10 di antaranya memakai penanda `-` pada NIK, 2 memakai NIK 16 digit yang duplikat di sumber. Ketujuh konflik email ada di dalam 12 ini, bukan 7 kasus tambahan |
| Kandidat beasiswa | 1.689 baris → pembaruan, 1 baris → pembuatan. Dari pembaruan: 1.676 cocok (siswa+jenjang+kampus), 13 memakai fallback "satu beasiswa dengan jenjang sama". 1.674 ID beasiswa unik jadi target; 15 target dipakai lebih dari sekali |
| Kemiringan database | `jenjang IS NULL` = 0 pada `pembayaran`, `dokumen`, `dokumen_upload` — tidak ada alasan menjalankan `backfillJenjang()` |

### 3.1 Angka final (terkunci, dihitung perencana baru)

Sumber: SHA-256 `e2d77b18e1bb0ebbd4eda702d6a18db244bdfa902e6ef382e786d958cab6f1c4`,
1.813 baris nonkosong.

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

Ledger rinci + bukti verifikasi:
`.superpowers/sdd/2026-12-12-impor-staging-tahap-2/progress.md`.

### 3.2 Mengapa angka audit awal tidak berlaku lagi

Empat aturan baru mengubah pengelompokan baris:

1. **NIK placeholder `-` dikeluarkan dari peta pencocokan.** Di database ada
   siswa dengan NIK persis `-` (id 168) dan sumber memuat 11 baris bertanda `-`.
   Semuanya menunjuk satu orang yang sama, dan 10 di antaranya salah ditahan
   sebagai `nik-beda-nama`. Sekarang penanda itu berarti "tidak ada NIK" dan
   baris dicocokkan lewat nama.
2. **Perbandingan jenjang dibuat peka huruf besar-kecil.** Sumber `PROFESI` vs
   database `Profesi`. Tanpa normalisasi, 2 baris kehilangan targetnya dan
   salah dilaporkan `kandidat-baru` padahal baris itu sudah ada.
3. **Bentrok nilai UNIQUE dideteksi.** 209 baris (email) + 333 baris (NIK)
   pada hitungan awal menulis nilai milik siswa lain; itu akan menggagalkan
   SELURUH transaksi impor.
4. **Konflik tulis antar baris untuk satu siswa dideteksi.** 2 siswa punya
   2 baris sumber masing-masing yang menulis `kabkota` berbeda.

Konsekuensinya: hitungan "363 cocok via NIK / 1.327 via nama" pada tabel di atas
tidak lagi berlaku sebagai hitungan perencana — perencana baru menghitung
sendiri, dan yang mengikat adalah angka §3.1.

Konsekuensi penting dari kode, bukan dari tebakan: pada
`server/scripts/import-pssp.mjs:206-232` konflik email hanya membuat **nilai email**
diabaikan; baris yang sama tetap membentuk pembaruan siswa dan beasiswa. Laporan CLI
yang menyebut "baris dilewati" tidak berarti perubahan kolom lain ikut dibatalkan.
Pemilihan target beasiswa ada di `server/scripts/import-pssp.mjs:288-317`.

## 4. Masalah yang harus diputuskan humans

1. **12 baris bertentangan.** NIK menunjuk satu orang, nama menunjuk orang lain.
   sourcedata baru bisa memperbaiki salah satunya; memilih otomatis berisiko menimpa
   orang yang salah. Bukti: perbedaan nama pada 12 baris dengan NIK tak kosong.
2. **13 baris memakai fallback jenjang.** Fallback "satu beasiswa dengan jenjang sama"
   dipilih ketika kombinasi (siswa, jenjang, kampus) tidak ketemu. Itu bisa benar
   (sumber memuat kampus yang ditulis berbeda) atau salah (mengarah ke beasiswa lain).
3. **15 target beasiswa dipakai lebih dari sekali.** Baris berbeda menulis ke ID
   beasiswa yang sama. Yang terakhir menimpa yang sebelumnya. Perlu urutan
   deterministik atau penahanan.
4. **1 kandidat pembuatan beasiswa.** Baris tanpa target sama sekali. Perlu persetujuan
   eksplisit, bukan default "buat saja".
5. **Sumber berubah.** Hash XLSX berubah antar-unduhan. Belum ada kebijakan sumber
   otoritatif (versi terkunci) yang disetujui.

## 5. Pendekatan yang dipertimbangkan

| Pendekatan | Isi | Trade-off |
|---|---|---|
| **A — Rekonsiliasi dulu, tulis nanti (disarankan)** | Kunci versi sumber, rekonsiliasi baca-saja, tahan baris ambigu, siapkan database uji, tulis setelah persetujuan terpisah | Paling lambat; tetapi satu-satunya cara yang tidak bisa menimpa orang yang salah |
| B — Laporkan saja | Gunakan agregat snapshot untuk laporan; tanpa importer | Cepat; tapi data tetap tidak masuk aplikasi dan masalah identitas tidak tertutup |
| C — Impor langsung dengan aturan otomatis | Terapkan importer apa adanya | Cepat; tetapi 12 baris bertentangan, 15 target berulang, dan 13 fallback akan ditulis tanpa keputusan manusia. **Tidak direkomendasikan** |

**Pilihan: A.** Dasar: 12 baris bertentangan tidak bisa diputuskan aturan mana pun tanpa
data pemilik. B tidak memenuhi tujuan "data masuk aplikasi". C melanggar tujuan utama
pekerjaan ini.

## 6. Bentuk akhir yang disepakati

### 6.0 Keputusan teknis yang diambil (bukan ditinggalkan kepada pemilik)

Beberapa pertanyaan teknis punya jawaban yang jelas dari kode dan tidak perlu
ditanyakan ke pemilik. Putusan ini mengunci perilaku implementasi.

1. **Database uji khusus impor, terpisah dari `vitest`.** Nama: `pssp_v2_import_test`.
   Alasan: `vitest.config.ts` mengalihkan `DATABASE_URL` ke `pssp_v2_test`, dan suite
   integrasi memanggil `resetDatabase()` yang mengosongkan seluruh tabel. Memakai
   database itu untuk uji impor akan menghapus salinan di tengah pengujian dan
   membatalkan bukti. `pssp_v2_import_test` tidak dipakai suite mana pun.
2. **Salinan data dibuat dari bundel backup aplikasi.** `node scripts/backup.mjs`
   menghasilkan `database.json` + `schema.sql`, lalu `node scripts/restore.mjs <bundel>
   --db-only --yes` mengisinya ke `pssp_v2_import_test` (tabel dibuat otomatis dari
   `schema.sql` bila kosong). Tidak memakai `pg_dump`/`pg_restore` karena bundel
   internal sudah memverifikasi konsistensi jumlah baris dan checksum.
3. **Pencocokan nama memakai normalisasi, bukan persis.** Pakai `kunciNama` dari
   `server/scripts/lib/csv.mjs` (huruf kecil, tanda baca dan spasi dirapikan). Alasan:
   `findFirst({ mode: 'insensitive' })` yang dipakai sekarang tidak unik dan mengambil
   kandidat pertama, dan itu bisa menulis ke orang yang salah tanpa jejak.
4. **Nama dengan lebih dari satu kandidat ditahan.** Kalau kunci nama cocok dengan lebih
   dari satu baris siswa di DB, baris ditahan dengan alasan `nama-ambigu`. Tidak ada
   pemilihan "ambil yang pertama" dan tidak ada tie-break diam-diam. Pada snapshot audit
   ini jumlah kandidat ambigu = 0, jadi aturan ini tidak mengubah hitungan sekarang;
   ia melindungi jalur tulis dari data yang berubah.
5. **Satu transaksi untuk seluruh impor.** Semua mutasi + `audit_log` + `app_logs`
   dalam satu `$transaction` dengan `{ timeout: 600000, maxWait: 30000 }`. Kegagalan
   apa pun membatalkan seluruh impor, bukan sebagian. Prerequisite: seluruh data
   diperhitungkan lebih dulu pada fase baca, agar transaksi hanya menulis.
6. **`backfillJenjang()` tidak dijalankan.** Data audit menunjukkan `jenjang IS NULL` = 0
   pada `pembayaran`, `dokumen`, dan `dokumen_upload`. Menjalankannya tanpa kebutuhan
   adalah risiko yang tidak perlu diambil. Fungsinya tidak dihapus dari kode, hanya
   tidak dipanggil oleh jalur impor baru (flag `--backfill` opsional, non-default).
7. **Audit ditulis manual di skrip lewat modul audit sendiri.** `writeAudit` ada di
   `src/services/audit.service.ts` (TypeScript, sudah ditranspilasi ke `dist/`) dan
   skrip `.mjs` tidak boleh mengimpor `dist/` karena coupling pada hasil build.
   Modul baru `server/scripts/lib/audit-impor.mjs` menulis `app_logs` + `audit_log`
   dalam transaksi yang sama dengan mutasi, dengan aturan serialisasi sama
   (`BigInt` menjadi string, `Decimal` menjadi number, `Date` menjadi ISO).
   Identitas pencatat: `changed_by` = `null`, `user_id` = `null`,
   `dientry_oleh` = `impor-staging`, `server_ip` = `null`, `request_url` = `null`.
   Jejak audit ditautkan ke proses impor lewat `dientry_oleh`, bukan lewat user.
8. **Impor hanya lewat `dataset_PSSP`.** Tab lain di luar cakupan sampai ada permintaan
   eksplisit. `dataset_beasiswa` memang tidak bisa dibaca importer generik dalam format
   sekarang, dan memperbaikinya adalah pekerjaan terpisah.
9. **Baris master `universitas` dan `jurusan` tidak dibuat baru.** Fase 2 hanya boleh
   memakai master yang sudah ada. Nama kampus atau jurusan yang belum ada dilaporkan
   sebagai `ditahan` dengan alasan `master-belum-ada`. Menambah baris master adalah
   mutasi yang bentuknya belum direkonsiliasi.
10. **Cakupan kolom = 47 kunci `PETA_PSSP` saja; kolom 48 sampai 91 diabaikan.**
    Fallback posisi pada `petaIndeks` **dinonaktifkan** untuk jalur impor ini: pemetaan
    harus lewat nama header, supaya label berulang di blok dokumen tidak pernah
    mengambil alih. Kolom di luar 47 kunci dilaporkan sebagai `diabaikan`, tidak
    ditulis.
11. **Idempotensi diukur pada isi, bukan pada jumlah baris audit.** Impor kedua pada
    salinan yang sama boleh menambah baris `audit_log` dan `app_logs`, dan boleh
    menyentuh `updated_at`. Yang diukur adalah jumlah baris yang nilai substantifnya
    berubah. Kriteria: 0 perubahan substantif. `updated_at` dan `created_at` tidak
    dihitung.
12. **123 baris yang hanya berisi `id` dan `siswa_id` masuk kategori `dilewati`**, alasan
    `tanpa-nama`. `siswa_id` dari sumber **tidak** dipakai untuk mencocokkan siswa: pada
    audit, nilai `id` dan `siswa_id` pada ekspor tidak berkorelasi dengan id database
    (seluruh 1.813 nilai berbeda antar-snapshot), jadi memakainya berisiko menulis ke
    orang yang salah.
13. **NIK hanya sah bila 16 digit.** NIK `-` atau format lain diperlakukan sebagai "tidak
    punya NIK": baris dicocokkan lewat nama. Bila baris punya NIK non-16-digit yang
    **tidak** sama dengan NIK pada siswa yang dipilih lewat nama, baris ditahan dengan
    alasan `nik-tidak-cocok`.
14. **Angka rekonsiliasi lama dihitung dengan aturan lama.** Aturan 13 mengubah
    pengelompokan beberapa baris. Karena itu angka final harus dihitung ulang oleh
    perencana baru dan dikunci ulang di dalam dokumen ini. Angka dari audit tetap
    dipakai sebagai bukti historis, bukan sebagai target uji.
15. **Kunci sumber diverifikasi ulang tepat sebelum eksekusi tulis.** SHA-256 CSV
    dibandingkan dengan nilai yang terikat pada berkas keputusan pemilik. Bila
    berubah, seluruh keputusan pemilik batal dan laporan harus diulang.
16. **Kunci target beasiswa memakai string jenjang mentah, bukan jenjang kanonik.**
    `jenjangKanonik` hanya dipakai untuk mengisi `degree_en`, bukan untuk mencocokkan
    target. Alasannya: kanonik memetakan banyak jenjang ke "Lainnya", sehingga
    beberapa jenjang berbeda bisa collide pada satu target — itu persis kelas
    kesalahan yang paling berbahaya (beasiswa orang A tertimpa oleh orang B).
    Pilihan ini mempertahankan angka rekonsiliasi yang sudah direkonsiliasi.
17. **Baris yang identitasnya hanya didukung nama tidak menimpa nilai yang sudah ada.**
    Aturannya: hanya kolom yang masih kosong di database yang diisi, seperti
    `patchUntuk` di `server/scripts/lib/impor-siswa.mjs`. Nilai yang sudah ada tidak
    pernah ditimpa oleh baris yang identitasnya lemah. Baris yang identitasnya kuat
    (NIK 16 digit cocok dan nama sama) tetap boleh memperbarui nilai nonkosong.
    Alasan: 1.327 baris hanya punya bukti nama, dan menimpa email/provinsi/tanggal
    lahir orang yang mungkin salah adalah risiko utama yang harus dihindari.
18. **Skrip impor punya pengaman nama database.** Jalur tulis hanya boleh jalan bila
    nama database adalah `pssp_v2` (produksi, tahap terpisah dan diizinkan terpisah)
    atau `pssp_v2_import_test` (salinan uji). Nama lain termasuk `pssp_v2_test`
    dipolak. Penjaga ini mencegah impor tak sengaja ke database suite vitest.
19. **Rencana ini berakhir di database uji.** Tahap impor nyata ke `pssp_v2` berada di
    luar rencana ini dan perlu persetujuan terpisah: backup pra-impor, kunci sumber
    diverifikasi, dan kriteria rollback yang disepakati.

### 6.1 Aturan identitas

1. Kunci sumber: nama tab + waktu respons + SHA-256 CSV. Perubahan hash membatalkan
   nomor baris lama dan memaksa laporan ulang.
2. Setiap baris sumber memperoleh **satu** hasil utama: `diproses`, `ditahan`, atau
   `dilewati` — dengan alasan. Jumlah hasil harus sama dengan jumlah baris nonkosong.
   Konflik email dicatat sebagai **atribut**, bukan kategori baris baru.
3. Baris ditahan bila: NIK bertentangan dengan nama, target tidak unik, kandidat
   pembuatan, master kampus/jurusan belum ada, atau nama cocok lebih dari satu siswa.
   Baris tanpa NIK tidak otomatis ditahan; ia diproses lewat nama dengan aturan
   "hanya isi kolom kosong" (putusan 6.0 butir 17).
4. Baris yang cocok via NIK **dan** nama sama → proses, boleh memperbarui nilai
   nonkosong.
5. Baris yang cocok via NIK tapi nama berbeda → tahan (12 baris pada snapshot audit).
6. Baris tanpa NIK (atau NIK tidak sah) tapi nama cocok → proses dengan aturan
   "hanya isi kolom kosong". Bila baris punya NIK non-16-digit yang **tidak** sama
   dengan NIK pada siswa yang dipilih lewat nama → tahan, alasan `nik-tidak-cocok`.
7. NIK yang sudah dipakai baris lain di sumber yang sama → baris kedua ditahan.

### 6.2 Aturan target beasiswa

1. Target ditentukan oleh (siswa, jenjang mentah, universitas) persis seperti kode
   sekarang (`import-pssp.mjs:288-300`). `jenjangKanonik` **tidak** dipakai untuk
   pencocokan target (putusan 6.0 butir 16).
2. Fallback "satu beasiswa dengan jenjang sama" **dihapus dari jalur tulis**; baris
   fallback masuk daftar tertahan sampai pemilik memutuskan.
3. Target yang dipakai lebih dari sekali ditahan seluruhnya (bukan "yang terakhir
   menang").
4. Kandidat pembuatan baru memerlukan daftar persetujuan eksplisit dari pemilik.

### 6.3 Bentuk keluaran

- Laporan rekonsiliasi **tanpa identitas mentah**: hanya nomor baris, kategori, dan
  alasan. Nama/NIK/email/rekening tidak masuk laporan umum.
- Laporan dapat diverifikasi ulang: skrip yang sama, input yang sama, hash sama →
  output sama.

## 7. Lapisan yang akan dibangun

| Lapisan | Berkas | Tanggung jawab |
|---|---|---|
| Pemetaan kolom | `server/scripts/lib/peta-kolom.mjs` (modifikasi kecil) | Tambahkan opsi `petaIndeks(header, peta, { pakaiPosisi: false })` supaya jalur impor bisa mematikan fallback posisi |
| Perencana impor | `server/scripts/lib/impor-pssp.mjs` (baru) | Fungsi murni: baris CSV + state DB yang sudah dibaca -> rencana `{ aksi, alasan, target }` per baris. Tanpa database, bisa diuji |
| Audit impor | `server/scripts/lib/audit-impor.mjs` (baru) | Tulis `app_logs` + `audit_log` dalam transaksi yang sama dengan mutasi; serialisasi aman untuk JSON |
| Pelapor | `server/scripts/laporan-rekonsiliasi.mjs` (baru) | Jalankan perencana, tulis JSON + ringkasan Markdown, bandingkan SHA-256 sumber dengan berkas keputusan |
| Pelindung eksekusi | `server/scripts/import-pssp.mjs` (modifikasi) | Jalur tulis baru: baca semua -> rencana -> baca berkas keputusan -> satu transaksi tulis. `--dry-run` jadi default; `--jalankan` mensyaratkan nama database yang diizinkan dan berkas keputusan yang SHA-256 sumbernya cocok |
| Berkas keputusan | `server/data/keputusan-impor.json` (baru, di luar repo lewat `.gitignore`) | Berisi SHA-256 sumber, daftar nomor baris yang diizinkan, alasan, dan penanda persetujuan |
| Uji | `server/tests/unit/impor-pssp.test.ts` (baru) | Menguji aturan identitas dan target dengan fixture CSV kecil |

Tidak ada perubahan skema Prisma. Tidak ada perubahan API web. Tidak ada perubahan
di `web/`. `import-staging.mjs` (importer generik) tidak disentuh pada tahap ini.

## 8. Batasan yang tidak boleh dilanggar

- Tidak menulis ke database legacy `pssp` (MySQL) maupun `pssp_parity`.
- Tidak menjalankan `resetDatabase()`/seed terhadap `pssp_v2` yang berisi data ini.
- Setiap mutasi menulis `audit_log` **dan** `app_logs`; kegagalan audit membatalkan
  mutasi.
- Soft delete (`deleted_at`), bukan hapus permanen.
- Pembatasan wilayah di service layer.
- Komentar kode dan penjelasan logika bisnis dalam Bahasa Indonesia.
- Dependency versi tetap.
- Legacy PHP di `app/`, `libs/`, `helpers/`, `system/`, `config.php` tidak disentuh.

## 9. Kriteria penerimaan

Tahap per tahap ada perintah yang membuktikan, bukan "terlihat benar":

| Tahap | Perintah / pemeriksaan | Lolos bila |
|---|---|---|
| Kunci versi | `sha256sum` CSV tab yang dipakai | Hash tercatat; perubahan hash memaksa laporan ulang |
| Rekonsiliasi | `node scripts/laporan-rekonsiliasi.mjs --file <csv> --dry-run` | `diproses + ditahan + dilewati = 1.813`; 0 baris tanpa alasan |
| Aturan identitas | `npm run test --workspace=server` (file `impor-pssp.test.ts`) | Uji RED→GREEN pada 12 kasus bertentangan, 13 fallback, 15 target berulang, 1 pembuatan |
| Uji salinan | `node scripts/backup.mjs`, lalu `restore.mjs <bundel> --db-only --yes` ke `pssp_v2_import_test`, impor di sana | Tidak satu baris ke `pssp_v2`; semua perubahan tercatat di `audit_log` + `app_logs` |
| Audit wajib | `grep -c "impor-staging" ` pada `audit_log` di database uji | Setiap baris mutasi punya pasangan `app_logs` + `audit_log`; jumlah `audit_log` untuk `dientry_oleh` = `impor-staging` sama dengan jumlah baris yang ditulis |
| Idempotensi | impor kedua pada salinan yang sama | Nol pembuatan/pembaruan substantif |
| Pemulihan | sengaja gagalkan pencatatan audit (mis. stub `audit-impor.mjs` melempar) | Mutasi batal: jumlah baris `siswa` dan `beasiswa` di database uji sama seperti sebelum impor |
| Integritas | `npm run lint && npm run test && npm run build` | Semua lulus |

## 10. Yang tersisa untuk pemilik

Lima pertanyaan di bawah hanya bisa dijawab pemilik data. Sisanya sudah diputuskan di
bagian 6.0 dan tidak perlu 다시 ditanyakan.

1. **12 baris bertentangan.** Untuk masing-masing: nama yang benar, NIK yang benar, atau
   "baris ini bukan peserta".
2. **1.327 baris yang hanya cocok via nama.** Boleh diproses dengan aturan "hanya isi
   kolom kosong" (putusan 6.0 butir 17), atau perlu bukti kedua (misalnya NIK dari
   sumber lain) sebelum diproses sama sekali? Perbedaan ini menentukan apakah aturan
   17 berlaku bagi 73% baris sumber.
3. **13 baris fallback jenjang** (kombinasi siswa + jenjang + kampus tidak ketemu, lalu
   jatuh ke "satu beasiswa dengan jenjang sama"). Digabung ke satu baris, ditahan, atau
   dipetakan ke beasiswa tertentu?
4. **15 target berulang dan 1 kandidat pembuatan.** Target berulang ditahan seluruhnya
   (usul bawaan) atau ada yang boleh ditulis? Kandidat pembuatan satu: boleh dibuat atau
   ditahan?
5. **Bentuk berkas keputusan.** Usul bawaan: `server/data/keputusan-impor.json` dengan
   isi `{"sumberSha256":"...","disetujuiOleh":"...","disetujuiPada":"YYYY-MM-DD","disetujui":[{"baris":219,"alasan":"..."}]}`.
   Perlu disetujui agar jalur tulis dapat membedakan "ditahan" dari "boleh ditulis".
   Identitas mentah (nama/NIK) tidak masuk berkas ini, hanya nomor baris dan alasan.
   Berkas ini **tidak** masuk Git: `.gitignore` diberi entri untuk `server/data/`.
   `disetujuiOleh` dan `disetujuiPada` membuat keputusan bisa ditelusuri ke pihak yang
   menanggung jawabannya, tanpa mencatat identitas peserta.

Tidak ada tenggal yang mengunci keputusan di atas; bagian yang tidak bergantung
keputusan (perencana murni, pelapor, jalur audit, unit test) bisa dikerjakan lebih dulu.

Catatan: keputusan pemilik terikat pada SHA-256 sumber. Bila workbook berubah,
keputusan lama tidak berlaku pada data baru dan laporan harus diulang.

## 11. Yang sudah dikerjakan dan tidak akan diulang

Laporan rekonsiliasi lengkap dengan tabel inventaris workbook, rekap baris, dan daftar
baris yang perlu keputusan ada di
`C:/Users/Saiful/AppData/Local/hermes/cache/scratch/PSSP-audit-staging-e2d77b18.md`.
Angka di dokumen itu sudah direkonsiliasi silang: 123 + 363 + 1.327 = 1.813;
1.676 + 13 = 1.689; 1.689 + 1 = 1.690; 1.689 − 1.674 = 15; 10 + 2 = 12; 7 ≤ 12.
