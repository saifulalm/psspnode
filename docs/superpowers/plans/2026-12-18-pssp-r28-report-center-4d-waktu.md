# R28 — Visual 4D Waktu Report Center (Implementation Plan)

Tanggal: 2026-12-18
Spec: `docs/superpowers/specs/2026-12-18-pssp-r28-report-center-4d-waktu-design.md`

## Fase 1 — Kontrak server

1. `server/src/services/reports.query.service.ts`
   - `KolomPivot` += `tipe?: TipeLogisField`
   -isi `tipe` saat meta kolom pivot dibentuk
   - import `type TipeLogisField` dari `reports.dataset.ts`
2. Test: `server/tests/integration/reports.test.ts`
   - kolom `tahun_akademik` ⇒ `tipe === 'tahun'`
   - kolom `jenjang_pendidikan` ⇒ `tipe === 'teks'`

## Fase 2 — Client tipe & builder

3. `web/src/features/reports/reportData.ts`
   - `KolomPivot` += `tipe?: TipeLogisField`
   - `JenisChart` += `'waktu4d'`
   - `JENIS_CHART` += `'waktu4d'`
4. `web/src/features/reports/PanelBuilder.tsx`
   - label chart `'4D Waktu'` (ID) / `'4D Time'` (EN)

## Fase 3 — Komponen chart

5. `web/src/features/reports/chart/ChartWaktu4D.tsx` (baru)
   - `batangDariPivot()` — fungsi murni reshaping
   - `SceneWaktu()` — scene R3F
   - `ChartWaktu4D()` — wrapper + kontrol waktu
6. `web/src/features/reports/ReportCenterPage.tsx`
   - render `waktu4d` → `<ChartWaktu4D hasil={hasil} format={format} />`

## Fase 4 — Test

7. `web/src/features/reports/chart/ChartWaktu4D.test.ts` (baru)
   - reshape matriks → batang
   - `null` bukan batang
   - `0` tetap batang
   - label multi-dimensi gabungan
   - tanpa kolom pivot ⇒ kosong

## Fase 5 — Verifikasi live

8. `server/scripts/verify-report-waktu.mjs` (baru)
   - query pivot waktu nyata
   - kolom bertipe `tahun`, terurut kronologis
   - matriks >1 entitas
   - sel `null` ada
   - row-scope provinsi & siswa di jalur waktu
   - total metrik == total DB
9. Browser E2E: pilih dataset `pembayaran`, dimensi `siswa.provinsi`,
   kolom `tahun_akademik`, metrik `total_invoice`, chart `4D Waktu`
   ⇒ canvas WebGL render, slider 0..N, animasi maju.

## Fase 6 — Gate

10. `npx vitest run` (server + web), `tsc --noEmit`, `npm run build`,
    `npm run lint`, `e2e-check.mjs`.
11. `git commit`.

## Verifikasi

| Cek | Hasil |
|-----|-------|
| Server suite | 451/451 (51 file) |
| Web suite | 552/552 (69 file) |
| Typecheck server/web | 0 error |
| Build root | LOLOS |
| Lint | 0 error |
| verify-report-waktu | 8/8 |
| e2e-check | 21/21 |
| Browser E2E | chart 4D render + animasi jalan |
