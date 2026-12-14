# R25 — Dashboard Analisis & Demografi Penerima Beasiswa

Spec: `docs/superpowers/specs/2026-12-14-pssp-r25-dashboard-analisis-demografi-design.md`
Audit asal: `docs/audit/2026-12-14-audit-dashboard-analisis-demografi.md`
Status: **selesai 2026-12-14**

## Ringkasan

Halaman `/analysis` **diganti total** (keputusan pemilik proyek) menjadi
"Dashboard Analisis & Demografi": header + filter bar 8 dropdown, 5 KPI,
2 peta interaktif, 3 panel demografi, 2 panel akademik/keberlanjutan.

Isi lama R21 (lembar analisis per provinsi + drill-down + insights) **dipindah**
ke `/analysis/provinsi` — tak dihapus. Sidebar dapat item baru "Lembar Provinsi".

## Yang dibuat

| Artefak | Isi |
|---|---|
| `server/src/services/dashboard.demografi.service.ts` | Service payload terpadu (1.109 baris): KPI, peta, panel, opsi filter, semua DALAM row-scope |
| `server/tests/unit/dashboard-demografi.test.ts` | Uji unit service |
| `server/src/controllers/dashboard.controller.ts` | `dashboardDemografiHandler` |
| `server/src/routes/dashboard.routes.ts` | `GET /api/dashboard/analytics/demografi` |
| `server/src/repositories/query.schema.ts` | `dashboardDemografiQuerySchema` (8 filter) |
| `web/src/features/analysis/demografi/*` | 20 modul: halaman, header, filter bar, KPI, 5 panel, 2 peta, util |
| `web/scripts/build-peta-demografi.mjs` | Generator asset peta (GeoJSON → titik + dunia) |
| `web/public/geo/kabupaten-titik.json`, `world-50m.json` | Asset hasil generator (di-commit) |
| `web/src/i18n/kamus.ts` | ±70 kunci `demografi.*` (id + en) + `nav.analysisProvinsi` |

## Ruling R25

- **`/analysis` diganti total; isi lama dipindah ke `/analysis/provinsi`.**
  ACL tetap `v_analysis` untuk keduanya ⇒ tak ada perubahan hak akses.
- **Satu endpoint untuk semua angka.** 8 filter punya satu jalur perhitungan
  (`hitungLembar`); tak ada panel yang menghitung sendiri.
- **Satuan eksplisit lewat payload `basis`.** KPI "penerima" = peserta unik
  (1.622); panel = baris `beasiswa` (1.702). 62 peserta punya >1 baris.
  UI menyebut satuan per panel.
- **Sumber wilayah = relasi `siswa`**, bukan snapshot `beasiswa.*` (bisa basi).
  Filter geografi menyaring relasi ⇒ KPI & panel konsisten.
- **Filter `provinsi` menyaring DUA ejaan** ("Papua" + "Provinsi Papua") ⇒
  `provinsi=Papua` = 851 peserta / 899 baris (bukan 4 peserta).
- **Ekspor PDF + CSV dibangun di KLIEN** (ruling permanen R23) ⇒ label ikut
  bahasa topbar. Tanpa dependensi baru: `laporanPdf.ts` + `unduhCsv`.
- **Tak ada perubahan ACL, tak ada tabel baru.**

## Jebakan khas PSSP (R25) — baca sebelum redesign berikutnya

- **Orientasi ring GeoJSON tak seragam = peta rusak diam-diam.**
  `web/public/geo/indonesia-provinsi.json` punya 32 fitur ring luar positif dan
  6 fitur (semua Papua) negatif ⇒ `d3-geo` membaca yang negatif sebagai
  LUBANG. Gejala: `path.bounds()` ±3.500 px (bukan ±40), di layar hanya Papua
  yang tampil, Sumatra/Jawa terpotong. Fix: `geoPerbaikan.ts`
  (`perbaikiOrientasiRing`) — balik HANYA ring yang menyimpang.
  Verifikasi: `path.bounds()` per fitur ⇒ 0 anomali.
- **Filter `TIPADM` di GeoJSON kab/kota terbalik.** Feature KABUPATEN punya
  `TIPADM=1`, KOTA `TIPADM=2` — membuang `TIPADM=1` membuang seluruh regency.
  Buang hanya `TIPADM` 0/999 atau geometri null.
