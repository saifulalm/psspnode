# Audit Tahap 1 — Dashboard Analisis & Demografi Penerima Beasiswa

**Tanggal:** 2026-12-14
**Checkout:** `D:\laragon\www\pssp-nodejs` (repo git terpisah; HEAD `47a8d2d`)
**Database:** PostgreSQL `pssp_v2` @ `127.0.0.1:5432` (probe baca-saja, `SELECT` saja)
**Ruang lingkup:** redesign halaman dashboard analitik sesuai gambar referensi (header + filter bar, 5 KPI, 2 peta, 3 panel demografi, 2 panel akademik/kelanjutan).

---

## 1. Frontend — struktur saat ini

### 1.1 Monorepo & framework

| Lapis | Path | Isi |
|---|---|---|
| Backend | `server/` | Express 5 + Prisma 6 + PostgreSQL (port **4010**) |
| Frontend | `web/` | React 19 + Vite 8 + MUI v7 (port **5273**) |
| Shared | `packages/shared/` | ACL, enum, nav, normalisasi wilayah (`wilayah.ts`) |

Deklarasi dependency `web/package.json` (sebelum perubahan ini):

```
@mui/material ^7.3.11, @mui/icons-material ^7.3.11, @mui/x-data-grid ^7.29.13
react ^19.3.1, react-router-dom ^7.18.5, @tanstack/react-query ^5.108.0
@react-three/fiber ^9.8.2, @react-three/drei ^10.7.9, three ^0.187.0
react-hook-form ^7.92.0, zod ^4.6.7, socket.io-client ^4.8.4
```

**Tidak ada library chart pihak ketiga** (Recharts/Chart.js/d3) dan **tidak ada library peta** (Leaflet/react-simple-maps). Semua chart yang ada digambar **SVG murni** oleh tangan:

| Berkas | Isi |
|---|---|
| `web/src/features/dashboard/chart/StatusDonutChart.tsx` | donut status (path SVG arc) |
| `web/src/features/dashboard/chart/ProvinceBarChart.tsx` | bar horizontal |
| `web/src/features/dashboard/chart/TrendLineChart.tsx` | garis tren |
| `web/src/features/dashboard/chart/chartData.ts` | helper murni (buildDonutChart, buildTrendChart, buildCostChart) |
| `web/src/features/dashboard/globe/*` | globe 3D three.js (dipisah jadi chunk sendiri via `manualChunks`) |
| `web/src/features/sebaran/PetaProvinsi.tsx` + `sebaranPeta.ts` | peta SVG datar Indonesia, proyeksi manual |

**Asset peta statis:** hanya `web/public/geo/indonesia-provinsi.json` (38 provinsi, 291,8 KB, sumber `superpikar/indonesia-geojson` + `ardian28/GeoJson-Indonesia-38-Provinsi`). **Belum ada** GeoJSON dunia maupun tingkat kabupaten.

### 1.2 Routing (`web/src/App.tsx`)

| Route | Halaman | Status |
|---|---|---|
| `/` , `/dashboard` | `DashboardPage` | **sasaran redesign ini** |
| `/analysis` | `LembarProvinsiPage` (R21) | lembar analisis per provinsi — **sudah ada, tak boleh dirusak** |
| `/sebaran` | `SebaranPage` | peta kepadatan per provinsi (sudah ada) |
| `/beasiswa`, `/beasiswa/:id`, `/pembayaran`, `/siswa`, `/portal`, `/alumni`, `/users`, `/roles`, `/app-logs`, `/dokumen*`, `/universitas`, `/jurusan` | … | di luar ruang lingkup |

Menu sidebar: `packages/shared/src/nav.ts` → `NAV_ITEMS` (Dashboard, Profil Beasiswa, Invoice & Transkrip, Arsip & Dokumen, Profil Universitas, Sebaran Siswa, Jurusan, Data Entry, App Logs, Analysis). Item "Dashboard" memakai page key `home`; "Analysis" memakai `v_analysis` (ACL: `['list','view']`).

### 1.3 Komponen reusable yang SUDAH ada (dipakai ulang, tak diduplikasi)

`web/src/components/modern/` — 21 komponen:

- `ModernPage` — pembungkus `ThemeProvider` **bersarang** (hanya isi halaman, bukan shell)
- `ModernPageHeader` — judul + eyebrow + subtitle + slot `actions`
- `ModernCard` — kartu putih + border + bayangan
- `ModernStatCard` — KPI 1 metrik + ikon + caption
- `ModernEmptyState` — empty state siap pakai
- `FilterBar` — toolbar filter modern (field select/text + chip filter aktif + Reset)
- `ModernTable`, `ModernPagination`, `ModernStatusChip`, `ModernField`, `ModernFormModal`, `ModernStepper`, …

