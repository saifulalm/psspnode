import { describe, it, expect } from 'vitest';
import {
  kategoriIpk,
  kategoriKeberlanjutan,
  kunciKabkota,
  aliasNegara,
  jumlahBaris,
  pilihBarisTerbaru,
} from '../../src/services/dashboard.demografi.service';

/**
 * Kontrak derivasi dashboard demografi (R25).
 *
 * Test ini mengunci tiga hal yang PATUT dijaga:
 *
 * 1. **Kategori keberlanjutan harus cocok data nyata.** Wordlist versi awal
 *    (cuti/tunda/suspend + evaluasi/perpanjang/periksa/review di
 *    `catatan_status_siswa`) menghasilkan 0 baris untuk 2 dari 5 kategori —
 *    jejak evaluasi sebenarnya ada di `hasil_evaluasi` / `keterangan`.
 *
 * 2. **Kategori IPK** — 4 tingkat dengan batas yang benar (3,5 / 3,0 / 2,5).
 *
 * 3. **Kunci kab/kota tak boleh menggabung regency dengan kota.**
 *    "Kabupaten Jayapura" dan "Kota Jayapura" adalah dua wilayah berbeda.
 */

/** Baris dengan kolom kosong — helper supaya tak perlu tulis semua field. */
function baris(
  isi: Partial<{
    status_siswa: string | null;
    status_beasiswa: string | null;
    catatan_status_siswa: string | null;
    catatan_evaluasi_transkrip_khs: string | null;
    hasil_evaluasi: string | null;
    keterangan: string | null;
    tanggal_lulus: Date | null;
  }> = {},
) {
  return {
    status_siswa: isi.status_siswa ?? null,
    status_beasiswa: isi.status_beasiswa ?? null,
    catatan_status_siswa: isi.catatan_status_siswa ?? null,
    catatan_evaluasi_transkrip_khs: isi.catatan_evaluasi_transkrip_khs ?? null,
    hasil_evaluasi: isi.hasil_evaluasi ?? null,
    keterangan: isi.keterangan ?? null,
    tanggal_lulus: isi.tanggal_lulus ?? null,
  };
}

describe('Kategori keberlanjutan', () => {
  it('menempatkan status_siswa "Tidak Aktif" ke Cuti/Penangguhan', () => {
    expect(kategoriKeberlanjutan(baris({ status_siswa: 'Tidak Aktif' }))).toBe(
      'Cuti/Penangguhan',
    );
  });

  it('mengenali kata "cuti" pada catatan status', () => {
    expect(
      kategoriKeberlanjutan(
        baris({ catatan_status_siswa: 'Siswa cuti karena keterlambatan pembayaran' }),
      ),
    ).toBe('Cuti/Penangguhan');
  });

  it('mengenali kata "cuti" pada catatan evaluasi transkrip', () => {
    expect(
      kategoriKeberlanjutan(
        baris({
          catatan_evaluasi_transkrip_khs: 'Siswa sementara cuti dikarekan pemda terlambat',
        }),
      ),
    ).toBe('Cuti/Penangguhan');
  });

  it('mengenali status_beasiswa "Tidak aktif S1" sebagai Cuti/Penangguhan', () => {
    expect(kategoriKeberlanjutan(baris({ status_beasiswa: 'Tidak aktif S1' }))).toBe(
      'Cuti/Penangguhan',
    );
  });

  it('mengenali status_siswa "Wisuda" sebagai Wisuda/Lulus', () => {
    expect(kategoriKeberlanjutan(baris({ status_siswa: 'Wisuda' }))).toBe(
      'Wisuda/Lulus',
    );
  });

  it('mengenali tanggal_lulus terisi sebagai Wisuda/Lulus', () => {
    expect(
      kategoriKeberlanjutan(baris({ tanggal_lulus: new Date('2025-12-01') })),
    ).toBe('Wisuda/Lulus');
  });

  it('mengenali status_beasiswa "Selesai S1" sebagai Wisuda/Lulus', () => {
    expect(kategoriKeberlanjutan(baris({ status_beasiswa: 'Selesai S1' }))).toBe(
      'Wisuda/Lulus',
    );
  });

  it('mengenali jejak evaluasi pada hasil_evaluasi sebagai Perpanjangan/Evaluasi', () => {
    // Ini regresi utama: kata "evaluasi" TIDAK ada di `catatan_status_siswa`.
    expect(
      kategoriKeberlanjutan(
        baris({
          hasil_evaluasi:
            'IPK 1,98. Siswa disarankan mengikuti kelas Summer. (dievaluasi 30 Januari 2025)',
        }),
      ),
    ).toBe('Perpanjangan/Evaluasi');
  });

  it('mengenali jejak evaluasi pada keterangan sebagai Perpanjangan/Evaluasi', () => {
    expect(
      kategoriKeberlanjutan(
        baris({ keterangan: 'Kredit 105, GPA 2.71. (evaluasi per 3 Maret 2026)' }),
      ),
    ).toBe('Perpanjangan/Evaluasi');
  });

  it('mengenali status_siswa "Aktif" sebagai Aktif Studi', () => {
    expect(kategoriKeberlanjutan(baris({ status_siswa: 'Aktif' }))).toBe(
      'Aktif Studi',
    );
  });

  it('baris tanpa penanda apa pun masuk Belum Terdata', () => {
    expect(kategoriKeberlanjutan(baris())).toBe('Belum Terdata');
  });

  it('prioritas: baris wisuda dengan catatan evaluasi tetap masuk Wisuda/Lulus', () => {
    expect(
      kategoriKeberlanjutan(
        baris({
          status_siswa: 'Wisuda',
          hasil_evaluasi: 'Sudah dievaluasi pada Februari 2026',
        }),
      ),
    ).toBe('Wisuda/Lulus');
  });
});