- **Kata kunci status keberlanjutan HARUS diuji ke data, bukan dikarang.**
  Wordlist awal (cuti/tunda/suspend + evaluasi/perpanjang/periksa/review di
  `catatan_status_siswa`) ⇒ 0 baris untuk 2 dari 5 kategori. Isi sebenarnya:
  `catatan_status_siswa` memuat narasi ("DO", "pulang ke Indonesia", "tidak
  aktif karena tunggakan"); jejak EVALUASI ada di `hasil_evaluasi`/`keterangan`
  ("… (dievaluasi 30 Januari 2025)"). Sumber kata kunci dipindahkan ke kolom
  yang memang memuatnya ⇒ Wisuda/Lulus 344, Aktif Studi 568, Cuti/Penangguhan
  94, Perpanjangan/Evaluasi 49, Belum Terdata 647.
- **`kelulusan_tepat_waktu` dipakai langsung**, bukan diturunkan dari
  `tahun_akhir - tahun_dimulai`. Enum (Ya/Tidak) TIDAK sama dengan durasi
  (141 baris ber-enum "Ya" punya durasi 5 tahun) ⇒ hitung ulang = "Tidak" untuk
  hampir semua baris.
- **`_count` dari `groupBy` Prisma bisa berupa `true` ATAU objek
  `{ _all: n }`** — akses `_count?._all` bisa `undefined` ⇒ angka NaN.
  Pakai helper `jumlahBaris()` di service.
- **Recharts butuh `ResponsiveContainer` + ukuran terukur.** Di jsdom, mock
  `ResizeObserver` & ukuran 0×0, kalau tidak chart tak dirender.
- **`react-simple-maps` butuh DOM terukur** — `ComposableMap` gagal di jsdom.
  Logika murni (resolver nama, orientasi ring) dipisah ke modul `.ts` supaya
  bisa diuji tanpa render.
- **Taksonomi label perlu peta terjemahan sendiri.** Label server tetap
  Bahasa Indonesia ("Wisuda/Lulus", "Aktif Studi", "Sangat Memuaskan") ⇒
  mode EN akan campuran dua bahasa di panel/legenda/ekspor.
  `labelTaksonomi.ts` memetakan label → kunci i18n; dipakai UI, PDF, dan CSV.
- **Kunci i18n hilang = RAW KEY, tak tertangkap test mana pun.** `t()` jatuh
  ke `kamus[kunci] ?? kunci` ⇒ verifikasi di artefak nyata (PDF/CSV/browser).
- **Paket GeoJSON & asset besar di-commit** (bukan di-download saat runtime)
  supaya deterministik & offline.

## Verifikasi R25 akhir

- lint **0 error** (3 warning pre-existing) · server **46 file / 402 test** ·
  web **65 file / 528 test** · build web LOLOS · build server LOLOS ·
  db:seed OK.
- API `GET /api/dashboard/analytics/demografi` → 200, 8.436 byte.
- Angka admin tanpa filter: penerima 1.622 · baris 1.702 · negara 17 ·
  universitas 283 · provinsi 8 · kab/kota 36.
- Filter `provinsi=Papua` → 851 peserta / 899 baris / 14 negara / 11 kab/kota.
- Filter `provinsi=Papua&kabkota=Jayapura` → 215 peserta / 236 baris / 1 kab/kota.
- e2e **21/21** · verify:seed LOLOS · **visual-parity "Tidak ada deviasi
  visual"** (2 halaman: `login`, `passwordmanager`) · tabel `pssp_v2` = **28**.
- Browser (admin, ID & EN): 5 KPI, 2 peta (choropleth dunia 241 path, nusantara
  38 path + 34 bubble), 5 panel, filter bar, halaman lama `/analysis/provinsi`
  utuh — 0 error console, tanpa raw key.

## Commit

- `aa1e1bf` feat(web): dashboard analisis & demografi (ganti total /analysis)
- `f7e5bd4` fix(web): terjemahkan label KPI dashboard demografi (hilangkan
  jargon "Distinct" di mode ID)
