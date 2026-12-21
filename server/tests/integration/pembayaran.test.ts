import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { buildApp } from '../../src/app';
import { prisma } from '../../src/lib/prisma';
import { loginAgent, csrfHeaders } from '../helpers/api';
import {
  resetDatabase,
  createUser,
  createSiswa,
  createBeasiswa,
  uniqueEmail,
} from '../helpers/db';

/**
 * Test integrasi modul Pembayaran (Invoice & Transkrip).
 *
 * Cakupan:
 * - CRUD lengkap dengan audit_log + app_logs,
 * - row-scope per wilayah (provinsi / kabkota),
 * - snapshot `Nama_Siswa` & `Provinsi` otomatis mengikuti data `siswa`,
 * - filter status PERSIS (3 nilai legacy), filter tahun & semester,
 * - search multi-kolom (termasuk lewat relasi `siswa`),
 * - soft delete.
 */

const app = buildApp();

/** Email admin uji. */
let adminEmail: string;
/** Email user provinsi uji. */
let provinsiEmail: string;
/** Email user kabkota uji. */
let kabkotaEmail: string;

beforeAll(async () => {
  await resetDatabase();
  adminEmail = uniqueEmail('admin-pemb');
  provinsiEmail = uniqueEmail('prov-pemb');
  kabkotaEmail = uniqueEmail('kabkota-pemb');

  // User dibuat SEKALI di sini — `beforeEach` hanya menghapus tabel
  // domain (bukan `users`), jadi email tak bentrok.
  await createUser({ email: adminEmail, password: 'Rahasia123!', roles: 'administrator' });
  await createUser({
    email: provinsiEmail,
    password: 'Rahasia123!',
    roles: 'provinsi',
    provinsi: 'Papua',
  });
  await createUser({
    email: kabkotaEmail,
    password: 'Rahasia123!',
    roles: 'kabkota',
    provinsi: 'Papua',
    kabkota: 'Jayapura',
  });
});

afterAll(async () => {
  await resetDatabase();
  await prisma.$disconnect();
});

/**
 * Bersihkan baris `m_semester` & `m_tahun_akademik` yang dibuat test.
 *
 * PENTING: kedua tabel itu TIDAK punya constraint UNIQUE di database
 * (parity dengan DDL legacy), jadi `createMany({ skipDuplicates: true })`
 * TIDAK mencegah duplikat — setiap kali test suite jalan, baris yang
 * sama disisipkan lagi. Test harus membersihkannya sendiri, kalau tidak
 * jumlah baris tabel referensi akan terus bertambah dan menggeser angka
 * pada `verify:seed`.
 */
afterEach(async () => {
  await prisma.mSemester.deleteMany({
    where: { semester: { in: ['Ganjil', 'Genap'] } },
  });
  await prisma.mTahunAkademik.deleteMany({
    where: { tahun_akademik: { in: ['2024/2025', '2025/2026'] } },
  });
});

beforeEach(async () => {
  // Bersihkan data domain (user & role tetap).
  await prisma.pembayaran.deleteMany();
  await prisma.beasiswa.deleteMany();
  await prisma.siswa.deleteMany();
});

