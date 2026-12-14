# R25 — Redesign Halaman Analysis: Dashboard Analisis & Demografi Penerima Beasiswa

**Status:** disetujui (desain) — menunggu implementasi
**Tanggal:** 2026-12-14
**Supersedes:** sebagian R21 (lembar provinsi per provinsi)
**Audit asal:** `docs/audit/2026-12-14-audit-dashboard-analisis-demografi.md`

---

## 1. Tujuan & alasan

Halaman `/analysis` (menu sidebar "Analysis", ACL `v_analysis` = `list`/`view`) akan
didesain ulang agar mengikuti layout referensi: **Dashboard Analisis & Demografi
Penerima Beasiswa** — header + filter bar 6 dropdown, 5 KPI summary cards, 2 peta
interaktif, 3 panel demografi, 2 panel akademik/keberlanjutan.

Alasan: R21 mengubah `/analysis` menjadi lembar analisis **per provinsi** (8 panel
sebaran + kelengkapan + insights). Itu menjawab pertanyaan "provinsi mana yang
bermasalah", tapi tidak menjawab pertanyaan default management: **sebaran global,
demografi, dan keberlanjutan** dalam satu layar. Referensi menjawabnya.

**Keputusan cakupan (oleh pemilik proyek):** `/analysis` **diganti total** menjadi
layout referensi. Isi lama (drill-down rincian `AnalisisDetailPanel`, panel
insights `wawasanProvinsi`, lembar per provinsi) **pindah ke halaman terpisah**,
bukan dihapus.

---

## 2. Goal / Non-goal / Anti-goal

### Goal
1. `/analysis` menampilkan layout referensi persis: 5 KPI, 2 peta, 3 panel demografi,
   2 panel akademik, dengan header + filter bar.
2. **Semua 6 filter benar-benar memengaruhi** seluruh KPI, peta, dan chart — lewat
   endpoint backend, bukan filter klien.
3. Filter bersifat **saling terintegrasi**: pilih Provinsi → daftar Kabupaten/Kota
   menyempit ke kabupatenProvinsi itu; pilih Negara → jenjang/jumlah berubah.
4. Tombol **Unduh Laporan Analisis** menghasilkan PDF + CSV dari angka yang sama
   dengan yang tampil.
5. Loading (skeleton) & empty state rapi di setiap panel; tak ada error saat filter
   kosong.
6. Responsif desktop & tablet.

### Non-goal
- Tidak mengubah shell (`AppShell`), navbar, sidebar, atau halaman lain.
- Tidak menambah tabel database. Semua metrik diturunkan dari tabel yang ada.
- Tidak mengubah hak akses / ACL / row-scope.
- Tidak memakai `jspdf` / `ExcelJS` (PDF pakai penulis milik repo; CSV pakai
  `unduhCsv`).

### Anti-goal
- **Tidak** memindahkan isi lama ke halaman tanpa izin navigasi yang jelas — halaman
  baru harus punya route terdaftar dan bisa dicapai dari sidebar atau dari `/analysis`.
- **Tidak** menampilkan persentase pertumbuhan tahunan yang menyesatkan (lihat §7).
- **Tidak** menampilkan angka yang tak berasal dari payload server.

---

## 3. Batasan (constraints)

| Batasan | Detail |
|---|---|
| Row-scope | Selalu fail-closed, ditegakkan di **service layer**. Filter UI hanya mempersempit. |
| Sumber wilayah | Relasi `siswa` (`provinsi`, `kabkota`, `jkelamin`), bukan kolom snapshot `beasiswa.*` (bisa basi). |
| Normalisasi wilayah | `packages/shared/src/wilayah.ts` (`normalisasiProvinsi`, `namaKabkotaTampil`, `aliasKabkota`). Prefiks "Provinsi " memecah 1 wilayah jadi 2 — 847 baris `Provinsi Papua` vs 4 baris `Papua`. |
| Decimal | `Prisma.Decimal` diserialisasi lewat `lib/serialize.ts` + `lib/decimal.ts`, kalau tidak kolom IPK tampil `NaN`. |
| i18n | `KunciTerjemah = keyof typeof id` ⇒ kunci baru WAJIB ada di `id` **dan** `en`. Kunci hilang ⇒ UI menampilkan RAW KEY (tak tertangkap test mana pun). |
| Font ikon | Material Icons **v1.011 (2016)**. Hanya 88 dari 118 nama kandidat terukur ADA. Dilarang: `insights`, `bar_chart`, `query_stats`, `emoji_events`, `workspace_premium`, `verified`, `monitoring`, `auto_graph`, `download`, `table_view`, `groups`, `male`, `female`, `fact_check`, `payments`, `badge`, `travel_explore`, `leaderboard`, `manage_accounts`, `admin_panel_settings`, `login`, `logout`, `apartment`, `pending_actions`, `auto_stories`, `menu_book`, `person_search`. |
| `sx` | Angka telanjang = kelipatan 8 px. Semua nilai px wajib string (`ml: '250px'`). |
| MUI v7 | `Grid` pakai prop `size`; `Radio` tak punya `label`; `Switch` butuh `slotProps={{ input: { 'aria-label' } }}`. |
| Bundle | `web/src/test/bundle-isolation.test.ts` menguji pemisahan chunk three.js. Modul baru tak boleh mengimpor three.js di luar scene. |
| Ekspor | PDF **wajib dibangun di klien** agar label ikut bahasa topbar. Jangan tambah pustaka PDF. |
| Gerbang paritas | Halaman yang di-redesign **dikeluarkan** dari `docs/visual-parity/pages.json`. `/analysis` sudah tak ada di sana (R21) — tak ada perubahan gerbang. |

