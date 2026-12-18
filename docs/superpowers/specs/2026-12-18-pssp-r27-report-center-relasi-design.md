# R27 — Report Center Dinamis: Engine Relasi Multi-Tabel

Spec: `docs/superpowers/specs/2026-12-18-pssp-r27-report-center-relasi-design.md`
Ledger: `.superpowers/sdd/2026-12-18-pssp-nodejs-r27-report-center-relasi/progress.md`
Status: disetujui (pemilik data memilih: engine relasi dulu, R28 visual 4D waktu)

## 1. Intent & why

R26 (Report Center) memakai **satu tabel per dataset**: dimensi & metrik
hanya boleh dari tabel itu sendiri, plus dua kolom snapshot yang sudah
dimodgali ke relasi `siswa` (`provinsi`, `kabkota`, `jkelamin`). Akibatnya
pengguna tak bisa, misalnya, menghitung "total invoice per provinsi" atau
"jumlah berkas per tipe dokumen" tanpa pivoting ke dataset lain secara
manual — dan pivot ke dataset lain memecah baris (satu peserta punya banyak
baris `pembayaran`).

R27 membuat engine query **relasional**: satu report boleh memakai
dimensi dari tabel yang terhubung FK, dan metrik yang diagregasi dari
tabel anak (one-to-many). Goal: "Report Center" jadi mesin laporan yang
membaca graf relasi Postgres/legacy, bukan menu pivot per tabel.

## 2. Goal / non-goal / anti-goal

**Goal**
- G1. Dimensi boleh dari tabel **naik** (many-to-one): `siswa.provinsi`,
  `users.roles`, `dokumen_tipe.nama_tipe` (lewat anak).
- G2. Metrik boleh dari tabel **anak** (one-to-many) dengan agregasi per
  baris sumber: `pembayaran.total_invoice` (sum), `dokumen_upload.file_size`
  (sum), `dokumen_upload` (count).
- G3. **Join by name** ke tabel katalog: `beasiswa.universitas` ≡
  `universitas.nama_universitas` → dimensi `katalog.status_universitas`,
  `katalog.negara`. Junction: `beasiswa.jurusan` ≡ `jurusan.jurusan`.
- G4. Cakupan dataset bertambah: `indeks_akademik`, `universitas`, `jurusan`,
  `m_provinsi`, `m_kabkota`, `users`, `dokumen_tipe`.
- G5. Kontrak lama R26 tak pecah: report lama yang tersimpan tetap jalan
  (alamat field tanpa titik = field native dataset).

**Non-goal**
- N1. Tak ada drill-through detail baris (dipilih pemilik: tak perlu).
- N2. Tak ada join many-to-many.
- N3. Tak ada query SQL bebas / raw SQL dari user.
- N4. R28 (visual 4D waktu) di luar scope round ini.

**Anti-goal**
- A1. Tak boleh ada jalur yang bisa melewati row-scope ⇒ setiap join yang
  menyentuh `siswa`/`users` wajib tetap fail-closed.
- A2. Tak boleh ada metrik yang "dihitung ulang" di client.

## 3. Model data: alamat field

Field yang boleh dipilihbernama **alamat** berformat `<jalur>.<field>`:

| Bentuk | Arti |
|---|---|
| `ipk` | field native tabel sumber |
| `siswa.provinsi` | field tabel **naik** (many-to-one) dari sumber |
| `siswa.users.roles` | naik 2 hop (chain) |
| `pembayaran.total_invoice` | field tabel **anak** (one-to-many) ⇒ jadi METRIK saja |
| `katalog.status_universitas` | join by name ke tabel katalog |
| `anak_tipe.nama_tipe` | join by name ke tabel katalog anak |

Ruling:
- **Dimensi** hanya boleh alamat native / naik / join-by-name.
  Dimensi dari tabel anak DILARANG (mengubah grain baris pivot dan
  menggandakan metrik sumber).
