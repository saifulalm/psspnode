import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { csrfHeaders, loginAgent } from '../helpers/api';

/**
 * Kontrak mutasi Siswa:
 * - RBAC ditegakkan di server (role provinsi tidak boleh create),
 * - row-scope berlaku saat update/delete lewat URL langsung,
 * - soft delete (baris tetap ada, `deleted_at` terisi),
 * - bulk delete ditolak *wholly* bila ada id di luar scope,
 * - setiap mutasi menulis `audit_log` + `app_logs`.
 */
describe('CRUD Siswa API', () => {
  const adminEmail = uniqueEmail('admin');
  const provEmail = uniqueEmail('prov');
  const PASS = 'Admin123!';

  let app: ReturnType<typeof buildApp>;
  let siswaPapuaId: number;
  let siswaJabarId: number;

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

    siswaPapuaId = await createSiswa({
      nama: 'Siswa Papua Uji',
      email: uniqueEmail('papua'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    siswaJabarId = await createSiswa({
      nama: 'Siswa Jawa Barat Uji',
      email: uniqueEmail('jabar'),
      provinsi: 'Jawa Barat',
      kabkota: 'Bandung',
    });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('POST /api/siswa oleh administrator menyimpan data', async () => {
    const { agent, csrfToken } = await loginAgent(app, adminEmail, PASS);

    const response = await agent
      .post('/api/siswa')
      .set(csrfHeaders(csrfToken))
      .send({
        nama: 'Siswa Baru',
        email: uniqueEmail('baru'),
        nik: 'NIKNEW001',
        jkelamin: 'Pria',
        provinsi: 'Papua',
        kabkota: 'Jayapura',
      });

    expect(response.status).toBe(201);
    expect(response.body.data.nama).toBe('Siswa Baru');

    const tersimpan = await prisma.siswa.findUnique({ where: { id: BigInt(response.body.data.id) } });
    expect(tersimpan?.nama).toBe('Siswa Baru');
  });

  it('POST /api/siswa tanpa nama ditolak dengan error per-field', async () => {
    const { agent, csrfToken } = await loginAgent(app, adminEmail, PASS);

    const response = await agent
      .post('/api/siswa')
      .set(csrfHeaders(csrfToken))
      .send({ email: uniqueEmail('tanpa-nama'), provinsi: 'Papua' });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.fields.nama).toBeTruthy();
  });

  it('POST /api/siswa oleh role provinsi ditolak 403', async () => {
    const { agent, csrfToken } = await loginAgent(app, provEmail, PASS);

    const response = await agent
      .post('/api/siswa')
      .set(csrfHeaders(csrfToken))
      .send({ nama: 'Siswa Oleh Provinsi', email: uniqueEmail('prov'), provinsi: 'Papua' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('PATCH /api/siswa/:id oleh role provinsi ditolak 403 (ACL: provinsi hanya list/view)', async () => {
    const { agent, csrfToken } = await loginAgent(app, provEmail, PASS);

    const response = await agent
      .patch(`/api/siswa/${siswaJabarId}`)
      .set(csrfHeaders(csrfToken))
      .send({ nama: 'Berusaha Mengubah' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');

    const baris = await prisma.siswa.findUnique({ where: { id: BigInt(siswaJabarId) } });
    expect(baris?.nama).toBe('Siswa Jawa Barat Uji');
  });

  it('PATCH /api/siswa/:id oleh administrator berhasil diperbarui', async () => {
    const { agent, csrfToken } = await loginAgent(app, adminEmail, PASS);

    const response = await agent
      .patch(`/api/siswa/${siswaPapuaId}`)
      .set(csrfHeaders(csrfToken))
      .send({ nama: 'Siswa Papua Diperbarui' });

    expect(response.status).toBe(200);

    const baris = await prisma.siswa.findUnique({ where: { id: BigInt(siswaPapuaId) } });
    expect(baris?.nama).toBe('Siswa Papua Diperbarui');
  });

  it('DELETE /api/siswa/:id melakukan soft delete dan baris hilang dari list', async () => {
    const { agent, csrfToken } = await loginAgent(app, adminEmail, PASS);

    const target = await createSiswa({
      nama: 'Siswa Akan Dihapus',
      email: uniqueEmail('hapus'),
      provinsi: 'Papua',
    });

    const response = await agent.delete(`/api/siswa/${target}`).set(csrfHeaders(csrfToken));
    expect(response.status).toBe(200);

    // Baris masih ada di database, tapi soft-deleted.
    const baris = await prisma.siswa.findUnique({ where: { id: BigInt(target) } });
    expect(baris).not.toBeNull();
    expect(baris?.deleted_at).not.toBeNull();

    const list = await agent.get('/api/siswa');
    const ids = list.body.data.map((row: { id: number }) => row.id);
    expect(ids).not.toContain(target);
  });

  it('POST /api/siswa/bulk-delete oleh role provinsi ditolak 403 (ACL)', async () => {
    const { agent, csrfToken } = await loginAgent(app, provEmail, PASS);

    const response = await agent
      .post('/api/siswa/bulk-delete')
      .set(csrfHeaders(csrfToken))
      .send({ ids: [siswaPapuaId, siswaJabarId] });

    expect(response.status).toBe(403);

    // Tidak boleh ada baris yang terhapus — termasuk baris yang sah.
    const papua = await prisma.siswa.findUnique({ where: { id: BigInt(siswaPapuaId) } });
    const jabar = await prisma.siswa.findUnique({ where: { id: BigInt(siswaJabarId) } });
    expect(papua?.deleted_at).toBeNull();
    expect(jabar?.deleted_at).toBeNull();
  });

  it('POST /api/siswa/bulk-delete oleh administrator berhasil', async () => {
    const { agent, csrfToken } = await loginAgent(app, adminEmail, PASS);

    const target = await createSiswa({
      nama: 'Siswa Bulk Admin',
      email: uniqueEmail('bulk'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    const response = await agent
      .post('/api/siswa/bulk-delete')
      .set(csrfHeaders(csrfToken))
      .send({ ids: [target] });

    expect(response.status).toBe(200);

    const baris = await prisma.siswa.findUnique({ where: { id: BigInt(target) } });
    expect(baris?.deleted_at).not.toBeNull();
  });

  it('setiap mutasi menulis audit_log dan app_logs', async () => {
    const auditBefore = await prisma.auditLog.count();
    const logsBefore = await prisma.appLogs.count();

    const { agent, csrfToken } = await loginAgent(app, adminEmail, PASS);

    const create = await agent
      .post('/api/siswa')
      .set(csrfHeaders(csrfToken))
      .send({ nama: 'Siswa Audit', email: uniqueEmail('audit'), provinsi: 'Papua' });
    expect(create.status).toBe(201);

    const newId = create.body.data.id as number;

    await agent.patch(`/api/siswa/${newId}`).set(csrfHeaders(csrfToken)).send({ nama: 'Siswa Audit 2' });
    await agent.delete(`/api/siswa/${newId}`).set(csrfHeaders(csrfToken));

    const auditAfter = await prisma.auditLog.count();
    const logsAfter = await prisma.appLogs.count();

    expect(auditAfter).toBe(auditBefore + 3);
    expect(logsAfter).toBe(logsBefore + 3);

    const actions = (
      await prisma.auditLog.findMany({
        where: { table_name: 'siswa', record_id: String(newId) },
        orderBy: { id: 'asc' },
      })
    ).map((row) => row.action);
    expect(actions).toEqual(['INSERT', 'UPDATE', 'DELETE']);
  });
});
