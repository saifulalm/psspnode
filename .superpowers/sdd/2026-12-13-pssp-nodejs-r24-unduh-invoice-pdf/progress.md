# R24 — Unduh Invoice PDF (bilingual ID/EN, kaya detail)

Spec: `docs/superpowers/specs/2026-12-13-pssp-r24-unduh-invoice-pdf-design.md`
Status: **selesai 2026-12-13**
Commit: (lihat `git log --oneline -3`)

## Ringkasan

Tombol unduh invoice **tidak ada** di aplikasi sebelum R24. Yang ada cuma
`POST /api/pembayaran/:id/print` (HTML print preview, label hardcoded
Indonesia di server — server tak tahu bahasa pengguna) dan
`POST /api/beasiswa/:id/print` (idem). ACL `pembayaran` juga tak punya
`printpreview`, jadi route print pembayaran praktis tak bisa dipakai role
non-admin.

R24 menambah jalur unduh **PDF** yang dibangun di **klien** ⇒ label otomatis
mengikuti bahasa topbar (ID/EN), tanpa dependensi baru dan tanpa menyentuh
server.

## Yang dibuat

| Artefak | Isi |
|---|---|
| `web/src/features/pembayaran/invoicePdf.ts` | Penyusun & pembangun PDF invoice (satu + rekap gabungan) |
| `web/src/features/pembayaran/invoicePdf.test.ts` | 23 uji: struktur, bilingual, fallback, format angka |
| `web/src/features/analysis/laporanPdf.ts` | Ekstensi: `BagianLaporan.kop`, `BagianLaporan.halamanBaru`, `Dokumen.kopBagian()` |
| `web/src/features/pembayaran/PembayaranListPage.tsx` | Tombol "Unduh Invoice (PDF)" per baris + "Unduh Semua" di header |
| `web/src/features/pembayaran/PembayaranList.test.tsx` | 2 uji UI: tombol Unduh Semua menghasilkan PDF; menu aksi punya item unduh |
| `web/src/i18n/kamus.ts` | 103 kunci `bayar.pdf.*` (id + en) |
| `server/scripts/spike-invoice-pdf.mjs`, `spike-bangun-invoice-pdf.ts` | Spikat: bangun PDF dari payload API nyata |

## Ruling R24

- **Ekspor bilingual WAJIB dibangun di klien** (ruling permanen dari R23).
  Server tak tahu bahasa pengguna ⇒ `POST /:id/print` **bukan** jalur
  ekspor bilingual dan tak boleh disamarkan sebagai "download".
- **Angka invoice asli HANYA dari `GET /api/pembayaran/:id/rincian`.**
  Endpoint list tak memuat `charges`/`credits`/`balance`/`statement_date`/
  `due_date`/`invoice_number`. "Unduh Semua" ⇒ N request paralel batas 6.
- **"Unduh Semua" = baris yang TERMUAT + filter aktif**, bukan seluruh
  tabel (ruling permanen R23). Caption PDF menyatakan hal ini eksplisit.
- **Nilai tak terbaca ditulis "Tidak terbaca"**, bukan nol — "Rp 0"
  disalahartikan sebagai "invoice tanpa tagihan".
- **Status pembayaran tak diterjemahkan** — nilai enum DB = nilai legacy
  persis ("Belum Dibayar"/"Siap Dibayar"/"Sudah Dibayar"). Menerjemahkan
  akan merusak kecocokan filter di layar.
- **Tak ada perubahan server** — 0 route baru, 0 perubahan ACL.

## Jebakan khas PSSP (R24) — baca sebelum redesign PDF berikutnya

- **Header tabel yang terpotong = lebar kolom, bukan bug wrap.**
  `bungkusTeks()` di `laporanPdf.ts` MEMANGGAL kata di tengah ⇒ header
  "Th. Akademik" pada kolom lebar-1 jadi "Th." + "Akademik" (terpotong),
  "Tanggal bayar" jadi "Tanggal". Rumus: lebar teks ≈ `em * ukuran * 1.04`
  (`lebarTeks`), kolom rekap lebar-1 ≈ 55.9pt ⇒ usable 47.9pt. Solusi:
  pakai **label pendek** khusus tabel rekap (`bayar.pdf.rekapKolomTahun`
  "Th.", `rekapKolomTotal` "Total", `rekapKolomTanggal` "Tgl. Bayar").
  Verifikasi: hitung `lebarTeks(header, 8, true) <= lebarKolom - 8`.
