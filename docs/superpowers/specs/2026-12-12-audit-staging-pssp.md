# Audit data staging PSSP: hasil simulasi dan usulan sebelum impor

**Keputusan yang disarankan:** gunakan `dataset_PSSP` sebagai sumber rekonsiliasi siswa dan beasiswa; jangan jalankan impor tulis. Ada 12 baris yang NIK-nya memilih siswa dengan nama berbeda. Pemilik data perlu menetapkan identitas yang benar. Laporan ini bukan persetujuan impor dan tidak memuat nama, NIK, email, rekening, atau tautan dokumen peserta.

## 1. Sumber dan batas bukti

- Sumber: workbook Google Sheets *staging data* yang dibagikan pemilik. Ekspor XLSX dan CSV dapat diunduh tanpa masuk akun saat pemeriksaan. Karena memuat identitas peserta, sebaiknya pemilik membatasi akses berbagi; izin tidak diubah dalam audit.
- Versi yang diperiksa: respons XLSX pada **12 Desember 2026, 08:57:18 UTC**, SHA-256 `27539248b36e72a92d7480458f97f36f8c311643d2eb833d9ec31f45c30938f0`; respons CSV `dataset_PSSP` pada **09:04:26 UTC**, SHA-256 `e2d77b18e1bb0ebbd4eda702d6a18db244bdfa902e6ef382e786d958cab6f1c4`. Itu waktu respons dan sidik jari berkas, bukan ID revisi Google Drive atau waktu terakhir diedit. Ekspor ulang XLSX menghasilkan hash berbeda; itu sendiri bukan bukti peserta atau nilai akademik berubah.
- Penentuan baris dan simulasi menggunakan **CSV tab yang benar**, bukan menganggap setiap ekspor XLSX identik. Kecocokan NIK berarti skrip menemukan nilai yang sama di database, bukan identitas orang sudah terverifikasi. Referensi baris di bawah berlaku hanya pada hasil ekspor tersebut.
- Target pemeriksaan: PostgreSQL lokal `pssp_v2`, skema `public` (28 tabel). Rekonsiliasi memakai `transaction_read_only=on`. Kedua importer hanya dijalankan dengan `--dry-run`. Hitungan sembilan tabel yang diperiksa sama sebelum/sesudah simulasi: siswa 1.612, beasiswa 1.691, universitas 279, jurusan 1.150, dokumen 362, dokumen_upload 1.451, pembayaran 2.317, audit_log 3.107, app_logs 3.651. Kesamaan hitungan bukan pembuktian bahwa semua nilai database identik; bukti tidak menulis dari proses ini juga berasal dari jalur `--dry-run` dan transaksi baca-saja.

## 2. Workbook aktual

Baris pada tabel ini adalah **baris XLSX dengan nilai tersimpan**, termasuk header dan baris pemetaan jika ada. Bukan jumlah peserta unik. Kolom terakhir menghitung nilai galat yang tersimpan saat ekspor, bukan hasil menghitung ulang formula.

| Tab | Tampil di menu | Baris bernilai | Sel dengan teks formula | Nilai galat |
|---|---|---:|---:|---:|
| `dataset_PSSP` | Ya | 1.814 | 11.178 | 0 |
| `dataset_beasiswa` | Ya | 365 | 8.350 | 0 |
| `dataset_document` | Ya | 364 | 3.634 | 0 |
| `dataset_universitas` | Ya | 60 | 53 | 0 |
| `TOTAL` | Ya | 13 | 66 | 0 |
| `dataset_siswa` | Tidak | 365 | 725 | 0 |
| `dataset_riwayatpendidikan` | Tidak | 408 | 4.615 | 361 |
| `RAW` | Tidak | 371 | 3.115 | 0 |
| `dataset_transkripinvoice` | Tidak | 1.769 | 5.256 | 0 |
| `Activity Log` | Tidak | 5.850 | 304 | 256 |

