# R23 — Laporan Analisis Beasiswa PSSP (PDF)

Status: **selesai 2026-12-13**

Spec: `docs/superpowers/specs/2026-12-13-pssp-r23-laporan-analisis-beasiswa-design.md`

## Ruling R23

- **Tanpa dependensi baru.** PDF tetap ditulis manual ke byte (PDF 1.4,
  Helvetica + WinAnsiEncoding) oleh `laporanPdf.ts`. Tak ada `npm install`.
- **Satu sumber angka.** PDF hanya membaca `LembarProvinsi` — payload yang
  sama dengan halaman `/analysis`. Tak ada perhitungan ulangi ⇒ PDF tak
  mungkin berbeda dari layar.
- **Tabel & grafik bernilai sama.** Tiap sebaran punya KEDUA-nya: grafik
  (pola visual) + tabel (angka presisi). Grafik tak menggantikan angka.
- **Nomor halaman daftar isi dihitung dua-pass.** `buatPdfLaporan` render
  pass-1 untuk mengukur nomor halaman tiap bagian, lalu pass-2 menulis
  nomor itu ke daftar isi. Tanpa cara ini nomor halaman cuma tebakan.
- **Daftar isi berdiri sendiri.** Kop → halaman sampul; daftar isi →
  halaman tersendiri; isi laporan → halaman baru lagi.
- **Kolom pertama tiap tabel sesuai dimensinya.** `kolomSebaran(t, kunci)`
  menerima kunci i18n per dimensi; tak ada lagi satu header untuk semua.
- **Grafik & tabel harus memakai angka yang sama.** Grafik perbandingan
  memakai `barisBeasiswa`, tabel juga `barisBeasiswa` (bukan `peserta`) —
  kolomnya berlabel "Beasiswa".
- **Mode `semua` = seluruh wilayah; mode `provinsi` = profil wilayah.**
  Judul mode `semua` memakai "Seluruh Wilayah", bukan nama provinsi kosong.
- **Kunci i18n baru wajib ada di `id` DAN `en`.** `KunciTerjemah =
  keyof typeof id` ⇒ menambah kunci hanya di `en` langsung menggagalkan
  `tsc`.
- **Skrip spike berada di `server/scripts/`** (`spike-laporan-pdf.mjs` ambil
  payload API, `spike-bangun-pdf.ts` bangun PDF) — alat verifikasi, bukan
  bagian runtime.

## Cacat yang ditutup (audit PDF lama)

| # | Cacat | Perbaikan |
|---|---|---|
| 1 | Header kolom-1 semua tabel sama | `kolomSebaran(t, judulKolom)` per dimensi (Kabupaten/Kota, Kampus, Jurusan, Gender, Status siswa, Status beasiswa, Negara, Jenjang, Program, Provinsi, Bulan) |
| 2 | Bagian Wawasan kosong | `susunWawasanProvinsi(lembar)` → 8 insight terurut risiko→kuat |
| 3 | Judul kosong di mode `semua` | `laporanWilayahSemua` = "Seluruh Wilayah" |
| 4 | Tanpa grafik | 4 jenis: bar horizontal, donut, garis tren, progress bar |
| 5 | Tren & kelanjutan tak dipakai | `lembar.trenBulanan` + `lembar.kelanjutan` jadi bagian tersendiri |
| 6 | Angka mentah | `formatAngka` (titik ribuan), `formatRupiah` ("Rp …"), `formatPersen` (koma desimal) |
| 7 | Tanpa daftar isi | `daftarIsi` + nomor halaman terukur dua-pass |
| 8 | Tanpa perbandingan antar provinsi | Bagian "Perbandingan antar provinsi" (mode `semua`) + "Profil wilayah" (mode `provinsi`) |

## Jebakan khas PSSP (R23)

- **`KunciTerjemah = keyof typeof id` ⇒ `id` adalah sumber kebenaran.**
  39 kunci baru (37 label + 2 profil wilayah) ditambahkan ke `id` DAN `en`;
  menambah ke `en` saja langsung menggagalkan `tsc`.
- **Perubahan i18n tak terlihat oleh suite test.** `t()` jatuh ke
  `kamus[kunci] ?? kunci` ⇒ kunci hilang hanya kelihatan di browser/
  PDF sebagai raw key. Verifikasi WAJIB di artefak nyata.
- **Overlap bbox ≠ overlap visual.** Ekstraksi span PDF memberi bbox
  ascender/descender Helvetica ⇒ dua baris berurutan "overlap" ~3.9pt
  vertikal. Ambang yang dipakai: overlap > 1pt horizontal DAN > 2pt
  vertikal; 1 temuan pada 9 halaman = bukan bug.
- **`daftarIsi` tanpa `kunci` = nomor halaman tak terukur.** Kunci pada
  `BagianLaporan` & item daftar isi WAJIB diisi, dan pemetaan dilakukan
  lewat `petaHalaman` callback + `Map` (bukan indeks array — indeks
  bergeser kalau ada bagian tanpa kunci).
- **Grafik & tabel bisa memakai angka berbeda tanpa error.** kolom
  "Beasiswa" berisi `peserta` = bug logika yang lolos semua pemeriksaan
  byte. Uji: grafik & tabel harusJUMLAH sama.
- **PDF bisa "sukses" padahal kosong.** `susunIsiLaporanProvinsi` pernah
  mengembalikan `bagian: []` tanpa error. Uji: minimal 1 bagian per
  dimensi + minimal 1 grafik per jenis.

## Verifikasi akhir R23

- lint 0 error (2 warning pre-existing di `arsip`/`dokumen`, bukan file R23)
- web test **467/467** (59 file; +13 test R23 di 2 berkas)
- server test **376/376** (45 file)
- build LOLOS (web + server)
- db:seed OK · e2e **21/21** · verify:seed LOLOS
- visual-parity "Tidak ada deviasi visual" (2 halaman)
- PDF nyata dari payload API (mode `semua`, 1.622 peserta / 1.702 baris):
  **9 halaman**, 16 entri daftar isi dengan nomor halaman terukur,
  8 insight, 13 bagian, 76.697 byte
- inspeksi visual PNG (pymupdf, 100 dpi) halaman 1,2,3,5,7,8,9:
  judul terisi, grafik bar/donut/garis/progress benar, tabel tak terpotong,
  tak ada teks bertabrakan
- overlap bbox terukur: 1 temuan (3.9pt vertikal, artefak ascender/
  descender) ⇒ bukan bug visual
- tabel `pssp_v2` = **28**
