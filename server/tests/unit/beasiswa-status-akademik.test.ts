import { describe, it, expect } from 'vitest';
import {
  KATEGORI_STATUS_AKADEMIK,
  normalisasiStatusAkademik,
} from '../../src/services/beasiswa.service';

/**
 * Normalisasi status akademik peserta (R26).
 *
 * Kolom `status_akademik` di database kosong, sementara nilai aslinya
 * disimpan di kolom `notes` — importer staging memetakan kolom
 * "Status Akademik" dari spreadsheet ke `notes`. Tanpa normalisasi,
 * kartu "Monitoring Akademik" selalu menampilkan "Belum tercatat"
 * padahal 363 baris sebenarnya punya kategori status.
 */
describe('Normalisasi status akademik', () => {
  it('mengambil status dari kolom notes bila kolom status_akademik kosong', () => {
    const hasil = normalisasiStatusAkademik([
      { status_akademik: null, notes: 'Sangat Baik' },
    ]);

    expect(hasil[0].status_akademik).toBe('Sangat Baik');
  });

  it('mempertahankan status_akademik yang sudah terisi', () => {
    const hasil = normalisasiStatusAkademik([
      { status_akademik: 'Baik', notes: 'Kurang' },
    ]);

    expect(hasil[0].status_akademik).toBe('Baik');
  });

  it('mengabaikan notes yang bukan kategori resmi', () => {
    const hasil = normalisasiStatusAkademik([
      { status_akademik: null, notes: 'catatan bebas' },
      { status_akademik: null, notes: '-' },
      { status_akademik: null, notes: null },
    ]);

    expect(hasil.map((row) => row.status_akademik)).toEqual([null, null, null]);
  });

  it('memangkas spasi pada nilai notes', () => {
    const hasil = normalisasiStatusAkademik([
      { status_akademik: null, notes: '  Cukup  ' },
    ]);

    expect(hasil[0].status_akademik).toBe('Cukup');
  });

  it('daftar kategori resmi sesuai legend pada UI', () => {
    expect([...KATEGORI_STATUS_AKADEMIK]).toEqual([
      'Sangat Baik',
      'Baik',
      'Cukup',
      'Kurang',
    ]);
  });
});