- **Metrik** boleh alamat native / naik / anak / join-by-name.
- Metrik dari tabel anak diagregasi **pada level baris anak**, lalu
  digabung ke grup baris sumber (bukan avg-of-avg): `sum` menjumlahkan
  seluruh nilai anak di grup, `avg` = rata-rata seluruh nilai anak,
  `count` = jumlah baris anak, `min`/`max` = ekstrem seluruh nilai anak.
- `sum` untuk field tahun tetap DILARANG (paritas R26).

## 4. Registry relasi

Satu registry per tabel sumber: `RELASI_REGISTRY` di
`server/src/services/reports.relasi.ts`.

| Tabel sumber | Join | Jenis | Kunci |
|---|---|---|---|
| `beasiswa` | `siswa` | naik (FK `siswa_id`) | `siswa` |
| `beasiswa` | `siswa.users` | naik 2 hop | `siswa.users` |
| `beasiswa` | `pembayaran` | anak (FK `siswa_id`) | `pembayaran` |
| `beasiswa` | `dokumen` | anak | `dokumen` |
| `beasiswa` | `dokumen_upload` | anak | `dokumen_upload` |
| `beasiswa` | `indeks_akademik` | anak | `indeks_akademik` |
| `beasiswa` | `dokumen_upload.dokumen_tipe` | anak→naik | `anak_tipe` |
| `beasiswa` | `universitas` | join nama (`universitas` = `nama_universitas`) | `katalog` |
| `beasiswa` | `jurusan` | join nama (`jurusan` = `jurusan`) | `katalog_jurusan` |
| `siswa` | `users` | naik (FK `user_id`) | `users` |
| `siswa` | `beasiswa`, `pembayaran`, `dokumen`, `dokumen_upload`, `indeks_akademik` | anak | sama seperti di atas |
| `pembayaran` | `siswa` | naik | `siswa` |
| `dokumen` / `dokumen_upload` / `indeks_akademik` | `siswa` | naik | `siswa` |
| `alumni` | — | — | (tak ada relasi ke `siswa`) |

Tabel master (`m_provinsi`, `m_kabkota`, `dokumen_tipe`, `m_semester`,
`m_tahun_akademik`) = data referensi non-pribadi ⇒ **semua role login
boleh**, tanpa row-scope wilayah.

`users` punya kolom `provinsi`/`kabkota` sendiri ⇒ scope seperti `alumni`
(fail-closed, kolom sendiri).

## 5. Row-scope (WAJIB fail-closed)

- Sumber berelasi `siswa` (`beasiswa`, `pembayaran`, `dokumen`,
  `dokumen_upload`, `indeks_akademik`) ⇒ `buildRelationScopePredicate`.
- `siswa` ⇒ `buildSiswaScopePredicate`.
- `alumni`, `users` ⇒ scope kolom sendiri (fail-closed).
- `universitas`, `jurusan` ⇒ tabel katalog **tanpa kolom wilayah** ⇒
  semua role login boleh (data referensi non-pribadi; parity dengan
  `akademik.service.ts` yang tak memakai row-scope).
- Join anak tak pernah bisa menambah baris di luar scope: baris anak
  diambil **hanya** dari baris sumber yang sudah lolos scope.

## 6. Implementasi server

