# R20 — Modul Alumni (READ-ONLY)

Tanggal: 2026-12-13
Status: desain disetujui (keputusan pemilik data)

## Latar Belakang

Audit menu legacy (2026-12-13) memeriksa seluruh entri `Menu::$navbarsideleft` dan
`Menu::$navbartopright` terhadap `packages/shared/src/nav.ts` + `web/src/App.tsx`.

Hasil: **hanya satu** entri legacy yang belum punya backend/UI —

| Menu legacy | Sumber | Status di Node |
|---|---|---|
| Dashboard | `navbarsideleft` | ada |
| Profil Beasiswa | `navbarsideleft` | ada |
| Invoice & Transkrip | `navbarsideleft` | ada |
| Arsip & Dokumen | `navbarsideleft` | ada (R17) |
| Profil Universitas | `navbarsideleft` | ada (R18) |
| Jurusan | `navbarsideleft` | ada (R18) |
| Data Entry | `navbarsideleft` | ada |
| App Logs | `navbarsideleft` | ada (R16) |
| Analysis | `navbarsideleft` | ada |
| **Alumni** | **`navbartopright`** | **BELUM ADA** |

Ledger legacy (`pssp-dev/.superpowers/sdd/2026-12-02-pssp-nodejs-r17-arsip-dokumen/progress.md`)
sudah merancangkan urutan ini: R17 arsip-dokumen → R18 universitas/jurusan →
R19 roles → **R20 alumni + analysis**. Analysis sudah ada; jadi R20 = alumni.

## Temuan lapangan (hasil baca legacy + database)

1. **Legacy `AlumniController` tidak punya row-scope sama sekali.** Berbeda
   dari `Siswa`/`Beasiswa`/`Dokumen`/`Pembayaran` yang memakai
   `WHERE CASE WHEN ... END`, modul `alumni` di legacy menampilkan SEMUA
   baris untuk setiap role yang punya aksi `list`. Padahal tabelnya punya
   kolom `AsalProvinsi` dan `KabKota`.

2. **View `v_alumni` tidak ada di MySQL.** Legacy `V_alumniController`
   menunjuk tabel `v_alumni`, tapi tabel itu tidak ada di `pssp`, `pssp_parity`,
   maupun `pssp_render` (`ERROR 1146`). View `v_alumni` adalah **dead code**
   legacy — halaman pribadi siswa yang tak pernah bisa dirender.

3. **Tabel `alumni` kosong di semua database** (`pssp` 0 baris,
   `pssp_render` 0 baris, `pssp_v2` 0 baris). Modul ini belum pernah dipakai.

4. **Tidak ada relasi `alumni` ↔ `siswa`.** Tabelnya mandiri — email jadi
   satu-satunya kunci yang menghubungkan ke `users`/`siswa`. Konsekuensi:
   row-scope harus memakai kolom sendiri (`AsalProvinsi`, `KabKota`), bukan
   relasi `siswa` seperti modul lain.

5. **Legacy search mencakup 28 kolom** (`AlumniController::index`):
   `AlumniID`, `PhotoUpload`, `Nama`, `Jenis_Kelamin`, `Tanggal_Lahir`,
   `Email`, `NoTelp`, `AlamatDomisili`, `AsalProvinsi`, `KabKota`,
   `NamaProgramBeasiswa`, `Tahun_Mulai_Beasiswa`, `Tahun_Akhir_Beasiswa`,
   `Nama_Universitas`, `Jurusan`, `Jenjang_Kuliah`, `Negara`, `Negara_Bagian`,
   `Tahun_Wisuda`, `Status_Pekerjaan`, `Nama_Perusahaan`, `Alamat_Perusahaan`,
   `Jabatan`, `JobDesc`, `LinkedInProfile`, `FacebokProfile`, `Instagram`,
   `Twitter`, `Timestamp`.

6. **Filter侧 legacy (sidebar "facet")**: `Status_Pekerjaan`,
   `AsalProvinsi`, `NamaProgramBeasiswa` — masing-masing dengan penghitung
   jumlah (`SharedController::alumniStatus_Pekerjaan_list` dkk).

7. **Kolom tahun bertipe `YEAR` di MySQL** → pada PostgreSQL menjadi
   `INTEGER`. `Tahun_Mulai_Beasiswa`/`Tahun_Akhir_Beasiswa`/`Tahun_Wisuda`
   sudah `Int?` di skema Prisma.

8. **Aturan validasi legacy** (`AlumniController::add`): wajib —
   `Nama`, `Jenis_Kelamin`, `Tanggal_Lahir`, `Email` (format email),
   `AlamatDomisili`, `AsalProvinsi`, `NamaProgramBeasiswa`,
   `Tahun_Mulai_Beasiswa`, `Tahun_Akhir_Beasiswa`, `Nama_Universitas`,
   `Jurusan`, `Jenjang_Kuliah`, `Tahun_Wisuda`, `Alamat_Perusahaan`.
   (Tidak relevan di R20 — read-only.)