Token: `web/src/theme/modernTokens.ts` (`MODERN`, `MODERN_SHADOW`, `MODERN_GRADIENT`, `MODERN_RADIUS`, `MODERN_SPACING`, `MODERN_ANIM`, `MODERN_MOTION`).

**Peta warna yang sudah ada persis seperti diminta referensi:** biru `#1D4ED8`, teal `#0E7490`, violet `#7C3AED`, oranye/amber `#D97706`, success `#16A34A`, info `#0284C7` — plus latar terang `#EFF4FF` / `#ECFEFF` / `#F5F3FF` / `#FFFBEB`. Surface putih, border `#E5E8EC`, kanvas `#F5F7F9`, radius 10px.

### 1.4 i18n

`web/src/i18n/kamus.ts` — 977 kunci, dua bahasa (`id` default, `en`). **`KunciTerjemah = keyof typeof id`** ⇒ `id` adalah sumber kebenaran; menambah kunci ke `en` saja langsung menggagalkan `tsc`. Kunci yang ada: `dasbor.*` (22), `analisis.*` (44), `bayar.pdf.*` (103).

### 1.5 Ekspor dokumen

**Tidak ada `jspdf` maupun `ExcelJS`.** Yang ada:
- `web/src/features/analysis/laporanPdf.ts` (36,6 KB) — penulis **PDF 1.4 dari nol** ke byte (Helvetica + WinAnsiEncoding), multi-bagian, daftar isi dua-pass, tabel, grafik, KPI, insights
- `web/src/features/analysis/daftarPdf.ts` — pembungkus daftar untuk panel rincian
- `web/src/features/pembayaran/invoicePdf.ts` — PDF invoice per baris + rekap gabungan (R24)
- `web/src/lib/unduh.ts` — `unduhCsv` (UTF-8 + BOM) & `unduhPdf`

Ruling proyek (skill `pssp-nodejs-project-ops`): **ekspor WAJIB dibangun di klien** agar label ikut bahasa topbar; **jangan menambah pustaka PDF baru**.

---

## 2. Backend & Database

### 2.1 Skema PostgreSQL `pssp_v2` (28 tabel)

Tabel relevan:

| Tabel | Baris | Peran |
|---|---|---|
| `siswa` | 1.622 | peserta; `provinsi`, `kabkota`, `jkelamin` (enum `Pria`/`Wanita`) |
| `beasiswa` | 1.702 | baris beasiswa; **1:N** terhadap `siswa` (satu peserta punya banyak jenjang) |
| `universitas` | 279 | profil kampus |
| `pembayaran` | — | invoice & transkrip |
| `m_provinsi` | 3 | **hanya 3 baris** (Papua, Jawa Barat, Maluku) — tabel referensi tak terisi |
| `m_kabkota` | 3 | **hanya 3 baris** (Jayapura, Bandung, Ambon) |
| `m_country` | **0** | **kosong total** — tak bisa dipakai untuk peta dunia |
| `indeks_akademik` | 0 | kosong |
| `m_tahun_akademik` | 2 | tak berguna untuk filter |

Kolom `beasiswa` yang relevan: `program_beasiswa`, `negara`, `negara_bagian`, `universitas`, `jurusan`, `jenjang_pendidikan`, `degree_en`, `status_siswa`, `status_beasiswa`, `status_akademik`, `ipk` (Decimal), `ip_semester_terakhir`, `hasil_evaluasi`, `kelulusan_tepat_waktu` (enum `Ya`/`Tidak`), `tanggal_lulus`, `tahun_dimulai_beasiswa`, `tahun_akhir_beasiswa`, `estimasi_kelulusan`, `catatan_status_siswa`, `catatan_evaluasi_transkrip_khs`, `biaya_pendidikan`, `realisasi_biayapendidikan`, `tunggakan`, `total_sks_ditempuh`, `total_sks_lulus`.

### 2.2 Endpoint yang sudah ada