describe('Kategori IPK', () => {
  it('4.0 → Sangat Memuaskan', () => {
    expect(kategoriIpk(4)).toBe('Sangat Memuaskan');
  });

  it('3.5 → Sangat Memuaskan', () => {
    expect(kategoriIpk(3.5)).toBe('Sangat Memuaskan');
  });

  it('3.49 → Memuaskan', () => {
    expect(kategoriIpk(3.49)).toBe('Memuaskan');
  });

  it('3.0 → Memuaskan', () => {
    expect(kategoriIpk(3)).toBe('Memuaskan');
  });

  it('2.5 → Cukup', () => {
    expect(kategoriIpk(2.5)).toBe('Cukup');
  });

  it('2.49 → Perlu Perhatian', () => {
    expect(kategoriIpk(2.49)).toBe('Perlu Perhatian');
  });
});

describe('Kunci kab/kota', () => {
  it('"Kabupaten Jayapura" dan "Jayapura" polos adalah satu wilayah', () => {
    expect(kunciKabkota('Kabupaten Jayapura')).toBe(kunciKabkota('Jayapura'));
  });

  it('"Kota Jayapura" TIDAK digabung dengan regency', () => {
    expect(kunciKabkota('Kota Jayapura')).not.toBe(kunciKabkota('Kabupaten Jayapura'));
  });

  it('nama kosong menghasilkan kunci kosong', () => {
    expect(kunciKabkota(null)).toBe('');
    expect(kunciKabkota('   ')).toBe('');
  });
});

describe('Alias nama negara', () => {
  it('memetakan nama Indonesia ke nama GeoJSON', () => {
    expect(aliasNegara('Amerika Serikat')).toBe('United States of America');
    expect(aliasNegara('Inggris')).toBe('United Kingdom');
    expect(aliasNegara('Korea Selatan')).toBe('South Korea');
  });

  it('memakai nama yang sama persis untuk negara tanpa alias', () => {
    expect(aliasNegara('Indonesia')).toBe('Indonesia');
    expect(aliasNegara('Australia')).toBe('Australia');
  });

  it('mengembalikan null untuk nama tak dikenal', () => {
    expect(aliasNegara('Negara Fiktif')).toBeNull();
    expect(aliasNegara(null)).toBeNull();
  });
});

