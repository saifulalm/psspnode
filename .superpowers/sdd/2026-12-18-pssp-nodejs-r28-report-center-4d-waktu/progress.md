# Progress — R28 Report Center Visual 4D Waktu

Tanggal: 2026-12-18
Status: **selesai**
Commit: (lihat `git log -1`)

## Ringkasan

Visual 4D waktu ditambahkan ke Report Center tanpa mengubah kontrak
server. Matriks pivot `baris × kolom` yang sudah ada dibaca sebagai
volume 3D: X = entitas, Y = nilai metrik, Z = periode. Klien reshaping
matriks → batang, lalu menggambar dengan three.js + slider/animasi.

## File

### Baru
- `server/scripts/verify-report-waktu.mjs` — verifikasi live 8 pemeriksaan
- `web/src/features/reports/chart/ChartWaktu4D.tsx` — komponen chart 4D
- `web/src/features/reports/chart/ChartWaktu4D.test.ts` — 5 test reshaping
- `docs/superpowers/specs/2026-12-18-pssp-r28-report-center-4d-waktu-design.md`
- `docs/superpowers/plans/2026-12-18-pssp-r28-report-center-4d-waktu.md`

### Diubah
- `server/src/services/reports.query.service.ts` — `KolomPivot.tipe`
- `server/tests/integration/reports.test.ts` — 1 test tipe kolom pivot
- `web/src/features/reports/reportData.ts` — `KolomPivot.tipe`, `JenisChart` + `waktu4d`
- `web/src/features/reports/PanelBuilder.tsx` — label chart 4D
- `web/src/features/reports/ReportCenterPage.tsx` — render chart 4D

## Temuan

1. **Snapshot geografis bisa basi** — `pembayaran.provinsi` masih berisi
   "Provinsi Papua Induk" (nama pra-pemekaran) untuk 950 baris yang
   `siswa.provinsi`-nya sudah "Provinsi Papua". Ditemukan saat row-scope
   check gagal, bukan di happy path. Fix: pakai alamat relasi
   `siswa.provinsi`.
2. **Default dimensi baris mengunci field waktu** — default `dimensi[0]`
   untuk `pembayaran` = `tahun_akademik`, jadi field waktu tak muncul
   sebagai pilihan kolom sampai chip baris dihapus. Bukan bug; alur
   didokumentasikan di spec.

## Verifikasi

| Cek | Hasil |
|-----|-------|
| Server suite | 451/451 (51 file) |
| Web suite | 552/552 (69 file) |
| Typecheck server | 0 error |
| Typecheck web | 0 error |
| Build root | LOLOS |
| Lint | 0 error, 3 warning pre-existing |
| verify-report-waktu (live) | 8/8 |
| e2e-check (live) | 21/21 |
| Visual parity | 59 deviasi, identik baseline (pre-existing) |
| Browser E2E | canvas WebGL 710×374, 967 warna unik di area chart, slider 0..6, animasi 0→1 |

## Batasan

- `ponytail:` 1 frame/detik, tanpa easing.
- `ponytail:` padat di atas ~30 entitas × 12 periode.
- `ponytail:` label periode digambar per batang (bisa tumpang tindih).
- `ponytail:` kolom pivot maks 1 ⇒ sumbu waktu multi-lapis belum didukung.
