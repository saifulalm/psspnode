import { describe, expect, it } from 'vitest';
import { S3Client, s3DariEnv } from '../../src/lib/s3-client';

/**
 * Uji end-to-end terhadap RustFS / S3 SUNGGUHAN.
 *
 * Test ini DILEWATI bila env storage belum diisi, jadi aman dijalankan di
 * CI tanpa server. Untuk menjalankannya:
 *
 *   RUSTFS_ENDPOINT=http://127.0.0.1:9000 \
 *   RUSTFS_ACCESS_KEY=... RUSTFS_SECRET_KEY=... \
 *   npx vitest run tests/integration/s3-e2e.test.ts
 */

const klien = s3DariEnv();
const bucket = process.env.RUSTFS_BUCKET ?? 'pssp-dokumen';
const prefix = `uji-${Date.now()}`;

describe.skipIf(!klien)('S3 end-to-end (RustFS sungguhan)', () => {
  it('membuat bucket, menulis, membaca, mendaftar, menghapus', async () => {
    const k = klien as S3Client;

    await k.createBucket(bucket);
    expect(await k.bucketExists(bucket)).toBe(true);

    const key = `${prefix}/halo.txt`;
    const isi = Buffer.from('halo pssp — uji tulis baca');
    await k.putObject(key, isi, 'text/plain');

    // Isi harus identik byte-per-byte.
    const dibaca = await k.getObject(key);
    expect(dibaca.equals(isi)).toBe(true);

    const info = await k.headObject(key);
    expect(info?.size).toBe(isi.length);

    const daftar = await k.listObjects(prefix);
    expect(daftar).toContain(key);

    await k.deleteObject(key);
    expect(await k.headObject(key)).toBeNull();
  });

  it('menolak kredensial salah dengan S3Error', async () => {
    const salah = new S3Client({
      endpoint: process.env.RUSTFS_ENDPOINT as string,
      accessKeyId: 'kunci-salah',
      secretAccessKey: 'rahasia-salah',
      bucket,
    });
    await expect(salah.putObject(`${prefix}/x.txt`, Buffer.from('x'))).rejects.toThrow();
  });
});
