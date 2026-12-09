import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { loginAgent, csrfHeaders } from '../helpers/api';
import { resetDatabase, createUser, createSiswa, uniqueEmail } from '../helpers/db';
import {
  MAX_PHOTO_BYTES,
  UPLOAD_DIRS,
  resolveUploadPath,
  resolveUploadRelativePath,
  toUploadRelativePath,
} from '../../src/services/upload.service';

/**
 * Test integrasi modul upload berkas.
 *
 * Cakupan:
 * - unggah foto profil siswa → kolom `profilephoto` (DB `profielephoto`),
 * - penolakan tipe berkas & berkas terlalu besar,
 * - nama berkas dibuat server (path traversal mustahil),
 * - serving berkas butuh login + row-scope check,
 * - proteksi path traversal pada endpoint serve.
 */

const app = buildApp();

/** Email admin uji. */
let adminEmail: string;
/** Email user provinsi uji. */
let provinsiEmail: string;

beforeAll(async () => {
  await resetDatabase();
  adminEmail = uniqueEmail('admin-upload');
  provinsiEmail = uniqueEmail('prov-upload');

  // User dibuat SEKALI — `beforeEach` hanya menghapus tabel `siswa`.
  await createUser({ email: adminEmail, password: 'Rahasia123!', roles: 'administrator' });
  await createUser({
    email: provinsiEmail,
    password: 'Rahasia123!',
    roles: 'provinsi',
    provinsi: 'Papua',
  });
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

beforeEach(async () => {
  await prisma.siswa.deleteMany();
});

/** PNG 1×1 piksel yang sah (magic bytes PNG). */
const PNG_SIKIL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('Upload — foto profil siswa', () => {
  it('menyimpan foto dan menulis path relatif ke kolom profilephoto', async () => {
    const siswaId = await createSiswa({
      nama: 'Taufik Hidayat',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    const response = await agent
      .post(`/api/uploads/siswa/${siswaId}/photo`)
      .set(csrfHeaders(csrfToken))
      .attach('photo', PNG_SIKIL, { filename: 'foto.png', contentType: 'image/png' });

    expect(response.status).toBe(201);
    expect(response.body.data.profilephoto).toMatch(/^uploads\/photos\/[a-f0-9]{32}\.png$/);

    // Berkas benar-benar tersimpan di disk.
    const mutlak = resolveUploadRelativePath(response.body.data.profilephoto as string);
    expect(mutlak).not.toBeNull();
    expect(existsSync(mutlak as string)).toBe(true);
  });

  it('menolak tipe berkas yang tidak diizinkan', async () => {
    const siswaId = await createSiswa({
      nama: 'Umar Fahmi',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    const response = await agent
      .post(`/api/uploads/siswa/${siswaId}/photo`)
      .set(csrfHeaders(csrfToken))
      .attach('photo', Buffer.from('#!/bin/sh\necho hacked'), {
        filename: 'jahat.sh',
        contentType: 'application/x-sh',
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
  });

  it('menolak berkas yang melebihi batas ukuran', async () => {
    const siswaId = await createSiswa({
      nama: 'Vina Larasati',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
    });

    const besar = Buffer.alloc(MAX_PHOTO_BYTES + 1024, 0x41);

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    const response = await agent
      .post(`/api/uploads/siswa/${siswaId}/photo`)
      .set(csrfHeaders(csrfToken))
      .attach('photo', besar, { filename: 'besar.png', contentType: 'image/png' });

    expect([400, 413]).toContain(response.status);
  });

  it('menolak unggah ke siswa di luar wilayah user', async () => {
    const siswaMaluku = await createSiswa({
      nama: 'Wulan Puspita',
      email: uniqueEmail('siswa'),
      provinsi: 'Maluku',
    });

    const { agent, csrfToken } = await loginAgent(app, provinsiEmail, 'Rahasia123!');
    const response = await agent
      .post(`/api/uploads/siswa/${siswaMaluku}/photo`)
      .set(csrfHeaders(csrfToken))
      .attach('photo', PNG_SIKIL, { filename: 'foto.png', contentType: 'image/png' });

    expect(response.status).toBe(403);
  });
});

describe('Upload — proteksi path traversal', () => {
  it('resolveUploadPath menolak nama berkas berisi path', () => {
    expect(resolveUploadPath('../../config.php')).toBeNull();
    expect(resolveUploadPath('a/b.jpg')).toBeNull();
    expect(resolveUploadPath('..\\..\\windows\\system32')).toBeNull();
    expect(resolveUploadPath('')).toBeNull();
  });

  it('toUploadRelativePath menolak path di luar folder uploads', () => {
    expect(toUploadRelativePath('uploads/photos/a.jpg')).toBe('uploads/photos/a.jpg');
    expect(toUploadRelativePath('/etc/passwd')).toBeNull();
    expect(toUploadRelativePath('https://example.com/foto.jpg')).toBeNull();
    expect(toUploadRelativePath(null)).toBeNull();
  });

  it('endpoint serve menolak nama berkas path traversal', async () => {
    const { agent } = await loginAgent(app, adminEmail, 'Rahasia123!');

    const response = await agent.get('/api/uploads/..%2F..%2Fpackage.json');

    // 400 (nama tak valid) atau 404 (tak ditemukan) — yang penting BUKAN 200
    // yang membocorkan isi berkas di luar folder unggahan.
    expect([400, 404]).toContain(response.status);
  });
});

describe('Upload — serve berkas', () => {
  it('menolak permintaan tanpa login', async () => {
    const response = await request(app).get('/api/uploads/apa-saja.jpg');

    expect(response.status).toBe(401);
  });

  it('menolak berkas milik peserta di luar wilayah user', async () => {
    const admin = await loginAgent(app, adminEmail, 'Rahasia123!');
    const siswaMaluku = await createSiswa({
      nama: 'Yuni Shara',
      email: uniqueEmail('siswa'),
      provinsi: 'Maluku',
    });

    const unggah = await admin.agent
      .post(`/api/uploads/siswa/${siswaMaluku}/photo`)
      .set(csrfHeaders(admin.csrfToken))
      .attach('photo', PNG_SIKIL, { filename: 'foto.png', contentType: 'image/png' });

    const namaBerkas = (unggah.body.data.profilephoto as string).split('/').pop() as string;

    const { agent } = await loginAgent(app, provinsiEmail, 'Rahasia123!');
    const response = await agent.get(`/api/uploads/${namaBerkas}`);

    expect(response.status).toBe(403);
  });

  it('menyajikan berkas milik peserta di dalam wilayah user', async () => {
    const admin = await loginAgent(app, adminEmail, 'Rahasia123!');
    const siswaPapua = await createSiswa({
      nama: 'Zaki Firmansyah',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
    });

    const unggah = await admin.agent
      .post(`/api/uploads/siswa/${siswaPapua}/photo`)
      .set(csrfHeaders(admin.csrfToken))
      .attach('photo', PNG_SIKIL, { filename: 'foto.png', contentType: 'image/png' });

    const namaBerkas = (unggah.body.data.profilephoto as string).split('/').pop() as string;

    const { agent } = await loginAgent(app, provinsiEmail, 'Rahasia123!');
    const response = await agent.get(`/api/uploads/${namaBerkas}`);

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('image/png');
  });
});

describe('Upload — folder penyimpanan', () => {
  it('folder unggahan berada di luar git (diabaikan .gitignore)', () => {
    // Folder dibuat saat unggahan pertama; yang dicek di sini adalah
    // konfigurasi path-nya supaya tak pernah jatuh ke dalam repo.
    expect(UPLOAD_DIRS.photo).toBe('uploads/photos');
    expect(UPLOAD_DIRS.file).toBe('uploads/files');
    expect(path.isAbsolute(UPLOAD_DIRS.photo)).toBe(false);
  });
});

describe('Upload — pembersihan berkas lama', () => {
  it('berkas lama dihapus saat foto diganti', async () => {
    const siswaId = await createSiswa({
      nama: 'Ayu Lestari',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');

    const pertama = await agent
      .post(`/api/uploads/siswa/${siswaId}/photo`)
      .set(csrfHeaders(csrfToken))
      .attach('photo', PNG_SIKIL, { filename: 'foto.png', contentType: 'image/png' });

    const pathLama = resolveUploadRelativePath(
      pertama.body.data.profilephoto as string,
    ) as string;
    expect(existsSync(pathLama)).toBe(true);

    await agent
      .post(`/api/uploads/siswa/${siswaId}/photo`)
      .set(csrfHeaders(csrfToken))
      .attach('photo', PNG_SIKIL, { filename: 'foto2.png', contentType: 'image/png' });

    // Berkas lama tak boleh menggantung di disk.
    expect(existsSync(pathLama)).toBe(false);
  });
});

// Pembersihan akhir — hanya folder unggahan SEMENTARA milik test
// (`UPLOAD_ROOT` di vitest.config.ts). Jangan pernah menghapus
// `server/uploads`, karena itu aset aplikasi sungguhan.
afterAll(async () => {
  const root = process.env.UPLOAD_ROOT;
  if (root && path.resolve(root) !== path.resolve(process.cwd(), 'uploads')) {
    rmSync(root, { recursive: true, force: true });
  }
});
