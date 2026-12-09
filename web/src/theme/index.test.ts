import { describe, it, expect } from 'vitest';
import { theme } from './index';
import { LEGACY, LEGACY_FONT_FAMILY } from './legacyTokens';

/**
 * Kontrak theme:
 * - font family PERSIS stack legacy (tanpa Inter),
 * - primary = Cerulean `#2FA4E7`,
 * - radius global 4px (bukan 12),
 * - body text `#495057`.
 */
describe('theme legacy parity', () => {
  it('font family tidak memuat Inter dan persis stack legacy', () => {
    expect(theme.typography.fontFamily).toBe(LEGACY_FONT_FAMILY);
    expect(theme.typography.fontFamily).not.toContain('Inter');
  });

  it('primary memakai Cerulean legacy', () => {
    expect(theme.palette.primary.main).toBe(LEGACY.primary);
    expect(theme.palette.primary.main).toBe('#2FA4E7');
  });

  it('radius global 4px sesuai BS4', () => {
    expect(theme.shape.borderRadius).toBe(4);
  });

  it('warna teks body #495057', () => {
    expect(theme.palette.text.primary).toBe(LEGACY.bodyText);
  });

  it('h1..h6 memakai warna & weight legacy', () => {
    expect(theme.typography.h4.color).toBe(LEGACY.primary);
    expect(theme.typography.h4.fontWeight).toBe(500);
    expect(theme.typography.h4.fontSize).toBe('1.5rem');
  });
});
