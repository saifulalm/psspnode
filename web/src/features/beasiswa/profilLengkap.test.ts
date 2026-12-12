import { describe, it, expect } from 'vitest';
import {
  gabungIdentitas,
  hitungKelengkapan,
  invoiceTerakhir,
  ringkasAkademik,
  transkripTerbaru,
} from './profilLengkap';

/**
 * Tes modul resolusi profil lintas tabel.
 *
 * Kasus inti: kolom `siswa` yang tak pernah terisi pada data produksi
 * (kabkota 0%, notelp 0%, alamat 0%) tetap bisa tampil dari sumber yang
 * saling berkaitan, dan nilai yang tampil selalu membawa asal datanya.
 */

describe('gabungIdentitas', () => {
  it('mengisi Kab/Kota dari asal_daerah beasiswa saat siswa.kabkota kosong', () => {
    const hasil = gabungIdentitas(
      { provinsi: 'Provinsi Papua', kabkota: null },
      { asal_daerah: 'Kabupaten Mamberamo Raya' },
    );

    expect(hasil.kabKota).toEqual({ nilai: 'Kabupaten Mamberamo Raya', sumber: 'data beasiswa' });
    expect(hasil.provinsi).toEqual({ nilai: 'Provinsi Papua', sumber: 'data peserta' });
  });

  it('mengutamakan data peserta bila tersedia', () => {
    const hasil = gabungIdentitas(
      { nik: '1234567890', jkelamin: 'Perempuan' },
      { nik: '9999999999', jenis_kelamin: 'Laki-laki' },
    );

    expect(hasil.nik).toEqual({ nilai: '1234567890', sumber: 'data peserta' });
    expect(hasil.jenisKelamin).toEqual({ nilai: 'Perempuan', sumber: 'data peserta' });
  });

  it('mengisi email dari email_akademik beasiswa', () => {
    const hasil = gabungIdentitas({ email: null }, { email_akademik: 'siswa@kampus.ac.id' });

    expect(hasil.email).toEqual({ nilai: 'siswa@kampus.ac.id', sumber: 'data beasiswa' });
  });

  it('menghasilkan null bertanda sumber null bila semua sumber kosong', () => {
    const hasil = gabungIdentitas({ notelp: null }, { asal_daerah: null });

    expect(hasil.telepon).toEqual({ nilai: null, sumber: null });
    expect(hasil.kabKota).toEqual({ nilai: null, sumber: null });
  });

  it('tidak menganggap string kosong sebagai terisi', () => {
    const hasil = gabungIdentitas({ nik: '   ' }, { nik: '  ' });

    expect(hasil.nik).toEqual({ nilai: null, sumber: null });
  });
});

describe('hitungKelengkapan', () => {
  it('menghitung persen dan daftar kosong dari identitas gabungan', () => {
    const identitas = gabungIdentitas(
      { provinsi: 'Provinsi Papua', kabkota: null, notelp: null, alamat: null },
      { asal_daerah: 'Kabupaten Mamberamo Raya', email_akademik: 'a@b.c' },
    );
    const hasil = hitungKelengkapan(identitas);

    // Terisi: provinsi, kabKota, email → 3 dari 7.
    expect(hasil.terisi).toBe(3);
    expect(hasil.total).toBe(7);
    expect(hasil.persen).toBe(43);
    expect(hasil.kosong.map((item) => item.kunci)).toEqual(['nik', 'jenisKelamin', 'telepon', 'alamat']);
  });

  it('menyediakan arahan pengisian untuk tiap field kosong', () => {
    const hasil = hitungKelengkapan(gabungIdentitas(null, null));

    const telepon = hasil.kosong.find((item) => item.kunci === 'telepon');
    expect(telepon?.tempatPengisian).toContain('Form peserta');
  });

  it('kosong berjumlah 0 saat identitas lengkap', () => {
    const identitas = gabungIdentitas(
      {
        nik: '1', jkelamin: 'Laki-laki', provinsi: 'P', kabkota: 'K',
        email: 'e', notelp: 't', alamat: 'a',
      },
      null,
    );
    const hasil = hitungKelengkapan(identitas);

    expect(hasil).toMatchObject({ terisi: 7, total: 7, persen: 100, kosong: [] });
  });
});

