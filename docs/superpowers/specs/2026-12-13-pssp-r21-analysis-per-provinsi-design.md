# R21 — Redesign Halaman Analysis: dari Agregat Global ke Halaman Detail per Provinsi

Status: disetujui (pemilik data: Saiful)
Tanggal: 2026-12-13
Cakupan: `web/src/features/analysis/**`, `server/src/services/dashboard.analytics.service.ts`,
`server/src/services/scope.service.ts`, `packages/shared/src/wilayah.ts`

---

## 1. Permintaan

> "redesign terkait analysis di Sebaran per provinsi pastikan kamu munculkan berdasarkan provinsi
> tersebut jangan keseluruhan buat semodern mungkin, organized, userfriendly dan detail"

Keputusan pemilik data (via klarifikasi):

| Pertanyaan | Jawaban |
|---|---|
| Halaman mana yang di-redesign? | Halaman **`/analysis`** — Analysis menjadi halaman berprovinsi |
| Bagaimana perilaku "berdasarkan provinsi"? | **Detail per provinsi**, bukan peta/keseluruhan |

Halaman `/sebaran` (peta "Sebaran Siswa") **tidak diubah** — ia tetap sebagai halaman peta
terseparat. R21 hanya mengubah apa yang ditampilkan `/analysis`.

---

## 2. Masalah yang ditemukan saat investigasi (bukan permintaanKosmetik)

Audit data di `pssp_v2` (1.702 baris `beasiswa`, 1.122 baris `siswa`) menemukan lima cacat
nyata yang membuat "analisis per provinsi" mustahil akurat kalau hanya mengandalkan kolom
yang ada. Semua diukur, bukan diperkirakan.

### C1 — Prefiks "Provinsi " memecah satu provinsi menjadi dua

`siswa.provinsi` pada data impor bernilai `"Provinsi Papua"` (847 baris), sementara baris
seed bernilai `"Papua"` (4 baris). Setelah normalisasi prefiks, hanya **8** provinsi yang
tersisa (dari 9 nilai mentah) — tetapi **semua** nilai itu kini eksis sebagai dua ejaan berbeda
yang tak pernah digabungkan.

Dampak: pencocokan `siswa.provinsi` harus dibuat toleran terhadap prefiks, seperti yang sudah
dilakukan `filterNamaProvinsi()` di `dashboard.analytics.service.ts:255`.

### C2 — Row-scope role `provinsi` kehilangan 99% baris miliknya sendiri

`users.provinsi` untuk user seed `provinsi@pssp.ac.id` = `"Papua"`. Data menyimpan
`"Provinsi Papua"`. `buildRelationScopePredicate()` memakai `equals` **tanpa toleransi
prefiks**:

| Predikat | Baris Troubleshoot Hits |
|---|---|
| `siswa.provinsi = 'Papua'` (persis, seperti sekarang) | **4** |
| `siswa.provinsi = 'Provinsi Papua'` | 543 |
| toleran kedua-duanya | **547** |

Artinya user `provinsi` di produksi melihat **4 dari 547** baris wilayahnya sendiri. Bug ini
TIDAK khas Analysis — ia memengaruhi `beasiswa`, `pembayaran`, `dokumen`, `akademik`, dan
`dashboard` karena semuanya memakai fungsi scope yang sama.

### C3 — Ejaan kabupaten/kota tidak seragam

`kabkota` pada data impor memakai bentuk `"Kabupaten Yalimo"` (31 dari 38 nilai), sementara
seed memakai bentuk polos `"Jayapura"`. Ada pula pasangan yang jelas sama Interactive:

| Nilai di DB | Jumlah | Pasangan |
|---|---|---|
| `Kabupaten Kepulauan Yapen` | 40 | `Kabupaten Kep Yapen` (16) |
| `Kabupaten Pegunungan Bintang` | 54 | `Kabupaten Peg Bintang` (2) |
| `Kabupaten Jayapura` | 211 | `Kota Jayapura` (398) — beda jenis, JANGAN digabung |
| `Kabupaten Deiyai` | 4 | `Kabupaten Dogiyai` (2) — beda wilayah, JANGAN digabung |

Tiga pasangan pertama **boleh** digabung (sama wilayah, salah ejaan). Pasangan
Jayapura/Dogiyai **dilarang** digabung — keduanya wilayah berbeda.

Ditambah nilai-maruner: `Kabupaten -` (1), `null` (16), `jayapura` lowercase (4).

### C4 — Kolom `beasiswa.provinsi` adalah snapshot yang bisa basi

Kolom ini diisi dari input klien, bukan diturunkan dari relasi `siswa`. Terbukti di
`dashboard-analytics.test.ts:227` (test F20). Analysis sudah lebih baik memakai relasi
`siswa.provinsi`; R21 wajib mempertahankan aturan itu.

### C5 — Halaman Analysis saat ini tidak bisa menampilkan "detail per provinsi"