---

## 4. Pendekatan yang dipertimbangkan

### A. Ganti total `/analysis` + pindahkan isi lama ke halaman baru — **DIPILIH**

- `/analysis` (route) → `DashboardAnalisisPage` (layout referensi).
- Isi lama (lembar per provinsi + drill-down + insights) → `/analysis/provinsi` →
  `LembarProvinsiPage` (dipindah, tak dihapus).
- Sidebar: item "Analysis" tetap menunjuk `/analysis`; item baru "Lembar Provinsi"
  ditambahkan di bawahnya.

**Trade-off:** user lama harus klik satu menu tambahan. **Diterima** — eksplisit
dipilih pemilik proyek.

### B. Tab di dalam `/analysis` — Ditolak

User menolak: ia Hide "lembar provinsi" di balik tab dan menambah kompleksitas
state. Plus referensi meniru kotak dialog, bukan tab.

### C. Halaman baru `/demografi`, `/analysis` tak berubah — Ditolak

User memilih "ganti total". additionally halaman terpisah `/demografi` tak ada di
menu sidebar.

### D. Pustaka peta & chart

| Opsi | Trade-off |
|---|---|
| **`react-simple-maps` 5.0.5 + GeoJSON statis** — DIPILIH | Interaktif (hover, tooltip, zoom), ~40 KB gzip. Peer React 19 cocok. Butuh GeoJSON dunia (world-atlas 110m, **sudah diverifikasi 177 negara**) + GeoJSON kab/kota (ardian28, **sudah diverifikasi 518 fitur**). |
| Leaflet + tile raster | Tiles internet, tak bisa offline, tak cocok untuk peta statischoropleth. |
| SVG murni (pola `sebaranPeta.ts`) | Tanpa dependensi, tapi butuh proyeksi manual untuk dunia + interaktivitaszooming ditulis tangan. Referensi eksplisit minta peta interaktif. |

| Opsi chart | Trade-off |
|---|---|
| **`recharts` 3.11.3** — DIPILIH | Tooltip/legend/animasi/responsive gratis. ~150 KB. Peer React 19 cocok. Pustaka yang direkomendasikan di brief. |
| SVG murni (pola repo sekarang) | Tanpa dependensi, tapi 6 jenis chart (donut, arc, horizontal bar, histogram+bell curve, stacked bar, radial) ditulis tangan — hundreds of baris each, with no tooltip. |

### E. Ekspor laporan — CSV, tanpa dependensi baru

- **PDF**: `laporanPdf.ts` (penulis PDF milik repo) + `laporanProvinsi.ts` (penyusun
  isi) — keduanya sudah ada, label ikut `t()`.
- **CSV**: `unduhCsv` (`web/src/lib/unduh.ts`) — UTF-8 + BOM, Excel-safe.
- **Bukan ExcelJS** — ~500 KB bundle untuk satu tombol; user memilih CSV.

### F. Search bar di header — dalam halaman, bukan shell

Header referensi punya search + bell + profil. `AppShell` tidak punya search/bell,
dan mengubah shell berdampak ke gerbang paritas `login` + `passwordmanager`.

**Keputusan:** header `/analysis` dibangun sebagai elemen **di dalam halaman**
(`DashboardHeader`), berisi: breadcrumb "Dashboard / Analisis & Demografi", search
bar (menyaring baris ringkasan & ranking), ikon notifikasi (tombol non-fungsional
dengan tooltip "Notifikasi belum tersedia" — **jangan** jadi dead control yang
mengaku bekerja), dan avatar profil (nama + peran, read-only).

Ikon notifikasi & profil: `notifications` ✅ ADA, `person` ✅ ADA.

