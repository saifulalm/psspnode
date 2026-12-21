import { describe, it, expect } from 'vitest';
import {
  kumpulkanTranskrip,
  ringkasPerJenjang,
  tipeTranskrip,
  urutBerkasTranskrip,
  type BeasiswaTranskrip,
  type DokumenTranskrip,
  type PembayaranTranskrip,
  type UnggahanTranskrip,
} from './transkripSiswa';

/**
 * Kontrak pengumpul transkrip:
 * - SEMUA sumber transkrip (unggahan, pembayaran, dokumen, beasiswa) digabung
 *   menjadi satu daftar — tak ada lagi sumber yang tampil terpisah,
 * - satu berkas yang sama tak boleh muncul dua kali walau tercatat di
 *   beberapa tabel,
 * - baris tanpa tautan tetap tampil supaya kekosongan terlihat,
 * - urutan mengikuti jenjang → tahun → semester.
 */
const unggahan: UnggahanTranskrip[] = [
  {
    id: 10,
    tipe: 'TRANSCRIPT',
    jenjang: 'S1',
    tahun_akademik: 2024,
    semester: '1',
    nama_berkas: 'Transcript_2024_1.pdf',
    nama_asli: 'Transcript_2024_1.pdf',
    status: 'Diterima',
    ip: 3.5,
    ipk: 3.6,
  },
  {
    id: 11,
    tipe: 'KUTIPAN',
    jenjang: 'S1',
    tahun_akademik: 2024,
    semester: '1',
    nama_berkas: 'Kutipan.pdf',
    nama_asli: 'Kutipan.pdf',
    status: null,
    ip: null,
    ipk: null,
  },
];

const pembayaran: PembayaranTranskrip[] = [
  {
    id: 20,
    jenjang: 'S1',
    tahun_akademik: 2024,
    semester: '1',
    transcript_link: 'Transcript_2024_1.pdf',
    berkas: { transcript: true },
  },
  {
    id: 21,
    jenjang: 'S1',
    tahun_akademik: 2023,
    semester: '2',
    transcript_link: null,
    berkas: { transcript: false },
  },
];

const dokumen: DokumenTranskrip[] = [
  {
    id: 30,
    jenjang: 'S2',
    tahun_akademik: 2025,
    transkrip: null,
    link_transkrip: 'Transkrip_S2_2025.pdf',
    status_transkrip: 'Diterima',
    tanggal_transkrip: '2025-06-01',
  },
];

const beasiswa: BeasiswaTranskrip[] = [
  { id: 40, jenjang_pendidikan: 'S1', final_transcript: 'Final_S1.pdf' },
  { id: 41, jenjang_pendidikan: 'S3', final_transcript: null },
];

