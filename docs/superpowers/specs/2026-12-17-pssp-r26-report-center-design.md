# R26 — Report Center (engine pivot generik)

Status: draft untuk persetujuan pemilik
Tanggal: 2026-12-17
Ledger: `.superpowers/sdd/2026-12-17-pssp-nodejs-r26-report-center/progress.md`

---

## 1. Intent & why

Legacy PSSP menampilkan dashboard lewat **iframe Zoho Analytics**
(`pssp-dev/app/views/partials/home/index.php` → `analytics.zoho.com/open-view/…`).
Konsekuensinya:

- **Tidak ada filter per-user.** Legacy menyisipkan `ZOHO_CRITERIA` hanya untuk
  `Provinsi` & `Kab/Kota` pada dua iframe terpisah; iframe umum (semua role)
  menampilkan agregat global. Role provinsi/kabkota yang dibuka lewat menu
  biasa melihat data luar wilayahnya.
- **Tidak ada pivot.** User tak bisa memilih dimensi/m_metrik sendiri.
- **Tidak ada report yang bisa disimpan.** Tak ada "my reports".
- **Tidak ada ekspor** dari data yang sama.

Node sudah mengganti dashboard dengan visualisasi native (R10 globe 3D, R25
dashboard demografi), tapi **belum ada Report Center**: tak ada pivot, tak ada
builder, tak ada report tersimpan.

R26 membangun **Report Center**: satu engine pivot generik yang berlaku untuk
6 dataset, dengan chart 2D & 3D, tabel pivot bertingkat, dan ekspor bilingual.

## 2. Keputusan pemilik (sudah dikunci)

| Pertanyaan | Keputusan |
|---|---|
| Fondasi | **A — engine pivot generik saja** (tanpa preset report per-domain) |
| Cakupan dataset | **Semua 6**: `beasiswa`, `siswa`, `pembayaran`, `dokumen`, `dokumen_upload`, `alumni` |
| Kepemilikan report | **Privat per user** (gambar di "Report Saya") |
| Edit report | **Bebas** — seluruh konfigurasi report bisa diubah user (tak ada preset read-only) |
| Chart 3D | **3D bar/kolom interaktif** (three.js, rotasi + hover tooltip) |

Karena fondasi = A, **tak ada layer preset**. "Boleh di-override" diartikan:
report sepenuhnya milik user dan bebas diedit/diubah/dihapus kapan saja.

## 3. Goals / non-goals / anti-goals

**Goals**
- Satu endpoint pivot yang melayani 6 dataset ⇒ menambah dataset baru cukup
  menambah 1 baris di registry, bukan menambah halaman.
- Row-scope ditegakkan **di service layer** ⇒ angka lintas wilayah tak pernah
  bocor, apa pun konfigurasi report.
- Tabel pivot: baris = dimensi, kolom = dimensi kedua (opsional), sel =
  nilai metrik, plus subtotal & total.
- Chart: 2D (recharts: bar/line/area/donut/treemap/funnel), **3D bar/kolom**
  (three.js interaktif), heatmap matriks, peta/globe (dipakai ulang).
- Ekspor **PDF + CSV bilingual** dari payload yang sama ⇒ angka PDF = angka layar.
- Konfigurasi report tersimpan permanen di DB.

**Non-goals**
- Tidak ada dashboard per-domain tambahan.
- Tidak ada OLAP cube pra-Agregat, tidak ada query bahasa alami.
- Tidak ada scheduled report / kirim email.
- Tidak ada bitmap pixel-perfect ke Zoho.

**Anti-goals**
- Tiada angka yang dihitung ulang di client (client hanya memformat).
- Tiada akses data yang hanya dijaga di UI.
- Tiada dependensi chart baru di luar yang sudah terpasang (`recharts`,
  `three`, `@react-three/fiber`, `@react-three/drei`, `react-simple-maps`).

## 4. Batasan (dari Constraint PSSP)

- `pssp_v2` = PostgreSQL `127.0.0.1:5432`. Tabel `report_configs` **baru** ⇒
  jumlah tabel **28 → 29**. `server/scripts/e2e-check.mjs:224` (assert
  `total === 28`) **wajib** diperbarui menjadi 29, dan catatan skill
  `pssp-nodejs-project-ops` disinkronkan.
- `ROLE_PAGES` **tidak boleh** ditambah key baru: `server/scripts/verify-scope-analytics.mjs`
  membandingkannya dengan fixture legacy `docs/legacy-acl-matrix.json` (identik
  wajib). Karena itu Report Center memakai page key **`home`** (page exclude
  yang sudah ada) ⇒ tanpa menyentuh ACL.
- Row-scope **fail-closed** (`server/src/services/scope.service.ts`).
- Ekspor dokumen **wajib dibangun di klien** (ruling permanen R23/R24) supaya
  label ikut bahasa topbar.
