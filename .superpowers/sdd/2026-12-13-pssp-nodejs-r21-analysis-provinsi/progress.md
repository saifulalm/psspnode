# Ledger — Redesign Halaman Analysis per Provinsi (R21)

Tugas: mengubah halaman **`/analysis`** dari dashboard agregat global menjadi
**lembar analisis per provinsi** (permintaan: "pastikan munculkan berdasarkan
provinsi tersebut, jangan keseluruhan, buat semodern, organized, userfriendly
dan detail").

Tanggal: 2026-12-13
Status: **selesai — terverifikasi (lint, 877 test, build, e2e 21/21, seed,
visual-parity 0 deviasi, UI browser 3 role)**

Spec: `docs/superpowers/specs/2026-12-13-pssp-r21-analysis-per-provinsi-design.md`

---

## R1 — Putusan yang diambil di sesi ini

### R1.1 — Halaman `/analysis` jadi "lembar provinsi"; halaman `/sebaran` tak diubah

Keputusan pemilik data (via klarifikasi): yang di-redesign = `/analysis`;
perilaku "berdasarkan provinsi" = **detail per provinsi**, bukan peta.

`/sebaran` (peta "Sebaran Siswa") TIDAK disentuh — peta tetap hidup di sana.
Halaman `/analysis` kini **tanpa peta**.

### R1.2 — Normalisasi wilayah: satu modul, dipakai server & web

Modul baru `packages/shared/src/wilayah.ts` — **satu sumber kebenaran** untuk
server dan web (tak boleh dua implementasi berbeda).

Fungsi: `normalisasiProvinsi`, `normalisasiKabkota`, `aliasKabkota`,
`kunciWilayah`, `namaProvinsiTampil`, `namaKabkotaTampil`, `jenisKabkota`,
`varianProvinsi`, `varianKabkota`.

Modul ini HANYA dipakai untuk **baca & agregasi** — nilai tersimpan di DB
tidak diubah (perbaikan data = urusan skrip rapikan-data terpisah).

### R1.3 — Alias kab/kota: HANYA pasangan yang terbukti sama wilayah

| Ejaan di data | → Kanonik | Bukti |
|---|---|---|
| `Kabupaten Kep Yapen` | `Kepulauan Yapen` | 16 baris ↔ 40 baris |
| `Kabupaten Peg Bintang` | `Pegunungan Bintang` | 2 baris ↔ 54 baris |

**TIDAK digabung** (sengaja):
- `Kabupaten Deiyai` ↔ `Kabupaten Dogiyai` — dua wilayah berbeda di Papua
  Tengah; tak ada referensi peta di repo ini yang membuktikannya sama.
- `Kabupaten Jayapura` ↔ `Kota Jayapura` — dua jenis wilayah berbeda.
- `Kabupaten -` & `null` → label "Tidak Diisi", bukan nama wilayah.

### R1.4 — Row-scope jadi toleran prefiks (fix cacat C2 — memengaruhi SEMUA modul)

`buildRelationScopePredicate()`, `buildSiswaScopePredicate()`,
`buildAlumniScopePredicate()` & `isWithinScope()` berubah dari `equals` polos
menjadi `OR` yang menerima ejaan polos **dan** berprefiks.

Syarat: toleransi HANYA berlaku bila nilai user tidak sudah berprefiks —
tak boleh pernah menghasilkan "Provinsi Provinsi Papua".

**Fail-closed TETAP berlaku**: role `siswa`/`gubernur`/`kemenlu` → 0 baris;
wilayah NULL → 0 baris. Yang berubah HANYA toleransi ejaan, bukan semantics
row-scope.

### R1.5 — Satu endpoint "lembar provinsi"

`GET /api/dashboard/analytics/provinsi` — SATU payload berisi seluruh angka
satu provinsi (KPI, sebaran kab/kota/kampus/jurusan/gender/status/negara/
jenjang/program, tren, kelanjutan, kelengkapan). Menghindari 8 request dari
browser dan menjamin angka antar-panel konsisten.

Provinsi di luar wilayah user → `dalamScope: false` + angka nol
(fail-closed), BUKAN error dan BUKAN data orang lain.

### R1.6 — `mode=semua` untuk ringkasan lintas provinsi (D7)

`?mode=semua` mengubah endpoint yang sama menjadi ringkasan lintas provinsi:
seluruh wilayah yang terlihat user + perbandingan antar provinsi
(`perProvinsi[]`). Mode `semua` memakai **satu jalur perhitungan** yang sama
dengan mode `provinsi` (`hitungLembar`) — selisihnya cuma cakupan filter
provinsi — supaya angka tak pernah menyimpang antar mode.

Porsi dihitung terhadap total baris seluruh provinsi yang terlihat.

### R1.7 — Ekspor per provinsi

PDF (`laporanProvinsi.ts`) & CSV memakai generator yang sudah ada
(`laporanPdf.ts`) — tak ada dependensi baru. Judul PDF memuat nama provinsi.

---

## R2 — Jebakan khas PSSP (R21) — baca sebelum redesign berikutnya

- **Prefix "Provinsi " memecah satu provinsi jadi dua.** Data impor menyimpan
  `siswa.provinsi` = "Provinsi Papua" (847 baris), baris seed = "Papua" (4
  baris). Setelah normalisasi hanya 8 provinsi tersisa, tapi tetap eksis
  sebagai dua ejaan yang tak pernah digabung.
- **Cacat C2 (SANGAT PENTING): row-scope role `provinsi` kehilangan 99%
  baris miliknya sendiri.** `users.provinsi` = "Papua", data = "Provinsi
  Papua". Dengan `equals` polos: 4 baris. Dengan toleransi prefiks: **547**.
  Bug ini BUKAN khas Analysis — ia memengaruhi `beasiswa`, `pembayaran`,
  `dokumen`, `akademik`, dan `dashboard`.
- **`ejaan` kabupaten/kota tak seragam** — 31 dari 38 nilai berawalan
  "Kabupaten ", sisanya polos. Bandingkan `Kabupaten Jayapura` (211) vs
  `Kota Jayapura` (398): TIDAK boleh digabung.
- **Kolom `beasiswa.provinsi` adalah snapshot yang bisa basi** — diisi dari
  input klien, bukan diturunkan dari relasi `siswa`. Analysis WAJIB memakai
  relasi `siswa.provinsi`.
- **Facet WAJIB dihitung DALAM row-scope** — kalau global, role provinsi
  bisa melihat daftar provinsi lain lewat penghitung facet.
- **`ApiSuccess<T>` sudah unwrap `data`** — generic-nya bentuk ARRAY, bukan
  `{ data, meta }`.
- **Password seed BERBEDA per role** — admin `Admin123!`, provinsi
  `Provinsi123!`, siswa `Siswa123!`, kabkota `Kabkota123!`. Login gagal 401
  karena password ≠ bug row-scope.
- **Autentikasi API = COOKIE session (`pssp.sid`), bukan token bearer.**
  `POST /api/auth/login` mengembalikan cookie + `csrfToken`; memakai
  `Authorization: Bearer <data.token>` → **401**.
- **`filterSiswa`/`filterBeasiswa` harus Applying filter yang bersumber dari
  relasi `siswa` KEPADA hitungan peserta** — kalau tidak, KPI "peserta"
  menyimpang dari panel sebaran.
- **Gender dibaca dari relasi `siswa` (`siswa.jkelamin`)** — kolom
  `beasiswa.jenis_kelamin` kosong pada 1.314 dari 1.702 baris impor.

---

## R3 — Jebaban HARNESS paritas visual (baru ditemukan di R21)

Harness `visual-parity.mjs` **rusak sejak commit pertama** dan tak pernah
ditemukan karena selalu "diam-diam". Dua bug:

### R3.1 — `parseGradient()` mengembalikan bentuk yang tak konsisten

Untuk nilai NON-gradient, fungsi ini mengembalikan **array channel** (`[r,g,b]`),
sedangkan untuk nilai gradient mengembalikan **array-of-array**
(`[[r,g,b],[r,g,b]]`). Pemanggil `compareValues('gradient')` lalu memanggil
`.map` pada entri pertama → `a[i].map is not a function` → **harness crash**.

Fix: `parseGradient()` selalu mengembalikan array-of-array; `parseColor()`
sekarang juga understands hex (`#rgb`/`#rrggbb`) — CSS legacy Cerulean
(`.bg-dark`) menulis warna gradient sebagai `#04519b`, sehingga tanpa
dukungan hex semua warna gradient legacy dibuang.

**DIVERIFIKASI**: crash identik terjadi pada baseline BERSIH (git stash) ⇒
bug lama, BUKAN regresi R21.

### R3.2 — PHP built-in server melayani CSS sebagai `text/html`

`php -S 127.0.0.1:8099 index.php` memproses **SEMUA** request — termasuk file
statis — lewat index.php. Akibatnya CSS dilayani sebagai `text/html`, browser
menolaknya, dan halaman legacy tampil **tanpa gaya sama sekali**. Harness
lalu membandingkan "legacy tanpa CSS" vs "web baru" ⇒ puluhan deviasi palsu.

**Fix**: router shim di luar repo legacy
(`C:/Users/Saiful/AppData/Local/hermes/cache/scratch/legacy-render-router.php`):
berkas statis → dilayani apa adanya (tipe MIME benar), `.php` → dieksekusi,
selainnya → `index.php`. Akar dokumen diambil dari env `PSSP_LEGACY_ROOT`.

### R3.3 — `/siswa` dikeluarkan dari `PAGES` (ruling, sama seperti R11 untuk `/beasiswa`)

Halaman `/siswa` sudah didesain ulang ke tema MODERN (`ModernPage`,
`ModernTable`, `ModernStatCard`) — bukan lagi shell Cerulean legacy. Jadi
paritas visual legacy tak lagi bermakna: 7 deviasi yang tersisa
(navbar/sidebar/table header warna & padding, judul `.title` yang tak ada di
web baru) adalah **hasil redesign yang disengaja**, bukan regresi.

Dibuktikan: 7 deviasi yang SAMA persis muncul pada baseline BERSIH.

Harness kini mengukur **2 halaman**: `login` (pre-login) & `passwordmanager`
→ **"Tidak ada deviasi visual"**.

---

## R4 — Verifikasi akhir

| Gerbang | Hasil |
|---|---|
| `npm run lint` | 0 error (3 warning lama, tak terkait) |
| `npm run test` | shared **30/30** · server **376/376** (45 file) · web **471/471** (60 file) |
| `npm run build` | LOLOS |
| `npm run db:seed` | OK |
| `npm run e2e` | **21/21** |
| `npm run verify:seed` | LOLOS |
| Tabel `pssp_v2` | **28** |
| `visual-parity.mjs` | **"Tidak ada deviasi visual"** (2 halaman) |
| Smoke API (server 4010) | admin `Papua` 851 peserta/899 baris · `mode=semua` perbandingan 8 provinsi · role `provinsi` HANYA Papua (1 provinsi) · role `kabkota` 215 peserta · role `siswa` `dalamScope=false` + angka nol |
| UI browser (admin) | strip 8 provinsi + tab "Semua provinsi" · KPI 8 · 8 panel sebaran · tren · kelengkapan · wawasan · ekspor PDF/CSV |
| UI browser (provinsi) | strip HANYA "Papua" · "Semua provinsi" → perbandingan 1 baris (100%) — tak bocor ke provinsi lain |
| UI browser (siswa) | `dalamScope=false`, angka nol |

---

## R5 — Di luar lingkup (R22+)

- **Endpoint tulis untuk modul alumni** (masih read-only).
- **`AnalysisPage` lama** (`web/src/features/analysis/AnalysisPage.tsx`, 1.814
  baris) kini **tidak lagi dirutekan** — `App.tsx` memakai `LembarProvinsiPage`.
  File-nya masih ada + test-nya masih hijau, tapi tak ada konsumen produksi
  ⇒ **kode mati**. Menghapusnya adalah pekerjaan terpisah (perlu modul
  `analisisMendalam.ts` + `laporanPdf.ts` yang masih diimpor sana).
- **Ekspor Excel/Word** untuk lembar provinsi (sekarang PDF + CSV).
- **Drill-down ke tabel `pembayaran`/`dokumen`** dari panel provinsi.
