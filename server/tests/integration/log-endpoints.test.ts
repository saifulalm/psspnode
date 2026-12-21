import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createUser, resetDatabase, uniqueEmail } from '../helpers/db';

/**
 * Endpoint baca log aplikasi & jejak audit.
 *
 * Legacy punya modul `app_logs` dan `audit_log` di ACL (semua role punya
 * `list` + `view`), dan menu "App Logs" sudah ada di `NAV_ITEMS`
 * (`packages/shared/src/nav.ts`, page `xpagelog`). Tanpa endpoint, menu itu
 * mengarah ke halaman kosong.
 *
 * Endpoint ini READ-ONLY — penulisan tetap lewat `writeAudit` saat mutasi.
 */
describe('Endpoint baca app_logs & audit_log', () => {
  let app: ReturnType<typeof buildApp>;
  let cookieAdmin: string;
  let cookieSiswa: string;

  beforeAll(async () => {
    await resetDatabase();
    app = buildApp();

    // Isi log uji.
    await prisma.appLogs.create({
      data: {
        timestamp: new Date(),
        action: 'INSERT',
        table_name: 'siswa',
        record_id: '77',
        user_id: '1',
        request_url: '/api/siswa',
        request_data: '{"nama":"Uji Log"}',
        request_completed: 'true',
      },
    });
    await prisma.auditLog.create({
      data: {
        table_name: 'siswa',
        action: 'INSERT',
        record_id: '77',
        changed_by: '1',
        new_data: { nama: 'Uji Audit' },
        changed_at: new Date(),
      },
    });

    const admin = await createUser({
      email: uniqueEmail('log-admin'),
      password: 'Admin123!',
      roles: 'administrator',
    });
    const loginAdmin = await request(app)
      .post('/api/auth/login')
      .send({ username: admin.email, password: admin.password });
    cookieAdmin = (loginAdmin.headers['set-cookie'] as unknown as string[])
      .map((item) => item.split(';')[0])
      .join('; ');

    const siswa = await createUser({
      email: uniqueEmail('log-siswa'),
      password: 'Siswa123!',
      roles: 'siswa',
    });
    const loginSiswa = await request(app)
      .post('/api/auth/login')
      .send({ username: siswa.email, password: siswa.password });
    cookieSiswa = (loginSiswa.headers['set-cookie'] as unknown as string[])
      .map((item) => item.split(';')[0])
      .join('; ');
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('GET /api/app_logs mengembalikan daftar log aplikasi', async () => {
    const response = await request(app)
      .get('/api/app_logs')
      .set('Cookie', cookieAdmin);

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data.length).toBeGreaterThan(0);
    expect(response.body.meta).toBeDefined();
    expect(response.body.data[0].table_name).toBe('siswa');
  });

  it('GET /api/audit_log mengembalikan daftar jejak audit', async () => {
    const response = await request(app)
      .get('/api/audit_log')
      .set('Cookie', cookieAdmin);

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data.length).toBeGreaterThan(0);
    expect(response.body.data[0].table_name).toBe('siswa');
  });

  it('role petugas (non-administrator) tetap boleh membaca (paritas ACL)', async () => {
    const petugas = await createUser({
      email: uniqueEmail('log-petugas'),
      password: 'Petugas123!',
      roles: 'provinsi',
    });
    const loginPetugas = await request(app)
      .post('/api/auth/login')
      .send({ username: petugas.email, password: petugas.password });
    const cookiePetugas = (loginPetugas.headers['set-cookie'] as unknown as string[])
      .map((item) => item.split(';')[0])
      .join('; ');

    const appLogs = await request(app).get('/api/app_logs').set('Cookie', cookiePetugas);
    expect(appLogs.status).toBe(200);

    const auditLogs = await request(app).get('/api/audit_log').set('Cookie', cookiePetugas);
    expect(auditLogs.status).toBe(200);
  });

  it('role siswa ditolak: jejak audit memuat seluruh aksi administrator', async () => {
    // Semua mahasiswa berbagi satu role `siswa` (1.622 akun). ACL legacy
    // memberi `list` pada `app_logs`/`audit_log` untuk semua role — tapi
    // isi kedua tabel adalah jejak audit seluruh aksi aplikasi (termasuk
    // aksi administrator, lengkap dengan `old_data`/`new_data`), bukan
    // data pribadi peserta. Guard `requireNotSiswa` menutupnya tanpa
    // mengubah matriks ACL.
    const appLogs = await request(app).get('/api/app_logs').set('Cookie', cookieSiswa);
    expect(appLogs.status).toBe(403);

    const auditLogs = await request(app).get('/api/audit_log').set('Cookie', cookieSiswa);
    expect(auditLogs.status).toBe(403);
  });

  it('tanpa login → 401', async () => {
    const response = await request(app).get('/api/app_logs');
    expect(response.status).toBe(401);
  });

  it('filter action pada app_logs bekerja', async () => {
    const response = await request(app)
      .get('/api/app_logs?action=INSERT')
      .set('Cookie', cookieAdmin);

    expect(response.status).toBe(200);
    expect(response.body.data.every((row: { action: string }) => row.action === 'INSERT')).toBe(true);
  });

  it('filter table_name pada audit_log bekerja', async () => {
    const response = await request(app)
      .get('/api/audit_log?table_name=siswa')
      .set('Cookie', cookieAdmin);

    expect(response.status).toBe(200);
    expect(response.body.data.every((row: { table_name: string }) => row.table_name === 'siswa')).toBe(
      true,
    );
  });

  it('parameter tak valid → 422, bukan 500', async () => {
    const response = await request(app)
      .get('/api/app_logs?page=abc')
      .set('Cookie', cookieAdmin);

    expect(response.status).toBe(422);
  });

  /**
   * Baris `app_logs` bertipe `password_reset_link` memuat tautan reset
   * password — token yang membuat siapa pun bisa mengambil alih akun. Role
   * selain administrator tidak boleh membacanya; metadata baris tetap
   * terbaca supaya paritas ACL legacy ("semua role punya list+view") tetap
   * berlaku untuk log pada umumnya.
   */
  it('role non-administrator tidak melihat tautan reset password', async () => {
    await prisma.appLogs.create({
      data: {
        timestamp: new Date(),
        action: 'INSERT',
        table_name: 'password_reset_link',
        record_id: '99',
        user_id: '99',
        request_url: '/api/password/request-reset',
        request_data: JSON.stringify({
          resetUrl: 'http://localhost:5173/passwordmanager/updatepassword?key=RAHASIA',
        }),
        request_completed: 'true',
      },
    });

    // Role petugas: boleh baca log, tapi tautan reset tetap di-redaksi.
    const petugas = await createUser({
      email: uniqueEmail('log-redaksi'),
      password: 'Petugas123!',
      roles: 'provinsi',
    });
    const loginPetugas = await request(app)
      .post('/api/auth/login')
      .send({ username: petugas.email, password: petugas.password });
    const cookiePetugas = (loginPetugas.headers['set-cookie'] as unknown as string[])
      .map((item) => item.split(';')[0])
      .join('; ');

    const petugasLog = await request(app).get('/api/app_logs').set('Cookie', cookiePetugas);
    expect(petugasLog.status).toBe(200);

    const barisPetugas = petugasLog.body.data.find(
      (row: { table_name: string }) => row.table_name === 'password_reset_link',
    );
    expect(barisPetugas).toBeDefined();
    expect(barisPetugas.request_data).toBeNull();
    expect(JSON.stringify(petugasLog.body)).not.toContain('RAHASIA');

    // Metadata baris tetap terbaca (paritas ACL).
    expect(barisPetugas.table_name).toBe('password_reset_link');
    expect(barisPetugas.request_url).toBe('/api/password/request-reset');

    // Administrator (operator) tetap bisa mengambil tautannya.
    const admin = await request(app).get('/api/app_logs').set('Cookie', cookieAdmin);
    const barisAdmin = admin.body.data.find(
      (row: { table_name: string }) => row.table_name === 'password_reset_link',
    );
    expect(barisAdmin.request_data).toContain('RAHASIA');
  });
});