describe('kumpulkanTranskrip', () => {
  it('menggabungkan keempat sumber menjadi satu daftar', () => {
    const hasil = kumpulkanTranskrip(unggahan, pembayaran, beasiswa, dokumen);

    // Unggahan transkrip + pembayaran (dedupe) + dokumen + final beasiswa.
    const sumber = new Set(hasil.map((b) => b.sumber));
    expect(sumber.has('berkas terunggah')).toBe(true);
    expect(sumber.has('data pembayaran')).toBe(true);
    expect(sumber.has('data dokumen')).toBe(true);
    expect(sumber.has('data beasiswa')).toBe(true);
  });

  it('berkas yang sama di dua tabel tidak tampil dua kali', () => {
    const hasil = kumpulkanTranskrip(unggahan, pembayaran, beasiswa, dokumen);

    const Transcript2024 = hasil.filter((b) => b.nama === 'Transcript_2024_1.pdf');
    expect(Transcript2024).toHaveLength(1);
    // Yang menang: berkas terunggah (punya IP/IPK & status).
    expect(Transcript2024[0].sumber).toBe('berkas terunggah');
    expect(Transcript2024[0].ip).toBe(3.5);
  });

  it('berkas sama dengan periode berbeda tetap tampil satu kali', () => {
    // Penyimpanan lama mencatat berkas identik untuk periode berbeda.
    const pembayaranPeriodeLain: PembayaranTranskrip[] = [
      {
        id: 22,
        jenjang: 'S1',
        tahun_akademik: 2022,
        semester: '2',
        transcript_link: 'Transcript_2024_1.pdf',
        berkas: { transcript: true },
      },
    ];

    const hasil = kumpulkanTranskrip(unggahan, pembayaranPeriodeLain, [], []);
    const sama = hasil.filter((b) => b.nama === 'Transcript_2024_1.pdf');
    expect(sama).toHaveLength(1);
  });

  it('baris tanpa tautan tapi punya semester tetap tampil', () => {
    const hasil = kumpulkanTranskrip(unggahan, pembayaran, beasiswa, dokumen);

    const baris = hasil.find((b) => b.sumber === 'data pembayaran' && b.tahun === 2023);
    expect(baris).toBeDefined();
    expect(baris?.nama).toBeNull();
    expect(baris?.tersedia).toBe(false);
  });

  it('baris tanpa tautan, tanpa tahun, tanpa semester dilewati', () => {
    const kosong: PembayaranTranskrip[] = [
      {
        id: 99,
        jenjang: 'S1',
        tahun_akademik: null,
        semester: null,
        transcript_link: null,
      },
    ];

    const hasil = kumpulkanTranskrip([], kosong, [], []);
    expect(hasil).toHaveLength(0);
  });

  it('urutan mengikuti jenjang, tahun, lalu semester', () => {
    const hasil = kumpulkanTranskrip(unggahan, pembayaran, beasiswa, dokumen);

    // S1: 2024 → 2023 → transkrip final (tanpa tahun, jadi paling akhir
    // di dalam jenjangnya) → baru S2.
    expect(hasil[0].tahun).toBe(2024);
    expect(hasil[1].tahun).toBe(2023);
    expect(hasil[2].final).toBe(true);
    expect(hasil[3].jenjang).toBe('S2');
    expect(hasil[3].sumber).toBe('data dokumen');
  });

  it('transkrip final ditandai terpisah', () => {
    const hasil = kumpulkanTranskrip([], [], beasiswa, []);
    const final = hasil.find((b) => b.final);
    expect(final?.nama).toBe('Final_S1.pdf');
    expect(final?.sumber).toBe('data beasiswa');
  });

  it('tipe non-transkrip tidak ikut masuk daftar', () => {
    const hasil = kumpulkanTranskrip(unggahan, [], [], []);
    expect(hasil.map((b) => b.nama)).not.toContain('Kutipan.pdf');
  });
});

describe('tipeTranskrip', () => {
  it('mengenali tipe transkrip dalam berbagai ejaan', () => {
    expect(tipeTranskrip('TRANSCRIPT')).toBe(true);
    expect(tipeTranskrip('transkrip')).toBe(true);
    expect(tipeTranskrip('Berkas Transkrip')).toBe(true);
    expect(tipeTranskrip('KUTIPAN')).toBe(false);
    expect(tipeTranskrip(null)).toBe(false);
    expect(tipeTranskrip(undefined)).toBe(false);
  });
});

describe('ringkasPerJenjang', () => {
  it('menghitung jumlah berkas per jenjang', () => {
    const hasil = kumpulkanTranskrip(unggahan, pembayaran, beasiswa, dokumen);
    const ringkas = ringkasPerJenjang(hasil);

    const s1 = ringkas.find((r) => r.jenjang === 'S1');
    expect(s1?.jumlah).toBeGreaterThan(0);
    expect(ringkas.length).toBeGreaterThan(0);
  });
});

describe('urutBerkasTranskrip', () => {
  it('menempatkan jenjang termuda lebih dulu', () => {
    const a = { jenjang: 'S2', tahun: 2025, semester: null, final: false } as never;
    const b = { jenjang: 'S1', tahun: 2023, semester: null, final: false } as never;
    expect(urutBerkasTranskrip(a, b)).toBeGreaterThan(0);
  });
});