- i18n `web/src/i18n/kamus.ts`: `KunciTerjemah = keyof typeof id` ⇒ setiap kunci
  baru **wajib** ada di `id` **dan** `en`.
- Komentar & penjelasan logika bisnis dalam **Bahasa Indonesia**.
- `pssp-nodejs/` adalah repo git **TERPISAH** — commit dari dalam folder itu.
- Prisma memakai **nama field snake_case**, bukan nama kolom DB (`@map`).

## 5. Pendekatan (yang dipertimbangkan & dipilih)

| Opsi | Isi |-tradeoff | Status |
|---|---|---|---|
| **A. Engine pivot generik** | 1 endpoint query + registry dataset + builder UI | Endpoint seragam; UI generik (bukan "instant report" per domain) | **DIPILIH** |
| B. Halaman report per-domain | 6 halaman + 6 service | UI cepat dibaca; tapi duplikasi besar dan "field baru otomatis" mustahil | ditolak |
| C. Hybrid (engine + preset) | A + preset report per domain | Lebih banyak kerja; preset immédiat | ditolak (dipilih A) |

Tambahan yang dipertimbangkan dan ditolak:
- **SQL `GROUP BY` dinamis mentah** — Prisma `groupBy` tak mendukung pivot
  multi-dimensi + agregasi campuran (`avg` + `count`) ⇒ agregasi di service
  JS, data 1.702 baris, jauh di bawah ambang.
- **`prisma.$queryRaw` untuk pivot** — bisa, tapi injeksi SQL &
metadata kolom jadi rapuh. Ditolak; `$queryRaw` **hanya** dipakai untuk
  deteksi schema bila perlu.
- **Memoize hasil pivot di DB** — tak perlu; 1.702 baris dihitung < 100 ms.

## 6. Desain — Server

### 6.1 Registry dataset (6 dataset)

Berkas baru: `server/src/services/reports.dataset.ts`.

**Tiga lapis (hybrid) — ini yang membuat "field baru otomatis" aman:**

1. **Deteksi = otomatis.** Kolom dibaca dari `Prisma.dmmf.datamodel.models`
   (28 model). Begitu ada kolom baru di `schema.prisma`, field itu **otomatis
   muncul** di Report Center (terlihat di skema) tanpa tambah kode.
2. **Klasifikasi = heuristik tipe.** `Int`/`Decimal` → kandidat metrik;
   `String`/`enum` → kandidat dimensi; `DateTime` → kandidat dimensi waktu;
   `Boolean` → kandidat filter. `Decimal` yang berisi alamat IP
   (`dokumen_upload.ip`) dikecualikan manual (bukan ukuran).
3. **Eksposur = daftar exclusion + referensi manual.** Daftar exclusion
   per dataset membuang PII & kolom teknis. Kolom yang lolos exclusion tapi
   tak masuk daftar manual tetap **terlihat di skema** (untuk inspection)
   tetapi tak bisa dipilih sebagai dimensi/metrik sampai masuk daftar
   manual.

Jadi: kolom baru otomatis **ketahuan**, tapi tak otomatis **boleh dipakai**
⇒ tak ada kebocoran data pribadi dari penambahan kolom diam-diam.

Yang **manual** = (a) daftar exclusion, (b) daftar dimensi/metrik aktif,
(c) label terjemahan. Ketiganya override-able di registry.

Isi registry per dataset:

| Kunci | Tabel DB | Model Prisma | Row-scope | Dimensi otomatis | Metrik otomatis |
|---|---|---|---|---|---|
| `beasiswa` | `beasiswa` | `Beasiswa` | relasi `siswa` | `provinsi`, `asal_daerah`, `negara`, `negara_bagian`, `universitas`, `jurusan`, `jenjang_pendidikan`, `status_siswa`, `status_beasiswa`, `program_beasiswa`, `kelulusan_tepat_waktu`, `mata_uang`, `status_akademik` | `ipk`, `biaya_hidup`, `realisasi_biaya_hidup`, `biaya_pendidikan`, `realisasi_biaya_pendidikan`, `tunggakan`, `tahun_dimulai_beasiswa`, `tahun_akhir_beasiswa`, `estimasi_kelulusan`, `total_sks_ditempuh`, `total_sks_lulus` |
| `siswa` | `siswa` | `Siswa` | kolom sendiri | `provinsi`, `kabkota`, `jkelamin` | (tidak ada kolom numerik; metrik = `count`) |
| `pembayaran` | `pembayaran` | `Pembayaran` | relasi `siswa` | `tahun_akademik`, `semester`, `status_pembayaran`, `jenjang` | `total_invoice` |
| `dokumen` | `dokumen` | `Dokumen` | relasi `siswa` | `status_transkrip`, `status_invoice`, `jenjang`, `provinsi`, `tahun_akademik` | (metrik = `count`) |
| `dokumen_upload` | `dokumen_upload` | `DokumenUpload` | relasi `siswa` | `status`, `jenjang`, `file_type`, `semester`, `tahun_akademik` | `file_size`, `ipk`, `ip` |
| `alumni` | `alumni` | `Alumni` | kolom sendiri (`asal_provinsi`, `kab_kota`) | `asal_provinsi`, `kab_kota`, `jenis_kelamin`, `jenjang_kuliah`, `status_pekerjaan`, `tahun_wisuda`, `nama_universitas` | `tahun_mulai_beasiswa`, `tahun_akhir_beasiswa` |

