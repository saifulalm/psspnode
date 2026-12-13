# Ledger — Pembersihan Kode Mati `AnalysisPage` (R22)

Tugas: menghapus halaman Analysis lama yang **tidak lagi dirutekan** sejak R21
(`App.tsx` memakai `LembarProvinsiPage` sejak commit `3ba2880`), beserta modul
logika & test yang menopanginya, serta kunci i18n yang jadi yatim.

Tanggal: 2026-12-13
Status: **selesai — terverifikasi (lint, 860 test, build, e2e 21/21, seed,
visual-parity 0 deviasi, UI browser 3 mode & 2 bahasa)**

Spec: `docs/superpowers/specs/2026-12-13-pssp-r22-bersihkan-kode-mati-analysis-design.md`

---

## R1 — Putusan yang diambil di sesi ini

### R1.1 — Scope: 4 berkas, bukan "hapus semua yang mirip"

Dihapus:

| Berkas | Baris |
|---|---|
| `web/src/features/analysis/AnalysisPage.tsx` | 1.814 |
| `web/src/features/analysis/AnalysisPage.test.tsx` | 174 |
| `web/src/features/analysis/analisisMendalam.ts` | 318 |
| `web/src/features/analysis/analisisMendalam.test.ts` | 195 |

**Dipertahankan** (masih punya konsumen produksi):
`AnalisisDetailPanel.tsx`, `laporanPdf.ts`, `daftarPdf.ts`,
`laporanProvinsi.ts`, `wawasanProvinsi.ts`, `lembarProvinsi.ts`,
`komponenProvinsi.tsx`.

### R1.2 — `analisisMendalam.ts` ikut terhapus, `wawasanProvinsi.ts` tetap

Keduanya "modul wawasan" yang kelihat kembar. Bedanya: `analisisMendalam.ts`
menghasilkan insight atas **irisan agregat global** (dipakai halaman lama),
sedangkan `wawasanProvinsi.ts` menghasilkan insight atas **lembar satu
provinsi** (dipakai `LembarProvinsiPage`). Keduanya memanggil generator PDF
yang sama (`laporanPdf.ts`) ⇒ **tidak ada duplikasi helper** yang tertinggal.

### R1.3 — Kunci i18n: hapus 139, sisakan 8 yang sudah yatim sebelum R22

Analisis statis seluruh `web/src` (literal + template literal) menghitung:

| Kategori | Jumlah |
|---|---|
| Kunci `analisis.*` di `kamus.ts` (per bagian `id`/`en`) | 318 |
| Jadi yatim **karena** penghapusan R22 | **139** |
| Sudah yatim **sebelum** R22 (utang teknis lama) | 8 |

Delapan kunci yang sudah yatim itu **sengaja tak disentuh** —
menghapus sekalian akan mencampur dua perubahan dan memperluas scope tanpa
permintaan. Daftar: `analisis.detailDibatasi`, `analisis.detailKosong`,
`analisis.detailProvinsi`, `analisis.detailTotal`,
`analisis.provinsi.kpiRealisasiCatatan`, `analisis.provinsi.laporan`,
`analisis.provinsi.laporanCatatan`, `analisis.semua`.

### R1.4 — `analisis.dimensi.*` WAJIB dipertahankan

11 kunci ini dirujuk lewat **template literal**:
`t(\`analisis.dimensi.${target.dimensi}\`)` di `AnalisisDetailPanel.tsx`.

Penghapusannya would've terlihat benar di grep literal biasa tapi
**memotong 11 kunci yang masih hidup** ⇒ teks panel detail menampilkan
raw key `analisis.dimensi.kabkota` di UI. Sudah diverifikasi masih utuh
setelah perubahan (11 kunci) dan diuji di browser (8 label dimensi tampil
terjemah).

### R1.5 — `umum.cobaLagi` dipertahankan

Dipakai file yang dihapus (`AnalysisPage`) **dan** file yang dipertahankan
(`LembarProvinsiPage`) ⇒ tak boleh ikut terhapus. Analisis "kunci non-`analisis.*`
yang terpakai di file terhapus" hanya menemukan 1 kandidat, dan kandidat itu
justru masih hidup.

---

## R2 — Jebakan khas PSSP (R22) — baca sebelum perubahan serupa berikutnya

- **`KunciTerjemah = keyof typeof id` ⇒ `id` adalah sumber kebenaran.**
  Bagian `en` bertipe `Record<KunciTerjemah, string>`, jadi menghapus kunci
  dari `id` **tanpa** menghapus dari `en` langsung menggagalkan `tsc`. Ini
  gerbang yang menangkap kesalahan paling berbahaya di tugas ini — dan compiler (`tsc -b`) yang berjalan dalam `npm run build` sudah menangkapnya.

