import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Test pemilihan backend penyimpanan.
 *
 * Yang diuji: env menentukan backend, dan `s3` tanpa kredensial HARUS
 * gagal cepat (bukan diam-diam jatuh ke disk — itu berisiko berkas
 * tersimpan di tempat yang tak diharapkan tanpa jejak).
 *
 * `vi.resetModules()` + import ulang dipakai karena env dibaca saat modul
 * dimuat.
 */

/** Muat ulang modul upload.service dengan env yang ditentukan. */
async function muatUlang(env: Record<string, string | undefined>) {
  vi.resetModules();
  const simpan = { ...process.env };
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return await import('../../src/services/upload.service');
  } finally {
    process.env = simpan;
  }
}

describe('pemilihan backend penyimpanan', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('default = disk', async () => {
    const mod = await muatUlang({
      STORAGE_BACKEND: undefined,
      RUSTFS_ENDPOINT: undefined,
      RUSTFS_ACCESS_KEY: undefined,
      RUSTFS_SECRET_KEY: undefined,
    });
    expect(mod.STORAGE_BACKEND).toBe('disk');
    expect(mod.klienObjectStorage()).toBeNull();
  });

  it('s3 tanpa kredensial melempar STORAGE_NOT_CONFIGURED', async () => {
    const mod = await muatUlang({
      STORAGE_BACKEND: 's3',
      RUSTFS_ENDPOINT: undefined,
      RUSTFS_ACCESS_KEY: undefined,
      RUSTFS_SECRET_KEY: undefined,
    });
    expect(mod.STORAGE_BACKEND).toBe('s3');
    // Kode error ada di `.code`, bukan di pesan.
    let tertangkap: unknown;
    try {
      mod.klienObjectStorage();
    } catch (e) {
      tertangkap = e;
    }
    expect((tertangkap as { code?: string })?.code).toBe('STORAGE_NOT_CONFIGURED');
  });

  it('s3 dengan kredensial lengkap menghasilkan klien', async () => {
    const mod = await muatUlang({
      STORAGE_BACKEND: 's3',
      RUSTFS_ENDPOINT: 'http://127.0.0.1:9000',
      RUSTFS_ACCESS_KEY: 'AKIDEXAMPLE',
      RUSTFS_SECRET_KEY: 'secret',
      RUSTFS_BUCKET: 'pssp-dokumen',
    });
    expect(mod.klienObjectStorage()).not.toBeNull();
  });

  it('isPlainFilename menolak path traversal', async () => {
    const mod = await muatUlang({ STORAGE_BACKEND: undefined });
    expect(mod.isPlainFilename('a.pdf')).toBe(true);
    expect(mod.isPlainFilename('../a.pdf')).toBe(false);
    expect(mod.isPlainFilename('dir/a.pdf')).toBe(false);
    expect(mod.isPlainFilename('..\\a.pdf')).toBe(false);
    expect(mod.isPlainFilename('')).toBe(false);
  });

  it('readUpload menolak path di luar uploads/', async () => {
    const mod = await muatUlang({ STORAGE_BACKEND: undefined });
    expect(await mod.readUpload('../../etc/passwd')).toBeNull();
    expect(await mod.readUpload('C:/Windows/win.ini')).toBeNull();
  });
});