Kolom `id`, `created_at`, `updated_at`, `deleted_at`, `dientry_oleh`,
`file_path`, `nama_siswa`/`nik` (snapshot) **tidak** offered sebagai dimensi
kecuali `nama_siswa` pada `pembayaran` (dipakai untuk drill-down baris).

**Snapshot vs relasi.** `beasiswa.provinsi`/`pembayaran.provinsi` adalah
snapshot yang bisa basi; sumber wilayah yang benar = relasi `siswa`
(para R11: filter snapshot ≠ filter relasi).Dimensi geografis pada dataset
`beasiswa`/`pembayaran`/`dokumen` **wajib** dibaca dari relasi `siswa`
(`siswa.provinsi`, `siswa.kabkota`) — bukan kolom snapshot. Server
mengimplementasikan ini lewat `relationField` pada registry.

**Label.** Setiap field punya `label` (Indonesia) + `labelEn`. Label memakai
terjemahan taksonomi bila ada (`labelTaksonomi.ts` R25), kalau tidak ada di
kamus ⇒ label otomatis dari nama field (title-case, `_` → spasi).

### 6.2 Endpoint

| Method | Path | Guard | Fungsi |
|---|---|---|---|
| GET | `/api/reports/datasets` | `requireAuth` + `requireReportAccess()` | Skema 6 dataset: field, tipe, klasifikasi dimensi/metrik, label |
| GET | `/api/reports/nilai` | `requireAuth` + `requireReportAccess()` | Nilai unik satu field (dropdown filter) — **dalam row-scope** |
| POST | `/api/reports/query` | `requireAuth` + `requireReportAccess()` | Jalankan pivot → `{ kolom, baris, sel, total, basis, meta }` |
| GET | `/api/reports` | `requireAuth` | Daftar report milik user aktif |
| POST | `/api/reports` | `requireAuth` + `requireCsrf` | Simpan report baru |
| PATCH | `/api/reports/:id` | `requireAuth` + `requireCsrf` | Ubah report (**pemilik saja**) |
| DELETE | `/api/reports/:id` | `requireAuth` + `requireCsrf` | Hapus report (**pemilik saja**) |

`GET /api/reports/nilai?dataset=&field=` mengembalikan `{ nilai: string[] }`.
Nilainya dihitung **dalam row-scope** yang sama ⇒ tak jadi jalur kebocoran
lintas wilayah. Batas atas 200 nilai per field + penanda `terpotong`.

**Guard report.** `requireReportAccess()` (middleware baru di `server/src/middleware/rbac.ts`):
- `administrator`, `kemendagri`, `provinsi`, `kabkota` → boleh.
- `siswa`, `gubernur`, `kemenlu` → **fail-closed**: endpoint data menjawab
  200 dengan payload kosong (bukan 403), persis pola `requireDashboardAccess()`
  supaya shell tetap bisa dipakai dan tak ada jalan keluar buntu.
  Query `report_configs` (CRUD report pribadi) tetap boleh untuk semua role
  yang login — report pribadi bukan data lintas wilayah.

**Body `POST /api/reports/query`:**

```ts
{
  dataset: 'beasiswa',
  /** Dimensi baris (1–2). */
  dimensi: ['provinsi'],
  /** Dimensi kolom (0–1). Kosong ⇒ pivot satu kolom nilai. */
  kolom: ['jenjang_pendidikan'],
  /** Metrik: agregasi atas field numerik, atau count baris. */
  metrik: [
    { field: 'ipk', agregat: 'avg' },
    { field: '_baris', agregat: 'count' }
  ],
  /** Filter AND. */
  filter: [{ field: 'negara', op: 'eq', value: 'Amerika Serikat' }],
  sort: { field: 'total', arah: 'desc' },
  limit: 50
}
```

`op` yang didukung: `eq`, `neq`, `contains`, `in`, `gte`, `lte`, `between`,
`isNull`, `notNull`.

**Konvensi nama field = nama field Prisma** (snake_case), bukan nama kolom DB.
Contoh: `realisasi_biayahidup` (bukan `Realisasi_Biaya_Hidup`), `tahun_akademik`
(bukan `Tahun_Akademik`). Registry menyimpan **ketiganya**: `field` (Prisma,
dipakai di API & JSONB tersimpan), `kolom` (nama kolom DB, untuk info), dan
label. Konvensi ini dipakai seragam di body query maupun `konfigurasi` JSONB,
supaya report lama tetap bisa dibuka saat nama kolom berubah.