describe('Pembayaran — create', () => {
  it('menyimpan baris pembayaran dan menulis audit + app_logs', async () => {
    const siswaId = await createSiswa({
      nama: 'Andi Prasetyo',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    const response = await agent
      .post('/api/pembayaran')
      .set(csrfHeaders(csrfToken))
      .send({
        siswa_id: siswaId,
        tahun_akademik: 2024,
        semester: 'Ganjil',
        status_pembayaran: 'Belum Dibayar',
        total_invoice: 1250.5,
        dientry_oleh: 'Admin PSSP',
      });

    expect(response.status).toBe(201);
    expect(response.body.data.id).toBeGreaterThan(0);

    const audit = await prisma.auditLog.findFirst({
      where: { table_name: 'pembayaran', action: 'INSERT' },
    });
    expect(audit).not.toBeNull();

    const appLog = await prisma.appLogs.findFirst({ where: { table_name: 'pembayaran' } });
    expect(appLog).not.toBeNull();
  });

  it('menurunkan snapshot Nama_Siswa & Provinsi dari tabel siswa', async () => {
    const siswaId = await createSiswa({
      nama: 'Budi Santoso',
      email: uniqueEmail('siswa'),
      provinsi: 'Maluku',
      kabkota: 'Ambon',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    const response = await agent
      .post('/api/pembayaran')
      .set(csrfHeaders(csrfToken))
      .send({
        siswa_id: siswaId,
        // Snapshot dikirimi nilai BERBEDA — server harus mengabaikannya
        // dan memakai data siswa sebagai sumber tunggal.
        nama_siswa: 'NAMA PALSU',
        provinsi: 'PROVINSI PALSU',
        dientry_oleh: 'Admin PSSP',
      });

    expect(response.status).toBe(201);
    expect(response.body.data.nama_siswa).toBe('Budi Santoso');
    expect(response.body.data.provinsi).toBe('Maluku');
  });

  it('menolak status pembayaran di luar 3 nilai legacy', async () => {
    const siswaId = await createSiswa({
      nama: 'Citra Dewi',
      email: uniqueEmail('siswa'),
      provinsi: 'Jawa Barat',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    const response = await agent
      .post('/api/pembayaran')
      .set(csrfHeaders(csrfToken))
      .send({
        siswa_id: siswaId,
        status_pembayaran: 'Sudah Dibayarr',
        dientry_oleh: 'Admin PSSP',
      });

    expect(response.status).toBe(422);
  });

  it('menolak body tanpa dientry_oleh (parity legacy rules_array)', async () => {
    const siswaId = await createSiswa({
      nama: 'Dimas Anggara',
      email: uniqueEmail('siswa'),
      provinsi: 'Jawa Barat',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    const response = await agent
      .post('/api/pembayaran')
      .set(csrfHeaders(csrfToken))
      .send({ siswa_id: siswaId });

    expect(response.status).toBe(422);
  });
});

describe('Pembayaran — list & filter', () => {
  it('memfilter status secara persis (case-insensitive)', async () => {
    const siswaId = await createSiswa({
      nama: 'Eka Putri',
      email: uniqueEmail('siswa'),
      provinsi: 'Jawa Barat',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    await agent
      .post('/api/pembayaran')
      .set(csrfHeaders(csrfToken))
      .send({ siswa_id: siswaId, status_pembayaran: 'Belum Dibayar', dientry_oleh: 'A' });
    await agent
      .post('/api/pembayaran')
      .set(csrfHeaders(csrfToken))
      .send({ siswa_id: siswaId, status_pembayaran: 'Sudah Dibayar', dientry_oleh: 'A' });

    const response = await agent.get('/api/pembayaran?status_pembayaran_exact=belum%20dibayar');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].status_pembayaran).toBe('Belum Dibayar');
  });

  it('memfilter tahun akademik & semester', async () => {
    const siswaId = await createSiswa({
      nama: 'Fajar Nugroho',
      email: uniqueEmail('siswa'),
      provinsi: 'Maluku',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    await agent
      .post('/api/pembayaran')
      .set(csrfHeaders(csrfToken))
      .send({
        siswa_id: siswaId,
        tahun_akademik: 2024,
        semester: 'Ganjil',
        dientry_oleh: 'A',
      });
    await agent
      .post('/api/pembayaran')
      .set(csrfHeaders(csrfToken))
      .send({
        siswa_id: siswaId,
        tahun_akademik: 2025,
        semester: 'Genap',
        dientry_oleh: 'A',
      });

    const response = await agent.get('/api/pembayaran?tahun_akademik=2025&semester=Genap');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].tahun_akademik).toBe(2025);
  });

  it('mencari lewat relasi siswa (bukan hanya kolom snapshot)', async () => {
    const siswaId = await createSiswa({
      nama: 'Gita Lestari',
      email: uniqueEmail('siswa'),
      provinsi: 'Maluku',
      kabkota: 'Ambon',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    await agent
      .post('/api/pembayaran')
      .set(csrfHeaders(csrfToken))
      .send({ siswa_id: siswaId, dientry_oleh: 'A' });

    // Nama hanya ada di tabel `siswa`.
    const response = await agent.get('/api/pembayaran?search=Gita');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
  });

  it('memfilter provinsi lewat relasi siswa (snapshot bisa stale)', async () => {
    const siswaId = await createSiswa({
      nama: 'Hendra Wijaya',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    await agent
      .post('/api/pembayaran')
      .set(csrfHeaders(csrfToken))
      .send({ siswa_id: siswaId, dientry_oleh: 'A' });

    // Snapshot di DB = "Papua" (benar), tapi filter harus tetap lewat relasi.
    const response = await agent.get('/api/pembayaran?provinsi=Papua');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
  });
});

describe('Pembayaran — row-scope', () => {
  it('user provinsi hanya melihat baris wilayahnya', async () => {

    const siswaPapua = await createSiswa({
      nama: 'Indah Permata',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    const siswaMaluku = await createSiswa({
      nama: 'Joko Susilo',
      email: uniqueEmail('siswa'),
      provinsi: 'Maluku',
      kabkota: 'Ambon',
    });

    const admin = await loginAgent(app, adminEmail, 'Rahasia123!');
    await admin.agent
      .post('/api/pembayaran')
      .set(csrfHeaders(admin.csrfToken))
      .send({ siswa_id: siswaPapua, dientry_oleh: 'A' });
    await admin.agent
      .post('/api/pembayaran')
      .set(csrfHeaders(admin.csrfToken))
      .send({ siswa_id: siswaMaluku, dientry_oleh: 'A' });

    const { agent } = await loginAgent(app, provinsiEmail, 'Rahasia123!');
    const response = await agent.get('/api/pembayaran');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].nama_siswa).toBe('Indah Permata');
  });

  it('user kabkota tidak bisa meng-update baris luar wilayahnya', async () => {
    const siswaMaluku = await createSiswa({
      nama: 'Kamal Hidayat',
      email: uniqueEmail('siswa'),
      provinsi: 'Maluku',
      kabkota: 'Ambon',
    });

    const admin = await loginAgent(app, adminEmail, 'Rahasia123!');
    const dibuat = await admin.agent
      .post('/api/pembayaran')
      .set(csrfHeaders(admin.csrfToken))
      .send({ siswa_id: siswaMaluku, dientry_oleh: 'A' });

    const { agent, csrfToken } = await loginAgent(app, kabkotaEmail, 'Rahasia123!');
    const response = await agent
      .patch(`/api/pembayaran/${dibuat.body.data.id}`)
      .set(csrfHeaders(csrfToken))
      .send({ keterangan_invoice: 'x' });

    expect(response.status).toBe(403);
  });

  it('user provinsi tanpa wilayah melihat 0 baris (bukan crash)', async () => {
    const emailKosong = uniqueEmail('prov-kosong');
    await createUser({
      email: emailKosong,
      password: 'Rahasia123!',
      roles: 'provinsi',
      provinsi: null,
    });

    const { agent } = await loginAgent(app, emailKosong, 'Rahasia123!');
    const response = await agent.get('/api/pembayaran');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(0);
  });

  it('role di luar CASE legacy (siswa) melihat 0 baris — fail-closed', async () => {
    // Parity legacy: `PembayaranController::index()` memakai CASE tanpa
    // ELSE, jadi role `siswa` (ACL: list+view) tetap dapat 0 BARIS.
    const siswaId = await createSiswa({
      nama: 'Andi Prasetyo',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
    });

    const admin = await loginAgent(app, adminEmail, 'Rahasia123!');
    await admin.agent
      .post('/api/pembayaran')
      .set(csrfHeaders(admin.csrfToken))
      .send({ siswa_id: siswaId, dientry_oleh: 'A' });

    const emailSiswa = uniqueEmail('role-siswa');
    await createUser({ email: emailSiswa, password: 'Rahasia123!', roles: 'siswa' });

    const { agent } = await loginAgent(app, emailSiswa, 'Rahasia123!');
    const response = await agent.get('/api/pembayaran');

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(0);
  });
});

describe('Pembayaran — update & delete', () => {
  it('meng-update field dan menulis audit UPDATE', async () => {
    const siswaId = await createSiswa({
      nama: 'Lina Maryati',
      email: uniqueEmail('siswa'),
      provinsi: 'Jawa Barat',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    const dibuat = await agent
      .post('/api/pembayaran')
      .set(csrfHeaders(csrfToken))
      .send({ siswa_id: siswaId, dientry_oleh: 'A' });

    const response = await agent
      .patch(`/api/pembayaran/${dibuat.body.data.id}`)
      .set(csrfHeaders(csrfToken))
      .send({ status_pembayaran: 'Sudah Dibayar', total_invoice: 999 });

    expect(response.status).toBe(200);
    expect(response.body.data.status_pembayaran).toBe('Sudah Dibayar');
    expect(response.body.data.total_invoice).toBe(999);

    const audit = await prisma.auditLog.findFirst({
      where: { table_name: 'pembayaran', action: 'UPDATE' },
    });
    expect(audit).not.toBeNull();
  });

  it('soft delete: baris hilang dari list tapi tetap ada di DB', async () => {
    const siswaId = await createSiswa({
      nama: 'Maya Sari',
      email: uniqueEmail('siswa'),
      provinsi: 'Jawa Barat',
    });

    const { agent, csrfToken } = await loginAgent(app, adminEmail, 'Rahasia123!');
    const dibuat = await agent
      .post('/api/pembayaran')
      .set(csrfHeaders(csrfToken))
      .send({ siswa_id: siswaId, dientry_oleh: 'A' });

    const hapus = await agent
      .delete(`/api/pembayaran/${dibuat.body.data.id}`)
      .set(csrfHeaders(csrfToken));
    expect(hapus.status).toBe(200);

    const list = await agent.get('/api/pembayaran');
    expect(list.body.data).toHaveLength(0);

    // Baris masih ada di DB — deleted_at di-*fill*, bukan hard delete.
    const baris = await prisma.pembayaran.findUnique({
      where: { id: BigInt(dibuat.body.data.id) },
    });
    expect(baris).not.toBeNull();
    expect(baris?.deleted_at).not.toBeNull();
  });
});

describe('Pembayaran — opsi dropdown', () => {
  it('mengembalikan opsi dari sumber tak terfilter', async () => {
    await prisma.mTahunAkademik.createMany({
      data: [{ tahun_akademik: '2024/2025' }, { tahun_akademik: '2025/2026' }],
      skipDuplicates: true,
    });
    await prisma.mSemester.createMany({
      data: [{ semester: 'Ganjil' }, { semester: 'Genap' }],
      skipDuplicates: true,
    });
    await createSiswa({
      nama: 'Nanda Putri',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    const { agent } = await loginAgent(app, adminEmail, 'Rahasia123!');
    const response = await agent.get('/api/pembayaran/options');

    expect(response.status).toBe(200);
    expect(response.body.data.tahun_akademik).toContain('2024/2025');
    expect(response.body.data.semester).toContain('Ganjil');
    expect(response.body.data.provinsi).toContain('Papua');
    expect(response.body.data.kabkota).toContain('Jayapura');
  });

  it('role provinsi mendapat opsi tanpa error validasi Prisma', async () => {
    // Regresi: predicate row-scope versi relasi (`{ siswa: {...} }`) tak
    // dikenal Prisma saat query ke tabel `siswa` → 500 PrismaClientValidationError.
    await createSiswa({
      nama: 'Nanda Putri',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    const { agent } = await loginAgent(app, provinsiEmail, 'Rahasia123!');
    const response = await agent.get('/api/pembayaran/options');

    expect(response.status).toBe(200);
    // Row-scope province: hanya provinsi Papua.
    expect(response.body.data.provinsi).toEqual(['Papua']);
  });
});

describe('Beasiswa multi-jenjang — GET /api/siswa/:id/beasiswa', () => {
  it('mengembalikan SEMUA baris beasiswa seorang siswa (S1 + S2)', async () => {
    const siswaId = await createSiswa({
      nama: 'Oki Wibowo',
      email: uniqueEmail('siswa'),
      provinsi: 'Jawa Barat',
    });

    // Dua baris untuk satu siswa: S1 & S2.
    await createBeasiswa({
      siswa_id: siswaId,
      nama_siswa: 'Oki Wibowo',
      provinsi: 'Jawa Barat',
      jenjang_pendidikan: 'S1',
      ipk: 3.5,
    });
    await createBeasiswa({
      siswa_id: siswaId,
      nama_siswa: 'Oki Wibowo',
      provinsi: 'Jawa Barat',
      jenjang_pendidikan: 'S2',
      ipk: 3.8,
    });

    const { agent } = await loginAgent(app, adminEmail, 'Rahasia123!');
    const response = await agent.get(`/api/siswa/${siswaId}/beasiswa`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(2);
    // Urutan jenjang naik: S1 lalu S2.
    expect(response.body.data[0].jenjang_pendidikan).toBe('S1');
    expect(response.body.data[1].jenjang_pendidikan).toBe('S2');
    // IPK harus angka (bukan bentuk internal Decimal).
    expect(typeof response.body.data[0].ipk).toBe('number');
    expect(response.body.data[0].ipk).toBeCloseTo(3.5, 5);
  });

  it('hanya mengembalikan baris yang belum soft-delete', async () => {
    const siswaId = await createSiswa({
      nama: 'Putri Ayu',
      email: uniqueEmail('siswa'),
      provinsi: 'Jawa Barat',
    });
    const idBaris = await createBeasiswa({
      siswa_id: siswaId,
      nama_siswa: 'Putri Ayu',
      jenjang_pendidikan: 'S1',
    });
    await prisma.beasiswa.update({
      where: { id: BigInt(idBaris) },
      data: { deleted_at: new Date() },
    });

    const { agent } = await loginAgent(app, adminEmail, 'Rahasia123!');
    const response = await agent.get(`/api/siswa/${siswaId}/beasiswa`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(0);
  });

  it('user provinsi hanya melihat beasiswa peserta di wilayahnya', async () => {
    const siswaPapua = await createSiswa({
      nama: 'Rizky Pratama',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
    });
    const siswaMaluku = await createSiswa({
      nama: 'Sari Wulandari',
      email: uniqueEmail('siswa'),
      provinsi: 'Maluku',
    });
    await createBeasiswa({ siswa_id: siswaPapua, nama_siswa: 'Rizky Pratama', jenjang_pendidikan: 'S1' });
    await createBeasiswa({ siswa_id: siswaMaluku, nama_siswa: 'Sari Wulandari', jenjang_pendidikan: 'S1' });

    const { agent } = await loginAgent(app, provinsiEmail, 'Rahasia123!');
    const response = await agent.get(`/api/siswa/${siswaPapua}/beasiswa`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
  });
});

describe('Pembayaran — filter siswa_id (R15)', () => {
  it('filter ?siswa_id= hanya mengembalikan baris peserta itu (F35)', async () => {
    // R15: tab "Transkrip & Invoice" di halaman profil memanggil
    // `GET /api/pembayaran?siswa_id=<id>`. SEBELUM fix, `siswa_id` tak
    // pernah masuk ke filters → endpoint mengembalikan SEMUA baris
    // (terbukti: 10 baris dari 10 siswa berbeda).
    const siswaA = await createSiswa({
      nama: 'Filter Satu',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    const siswaB = await createSiswa({
      nama: 'Filter Dua',
      email: uniqueEmail('siswa'),
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });

    const admin = await loginAgent(app, adminEmail, 'Rahasia123!');
    await admin.agent
      .post('/api/pembayaran')
      .set(csrfHeaders(admin.csrfToken))
      .send({ siswa_id: siswaA, dientry_oleh: 'A' });
    await admin.agent
      .post('/api/pembayaran')
      .set(csrfHeaders(admin.csrfToken))
      .send({ siswa_id: siswaB, dientry_oleh: 'A' });

    const response = await admin.agent.get(`/api/pembayaran?siswa_id=${siswaA}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].nama_siswa).toBe('Filter Satu');
  });

  it('filter ?siswa_id= menolak nilai bukan angka tanpa 500 (F35)', async () => {
    const admin = await loginAgent(app, adminEmail, 'Rahasia123!');

    const response = await admin.agent.get('/api/pembayaran?siswa_id=abc');

    // Tak boleh 500 (BigInt('abc') melempar SyntaxError).
    expect(response.status).not.toBe(500);
  });
});