describe('jumlahBaris', () => {
  it('membaca bentuk objek _count', () => {
    expect(jumlahBaris({ _all: 42 })).toBe(42);
  });

  it('mengembalikan 0 untuk bentuk tak dikenal', () => {
    expect(jumlahBaris(undefined)).toBe(0);
    expect(jumlahBaris(null)).toBe(0);
  });
});

describe('pilihBarisTerbaru (dedup per peserta, R33)', () => {
  /** Baris beasiswa minimal — hanya kolom yang dipakai dedup. */
  function barisBeasiswa(isi: {
    id: number;
    siswa_id: number;
    tahun_akhir_beasiswa?: number | null;
    tahun_dimulai_beasiswa?: number | null;
  }) {
    return {
      id: BigInt(isi.id),
      siswa_id: BigInt(isi.siswa_id),
      tahun_akhir_beasiswa: isi.tahun_akhir_beasiswa ?? null,
      tahun_dimulai_beasiswa: isi.tahun_dimulai_beasiswa ?? null,
    };
  }

  it('menyisakan satu baris per siswa_id', () => {
    const hasil = pilihBarisTerbaru([
      barisBeasiswa({ id: 1, siswa_id: 10 }),
      barisBeasiswa({ id: 2, siswa_id: 10 }),
      barisBeasiswa({ id: 3, siswa_id: 20 }),
    ]);
    expect(hasil).toHaveLength(2);
    expect(hasil.map((r) => Number(r.siswa_id)).sort()).toEqual([10, 20]);
  });

  it('memilih tahun_akhir_beasiswa terbesar (studi terakhir)', () => {
    const hasil = pilihBarisTerbaru([
      barisBeasiswa({ id: 1, siswa_id: 10, tahun_akhir_beasiswa: 2020 }),
      barisBeasiswa({ id: 2, siswa_id: 10, tahun_akhir_beasiswa: 2024 }),
    ]);
    expect(Number(hasil[0].id)).toBe(2);
  });

  it('memakai tahun_dimulai sebagai pemecah seri saat tahun akhir sama', () => {
    const hasil = pilihBarisTerbaru([
      barisBeasiswa({ id: 1, siswa_id: 10, tahun_akhir_beasiswa: 2024, tahun_dimulai_beasiswa: 2018 }),
      barisBeasiswa({ id: 2, siswa_id: 10, tahun_akhir_beasiswa: 2024, tahun_dimulai_beasiswa: 2020 }),
    ]);
    expect(Number(hasil[0].id)).toBe(2);
  });

  it('memakai id terbesar saat semua tahun sama (hasil deterministik)', () => {
    const hasil = pilihBarisTerbaru([
      barisBeasiswa({ id: 7, siswa_id: 10 }),
      barisBeasiswa({ id: 9, siswa_id: 10 }),
      barisBeasiswa({ id: 8, siswa_id: 10 }),
    ]);
    expect(Number(hasil[0].id)).toBe(9);
  });

  it('baris tanpa tahun kalah dari baris bertahun', () => {
    const hasil = pilihBarisTerbaru([
      barisBeasiswa({ id: 1, siswa_id: 10 }),
      barisBeasiswa({ id: 2, siswa_id: 10, tahun_akhir_beasiswa: 2019 }),
    ]);
    expect(Number(hasil[0].id)).toBe(2);
  });

  it('urutan masukan tak mengubah hasil', () => {
    const baris = [
      barisBeasiswa({ id: 1, siswa_id: 10, tahun_akhir_beasiswa: 2020 }),
      barisBeasiswa({ id: 2, siswa_id: 10, tahun_akhir_beasiswa: 2024 }),
    ];
    const maju = pilihBarisTerbaru(baris);
    const mundur = pilihBarisTerbaru([...baris].reverse());
    expect(Number(maju[0].id)).toBe(Number(mundur[0].id));
  });

  it('mengembalikan daftar kosong untuk masukan kosong', () => {
    expect(pilihBarisTerbaru([])).toEqual([]);
  });
});