| Endpoint | Service | Isi |
|---|---|---|
| `GET /api/dashboard/stats` | `dashboard.service.ts` | totalSiswa, totalBeasiswa, totalUniversitas, perProvinsi, perStatusSiswa |
| `GET /api/dashboard/analytics` | `dashboard.analytics.service.ts` (1.206 baris) | + rerataIpk, biaya, perStatusBeasiswa, perJenjang, perNegara, trenBulanan, kelanjutanJenjang |
| `GET /api/dashboard/analytics/provinsi` | `analysis.provinsi.service.ts` (793 baris) | **satu payload berisi semua angka satu provinsi** — kpi, perKabkota, perKampus, perJurusan, perGender, perStatusSiswa, perStatusBeasiswa, perNegara, perJenjang, perProgram, trenBulanan, kelanjutan, kelengkapan; `?mode=semua` = ringkasan lintas provinsi |
| `GET /api/dashboard/analytics/detail` | `dashboard.analytics.service.ts` | drill-down per dimensi |

Query schema (`server/src/repositories/query.schema.ts`): `dashboardAnalyticsQuerySchema` (provinsi, status_siswa, status_beasiswa, jenjang_pendidikan, negara) dan `dashboardProvinsiQuerySchema` (+ kabkota, kampus, jurusan, gender, program).

Guard: `requireAuth` + `requireDashboardAccess()`. Row-scope di **service layer** (`scope.service.ts`), **fail-closed**.

### 2.3 Data nyata di DB (hasil probe SELECT)

**Program beasiswa** (`beasiswa.program_beasiswa`): kosong **1.332**, `Beasiswa Siswa Unggul Papua` **366**, `Beasiswa 1000 Doktor` **4**.

**Negara** (17 nilai): Indonesia 1.017, United States 421, Australia 105, Rusia 52, Selandia Baru 48, Kanada 14, Singapura 11, China 6, Jepang 6, Cina 6, Inggris 5, New Zealand 3, Jerman 3, Fiji 2, Filipina 1, Belanda 1, Perancis 1.

**Jenjang** (12 nilai mentah): S1 1.289, D3 117, S2 112, Profesi 85, Associate Degree 29, S3 27, D4 16, S2/PPDS 15, Lisensi 6, D4 Profesi Ners 4, PROFESI 1, S1 + Profesi Apoteker 1.
→ Normalisasi tingkat sudah ada di `dashboard.analytics.service.ts` (`TINGKAT_JENJANG`: D3/D4/S1/Profesi/S2/S3).

**Jenis kelamin** (`siswa.jkelamin`): kosong **1.249**, Wanita 204, Pria 169. (Kolom `beasiswa.jenis_kelamin` kosong pada 1.314 dari 1.702 ⇒ gender **wajib** dibaca dari relasi `siswa`.)

**Status siswa** (`beasiswa.status_siswa`): kosong 647, Aktif 629, Wisuda 341, Tidak Aktif 85.

**Status beasiswa** (`beasiswa.status_beasiswa`): 24 nilai **bebas** ("Selesai S1", "Aktif S1", "Tidak aktif S1", "Selesai Associate Degree - S1", …). Kosong 1.314. **Tak ada nilai "Cuti"/"Penangguhan"/"Perpanjangan".**

**IPK**: terisi 379 dari 1.702 (**22,3 %**). Rentang 0,58–4,00. Rata-rata 2,94. Bucket: Sangat Memsatisfying (≥3,5) 66, Memuaskan (3,0–3,49) 116, Cukup (2,5–2,99) 138, Perlu Perhatian (<2,5) 59.

**Kelulusan tepat waktu** (`kelulusan_tepat_waktu`): Ya 202, Tidak 56, kosong 1.444. **`tanggal_lulus` terisi 142.**

**Tahun angkatan** (`tahun_dimulai_beasiswa`): 1.325 baris kosong; terisi 377 (2015–2025).

**Provinsi asal** (`siswa.provinsi`, 9 nilai): `Provinsi Papua` 847, `Provinsi Papua Pegunungan` 515, `Provinsi Papua Tengah` 203, `Provinsi Papua Selatan` 33, `Provinsi Papua Barat Daya` 10, `Provinsi Papua Barat` 4, `Papua` 4, `Jawa Barat` 3, `Maluku` 3.
→ Prefiks "Provinsi " memecah satu wilayah jadi dua ⇒ **wajib** `normalisasiProvinsi()` (sudah ada di `packages/shared/src/wilayah.ts`).

**Kabupaten/kota** (`siswa.kabkota`, 37 nilai): Kota Jayapura 398, Kabupaten Jayapura 211, Kabupaten Jayawijaya 160, Kabupaten Biak Numfor 107, Kabupaten Tolikara 85, … ; plus ejaan berbeda: `Kabupaten Kep Yapen` (16) & `Kabupaten Kepulauan Yapen` (40) → sudah ada `aliasKabkota()`.

