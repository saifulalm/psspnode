import { describe, it, expect } from 'vitest';
import { beasiswaFormSchema, KOSONG_BEASISWA } from './beasiswa.schema';

/**
 * Kontrak skema form Beasiswa (langkah "Data Beasiswa" pada wizard):
 * - field opsional boleh dikosongkan (dikirim sebagai string kosong dari form),
 * - IPK divalidasi sebagai angka 0–4,
 * - nilai numerik TIDAK dikoerce (tetap string — input = output),
 * - field wajib tetap divalidasi.
 */
describe('beasiswaFormSchema', () => {
  it('menerima field opsional yang dikosongkan', () => {
    const hasil = beasiswaFormSchema.safeParse({
      nama_siswa: 'Budi',
      ...Object.fromEntries(
        Object.entries(KOSONG_BEASISWA).filter(([key]) => key !== 'nama_siswa'),
      ),
    });

    expect(hasil.success).toBe(true);
  });

  it('menerima nama kosong — field wajib legacy hanya petunjuk, server yang menegakkan', () => {
    // Legacy menandai field dengan bintang merah sebagai PETUNJUK; server
    // hanya mewajibkan `siswa_id`. Skema klien tidak boleh lebih ketat
    // dari server — kalau tidak, form yang sah jadi ditolak.
    const hasil = beasiswaFormSchema.safeParse({ nama_siswa: '   ' });
    expect(hasil.success).toBe(true);
  });

  it('menolak IPK di luar rentang 0–4', () => {
    const hasil = beasiswaFormSchema.safeParse({ nama_siswa: 'Budi', ipk: '4.5' });
    expect(hasil.success).toBe(false);
  });

  it('menolak IPK yang bukan angka', () => {
    const hasil = beasiswaFormSchema.safeParse({ nama_siswa: 'Budi', ipk: 'abc' });
    expect(hasil.success).toBe(false);
  });

  it('menerima IPK desimal yang valid', () => {
    const hasil = beasiswaFormSchema.safeParse({ nama_siswa: 'Budi', ipk: '3.75' });
    expect(hasil.success).toBe(true);
  });

  it('IPK tetap berupa string (tidak dikoerce menjadi angka)', () => {
    const hasil = beasiswaFormSchema.safeParse({ nama_siswa: 'Budi', ipk: '3.75' });
    expect(hasil.success).toBe(true);
    if (hasil.success) {
      expect(hasil.data.ipk).toBe('3.75');
    }
  });

  it('menolak status beasiswa di luar daftar enum', () => {
    const hasil = beasiswaFormSchema.safeParse({
      nama_siswa: 'Budi',
      status_beasiswa: 'Tidak Dikenal',
    });
    expect(hasil.success).toBe(false);
  });

  it('menolak IPK negatif', () => {
    const hasil = beasiswaFormSchema.safeParse({ nama_siswa: 'Budi', ipk: '-1' });
    expect(hasil.success).toBe(false);
  });
});
