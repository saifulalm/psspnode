import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { loginAgent } from '../helpers/api';

/**
 * Integrasi endpoint `GET /api/siswa/:id/unggahan`.
 *
 * Endpoint ini menautkan berkas yang benar-benar diunggah (`dokumen_upload`)
 * ke profil peserta — lengkap dengan jenjang, tahun akademik, dan IP/IPK
 * transkrip. Tanpa endpoint ini 1.451 baris unggahan di dev tak pernah tampil.
 *
 * Aturan row-scope sama dengan `GET /api/siswa/:id/dokumen`: peserta di luar
 * wilayah user menghasilkan 404, bukan array kosong.
 */

describe('GET /api/siswa/:id/unggahan', () => {
  let app: ReturnType<typeof buildApp>;

  const PASS = 'Admin123!';

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('menolak akses tanpa login', async () => {
    const response = await request(app).get('/api/siswa/1/unggahan');

    expect(response.status).toBe(401);
  });

  it('mengembalikan unggahan beserta jenjang, tahun akademik, dan IPK', async () => {
    const adminEmail = uniqueEmail('admin');
    await createUser({ email: adminEmail, password: PASS, roles: 'administrator' });

    const siswaId = await createSiswa({
      nama: 'Yuliana Wenda',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
    });

    const tipe = await prisma.dokumenTipe.create({
      data: { nama_tipe: 'Transkrip Nilai', kode_tipe: 'TRANSKRIP', is_required: true },
    });

    await prisma.dokumenUpload.createMany({
      data: [
        {
          siswa_id: BigInt(siswaId),
          document_type_id: tipe.id,
          tahun_akademik: 2023,
          semester: 'Ganjil',
          filename: 'transkrip-2023.pdf',
          original_filename: 'Transkrip 2023.pdf',
          file_path: '/uploads/transkrip-2023.pdf',
          jenjang: 'S1',
          ipk: 3.25,
          is_deleted: false,
        },
        {
          siswa_id: BigInt(siswaId),
          document_type_id: tipe.id,
          tahun_akademik: 2024,
          semester: 'Genap',
          filename: 'transkrip-2024.pdf',
          original_filename: 'Transkrip 2024.pdf',
          file_path: '/uploads/transkrip-2024.pdf',
          jenjang: 'S2',
          ip: 3.6,
          ipk: 3.4,
          is_deleted: false,
        },
        {
          siswa_id: BigInt(siswaId),
          document_type_id: tipe.id,
          tahun_akademik: 2022,
          filename: 'transkrip-terhapus.pdf',
          file_path: '/uploads/transkrip-terhapus.pdf',
          jenjang: 'S1',
          is_deleted: true,
        },
      ],
    });

    const { agent } = await loginAgent(app, adminEmail, PASS);
    const response = await agent.get(`/api/siswa/${siswaId}/unggahan`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    // Terbaru dulu.
    expect(response.body.data[0].tahun_akademik).toBe(2024);
    expect(response.body.data[0].jenjang).toBe('S2');
    expect(response.body.data[0].tipe).toBe('Transkrip Nilai');
    expect(response.body.data[0].ipk).toBe(3.4);
    expect(response.body.data[0].ip).toBe(3.6);
    expect(response.body.data[0].nama_asli).toBe('Transkrip 2024.pdf');
    expect(response.body.data[1].tahun_akademik).toBe(2023);
    expect(response.body.data[1].ipk).toBe(3.25);
  });

  it('role provinsi tidak boleh membaca unggahan siswa luar wilayah', async () => {
    const provEmail = uniqueEmail('prov');
    await createUser({
      email: provEmail,
      password: PASS,
      roles: 'provinsi',
      provinsi: 'Papua',
    });

    const siswaMaluku = await createSiswa({
      nama: 'Marina Latumahina',
      email: uniqueEmail('siswa'),
      provinsi: 'Maluku',
    });

    const tipe = await prisma.dokumenTipe.create({
      data: { nama_tipe: 'KTP', kode_tipe: 'KTP', is_required: true },
    });

    await prisma.dokumenUpload.create({
      data: {
        siswa_id: BigInt(siswaMaluku),
        document_type_id: tipe.id,
        filename: 'ktp-rahasia.pdf',
        file_path: '/uploads/ktp-rahasia.pdf',
        is_deleted: false,
      },
    });

    const { agent } = await loginAgent(app, provEmail, PASS);
    const response = await agent.get(`/api/siswa/${siswaMaluku}/unggahan`);

    expect(response.status).toBe(404);
    expect(JSON.stringify(response.body)).not.toContain('ktp-rahasia');
  });

  it('mengembalikan 404 untuk siswa yang tak ada', async () => {
    const adminEmail = (await prisma.users.findFirst({ where: { roles: 'administrator' } }))?.email;
    const { agent } = await loginAgent(app, adminEmail as string, PASS);

    const response = await agent.get('/api/siswa/999999/unggahan');

    expect(response.status).toBe(404);
  });

  it('mengembalikan array kosong bila siswa ada tapi belum punya unggahan', async () => {
    const adminEmail = (await prisma.users.findFirst({ where: { roles: 'administrator' } }))?.email;
    const siswaId = await createSiswa({
      nama: 'Belum Unggah',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
    });

    const { agent } = await loginAgent(app, adminEmail as string, PASS);
    const response = await agent.get(`/api/siswa/${siswaId}/unggahan`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });
});
