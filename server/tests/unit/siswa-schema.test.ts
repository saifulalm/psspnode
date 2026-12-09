import { describe, it, expect } from 'vitest';
import { siswaSchema, siswaUpdateSchema } from '../../src/services/siswa.mutation.service';

/**
 * Kontrak skema body Siswa di server:
 * - kolom opsional yang dikirim sebagai string kosong harus diterima
 *   (form web mengirim `''` untuk field yang tidak diisi),
 * - kolom wajib tetap divalidasi.
 */
describe('siswaSchema', () => {
  it('menerima kolom opsional kosong', () => {
    const hasil = siswaSchema.safeParse({
      nama: 'Budi',
      email: 'budi@example.test',
      provinsi: 'Papua',
      nik: '',
      notelp: '',
      kabkota: '',
      alamat: '',
      profilephoto: '',
      dientry_oleh: '',
    });

    expect(hasil.success).toBe(true);
  });

  it('menolak nama kosong', () => {
    const hasil = siswaSchema.safeParse({
      nama: '  ',
      email: 'budi@example.test',
      provinsi: 'Papua',
    });

    expect(hasil.success).toBe(false);
  });

  it('menolak email tidak valid', () => {
    const hasil = siswaSchema.safeParse({
      nama: 'Budi',
      email: 'bukan-email',
      provinsi: 'Papua',
    });

    expect(hasil.success).toBe(false);
  });

  it('update schema menerima kolom opsional kosong', () => {
    const hasil = siswaUpdateSchema.safeParse({ kabkota: '' });
    expect(hasil.success).toBe(true);
  });
});
