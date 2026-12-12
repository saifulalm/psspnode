import { describe, expect, it } from 'vitest';
import {
  AMBANG_KONSENTRASI,
  bandingkanIrisan,
  jumlahKosong,
  momentumTren,
  porsiKosong,
  susunWawasan,
  type AngkaAnalitik,
} from './analisisMendalam';

/** Data dasar: seluruh kolom terisi, tanpa invoice, biaya dari kolom. */
function angkaDasar(timpa: Partial<AngkaAnalitik> = {}): AngkaAnalitik {
  return {
    totalSiswa: 1000,
    totalBeasiswa: 1200,
    totalUniversitas: 200,
    rerataIpk: 3.2,
    totalBiaya: 50000,
    totalRealisasi: 40000,
    sumberBiaya: 'kolom',
    jumlahInvoice: 0,
    invoiceTerbaca: 0,
    invoiceLunas: 0,
    perProvinsi: [
      { provinsi: 'Papua', total: 400 },
      { provinsi: 'Jawa Barat', total: 400 },
      { provinsi: 'Bali', total: 400 },
    ],
    perStatusSiswa: [
      { status_siswa: 'Aktif', total: 1000 },
      { status_siswa: 'Wisuda', total: 200 },
    ],
    perStatusBeasiswa: [
      { status_beasiswa: 'Aktif', total: 900 },
      { status_beasiswa: 'Arsip', total: 300 },
    ],
    perJenjang: [
      { jenjang: 'S1', total: 900 },
      { jenjang: 'S2', total: 300 },
    ],
    perNegara: [
      { negara: 'Amerika Serikat', total: 900 },
      { negara: 'Australia', total: 300 },
    ],
    trenBulanan: [
      { bulan: '2026-01', total: 10 },
      { bulan: '2026-02', total: 20 },
      { bulan: '2026-03', total: 30 },
      { bulan: '2026-04', total: 40 },
      { bulan: '2026-05', total: 50 },
      { bulan: '2026-06', total: 60 },
    ],
    ...timpa,
  };
}

describe('kelengkapan sebaran', () => {
  it('menghitung jumlah dan porsi baris kosong', () => {
    const sebaran = [
      { status_beasiswa: 'Aktif', total: 200 },
      { status_beasiswa: '(Tidak Diisi)', total: 600 },
    ];
    expect(jumlahKosong(sebaran)).toBe(600);
    expect(porsiKosong(sebaran)).toBe(75);
  });

  it('mengembalikan null saat sebaran kosong', () => {
    expect(porsiKosong([])).toBeNull();
    expect(jumlahKosong([])).toBe(0);
  });
});

describe('momentum tren', () => {
  it('membandingkan tiga bulan terakhir dengan tiga sebelumnya', () => {
    const gerak = momentumTren([
      { bulan: '2026-01', total: 10 },
      { bulan: '2026-02', total: 20 },
      { bulan: '2026-03', total: 30 },
      { bulan: '2026-04', total: 40 },
      { bulan: '2026-05', total: 50 },
      { bulan: '2026-06', total: 60 },
    ]);
    expect(gerak.sebelumnya).toBe(60);
    expect(gerak.sekarang).toBe(150);
    expect(gerak.selisih).toBe(90);
    expect(gerak.persen).toBe(150);
  });

  it('tidak mengarang persen saat periode pembanding nol', () => {
    const gerak = momentumTren([
      { bulan: '2026-01', total: 0 },
      { bulan: '2026-02', total: 0 },
      { bulan: '2026-03', total: 0 },
      { bulan: '2026-04', total: 1 },
      { bulan: '2026-05', total: 1 },
      { bulan: '2026-06', total: 1 },
    ]);
    expect(gerak.sebelumnya).toBe(0);
    expect(gerak.persen).toBeNull();
  });
});

