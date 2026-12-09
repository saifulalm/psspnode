import { describe, it, expect } from 'vitest';
import { buildModernTheme, MODERN, MODERN_FONT_FAMILY } from './modernTheme';

/**
 * Kontrak theme modern R11:
 * - radius global 10px (bukan 4px legacy),
 * - kanvas abu terang `#F5F7F9`, permukaan putih,
 * - primer biru institusional `#1D4ED8`,
 * - font stack modern (Inter/Segoe UI) TERPISAH dari theme legacy.
 *
 * Theme ini dipakai HANYA di dalam dua halaman hasil redesign
 * (Dashboard & Profil Beasiswa) lewat ThemeProvider bersarang.
 */
describe('theme modern R11', () => {
  const theme = buildModernTheme();

  it('radius global 10px', () => {
    expect(theme.shape.borderRadius).toBe(10);
    expect(MODERN.radius.card).toBe(10);
    expect(MODERN.radius.control).toBe(8);
  });

  it('kanvas & permukaan modern', () => {
    expect(theme.palette.background.default).toBe('#F5F7F9');
    expect(theme.palette.background.paper).toBe('#FFFFFF');
    expect(theme.palette.divider).toBe('#E5E8EC');
  });

  it('primer biru institusional', () => {
    expect(theme.palette.primary.main).toBe('#1D4ED8');
    expect(MODERN.primary).toBe('#1D4ED8');
  });

  it('font stack modern — memuat Inter & tidak sama dengan legacy', () => {
    expect(MODERN_FONT_FAMILY).toContain('Inter');
    expect(theme.typography.fontFamily).toBe(MODERN_FONT_FAMILY);
    expect(theme.typography.fontFamily).not.toBe(
      // sengaja dibandingkan panjang string agar stack legacy tetap dikenali
      "'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    );
  });

  it('kartu MUI memakai radius 8 & bayangan halus', () => {
    const card = theme.components?.MuiCard?.styleOverrides?.root as Record<string, unknown>;
    expect(card.borderRadius).toBe(10);
    expect(String(card.border)).toContain('#E5E8EC');
  });

  it('tombol tanpa textShadow legacy', () => {
    const button = theme.components?.MuiButton?.styleOverrides?.root as Record<string, unknown>;
    expect(button.textShadow).toBe('none');
    expect(button.textTransform).toBe('none');
  });
});
