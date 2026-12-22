# Pemulihan Dokumen & OCR (gratis, tanpa unduhan model)

Alat untuk (a) memulihkan berkas hilang dari arsip, dan (b) membaca jenis
kelamin dari dokumen identitas. Semua memakai komponen yang sudah ada di
Windows — tanpa Tesseract, tanpa API berbayar, tanpa dependency Node baru.

## Mesin OCR: Windows.Media.Ocr

Windows 10/11 punya mesin OCR bawaan (`Windows.Media.Ocr`), gratis dan sudah
terpasang. Dipanggil dari PowerShell lewat `scripts/ocr-windows.ps1`.

```bash
# cek ketersediaan + bahasa
powershell -NoProfile -Command "[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime] | Out-Null; \$e=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages(); \$e.RecognizerLanguage.LanguageTag"
```

Terverifikasi di mesin ini: `en-US`. Bahasa Indonesia (`id-ID`) bisa dipasang
lewat Settings → Time & Language → Language → Add a language → Indonesia →
tongue "Optical character recognition". Tanpa itu, OCR tetap bekerja untuk
dokumen berbahasa Inggris dan untuk teks kapital (nama, NIK, MRZ).

Tesseract **tidak** dipakai: tidak terpasang, butuh unduhan + model terpisah.

## Render PDF ke gambar: pymupdf

Mesin OCR Windows hanya menerima gambar, bukan PDF. `pymupdf` merender halaman
PDF pada 200 dpi. Dijalankan lewat `uv` sehingga tidak mengotori environment:

```bash
uv run --with pymupdf python scripts/ocr_identitas.py <berkas>
```

## Berkas

| Berkas | Fungsi |
|---|---|
| `scripts/ocr-windows.ps1` | Jembatan OCR Windows (gambar → teks) |
| `scripts/ocr_identitas.py` | OCR berkas (PDF/gambar) + ekstrak nama, NIK, gender, tipe dokumen |
| `scripts/pulihkan-ocr.py` | Pulihkan berkas hilang dari arsip, berbukti OCR |
| `scripts/gender-dari-identitas.py` | Baca gender dari KTP/paspor, cocokkan ke siswa DB |
| `scripts/uji-akurasi-gender.py` | Uji OCR gender terhadap `jkelamin` yang sudah terisi |
| `scripts/uji-nik.py` | Analisis NIK: keterbacaan, validasi, kecocokan dengan DB |

## Cara kerja pemulihan (`pulihkan-ocr.py`)

Sumber masalah: `reports/berkas-hilang.csv` — berkas yang dirujuk DB tetapi
tidak ada di `uploads/`. Arsip `Dokumentasi Siswa_i BUP/` punya struktur
`.../BUP_<NAMA SISWA>/...` yang memberi identitas sebelum membaca isi berkas.

Urutan bukti (murah → mahal):

1. **Nama siswa → folder arsip.** Token nama diurutkan (urutan nama tidak
   baku), gelar dibuang, lalu dicocokkan persis atau Jaccard ≥ 0.5.
2. **Tipe dokumen dari nama berkas.** `KTP`, `passport`, `transcript`,
   `invoice`, `visa`, `i-20`, dst. Ini sinyal terpenting — jangan dibuang.
3. **Nama siswa muncul di nama berkas kandidat.** Minimal 2 token.
4. **OCR isi berkas.** Nama pada dokumen, NIK 16 digit, tipe isi, gender.

Aturan keputusan:

- **yakin** — skor ≥ 5 DAN (≥2 token nama cocok ATAU NIK sama). Hanya ini yang
  disalin oleh `--salin`.
- **dokumen-tak-ada-di-arsip** — folder siswa ada, tetapi tidak ada berkas
  bertipe yang diminta. Menyalin kandidat lain akan memulihkan isi yang salah,
  jadi tidak dipulihkan. Inilah kategori terbesar; dokumennya harus diminta
  ulang ke siswa.
- **perlu-tinjauan** — skor tinggi tapi bukti identitas tipis.
- **tanpa-nama-siswa** — CSV hanya berkata `(hanya tabel dokumen)`; tak ada
  petunjuk siapa pemiliknya.

## Jebakan yang sudah ditemukan

- `\bktp\b` **tidak cocok** pada `Ana Mamoribo_KTP.jpg` — garis bawah dianggap
  karakter kata oleh regex. Pakai lookaround huruf: `(?<![a-z])ktp(?![a-z])`.
  Bug ini diam-diam membuat 17 berkas KTP kehilangan sinyal tipe.
- Halaman pertama paspor Indonesia adalah halaman "PERHATIAN"; halaman biodata
  ada di halaman lain. OCR harus memindai beberapa halaman dan berhenti saat
  menemukan penanda identitas (`NAMA LENGKAP`, `No. Paspor`, MRZ).
- Sebagian PDF paspor di arsip hanya berisi 3 halaman tanpa halaman biodata —
  dokumennya memang tidak lengkap, bukan kegagalan OCR.
- `headObject`/OCR cache: `hash()` bawaan Python **diacak per proses**, jadi
  cache dengan kunci `hash()` tidak pernah terpakai ulang. Pakai `hashlib`.
- psql di mesin ini memakai `|` sebagai pemisah default, bukan tab. Pakai
  `--csv` agar aman untuk nilai yang mengandung koma.
- Kolom gender tabel `siswa` bernama `jkelamin` dan bertipe enum `JenisKelamin`
  (`Pria`/`Wanita`), **bukan** varchar — `btrim()` gagal, pakai `jkelamin::text`.

## Hasil pada data nyata

`reports/berkas-hilang.csv` berisi 122 baris:

