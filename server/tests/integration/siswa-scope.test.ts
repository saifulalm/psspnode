import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, resetDatabase } from '../helpers/db';
import {
  bulkDeleteSiswa,
  deleteSiswa,
  updateSiswa,
  type MutationContext,
} from '../../src/services/siswa.mutation.service';

/**
 * Row-scope pada mutasi Siswa (level service).
 *
 * ACL legacy hanya memberi `edit`/`delete` kepada administrator, sehingga
 * jalur HTTP tidak bisa menguji row-scope mutasi. Test ini memanggil service
 * langsung dengan user ber-role `provinsi` untuk memastikan pembatasan
 * wilayah ditegakkan di DALAM server, bukan hanya di UI.
 */
describe('Row-scope mutasi Siswa', () => {
  let siswaPapuaId: number;
  let siswaJabarId: number;

  /** Konteks mutasi untuk user provinsi wilayah Papua. */
  const ctxPapua: MutationContext = {
    user: { id: 999, roles: 'provinsi', provinsi: 'Papua', kabkota: 'Jayapura' },
    serverIp: '127.0.0.1',
    requestUrl: '/api/siswa/1',
  };

  beforeAll(async () => {
    await resetDatabase();

    siswaPapuaId = await createSiswa({
      nama: 'Siswa Papua',
      email: 'scope-papua@pssp.test',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    siswaJabarId = await createSiswa({
      nama: 'Siswa Jawa Barat',
      email: 'scope-jabar@pssp.test',
      provinsi: 'Jawa Barat',
      kabkota: 'Bandung',
    });
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('update pada baris di luar wilayah ditolak dan data tidak berubah', async () => {
    await expect(updateSiswa(siswaJabarId, { nama: 'Berhasil Diubah' }, ctxPapua)).rejects.toThrow(
      /luar wilayah/i,
    );

    const baris = await prisma.siswa.findUnique({ where: { id: BigInt(siswaJabarId) } });
    expect(baris?.nama).toBe('Siswa Jawa Barat');
  });

  it('update pada baris sendiri berhasil', async () => {
    const hasil = await updateSiswa(siswaPapuaId, { nama: 'Papua Diperbarui' }, ctxPapua);
    expect(hasil.id).toBe(siswaPapuaId);

    const baris = await prisma.siswa.findUnique({ where: { id: BigInt(siswaPapuaId) } });
    expect(baris?.nama).toBe('Papua Diperbarui');
  });

  it('delete pada baris di luar wilayah ditolak dan baris tetap aktif', async () => {
    await expect(deleteSiswa(siswaJabarId, ctxPapua)).rejects.toThrow(/luar wilayah/i);

    const baris = await prisma.siswa.findUnique({ where: { id: BigInt(siswaJabarId) } });
    expect(baris?.deleted_at).toBeNull();
  });

  it('bulk delete dengan satu id luar wilayah ditolak wholly', async () => {
    await expect(
      bulkDeleteSiswa([siswaPapuaId, siswaJabarId], ctxPapua),
    ).rejects.toThrow(/luar wilayah/i);

    // Baris yang sah juga tidak boleh ikut terhapus.
    const papua = await prisma.siswa.findUnique({ where: { id: BigInt(siswaPapuaId) } });
    const jabar = await prisma.siswa.findUnique({ where: { id: BigInt(siswaJabarId) } });
    expect(papua?.deleted_at).toBeNull();
    expect(jabar?.deleted_at).toBeNull();
  });

  it('bulk delete dengan id milik sendiri berhasil', async () => {
    const hasil = await bulkDeleteSiswa([siswaPapuaId], ctxPapua);
    expect(hasil.deleted).toBe(1);

    const baris = await prisma.siswa.findUnique({ where: { id: BigInt(siswaPapuaId) } });
    expect(baris?.deleted_at).not.toBeNull();
  });
});