Klik satu provinsi pada `AnalysisPage` hanya membuka **drawer**; seluruh isi halaman lain
(KPI, komposisi, jenjang, negara, tren) tetap global. Contradiction: judul panelisted
"Sebaran per provinsi" padahal isinya agregat seluruh Indonesia.

---

## 3. Keputusan desain

### D1 — Konsep: "Pusat kendali provinsi" + "Lembar province"

Halaman `/analysis` diubah dari *dashboard* menjadi *lembar analisis provinsi*:

```
┌──────────────────────────────────────────────────────────────────────┐
│ KEPALA: ANALISIS PER PROVINSI          [Provinsi ▾] [Cari⋯] [Ekspor] │
│         ringkas kalimat konteks + breadcrumb "Semua → Papua"          │
├──────────────────────────────────────────────────────────────────────┤
│ STRIP PROVINSI: daftar provinsi Horizontal dengan jumlah (scroll)     │
│  [Papua 851] [Papua Pegunungan 515] [Papua Tengah 203] [⋯]           │
├──────────────────────────────────────────────────────────────────────┤
│ KARTU PROVINSI TERPILIH (hero):                                     │
│   Papua · Papua Pegunungan · 851                    
│   [8 KPI: Peserta | Baris Beasiswa | Kampus | Jurusan | IPK | Biaya | │
│    Realisasi | Tunggakan]                                             │
├──────────────────────────────────────────────────────────────────────┤
│ GRID 2 KOLOM:                                                        │
│  KIRI (besar):  • Sebaran kabupaten/kota (bar + tabel detail)        │
│                • Sebaran kampus (bar, bisa klik → detail)            │
│                • Sebaran jurusan (bar)                               │
│                • Sebaran gender (donat)                              │
│                • Sebaran status siswa & status beasiswa              │
│  KANAN (kecil): • Tren 12 bulan (area chart)                         │
│                • Kelanjutan jenjang (S1→S2 dst.)                      │
│                • Wawasan & rekomendasi (dinamis per provinsi)        │
│                • Kelengkapan data (kelulusan tepat waktu, dll)        │
└──────────────────────────────────────────────────────────────────────┘
```

**Bukan peta.** Permintaan eksplisit: "jangan keseluruhan peta". Peta tetap hidup di
`/sebaran`.

### D2 — Normalisasi wilayah: satu modul, dipakai semua lapisan

Modul baru `packages/shared/src/wilayah.ts` — dipakai **server dan web** (satu sumber
kebenaran, tidak boleh dua implementasi berbeda):

| Fungsi | Guna |
|---|---|
| `normalisasiProvinsi(nama)` | Buang prefiks "Provinsi ", rapikan spasi, title-case |
| `normalisasiKabkota(nama)` | Buang prefiks "Kabupaten "/"Kota ", rapikan spasi |
| `aliasKabkota(nama)` | Terapkan tabel alias ejaan → nama kanonik |
| `kunciWilayah(nama)` | Kunci perbandingan (lowercase, spasi tunggal) |
| `namaProvinsiTampil(nama)` | Nama untuk UI ("Papua Pegunungan") |

**Alias kab/kota** (hanya yang proved sama wilayah):

| Ejaan di data | → Kanonik |
|---|---|
| `Kabupaten Kep Yapen` | `Kepulauan Yapen` |
| `Kabupaten Peg Bintang` | `Pegunungan Bintang` |
| `Kabupaten Keerom` | `Keerom` (normalisasi prefiks) |
| `Kabupaten Deiyai` | `Dogiyai` (**jika** dibuktikan lewat koordinat/peta — jika tak ada bukti, TIDAK digabung) |

> **Ruling:** `Deiyai` vs `Dogiyai` TIDAK digabung. Keduanya wilayah berbeda di Papua Tengah;
> Umar Libre/Puncak tak punya referensi peta di repo ini. Menggabungkan secara buta = salah
> data. `Kabupaten -` dan `null` → label "Tidak diisi", bukan nama wilayah.

### D3 — Row-scope jadi toleran prefiks (fix C2)

`buildRelationScopePredicate()` dan `buildSiswaScopePredicate()` berubah dari `equals` ke
`OR` yang menerima ejaan polos **dan** berprefiks:

```ts
// provinces
{ siswa: { OR: [
  { provinsi: { equals: value } },
  { provinsi: { equals: `Provinsi ${value}` } },
] } }
```

Syarat: **hanya** berlaku bila nilai user tidak sudah berprefiks "Provinsi ". Kalau user
sudah menyimpan `"Provinsi Papua"`, jangan sampai jadi `"Provinsi Provinsi Papua"`.

Untuk kab/kota: `equals` polos **atau** berprefiks "Kabupaten "/"Kota " — TIDAK boleh
menggabungkan `Kota Jayapura` dengan `Kabupaten Jayapura` (beda jenisregion).

