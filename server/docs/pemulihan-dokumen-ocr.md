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

## Menjalankan

```bash
cd server

# analisis saja (tanpa OCR, cepat)
uv run --with pymupdf python scripts/pulihkan-ocr.py --tanpa-ocr

# analisis penuh + salin kandidat yang yakin
uv run --with pymupdf python scripts/pulihkan-ocr.py --salin

# baca gender dari KTP/paspor
uv run --with pymupdf python scripts/gender-dari-identitas.py
```

Hasil OCR di-cache di `reports/cache-ocr/` (kunci: path + ukuran + mtime), jadi
menjalankan ulang skrip hanya memakan detik, bukan puluhan menit.