**Universitas**: 283 nilai unik pada `beasiswa.universitas`, 279 baris pada tabel `universitas`.

**Negara bagian** (`negara_bagian`): 1.264 kosong; Michigan 81, Rhode Island 69, Washington State 68, …

---

## 3. Gap Analysis — metrik referensi vs data

### 3.1 LANGSUNG tersedia (tak perlu query baru)

| Metrik referensi | Sumber | Catatan |
|---|---|---|
| KPI Penerima Beasiswa | `kpi.peserta` (1.622) | ✅ |
| KPI Negara Tujuan | `perNegara` | ✅ 17 negara |
| KPI Universitas | `kpi.kampus` (283) | ✅ |
| KPI Provinsi | `daftarProvinsi` (8 kanonik) | ✅ |
| KPI Kabupaten/Kota | `perKabkota` | ✅ |
| Peta global negara tujuan | `perNegara` | ✅ datanya; ⚠️ butuh GeoJSON dunia + kamus nama negara |
| Peta asal mahasiswa | `perKabkota` + `perProvinsi` | ✅ datanya; ⚠️ butuh GeoJSON kab/kota |
| Donut jenjang pendidikan | `perJenjang` (sudah ternormalisasi ke D3/D4/S1/Profesi/S2/S3) | ✅ |
| Arc jenis kelamin | `perGender` | ✅ (dari relasi `siswa`) |
| Bar per provinsi + Top 5 kab/kota | `perProvinsi` + `perKabkota` | ✅ |
| Histogram IPK + legend kategori | `ipk` (379 baris) | ✅ perlu bucket + kurva bell |
| Kelulusan tepat waktu (%) | `kelulusan_tepat_waktu` | ✅ 258 terisi |
| Status studi | `perStatusSiswa` | ✅ |
| Tren / pertumbuhan tahunan | `tahun_dimulai_beasiswa` | ✅ (377 baris) |

### 3.2 PERLU tambahan (query/agregasi baru)

| # | Kebutuhan | Alasan | Solusi |
|---|---|---|---|
| G1 | **Filter "Tahun Angkatan"** | `dashboardProvinsiQuerySchema` tak punya `tahun_ángulo` | Tambah `tahun_angkatan` (Int) ke schema + filter `tahun_dimulai_beasiswa` |
| G2 | **Filter "Program Beasiswa"** | schema tak punya `program` di analytics (hanya di provinsi) | Tambah ke `dashboardAnalyticsQuerySchema` |
| G3 | **Filter "Kabupaten/Kota"** | analytics tak punya `kabkota` | Sudah ada di `dashboardProvinsiQuerySchema` ⇒ **pakai endpoint provinsi** (`?mode=semua`) sebagai sumber tunggal |
| G4 | **KPI "growth tahunan" (mis. +3,4 %)** | tak ada field pembanding | Turunkan dari `tahun_dimulai_beasiswa`: peserta tahun ini vs tahun sebelumnya. 2025 = 1 peserta ⇒ **angka Persen akan menyesatkan** (1 peserta vs 11 tahun 2024 ⇒ −91 %). Rekomendasi: tampilkan tren absolut + delta, bukan Persen, atau beri label "data terbatas" |
| G5 | **Kategori IPK 4 tingkat + kurva bell** | belum ada endpoint | Tambah agregasi histogram IPK (bin 0,5) + gaussian overlay |
| G6 | **Status keberlanjutan: Aktif Studi / Wisuda / Cuti-Penangguhan / Perpanjangan-Evaluasi** | `status_beasiswa` 24 nilai bebas & **tak ada "Cuti"/"Penangguhan"/"Perpanjangan"** | Turunkan dari `status_siswa` (Aktif / Wisuda / Tidak Aktif) + `kelulusan_tepat_waktu` + `catatan_status_siswa` (isi DO/cuti/pindah). Kategori "Cuti/Penangguhan" & "Perpanjangan/Evaluasi" ⇒ **butuh derivasi baru dari `catatan_status_siswa`**, categorization by keyword |
| G7 | **Top 5 negara ("Peta Distribusi Global")** | `perNegara` sudah Top-12, tapi nama negara DB ≠ nama GeoJSON | Perlu **kamus alias nama negara** → nama GeoJSON (17 nilai) |
| G8 | **Peta asal: bubble per kabupaten/kota** | butuh koordinat per kab/kota | GeoJSON kab/kota 518 fitur (sudah diunduh & diverifikasi: `WADMKK` memuat Jayapura/Merauke/Mimika/Tolikara/Jayawijaya/Yahukimo/Nabire/Biak Numfor/Pegunungan Bintang/Kepulauan Yapen/Lanny Jaya/Puncak) |
| G9 | **"Unduh Laporan Analisis (PDF/Excel)"** | tak ada Excel | PDF: pakai `laporanPdf.ts` yang ada (tanpa dependensi baru). Excel: **CSV lewat `unduhCsv`** — atau `ExcelJS` (npm tersedia) bila XLSX sungguhan dibutuhkan |
| G10 | **Search bar "Cari nama, daerah, kampus…"** | tak ada di shell | Cari di panel ringkasan/ranking, bukan global (AppShell tak punya search) |

