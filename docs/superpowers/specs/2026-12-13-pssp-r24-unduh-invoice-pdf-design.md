# R24 — Unduh Invoice PDF (bilingual ID/EN, kaya detail)

Status: **selesai 2026-12-13** — implementasi mengikuti spec ini persis; ledger:
`.superpowers/sdd/2026-12-13-pssp-nodejs-r24-unduh-invoice-pdf/progress.md`
Tanggal: 2026-12-13

## Masalah

Tombol "Download Invoice" **belum ada** di aplikasi. Yang ada sekarang:

| Permukaan | Kondisi sekarang |
|---|---|
| `/pembayaran` (Invoice & Transkrip) | **TIDAK ADA** tombol unduh/cetak sama sekali. Hanya "Lihat / Edit / Hapus" di menu aksi baris. |
| `POST /api/pembayaran/:id/print` | Ada, tapi mengembalikan **HTML print preview** dengan label **hardcoded Indonesia** di server (`server/src/controllers/pembayaran.controller.ts:194-215`). Server tak tahu bahasa pengguna ⇒ HTML selalu Bahasa Indonesia. |
| `POST /api/beasiswa/:id/print` | Sama — HTML, hardcoded Indonesia, dan hanya bisa diakses dari `BeasiswaListPage`. |
| `RincianBiaya` (Profil Beasiswa) | Sudah membaca angka **asli** dari invoice PDF: `charges`, `credits`, `balance`, `statement_date`, `due_date`, `due_date_text`, `invoice_number`, `semester`, `student_name`, `currency`. Ini sumber data terbaik yang sudah ada. |
| ACL `pembayaran` | Role administrator punya `['list','view','add','edit','editfield','delete','import_data']` — **tanpa `printpreview`**, padahal route `/:id/print` butuh izin `printpreview`. Akibatnya endpoint print pembayaran praktis tak bisa dipakai role non-admin. |

Kesimpulan: **belum ada jalur unduh invoice sama sekali**, dan jalur print yang ada tidak bilingual.

## Keputusan (dipilih pengguna)

- **Jalur: reuse `laporanPdf.ts` (klien).** Generator PDF R23 sudah lengkap (KPI, tabel, 4 jenis grafik, daftar isi, nomor halaman dua-pass, format ribuan/rupiah/persen) dan **tanpa dependensi baru**. Karena dibangun di klien, ia otomatis mengikuti bahasa aktif (ID/EN) — tak perlu kamus diduplikasi di server.
- **Permukaan: Halaman Invoice & Transkrip (`/pembayaran`)** — tombol **Unduh Invoice** per baris + tombol **Unduh Semua** (PDF gabungan multi-invoice).

## Tujuan

1. Operator dapat mengunduh invoice sebagai PDF dari `/pembayaran`, satu per satu atau sekaligus semua baris yang sedang tampil.
2. Isi PDF **mengikuti bahasa yang dipilih** di topbar (ID atau EN) — judul, label, kolom tabel, catatan, dan nama file.
3. Isi PDF **maksimal detail**: seluruh data baris pembayaran + angka asli dari invoice (charges / credits / balance / statement date / due date / invoice number / semester) + status + dokumen.
4. Tak ada dependency baru; tak ada perubahan endpoint server.

## Batasan (non-goal)

- **Tak mengubah** `POST /api/pembayaran/:id/print` (HTML print preview). Itu jalur legacy/parity; menyentuhnya berisiko merusak paritas. R24 menambah jalur PDF baru di klien.
- **Tak mengubah** `BeasiswaListPage` atau halaman Profil Beasiswa (keputusan pengguna: permukaan = `/pembayaran` saja).
- **Tak menyentuh** server. Semua perubahan di `web/`.
- **Tak ada OCR/ekstraksi baru** — angka invoice yang sudah dibaca server (`GET /api/pembayaran/:id/rincian`) dipakai apa adanya.
- **Nama file** mengikuti bahasa: `invoice-2024-2025-semester-1.pdf` (ID/EN sama karena field teknis), tapi bagian yang inherently bahasa-dependent (mis. "Lampiran Transkrip") mengikuti kamus.

## Pendekatan

### A. Modul baru `web/src/features/pembayaran/invoicePdf.ts`

Modul menyusun `IsiLaporan` dari satu baris pembayaran + rincian invoice, lalu memanggil `buatPdfLaporan`.

Struktur PDF per invoice:
1. **Kop** — judul "Invoice & Transkrip", subjudul nama peserta, meta (tahun akademik, semester, jenjang, provinsi/kab-kota).
2. **Kotak KPI** — 6 kotak: Total Invoice (kolom DB), Total Tagihan (charges), Kredit (credits), Sisa Tagihan (balance), Status, Jatuh Tempo.
3. **Tabel Identitas Peserta** — NIK, nama, provinsi, kab/kota, gender, email, telepon, jenjang, tahun akademik, semester.
4. **Tabel Rincian Invoice** — statement date, due date, invoice number, semester (dari invoice), currency, sumber baca.
5. **Tabel Dokumen & Administrasi** — invoice link, transcript link, bukti pembayaran, tanggal rilis invoice, tanggal rilis transkrip, tanggal pembayaran, keterangan, dientry oleh, aktif record.
6. **Catatan metodologi** — menyatakan angka berasal dari pembacaan invoice PDF asli, dan menandai nilai yang tidak terbaca.