---

## 5. Arsitektur

### 5.1 Backend

**Endpoint baru: `GET /api/dashboard/analytics/demografi`**

Satu payload berisi seluruh angka dashboard referensi. Satu request ⇒ semua KPI,
peta, dan chart konsisten (satu jalur perhitungan — prinsip yang sudah dipakai R21).

```
server/src/services/dashboard.demografi.service.ts   (baru)
server/src/controllers/dashboard.controller.ts          (+ handler)
server/src/routes/dashboard.routes.ts                   (+ route)
server/src/repositories/query.schema.ts                 (+ schema)
```

**Schema query** (`dashboardDemografiQuerySchema`):

| Parameter | Tipe | Sumber filter |
|---|---|---|
| `program_beasiswa` | string | `beasiswa.program_beasiswa` |
| `tahun_angkatan` | int | `beasiswa.tahun_dimulai_beasiswa` |
| `jenjang_pendidikan` | string | `beasiswa.jenjang_pendidikan` (raw) |
| `negara` | string | `beasiswa.negara` |
| `provinsi` | string | `siswa.provinsi` (relasi) |
| `kabkota` | string | `siswa.kabkota` (relasi) |
| `status_siswa` | string | `beasiswa.status_siswa` |
| `gender` | enum | `siswa.jkelamin` |

> `tahun_angkatan` = `tahun_dimulai_beasiswa`. Kolom `tahun_akhir_beasiswa` juga
> ada tapi **dipakai** untuk "Kelulusan Tepat Waktu", bukan untuk filter angkatan.

**Payload** (`DashboardDemografi`):

```ts
{
  // 5 KPI
  kpi: {
    penerimaBeasiswa: number;      // peserta unik
    negaraTujuan: number;          // distinct negara
    universitas: number;           // distinct universitas
    provinsiAsal: number;          // distinct provinsi (kanonik)
    asalDaerah: number;            // distinct kab/kota
    pertumbuhanTahun: { tahun: number; nilai: number; sebelum: number; delta: number } | null;
  },

  // Peta 1 — global
  petaNegara: {
    total: number;
    daftar: { nama: string; namaGeo: string | null; total: number; porsi: number }[];
  },

  // Peta 2 — asal
  petaKabkota: {
    total: number;
    daftar: { nama: string; namaGeo: string | null; provinsi: string; total: number; porsi: number }[];
  },

  // Demografi
  perJenjang: { label: string; total: number; porsi: number }[];   // sudah ternormalisasi D3..S3
  perGender:  { label: string; total: number; porsi: number }[];
  perProvinsi: { label: string; total: number; porsi: number }[];

  // Akademik
  ipk: {
    total: number;                 // baris dengan IPK
    rerata: number | null;
    histogram: { batas: string; min: number; maks: number; total: number }[];
    kategori: { label: string; total: number; porsi: number }[];   // 4 kategori
  };

  // Keberlanjutan
  keberlanjutan: {
    total: number;
    kategori: { label: string; total: number; porsi: number }[];   // 4 status
    tepatWaktu: { ya: number; tidak: number; belum: number; persen: number };
  };

  // Opsi filter (dari data TANPA filter — user tak terkunci)
  opsi: {
    program: string[];
    tahunAngkatan: number[];
    jenjang: string[];
    negara: string[];
    provinsi: string[];
    kabkota: string[];
  };
}
```

**Turunan (`derivasi`) — item yang belum ada di DB:**