### 3.3 Struktur viewport Shell

AppShell **tak punya** search bar, ikon notifikasi, atau avatar profil di navbar — hanya tombol menu, link Beranda, menu atas (Alumni), `LanguageSwitcher`, dan dropdown akun. Header referensi (search + bell + profil) adalah **elemen BARU** di dalam halaman, ATAU perlu perubahan shell (berdampak ke gerbang paritas visual `login` + `passwordmanager`).
→ **Keputusan scope perlu Anda ambil** (lihat §4).

---

## 4. Isu lintas-keputusan yang perlu diputuskan

| # | Isu | Opsi |
|---|---|---|
| **S1** | Halaman mana yang di-redesign? | (a) `/dashboard` (`DashboardPage`) — dashboard global; (b) `/analysis` (`LembarProvinsiPage`) — sudah "lembar analisis per provinsi" R21 dan **sangat mirip** referensi; (c) halaman baru |
| **S2** | Peta global + peta kab/kota butuh asset & pustaka | `react-simple-maps` 5.0.5 (React 19 OK, peer cocok) + `d3-geo`/`topojson-client` transitif + GeoJSON dunia (world-atlas, **sudah diverifikasi 177 negara**) + GeoJSON kab/kota (518 fitur, **sudah diverifikasi**). Alternatif tanpa dependensi baru: tulis SVG proyeksi sendiri (sudah ada pola di `sebaranPeta.ts`) |
| **S3** | Chart library | `recharts` 3.11.3 (React 19 OK) **atau** lanjut SVG murni yang sudah ada. Referensi apparent memakai Recharts. Recharts menambah ~150 KB bundle; SVG murni sudah jadi pola repo & gerbang `bundle-isolation.test.ts` |
| **S4** | Shell (search + bell + profil) | (a) letakkan di dalam halaman (aman, tak menyentuh paritas); (b) ubah AppShell (meng impek gerbang paritas `login`/`passwordmanager`) |
| **S5** | Ekspor Excel | CSV (tanpa dependensi) **atau** ExcelJS (npm tersedia, +~500 KB) |
| **S6** | Halaman yang_me cubiertos | Bila redesign menyentuh halaman ber-paritas, halaman itu dikeluarkan dari harness `docs/visual-parity/pages.json` (ruling R11/R21) |

---

## 5. Jebakan teknis yang sudah terverifikasi (harus dihormati)

1. **Font ikon repo = Material Icons v1.011 (2016).** Pengukuran glyph di browser (lebar = 1 em ⇒ ada):
   - **ADA**: `business`, `school`, `card_giftcard`, `public`, `location_on`, `place`, `map`, `people`, `person`, `date_range`, `grade`, `book`, `done_all`, `label`, `star`, `stars`, `trending_up`, `timeline`, `filter_list`, `picture_as_pdf`, `cloud_download`, `notifications`, `search`, `account_balance_wallet`, `language`, `assessment`, `description`, `flag`, `donut_small`, `pie_chart`, `share`, `print`, `menu`, `refresh`, `close`, `home`, `add`, `security`, `account_balance`, `lock`, `visibility`, `mail`, `edit`, `delete`, `save`, `check_circle`, `warning`, `info`, `help`, `content_copy`, `link`, `open_in_new`, `settings`, `list`, `dashboard`, `track_changes`, `view_module`, `view_list`, `arrow_upward`, `arrow_downward`, `swap_vert`, `expand_more`, `expand_less`, `accessibility`, `group`, `local_library`, `domain`, `star_border`, `touch_app`, `hourglass_empty`, `history`, `trending_flat`, `schedule`, `folder_shared`, `archive`, `beenhere`, `remove_red_eye`, `attach_money`, `cloud_upload`
   - **TIDAK ADA** (render sebagai teks literal): `insights`, `table_view`, `download`, `person_search`, `emoji_events`, `groups`, `workspace_premium`, `fact_check`, `payments`, `badge`, `travel_explore`, `verified`, `monitoring`, `query_stats`, `auto_graph`, `bar_chart`, `leaderboard`, `manage_accounts`, `admin_panel_settings`, `login`, `logout`, `male`, `female`, `family_restroom`, `apartment`, `pending_actions`, `auto_stories`, `menu_book`
