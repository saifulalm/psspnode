import { describe, it, expect, beforeAll } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { S3Client, s3DariEnv } from '../../src/lib/s3-client';
import { loginAgent, csrfHeaders } from '../helpers/api';
import { resetDatabase, createUser, createSiswa, uniqueEmail } from '../helpers/db';

/**
 * Uji integrasi jalur unggah → object storage SUNGGUHAN.
 *
 * Membuktikan berkas hasil upload benar-benar ada di RustFS/S3 (bukan
 * sekadar respons 201), dan bisa dibaca lagi lewat endpoint penyajian.
 *
 * DILEWATI bila env storage belum diisi — aman di CI tanpa server.
 *   STORAGE_BACKEND=s3 RUSTFS_ENDPOINT=... RUSTFS_ACCESS_KEY=... \
 *   RUSTFS_SECRET_KEY=... npx vitest run tests/integration/upload-s3.test.ts
 */

const aktif = process.env.STORAGE_BACKEND === 's3' && Boolean(s3DariEnv());
const bucket = process.env.RUSTFS_BUCKET ?? 'pssp-dokumen';

/** PNG 1x1 yang sah. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe.skipIf(!aktif)('unggah ke object storage (RustFS)', () => {
  const app = buildApp();
  const klien = s3DariEnv() as S3Client;
  let adminEmail: string;

  beforeAll(async () => {
    await klien.createBucket(bucket);
    await resetDatabase();
    adminEmail = uniqueEmail('admin-s3');
    await createUser({ email: adminEmail, password: 'Rahasia123!', roles: 'administrator' });
  });

  it('menyimpan foto ke bucket dan bisa dibaca lagi byte-per-byte', async () => {
    const siswaId = await createSiswa({
      nama: 'Uji Object Storage',
      email: uniqueEmail('siswa-s3'),
      provinsi: 'Papua',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');

    const unggah = await agent
      .post(`/api/uploads/siswa/${siswaId}/photo`)
      .set(csrfHeaders(csrfToken))
      .attach('photo', PNG, { filename: 'uji.png', contentType: 'image/png' });

    expect(unggah.status).toBe(201);
    const relatif = unggah.body.data.profilephoto as string;
    expect(relatif).toMatch(/^uploads\/photos\/[a-f0-9]{32}\.png$/);

    // Objek harus benar-benar ada di bucket (bukan di disk).
    const key = relatif.replace(/^uploads\//, '');
    const info = await klien.headObject(key);
    expect(info, 'objek harus ada di RustFS').not.toBeNull();
    expect(info?.size).toBe(PNG.length);

    // Ambil lagi lewat endpoint penyajian; byte harus identik.
    const nama = relatif.split('/').pop() as string;
    const ambil = await agent.get(`/api/uploads/${nama}`);
    expect(ambil.status).toBe(200);
    expect(Buffer.from(ambil.body).equals(PNG)).toBe(true);
  });
});