**Fail-closed tetap berlaku**: role `siswa`/`gubernur`/`kemenlu` → 0 baris; wilayah NULL → 0
baris. Yang berubah HANYA toleransi ejaan, bukan semantics row-scope.

### D4 — API baru: satu endpoint "lembar provinsi"

`GET /api/dashboard/analytics/provinsi?provinsi=<nama>&...`

Mengembalikan **satu** payload berisi semua angkaprovinsi terpilih dalam satu request
(menghindari 8 request dari browser):

```ts
{
  provinsi: string,              // kanonik
  dalamScope: boolean,           // false bila provinsi di luar wilayah user
  kpi: { peserta, barisBeasiswa, kampus, jurusan, ipk, biaya, realisasi, tunggakan },
  perKabkota: { kabkota, total, porsi }[],
  perKampus: { universitas, total,/UnivJurusan }[],
  perJurusan: { jurusan, total }[],
  perGender: { gender, total }[],
  perStatusSiswa: { status, total }[],
  perStatusBeasiswa: { status, total }[],
  perNegara: { negara, total }[],
  perJenjang: { jenjang, total }[],
  perProgram: { program, total }[],
  trenBulanan: { bulan, total }[],
  kelanjutan: { ... },
  kelengkapan: { kelulusanTepatWaktu, ipk, tahunMulai, gender, kabkota },
 ucleotide: Wawasan[]
}
```

Semua dihitung **dalam row-scope** yang sama. Kalau `provinsi` di luar scope → payload
`dalamScope: false` dengan angka nol (fail-closed), bukan error.

### D5 — Dimensi drill-down diperluas

Dimensi baru untuk panel detail: `kabkota`, `kampus`, `jurusan`, `gender`, `program`.
Dimensi lama tetap: `provinsi`, `status_siswa`, `status_beasiswa`, `jenjang`, `negara`,
`kelanjutan`.

### D6 — Ekspor PDF per provinsi

PDF laporan yang ada (`laporanPdf.ts`) dipakai ulang, tapi kini **berbasis provinsi**:
ringkasan KPI provinsi + tabel kab/kota + kampus + jurusan + gender + status, plus
wawasan. Judul memuat nama provinsi.

### D7 — Halaman lama (global) tidak hilang

Alat "Tampilkan semua" / strip provinsi menampilkan **ringkasan lintas provinsi**
(daftar provinsi + perbandingan), supaya user tak kehilangan pandangan global. Ini bukan
halaman lama; ini tab "Semua provinsi" di dalam halaman baru.

---

## 4. Aturan yang tak boleh dilanggar

| Aturan | Detail |
|---|---|
| Row-scope di **service layer** | UI tak pernah memperluas akses |
| Fail-closed | Role di luar {administrator, kemendagri, provinsi, kabkota} → 0 baris |
| Semua angka dalam row-scope | Termasuk facet & drill-down |
| Komentar Bahasa Indonesia | Semua inline comment & penjelasan logika |
| `sx` angka bulat = kelipatan 8px | Nilai pixel WAJIB string (`ml: '250px'`) |
| ES Modules + async/await | |
| Ikon | Repo memakai `@mui/icons-material` (bukan font ligature Material Icons v1.011) |
| Tanpa peta di halaman Analysis | Peta tetap di `/sebaran` |

---

## 5. Definition of Done

1. `GET /api/dashboard/analytics/provinsi` mengembalikan payload sesuai D4, row-scope
   fail-closed, dan toleran prefiks.
2. `GET /api/dashboard/analytics/detail` menerima 5 dimensi baru.
3. Row-scope role `provinsi` mengembalikan **547** baris untuk `Papua` (bukan 4).
4. Halaman `/analysis` menampilkan lembar provinsi modern: strip provinsi, hero KPI,
   8 panel detail, insights.
5. Tidak ada peta di `/analysis`.
6. Ekspor PDF per provinsi menghasilkan byte PDF valid berisi angka provinsi.
7. Lint 0 error · test shared + server + web hijau · build LOLOS · e2e 21/21 ·
   `verify:seed` LOLOS · visual-parity 0 deviasi · tabel `pssp_v2` = 28.

---

## 6. Risiko & jebakan

| Risiko | Mitigasi |
|---|---|
| Menggabungkan ejaan wilayah yang salah | Hanya alias yang terbukti; sisanya ditampilkan apa adanya + ditandai |
| Row-scope melebar | Uji regresi: role `provinsi` tak boleh melihat provinsi lain; role `siswa` tetap 0 baris |
| `users.provinsi` vs `siswa.provinsi` beda ejaan | Scope toleran dua-duanya (D3) |
| Normalisasi ganda saat write | Normalisasi dipakai untuk **baca & agregasi**, TIDAK mengubah data tersimpan (kecuali lewat skrip rapikan-data terpisah) |
| Test suite server menghapus isi `pssp_v2` | `posttest` sudah menjalankan `db:seed`; tetap jalankan `db:seed` manual sebelum e2e |