2. **`sx` angka telanjang = kelipatan 8 px.** `ml: 250` → 2000 px. Semua nilai px harus string.
3. **`Grid` MUI v7** pakai prop `size={{ xs, md }}`, bukan `item`/`xs`.
4. **Row-scope WAJIB di service layer**, fail-closed; filter tak pernah memperluas akses.
5. **Sumber wilayah = relasi `siswa`**, bukan kolom snapshot `beasiswa.provinsi`/`kabkota` (bisa basi).
6. **`Prisma.Decimal` harus diserialisasi** (`lib/serialize.ts` + `lib/decimal.ts`) — kalau tidak kolom IPK tampil `NaN`.
7. **`KunciTerjemah = keyof typeof id`** ⇒ kunci i18n baru wajib ada di `id` **dan** `en`; `tsc` adalah gerbangnya. Kunci hilang ⇒ UI menampilkan RAW KEY (tak tertangkap test mana pun).
8. **MUI v7: `inputProps` pada `Switch` tak jadi `aria-label`** ⇒ pakai `slotProps={{ input: { 'aria-label': … } }}`.
9. **Ikon dekoratif inflasi accessible name** ⇒ `aria-hidden` pada span ikon di dalam tombol.
10. **`document.fonts.ready` resolve SEBELUM font diminta** ⇒ pengukuran ikon wajib `document.fonts.load(...)` dulu (saya sudah tersesat di sini — probe awal salah melaporkan 0 ikon tersedia).
11. **Transisi CSS ter-PAUSE saat tab tak terlihat** ⇒ `Page.bringToFront` sebelum mengukur.
12. **Test suite server MENGHAPUS `pssp_v2`** ⇒ `npm run db:seed` **setelah** `npm run test`, sebelum e2e & harness paritas.
13. **`npm run e2e` default port 4000** ⇒ di checkout ini wajib `BASE_URL=http://127.0.0.1:4010 npm run e2e`.
14. **Harness paritas visual** butuh legacy PHP :8099, web :5273, API :4010 hidup bersamaan.

---

## 6. Verifikasi yang dijalankan pada audit ini

| Cek | Hasil |
|---|---|
| `SELECT` agregat `pssp_v2` (siswa, beasiswa, referensi) | ✅ 28 tabel, 1.622 siswa, 1.702 baris beasiswa |
| `GET /api/dashboard/analytics` (login admin sungguhan) | ✅ 200, `totalSiswa=1622`, `totalBeasiswa=1702`, `totalUniversitas=278`, `rerataIpk=2.94` |
| `GET /api/dashboard/analytics/provinsi?mode=semua` | ✅ 200, 8 provinsi, `perKabkota` 12, `perNegara` 12, `perGender` 3 |
| Asset GeoJSON dunia (world-atlas 110m) | ✅ 177 negara, nama target cocok (AS/Australia/NZ/Canada/Indonesia/Rusia/…) |
| Asset GeoJSON kabupaten (ardian28, sumber yang sama dgn peta provinsi) | ✅ 518 fitur, `WADMKK` memuat 12 kab/kota teratas DB |
| Font ikon: **88 dari 118 nama ADA**, 30 TIDAK ADA | ✅ terukur di browser (lebar glyph = 1 em) |
| Ketersediaan `recharts@3.11.3` & `react-simple-maps@5.0.5` | ✅ peer React 19 cocok; **sudah terinstal** di `web/` |
| Server dev | ✅ API :4010 & web :5273 sedang hidup |

**Berkas sementara yang dibuat & sudah dihapus:** `web/public/geo/_probe-ikon.html`, probe di `$TMPDIR`. `git status` bersih kecuali `package.json`/`package-lock.json` (instalasi dependensi, disengaja) dan `PSSP-Modernisation-Proposal.docx` (perubahan milik sesi lain — **tak boleh ikut commit**).
