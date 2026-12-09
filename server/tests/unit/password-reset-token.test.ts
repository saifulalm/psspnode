import { describe, it, expect } from 'vitest';
import {
  generateResetToken,
  hashResetToken,
  buildResetUrl,
  PASSWORD_RESET_TTL_MS,
  PASSWORD_EXPIRE_AFTER_RESET_MS,
} from '../../src/services/password-reset.service';

/**
 * Kontrak dasar token reset password.
 *
 * Fokus test ini adalah nilai yang DIJAMIN: token acak, hash SHA-256
 * deterministik, URL tautan yang bisa dipakai user, serta TTL 1 hari
 * (paritas legacy `format_date("+1day")`).
 */
describe('token reset password', () => {
  it('token acak panjangnya 64 karakter hex dan berbeda antar pemanggilan', () => {
    const a = generateResetToken();
    const b = generateResetToken();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
  });

  it('hash token bersifat deterministik dan 64 karakter hex', () => {
    expect(hashResetToken('abc')).toBe(hashResetToken('abc'));
    expect(hashResetToken('abc')).toMatch(/^[0-9a-f]{64}$/);
    expect(hashResetToken('abc')).not.toBe(hashResetToken('abd'));
  });

  it('hash token berbeda dari token mentah', () => {
    const token = generateResetToken();
    expect(hashResetToken(token)).not.toBe(token);
  });

  it('URL reset memuat key, email, dan user ter-URL-encode', () => {
    const url = buildResetUrl('TOK', 'a@b.co', 'Budi Santoso');
    expect(url).toContain('/passwordmanager/updatepassword?key=TOK');
    expect(url).toContain('email=a%40b.co');
    expect(url).toContain('user=Budi%20Santoso');
  });

  it('TTL reset 1 hari dan masa berlaku password 3 bulan', () => {
    expect(PASSWORD_RESET_TTL_MS).toBe(24 * 60 * 60 * 1000);
    // Legacy `format_date("3 months")` ≈ 90 hari.
    expect(PASSWORD_EXPIRE_AFTER_RESET_MS).toBe(90 * 24 * 60 * 60 * 1000);
  });
});
