# R28 — Visual 4D Waktu Report Center (PSSP Node.js)

Tanggal: 2026-12-18
Status: selesai
 predecessors: R26 (engine pivot), R27 (engine relasi)

## 1. Tujuan

R26 memberi pivot generik, R27 memberi engine relasi multi-tabel. R28
menambahkan visual 4D waktu: report bisa dilihat sebagai volume 3D yang
berjalan sepanjang periode.

## 2. Keputusan arsitektur

### 2.1 Server contract tak berubah

Server sudah bisa mengirim matriks pivot `baris × kolom` (1 dimensi baris
+ 1 dimensi kolom + ≥1 metrik). Matriks itu IS rekaman 3D:

| Sumbu | Isi |
|-------|------|
| X | entitas (label baris pivot) |
| Y | nilai metrik (tinggi batang) |
| Z | periode (label kolom pivot) |

Menambah sumbu waktu eksplisit di server berarti menambah endpoint,
schema, dan pivot mode baru — padahal data yang dibutuhkan sudah ada.

R28 hanya menambah satu field metadata: `KolomPivot.tipe`. Tanpa itu,
klien tak bisa tahu kolom mana yang waktu (kolom `tahun_akademik`) dan
kolom mana yang kategori biasa (`jenjang`).

### 2.2 Client hanya memformat & memvisual

Server tetap mengirim angka final. Client tidak menghitung ulang metrik,
tidak menghitung ulang pivot. Client hanya:
1. me-reshape matriks pivot → daftar batang,
2. memformat angka (locale id-ID/en-GB),
3. menggambar + menganimasikan.

### 2.3 kolom pivot = sumbu waktu (animasi)

Kolom pivot diperlakukan sebagai sumbu Z regardless of tipenya. Kolom
bertipe `tahun`/`tanggal` adalah sumbu waktu kronologis; kolom kategori
biasia tetap bisa jadi sumbu Z diskret.

Kronologisitas dijamin server (kolom pivot terurut), bukan ditebak client.

## 3. Kontrak

### 3.1 Server

```ts
interface KolomPivot {
  field: string;
  label: string;
  labelEn: string;
  sisi?: 'native' | 'naik' | 'anak' | 'katalog';
  tipe?: TipeLogisField;   // BARU — R28
  nilai: string[];
}
```

Nilai `tipe` diambil dari metadata field yang sama seperti dimensi baris.

### 3.2 Client — `ChartWaktu4D`

Fungsi murni (bisa diuji tanpa browser):

```ts
export function batangDariPivot(hasil: HasilPivot): Batang4D[]
```

Aturan:
- `null` = tak ada baris ⇒ tak jadi batang (BUKAN batang tinggi 0),
- `0` = nilai nyata nol ⇒ tetap jadi batang,
- urutan: baris pivot dulu, lalu kolom pivot,
- tanpa dimensi kolom ⇒ tak ada sumbu Z ⇒ hasil kosong.

Komponen:
- scene three.js (React Three Fiber): batang 3D, label entitas (X),
  label periode (Z), lantai penanda frame aktif,
- slider waktu (MUI Slider) memetakan indeks kolom,
- tombol play/pause: maju 1 kolom per detik, wrap-around,
- fallback: WebGL tak tersedia ⇒ pesan, bukan crash,
- hover batang ⇒ tooltip label + nilai terformat.

## 4. Dimensi waktu yang tersedia

Kolom pivot bertipe `tahun` di registry:

| Dataset | Field | Periode |
|---------|-------|---------|
| `pembayaran` | `tahun_akademik` | 2016–2026 |
| `dokumen_upload` | `tahun_akademik` | — |
| `alumni` | `tahun_wisuda` | — |
| `indeks_akademik` | `tahun_akademik` | — |

## 5. Temuan verifikasi

### 5.1 Dimensi geografis snapshot bisa basi

Query `pembayaran` dengan dimensi `provinsi` (snapshot kolom
`pembayaran.provinsi`) menghasilkan label "Provinsi Papua Induk" untuk
950 baris yang `siswa.provinsi`-nya sudah "Provinsi Papua". Nama pra-
pemekaran masih tertinggal di snapshot.

Dampak: pivot menampilkan label yang tak cocok dengan master wilayah
sekarang. Fix: pakai alamat relasi `siswa.provinsi` (R27) untuk dimensi
geografis. Ditemukan saat row-scope check gagal — bukan saat happy path.

### 5.2 Default dimensi baris menghalangi kolom waktu

`ReportCenterPage` defaultkan dimensi baris = `dimensi[0].alamat`. Untuk
`pembayaran` itu `tahun_akademik`, sehingga field waktu terkunci di baris
dan tak muncul sebagai pilihan kolom.

Bukan bug — UI valid (kolom & baris saling eksklusif). Tapi alur
"pilih 4D Waktu" jadi membingungkan. Fix: dokumentasikan di spec; default
tidak diubah karena mengubahnya menyentuh perilaku report yang sudah
dipakai pengguna.

## 6. Verifikasi

| Cek | Hasil |
|-----|-------|
| Server unit+integration | 451/451 (51 file) |
| Web unit | 552/552 (69 file) |
| Typecheck server | 0 error |
| Typecheck web | 0 error |
| Build root | LOLOS |
| Lint | 0 error (warning lama di `upload.service.ts`, `inisial`, `FolderOpenOutlinedIcon`) |
| `verify-report-waktu.mjs` (live) | 8/8 |
| `e2e-check.mjs` (live) | 21/21 |
| Visual parity | 59 deviasi = identik dengan baseline (pre-existing) |
| Browser E2E | chart render (WebGL aktif, 967 warna unik di area chart), slider 0..6, animasi maju 0→1 |

## 7. Batasan (ponytail)

- `ponytail:` animasi satu frame/detik, linear, tanpa easing. Naikkan
  interval + easing kalau ada kebutuhan "slow motion".
- `ponytail:` volume 3D bisa jadi padat di atas ~30 entitas × 12
  periode. Tambahkan agregasi per entitas (top-N) kalau data real
  surpass batas itu.
- `ponytail:` label periode digambar per batang (bukan per sumbu),
  jadi label bisa tumpang tindih pada kombinasi label panjang. Future:
  pindahkan ke label sumbu tunggal.
- `ponytail:` kolom pivot maksimal 1 (kontrak R26). Sumbu waktu
  multi-lapis (tahun × semester) belum didukung — butuh pivot mode
  baru di server.
