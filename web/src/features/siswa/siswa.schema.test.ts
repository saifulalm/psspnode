import { describe, it, expect } from 'vitest';
import { siswaFormSchema } from './siswa.schema';

/**
 * Kontrak skema form Siswa:
 * - field opsional boleh dikosongkan (dikirim sebagai string kosong dari form),
 * - field wajib tetap divalidasi.
 */
describe('siswaFormSchema', () => {
  it('menerima field opsional yang dikosongkan', () => {
    const hasil = siswaFormSchema.safeParse({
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
    const hasil = siswaFormSchema.safeParse({
      nama: '   ',
      email: 'budi@example.test',
      provinsi: 'Papua',
    });

    expect(hasil.success).toBe(false);
  });

  it('menolak email tidak valid', () => {
    const hasil = siswaFormSchema.safeParse({
      nama: 'Budi',
      email: 'bukan-email',
      provinsi: 'Papua',
    });

    expect(hasil.success).toBe(false);
  });

  it('menolak provinsi kosong', () => {
    const hasil = siswaFormSchema.safeParse({
      nama: 'Budi',
      email: 'budi@example.test',
      provinsi: '',
    });

    expect(hasil.success).toBe(false);
  });

  it('menolak jenis kelamin di luar daftar enum', () => {
    const hasil = siswaFormSchema.safeParse({
      nama: 'Budi',
      email: 'budi@example.test',
      provinsi: 'Papua',
      jkelamin: 'LAKI-LAKI',
    });

    expect(hasil.success).toBe(false);
  });
});
