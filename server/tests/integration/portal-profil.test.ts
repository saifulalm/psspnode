import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, createUser, resetDatabase, uniqueEmail } from '../helpers/db';
import { csrfHeaders, loginAgent } from '../helpers/api';

/**
 * Kontrak "Lengkapi Profil" portal siswa.
 *
 * Aturan inti: akun siswa HANYA boleh mengisi kolom yang masih kosong.
 * Kolom yang sudah terisi bersifat baca-saja — server menolak SELURUH
 * request (422) bila payload menyentuh kolom terkunci, sehingga tidak ada
 * perubahan sebagian. Dua simpan bersamaan ke kolom yang sama hanya boleh
 * menghasilkan satu pemenang (pembaruan bersyarat atomik).
 */
describe('Profil portal siswa — hanya kolom kosong', () => {
  const PASS = 'Siswa123!';

  let app: ReturnType<typeof buildApp>;
  let siswaEmail: string;
  let siswaId: number;
  let siswaLainId: number;

  beforeAll(async () => {
    app = buildApp();
    await resetDatabase();

    // Siswa utama: provinsi & kabkota SUDAH terisi (terkunci), alamat kosong.
    siswaEmail = uniqueEmail('siswa-profil');
    const akun = await createUser({ email: siswaEmail, password: PASS, roles: 'siswa' });
    siswaId = await createSiswa({
      nama: 'Siswa Profil Uji',
      email: siswaEmail,
      user_id: akun.id,
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    // Siswa pembanding: tidak boleh ikut berubah saat siswa utama menyimpan.
    siswaLainId = await createSiswa({
      nama: 'Siswa Pembanding',
      email: uniqueEmail('siswa-lain'),
      provinsi: 'Jawa Barat',
      kabkota: 'Bandung',
    });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('siswa mengisi kolom kosong dan kolom itu keluar dari daftar boleh diubah', async () => {
    const { agent, csrfToken } = await loginAgent(app, siswaEmail, PASS);

    const awal = await agent.get('/api/portal/profil');
    expect(awal.status).toBe(200);
    expect(awal.body.data.bolehDiubah).toContain('alamat');
    expect(awal.body.data.bolehDiubah).not.toContain('provinsi');

    const simpan = await agent
      .patch('/api/portal/profil')
      .set(csrfHeaders(csrfToken))
      .send({ alamat: 'Jalan Sentani 12, Jayapura' });

    expect(simpan.status).toBe(200);
    expect(simpan.body.data.siswa.alamat).toBe('Jalan Sentani 12, Jayapura');
    expect(simpan.body.data.bolehDiubah).not.toContain('alamat');
    expect(simpan.body.data.bolehDiubah).not.toContain('provinsi');
  });

  it('payload yang menyentuh kolom terisi ditolak 422 tanpa perubahan sebagian', async () => {
    const { agent, csrfToken } = await loginAgent(app, siswaEmail, PASS);

    await prisma.siswa.update({ where: { id: BigInt(siswaId) }, data: { alamat: 'Alamat tetap' } });
    const sebelum = await prisma.siswa.findUnique({ where: { id: BigInt(siswaId) } });

    const hasil = await agent
      .patch('/api/portal/profil')
      .set(csrfHeaders(csrfToken))
      .send({ notelp: '+62 811 2233 4455', alamat: 'Alamat ditimpa' });

    expect(hasil.status).toBe(422);
    expect(hasil.body.error.code).toBe('VALIDATION_ERROR');

    const sesudah = await prisma.siswa.findUnique({ where: { id: BigInt(siswaId) } });
    expect(sesudah?.notelp).toBe(sebelum?.notelp);
    expect(sesudah?.alamat).toBe(sebelum?.alamat);
  });

  it('menolak nilai kosong, spasi saja, null, dan kolom asing', async () => {
    const { agent, csrfToken } = await loginAgent(app, siswaEmail, PASS);

    for (const payload of [
      { notelp: '' },
      { notelp: '   ' },
      { notelp: null },
      { alamat: '   ' },
      { id: 999 },
      { nama: 'Nama Baru' },
    ]) {
      const hasil = await agent.patch('/api/portal/profil').set(csrfHeaders(csrfToken)).send(payload);
      expect(hasil.status, `payload ${JSON.stringify(payload)} harus ditolak`).toBe(422);
    }
  });

  it('mutasi tanpa token CSRF ditolak 403', async () => {
    const { agent } = await loginAgent(app, siswaEmail, PASS);

    const hasil = await agent.patch('/api/portal/profil').send({ notelp: '+62 812 0000 1111' });
    expect(hasil.status).toBe(403);
    expect(hasil.body.error.code).toBe('INVALID_CSRF_TOKEN');
  });

  it('dua simpan bersamaan ke kolom yang sama hanya menghasilkan satu pemenang', async () => {
    const { agent, csrfToken } = await loginAgent(app, siswaEmail, PASS);

    const kirim = (nilai: string) =>
      agent.patch('/api/portal/profil').set(csrfHeaders(csrfToken)).send({ notelp: nilai });

    const [a, b] = await Promise.all([kirim('+62 812 1111 2222'), kirim('+62 813 3333 4444')]);
    const status = [a.status, b.status].sort();
    expect(status).toEqual([200, 422]);

    const tersimpan = await prisma.siswa.findUnique({ where: { id: BigInt(siswaId) } });
    expect(['+62 812 1111 2222', '+62 813 3333 4444']).toContain(tersimpan?.notelp);
  });

  it('tidak mengubah baris siswa lain', async () => {
    const sebelum = await prisma.siswa.findUnique({ where: { id: BigInt(siswaLainId) } });
    const { agent, csrfToken } = await loginAgent(app, siswaEmail, PASS);

    await agent
      .patch('/api/portal/profil')
      .set(csrfHeaders(csrfToken))
      .send({ kabkota: 'Kota Jayapura' });

    const sesudah = await prisma.siswa.findUnique({ where: { id: BigInt(siswaLainId) } });
    expect(sesudah?.kabkota).toBe(sebelum?.kabkota);
    expect(sesudah?.provinsi).toBe(sebelum?.provinsi);
  });

  it('profil yang sudah tertaut ke akun lain tidak diambil alih lewat email', async () => {
    const emailTabrakan = uniqueEmail('siswa-tabrakan');
    const akunLain = await createUser({ email: uniqueEmail('pemilik-lain'), password: PASS, roles: 'siswa' });
    const akunKedua = await createUser({ email: emailTabrakan, password: PASS, roles: 'siswa' });

    // Baris siswa beremail sama, TETAPI sudah dimiliki akun lain.
    const siswaTerpakai = await createSiswa({
      nama: 'Siswa Sudah Tertaut',
      email: emailTabrakan,
      user_id: akunLain.id,
    });

    const { agent } = await loginAgent(app, emailTabrakan, PASS);
    const hasil = await agent.get('/api/portal/profil');

    expect(hasil.status).toBe(404);
    expect(hasil.body.error.code).toBe('STUDENT_NOT_LINKED');

    const baris = await prisma.siswa.findUnique({ where: { id: BigInt(siswaTerpakai) } });
    expect(Number(baris?.user_id)).toBe(akunLain.id);
    expect(Number(baris?.user_id)).not.toBe(akunKedua.id);
  });

  it('mencatat audit dan app_logs dalam transaksi yang sama', async () => {
    const { agent, csrfToken } = await loginAgent(app, siswaEmail, PASS);

    const auditSebelum = await prisma.auditLog.count({ where: { table_name: 'siswa' } });
    const logSebelum = await prisma.appLogs.count({ where: { table_name: 'siswa' } });

    const hasil = await agent
      .patch('/api/portal/profil')
      .set(csrfHeaders(csrfToken))
      .send({ jkelamin: 'Pria' });
    expect(hasil.status).toBe(200);

    expect(await prisma.auditLog.count({ where: { table_name: 'siswa' } })).toBe(auditSebelum + 1);
    expect(await prisma.appLogs.count({ where: { table_name: 'siswa' } })).toBe(logSebelum + 1);
  });
});
