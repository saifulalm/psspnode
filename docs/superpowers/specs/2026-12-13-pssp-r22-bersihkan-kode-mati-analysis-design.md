# R22 — Pembersihan Kode Mati `AnalysisPage`

Tanggal: 2026-12-13 · Status: **disetujui untuk implementasi**

## 1. Intent & why

Pada R21 halaman `/analysis` diganti dari *dashboard agregat global* menjadi
*lembar analisis per provinsi* (`LembarProvinsiPage`). Halaman lama
(`AnalysisPage.tsx`) **tidak lagi dirutekan** — `App.tsx` sudah memakai
`LembarProvinsiPage` sejak commit `3ba2880`.

Fakta: file lama **masih ada** (1.814 baris) bersama test-nya, dan suite
test masih hijau karena test itu menguji file yang tak pernah dirender.
Artinya ada ~1.800 baris + 1 modul logika + test yang:
- tak punya konsumen produksi,
- tak terdeteksi oleh gerbang mana pun (test & build tetap hijau),
- tapi **berisiko**: siapa pun yang menyentuh `kamus.ts`/`laporanPdf.ts`
  bisa mengira `AnalysisPage` masih hidup dan bisa disalahartikan.
daredikan.

Ledger R21 §R5 sudah menandai ini sebagai pekerjaan terpisah (R22+).

## 2. Scope

| Item | Keputusan |
|---|---|
| `web/src/features/analysis/AnalysisPage.tsx` | **HAPUS** (1.814 baris) |
| `web/src/features/analysis/AnalysisPage.test.tsx` | **HAPUS** (test file mati) |
| `web/src/features/analysis/analisisMendalam.ts` | **HAPUS** (modul logika tak berteman) |
| `web/src/features/analysis/analisisMendalam.test.ts` | **HAPUS** |
| Kunci i18n yang jadi yatim | **HAPUS** dari `kamus.ts` (bagian `id` + `en`) |
| `web/src/features/analysis/AnalisisDetailPanel.tsx` | **TAKAN DISENTUH** (dipakai `LembarProvinsiPage`) |
| `web/src/features/analysis/laporanPdf.ts`, `daftarPdf.ts`, `laporanProvinsi.ts`, `wawasanProvinsi.ts`, `lembarProvinsi.ts`, `komponenProvinsi.tsx` | **TAKAN DISENTUH** (masih hidup) |
| Modul server (`server/`) | **TAKAN DISENTUH** — endpoint `/api/dashboard/analytics` masih dipakai `DashboardPage` |

### Non-goals / anti-goals

- **Bukan** redesign halaman Analysis — R21 sudah mengubahnya.
- **Bukan** menghapus modul logika yang masih hidup (`wawasanProvinsi.ts`
  adalah padanan per-provinsi dari `analisisMendalam.ts`).
- **Bukan** menyentuh 8 kunci i18n `analisis.*` yang **sudah** yatim
  sebelum R22 (`analisis.detailDibatasi`, `analisis.detailKosong`,
  `analisis.detailProvinsi`, `analisis.detailTotal`,
  `analisis.provinsi.kpiRealisasiCatatan`, `analisis.provinsi.laporan`,
  `analisis.provinsi.laporanCatatan`, `analisis.semua`). Itu utang teknis
  terpisah; menghapus di sini mencampur dua perubahan.

## 3. Bukti dependensi (dihitung, bukan ditebak)

Analisis statis atas seluruh `web/src`:

| Keterangan | Angka |
|---|---|
| Kunci `analisis.*` di `kamus.ts` | 318 |
| Kunci `analisis.*` yang **dipakai file yang dipertahankan** | 141 |
| Kunci `analisis.*` yang jadi **yatim KARENA penghapusan R22** | **139** |
| Kunci `analisis.*` yang sudah yatim sebelum R22 | 8 (tak disentuh) |

Kunci yang **tetap hidup** despite penghapusan:
- `analisis.dimensi.*` — dipakai lewat template literal
  `t(\`analisis.dimensi.${target.dimensi}\`)` di `AnalisisDetailPanel.tsx`.
  Kunci ini **wajib dipertahankan**; menghapusnya breaking diam-diam.