**Respon:**

```ts
{
  dataset: 'beasiswa',
  /** Meta kolom pivot (nilai unik per dimensi kolom). */
  kolom: [{ field: 'jenjang_pendidikan', label: 'Jenjang Pendidikan', nilai: ['S1', 'S2'] }],
  /** Baris pivot. */
  baris: [
    {
      /** Label tiap dimensi baris (1–2 label). */
      nilai: ['Papua', 'S1'],
      /** Sel per metrik: sel[metrikIndex][kolomIndex] — null = tak ada baris. */
      sel: [[120, 45], [120, 45]],
      /** Agregat tiap metrik pada baris ini (tanpa pemecahan kolom). */
      metrik: [3.62, 165],
    },
  ],
  metrik: [
    { field: 'ipk', label: 'IPK', agregat: 'avg', satuan: 'poin' },
    { field: '_baris', label: 'Jumlah Baris', agregat: 'count', satuan: 'baris' },
  ],
  total: 165,
  basis: 'baris',
  meta: { barisTersaring: 165, barisDatar: 1702, terpotong: false, took: 42 },
}
```

- **Matriks pivot memakai SATU metrik utama** (metrik index 0). Metrik lain
  tampil sebagai kolom angka tambahan per baris (`baris[].metrik`), yaitu
  agregat pada baris itu **tanpa** pemecahan per nilai dimensi kolom. Ini
  menghindari matriks 3-dimensi yang ambigu dan tetap menjawab "berapa total
  tagihan per provinsi" di samping "IPK rata-rata per provinsi".
- `basis` menyatakan satuan hitungan (jumlah baris `beasiswa` vs peserta unik)
  supaya UI tak pernah menyamakan dua satuan berbeda.
- `sel[i][j] = null` berarti "tak ada baris" — **bukan** 0. (Penting: 0 dan
  "tak ada data" berbeda secara bisnis.)
- `terpotong` true bila baris melebihi `limit` ⇒ UI menampilkan peringatan,
  bukan diam-diam memotong.
- **Label bilingual.** Server mengirim `label` (Indonesia) + `labelEn` (Inggris)
  + `kunci` (kunci i18n, opsional). Client memakai `t(kunci)` bila kunci
  terdaftar di `kamus.ts`; kalau tak, jatuh ke `label`/`labelEn` sesuai bahasa
  aktif. Jadi tak ada ~90 kunci i18n wajib untuk semua field — hanya field
  yang benar-benar perlu penerjemahan khusus (taksonomi, istilah VALUES).

**Keamanan input.** `field` divalidasi terhadap **whitelist registry** — nilai
di luar whitelist ⇒ 422 `VALIDATION_ERROR`. Nama kolom tak pernah
diinterpolasi ke query. `op` hanya dari enum di atas. `value` panjang
dibatasi 255; `in` maksimal 50 item.

### 6.2b Aturan baris aktif per dataset (denominator angka)

Angka report **wajib** memakai denominator yang sama dengan modul asalnya,
supaya KPI report = KPI dashboard (R25: 1.702 baris `beasiswa`).

| Dataset | Filter baris aktif | Sumber (service asal) |
|---|---|---|
| `beasiswa` | `deleted_at IS NULL` | `beasiswa.service.ts:485` |
| `siswa` | `deleted_at IS NULL` | `siswa.service.ts:127` |
| `pembayaran` | `deleted_at IS NULL` | `pembayaran.service.ts:352` |
| `dokumen` | `deleted_at IS NULL` | `dokumen.service.ts:135` |
| `dokumen_upload` | `is_deleted = false` | `dokumen-upload.service.ts:103` |
| `alumni` | `deleted_at IS NULL` | `alumni.service.ts:153` |

CATATAN `pembayaran.aktif_record`: itu **flag bisnis** (record aktif Invoice &
Transkrip), bukan penanda hapus — modul `pembayaran.service.ts` sendiri
memfilter `deleted_at: null` **tanpa** `aktif_record`. Supaya paritas dengan
modul asal, report **tidak** memfilter `aktif_record`; field itu tetap
tersedia sebagai filter opsional (nilai `true`/`false`).

### 6.3 Row-scope per dataset

| Dataset | Mekanisme | Sumber |
|---|---|---|
| `beasiswa`, `pembayaran`, `dokumen`, `dokumen_upload` | `buildRelationScopePredicate(user)` → `siswa: {…}` | `scope.service.ts` (fail-closed) |
| `siswa` | `buildSiswaScopePredicate(user)` → kolom sendiri | `scope.service.ts` |
| `alumni` | `buildAlumniScopePredicate(user)` → `asal_provinsi`/`kab_kota` | `scope.service.ts` |

Semua agregasi **setelah** scope diterapkan ⇒ KPI, tabel pivot, chart, dan
PDF berasal dari himpunan baris yang sama.