describe('perbandingan irisan vs seluruh data', () => {
  it('menghitung selisih, persen, dan porsi tiap metrik', () => {
    const irisan = angkaDasar({ totalSiswa: 400, totalBeasiswa: 300, rerataIpk: 2.8 });
    const baris = bandingkanIrisan(irisan, angkaDasar());
    const siswa = baris.find((b) => b.id === 'siswa');
    expect(siswa).toMatchObject({ sekarang: 400, dasar: 1000, selisih: -600, persen: -60, porsi: 40 });

    const ipk = baris.find((b) => b.id === 'ipk');
    expect(ipk?.selisih).toBeCloseTo(-0.4, 5);
    expect(ipk?.porsi).toBeCloseTo(87.5, 5);
  });

  it('mengembalikan null saat nilai dasar tidak ada', () => {
    const baris = bandingkanIrisan(angkaDasar({ rerataIpk: null }), angkaDasar({ rerataIpk: null }));
    const ipk = baris.find((b) => b.id === 'ipk');
    expect(ipk?.selisih).toBeNull();
    expect(ipk?.persen).toBeNull();
    expect(ipk?.porsi).toBeNull();
  });

  it('delta nol saat filter tidak mengubah irisan', () => {
    const baris = bandingkanIrisan(angkaDasar(), angkaDasar());
    expect(baris.every((b) => b.selisih === 0)).toBe(true);
  });
});

describe('wawasan otomatis', () => {
  it('menandai kolom status beasiswa yang banyak kosong sebagai risiko', () => {
    const wawasan = susunWawasan(
      angkaDasar({
        perStatusBeasiswa: [
          { status_beasiswa: 'Aktif', total: 100 },
          { status_beasiswa: '(Tidak Diisi)', total: 900 },
        ],
      }),
    );
    const status = wawasan.find((w) => w.id === 'status-beasiswa');
    expect(status?.tingkat).toBe('risiko');
    expect(status?.uraian.vars?.persen).toBe(90);
  });

  it('menempatkan risiko sebelum perhatian dan kekuatan', () => {
    const wawasan = susunWawasan(
      angkaDasar({
        perStatusBeasiswa: [{ status_beasiswa: '(Tidak Diisi)', total: 1200 }],
        perProvinsi: [
          { provinsi: 'Papua', total: 840 },
          { provinsi: 'Papua Pegunungan', total: 300 },
          { provinsi: 'Bali', total: 60 },
        ],
      }),
    );
    const tingkat = wawasan.map((w) => w.tingkat);
    const pertamaPerhatian = tingkat.indexOf('perhatian');
    const terakhirRisiko = tingkat.lastIndexOf('risiko');
    expect(terakhirRisiko).toBeLessThan(pertamaPerhatian === -1 ? tingkat.length : pertamaPerhatian);
  });

  it('menyorot konsentrasi dua provinsi terbesar di atas ambang', () => {
    const wawasan = susunWawasan(
      angkaDasar({
        perProvinsi: [
          { provinsi: 'Papua', total: 840 },
          { provinsi: 'Papua Pegunungan', total: 300 },
          { provinsi: 'Bali', total: 60 },
        ],
      }),
    );
    expect(AMBANG_KONSENTRASI).toBe(70);
    expect(wawasan.some((w) => w.id === 'konsentrasi')).toBe(true);
  });

  it('menandai kolom biaya yang kosong saat angka diambil dari kolom', () => {
    const wawasan = susunWawasan(angkaDasar({ totalBiaya: 0, totalRealisasi: 0 }));
    expect(wawasan.some((w) => w.id === 'biaya-kosong')).toBe(true);
  });

  it('tidak menuduh biaya kosong saat angka berasal dari invoice', () => {
    const wawasan = susunWawasan(
      angkaDasar({ totalBiaya: 0, totalRealisasi: 0, sumberBiaya: 'invoice', jumlahInvoice: 4 }),
    );
    expect(wawasan.some((w) => w.id === 'biaya-kosong')).toBe(false);
  });

  it('menghasilkan satu wawasan kekuatan saat semua data lengkap', () => {
    const wawasan = susunWawasan(
      angkaDasar({ trenBulanan: [{ bulan: '2026-01', total: 0 }, { bulan: '2026-02', total: 0 }] }),
    );
    expect(wawasan.length).toBe(1);
    expect(wawasan[0]).toMatchObject({ id: 'lengkap', tingkat: 'kuat' });
  });
});
