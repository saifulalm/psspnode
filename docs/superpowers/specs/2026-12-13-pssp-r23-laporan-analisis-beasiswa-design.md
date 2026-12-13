# R23 — Laporan Analisis Beasiswa PSSP

Tanggal: 2026-12-13 · Status: **disetujui untuk implementasi**

## 1. Intent & why

Tombol "Unduh PDF provinsi" di halaman `/analysis` sudah ada, tapi **hasilnya
bukan laporan** — ia pdf polos tanpa nilai analisis. Audit terhadap PDF yang
dihasilkan dari payload API nyata (mode `semua`, 1.622 peserta) menemukan 8
cacat substantif:

| # | Cacat | Bukti terukur |
|---|---|---|
| 1 | **Header kolom-1 semua tabel sama** — "Sebaran kabupaten/kota" muncul di tabel kampus, jurusan, gender, negara, jenjang, program | 10 header salah di 4 halaman (`laporanProvinsi.ts:24` memakai `kolomSebaran` untuk semua bagian) |
| 2 | **Bagian Wawasan kosong** — `wawasan: []` padahal `wawasanProvinsi.ts` sudah menghitung 9 jenis insight | `laporanProvinsi.ts:140` |
| 3 | **Judul kosong** — "Laporan Analisis Beasiswa PSSP — " tanpa nama provinsi di mode `semua` | `payload.provinsi` = `""` |
| 4 | **Tanpa grafik** — laporan 100% teks & tabel, nol visualisasi | 4 halaman, tak ada path/rect |
| 5 | **Tren bulanan & kelanjutan tak dipakai** — datanya ada di payload | `lembar.trenBulanan`, `lembar.kelanjutan` |
| 6 | **Angka mentah** — "291000000" tanpa pemisah ribuan/mata uang | `laporanProvinsi.ts:136-137` |
| 7 | **Tanpa daftar isi** | 9 bagian, tak ada navigasi |
| 8 | **Tanpa perbandingan antar provinsi** — `perProvinsi` ada di payload tapi tak dipakai | `lembar.perProvinsi` |

Judul tugas: "buat lebih detail dan bagus, pastikan sangat bagus detail
organized styled". Jadi targetnya bukan "perbaiki bug" tapi **laporan yang
sesuai untuk presented & dibagikan ke pengambil keputusan**.

## 2. Scope

### 2.1 Yang dikerjakan

| Item | Keputusan |
|---|---|
| `web/src/features/analysis/laporanPdf.ts` | **Diperluas**: primitif grafik (bar, donut, garis tren, progress bar), daftar isi, kotak KPI, format angka |
| `web/src/features/analysis/laporanProvinsi.ts` | **Ditulis ulang**: susun isi lengkap per mode (`provinsi` / `semua`) |
| `web/src/features/analysis/wawasanProvinsi.ts` | **Dipakai** (bukan lagi `[]`) — insight masuk PDF |
| `web/src/features/analysis/lembarProvinsi.ts` | Ditambah tipe helper bila perlu |
| `web/src/i18n/kamus.ts` | Kunci baru untuk label baru (id + en, sinkron) |
| `web/src/features/analysis/LembarProvinsiPage.tsx` | Tombol unduh tetap; nama file & isi PDF ikut mode |
| Test | `laporanPdf.test.ts` (existing) + test baru untuk `laporanProvinsi` |

### 2.2 Yang TIDAK dikerjakan

- **Bukan** menulis writer XLSX/DOCX dari nol (dependensi baru + Algorithms
  yang sangat banyak). Format keluaran = **PDF saja** (tombol yang sudah ada).
- **Bukan** mengganti generator PDF. `laporanPdf.ts` menulis PDF 1.4 langsung
  ke byte tanpa dependensi — fondasi itu bagus dan harus diperluas, bukan
  dibuang.
- **Bukan** menyentuh server / row-scope. Semua angka tetap dari payload yang
  sudah di-scope server.
- **Bukan** mengubah halaman `/analysis` (UI web tak berubah, hanya isi PDF).

## 3. Prinsip desain

1. **Satu sumber angka.** PDF memakai `LembarProvinsi` yang sudah ada — tak
   ada perhitungan baru, tak ada angka yang bisa berbeda dari UI.
2. **Tabel & grafik valorar sama.** Setiap sebaran punya tabel (angka presisi)
   DAN grafik (pola visual). Grafik tak menggantikan angka.
3. **Setiap grafik bertanda.** Tiap grafik wajib punya judul + keterangan
   sumbu/catatan sumber, supaya tak ada interpretasi yang mengada-ada.
4. **Tanpa dependensi baru.** PDF tetap ditulis manual ke byte.
5. **WinAnsi.** Teks Latin-1; karakter di luar itu jadi "?" (batasan
   generator yang ada — tak diubah).

## 4. Struktur laporan (mode `provinsi`)