### 6.4 Tabel `report_configs` (baru)

`pssp_v2` 28 → **29** tabel.

```
report_configs
  id            bigserial PK
  user_id       bigint NOT NULL   --(users.id)
  nama          varchar(255) NOT NULL
  dataset       varchar(64)  NOT NULL
  konfigurasi   jsonb NOT NULL   -- {dimensi, kolom, metrik, filter, sort, chart, limit}
  dibuat_at     timestamptz NOT NULL DEFAULT now()
  diperbarui_at timestamptz NOT NULL DEFAULT now()
  created_at    timestamptz
  updated_at    timestamptz
  deleted_at    timestamptz        -- soft delete
  @@unique([user_id, nama])  -- nama unik per user (aktif)
```

Ringkasan:
- `konfigurasi` JSONB ⇒ menambah dimensi baru tak butuh migrasi kolom.
- Soft delete (`deleted_at`) — konsistensi dengan modul lain.
- **Tanpa** kolom `shared`/`is_preset` — sesuai keputusan "privat per user".
- Prisma model `ReportConfig` di `server/prisma/schema.prisma`.
  Berkas itu **di-generate** `scripts/generate-schema.mjs` ⇒ model baru
  ditambahkan di generator (pola `Sessions`/`Migrations` yang juga manual),
  lalu `npx prisma generate` + `prisma db push`.
- `server/tests/helpers/db.ts` → `resetDatabase()` wajib menambah
  `prisma.reportConfig.deleteMany()` (kalau tak, baris uji bertahan).
- `server/scripts/setup-test-db.mjs` menyalin tabel otomatis dari DB prod ⇒
  tak perlu perubahan.
- Audit: mutasi report menulis `audit_log` + `app_logs` (kewajiban audit
  PSSP). `table = 'report_configs'`.

**Unik nama = unik pada baris AKTIF saja.** Prisma tak bisa membuat unique
partial index, jadi aturan ditegakkan di service:
- `CREATE UNIQUE INDEX ... ON report_configs (user_id, nama) WHERE deleted_at IS NULL`.
- Konflik nama ⇒ **409** `CONFLICT` (bukan 422 generik) dengan pesan
  "Nama report sudah dipakai".
- Soft-deleted report **tak** memblokir nama yang sama (bisa dibuat ulang).

### 6.5 Controller & service

- `server/src/controllers/reports.controller.ts` — 6 handler.
- `server/src/services/reports.dataset.ts` — registry + DMMF introspection +
  label.
- `server/src/services/reports.query.service.ts` — eksekusi pivot.
- `server/src/services/reports.config.service.ts` — CRUD report_configs.

### 6.6 Skema query (zod)

`server/src/repositories/query.schema.ts` — `reportsQuerySchema` & `reportsConfigSchema`.
Field yang tak dikenal ⇒ 422 (bukan 500).

### 6.7 Ruling aggregator & chart (dari builder check)

**Agregasi yang boleh dipakai per field** — whitelist per metrik, bukan bebas:

| Tipe field | Agregasi yang diizinkan |
|---|---|
| `Int` / `Decimal` (ukuran, nominal, IPK, SKS, ukuran file) | `sum`, `avg`, `min`, `max`, `count` |
| `Int` tahun (`tahun_*`, `estimasi_kelulusan`, `tahun_wisuda`) | `min`, `max`, `avg`, `count` — **`sum` dilarang** (tahun bukan additif) |
| `String` / enum | `count`, `distinct` (jumlah nilai unik) |
| `DateTime` | `min`, `max`, `count` |
| `_baris` (synthetic) | `count` saja |

`distinct` = `COUNT(DISTINCT nilai field)` pada baris, bukan jumlah peserta.
Field yang tak ada di whitelist agregasi ⇒ 422.

**Chart = metrik utama saja.** `konfigurasi` boleh menyimpan banyak metrik, tapi
chart (2D/3D/heatmap) memakai **metrik index 0** — satu nilai per kategori.
Metrik lain tetap tampil sebagai kolom angka di tabel pivot. Ini menjaga
kontrak chart satu nilai per kategori dan menghindari ambiguitas visual.

**Peta hanya untuk provinsi & negara.** Asset yang tersedia:
`web/public/geo/indonesia-provinsi.json` (polygon provinsi),
`web/public/geo/world-50m.json` (polygon negara), `kabupaten-titik.json`
(titik kab/kota). Jadi:
- Choropleth **provinsi** ✔ (choropleth)
- Choropleth **negara** ✔ (choropleth)
- **Kab/kota hanya bubble/scatter** (titik, bukan choropleth) — jangan
  menjanjikan choropleth kab/kota di UI.
- Bila dimensi geografis berisi label yang tak punya pasangan di GeoJSON,
  baris itu **tidak** dipetakan ke peta (tetap tampil di tabel & chart lain).