Pada `dataset_riwayatpendidikan` ditemukan 354 `#REF!` dan 7 `#N/A`; pada `Activity Log`, 43 `#REF!`, 212 `#N/A`, dan 1 `#ERROR!`. Di XLSX terdapat sel teks bersama (`s`), angka atau sel tanpa tipe eksplisit (`n`), serta teks hasil perhitungan (`str`). CSV tidak menyimpan tipe, format tampilan, atau formula. Kolom NIK pada blok peserta memiliki 4 sel angka (`n`), 359 sel teks hasil perhitungan (`str`) dengan nilai tersimpan. Untuk keputusan identitas, pertahankan karakter NIK asli; jangan mengubahnya ke bilangan atau menebak digit yang hilang. `TOTAL`, log, dan tab tersembunyi tidak otomatis termasuk cakupan impor.

## 3. Rekonsiliasi simulasi

| Pemeriksaan | Hasil pada snapshot |
|---|---|
| Masukan `dataset_PSSP` | 91 kolom, 1.813 baris nonkosong setelah header. Sebanyak 123 hanya berisi `id` dan `siswa_id`; karena nama kosong, proses melewatinya. 1.690 baris sisanya diproses. Kolom setelah blok 47 kolom pertama tidak berisi nilai pada baris data. |
| Pemilihan siswa | 363 baris cocok lewat nilai NIK, 1.327 lewat nama, 0 kandidat siswa baru. Tak ditemukan nama dengan lebih dari satu kandidat di DB lokal pada pembandingan nama yang diseragamkan; itu tidak membuktikan identitas. Dari 363 NIK tak kosong, 11 berisi penanda `-` dan 6 lain tidak memenuhi format 16 digit. |
| Identitas bertentangan | Pada 12 baris, nama pada sheet berbeda dari nama milik NIK yang dipilih di DB. Sepuluh memakai penanda `-`; dua lainnya memakai NIK 16 digit yang berulang di sumber. Ketujuh konflik email termasuk di sini, bukan tujuh kasus tambahan. |
| Kandidat beasiswa | 1.689 baris diarahkan ke pembaruan dan 1 ke pembuatan. Dari kandidat pembaruan, 1.676 cocok menurut siswa, jenjang, dan kampus; 13 memakai aturan cadangan satu beasiswa dengan jenjang sama. Sebanyak 1.674 ID beasiswa unik menjadi target pembaruan; 15 target muncul lebih dari sekali. Ini **bukan** 1.689 baris DB yang terbukti berbeda nilainya. |
| Tab `dataset_beasiswa` | Pengujian ulang pada CSV asli (SHA-256 `afa165d402cdacb857929905464a7ae28177b7541fd0207906bdebf425a43c27`) berhasil: 363 siswa, 363 beasiswa, 52 universitas, 268 pasangan universitas/jurusan. Ada 364 baris nonkosong setelah header, salah satunya peta kolom. Angka ini ringkasan sumber, **bukan** perubahan yang diperlukan di DB. Jangan menjumlahkannya dengan `dataset_PSSP`. |
| Dokumen, transkrip, dan pembayaran | Tab terpisah bukan bukti bahwa berkas masih ada atau tautannya bisa dibuka. Di DB, `jenjang IS NULL` berjumlah 0 masing-masing pada `pembayaran`, `dokumen`, dan `dokumen_upload`. Tidak ada alasan menjalankan pengisian massal kolom ini pada snapshot tersebut. |

**Mengapa tujuh konflik email tidak aman untuk diabaikan:** `server/scripts/import-pssp.mjs:208` menaikkan penghitung konflik dan mengabaikan **nilai email**. Eksekusi tetap menyusun perubahan siswa dan beasiswa pada baris yang sama. Laporan CLI yang menyebut *baris dilewati* tidak berarti perubahan pada kolom lain ikut dibatalkan. Kriteria pemilihan beasiswa dan pembaruan dapat ditelusuri di `server/scripts/import-pssp.mjs:305`. Pada importer generik, `server/scripts/import-staging.mjs:263` mengembalikan ringkasan sebelum tahap tulis, sehingga dry-run generik bukan uji kecocokan ID dengan DB target.

### Baris yang perlu keputusan pemilik