1. **Kategori keberlanjutan 4 status.** Kolom `status_beasiswa` berisi 24 nilai bebas
   ("Selesai S1", "Aktif S1", …) dan **tak ada nilai "Cuti"/"Penangguhan"/
   "Perpanjangan"**. Kategori diturunkan dari `status_siswa` + `status_beasiswa` +
   `catatan_status_siswa` + `tanggal_lulus`, dengan **urutan prioritas** (satu
   baris masuk tepat satu kategori):

   | Prioritas | Kategori | Syarat |
   |---|---|---|
   | 1 | `Cuti/Penangguhan` | `catatan_status_siswa` memuat cuti/tunda/suspend, ATAU `status_siswa = 'Tidak Aktif'`, ATAU `status_beasiswa` memuat "Tidak aktif" |
   | 2 | `Perpanjangan/Evaluasi` | `catatan_status_siswa` memuat evaluasi/perpanjang/periksa/review |
   | 3 | `Wisuda/Lulus` | `status_siswa = 'Wisuda'`, ATAU `tanggal_lulus` terisi, ATAU `status_beasiswa` memuat "Selesai" |
   | 4 | `Aktif Studi` | `status_siswa = 'Aktif'`, ATAU `status_beasiswa` memuat "Aktif" |
   | 5 | `Belum Terdata` | **tak ada** satu pun penanda di atas |

   **Hasil terverifikasi terhadap DB** (1.702 baris): Belum Terdata 647 (38,0 %),
   Aktif Studi 617 (36,3 %), Wisuda/Lulus 344 (20,2 %), Cuti/Penangguhan 94 (5,5 %).
   `Perpanjangan/Evaluasi` = **0** — tak ada satu pun catatan yang memuat kata
   kunci itu. Kategori itu **tetap ditampilkan di legend** (sesuai referensi),
   dengan nilai 0 — bukan dihilangkan, supaya pengguna tahu kategori itu memang
   kosong, bukan lupa dibuat.

   Kategori "Belum Terdata" (38 %) adalah **fakta data**, bukan bug: 647 baris
   `beasiswa` hasil impor tak punya status sama sekali. Nilainya wajib tampil
   (menyembunyikannya bikin total tidak cocok dengan 1.702).

   > **Konsekuensi untuk referensi:** panel "Status Keberlanjutan" memakai 4
   > kategori referensi (Aktif Studi / Wisuda-Lulus / Cuti-Penangguhan /
   > Perpanjangan-Evaluasi) **ditambah 1 kategori kejujuran** ("Belum Terdata").
   > Tanpa itu, 647 baris hilang diam-diam dan sudut stacked bar tak menutup
   > 100 %.

2. **Kategori IPK 4 tingkat.** `ipk >= 3.5` Sangat Memuaskan · `>= 3.0` Memuaskan ·
   `>= 2.5` Cukup · `< 2.5` Perlu Perhatian. Baris tanpa IPK **tak dihitung** dan
   dilaporkan sebagai "belum ada IPK" di caption panel.

3. **Histogram IPK** bin 0,5 (0,0–0,5 … 3,5–4,0) untuk bar chart + kurva bell
   (gaussian di client, data di server).

4. **Kurva bell** dihitung di client dari histogram (gaussian μ = rerata, σ =
   simpangan baku). Server hanya mengirim histogram + rerata + σ.

### 5.2 Frontend

```
web/src/features/analysis/demografi/
  DashboardAnalisisPage.tsx      — halaman (layout referensi)
  DashboardHeader.tsx            — breadcrumb + search + notifikasi + profil
  FilterBarAnalisis.tsx          — 6 dropdown terintegrasi + tombol unduh
  KpiRingkasan.tsx               — 5 kartu KPI + ikon minimalist
  PetaNegara.tsx                 — peta dunia choropleth (react-simple-maps)
  PetaKabkota.tsx                — peta Indonesia + bubble konsentrasi
  PanelJenjang.tsx               — donut + legend
  PanelGender.tsx                — semi-circle arc + progress bar
  PanelWilayah.tsx               — horizontal bar provinsi + Top 5 kab/kota
  PanelIpk.tsx                   — histogram + bell curve + legend kategori
  PanelKeberlanjutan.tsx         — stacked bar + kotak KTW + legend status
  demografiData.ts               — derivasi murni (bell curve, bucket, warna)
  demografiData.test.ts
  DashboardAnalisisPage.test.tsx
```

**Peta dunia** (`react-simple-maps`):

```tsx
<ComposableMap projectionConfig={{ scale: 150 }} projection="geoEqualEarth">
  <Geographies geography={geoUrl}>
    {({ geographies }) => geographies.map((geo) => (
      <Geography key={geo.rsmKey} geography={geo} fill={warnaNegara(geo.properties.name)} />
    ))}
  </Geographies>
</ComposableMap>
```

- GeoJSON: `web/public/geo/world-50m.json` (TopoJSON, dari `world-atlas@2`) —
  `react-simple-maps` menerima TopoJSON langsung.
  **50m, bukan 110m** — sudah diverifikasi: `countries-110m.json` (177 negara)
  **tak memuat `Singapore`** (salah satu dari 17 negara tujuan di DB), sedangkan
  `countries-50m.json` (241 negara) memuat seluruh 17 nama target. Ukuran 756 KB
  (mentah) → ≈ 250 KB setelah TopoJSON quantization.
- **Kamus alias nama negara** (`web/src/features/analysis/demografi/negaraAlias.ts`):
  nama DB → nama GeoJSON. 17 nilai DB, perlu: `United States` → `United States of
  America`, `Rusia` → `Russia`, `Selandia Baru` → `New Zealand`, `Cina` → `China`,
  `Inggris` → `United Kingdom`, `Jerman` → `Germany`, `Belanda` → `Netherlands`,
  `Perancis` → `France`, `Amerika Serikat` → `United States of America`,
  `Korea Selatan` → `South Korea`, `Filipina` → `Philippines`. **Negara tanpa alias
  tetap dihitung di KPI, tapi tak ter-highlight di peta** (dinyatakan di legenda).