**PDF pivot: engine existing, tanpa duplikasi.** `laporanPdf.ts` **tidak**
diubah (dipakai R23 & R24 yang sudah terverifikasi; mengubahnya berisiko
regresi). Header pivot bertingkat + subtotal **diratakan** saat disusun
ekspor: baris pivot jadi baris tabel dengan label gabungan
("Papua · S1"), dan subtotal jadi baris tersendiri yang ditandai
(prefix `Σ`). Hasilnya tetap satu tabel biasa ⇒ engine existing pakai
apa adanya. PDF **tetap** PDF 1.4 + WinAnsiEncoding (tanpa dependensi baru).

## 7. Desain — Web

### 7.1 Halaman

Route: `/reports` (App.tsx) + item sidebar:

```ts
{ path: 'reports', label: 'Report Center', icon: 'insert_chart', page: 'home' }
```

`page: 'home'` ⇒ menu otomatis mengikuti gate role dashboard (filterNavItems
menyembunyikan item `page: 'home'` bila role tak punya isi dashboard) ⇒ role
`siswa`/`gubernur`/`kemenlu` tak lihat menu Report Center, dan tak dapat 403
saat mengeklik. **Tidak ada perubahan `ROLE_PAGES`.**

Ikon `insert_chart` — WAJIB diverifikasi lebar glyph di browser (Material Icons
repo = v1.011, 2016; nama modern tak ada ⇒ dirender sebagai teks literal).
Fallback aman: `assessment` / `bar_chart` / `pie_chart`.

### 7.2 Komponen

Folder baru: `web/src/features/reports/`

| Berkas | Isi |
|---|---|
| `reportData.ts` | Tipe payload (cermin server) + helper `kunciFilter` |
| `ReportCenterPage.tsx` | Halaman: daftar "Report Saya" + tombol "Report Baru" |
| `ReportBuilder.tsx` | Panel kiri: pilih dataset → dimensi (baris/kolom) → metrik → filter → jenis chart → nama |
| `ReportViewer.tsx` | Panel kanan: KPI, tabel pivot, chart, tombol ekspor |
| `PivotTable.tsx` | Tabel pivot: header bertingkat, subtotal, total, sticky header |
| `chart/Chart3DBar.tsx` | 3D bar/kolom three.js (R3F) — lazy, WebGL check, fallback 2D |
| `chart/Chart2D.tsx` | recharts: bar / line / area / donut / treemap / funnel |
| `chart/ChartHeatmap.tsx` | Heatmap matriks (dimensi × dimensi) |
| `chart/ChartPeta.tsx` | Choropleth/peta (react-simple-maps) bila dimensi geografis |
| `laporanReport.ts` | Ekspor PDF + CSV bilingual dari payload pivot |
| `reportData.test.ts`, `ReportBuilder.test.tsx`, `laporanReport.test.ts` | Uji |

**3D bar/kolom (three.js).** `Chart3DBar.tsx` memakai `@react-three/fiber`:
- Balok InstancedMesh (satu draw call) per kategori, tinggi = nilai metrik.
- `OrbitControls` dari `@react-three/drei` (rotasi, zoom, pan).
- Hover: raycast → tooltip HTML (label + nilai terformat).
- Sumbu & label kategori memakai `Text` dari drei (font default) — atau
  `Html` dari drei bila teks 3D bermasalah.
- Graceful degradation: `canvas.getContext('webgl')` null ⇒ render
  `Chart2D` (bar) sebagai pengganti (pola yang sudah dipakai `GlobeCanvas`).
- Lazy: `React.lazy` + `Suspense`, dan three.js sudah dipisah chunk
  (`manualChunks` di `vite.config.ts`).
- Hormati `prefers-reduced-motion`: matikan auto-rotate.

**Heatmap.** Matriks 2D (dimensi baris × dimensi kolom) dengan skala warna;
menggunakan `recharts` `ScatterChart` + square cells, atau CSS grid pure
(lebih ringan & aksesibel) ⇒ **CSS grid** dipilih, tooltip native `title`.

**PivotTable.** Header bertingkat (nama dimensi baris, lalu dimensi kolom),
sel angka, baris subtotal per kelompok dimensi baris, baris total, dan
scroll horizontal dengan header sticky. `role="table"` + `aria-sort` untuk
sorting.

### 7.3 Ekspor

- **CSV** — `unduhCsv` (`web/src/lib/unduh.ts`): kepala = header pivot
  bertingkat; baris = baris pivot + subtotal + total. BOM UTF-8.
- **PDF** — `buatPdfLaporan` (`web/src/features/analysis/laporanPdf.ts`):
  kop + KPI + tabel pivot (dipotong 60 baris, ditandai) + grafik
  (bar horizontal) + catatan metodologi + daftar isi bila >1 bagian.
  Label, judul, satuan, nama file **semua** lewat `t()` ⇒ ikut bahasa topbar.
  Angka lewat `Intl.NumberFormat` locale bahasa aktif.
