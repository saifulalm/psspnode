import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { prisma } from '../../src/lib/prisma';
import { createUser, resetDatabase } from '../helpers/db';

/**
 * Mutasi dan jejak audit harus berada dalam SATU transaksi.
 *
 * Kalau keduanya terpisah, kegagalan penulisan audit meninggalkan data yang
 * sudah berubah tanpa jejak — mutasi "berhasil" tapi tidak tercatat.
 * Test ini memaksa `writeAudit` gagal lalu memeriksa bahwa data TIDAK
 * berubah sama sekali.
 */

// `writeAudit` dimock agar selalu gagal — meniru kegagalan database saat
// menulis `audit_log` / `app_logs`.
vi.mock('../../src/services/audit.service', () => ({
  writeAudit: vi.fn(async () => {
    throw new Error('GAGAL-AUDIT-SIMULASI');
  }),
}));

const { createSiswa, updateSiswa, deleteSiswa } = await import(
  '../../src/services/siswa.mutation.service'
);

describe('Mutasi & audit dalam satu transaksi', () => {
  let siswaId: number;

  const ctx = {
    user: { id: 1, roles: 'administrator', provinsi: null, kabkota: null },
    serverIp: '127.0.0.1',
    requestUrl: '/api/siswa',
  };

  beforeAll(async () => {
    await resetDatabase();
    await createUser({
      email: 'tx-admin@pssp.test',
      password: 'Admin123!',
      roles: 'administrator',
    });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('create yang gagal menulis audit tidak boleh meninggalkan baris', async () => {
    await expect(
      createSiswa(
        {
          nama: 'Siswa-transaksi',
          email: 'tx-siswa@pssp.test',
          provinsi: 'Papua',
        },
        ctx,
      ),
    ).rejects.toThrow(/GAGAL-AUDIT-SIMULASI/);

    const baris = await prisma.siswa.findFirst({
      where: { email: 'tx-siswa@pssp.test' },
    });
    expect(baris).toBeNull();
  });

  it('update yang gagal menulis audit tidak boleh mengubah data', async () => {
    // Buat baris lebih dulu dengan writeAudit yang berfungsi.
    const { writeAudit: asli } = await import('../../src/services/audit.service');
    void asli;

    const dibuat = await prisma.siswa.create({
      data: {
        nama: 'Siswa-asan',
        email: 'tx-asan@pssp.test',
        provinsi: 'Papua',
      },
    });
    siswaId = Number(dibuat.id);

    await expect(
      updateSiswa(siswaId, { nama: 'Siswa Berubah' }, ctx),
    ).rejects.toThrow(/GAGAL-AUDIT-SIMULASI/);

    const baris = await prisma.siswa.findUnique({ where: { id: BigInt(siswaId) } });
    expect(baris?.nama).toBe('Siswa-asan');
  });

  it('delete yang gagal menulis audit tidak boleh menandai baris terhapus', async () => {
    await expect(deleteSiswa(siswaId, ctx)).rejects.toThrow(/GAGAL-AUDIT-SIMULASI/);

    const baris = await prisma.siswa.findUnique({ where: { id: BigInt(siswaId) } });
    expect(baris?.deleted_at).toBeNull();
  });
});