- **Peta kab/kota** (`react-simple-maps` + GeoJSON 518 fitur):
  - Sumber: `ardian28/GeoJson-Indonesia-38-Provinsi` → `Kabupaten/38 Provinsi
    Indonesia - Kabupaten.json` (**sumber yang sama** dengan peta provinsi yang
    sudah dipakai repo — konsistensi gaya).
  - Fitur punya `WADMKK` (nama kabupaten/kota), `WADMPR` (provinsi), `TIPADM`
    (1 = desa, 2 = kelurahan → **buang**; butuh level kabupaten). Fewer: 518 fitur
    adalah **desa/kelurahan**, 413 dengan `TIPADM=1` dan 101 dengan `TIPADM=2` ⇒
    ini **bukan** polygon kabupaten.
  - **Keputusan:** untuk peta kab/kota dipakai **titik bubble** (centroid
    komputasi) pada outline **provinsi** yang sudah ada
    (`web/public/geo/indonesia-provinsi.json`), bukan polygon kabupaten. Ini
    sesuai referensi ("titik/bubble konsentrasi"), memakai asset yang sudah
    ada, dan menghindari file 1,1 MB yang berisi 518 desa.
  - **Titik bubble** = centroid geometri `WADMKK` dihitung dari file 518 fitur,
    di-<i>build</i> pada saat penyusunan asset → disimpan sebagai
    `web/public/geo/kabupaten-titik.json` (38,6 KB, 507 titik, **sudah dibangun &
    diverifikasi**).
  - Fallback: kab/kota tanpa titik (mis. "Kabupaten -") tetap tampil di ranking
    list, tanpa bubble.

**Resolver nama kab/kota (DB → asset)** — `kabupatenTitik.ts`, modul PURE:

Data DB memakai awalan `Kabupaten`/`Kota` (dan beberapa tanpa awalan), sedangkan
asset memakai nama baku (`Jayapura`, `Kota Jayapura`, `Kota Ambon`). Setelah
awalan dibuang ada **26 kolisi** (mis. `Jayapura` → `Jayapura` DAN
`Kota Jayapura`; `Ambon` → `Kota Ambon`).

Aturan resolver (berurutan, **sudah terverifikasi 36/36 nama DB**):
1. Cocok persis dengan nama asset → pakai.
2. Buang awalan `Kabupaten`/`Kota` → cocok persis dengan nama asset → pakai.
3. Buang awalan → cocok **tunggal** dengan nama asset → pakai.
4. Alias terbukti: `Kep Yapen` → `Kepulauan Yapen`, `Peg Bintang` →
   `Pegunungan Bintang`.
5. Tak ada ⇒ tak ada bubble (nilai tetap tampil di ranking list).

Aturan 3 wajib "tunggal" — tanpa itu `Kabupaten Jayapura` bisaresolve ke
`Kota Jayapura` (huruf besar) dan bubble melompat ke koordinat yang salah.

### 5.3 Filter terintegrasi

Enam dropdown, saling tergantung:

```
program_beasiswa → tahun_angkatan → jenjang_pendidikan → negara → provinsi → kabkota
```

**Opsi filter berasal dari server, dihitung DALAM row-scope** tapi **TANPA filter
dimensi lain** (kecuali filter geografi yang lebih luas). Contoh: opsi `kabkota`
dihitung dengan filter `provinsi` aktif, tapi tanpa filter `kabkota` itu sendiri.

Alasan: kalau opsi diambil dari payload yang sudah terfilter penuh, memilih satu
provinsi akan mengosongkan dropdown provinsi (user terkunci). Aturan:
- Filter **geografi** (provinsi → kabkota) bersarang.
- Filter **non-geografi** (program, tahun, jenjang, negara) independen.

Semua 6 dropdown sending **AND** ke `GET /api/dashboard/analytics/demografi`.

### 5.4 Ekspor

- **PDF** — `buatPdfLaporan` (dari `laporanPdf.ts`) dengan `IsiLaporan` baru:
  kop, ringkasan 5 KPI, 2 tabel sebaran (negara & kab/kota), tabel demografi
  (jenjang/gender/provinsi), tabel IPK + kategori, tabel keberlanjutan, catatan
  metodologi, daftar isi dua-pass. Label **harus** lewat `t()`.
- **CSV** — `unduhCsv` dengan header/kolom:
  `bagian,label,total,persen` (satu file, semua dimensi di-stack) — atau file
  terpisah? **Keputusan:** satu file, kolom `bagian` membedakan.