- Skrip spike untuk verifikasi: `server/scripts/spike-laporan-report.mjs`
  (payload API → PDF nyata → PNG → inspeksi visual).

### 7.4 i18n

Kunci baru berawalan `laporan.` (mis. `laporan.judul`, `laporan.builder.*`,
`laporan.pivot.*`, `laporan.chart.*`, `laporan.pdf.*`). **Wajib ada di `id`
dan `en`** — `KunciTerjemah = keyof typeof id` menjadikan `id` sumber
kebenaran; menambah ke `en` saja ⇒ `tsc` gagal.

**Label field dataset tidak perlu ~90 kunci i18n.** Server mengirim
`label` (ID) + `labelEn` (EN) + `kunci` (opsional). Client memakai
`t(kunci)` bila kunci terdaftar, kalau tak jatuh ke `label`/`labelEn`
sesuai bahasa aktif. Kunci i18n **hanya** dipakai untuk:
- nilai taksonomi (dipakai ulang `labelTaksonomi.ts` R25), dan
- field yang label otomatisnya membingungkan (mis. `ipk`, `tunggakan`).

Jadi kunci `laporan.field.*` **opsional**, bukan wajib untuk semua field.

Label field yang perlu terjemahan khusus (siap pakai, override-able):
`provinsi`, `kabkota`, `negara`, `jenjang_pendidikan`, `status_siswa`,
`status_beasiswa`, `status_pembayaran`, `status_transkrip`, `status_invoice`,
`ipk`, `biaya_hidup`, `biaya_pendidikan`, `tunggakan`, `program_beasiswa`,
`asal_daerah`, `kelulusan_tepat_waktu`, `jenjang`, `semester`,
`status_pekerjaan`, `jenjang_kuliah`, `tahun_akademik`, `nama_universitas`.

## 8. Alur pengguna

1. Sidebar → **Report Center**.
2. Tab "Report Saya": daftar report tersimpan (kartu: nama, dataset, chip
   dimensi, tanggal). Tombol "Report Baru".
3. Builder:
   a. Pilih dataset (6 kartu).
   b. Pilih dimensi baris (1–2) & dimensi kolom (0–1) — daftar field dari
      registry, dikelompokkan: geografi / akademik / status / waktu.
   c. Pilih metrik (agregat: count / sum / avg / min / max / distinct count).
   d. Filter (field + op + nilai) — daftar nilai diambil dari
      `GET /api/reports/nilai?dataset=&field=` (dihitung dalam row-scope).
   e. Pilih jenis chart (3D bar default, atau 2D/heatmap/peta). Chart memakai
      metrik utama (index 0).
   f. Nama report → "Simpan".
4. Viewer: KPI (total baris, total metrik), tabel pivot, chart, ekspor
   PDF/CSV.
5. Report tersimpan bisa dibuka lagi, diedit, diduplikasi, dihapus.

## 9. Verifikasi

Urutan (wajib — urutan ini penting):

```bash
cd pssp-nodejs && npm run lint
cd pssp-nodejs && npm run test          # shared → server → web
cd pssp-nodejs && npm run build
cd pssp-nodejs/server && npm run db:seed      # setelah test suite
cd pssp-nodejs/server && BASE_URL=http://127.0.0.1:4010 npm run e2e
cd pssp-nodejs/server && npm run verify:seed
cd pssp-nodejs/web && npm run dev      # :5273
cd pssp-nodejs/server && WEB_URL=http://localhost:5273 node scripts/visual-parity.mjs
```

Gerbang tambahan R26:
- Tabel `pssp_v2` = **29** (e2e assertion diperbarui).
- `verify-scope-analytics.mjs` tetap lulus ⇒ `ROLE_PAGES` identik fixture.
- Uji row-scope report: user `provinsi` ⇒ agregat report hanya baris
  wilayahnya; user `kabkota` ⇒ tak boleh melihat provinsi lain; role
  `siswa` ⇒ 0 baris.
- Uji engine pivot: dimensi × metrik menghasilkan sel yang benar; `null`
  ≠ 0; filter AND; `terpotong` benar.
- Uji CRUD report: privat (user lain tak bisa baca/ubah/hapus), soft delete.
- Uji ekspor: PDF & CSV dari payload yang sama ⇒ angka identik dengan layar;
  **tanpa raw key** i18n di PDF (ID & EN).
- Verifikasi browser: buka `/reports` (admin, ID & EN), builder → pilih
  dataset → dimensi → metrik → chart 3D (rotasi + hover) → simpan → buka lagi
  → ekspor PDF ⇒ periksa PNG.
- `Page.bringToFront` sebelum mengukur DOM (transisi CSS ter-pause saat tab
  tak terlihat).

## 10. Jebakan yang sudah diidentifikasi (baca sebelum implementasi)