## Keputusan pemilik data

### D1 — Row-scope: scoped fail-closed (bukan paritas legacy)

Legacy tidak menskop alumni sama sekali → semua role melihat semua baris.
Keputusan: **fail-closed**, konsisten dengan modul lain.

| Role | Perilaku |
|---|---|
| `administrator` | semua baris |
| `kemendagri` | semua baris |
| `provinsi` | baris dengan `asal_provinsi` = `users.provinsi` |
| `kabkota` | baris dengan `kab_kota` = `users.kabkota` |
| `gubernur`, `kemenlu`, `siswa` | **0 baris** |

Wilayah kosong pada `users` → **0 baris**, bukan error 500.

> Catatan: ini **deviasi sadar** dari legacy. Alasan: tabel alumni memuat
> data pribadi (alamat domisili, perusahaan, jabatan, profil sosial) yang
> tak boleh bocor lintas wilayah. Modul lain (`siswa`, `beasiswa`) sudah
> fail-closed; alumni akan ikut.

### D2 — Cakupan R20: READ-ONLY

List + detail + pencarian + filter + ringkasan facet. Endpoint tulis
(POST/PATCH/DELETE) ditunda ke R21.

Alasan: ACL legacy memberi `add`/`edit`/`delete` pada administrator, tapi
tabel `alumni` masih kosong dan belum pernah dipakai — tidak ada bukti
field mana yang benar-benar dipakai operasional. Membaca dulu lebih aman
daripada menulis data yang bentuknya belum mapan.

### D3 — Menu diletakkan di navbar kanan

Legacy menaruh "Alumni" di `Menu::$navbartopright` (bukan sidebar kiri).
`NAV_TOP_RIGHT` di `packages/shared/src/nav.ts` sengaja kosong selama ini
dengan komentar "menu legacy Alumni belum punya halaman". R20 mengisinya.

## Kontrak API

| Method | Path | Permission | Keterangan |
|---|---|---|---|
| GET | `/api/alumni` | `alumni:list` | daftar + search + filter + pagination |
| GET | `/api/alumni/ringkasan` | `alumni:list` | facet: status pekerjaan, asal provinsi, program beasiswa, tahun wisuda |
| GET | `/api/alumni/:id` | `alumni:view` | rincian satu baris |

Query `GET /api/alumni`:

| Parameter | Tipe | Keterangan |
|---|---|---|
| `search` | string ≤200 | 28 kolom legacy |
| `page` | int ≥1 | default 1 |
| `limit` | int 1..500 | default 100 |
| `orderby` | string | allowlist kolom |
| `ordertype` | `asc`/`desc` | default `desc` |
| `status_pekerjaan` | string | filter facet |
| `asal_provinsi` | string | filter facet |
| `nama_program_beasiswa` | string | filter facet |
| `tahun_wisuda` | int | filter facet |

## Bentuk respons

```jsonc
{
  "data": [ { "id": 1, "nama": "...", "email": "...", /* … 34 field snake_case … */ } ],
  "meta": { "total": 0, "page": 1, "limit": 100, "pages": 1 }
}
```

Kolom dikembalikan dalam **snake_case** (kontrak API internal Node),
kecuali yang tak punya padanan natural.

## Row-scope — implementasi

Tabel `alumni` tak punya relasi `siswa`, jadi predicate-nya memakai kolom
sendiri. Fungsi baru: `buildAlumniScopePredicate()` di
`server/src/services/scope.service.ts` — TIDAK memakai
`buildRelationScopePredicate()` (itu Relasi ke `siswa`) dan TIDAK
`buildSiswaScopePredicate()` (itu kolom `siswa`).

## Verifikasi

```bash
cd pssp-nodejs && npm run lint && npm run test && npm run build
cd pssp-nodejs/server && npm run db:seed
cd pssp-nodejs/server && npm run e2e
```

Plus uji khusus:

- `server/tests/integration/alumni.test.ts` — list, search lintas kolom,
  filter facet, pagination, row-scope per role (fail-closed), 404 di luar scope.
- `web/src/features/alumni/AlumniListPage.test.tsx` — render daftar, filter,
  pagination, empty state.

## Di luar lingkup (R21+)

- Endpoint tulis alumni (POST/PATCH/DELETE) + unggah foto (`PhotoUpload`).
- Pemuatan otomatis alumni dari peserta berstatus `Wisuda`.
- Halaman pribadi siswa (`v_alumni`) — legacy view-nya tidak ada di MySQL.
