# Ledger — Modul Alumni (R20)

Tugas: membangun modul **Alumni** (read-only) — satu-satunya menu legacy
(`Menu::$navbartopright`) yang belum punya backend/UI di aplikasi Node.

Tanggal: 2026-12-13
Status: **selesai — terverifikasi (lint, 462 test, build, e2e 21/21, seed, UI browser)**

Spec: `docs/superpowers/specs/2026-12-13-pssp-modul-alumni-design.md`

---

## R1 — Putusan yang diambil di sesi ini

### R1.1 — Row-scope alumni: fail-closed (deviasi sadar dari legacy)

`AlumniController` legacy **tidak punya row-scope sama sekali** — setiap role
yang punya aksi `list` melihat SELURUH baris, meski tabel `alumni` punya kolom
`AsalProvinsi` & `KabKota`. Modul lain (`siswa`, `beasiswa`, `dokumen`,
`pembayaran`) sudah fail-closed (CASE legacy tanpa ELSE → NULL → 0 baris).

**Ruling:** alumni ikut fail-closed. Tabelnya memuat data pribadi (alamat
domisili, perusahaan, jabatan, profil sosial) yang tak boleh bocor lintas
wilayah.

| Role | Perilaku |
|---|---|
| `administrator`, `kemendagri` | semua baris |
| `provinsi` | `asal_provinsi` = `users.provinsi` |
| `kabkota` | `kab_kota` = `users.kabkota` |
| `gubernur`, `kemenlu`, `siswa` | **0 baris** |

Wilayah kosong pada `users` → 0 baris (bukan HTTP 500).

Fungsi baru: `buildAlumniScopePredicate()` di
`server/src/services/scope.service.ts`. **WAJIB** tidak memakai
`buildRelationScopePredicate()` (itu JOIN lewat relasi `siswa`) maupun
`buildSiswaScopePredicate()` (itu kolom tabel `siswa`) — tabel `alumni`
berdiri sendiri, tanpa relasi ke `siswa`.

### R1.2 — Cakupan R20 = READ-ONLY

Hanya `GET /api/alumni`, `GET /api/alumni/ringkasan`, `GET /api/alumni/:id`.
Endpoint tulis (POST/PATCH/DELETE) & unggah `PhotoUpload` ditunda ke R21.

**Alasan:** ACL legacy memberi `add`/`edit`/`delete` pada administrator,
tetapi tabel `alumni` kosong di semua database (`pssp`, `pssp_render`,
`pssp_v2`) dan belum pernah dipakai — tidak ada bukti field mana yang
benar-benar dipakai operasional. Membaca dulu lebih aman daripada menulis
data yang bentuknya belum mapan.

### R1.3 — Menu di navbar kanan

`NAV_TOP_RIGHT` di `packages/shared/src/nav.ts` sengaja kosong selama ini
dengan komentar "menu legacy Alumni belum punya halaman". R20 mengisinya
satu entri: `{ path: 'alumni', label: 'Alumni', icon: 'people', page: 'alumni' }`
— persis `Menu::$navbartopright` legacy (`helpers/Menu.php:87-92`).

`AppShell` sudah merender `NAV_TOP_RIGHT` di navbar kanan
(`web/src/layouts/AppShell.tsx:323`) — tidak ada perubahan shell yang perlu.

---

## R2 — Temuan lapangan (legacy + database)

1. **View `v_alumni` tidak ada di MySQL** (`ERROR 1146` di `pssp`,
   `pssp_parity`, `pssp_render`). `V_alumniController` legacy = dead code.
2. **Tabel `alumni` kosong** di semua DB — modul belum pernah dipakai.
3. **Tidak ada relasi `alumni` ↔ `siswa`** — satu-satunya kunci penghubung
   ke identitas orang adalah `email`.
4. **Legacy search mencakup 28 kolom** (`AlumniController::index`).
5. **Filter side legacy (facet)**: `Status_Pekerjaan`, `AsalProvinsi`,
   `NamaProgramBeasiswa` — masing-masing dengan penghitung jumlah
   (`SharedController::alumniStatus_Pekerjaan_list` dkk).
6. **Kolom tahun bertipe `YEAR` di MySQL** → di PostgreSQL menjadi
   `INTEGER` (sudah `Int?` di skema Prisma).
7. `alumni.Email` punya index UNIQUE (paritas legacy).

---

## R3 — Kontrak API (R20)