- **`display: block` pada span `.material-icons` mematikan ligature** — ikon jadi
  kotak kosong berisi kata. Bungkus dengan Box flex; biarkan `display`
  bawaan stylesheet.
- **Ikon Material repo = v1.011 (2016)** — `insert_chart` bisa tak ada.
  Verifikasi lewat **pengukuran lebar glyph di browser** (glyph = 1em), bukan
  parse binary font.
- **`slotProps.paper` + `PaperProps` bersamaan** ⇒ `onSubmit` form tak
  terpasang. Bungkus isi dialog dengan `<Box component="form" onSubmit>`.
- **RHF `handleSubmit` mengembalikan boolean sinkron** — `await handleSubmit(cb)`
  tak menjalankan callback. Pakai `trigger()` + `getValues()`.
- **Dialog MUI wajib di level modul**, bukan di render body induk (re-mount
  mereset transisi).
- **`main` shell wajib `minWidth: 0`** ⇒ tabel pivot lebar tak memaksa scroll
  horizontal di HP.
- **MUI v7 membuang prop Grid legacy (`item`/`xs`/`md`) diam-diam** — pakai
  `size={{ xs, md }}`.
- **`Buffer.toString('latin-1')` gagal di `tsc`** — pakai `'binary'`.
- **Kolom `Decimal`** harus dikonversi ke number sebelum masuk JSON
  (`server/src/lib/decimal.ts`).
- **Snapshot vs relasi** — dimensi geografis untuk `beasiswa`/`pembayaran`
  WAJIB dari relasi `siswa`; kolom snapshot bisa basi (paritas R11).
- **`0` vs `null`** — sel pivot tanpa baris = `null`; angka nol tetap `0`.
- **Prisma field name ≠ nama kolom DB** — `where`/`orderBy` memakai nama field
  Prisma (`Tahun_Akademik` adalah nama KOLOM DB; nama field Prisma = `tahun_akademik`).
- **`equals` string tak cocok kolom INTEGER** — `tahun_akademik` dikonversi
  ke number sebelum query.
- **Prefix "Provinsi " memecah satu provinsi jadi dua** — normalisasi label
  agregat memakai `normalisasiProvinsi` (`packages/shared/src/wilayah.ts`).
- **Test suite server menghapus seluruh isi `pssp_v2`** ⇒ `npm run db:seed`
  selalu setelah test suite (hook `posttest` sudah ada).
- **Harness paritas visual me-rewrite PNG baseline** — restore sebelum commit.

## 11. Yang tersisa untuk builder

**Tidak ada.** Builder check dijalankan (subagent fresh, 19 API call) — 10
pertanyaan raising, **semua sudah ditutup di spec ini** (§6.2b, §6.7, §7.4,
§8). Ringkasan closure-nya ada di §13. Tidak ada pertanyaan yang perlu
dijawab pemilik data.

## 12. Lampiran — Skema endpoint

```
GET    /api/reports/datasets
GET    /api/reports/nilai?dataset=&field=
GET    /api/reports
POST   /api/reports
POST   /api/reports/query
PATCH  /api/reports/:id
DELETE /api/reports/:id
```

## 13. Closure builder check (10 pertanyaan → 10 ruling)

| # | Pertanyaan | Ruling | Lokasi |
|---|---|---|---|
| 1 | Bentuk sel pivot multi-metrik / multi-dimensi | Matriks pivot = SATU metrik utama; metrik lain = kolom angka per baris (`baris[].metrik`) | §6.2 |
| 2 | Kontrak label bilingual | Server kirim `label` + `labelEn` + `kunci` opsional; client jatuh ke label sesuai bahasa | §6.2, §7.4 |
| 3 | Registry otomatis vs whitelist | 3 lapis: deteksi otomatis (DMMF) + klasifikasi heuristik + eksposur via exclusion/daftar manual | §6.1 |
| 4 | Baris soft-deleted per dataset | Tabel filter per dataset; `pembayaran.aktif_record` **tidak** difilter (paritas modul asal) | §6.2b |
| 5 | Nama field: Prisma vs kolom DB | **Nama field Prisma** seragam di API & JSONB tersimpan | §6.2 |
| 6 | Endpoint nilai filter dropdown | Endpoint baru `GET /api/reports/nilai` — dalam row-scope, batas 200 nilai | §6.2 |
| 7 | Unik `(user_id, nama)` + soft delete | Unique partial index pada baris AKTIF; konflik ⇒ 409; soft-deleted tak memblokir | §6.4 |
| 8 | PDF pivot: perluas engine atau baru | `laporanPdf.ts` **tak diubah**; pivot diratakan (label gabungan + baris subtotal `Σ`) | §6.7 |
| 9 | Chart & peta | Chart = metrik utama; peta choropleth hanya provinsi & negara (kab/kota = bubble) | §6.7 |
| 10 | Whitelist agregasi per tipe field | Tabel whitelist agregasi per tipe; `sum` dilarang pada field tahun | §6.7 |
