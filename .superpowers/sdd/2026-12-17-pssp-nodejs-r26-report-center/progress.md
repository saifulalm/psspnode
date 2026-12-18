# R26 — Report Center (engine pivot generik)

Spec: `docs/superpowers/specs/2026-12-17-pssp-r26-report-center-design.md`
Status: **selesai 2026-12-18**

## Ringkasan

Report Center baru: satu **engine pivot generik** untuk 6 dataset
(`beasiswa`, `siswa`, `pembayaran`, `dokumen`, `dokumen_upload`, `alumni`).
Report privat per user, pivot table bertingkat, chart 2D/3D/heatmap/peta,
ekspor PDF + CSV bilingual, konfigurasi report tersimpan di DB.

Legacy PSSP memakai iframe Zoho Analytics ⇒ tak ada filter per-user, tak ada
pivot, tak ada report tersimpan, tak ada ekspor. R26 menutup semuanya.

## Yang dibuat

| Artefak | Isi |
|---|---|
| `server/src/services/reports.dataset.ts` | Registry 6 dataset + deteksi field otomatis (DMMF) + whitelist dimensi/metrik + label bilingual |
| `server/src/services/reports.query.service.ts` | Engine pivot: aggregasi in-memory, row-scope fail-closed, filter AND, `null` ≠ 0 |
| `server/src/services/reports.config.service.ts` | CRUD `report_configs` (privat per user, soft delete, audit) |
| `server/src/controllers/reports.controller.ts` | 8 handler |
| `server/src/routes/reports.routes.ts` | 8 endpoint di `/api/reports` |
| `server/src/middleware/rbac.ts` | `requireReportAccess()` |
| `server/src/repositories/query.schema.ts` | `reportsQuerySchema` & friends (whitelist op/agregat) |
| `server/prisma/schema.prisma` | Model `ReportConfig` → tabel `report_configs` (28 → **29** tabel) |
| `server/scripts/ensure-report-config.mjs` | CREATE TABLE + **partial unique index** (Prisma tak bisa) |
| `server/tests/integration/reports.test.ts` | 19 uji API (row-scope, pivot, CRUD privat, CSRF) |
| `server/scripts/verify-report-scope.mjs` | Verifikasi row-scope report per role (manual) |
| `server/scripts/verify-report-config.mjs` | Verifikasi privat/duplikat/soft-delete/konflik nama (manual) |
| `web/src/features/reports/*` | 9 modul: halaman, builder, tabel pivot, 4 chart, ekspor, API client |
| `web/src/features/reports/reportExport.test.ts` | 5 uji ekspor (placeholder i18n, WinAnsi) |
| `web/src/features/reports/reportData.test.ts` | 6 uji helper (label bilingual, format angka) |
| `packages/shared/src/nav.ts` | Item sidebar "Report Center" (page key `home`) |
| `web/src/i18n/kamus.ts` | ±120 kunci `laporan.*` (id + en) |

## Ruling R26

- **Engine generik, tanpa preset per-domain.** Menambah dataset cukup 1
  entri registry, bukan halaman baru.
- **Page key `home`, bukan key baru.** `ROLE_PAGES` wajib identik dengan
  `docs/legacy-acl-matrix.json` ⇒ tak ada perubahan ACL. Menu ikut gate role
  dashboard ⇒ role `siswa`/`gubernur`/`kemenlu` tak lihat menunya.
- **Guard report = 200 kosong, bukan 403.** Role tanpa hak isi dashboard
  tetap boleh masuk (shell tak terkunci); angka tetap 0 karena row-scope
  fail-closed.
- **Matriks pivot = SATU metrik utama.** Metrik lain tampil sebagai angka
  agregat per baris (`baris[].metrik`), tanpa pemecahan kolom.
- **Sel tanpa baris = `null`, bukan 0.** "Tak ada data" ≠ "nilai nol".
- **Nama field = nama field Prisma** (snake_case), bukan nama kolom DB.
  Registry menyimpan ketiganya: `field`, `kolom`, `label`.
- **Dimensi geografis untuk dataset berelasi dibaca dari relasi `siswa`**,
  bukan kolom snapshot yang bisa basi (paritas R11).
- **Chart hanya memakai metrik index 0.** Kontrak satu nilai per kategori.
- **Peta choropleth hanya provinsi & negara.** Kab/kota = bubble (titik).
- **Ekspor dibangun di klien** (ruling permanen R23/R24) ⇒ label ikut bahasa
  topbar. PDF pakai `laporanPdf.ts` yang tak diubah; pivot diratakan (label
  gabungan + baris subtotal).