### 6.1 `reports.relasi.ts` (baru)
- `RELASI_REGISTRY: RelasiSource[]` — tabel sumber → daftar join.
- `parseAlamat(alamat): { jalur, field }`.
- `cariJoin(sumber, jalur)`.
- `labelJoin()` — label bilingual join ("Pembayaran (relasi)", "Katalog
  Universitas").

### 6.2 `reports.dataset.ts` (diubah)
- Tiap entri registry menambah `sumber: string` (nama tabel sumber) dan
  `sumberLabel`.
- Alamat field pada skema API berubah dari `field` jadi `alamat`
  (tetap `field` untuk kompatibilitas? TIDAK — breaking tapi version bump
  internal; report lama disimpan sebagai konfigurasi JSONB ⇒ decoder
  harus menerima alamat lama tanpa titik = native ⇒ tetap kompatibel).
- Tambah 7 dataset baru (lihat G4) + dimensi/metrik whitelist-nya.
- Exclusion PII diperluas untuk `users` (password, email, phone, token).

### 6.3 `reports.query.service.ts` (diubah)
- Resolusi alamat → (jalur, field) + validasi: dimensi tak boleh jalur
  anak; metrik boleh.
- Build `select` Prisma dinamis: field native + nested `include` untuk
  jalur yang dipakai (naik & anak). `include` anak diambil per baris
  sumber; agregasi metrik anak iterasi array anak.
- Join by name: tabel katalog kecil (≤1.200 baris) di-fetch sekali per
  request, dipetakan `Map` teks lowercase → baris; label wilayah
  dinormalisasi (trim + lowercase + collapse spasi).
- Grouping: kunci = gabungan nilai dimensi (2 dimensi baris, maks 1 kolom
  seperti R26). Metrik dihitung per grup dengan aturan §3.
- Sel kosong = `null` (bukan 0), sama seperti R26.

### 6.4 Endpoint
Tidak ada endpoint baru. Kontrak `POST /api/reports/query` tetap sama;
yang berubah isi `dimensi`/`metrik` (alamat) & `GET /api/reports/datasets`
(skema memakai alamat + label sumber).

## 7. Implementasi web

- `reportData.ts`: `FieldReport.alamat` (string) menggantikan `field`
  sebagai identitas; `field` tetap untuk label lookup.
- `PanelBuilder.tsx`: pilihan dimensi/metrik dikelompokkan per sumber
  (group label + Chip sumber), badge "relasi" untuk jalur non-native.
- `TabelPivot.tsx`, `reportExport.ts`: tak berubah (pakai `nilai[]`).
- `ReportCenterPage.tsx`: ganti `dimensi`/`metrik` state ke alamat.
- i18n: ±40 kunci `laporan.relasi.*` (id + en) — WAJIB ada di `id` DAN
  `en` (lihat jebakan `KunciTerjemah`).

## 8. Verifikasi (WAJIB)

- Server: `npm run lint`, `npm run test` (target ≥ 428+), `npm run build`.
- Web: `npm run lint`, `npm run test` (target ≥ 546+), `npm run build`.
- `npm run db:seed` → `npm run e2e` (21/21) → `npm run verify:seed`.
- `visual-parity.mjs` ⇒ "Tidak ada deviasi visual".
- Uji baru (`server/tests/integration/reports-relasi.test.ts`):
  1. Metrik anak: `pembayaran.total_invoice` sum per provinsi benar.
  2. Metrik anak `count` = jumlah baris anak.
  3. Dimensi anak DITOLAK (422).
  4. Dimensi naik dari `siswa` tetap benar (paritas R11: snapshot diabaikan).
  5. Join by name: `katalog.negara` terisi untuk baris yang punya pasangan.
  6. Row-scope: role provinsi tak melihat baris luar wilayah walau lewat
     metrik anak; role siswa ⇒ 0 baris.
  7. Alamat tak dikenal ⇒ 422.
  8. `sum` pada field tahun ⇒ 422.
- Browser (admin, ID & EN): pivot lintas tabel, tak ada raw key.

## 9. Jebakan yang sudah diketahui

- **`sum` field tahun DILARANG** (paritas R26).
- **Sel kosong = `null`**, bukan 0.
- **`avg` pada tabel anak = rata-rata seluruh nilai anak**, bukan
  rata-rata dari rata-rata per sumber.
- **Join by name itu fuzzy-by-case**, bukan FK ⇒ baris tanpa pasangan
  menghasilkan nilai kosong (bukan error).
- **Nama field = nama field Prisma** (snake_case), bukan nama kolom DB
  (`@map`).
- **`KunciTerjemah = keyof typeof id`** ⇒ kunci i18n baru wajib ada di
  `id` DAN `en` atau `tsc` gagal.
- **Karakter di luar WinAnsiEncoding = "?" di PDF** ⇒ jangan pakai "Σ".
- **`core.autocrlf=true`** ⇒ normalisasi `\r\n` di test schema.