| # | Bagian | Isi | Visual |
|---|---|---|---|
| 0 | **Kop** | Judul + nama provinsi, subjudul, meta (sumber, waktu, cakupan) | Pita aksen + logo-teks |
| 1 | **Daftar isi** | Nomor + judul bagian, dengan penanda halaman | Teks 2 kolom |
| 2 | **Ringkasan eksekutif** | 8 KPI | Kotak KPI 4×2 (label kecil, nilai besar, satuan) |
| 3 | **Profil wilayah** | 8 provinsi di cakupan + posisi provinsi terpilih | Bar horizontal (share) |
| 4 | **Sebaran territorial** | kab/kota | Bar horizontal + tabel |
| 5 | **Institusi & bidang studi** | kampus, jurusan | Bar horizontal + tabel |
| 6 | **Komposisi peserta** | gender, status siswa, status beasiswa | Donut + tabel |
| 7 | **Studi di luar negeri** | negara tujuan | Bar horizontal + tabel |
| 8 | **Jenjang & program** | jenjang, program | Bar horizontal + tabel |
| 9 | **Tren & kelanjutan** | tren bulanan 12 bulan, transisi jenjang | Grafik garis + tabel transisi |
| 10 | **Kualitas data** | kelengkapan 5 dimensi | Progress bar per dimensi |
| 11 | **Wawasan & rekomendasi** | insight terurut risiko→kuat | Kartu berwarna + rekomendasi |
| 12 | **Catatan metodologi** | sumber, normalisasi wilayah, definisi | Teks bullet |

## 5. Struktur laporan (mode `semua`)

Sama seperti di atas, dengan perbedaan:

- Judul: "Laporan Analisis Beasiswa PSSP — Seluruh Wilayah", tanpa nama
  provinsi (memperbaiki cacat #3).
- Bagian 3 jadi **"Perbandingan Antar Provinsi"** — tabel + bar horizontal
  untuk seluruh provinsi, dengan provinsi terpilih disorot.
- Semua KPI memakai angka gabungan seluruh cakupan.
- Insight dihitung dari lembar gabungan.

## 6. Primitif PDF baru (`laporanPdf.ts`)

| Primitif | Fungsi | Catatan |
|---|---|---|
| `kotakKpi` | Kotak KPI berlabel + nilai besar + satuan | Border tipis + nilai bold 15pt |
| `barHorizontal` | Bar horizontal untuk sebaran | Sumbu Y = label, panjang ∝ nilai, label nilai di ujung bar |
| `donut` | Donut komposisi | Path busur + legenda |
| `garisTren` | Garis tren bulanan | Path polyline + titik + label sumbu X |
| `progressBar` | Progress bar kelengkapan | Bar isi + persentase + ambang |
| `daftarIsi` | Daftar isi bernomor | Judul + nomor halaman estimasi |
| `formatAngka` | Pemisah ribuan | 291000000 → "291.000.000" |
| `formatMataUang` | Angka + "Rp" | Rp 291.000.000 |
| `formatPersen` | Persen 1 desimal | 25,3% (pakai koma = konvensi ID) |

**Batas PDF yang dihormati:** A4 (595,28 × 841,89 pt), margin 46 pt, area
isi 503,28 pt. Font Helvetica + Helvetica-Bold, WinAnsi.

## 7. Aturan yang tak boleh dilanggar

| Aturan | Detail |
|---|---|
| Angka tunggal | PDF & UI harus menampilkan angka **identik** — tak ada pembulatan tambahan |
| Row-scope | Tak ada perubahan server ⇒ tak ada perubahan akses data |
| Tanpa dependensi baru | Tak ada `npm install` — PDF tetap manual |
| Komentar Bahasa Indonesia | Semua komentar & label teknis |
| Idempoten | Unduh dua kali ⇒ byte identik (kecuali cap waktu di meta) |
| Tak merusak | `buatPdfLaporan` yang sudah ada tetap kompatibel — `daftarPdf.ts` memakainya |

## 8. Definition of Done

1. Header kolom-1 tiap tabel **sesuai dimensinya** (kabkota ≠ kampus ≠ jurusan).
2. Bagian Wawasan berisi insight dari `wawasanProvinsi.ts` (bukan `[]`).
3. Judul berisi nama provinsi (mode `provinsi`) / "Seluruh Wilayah" (mode `semua`).
4. Laporan punya ≥ 4 jenis grafik: bar horizontal, donut, garis tren, progress bar.
5. Tren bulanan & kelanjutan jenjang tampil (data sudah ada di payload).
6. Angka diformat: ribuan, mata uang, persen koma.
7. Daftar isi ada di halaman 2.
8. PDF mode `semua` memuat perbandingan antar provinsi.
9. `npm run lint` 0 error · `npm run test` hijau · `npm run build` LOLOS.
10. PDF hasil akhir dirender ke PNG & **diperiksa secara visual** (bukan
    hanya dicek byte-nya) — minimal: judul terisi, tak ada header salah,
    grafik tak tumpang tindih, tabel tak terpotong, jumlah halaman wajar.

## 9. Risiko

| Risiko | Mitigasi |
|---|---|
| Path PDF salah (garis tak tertutup) | Verifikasi visual PNG tiap primitif; bandingkan sebelum/sesudah |
| Teks tumpang tindih grafik | Semua primitif mengukur tinggi sendiri & `pastikan()` sebelum menulis |
| Tabel memanjang halaman | `pastikan()` + ganti kepala tabel saat halaman baru (sudah ada) |
| Angka desync UI ↔ PDF | PDF hanya membaca `LembarProvinsi`; tak ada perhitungan ulangi |
| Font tak punya glyph | `keWinAnsi` sudah menandai "?" — cetakan satu kata "Rp" & "%" aman (Latin-1) |