---

## 6. Komponen visual (tema terang)

Mengikuti referensi: surface putih, border halus, radius 10 px, palet biru/ungu/
teal/oranye.

| Peran | Warna | Sumber token |
|---|---|---|
| Biru (utama) | `#1D4ED8` | `MODERN.primary` |
| Teal | `#0E7490` | `MODERN.teal` |
| Violet (ungu) | `#7C3AED` | `MODERN.violet` |
| Oranye/amber | `#D97706` | `MODERN.warning` |
| Hijau | `#16A34A` | `MODERN.success` |
| Merah | `#DC2626` | `MODERN.danger` |
| Kanvas | `#F5F7F9` | `MODERN.canvas` |
| Surface | `#FFFFFF` | `MODERN.surface` |
| Border | `#E5E8EC` | `MODERN.border` |
| Teks | `#0F1720` / `#64748B` | `MODERN.text` / `MODERN.textMuted` |

**Peta:** rampa choropleth 5 langkah dari teal pucat → teal pekat
(`PETA_MAP_RAMP` sudah ada di `theme/petaTenang.ts` — dipakai juga globe & peta
sebaran, jadi satu warna untuk satu provinsi di seluruh app).

**Tipografi:** `MODERN_FONT_FAMILY` (Inter/Segoe UI/system) — **jangan** ubah
`index.html` (gerbang paritas mengukur font halaman legacy).

---

## 7. Keputusan tentang "pertumbuhan tahunan"

Referensi menampilkan `+3.4% thn ini`. Data nyata:

| Tahun angkatan | Peserta |
|---|---|
| 2020 | 168 |
| 2021 | 58 |
| 2022 | 12 |
| 2023 | 3 |
| 2024 | 11 |
| 2025 | 1 |

1.325 dari 1.702 baris **tidak punya** tahun angkatan.

**Keputusan:** KPI menampilkan **angka absolut + delta**, bukan persentase, dengan
caption jujur. Contoh: `2025 · 1 peserta` dengan caption `tahun 2024: 11 peserta
(selisih −10)`. Kalau tahun berjalan belum punya data, caption berbunyi
"Data tahun N belum lengkap".

**Alasan:** persentase atas basis 1 peserta adalah −91 % — technically benar,
mendifosional menyesatkan.

---

## 8. Komponen yang pindah

| Dari | Ke |
|---|---|
| `LembarProvinsiPage.tsx` (781 baris) | Route `/analysis/provinsi` — **dipindah, tak dihapus** |
| `AnalisisDetailPanel.tsx` | Tetap dipakai oleh `LembarProvinsiPage` di `/analysis/provinsi` |
| `wawasanProvinsi.ts` | Tetap dipakai `LembarProvinsiPage` |
| `laporanProvinsi.ts` | Tetap dipakai `LembarProvinsiPage` |

**Navigasi:** `packages/shared/src/nav.ts` → `NAV_ITEMS` tambah item
`{ path: 'analysis/provinsi', label: 'Lembar Provinsi', icon: 'map', page: 'v_analysis' }`
(setelah item "Analysis"). `page: 'v_analysis'` ⇒ ACL yang sama ⇒ tak ada
perubahan hak akses.

**Rute baru** (`web/src/App.tsx`):
```tsx
<Route path="/analysis" element={<DashboardAnalisisPage />} />
<Route path="/analysis/provinsi" element={<LembarProvinsiPage />} />
```
⚠️ Route `/analysis/provinsi` harus **setelah** `/analysis` (router memilih yang
lebih spesifik — React Router v7 sudah menangani ini, tapi urutan tetap dijaga).

---

## 9. Verifikasi

### Gerbang repo (urutan wajib)
```bash
cd pssp-nodejs && npm run lint
cd pssp-nodejs && npm run test          # shared → server → web
cd pssp-nodejs && npm run build
cd pssp-nodejs/server && npm run db:seed   # SETELAH test suite (suite menghapus DB!)
cd pssp-nodejs/server && BASE_URL=http://127.0.0.1:4010 npm run e2e
cd pssp-nodejs/server && npm run verify:seed
cd pssp-nodejs/server && WEB_URL=http://localhost:5273 node scripts/visual-parity.mjs
```

### Verifikasi khusus R25
1. **Konsistensi angka** — untuk filter tertentu, jumlah pada KPI `penerimaBeasiswa`
   = jumlah pada chart demografi = jumlah pada peta. Diuji lewat API, bukan mata.
2. **Filter benar-benar memengaruhi** — 6 filter diuji satu per satu: mengubah
   filter harus mengubah payload. Uji otomatis.