| Method | Path | Permission | Keterangan |
|---|---|---|---|
| GET | `/api/alumni` | `alumni:list` | list + search + filter + pagination |
| GET | `/api/alumni/ringkasan` | `alumni:list` | facet + KPI (dihitung DALAM row-scope) |
| GET | `/api/alumni/:id` | `alumni:view` | rincian satu baris |

Query `GET /api/alumni`: `search`, `page`, `limit`, `orderby`, `ordertype`,
`status_pekerjaan`, `asal_provinsi`, `nama_program_beasiswa`, `tahun_wisuda`.

Bentuk respons: `{ data: [...], meta: { total, page, limit, pages } }`,
kolom **snake_case**.

---

## R4 — Jebakan yang ditangani (baca sebelum modul berikutnya)

- **`tahun_wisuda` INTEGER** — query string selalu mengirim string; `equals`
  dengan string tak cocok dengan kolom int. Filter lewat `exactFilters`
  (bukan `filters`), dan skemanya `z.coerce.number().int()` → param tak
  valid jadi **422**, bukan 500.
- **`jenis_kelamin` itu ENUM** — `contains` tak didukung Prisma untuk enum.
  Dicocokkan lewat `enumSearchColumns` (daftar `JENIS_KELAMIN`).
- **Kolom tahun `Int?` juga tak bisa `contains`** → `intSearchColumns`
  (tahun_mulai/tahun_akhir/tahun_wisuda) dicocokkan secara numerik.
- **`tanggal_lahir` DateTime** → `contains` tak didukung; pakai
  `dateSearchColumns` (rentang satu hari).
- **`id` BIGINT** → `numericSearchColumns` + `toSafeBigInt` (nilai di luar
  rentang int8|Prisma balas 500).
- **Sorting pakai allowlist** (`ALUMNI_ORDER_COLUMNS`) — kolom di luar
  daftar diabaikan oleh query builder, tak pernah diteruskan ke Prisma.
- **Facet WAJIB dihitung dalam row-scope** — kalau global, role provinsi
  bisa melihat daftar provinsi lain lewat penghitung facet.
- **PRISMA `equals` + `mode: 'insensitive'`** — MySQL lama memakai collation
  `utf8_general_ci` (case-insensitive); filter `?asal_provinsi=papua` harus
  cocok dengan baris `Papua`.
- **`ApiSuccess<T>` sudah unwrap `data`** — generic-nya bentuk ARRAY, bukan
  `{ data, meta }`. Halaman memakai `apiGet<AlumniBaris[]>` lalu
  `response.data` = array, `response.meta` = metadata.
- **Password seed berbeda per role** — `admin@pssp.ac.id` = `Admin123!`,
  `provinsi@pssp.ac.id` = `Provinsi123!`, `siswa@pssp.ac.id` = `Siswa123!`.
  Kirim `Admin123!` ke akun provinsi → 401 `INVALID_CREDENTIALS` (bukan
  bug row-scope).

---

## R5 — Verifikasi akhir

| Gerbang | Hasil |
|---|---|
| `npm run lint` | 0 error (3 warning lama, tak terkait) |
| `npm run test` | shared **13/13** · server + web **462/462** (59 file) |
| `npm run build` | LOLOS (shared + server + web) |
| `npm run db:seed` | OK |
| `npm run e2e` | **21/21** |
| `npm run verify:seed` | LOLOS |
| Smoke API (server hidup di 4010) | list 200 · ringkasan 200 · detail 404 (tabel kosong) · `page=abc` 422 · `limit=99999` 422 · `id=abc` 404 |
| UI browser (admin) | menu navbar kanan "Alumni" tampil · 3 baris · KPI total 3 / bekerja 2 / belum 1 · filter "Provinsi asal = Papua" → Jawa Barat terfilter · search "Cendekia" → 1 baris · drawer detail 4 kartu (Identitas, Beasiswa & akademik, Pekerjaan, Media sosial) |
| UI browser (provinsi Papua) | total **2** (hanya baris Papua) · facet `asalProvinsi` hanya "Papua" |
| UI browser (siswa) | total **0** + empty state, menu tetap tampil (ACL `list` ada) |

Tabel `pssp_v2` tetap **28**.

---

## R6 — Di luar lingkup (R21+)

- Endpoint tulis alumni (POST/PATCH/DELETE) + unggah foto (`PhotoUpload`).
- Pemuatan otomatis alumni dari peserta berstatus `Wisuda`.
- Halaman pribadi siswa (`v_alumni`) — view legacy-nya tidak ada di MySQL.
- Impor massal alumni dari CSV (ACL legacy punya `import_data`).