- **`KunciTerjemah = keyof typeof id` ⇒ `id` adalah sumber kebenaran.**
  103 kunci baru WAJIB ada di `id` DAN `en`; menambah ke `en` saja
  langsung menggagalkan `tsc`.
- **Nomor halaman daftar isi = dua-pass.** `daftarIsi` pada rekap harus
  punya `kunci` yang sama dengan `BagianLaporan.kunci` (`invoice-<id>`),
  kalau tidak semua entri menunjuk halaman yang sama.
- **Kop per-bagian ≠ kop dokumen.** `Dokumen.kop()` = blok aksen setinggi
  halaman penuh; `Dokumen.kopBagian()` = blok ringkas (34pt + meta) supaya
  beberapa invoice muat per halaman. Salah pilih ⇒ PDF rekap 200+ halaman.
- **Perubahan i18n tak terlihat oleh suite test** — `t()` jatuh ke
  `kamus[kunci] ?? kunci`, jadi kunci hilang hanya kelihatan di PDF sebagai
  RAW KEY. Verifikasi WAJIB di artefak nyata (ekstraksi teks PDF +
  `vision_analyze` PNG), bukan lewat test.
- **Format mata uang non-IDR.** Invoice PSSP dalam USD. Format id-ID
  menulis "US$10.891,00" — titik terbaca sebagai pemisah ribuan ⇒
  ambigu. Solusi: `formatMataUang()` memakai locale `en-US` untuk
  USD/EUR/GBP, id-ID untuk yang lain.
- **JSDOM tak menyediakan `URL.createObjectURL`/`revokeObjectURL`.** Stub
  KEDUA-nya (revoke dipanggil lewat `setTimeout` setelah unduhan) kalau
  menguji tombol unduh — kalau hanya stub `createObjectURL`, test meledak
  "URL.revokeObjectURL is not a function" sebagai *unhandled error*.
- **MUI `MenuItem` aksi baris = `role="menuitem"`**, bukan `li`. Selector
  `li` tak akan menemukan "Unduh Invoice (PDF)" — klik harus menyasar
  `[role=menuitem]`.
- **Harness paritas visual ME-rewrite PNG baseline** (drift byte encoder,
  bukan perubahan visual). Restore baseline PNG agar commit fokus.
- **Legacy PHP untuk harness butuh router shim** (`legacy-render-router.php`
  di luar repo legacy) — `php -S` polos menyajikan CSS sebagai `text/html`
  ⇒ legacy tampil tanpa gaya ⇒ puluhan deviasi palsu. Lokasi:
  `C:/Users/Saiful/AppData/Local/hermes/cache/scratch/legacy-render-router.php`.
  Legacy root checkout ini = `D:/laragon/www/pssp-dev` (DB MySQL
  `pssp_render`, user `root`, password kosong). PHP 8.3:
  `/d/laragon/bin/php/php-8.3.16-Win32-vs16-x64/php.exe`; MySQL 8.4:
  `/d/laragon/bin/mysql/mysql-8.4.3-winx64/bin`.

## Verifikasi R24 akhir

lint 0 error (3 warning lama) · shared **30/30** · server **376/376** (45 file)
· web **489/489** (60 file) · build LOLOS · db:seed OK · e2e **21/21** ·
verify:seed LOLOS · **visual-parity "Tidak ada deviasi visual"** (2 halaman:
`login`, `passwordmanager`) · tabel `pssp_v2` = **28**.

Artefak nyata (dari UI browser, bukan simulator):

| Dokumen | Ukuran | Isi terverifikasi |
|---|---|---|
| `invoice-gilbert-ariel-pangkali-2390.pdf` | 10.697 byte, 2 halaman | KPI 6 kotak, tabel identitas/rincian/administrasi, catatan metodologi, tanpa raw key |
| `rekap-invoice-100.pdf` | 710.607 byte, 105 halaman | Sampul + KPI agregat + tabel rekap 100 baris + 101 bagian invoice, 100 entri daftar isi bernomor halaman |
| Spike ID 5 baris | 42.287 byte, 8 halaman | Kop per-bagian, daftar isi, header tabel tak terpotong |
| Spike EN 5 baris | 42.418 byte, 8 halaman | Seluruh label berbahasa Inggris, tanpa raw key |

Ekstraksi teks PDF (pymupdf) pada 5 PDF: **0 raw key** (`bayar.pdf.*`).
Inspeksi visual PNG halaman 1, 2, 3 rekap + halaman 1 satu invoice (ID & EN):
tanpa overlap, header kolom utuh.
