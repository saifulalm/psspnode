# R27 — Report Center Dinamis (Engine Relasi Multi-Tabel) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Report Center membaca graf relasi tabel — dimensi dari tabel naik, metrik dari tabel anak, dan atribut dari tabel katalog (join by name).

**Architecture:** Satu registry sumber + parser alamat `<jalur>.<field>` berbasis DMMF Prisma. Query service membangun `select` Prisma dinamis (nested include untuk parent & child), menghitung agregasi per-baris-sumber lalu menggabungkannya per grup pivot. Row-scope tetap fail-closed di service layer.

**Tech Stack:** Node 18+, Express 5, Prisma 6, PostgreSQL, React 19, Vite, MUI 7, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-18-pssp-r27-report-center-relasi-design.md`

## Global Constraints

- Bahasa Indonesia untuk semua komentar & penjelasan logika bisnis.
- Row-scope WAJIB di service layer, fail-closed (role di luar CASE legacy ⇒ 0 baris).
- Nama field = nama field Prisma (snake_case), bukan nama kolom DB (`@map`).
- `sum` untuk field tahun DILARANG.
- Sel tanpa baris = `null`, bukan 0.
- `avg` pada relasi anak = rata-rata SELURUH nilai anak di grup (bukan avg-of-avg).
- Tak ada dependensi baru.
- i18n: kunci baru wajib ada di `id` DAN `en` (`KunciTerjemah = keyof typeof id`).
- Komentar & kode dalam Bahasa Indonesia; komentar kode berbahasa Indonesia.

## Review Focus

- Metrik anak `sum` pada grup berisi 2 sumber: hasil = Σ seluruh baris anak (bukan jumlah grup) —测试: 2 sumber × 2 pembayaran = 4.
- `avg` pada relasi anak: bobot = jumlah nilai anak, bukan jumlah sumber — sumber A 1 nilai 10, sumber B 3 nilai 0 ⇒ avg = 2.5 bukan 5.
- `count` pada relasi anak = jumlah baris anak; `count` pada field native = jumlah baris dengan nilai non-null.
- Dimensi dari tabel anak DITOLAK (422) — kalau diizinkan, metrik sumber jadi terduplikasi.
- Baris anak tanpa pasangan katalog ⇒ label kosong, BUKAN error dan BUKAN "0".
- Row-scope: role `provinsi` tak melihat baris luar wilayah walau metrik-nya dari tabel anak.
- Metrik `_baris` pada relasi anak (`pembayaran._baris`) = jumlah baris anak.

---

### Task 1: Registry relasi + parser alamat

**Files:**
- Create: `server/src/services/reports.relasi.ts`
- Test: `server/tests/unit/reports-relasi.test.ts`

**Interfaces:**
- Produces:
  - `export type JenisSisi = 'naik' | 'anak';`
  - `export interface KatalogRelasi { prefix: string; model: string; sumberField: string; label: string; labelEn: string; }`
  - `export interface SumberRelasi { kunci: string; model: string; label: string; labelEn: string; katalog: KatalogRelasi[]; }`
  - `export const SUMBER_RELASI: SumberRelasi[]`
  - `export function parseAlamat(alamat: string): { jalur: string[]; field: string }`
  - `export function sumberRelasi(kunci: string): SumberRelasi | undefined`

- [ ] **Step 1: Tulis test gagal** — `parseAlamat('siswa.provinsi')` ⇒ `{ jalur: ['siswa'], field: 'provinsi' }`; `parseAlamat('ipk')` ⇒ `{ jalur: [], field: 'ipk' }`; `parseAlamat('a.b.c.d')` ⇒ error (maks 3 level); `sumberRelasi('beasiswa').katalog` berisi prefix `katalog` & `katalog_jurusan`.
- [ ] **Step 2: Jalankan test, pastikan gagal** (`npx vitest run tests/unit/reports-relasi.test.ts`).
- [ ] **Step 3: Implementasikan `reports.relasi.ts`** sesuai interface di atas. `SUMBER_RELASI` berisi 13 sumber: `beasiswa`, `siswa`, `pembayaran`, `dokumen`, `dokumen_upload`, `indeks_akademik`, `alumni`, `universitas`, `jurusan`, `users`, `m_provinsi`, `m_kabkota`, `dokumen_tipe`. Katalog: `beasiswa` ⇒ `katalog`→`Universitas` (sumberField `universitas`), `katalog_jurusan`→`Jurusan` (sumberField `jurusan`).
- [ ] **Step 4: Jalankan test, pastikan lulus.**
- [ ] **Step 5: Commit** `feat(server): registry relasi & parser alamat report`.

### Task 2: Skema dataset berbasis alamat

**Files:**
- Modify: `server/src/services/reports.dataset.ts`
- Test: `server/tests/unit/reports-relasi.test.ts` (tambahan)

**Interfaces:**
- Consumes: `SUMBER_RELASI`, `parseAlamat` (Task 1).
- Produces: `FieldReport` gains `alamat: string`, `sumber: string`, `sumberLabel: string`, `sumberLabelEn: string`, `sisi: 'native' | 'naik' | 'anak' | 'katalog'`. `daftarField(dataset)` mengembalikan field native + field dari jalur relasi yang diizinkan.

- [ ] **Step 1: Tulis test gagal** — skema `beasiswa` memuat alamat `siswa.provinsi`, `pembayaran.total_invoice` (sisi `anak`), `katalog.status_universitas` (sisi `katalog`), `ipk` (sisi `native`); `users` TIDAK memuat `password`/`email`/`phone`.
- [ ] **Step 2: Jalankan test, pastikan gagal.**
- [ ] **Step 3: Implementasikan** — tambah 7 dataset baru ke `DATASET_REGISTRY` (`indeks_akademik`, `universitas`, `jurusan`, `m_provinsi`, `m_kabkota`, `users`, `dokumen_tipe`) + dimensi/metrik whitelist-nya; perluas `exclusion` PII `users` (`password`, `email`, `phone`, `login_session_key`, `password_reset_key`); `universitas`/`jurusan`/`m_*`/`dokumen_tipe` = data referensi (semua role), `users` = scope kolom sendiri.
- [ ] **Step 4: Jalankan test, pastikan lulus.**
- [ ] **Step 5: Commit** `feat(server): registry dataset baru + skema berbasis alamat`.

### Task 3: Query service — resolusi alamat & agregasi relasi

**Files:**
- Modify: `server/src/services/reports.query.service.ts`
- Test: `server/tests/integration/reports-relasi.test.ts` (baru)

**Interfaces:**
- Consumes: Task 1 & 2.
- Produces: `jalankanPivot(params, user)` menerima `dimensi: string[]` & `metrik: { field: string; agregat }[]` berisi **alamat**. Payload `HasilPivot` tak berubah bentuknya.

- [ ] **Step 1: Tulis test gagal** (`server/tests/integration/reports-relasi.test.ts`): (a) metrik anak `pembayaran.total_invoice` sum per provinsi benar; (b) `pembayaran._baris` count = jumlah baris anak; (c) dimensi anak ⇒ 422; (d) dimensi `siswa.provinsi` mengabaikan snapshot basi; (e) `katalog.negara` terisi untuk baris berpasangan; (f) role provinsi tak melihat baris luar wilayah; (g) alamat ngawur ⇒ 422; (h) `sum` field tahun ⇒ 422.
- [ ] **Step 2: Jalankan test, pastikan gagal.**
- [ ] **Step 3: Implementasikan resolusi** — `resolusiAlamat(dataset, alamat, peran)` memakai DMMF: `naik` = relasi dengan `relationFromFields` non-kosong di model saat ini; `anak` = relasi dengan `relationFromFields` kosong. Dimensi: semua langkah `naik`. Metrik: `naik*` → `anak?` → `naik?` (maks 1 `anak`, maks 1 `naik` setelah `anak`). Field `_baris` pada jalur anak = hitung baris anak.
- [ ] **Step 4: Implementasikan build select** — `select` native + nested untuk jalur terpakai. Jalur `anak` di-fetch via `include` Prisma; agregasi metrik anak iterasi array anak. Katalog: fetch tabel katalog sekali per request, `Map` kunci lowercase → baris.
- [ ] **Step 5: Implementasikan agregasi gabungan** — per baris sumber hitung `{ sum, cnt, min, max }`; gabung per grup: `sum`=Σsum, `count`=Σcnt, `avg`=Σsum/Σcnt (null bila cnt=0), `min`=min, `max`=max. `_baris` native = 1 per baris sumber; `_baris` anak = jumlah baris anak.
- [ ] **Step 6: Jalankan test, pastikan lulus.**
- [ ] **Step 7: Commit** `feat(server): engine pivot relasional (dimensi naik & metrik anak)`.

### Task 4: Validasi zod alamat

**Files:**
- Modify: `server/src/repositories/query.schema.ts`

- [ ] **Step 1: Ubah skema** `dimensi` & `metrik.field` jadi alamat: pola `^[a-zA-Z0-9_]+(\.[a-zA-Z0-9_]+){0,3}$`, maks 3 tingkat; `metrik.field` wajib pola sama (alamat `_baris` tetap sah).
- [ ] **Step 2: Jalankan `npx vitest run tests/integration/reports.test.ts tests/integration/query-validation.test.ts` ⇒ lulus.**
- [ ] **Step 3: Commit** `feat(server): validasi alamat field report`.

### Task 5: Web — builder berbasis alamat

**Files:**
- Modify: `web/src/features/reports/reportData.ts`, `web/src/features/reports/PanelBuilder.tsx`, `web/src/features/reports/ReportCenterPage.tsx`
- Test: `web/src/features/reports/reportData.test.ts` (tambahan)

**Interfaces:**
- Consumes: skema API baru (`alamat`, `sumber`, `sumberLabel`).
- Produces: `FieldReport` di web gaining `alamat`, `sumber`, `sumberLabel`, `sumberLabelEn`, `sisi`.

- [ ] **Step 1: Tulis test gagal** — `labelField` memakai `alamat` sebagai identitas; `operatorTersedia` tak berubah.
- [ ] **Step 2: Jalankan test, pastikan gagal.**
- [ ] **Step 3: Implementasikan** `reportData.ts` (tipe + helper `alamatField`), `PanelBuilder.tsx` (kelompokkan Select dimensi & metrik per `sumber`, tampilkan `sumberLabel` + badge sisi `anak`/`katalog`), `ReportCenterPage.tsx` (state memakai `alamat`; lookup label dari `skemaAktif.dimensi.find(f => f.alamat === ...)`).
- [ ] **Step 4: Jalankan `npx vitest run src/features/reports` ⇒ lulus.**
- [ ] **Step 5: Commit** `feat(web): builder report berbasis alamat relasi`.

### Task 6: i18n bilingual

**Files:**
- Modify: `web/src/i18n/kamus.ts`

- [ ] **Step 1: Tambah kunci** `laporan.relasi.*` (label sisi: native/naik/anak/katalog, badge "relasi", sumber tabel) di `id` DAN `en`. Count ±14 kunci.
- [ ] **Step 2: `cd web && npm run build` ⇒ `tsc` LOLOS (gerbang penagih kunci yang hilang).**
- [ ] **Step 3: Commit** `feat(web): i18n relasi report (id + en)`.

### Task 7: Verifikasi penuh

- [ ] **Step 1:** `cd pssp-nodejs && npm run lint` ⇒ 0 error.
- [ ] **Step 2:** `cd pssp-nodejs && npm run test` ⇒ semua hijau (shared/server/web). Jalankan sebagai background bila > 600 detik.
- [ ] **Step 3:** `cd pssp-nodejs && npm run build` ⇒ LOLOS.
- [ ] **Step 4:** `cd server && npm run db:seed` ⇒ OK (test suite mengosongkan DB).
- [ ] **Step 5:** `cd server && BASE_URL=http://127.0.0.1:4010 npm run e2e` ⇒ 21/21.
- [ ] **Step 6:** `cd server && npm run verify:seed` ⇒ LOLOS.
- [ ] **Step 7:** `cd server && WEB_URL=http://localhost:5273 node scripts/visual-parity.mjs` ⇒ "Tidak ada deviasi visual".
- [ ] **Step 8:** Browser (admin, ID & EN): pivot lintas tabel (metrik `pembayaran.total_invoice` per `siswa.provinsi`), tak ada raw key i18n, 0 error console.
- [ ] **Step 9:** Tulis ledger `.superpowers/sdd/2026-12-18-pssp-nodejs-r27-report-center-relasi/progress.md` + `git add -f`.
- [ ] **Step 10:** Commit `feat(pssp-nodejs): R27 Report Center relasional (dimensi naik, metrik anak, katalog)`.
