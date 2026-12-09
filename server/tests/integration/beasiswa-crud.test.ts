import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createBeasiswa, createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { csrfHeaders, loginAgent } from '../helpers/api';

/**
 * Kontrak mutasi Beasiswa:
 * - create/update/delete oleh administrator,
 * - role non-admin ditolak oleh ACL,
 * - print preview menghasilkan HTML berisi data beasiswa,
 * - setiap mutasi menulis `audit_log` + `app_logs`.
 */
describe('CRUD Beasiswa API', () => {
  const adminEmail = uniqueEmail('admin');
  const provEmail = uniqueEmail('prov');
  const PASS = 'Admin123!';

  let app: ReturnType<typeof buildApp>;
  let siswaId: number;
  let beasiswaId: number;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();

    await createUser({ email: adminEmail, password: PASS, roles: 'administrator' });
    await createUser({
      email: provEmail,
      password: PASS,
      roles: 'provinsi',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    siswaId = await createSiswa({
      nama: 'Siswa Beasiswa Uji',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    beasiswaId = await createBeasiswa({
      siswa_id: siswaId,
      nama_siswa: 'Siswa Beasiswa Uji',
      provinsi: 'Papua',
    });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('POST /api/beasiswa oleh administrator menyimpan data', async () => {
    const { agent, csrfToken } = await loginAgent(app, adminEmail, PASS);

    const response = await agent
      .post('/api/beasiswa')
      .set(csrfHeaders(csrfToken))
      .send({
        siswa_id: siswaId,
        nama_siswa: 'Siswa Beasiswa Uji',
        provinsi: 'Papua',
        status_siswa: 'Aktif',
        universitas: 'Universitas Test',
        jurusan: 'Teknik Informatika',
      });

    expect(response.status).toBe(201);
    expect(response.body.data.universitas).toBe('Universitas Test');

    const tersimpan = await prisma.beasiswa.findUnique({
      where: { id: BigInt(response.body.data.id) },
    });
    expect(tersimpan?.jurusan).toBe('Teknik Informatika');
  });

  it('POST /api/beasiswa tanpa siswa_id ditolak dengan error per-field', async () => {
    const { agent, csrfToken } = await loginAgent(app, adminEmail, PASS);

    const response = await agent
      .post('/api/beasiswa')
      .set(csrfHeaders(csrfToken))
      .send({ nama_siswa: 'Tanpa Siswa' });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.fields.siswa_id).toBeTruthy();
  });

  it('POST /api/beasiswa oleh role provinsi ditolak 403', async () => {
    const { agent, csrfToken } = await loginAgent(app, provEmail, PASS);

    const response = await agent
      .post('/api/beasiswa')
      .set(csrfHeaders(csrfToken))
      .send({ siswa_id: siswaId, nama_siswa: 'Siswa Beasiswa Uji', provinsi: 'Papua' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('PATCH /api/beasiswa/:id memperbarui data', async () => {
    const { agent, csrfToken } = await loginAgent(app, adminEmail, PASS);

    const response = await agent
      .patch(`/api/beasiswa/${beasiswaId}`)
      .set(csrfHeaders(csrfToken))
      .send({ status_siswa: 'Wisuda' });

    expect(response.status).toBe(200);

    const baris = await prisma.beasiswa.findUnique({ where: { id: BigInt(beasiswaId) } });
    expect(baris?.status_siswa).toBe('Wisuda');
  });

  it('DELETE /api/beasiswa/:id melakukan soft delete', async () => {
    const { agent, csrfToken } = await loginAgent(app, adminEmail, PASS);

    const target = await createBeasiswa({
      siswa_id: siswaId,
      nama_siswa: 'Siswa Beasiswa Uji',
      provinsi: 'Papua',
    });

    const response = await agent.delete(`/api/beasiswa/${target}`).set(csrfHeaders(csrfToken));
    expect(response.status).toBe(200);

    const baris = await prisma.beasiswa.findUnique({ where: { id: BigInt(target) } });
    expect(baris).not.toBeNull();
    expect(baris?.deleted_at).not.toBeNull();
  });

  it('POST /api/beasiswa/:id/print menghasilkan HTML berisi data beasiswa', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const response = await agent.post(`/api/beasiswa/${beasiswaId}/print`);

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/html');
    expect(response.text).toContain('Siswa Beasiswa Uji');
    expect(response.text).toContain('Universitas');
  });

  it('print preview meng-escape nilai berbahaya', async () => {
    const { agent } = await loginAgent(app, adminEmail, PASS);

    const target = await createBeasiswa({
      siswa_id: siswaId,
      nama_siswa: '<script>alert(1)</script>',
      provinsi: 'Papua',
    });

    const response = await agent.post(`/api/beasiswa/${target}/print`);

    expect(response.status).toBe(200);
    expect(response.text).not.toContain('<script>alert(1)</script>');
    expect(response.text).toContain('&lt;script&gt;');
  });

  it('mutasi Beasiswa menulis audit_log dan app_logs', async () => {
    const auditBefore = await prisma.auditLog.count();
    const logsBefore = await prisma.appLogs.count();

    const { agent, csrfToken } = await loginAgent(app, adminEmail, PASS);

    const create = await agent
      .post('/api/beasiswa')
      .set(csrfHeaders(csrfToken))
      .send({ siswa_id: siswaId, nama_siswa: 'Siswa Audit Beasiswa', provinsi: 'Papua' });
    expect(create.status).toBe(201);

    const newId = create.body.data.id as number;

    await agent
      .patch(`/api/beasiswa/${newId}`)
      .set(csrfHeaders(csrfToken))
      .send({ status_siswa: 'Wisuda' });
    await agent.delete(`/api/beasiswa/${newId}`).set(csrfHeaders(csrfToken));

    expect(await prisma.auditLog.count()).toBe(auditBefore + 3);
    expect(await prisma.appLogs.count()).toBe(logsBefore + 3);

    const actions = (
      await prisma.auditLog.findMany({
        where: { table_name: 'beasiswa', record_id: String(newId) },
        orderBy: { id: 'asc' },
      })
    ).map((row) => row.action);
    expect(actions).toEqual(['INSERT', 'UPDATE', 'DELETE']);
  });
});