| Status | Jumlah |
|---|---|
| yakin (dipulihkan) | 20 |
| dokumen tak ada di arsip | 60 |
| tanpa nama siswa | 26 |
| keyakinan rendah | 10 |
| perlu tinjauan | 3 |
| siswa tak ditemukan | 3 |

Dua puluh berkas dipulihkan ke `uploads/files/`, semua SHA-256 identik dengan
sumbernya. Enam puluh sisanya didominasi KTP (27), transkrip (16), paspor (7) —
dokumen yang memang tidak pernah masuk arsip.

### Akurasi gender (`uji-akurasi-gender.py`)

Diuji dengan cara yang benar: OCR dijalankan pada 145 berkas KTP/paspor di
arsip, lalu hasilnya dibandingkan dengan `jkelamin` yang **sudah terisi** di DB.

| | |
|---|---|
| dibandingkan | 56 |
| setuju dengan DB | 56 |
| akurasi | **100%** |

Satu-satunya "perbedaan" ternyata **DB yang salah**: `Lisbeth M M Suebu`
tercatat `Pria`, sedangkan MRZ paspornya berbunyi `C6120265<61DN0006024F...` —
`F` = perempuan, dan OCR membacanya `Perempuan`. OCR justru menangkap kesalahan
data, bukan membuatnya.

84 berkas sisanya tidak menghasilkan gender karena dokumennya berupa PDF scan
yang tak memuat halaman biodata, atau nama pada dokumen tidak cukup untuk
dipastikan milik siswa mana.

### NIK: bisa dibaca, tapi bukan jalur massal (`uji-nik.py`)

NIK 16 digit memuat dua informasi yang bisa diperiksa tanpa tabel referensi:

- **Dua digit pertama = kode provinsi** (`11`–`96`). Di luar daftar itu berarti
  salah baca.
- **Digit 7–12 = DDMMYY tanggal lahir**, perempuan ditandai tanggal **+40**.
  Jadi digit ke-7 `41`–`71` = perempuan, `01`–`31` = laki-laki.

`validasi_nik()` memakai keduanya. Tanpa pemeriksaan ini, nomor invoice atau
nomor rekening 16 digit ikut lolos sebagai NIK.

Hasil pada 145 berkas identitas:

| | |
|---|---|
| NIK terbaca (16 digit + lolos validasi) | **6** |
| sama persis dengan NIK di DB | 3 |
| beda dengan DB | 2 |
| siswa tanpa NIK yang bisa diisi | 1 |

Dua yang "beda" tidak bisa diputuskan: `9103015001980002` vs `…0000` (digit seri
terakhir) dan hari lahir `05` vs `09`. Keduanya digit yang **tidak punya aturan
pembeda**, jadi OCR salah-baca dan DB salah isi sama-sama mungkin.

**Upaya menaikkan hasil sudah diuji dan gagal:**

| Perlakuan | NIK terbaca |
|---|---|
| 200 dpi RGB (dasar) | 6/44 KTP |
| 300 dpi grayscale | 6/44 |
| 400 dpi grayscale | 6/44 |
| crop 40% atas (area NIK) | +1 |
| 600 dpi | **error** — melebihi `MaxImageDimension` OCR Windows |

Kesimpulan: masalahnya bukan resolusi, melainkan kualitas foto KTP-nya sendiri
(buram, miring, terpotong). Untuk NIK, jalur yang benar adalah meminta unggahan
ulang atau memasang language pack `id-ID`, bukan mengotak-atik render.

**NIK sebagai penebak gender** hanya dipakai sebagai pemeriksaan silang: dari
355 siswa yang NIK-nya terisi, dekode NIK setuju dengan `jkelamin` pada **323
(91%)**. Cukup untuk memvalidasi, tidak cukup untuk menimpa DB — 32 tak sepakat
dan 25 di antaranya akan mengubah `Wanita` menjadi `Pria`.

Catatan penting: **1.249 siswa tanpa `jkelamin` juga tanpa NIK sama sekali**
(kolom `nik` NULL). Jadi menebak gender dari NIK tidak bisa mengisi satu pun
dari mereka.

### Batas pencocokan nama

Nama hasil OCR sering satu kata sampah (`Insipapijr`) yang justru menghalangi
fallback ke nama arsip. Aturan yang dipakai sekarang:

- nama dokumen dianggap tak terbaca bila kurang dari 2 kata;
- pencocokan ke siswa butuh **≥2 token sama DAN rasio ≥0.8** terhadap nama yang
  lebih pendek.

Tanpa syarat rasio, `BUP_DAVID SAMUEL SAMOA` tercocokkan ke `Nataniel Samuel
David Numberi` (hanya berbagi "David Samuel"). Setelah ambang 0.8 dipasang,
kasus itu tertolak dan jumlah perbandingan turun dari 57 ke 50 — pertukaran
yang benar: 7 perbandingan hilang, 1 kecocokan salah orang lenyap.

## Menjalankan

```bash
cd server

# analisis saja (tanpa OCR, cepat)
uv run --with pymupdf python scripts/pulihkan-ocr.py --tanpa-ocr

# analisis penuh + salin kandidat yang yakin
uv run --with pymupdf python scripts/pulihkan-ocr.py --salin

# baca gender dari KTP/paspor
uv run --with pymupdf python scripts/gender-dari-identitas.py

# uji akurasi gender terhadap jkelamin yang sudah terisi
uv run --with pymupdf python scripts/uji-akurasi-gender.py

# analisis NIK: keterbacaan, validasi, kecocokan dengan DB
uv run --with pymupdf python scripts/uji-nik.py
```

Hasil OCR di-cache di `reports/cache-ocr/` (kunci: path + ukuran + mtime), jadi
menjalankan ulang skrip hanya memakan detik, bukan puluhan menit.