### B. "Unduh Semua" — PDF gabungan

Satu PDF berisi:
- Sampul: judul "Rekap Invoice & Transkrip", meta jumlah baris + filter aktif + waktu unduh.
- Ringkasan KPI agregat: jumlah invoice, total nominal, sudah/ belum/ siap dibayar, total sudah dibayar.
- Tabel rekap satu baris per invoice (nama, tahun, semester, status, total, tanggal bayar).
- **Satu bagian per invoice** (dengan `kunci` unik) berisi ringkasan invoice-nya, dipaginasikan otomatis oleh `laporanPdf.ts`.

Butuh ekstensi kecil pada `laporanPdf.ts`: **kop per-bagian** supaya setiap invoice punya judul sendiri, dan `daftarIsi` yang memuat seluruh invoice.

### C. Format angka & tanggal mengikuti bahasa

- `formatNominal` memakai `Intl.NumberFormat(bahasa === 'en' ? 'en-US' : 'id-ID')`.
- `formatTanggal` memakai `formatTanggalBahasa(iso, bahasa)` yang sudah ada di `kamus.ts`.
- Mata uang invoice (biasanya USD) diformat dengan `Intl.NumberFormat(bahasa, { style: 'currency', currency })` — Indonesian style writes "Rp" for IDR, "US$" for USD.

### D. i18n

Semua label PDF lewat `t()`. Kunci baru families:
- `bayar.pdf.*` — judul, subjudul, label KPI, judul bagian, header tabel, catatan.
- `bayar.pdf.kolom.*` — header kolom tabel.
- `bayar.pdf.unduh*` — label tombol.

Setiap kunci WAJIB ada di `id` DAN `en` (R22/R23 ruling: `KunciTerjemah = keyof typeof id`).

### E. UX

- Tombol **"Unduh Invoice"** (PDF) di `LegacyActionMenu` tiap baris — ikon `picture_as_pdf` (Material Icons v1.011: `picture_as_pdf` **tidak ada** ⇒ pakai `description` atau `file_download`; cek lewat pengukuran lebar glyph).
- Tombol **"Unduh Semua"** di header halaman — PDF gabungan seluruh baris yang termuat + filter aktif.
- State `busy` per baris (mutasi React Query) supaya tak ada klik ganda.
- Toast/alert bila gagal (pakai pola snackbar yang sudah ada di repo).

### F. Endpoint data

- Baris list sudah memuat `total_invoice`, `status_pembayaran`, `invoice_link`, `transcript_link`, `tanggal_*`, `siswa` (nama, nik, provinsi, kabkota, email, notelp, jkelamin).
- Yang **tidak** ada di list: `charges`/`credits`/`balance`/`statement_date`/`due_date`/`invoice_number` dari invoice. Untuk PDF "maksimal detail", perlu `GET /api/pembayaran/:id/rincian` per baris.
  - **Optimasi:** buat satu endpoint batch `GET /api/pembayaran/rincian?ids=1,2,3`? **Tidak** — menambah route server dilarang oleh non-goal.
  - **Solusi:** untuk "Unduh Invoice" (satu baris) → 1 request `/rincian`. Untuk "Unduh Semua" → N request paralel dengan batas konkurensi, memakai cache React Query yang sudah ada (`opsiRincianPembayaran`, staleTime 5 menit). Cache ini sudah dipakai `RincianBiaya` ⇒ tidak ada request berulang saat user membuka drawer detail.
  - **Fallback:** bila `/rincian` gagal atau tidak tersedia (invoice hasil scan), PDF tetap dibuat — bagian rincian diisi "Tidak terbaca" + tautan ke berkas asli.

## Risiko & mitigasi

| Risiko | Mitigasi |
|---|---|
| N+1 request `/rincian` untuk "Unduh Semua" | Paralel dengan batas 6; cache React Query 5 menit; fallback aman bila gagal |
| PDF besar untuk 100 baris | `laporanPdf.ts` sudah paginasi otomatis; tabel rekap + satu bagian per invoice |
| Ikon Material tak ada (v1.011) | Verifikasi lewat pengukuran lebar glyph di browser, bukan parse binary |
| Kunci i18n hilang ⇒ raw key di PDF | `tsc` menangkap kunci yang hilang dari `id`; verifikasi visual PDF ID & EN |

## Yang tersisa untuk builder

1. Ekstensi `laporanPdf.ts`: kop per-bagian (`BagianLaporan.kop?: { judul, subjudul }`) supaya tiap invoice punya judul sendiri.
2. Modul `web/src/features/pembayaran/invoicePdf.ts` (susun isi + format angka/tanggal bilingual).
3. Kunci i18n `bayar.pdf.*` di `id` & `en`.
4. Tombol di `PembayaranListPage` (per baris + "Unduh Semua").
5. Test: susun isi (struktur, bahasa, fallback), generator (dummy), dan uji UI (tombol memanggil unduhPdf dengan byte PDF).
6. Verifikasi: lint · test · build · db:seed · e2e · verify:seed · visual-parity · **inspeksi visual PDF ID & EN**.
