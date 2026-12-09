import { GlobalStyles } from '@mui/material';
import { MODERN_ANIM } from '../../theme/modernTokens';

/**
 * Keyframe animasi global R12.
 *
 * Satu-satunya tempat keyframe didaftarkan — dipakai bersama oleh
 * `ModernPage`, wizard peserta, dan drawer profil beasiswa.
 *
 * Kenapa `GlobalStyles` dan bukan file CSS terpisah:
 * - halaman redesign berada DI DALAM subtree `ModernPage` (ThemeProvider
 *   bersarang), sehingga style ini tidak bocor ke halaman paritas legacy;
 * - tidak perlu menambah file CSS baru ke pipeline Vite.
 *
 * Animasi sengaja SINGKAT (≤320ms) dan memakai `easeOut` — supaya
 * terasa "instan", tidak menunda urutan kerja pengguna.
 */

/** Isi blok keyframe. */
const KEYFRAMES = `
@keyframes ${MODERN_ANIM.fadeUp} {
  from { opacity: 0; transform: translateY(12px); }
  to   { opacity: 1; transform: translateY(0); }
}
@keyframes ${MODERN_ANIM.fadeIn} {
  from { opacity: 0; transform: translateX(-10px); }
  to   { opacity: 1; transform: translateX(0); }
}
@keyframes ${MODERN_ANIM.scaleIn} {
  from { opacity: 0; transform: scale(0.96); }
  to   { opacity: 1; transform: scale(1); }
}
`;

/**
 * Menyuntikkan definisi keyframe ke `<head>`.
 *
 * @param props Props (tidak dipakai — komponen ini purely deklaratif).
 */
export function ModernAnimations() {
  return <GlobalStyles styles={KEYFRAMES} />;
}