3. **Row-scope tak bocor** — user role `provinsi` melihat hanya wilayahnya pada
   SEMUA dimensi (termasuk peta & opsi filter).
4. **Tak ada RAW KEY** — `document.body.innerText` tak memuat pola `demografi.*`
   di kedua bahasa (ID & EN).
5. **Tak ada ikon literal** — semua `span.material-icons` punya lebar = 1 em.
   Diukur di browser.
6. **Layout responsif** — diukur di browser pada 1440px & 1024px: tak ada overflow
   horizontal (`scrollWidth <= clientWidth`), jumlah kolom KPI benar (5 di desktop,
   2 di tablet).
7. **Peta terisi** — minimal 5 negara ter-highlight pada peta global; minimal 10
   bubble pada peta kab/kota.
8. **PDF** — halaman nyata, ekstraksi teks (pymupdf) → tak ada RAW KEY, angka
   PDF = angka UI.
9. **CSV** — kolom `bagian,label,total,persen`, jumlah baris = jumlah dimensi.

### Bukti visual
Screenshot `/analysis` pada 1440px & 1024px, ID & EN, + artefak HTML perbandingan
seperti R11–R13 (`docs/redesign-baseline/compare-r25.html`).

---

## 10. Risiko & jebakan yang sudah diidentifikasi

| Jebakan | Mitigasi |
|---|---|
| Kunci i18n baru hanya di `en` | `tsc` (build) adalah gerbang; verifikasi `innerText` di browser. |
| Ikon Material modern tak ada | Hanya 88 nama terverifikasi ADA. Uji pengukuran lebar glyph di browser. |
| `sx` px telanjang | Semua nilai px sebagai string. |
| Opsi dropdown terkunci | Opsi dari server, dihitung tanpa filter dimensi itu sendiri. |
| Filter kabkota tak memfilter KPI peserta | Filter relasi `siswa` harus ikut pada query `siswa` (pola sudah ada di `filterSiswa`). |
| Angka tak konsisten antar panel | Satu endpoint, satu jalur perhitungan. |
| Recharts SSR/test | Recharts butuh `ResponsiveContainer` — di test, mock `ResizeObserver` & `\u0000` ukuran. |
| `react-simple-maps` di jsdom | `ComposableMap` butuh DOM measurable — test memakai mock, atau logika murni di modul terpisah (`.ts`) supaya bisa diuji tanpa render. |
| Asset GeoJSON | `web/public/geo/world-110m.json` + `kabupaten-titik.json` — keduanya **di-commit** (bukan di-download saat runtime), supaya offline & deterministik. |
| `m_country` kosong | Tak dipakai — nama negara dari `beasiswa.negara` + kamus alias. |
| Test suite server menghapus DB | `db:seed` setelah `npm run test`. |
| `npm run e2e` port default 4000 | Wajib `BASE_URL=http://127.0.0.1:4010`. |

---

## 11. Yang tersisa untuk builder

1. **Kamus alias negara** — daftar final nama DB → nama GeoJSON (17 nilai).
   `countries-50m.json` **sudah diverifikasi memuat seluruh 17 nama target**
   (AS, Australia, New Zealand, Canada, Indonesia, Russia, Singapore, China, Japan,
   United Kingdom, Germany, Fiji, Philippines, Netherlands, France, South Korea) —
   tinggal 8 alias ejaan Indonesia/Inggris.
2. **Titik bubble kab/kota** — **SELESAI**: script `web/scripts/build-peta-demografi.mjs`
   sudah dijalankan ⇒ `web/public/geo/kabupaten-titik.json` (507 titik) &
   `web/public/geo/world-50m.json` (241 negara) sudah ada di repo.
   Resolver nama DB → asset (36/36 lolos) sudah ditentukan di §5.2.
3. **Kategori keberlanjutan** — **SELESAI**: kata kunci final sudah diverifikasi
   terhadap DB di §5.1 (hasil: 4 kategori berisi + 1 "Belum Terdata").
4. **i18n** — jumlah kunci baru: ±70 (ID + EN).

---

## 12. Realisasi & verifikasi aktual (2026-12-14)

Bagian ini mencatat APA yang BENAR-BENAR dijalankan, dengan output nyata.

### 12.1 Route & navigasi

| Item | Nilai | Bukti |
|---|---|---|
| Route dashboard | `/analysis` | `web/src/App.tsx` |
| Route lembar provinsi (R21) | `/analysis/provinsi` | dipindah, tak dihapus |
| Item sidebar | `Analysis` + `Lembar Provinsi` | `packages/shared/src/nav.ts`, `web/src/lib/rute.ts` |
| Label bilingual | `nav.analysisProvinsi` (ID/EN) | `web/src/i18n/kamus.ts` |