Nomor baris sesuai tampilan `dataset_PSSP` pada snapshot, dengan header sebagai baris 1. Tidak termasuk 123 baris tanpa nama. **Jangan langsung mengganti NIK atau memilih nama sheet sebagai pemenang**: ketidakselarasan terbukti, pemilik identitas yang benar belum diketahui.

| Baris sheet | Isi kolom NIK menurut kategori | Juga bentrok email |
|---:|---|---|
| 219 | NIK 16 digit | Ya |
| 341 | NIK 16 digit | Ya |
| 405 | Penanda kosong | Tidak |
| 406 | Penanda kosong | Tidak |
| 407 | Penanda kosong | Tidak |
| 408 | Penanda kosong | Tidak |
| 419 | Penanda kosong | Ya |
| 420 | Penanda kosong | Ya |
| 421 | Penanda kosong | Ya |
| 422 | Penanda kosong | Ya |
| 423 | Penanda kosong | Ya |
| 425 | Penanda kosong | Tidak |

## 4. Pilihan dan rencana yang dapat diuji

**Pilihan A (disarankan):** jadikan keluaran berikutnya daftar rekonsiliasi untuk ditinjau pemilik, tanpa mengubah aplikasi maupun data. **Pilihan B:** bila tujuannya hanya pelaporan, gunakan agregat dari snapshot dan nyatakan baris bermasalah terpisah; tidak perlu pekerjaan importer. **Pilihan C:** bila tujuan akhirnya impor, rancangan aturan identitas dan cakupan tab harus disetujui dahulu. Jangan mengimpor kedua tab ke entitas yang sama sebagai dua kumpulan data terpisah.

| Tahap yang diusulkan | Pemeriksaan / kriteria penerimaan |
|---|---|
| Kunci versi sumber | Catat nama tab, waktu respons, SHA-256 CSV. Bila hash berubah, batalkan penggunaan nomor baris lama dan ulangi laporan. Cocokkan header pada blok kolom peserta; label berulang pada blok dokumen tidak boleh mengambil alih. |
| Rekonsiliasi baca-saja | Setiap baris sumber memiliki satu hasil utama: diproses, ditahan, atau dilewati dengan alasan. Totalnya harus sama dengan jumlah baris nonkosong. Catat konflik email sebagai atribut tambahan, bukan kategori baris baru. Jangan mengekspor identitas mentah ke laporan umum. |
| Tinjau keputusan identitas dan target | Tahan NIK kosong, penanda, tidak valid, atau bertentangan dari pencocokan NIK otomatis. Baris yang hanya cocok lewat nama butuh bukti kedua atau persetujuan pemilik. Setiap target yang dipakai berulang, aturan kampus cadangan, dan satu kandidat beasiswa baru harus memiliki keputusan sebelum masuk daftar tulis. Nol keputusan ambigu pada daftar tulis; sisanya tetap tertahan. |
| Buktikan perubahan di database uji terpisah (belum dijalankan) | Setelah rancangan disetujui: bandingkan nilai per kolom, pisahkan tidak berubah dari perlu diubah, dan pastikan nilai kosong tidak menghapus data lama. Ulangi snapshot yang sama: nol pembuatan/pembaruan substantif pada percobaan kedua. Uji kegagalan audit: mutasi harus batal; mutasi yang berhasil tercatat di `audit_log` dan `app_logs`. Jangan menjalankan pengujian reset atau seed pada `pssp_v2` berisi data ini. |
| Persetujuan tulis terpisah | Pemilik menyetujui snapshot, tab, daftar perubahan dan pengecualian. Cadangan beserta uji pemulihan tersedia sebelum tindakan tulis. Pengisian `jenjang`, impor dokumen, dan akses file fisik memerlukan kebutuhan tersendiri. Tidak satu pun tahap tulis dijalankan sebagai bagian audit ini. |

**Status:** sumber, perilaku simulasi, lokasi konflik, dan batas bukti sudah diperiksa. Ini usulan untuk tinjauan, bukan implementasi, impor riil, atau hasil uji pemulihan.