## Jebaban khas PSSP (R26) — baca sebelum implementasi berikutnya

- **Karakter di luar WinAnsiEncoding = "?" di PDF.** Tanda "Σ" untuk subtotal
  tak bisa dipakai — PDF 1.4 + Helvetica/WinAnsi merender-nya literal "?".
  Pakai teks "Subtotal" (kunci `laporan.pdf.subtotal`).
- **Wrapper `t()` yang membuang `vars` = placeholder mentah di PDF.** Di
  `ReportCenterPage` sabuk `t: (kunci) => t(kunci as never)` ⇒
  `t('laporan.pdf.catatanBasis', { basis })` menghasilkan "{basis}" literal.
  Wrapper WAJIB meneruskan `vars`.
- **PDF 1.4 tak bisa semua glif Unicode.** Em dash "—" aman (WinAnsi), tapi
  `\u2211` (Σ) tidak.
- **`meta.took` = durasi ms, bukan jumlah baris.** Kalau diisi
  `barisTampil.length`, UI menampilkan "24 ms" padahal itu jumlah baris.
- **`core.autocrlf=true` (Windows) bikin `schema.prisma` jadi CRLF** ⇒ test
  `schema.test.ts` yang membandingkan string literal ber-`\n` gagal. Fix:
  normalisasi `\r\n` di test, bukan mengubah file (file di-generate).
- **`generate-schema.mjs` ME-rewrite `schema.prisma` dari DDL legacy** —
  model `ReportConfig` yang tak ada di generator akan HILANG saat generator
  dijalankan. Tapi generator juga membuang kolom dataset (R17/R22) yang
  ditambahkan manual ⇒ jangan dijalankan sembarangan. R26: model
  `ReportConfig` ditambahkan manual di `schema.prisma` + tabel dibuat lewat
  `ensure-report-config.mjs` (bukan generator).
- **`resetDatabase()` tak menghapus `dokumen_tipe`** ⇒ baris `kode_tipe='KTP'`
  dari test unggahan tertinggal di run berikutnya ⇒ bentrok UNIQUE. Test
  suite server tak boleh dijalankan dua kali berturut tanpa reset.
- **Router shim legacy PHP harusotta ada.** `php -S host:port index.php`
  menyajikan CSS sebagai `text/html` ⇒ legacy tanpa gaya ⇒ puluhan deviasi
  palsu. Shim: `C:/Users/Saiful/AppData/Local/hermes/cache/scratch/legacy-render-router.php`
  (statis → MIME benar, `.php` → dieksekusi, selainnya → `index.php`).
- **MySQL 8.4 di Laragon tak jalan lewat `--defaults-file`** (file `my.ini`
  tak ada di `etc/`). Jalankan: `mysqld --datadir=D:/laragon/data/mysql-8.4
  --console --port=3306` dari `bin/mysql/mysql-8.4.3-winx64/`.
- **Skrip verifikasi lama masih hardcode port 4000.** `verify-scope-analytics.mjs`
  & `verify-provinsi-filter.mjs` sekarang baca `BASE_URL` env (default 4000).
  Jalankan dengan `BASE_URL=http://127.0.0.1:4010`.

## Verifikasi R26 akhir

- lint 0 error (2 warning pre-existing di file lain)
- server **428/428** (49 file) · web **546/546** (68 file)
- build LOLOS (web + server)
- db:seed OK · e2e **21/21** · verify:seed LOLOS
- **visual-parity "Tidak ada deviasi visual"** (2 halaman)
- `verify-scope-analytics.mjs` ⇒ `ROLE_PAGES identik dengan fixture legacy: true`
- tabel `pssp_v2` = **29**
- row-scope report: admin 1.702 / provinsi 899 / kabkota 236 / siswa **0**
  (semua 200, tak ada 403)
- CRUD report: privat (user lain 404), duplikasi 201, soft delete 200, konflik
  nama aktif **409**, nama boleh dipakai ulang setelah dihapus
- Browser (admin, ID & EN): pivot 1.702 baris × 13 jenjang, chart 3D three.js
  ter-render + hover tooltip ("Papua Pegunungan: 527"), tak ada raw key i18n
- PDF ID & EN: tanpa "?", placeholder tersubstitusi, angka PDF = angka layar;
  CSV: BOM UTF-8, angka identik