- **Kunci i18n yang dirujuk lewat template literal tak terlihat oleh grep
  literal.** `analisis.dimensi.${...}`-family wajib dihitung sebagai
  "keluarga prefiks", bukan daftar kunci. Kalau tidak, penghapusan i18n
  diam-diam merusak UI yang masih hidup.

- **Skrip `e2e-check.mjs` memakai default port 4000**, sedangkan
  `server/.env` checkout ini `PORT=4010` (4000 dipakai proses lain di mesin).
  Jalankan dengan `BASE_URL=http://127.0.0.1:4010 npm run e2e`. Gejalanya:
  `ECONNREFUSED ::1:4000` — terlihat seperti server mati, padahal server
  berjalan normal di 4010.

- **Port dev web = 5273, bukan 5173** (`vite.config.ts`: `VITE_DEV_PORT`
  default 5273, `strictPort: true`). Port 5173 yang tertulis di skill
  `pssp-nodejs-project-ops` sudah usang untuk checkout ini. Harness paritas
  visual dijalankan dengan `WEB_URL=http://localhost:5273`.

- **Harness paritas visual butuh legacy hidup di 8099 + web di 5273 + API di
  4010.** Kalau `npm run dev` gagal dengan "port in use", itu **dev server
  milik sesi lain yang sedang hidup** — jangan dibunuh, pakai saja (skill
  `windows-node-port-ownership`).

- **Perubahan i18n tak terlihat oleh suite test.** `kamus.ts` tak punya test
  paritas kunci; `t()` jatuh ke `kamus[kunci] ?? kunci` sehingga kunci hilang
  **hanya terlihat di browser sebagai raw key**. Verifikasi wajib di browser
  (lewat `document.body.innerText`), bukan cuma `tsc`.

- **`git rm` lebih aman daripada `rm`** untuk berkas yang sudah di-track —
  penghapusan langsung masuk staging dan `git status` menampilkannya sebagai
  `D`.

---

## R3 — Verifikasi akhir

| Gerbang | Hasil |
|---|---|
| `npm run lint` | **0 error** (3 warning lama, tak terkait: `upload.service.ts`, `ArsipDetailDrawer.tsx`, `DokumenListPage.tsx`) |
| `npm run test` | shared **30/30** (2 file) · server **376/376** (45 file) · web **454/454** (58 file) |
| `npm run build` | LOLOS (`tsc -b` bersih ⇒ tak ada kunci i18n hilang yang masih dirujuk) |
| `npm run db:seed` | OK |
| `npm run verify:seed` | LOLOS (4 user bisa login, cakupan data lengkap) |
| `npm run e2e` (`BASE_URL=…:4010`) | **21/21** |
| Tabel `pssp_v2` | **28** |
| `visual-parity.mjs` (`WEB_URL=…:5273`) | **"Tidak ada deviasi visual"** (2 halaman: `login`, `passwordmanager`) |
| `grep -rn "AnalysisPage\|analisisMendalam" web/src` | **0 hasil** |
| UI browser `/analysis` (admin, ID) | Strip 8 provinsi · 8 KPI · 8 panel sebaran · tren · kelengkapan · insights · panel perbandingan "Semua provinsi" · drill-down "RINCIAN KABUPATEN/KOTA" (418 penerima, 200 baris) |
| UI browser `/analysis` (admin, EN) | Terjemahan utuh, tanpa raw key |
| Console browser | 0 error · 0 request gagal · 0 raw key di seluruh halaman |

### Catatan delta jumlah test

Web turun dari **471 → 454** (−17 test, −2 file). Itu persis jumlah test
yang berada di 2 berkas mati yang dihapus (`AnalysisPage.test.tsx` +
`analisisMendalam.test.ts`). Suite **server** & **shared** tak berubah
(376 & 30) — sesuai harapan, tak ada berkas server yang disentuh.

---

## R4 — Di luar lingkup (R23+)

Sisa pekerjaan dari ledger R21 §R5 yang **belum** dikerjakan:

- **Endpoint tulis untuk modul Alumni** (masih read-only).
- **Ekspor Excel/Word** untuk lembar provinsi (sekarang PDF + CSV).
- **Drill-down ke tabel `pembayaran`/`dokumen`** dari panel provinsi.
- **8 kunci i18n `analisis.*` yang sudah yatim sebelum R22** — utang teknis
  lama, sengaja tak disentuh R22 (lihat R1.3).