### 12.2 Klasifikasi keberlanjutan — kata kunci dikoreksi ke data nyata

Wordlist draft §5.1 **tidak cocok data**. Verifikasi terhadap 1.702 baris:

| Wordlist draft | Baris cocok | Kenyataan |
|---|---|---|
| `evaluasi` di `catatan_status_siswa` | 0 | jejak evaluasi ada di `hasil_evaluasi` / `keterangan` |
| `perpanjang` / `perpanjangan` | 0 | tidak ada di kolom mana pun |
| `periksa` / `review` | 0 | tidak ada di kolom mana pun |
| `cuti` | 3 | ada, tapi di `catatan_evaluasi_transkrip_khs` (bukan `catatan_status_siswa`) |

Implementasi final: sumber kata kunci dipindah ke kolom yang memang memuatnya
(`catatan_status_siswa` + `catatan_evaluasi_transkrip_khs` untuk status;
`hasil_evaluasi` + `keterangan` untuk jejak evaluasi).

Hasil terverifikasi (sumbu = 1.702):

| Kategori | Jumlah | Porsi |
|---|---|---|
| Belum Terdata | 647 | 38,0 % |
| Aktif Studi | 568 | 33,4 % |
| Wisuda/Lulus | 344 | 20,2 % |
| Cuti/Penangguhan | 94 | 5,5 % |
| Perpanjangan/Evaluasi | 49 | 2,9 % |

### 12.3 Bug GeoJSON — orientasi ring

Asset `web/public/geo/indonesia-provinsi.json` **tidak seragam orientasi**:
32 fitur ring luar positif, 6 fitur (Papua, Papua Barat, Papua Barat Daya,
Papua Pegunungan, Papua Selatan, Papua Tengah) negatif.

`d3-geo` membaca ring berlawanan arah sebagai "lubang" ⇒ ke-6 fitur itu
digambar sebagai komplemen bola bumi. Gejala: peta hanya menampilkan Papua,
Sumatra/Jawa terpotong keluar viewport, bubble menumpuk di tengah.

Perbaikan: `web/src/features/analysis/demografi/geoPerbaikan.ts`
(`perbaikiOrientasiRing`) — membalik ring yang menyimpang saja.
Verifikasi `path.bounds()` per fitur: **0 anomali** (sebelumnya 6 fitur
bernilai ±3.500 px vs ±40 px untuk fitur normal).

### 12.4 Gerbang yang dijalankan

| Gerbang | Perintah | Hasil |
|---|---|---|
| TypeScript | `npx tsc -b` (web & server) | 0 error |
| Lint | `npm run lint` | 0 error, 4 warning pre-existing |
| Test server | `cd server && npx vitest run` | **46 file / 402 test lulus** |
| Test web | `cd web && npx vitest run` | **65 file / 528 test lulus** |
| Build web | `cd web && npm run build` | sukses |
| Build server | `cd server && npm run build:bundle` | sukses |
| API | `GET /api/dashboard/analytics/demografi` | 200, 8.436 byte |

### 12.5 Verifikasi angka API (admin, tanpa filter)

| KPI | Nilai | Basis |
|---|---|---|
| Penerima beasiswa | 1.622 | peserta unik |
| Baris beasiswa | 1.702 | baris |
| Negara tujuan | 17 | distinct |
| Universitas | 283 | distinct |
| Provinsi asal | 8 | distinct |
| Kab/kota asal | 36 | distinct |

Filter `provinsi=Papua&kabkota=Kota+Jayapura` → 396 peserta / 418 baris,
13 negara, 140 universitas, 1 provinsi, 1 kab/kota. Konsisten.

### 12.6 Verifikasi visual (browser, ID & EN)

- Peta dunia: choropleth terbaca (Indonesia, AS, Australia gelap).
- Peta Indonesia: nusantara + bubble di Papua — **benar** setelah §12.3.
- Header: breadcrumb, search, notifikasi (placeholder jujur), avatar profil.
- 5 KPI + filter bar + 3 panel demografi + 2 panel akademik.
- Mode EN: seluruh label UI berbahasa Inggris.

### 12.7 Ekspor (PDF + CSV, client-side)

| Berkas | Ukuran | Catatan |
|---|---|---|
| `analysis-demographics-2026-12-14.pdf` | 42.916 B | PDF 1.4 valid, tanpa raw key i18n |
| `analysis-demographics-2026-12-14.csv` | 5.665 B | 93 baris, kolom `section,label,total,percent` |

Kedua berkas **tidak memuat label taksonomi Bahasa Indonesia** pada mode EN
(kategori keberlanjutan & IPK diterjemahkan lewat `labelTaksonomi.ts`).
