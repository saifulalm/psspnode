# R27 — Report Center: Engine Relasi Multi-Tabel

Status: **SELESAI** (terverifikasi 2026-12-18)

## Tujuan

Report Center R26 memakai dataset datar (6 tabel, field native saja). R27 menambah
lapis **relasi**: field dari tabel yang terhubung FK diekspos lewat alamat
`<jalur>.<field>`, sehingga report bisa memotong data lintas tabel tanpa
menulis query baru.

Scope drill-through detail baris: **tidak termasuk** (pivot + chart + ekspor
sudah cukup).

## Kontrak inti

### Alamat field

| Bentuk | Contoh | Sisi | Boleh jadi |
|---|---|---|---|
| Native | `ipk` | `native` | dimensi + metrik |
| Naik (induk FK) | `siswa.provinsi` | `naik` | dimensi + metrik |
| Anak (FK ke sumber) | `siswa.pembayaran.total_invoice` | `anak` | **metrik saja** |
| Katalog (join by name) | `katalog.negara` | `katalog` | dimensi |

- Maks level jalur: 3 (`MAKS_LEVEL_JALUR`).
- Sisi `anak` ditolak sebagai dimensi (422) — menjadikannya dimensi menggandakan
  metrik sumber.
- `field` = nama field Prisma target. `alamat` = identitas API/JSONB/UI.

### Sisi relasi ditentukan DMMF

- `relationFromFields` terisi ⇒ sisi `naik` (tabel sumber pegang FK).
- `relationFromFields` kosong ⇒ sisi `anak` (tabel lain pegang FK ke sumber).

Tak ada SQL dinamis dari input mentah — semua join dideklarasikan dari DMMF.

### Registry dataset

13 dataset: `beasiswa`, `siswa`, `pembayaran`, `dokumen`, `dokumen_upload`,
`alumni`, `indeks_akademik`, `universitas`, `jurusan`, `users`, `m_provinsi`,
`m_kabkota`, `dokumen_tipe`.

Katalog (`universitas`, `jurusan`) = data referensi non-pribadi ⇒ semua role
login boleh baca (scope `referensi`).

## Jebakan yang ditemukan lewat verifikasi live

Tiga bug nyata ketahuan hanya saat mengadu angka report ke angka DB:

1. **Baris soft-deleted ikut teragregasi.** Nested select sisi `anak` tak
   memfilter baris aktif ⇒ total invoice report ≠ total invoice DB (8 baris
   `pembayaran` soft-deleted ikut masuk). Fix: `filterBarisAktif()` +
   `where` pada nested select sisi `anak`.
   - Catatan Prisma: `where` HANYA valid untuk relasi one-to-many. Relasi
     to-one (sisi `naik`) menolak `where` → `Unknown argument 'where'`.
   - `Pembayaran` punya dua penanda aktif (`deleted_at` + `aktif_record`) ⇒
     digabung AND.

2. **Metrik anak terhitung ganda.** Satu siswa bisa punya >1 baris `beasiswa`;
   pembayaran-nya ikut terhitung 2×. Fix: grain agregasi = **baris anak unik**
   (dedupe by `id` baris anak), bukan per baris sumber. `id` selalu diselect
   di node relasi.

3. **Snapshot geografis bisa basi.** Dimensi `siswa.provinsi` dibaca dari tabel
   `siswa` (relasi), bukan snapshot `beasiswa.provinsi`.

## Row-scope (fail-closed)

- Scope diterapkan **sebelum** agregasi, di server.
- Anak hanya diambil dari baris sumber yang sudah lolos scope.
- Role `siswa` ⇒ 0 baris di semua jalur (termasuk jalur relasi).
- `users` memakai scope kolom sendiri.

## Perubahan file

### Server

| File | Perubahan |
|---|---|
| `src/services/reports.relasi.ts` (baru) | Registry/resolver berbasis DMMF, parser alamat, sisi `naik`/`anak`, katalog by-name, `filterBarisAktif()` |
| `src/services/reports.dataset.ts` | Registry 13 dataset, metadata `alamat`/`sumber`/`sisi`, generator field native/naik/anak/katalog |
| `src/services/reports.query.service.ts` | Nested select/filter, join katalog by-name, agregasi metrik anak (dedupe baris anak), unique values per baris anak, metadata pivot relasi |
| `src/services/reports.config.service.ts` | Validasi alamat field tersimpan (dim/kolom/metrik/filter), `FIELD_BARIS` dikecualikan |

### Web

| File | Perubahan |
|---|---|
| `src/features/reports/reportData.ts` | Tipe R27, `labelFieldRelasi()`, `labelMetrik()` + sumber tabel |
| `src/features/reports/PanelBuilder.tsx` | Identitas pilihan field/metrik/filter memakai `alamat` (bukan `field`) |
| `src/features/reports/ReportCenterPage.tsx` | Lookup field memakai `alamat` |

### Test

| File | Isi |
|---|---|
| `server/tests/unit/reports-relasi.test.ts` | 11 test — registry, parser, skema DMMF |
| `server/tests/integration/reports-relasi.test.ts` | 11 test — dimensi relasi, metrik anak (incl. anti-duplikasi), katalog, filter relasi, row-scope, unique values, alamat ngawur |
| `server/tests/integration/reports.test.ts` | Kontrak R26/R27 diperbarui (6 → 13 dataset) |
| `web/src/features/reports/reportData.test.ts` | Label relasi ID/EN/native |
| `server/scripts/verify-report-relasi.mjs` (baru) | Verifikasi LIVE ke server hidup: 10 pemeriksaan |

## Hasil verifikasi

| Gate | Hasil |
|---|---|
| `server` typecheck | 0 error |
| `server` test | 450/450 (51 files) |
| `server` eslint | 0 error, 1 warning lama (`upload.service.ts`) |
| `web` typecheck | 0 error |
| `web` test | 547/547 (68 files) |
| `npm run build` (root) | sukses |
| `scripts/e2e-check.mjs` | 21/21 |
| `scripts/verify-report-scope.mjs` | semua role OK, siswa 0 baris |
| `scripts/verify-report-relasi.mjs` | 10/10 |

### Detail verifikasi live (data PostgreSQL nyata)

```
OK   dimensi relasi naik terbaca dari tabel siswa — 8 baris
OK   label snapshot basi tak bocor ke dimensi relasi — bersih
OK   snapshot native tetap tersedia (parity R26) — 8 baris
OK   metrik relasi anak teragregasi (sum di level baris anak) — server=158926976.15
OK   total metrik anak = total invoice di DB — server=158926976.15 db=158926976.15
OK   field sisi anak ditolak sebagai dimensi — status=422
OK   join by name katalog menghasilkan label negara — 18 label
OK   row-scope provinsi di jalur relasi tetap sempit — total=899 label=["Papua"]
OK   role siswa = 0 baris di jalur relasi (fail-closed) — status=200
OK   alamat relasi ngawur ⇒ 422 — status=422
```

## Batas R27 (ponytail)

- Katalog by-name hanya untuk `beasiswa` — satu-satunya dataset yang menyimpan
  NAMA kampus/jurusan (bukan FK). Tambah dataset ⇒ tambah entri `katalog` di
  `SUMBER_RELASI`.
- Join by-name dinormalisasi trim/lowercase/collapse whitespace; tak ada
  fuzzy matching.
- `users` exposing `roles`/`provinsi`/`kabkota` — PII tetap dikecualikan via
  `exclusion` registry.
- Visual 4D waktu = R28 (belum dikerjakan).

## Dependensi

Tidak ada dependency baru. Dipakai yang sudah terpasang: Prisma DMMF (server),
React/MUI (web).
