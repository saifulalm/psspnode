# Login Siswa, Akses Per Siswa, dan Forum Modern PSSP

## Cakupan

1. **Login siswa memakai tampilan login lama.** `/login/siswa` memakai komponen tata letak yang sama dengan `/login` (navbar, kartu `login-card-holder`, kolom grafis, kolom form putih, logo 80×80, tombol gradien). Perbedaannya hanya judul **"User Login Siswa"**, label kolom **"Email Terdaftar"**, dan tautan bawah ke `/login` petugas. `/login` petugas tidak berubah sama sekali.
2. **Siswa masuk memakai email yang didaftarkan.** Jalur `mode: 'siswa'` hanya mencocokkan `users.email` (bukan `name`), menolak akun non-`siswa`, dan menolak email yang belum `verified`. Akun `pssp@ac.id` bukan akun siswa.
3. **Akses fitur diatur per siswa oleh administrator.** Tabel baru `siswa_akses` menyimpan centang per fitur per siswa. Panel **Akses Siswa** menampilkan **indikator kelengkapan data yang sudah ada** (kolom mana yang masih kosong) sebagai panduan keputusan, lalu administrator mencentang fitur untuk siswa itu. Indikator hanya memberi informasi, bukan mengubah izin. Setiap perubahan centang dicatat sebagai keputusan administrator untuk siswa itu saja.
4. **Menu yang tidak boleh diakses disembunyikan** di sidebar dan portal; server **tetap menolak** permintaan langsung ke endpoint fitur yang dimatikan.
5. **Siswa dapat menyimpan formulir profil.** Simpan profil harus bertahan setelah muat ulang; aturan lama tetap (siswa mengisi kolom kosong miliknya, koreksi nilai terisi oleh administrator).
6. **Forum siswa dipermodern dan dapat diatur administrator.** Indeks kategori dengan kartu, pencarian topik, tampilan responsif, halaman topik dengan balasan berpaginasi. Administrator dapat mengubah **nama dan deskripsi forum**, mengubah nama/deskripsi/urutan kategori, serta menyematkan, mengunci, dan menyembunyikan topik.

## Batasan

- Tidak ada dependensi baru. Komponen MUI v7 yang sudah ada.
- Tidak menyentuh PHP legacy, tidak menulis MySQL `pssp`/`pssp_parity`.
- Tidak mengubah kredensial akun lama. Kredensial demo hanya untuk fixture lokal.
- Semua mutasi: sesi + role + CSRF + `audit_log` + `app_logs`. Hapus lunak `deleted_at`.
- Komentar kode Bahasa Indonesia. MVC di server, komponen fungsi di web.

## Keputusan

- **Akses per siswa, bukan per role.** Administrator memutuskan tiap siswa; default dihitung server dari keberadaan data (`beasiswa`, `pembayaran`, `dokumen`, `universitas`). `portal`, `profil`, dan `forum` selalu tersedia.
- **Satu tabel `siswa_akses`** berkunci `(siswa_id, fitur)`, bukan kolom boolean per fitur (fitur bertambah tanpa migrasi kolom).
- **Enforcement di server**, bukan hanya UI: middleware `requireFiturSiswa(fitur)` dipasang pada endpoint baca modul tersebut dan hanya membatasi role `siswa`.
- **Nama forum disimpan di `forum_pengaturan`** (baris tunggal), bukan di `forum_kategori`, supaya judul forum tidak bergantung pada kategori.
- **Tampilan login dipisah menjadi `LoginShell`** yang dipakai `/login` dan `/login/siswa`; menghindari duplikasi 300 baris tata letak.

## Model data

| Tabel | Kolom | Catatan |
|---|---|---|
| `siswa_akses` | `id`, `siswa_id` (FK `siswa`), `fitur` varchar(40), `diizinkan` bool, `diatur_oleh` FK `users`, `created_at`, `updated_at` | UNIQUE `(siswa_id, fitur)` |
| `forum_pengaturan` | `id` int PK (selalu 1), `nama` varchar(120), `deskripsi` text, `updated_at`, `updated_by` | baris tunggal, DDL `ON CONFLICT DO NOTHING` |
| `forum_kategori` | + `updated_at` | sudah ada; tambah kolom waktu ubah |

Fitur yang dapat diatur: `beasiswa`, `pembayaran`, `dokumen`, `universitas`. Fitur tetap (tidak dapat dimatikan): `portal`, `profil`, `forum`.

## Endpoint

| Method | Path | Akses |
|---|---|---|
| GET | `/api/portal/akses` | siswa (diri sendiri) |
| GET | `/api/akses-siswa` | administrator — daftar siswa + fitur + default |
| GET | `/api/akses-siswa/:siswaId` | administrator |
| PUT | `/api/akses-siswa/:siswaId` | administrator — CSRF, audit |
| GET | `/api/forum/pengaturan` | siswa + administrator |
| PUT | `/api/forum/pengaturan` | administrator — CSRF, audit |
| PATCH | `/api/forum/kategori/:id` | administrator — CSRF, audit |
| PATCH | `/api/forum/topik/:id` | administrator — `dipin`, `dikunci`, `judul` |

Endpoint baca yang dijaga `requireFiturSiswa`: `/api/beasiswa`, `/api/pembayaran`, `/api/dokumen`, `/api/dokumen-upload`, `/api/universitas`, `/api/jurusan` (hanya untuk role `siswa`).

## Kriteria penerimaan

- `/login/siswa` tampil dengan tata letak identik `/login` (kartu, grafis, navbar, tombol gradien) dan judul "User Login Siswa"; login berhasil dengan email siswa terdaftar; akun petugas ditolak di jalur siswa; `/login` petugas tidak berubah.
- Siswa tanpa data beasiswa tidak melihat menu/card Profil Beasiswa; setelah administrator mencentang fitur itu, menu muncul dan `GET /api/beasiswa` mengembalikan 200 (bukan 403).
- Siswa dengan fitur dimatikan mendapat **403** saat memanggil endpoint fitur itu langsung.
- Simpan profil bertahan setelah muat ulang; kolom terisi tetap ditolak (422).
- Administrator mengubah nama forum → judul baru muncul di halaman siswa; kategori dapat diubah nama/urutannya; topik dapat disematkan, dikunci, disembunyikan.
- Verifikasi: `npm run lint`, `npm run test`, `npm run build`, `verify:seed`, dan uji browser pada DB uji. Tidak ada migrasi/seed ke basis data produksi saat verifikasi.