- `analisis.provinsi.*` — dipakai `wawasanProvinsi.ts` & `laporanProvinsi.ts`.
- `analisis.laporanBagianCatatan`, `analisis.insight.saranLabel`,
  `analisis.pdf*`, `analisis.csv*`, `analisis.detail*` — dipakai
  `AnalisisDetailPanel.tsx`.

Kunci non-`analisis.*` yang terpakai di file yang dihapus:
`umum.cobaLagi` — **dipakai juga** oleh `LembarProvinsiPage.tsx` ⇒
**tetap dipertahankan**.

## 4. Mekanisme kunci i18n

`kamus.ts` mendefinisikan `const id = {…}`, lalu
`export type KunciTerjemah = keyof typeof id;` dan
`const en: Record<KunciTerjemah, string> = {…}`.

Konsekuensi:
1. `id` adalah **sumber kebenaran** — `en` wajib lengkap atau `tsc` gagal.
2. Setiap kunci di `id` **wajib ada** di `en` (dicek compiler).
3. Menghapus kunci dari `id` **wajib** accompanied penghapusan dari `en` —
   prosedur penghapusan harus memproses kedua bagian secara sinkron.

Struktur `kamus.ts` saat ini: `id` = baris 12..583, `en` = baris 586..1154,
total 492 kunci per bagian (pergi/sezi).

## 5. Approach yang dipertimbangkan

| Approach | Trade-off | Keputusan |
|---|---|---|
| **A. Hapus 4 file + bersihkan kunci i18n yatim** | Kode mati hilang total; kamus tetap akurat; diff besar di `kamus.ts` (±278 baris) | **DIPILIH** |
| B. Hapus 4 file, biarkan kunci i18n yatim | Diff kecil, tapi 139 kunci mati menumpuk di kamus — berulang tiap redesign | Tidak dipilih |
| C. Hanya hapus `AnalysisPage.tsx`, sisanya dibiarkan | Paling kecil, tapi `analisisMendalam.ts` tetap jadi kode mati | Tidak dipilih |
| D. Hapus 4 file + **semua** kunci yatim (termasuk 8 yang lama) | Lebih bersih, tapi mencampur 2 perubahan &utang teknis yang tak diminta | Tidak dipilih |

## 6. Aturan yang tak boleh dilanggar

| Aturan | Detail |
|---|---|
| Row-scope | Tak ada perubahan server ⇒ tak ada perubahan scope |
| Komentar Bahasa Indonesia | Tak ada kode produksi baru; ledger ditulis Bahasa Indonesia |
| `KunciTerjemah` | Kunci yang masih dirujuk wajib **tetap ada** — compiler adalah penjaga |
| Idempoten | Penghapusan kunci harus idempoten: jalankan ulang ≠ error |
| Tak ada perubahan perilaku | `/analysis` **tetap** merender `LembarProvinsiPage` — persis seperti sebelum R22 |

## 7. Definition of Done

1. Empat berkas tidak ada lagi di `web/src/features/analysis/`.
2. `grep -rn "AnalysisPage\|analisisMendalam"` di `web/src` → **0 hasil**.
3. `kamus.ts` build bersih: `id` & `en` punya himpunan kunci identik, dan
   `analisis.dimensi.*` masih utuh.
4. `npm run lint` (web) → 0 error.
5. `npm run test` (web) → semua hijau (baseline 471/471, 60 file).
6. `npm run build` → LOLOS (`tsc -b` bersih ⇒ tak ada kunci i18n hilang
   yang masih dirujuk).
7. Suite server & shared tak terpengaruh (tak ada berkas yang diubah).

## 8. Risiko

| Risiko | Mitigasi |
|---|---|
| Kunci i18n yang masih dirujuk ikut terhapus → `tsc` gagal | `npm run build` menjalankan `tsc -b`; itu gerbang yang menangkap |
| Hapus kunci dari `id` tapi lupa dari `en` | Pemrosesan satu-skrip untuk kedua bagian + verifikasi himpunan kunci |
| `analisis.dimensi.*` terhapus (dipakai template literal) | Kunci itu dikecualikan eksplisit & diverifikasi masih ada setelah perubahan |
| Terlalu luas — ikut menghapus stuff yang hidup | Pemisahan eksplisit 4 berkas; verifikasi `grep` untuk konsumen tiap modul yang dipertahankan |