describe('ringkasAkademik', () => {
  it('memakai IPK beasiswa dan periode informasi_periode_ipk bila ada', () => {
    const hasil = ringkasAkademik(
      { ipk: 3.75, informasi_periode_ipk: '2025/2026 · Genap' },
      [],
    );

    expect(hasil.ipk).toEqual({ nilai: '3,75', sumber: 'data beasiswa' });
    expect(hasil.periode).toEqual({ nilai: '2025/2026 · Genap', sumber: 'data beasiswa' });
  });

  it('mengambil IPK dari berkas transkrip terbaru saat beasiswa kosong', () => {
    const hasil = ringkasAkademik(
      { ipk: null, informasi_periode_ipk: null },
      [
        { id: 10, tipe: 'Transkrip', jenjang: 'S1', tahun_akademik: 2023, semester: 'Ganjil', ip: 3.1, ipk: 3.2 },
        { id: 11, tipe: 'Transkrip', jenjang: 'S2', tahun_akademik: 2024, semester: 'Genap', ip: 3.6, ipk: 3.4 },
        { id: 12, tipe: 'KTP', jenjang: 'S2', tahun_akademik: 2025, semester: 'Ganjil', ip: null, ipk: null },
      ],
    );

    expect(hasil.ipk).toEqual({ nilai: '3,40', sumber: 'berkas transkrip' });
    expect(hasil.periode).toEqual({ nilai: '2024/2025 · Genap', sumber: 'berkas transkrip' });
  });

  it('transkripTerbaru mengabaikan unggahan tanpa IPK', () => {
    const hasil = transkripTerbaru([
      { id: 5, tipe: 'KTP', jenjang: 'S1', tahun_akademik: 2025, semester: null, ip: null, ipk: null },
    ]);

    expect(hasil).toBeNull();
  });

  it('memilih unggahan id terbesar saat tahun akademik sama', () => {
    const terpilih = transkripTerbaru([
      { id: 7, tipe: 'Transkrip', jenjang: 'S1', tahun_akademik: 2024, semester: 'Ganjil', ip: null, ipk: 3.0 },
      { id: 8, tipe: 'Transkrip', jenjang: 'S1', tahun_akademik: 2024, semester: 'Genap', ip: null, ipk: 3.5 },
    ]);

    expect(terpilih?.id).toBe(8);
    expect(terpilih?.ipk).toBe(3.5);
  });

  it('menghasilkan semua null saat beasiswa kosong tanpa transkrip', () => {
    const hasil = ringkasAkademik(null, []);

    expect(hasil.ipk).toEqual({ nilai: null, sumber: null });
    expect(hasil.periode).toEqual({ nilai: null, sumber: null });
    expect(hasil.sksDitempuh).toEqual({ nilai: null, sumber: null });
    expect(hasil.statusAkademik).toEqual({ nilai: null, sumber: null });
  });

  it('menampilkan SKS dari data beasiswa', () => {
    const hasil = ringkasAkademik({ total_sks_ditempuh: 144, total_sks_lulus: 120 }, []);

    expect(hasil.sksDitempuh).toEqual({ nilai: '144', sumber: 'data beasiswa' });
    expect(hasil.sksLulus).toEqual({ nilai: '120', sumber: 'data beasiswa' });
  });
});

describe('invoiceTerakhir', () => {
  it('memakai invoice_terakhir beasiswa bila ada', () => {
    const hasil = invoiceTerakhir({ invoice_terakhir: 'INV-2024-001' }, []);

    expect(hasil).toEqual({ nilai: 'INV-2024-001', sumber: 'data beasiswa' });
  });

  it('memakai invoice_terbaru bila invoice_terakhir kosong', () => {
    const hasil = invoiceTerakhir({ invoice_terakhir: null, invoice_terbaru: 'INV-BARU' }, []);

    expect(hasil).toEqual({ nilai: 'INV-BARU', sumber: 'data beasiswa' });
  });

  it('beralih ke pembayaran semester terbaru saat beasiswa kosong', () => {
    const hasil = invoiceTerakhir(
      { mata_uang: 'USD' },
      [
        { tahun_akademik: 2023, semester: 'Ganjil', total_invoice: 4000, status_pembayaran: 'Lunas' },
        { tahun_akademik: 2024, semester: 'Genap', total_invoice: 5200, status_pembayaran: 'Belum lunas' },
      ],
    );

    expect(hasil).toEqual({ nilai: '2024/2025 · Genap · USD 5.200', sumber: 'data pembayaran' });
  });

  it('menampilkan periode dan status pembayaran bila nominal tidak tersedia', () => {
    const hasil = invoiceTerakhir(
      null,
      [{ tahun_akademik: 2024, semester: 'Ganjil', total_invoice: null, status_pembayaran: 'Diproses' }],
    );

    expect(hasil).toEqual({ nilai: '2024/2025 · Ganjil · Diproses', sumber: 'data pembayaran' });
  });

  it('menghasilkan null bila tidak ada sumber apa pun', () => {
    const hasil = invoiceTerakhir(null, []);

    expect(hasil).toEqual({ nilai: null, sumber: null });
  });
});
