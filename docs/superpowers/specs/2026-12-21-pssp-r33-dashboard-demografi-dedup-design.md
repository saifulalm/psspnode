# R33 — Dashboard Analisis & Demografi: Dedup Per Peserta + Redesign Panel Akademik

Tanggal: 2026-12-21
Status: disetujui pemilik (instruksi langsung: "ganti dan full featurekan")

## Masalah

Halaman `/analysis` (R25) sudah mencakup sebagian besar referensi desain
(Dashboard Analisis & Demografi), tetapi berbeda pada tiga hal:

1. **Satuan tidak konsisten.** KPI "Penerima Beasiswa" menghitung peserta unik
   (1.622), sedangkan panel jenjang/negara/provinsi/IPK/keberlanjutan
   menghitung **baris** beasiswa (1.702). Satu peserta dengan studi berjenjang
   (S1 → S2) muncul dua kali di panel. Referensi meminta seluruh demografi
   dihitung per **`siswa_id` unik**, memakai record studi TERBARU sebagai
   status/jenjang terkini.

2. **Panel IPK berbentuk histogram + kurva bell**, sedangkan referensi meminta
   bar vertikal 4 kategori capaian IPK berdampingan dengan tabel rentang GPA
   (termasuk baris "Kosong / -" untuk peserta tanpa IPK).

3. **Panel keberlanjutan berbentuk daftar bar**; referensi meminta baris
   progress bar (dot warna + track + persen + jumlah).

## Non-goals

- **Taksonomi keberlanjutan TIDAK diubah.** Instruksi pemilik: "ikuti case yang
  sekarang berjalan". 5 kategori terverifikasi (`Cuti/Penangguhan`,
  `Perpanjangan/Evaluasi`, `Wisuda/Lulus`, `Aktif Studi`, `Belum Terdata`)
  dipertahankan — label 4-kategori pada mockup tidak ada di data.
- **Sidebar navy & brand "GLOBALSTUDENT" TIDAK dipakai.** Shell legacy PSSP
  (logo PSSP, sidebar putih, paritas visual) dipertahankan — instruksi eksplisit
  pemilik.
- Halaman lain (`/analysis/provinsi`, `/sebaran`, Report Center) tidak diubah.

## Keputusan

| # | Keputusan | Alasan |
|---|---|---|
| D1 | Dedup per `siswa_id` di SELURUH panel demografi (jenjang, negara, provinsi, kab/kota, IPK, keberlanjutan, tepat waktu, universitas) | Referensi §3; angka panel harus konsisten dengan KPI peserta unik |
| D2 | Record terbaru = urut `tahun_akhir_beasiswa` desc → `tahun_dimulai_beasiswa` desc → `id` desc | Studi terakhir = status terkini; `id` sebagai pemecah seri deterministik |
| D3 | Taksonomi 5 kategori dipertahankan | Instruksi pemilik + terverifikasi ke data |
| D4 | Panel IPK → bar vertikal 4 kategori + tabel rentang GPA + baris "Kosong / -" | Referensi §G.1 |
| D5 | Panel keberlanjutan → progress bar (dot + track + persen + jumlah); judul panel jadi **"Status Siswa"** (label kategori tetap 5, taksonomi tak diubah) | Referensi §G.2 — hanya judul & bentuk yang diambil, bukan taksonomi |
| D6 | Basis hitungan menjadi `siswa` untuk semua panel kecuali yang memang per-peserta | Konsistensi setelah D1 |
| D7 | Gender tanpa `jkelamin` → baris "Belum Terdata", porsi dihitung atas `totalSiswa` | Kalau disembunyikan, porsi Pria/Wanita dihitung atas basis yang salah |
| D8 | `kelulusan_tepat_waktu` memakai kolom enum apa adanya, BUKAN selisih tahun | Verifikasi DB: 258 baris ber-enum; enum ≠ `tahun_akhir − tahun_dimulai` |

## Perubahan angka yang diharapkan (terukur, `pssp_v2`)

| Metrik | Sebelum (baris) | Sesudah (peserta) |
|---|---|---|
| Peserta dengan IPK | 379 | 314 |
| Peserta tanpa IPK (baris "Kosong / -") | — | 1.308 |
| Baris beasiswa (tetap dilaporkan di KPI) | 1.702 | 1.702 |

Payload nyata pasca-dedup (terverifikasi lewat HTTP `GET /api/dashboard/analytics/demografi`):
KPI 1.622 penerima / 1.702 baris; IPK 314 (Sangat Memuaskan 60 · Memuaskan 91 ·
Cukup 112 · Perlu Perhatian 51); gender Wanita 204 · Pria 169 · Belum Terdata 1.249;
status siswa Cuti/Penangguhan 88 · Perpanjangan/Evaluasi 47 · Wisuda/Lulus 279 ·
Aktif Studi 564 · Belum Terdata 644.

## Verifikasi

- Unit test: `pilihBarisTerbaru` (7 kasus dedup: satu baris per siswa, tahun akhir
  terbesar, pemecah seri tahun dimulai & id, baris tanpa tahun kalah, urutan masukan
  tak mengubah hasil, masukan kosong).
- Web test: panel IPK menampilkan 4 kolom tabel rentang (`Rentang GPA`/`Kategori`/
  `Persentase`/`Jumlah Siswa`) + baris "Kosong / -" + rentang `≥ 3.50` / `≥ 3.00 – 3.49`;
  panel keberlanjutan tetap menampilkan 5 kategori (termasuk yang bernilai 0) dengan
  format progress bar `persen · N Siswa`.
- Cek runtime (browser, 1600/768/390 px): 4 bar vertikal IPK terender, tabel 5 baris,
  nol overflow di dalam panel, nol scroll horizontal halaman.
- Gate repo: lint → test → build → db:seed → e2e → verify:seed (semua hijau).
