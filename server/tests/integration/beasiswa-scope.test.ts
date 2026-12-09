import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../../src/lib/prisma';
import { createSiswa, resetDatabase } from '../helpers/db';
import {
  createBeasiswa,
  deleteBeasiswa,
  updateBeasiswa,
  type BeasiswaMutationContext,
} from '../../src/services/beasiswa.mutation.service';

/**
 * Row-scope pada mutasi Beasiswa (level service).
 *
 * ACL legacy hanya memberi `add`/`edit`/`delete` pada `beasiswa` kepada
 * administrator, sehingga jalur HTTP tidak bisa menguji row-scope mutasi.
 * Test ini memanggil service langsung dengan user ber-role `provinsi` untuk
 * memastikan pembatasan wilayah ditegakkan di DALAM server — sama seperti
 * yang sudah dilakukan untuk mutasi Siswa.
 *
 * Row-scope Beasiswa mengikuti `siswa.provinsi` / `siswa.kabkota` (legacy
 * memakai kolom siswa, bukan kolom beasiswa).
 */
describe('Row-scope mutasi Beasiswa', () => {
  let siswaPapuaId: number;
  let siswaJabarId: number;
  let beasiswaPapuaId: number;
  let beasiswaJabarId: number;

  /** Konteks mutasi untuk user provinsi wilayah Papua. */
  const ctxPapua: BeasiswaMutationContext = {
    user: { id: 999, roles: 'provinsi', provinsi: 'Papua', kabkota: 'Jayapura' },
    serverIp: '127.0.0.1',
    requestUrl: '/api/beasiswa/1',
  };

  beforeAll(async () => {
    await resetDatabase();

    siswaPapuaId = await createSiswa({
      nama: 'Siswa Papua',
      email: 'scope-b-papua@pssp.test',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
    });
    siswaJabarId = await createSiswa({
      nama: 'Siswa Jawa Barat',
      email: 'scope-b-jabar@pssp.test',
      provinsi: 'Jawa Barat',
      kabkota: 'Bandung',
    });

    beasiswaPapuaId = await prisma.beasiswa
      .create({
        data: {
          siswa_id: BigInt(siswaPapuaId),
          nama_siswa: 'Siswa Papua',
          provinsi: 'Papua',
          status_siswa: 'Aktif',
          status_beasiswa: 'Aktif',
        },
      })
      .then((row) => Number(row.id));

    beasiswaJabarId = await prisma.beasiswa
      .create({
        data: {
          siswa_id: BigInt(siswaJabarId),
          nama_siswa: 'Siswa Jawa Barat',
          provinsi: 'Jawa Barat',
          status_siswa: 'Aktif',
          status_beasiswa: 'Aktif',
        },
      })
      .then((row) => Number(row.id));
  });

  afterAll(async () => {
    await resetDatabase();
    await prisma.$disconnect();
  });

  it('create dengan siswa di luar wilayah ditolak', async () => {
    await expect(
      createBeasiswa({ siswa_id: siswaJabarId }, ctxPapua),
    ).rejects.toThrow(/luar wilayah/i);

    // Tidak boleh ada baris baru sama sekali.
    const total = await prisma.beasiswa.count();
    expect(total).toBe(2);
  });

  it('create dengan siswa di dalam wilayah berhasil', async () => {
    const hasil = await createBeasiswa(
      { siswa_id: siswaPapuaId, status_siswa: 'Aktif' },
      ctxPapua,
    );
    expect(hasil.id).toBeGreaterThan(0);
  });

  it('update pada baris di luar wilayah ditolak dan data tidak berubah', async () => {
    await expect(
      updateBeasiswa(beasiswaJabarId, { status_siswa: 'Wisuda' }, ctxPapua),
    ).rejects.toThrow(/luar wilayah/i);

    const baris = await prisma.beasiswa.findUnique({
      where: { id: BigInt(beasiswaJabarId) },
    });
    expect(baris?.status_siswa).toBe('Aktif');
  });

  it('update pada baris sendiri berhasil', async () => {
    const hasil = await updateBeasiswa(
      beasiswaPapuaId,
      { status_siswa: 'Wisuda' },
      ctxPapua,
    );
    expect(hasil.id).toBe(beasiswaPapuaId);

    const baris = await prisma.beasiswa.findUnique({
      where: { id: BigInt(beasiswaPapuaId) },
    });
    expect(baris?.status_siswa).toBe('Wisuda');
  });

  it('update yang memindahkan ke siswa luar wilayah ditolak', async () => {
    await expect(
      updateBeasiswa(beasiswaPapuaId, { siswa_id: siswaJabarId }, ctxPapua),
    ).rejects.toThrow(/luar wilayah/i);

    const baris = await prisma.beasiswa.findUnique({
      where: { id: BigInt(beasiswaPapuaId) },
    });
    expect(Number(baris?.siswa_id)).toBe(siswaPapuaId);
  });

  it('delete pada baris di luar wilayah ditolak dan baris tetap aktif', async () => {
    await expect(deleteBeasiswa(beasiswaJabarId, ctxPapua)).rejects.toThrow(/luar wilayah/i);

    const baris = await prisma.beasiswa.findUnique({
      where: { id: BigInt(beasiswaJabarId) },
    });
    expect(baris?.deleted_at).toBeNull();
  });

  it('delete pada baris sendiri berhasil (soft delete)', async () => {
    const hasil = await deleteBeasiswa(beasiswaPapuaId, ctxPapua);
    expect(hasil.id).toBe(beasiswaPapuaId);

    const baris = await prisma.beasiswa.findUnique({
      where: { id: BigInt(beasiswaPapuaId) },
    });
    expect(baris?.deleted_at).not.toBeNull();
  });
});
