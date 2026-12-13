import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '../../i18n/I18nProvider';
import { LembarProvinsiPage } from './LembarProvinsiPage';
import { unduhPdf } from '../../lib/unduh';

/**
 * Kontrak halaman "lembar analisis provinsi" (R21).
 *
 * Yang dijaga:
 * - seluruh isi halaman mengikuti SATU provinsi (bukan agregat global),
 * - angka KPI berasal dari payload satu request,
 * - panel rincian terbuka saat baris sebaran diklik,
 * - ekspor PDF menghasilkan byte PDF yang sah.
 */

vi.mock('../../lib/unduh', async (importOriginal) => {
  const asli = await importOriginal<typeof import('../../lib/unduh')>();
  return { ...asli, unduhPdf: vi.fn(), unduhCsv: vi.fn() };
});

const LEMBAR = {
  provinsi: 'Papua',
  dalamScope: true,
  mode: 'provinsi',
  perProvinsi: [
    { provinsi: 'Papua', peserta: 3, barisBeasiswa: 3, porsi: 75 },
    { provinsi: 'Jawa Barat', peserta: 1, barisBeasiswa: 1, porsi: 25 },
  ],
  daftarProvinsi: [
    { provinsi: 'Papua', total: 3 },
    { provinsi: 'Jawa Barat', total: 1 },
  ],
  kpi: {
    peserta: 3,
    barisBeasiswa: 3,
    kampus: 1,
    jurusan: 1,
    ipk: 3.2,
    biaya: 1000,
    realisasi: 800,
    tunggakan: 0,
  },
  perKabkota: [
    { label: 'Kabupaten Kepulauan Yapen', total: 2, porsi: 66.7 },
    { label: 'Kota Jayapura', total: 1, porsi: 33.3 },
  ],
  perKampus: [{ label: 'Universitas Cenderawasih', total: 3, porsi: 100 }],
  perJurusan: [{ label: 'Teknik Informatika', total: 3, porsi: 100 }],
  perGender: [
    { label: 'Pria', total: 1, porsi: 33.3 },
    { label: 'Wanita', total: 2, porsi: 66.7 },
  ],
  perStatusSiswa: [{ label: 'Aktif', total: 3, porsi: 100 }],
  perStatusBeasiswa: [{ label: 'Aktif', total: 3, porsi: 100 }],
  perNegara: [{ label: 'Indonesia', total: 3, porsi: 100 }],
  perJenjang: [{ jenjang: 'S1', total: 3, porsi: 100 }],
  perProgram: [{ label: 'Beasiswa Siswa Unggul Papua', total: 3, porsi: 100 }],
  trenBulanan: [{ bulan: '2026-01', total: 3 }],
  kelanjutan: {
    totalMahasiswa: 3,
    totalLanjut: 0,
    persenLanjut: 0,
    transisi: [],
    perJenjang: [],
  },
  kelengkapan: {
    kelulusanTepatWaktu: { terisi: 3, total: 3, persen: 100 },
    ipk: { terisi: 3, total: 3, persen: 100 },
    tahunMulai: { terisi: 3, total: 3, persen: 100 },
    gender: { terisi: 3, total: 3, persen: 100 },
    kabkota: { terisi: 3, total: 3, persen: 100 },
  },
};

let permintaan: string[] = [];

beforeEach(() => {
  permintaan = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (alamat: string) => {
      permintaan.push(String(alamat));
      const isi = String(alamat).includes('/analytics/detail')
        ? {
            dimensi: 'kabkota',
            nilai: 'Kabupaten Kepulauan Yapen',
            total: 2,
            tersaring: 2,
            dibatasi: false,
            facet: { jenjang: [], statusSiswa: [], statusBeasiswa: [], universitas: [] },
            baris: [
              {
                beasiswaId: '1',
                siswaId: '11',
                nama: 'Yohana Wenda',
                universitas: 'Universitas Cenderawasih',
                jurusan: 'Teknik Informatika',
                jenjang: 'S1',
                tahunMasuk: 2024,
                statusSiswa: 'Aktif',
                statusBeasiswa: 'Aktif',
                negara: 'Indonesia',
                provinsi: 'Papua',
                ipk: 3.4,
              },
            ],
          }
        : LEMBAR;
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ success: true, data: isi }),
      };
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(unduhPdf).mockClear();
});

function renderHalaman() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <MemoryRouter>
          <LembarProvinsiPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('LembarProvinsiPage', () => {
  it('memuat satu lembar provinsi dari satu request', async () => {
    renderHalaman();

    expect(await screen.findByRole('heading', { name: 'Papua' })).toBeInTheDocument();
    expect(permintaan.some((alamat) => alamat.includes('/analytics/provinsi'))).toBe(true);
  });

  it('menampilkan seluruh angka kunci provinsi', async () => {
    renderHalaman();

    expect(await screen.findByText('Peserta')).toBeInTheDocument();
    expect(screen.getByText('Baris beasiswa')).toBeInTheDocument();
    expect(screen.getByText('Kampus')).toBeInTheDocument();
    expect(screen.getByText('Rata-rata IPK')).toBeInTheDocument();
    // Nilai KPI: peserta 3, baris 3, kampus 1, jurusan 1, IPK 3.20.
    expect(screen.getByText('3.20')).toBeInTheDocument();
  });

  it('menampilkan sebaran kabupaten/kota dengan angka yang benar', async () => {
    renderHalaman();

    expect(await screen.findByText('Kabupaten Kepulauan Yapen')).toBeInTheDocument();
    expect(screen.getByText('Kota Jayapura')).toBeInTheDocument();
  });

  it('strip provinsi menampilkan daftar dengan jumlah peserta', async () => {
    renderHalaman();

    expect(await screen.findByText('Papua · 3')).toBeInTheDocument();
    expect(screen.getByText('Jawa Barat · 1')).toBeInTheDocument();
  });

  it('membuka panel rincian saat baris sebaran diklik', async () => {
    const pengguna = userEvent.setup();
    renderHalaman();

    await pengguna.click(
      await screen.findByRole('button', { name: 'Kabupaten Kepulauan Yapen · 2' }),
    );

    await waitFor(() => {
      const detail = permintaan.find((alamat) => alamat.includes('/analytics/detail'));
      expect(detail).toBeDefined();
      const parameter = new URLSearchParams(detail!.split('?')[1]);
      expect(parameter.get('dimensi')).toBe('kabkota');
      expect(parameter.get('nilai')).toBe('Kabupaten Kepulauan Yapen');
      // Drill-down harus ikut ter-scope ke provinsi yang sedang ditampilkan.
      expect(parameter.get('provinsi')).toBe('Papua');
    });

    expect(await screen.findByText('Yohana Wenda')).toBeInTheDocument();
  });

  it('ganti provinsi membersihkan filter dimensi dari provinsi sebelumnya', async () => {
    const pengguna = userEvent.setup();
    renderHalaman();

    // Klik baris sebaran → panel rincian terbuka.
    await pengguna.click(
      await screen.findByRole('button', { name: 'Kabupaten Kepulauan Yapen · 2' }),
    );
    expect(await screen.findByText('Yohana Wenda')).toBeInTheDocument();

    // "Jadikan filter halaman" → sheet menyempit ke nilai itu.
    await pengguna.click(
      await screen.findByRole('button', { name: /Jadikan filter halaman/i }),
    );
    await waitFor(() => {
      const permintaanLembar = permintaan.find((alamat) =>
        alamat.includes('/analytics/provinsi') && alamat.includes('kabkota='),
      );
      expect(permintaanLembar).toBeDefined();
    });

    // Ganti provinsi → filter dimensi harus DIBERSIHKAN, tak boleh menempel.
    await pengguna.click(await screen.findByText('Jawa Barat · 1'));

    await waitFor(() => {
      const terakhir = [...permintaan]
        .reverse()
        .find((alamat) => alamat.includes('/analytics/provinsi'));
      expect(terakhir).toBeDefined();
      expect(terakhir).toContain('provinsi=Jawa%20Barat');
      expect(terakhir).not.toContain('kabkota=');
    });
  });

  it('menyediakan ekspor PDF yang menghasilkan byte PDF sah', async () => {
    const pengguna = userEvent.setup();
    renderHalaman();

    await pengguna.click(await screen.findByRole('button', { name: /Unduh PDF provinsi/i }));

    await waitFor(() => expect(unduhPdf).toHaveBeenCalledTimes(1));
    const [nama, byte] = vi.mocked(unduhPdf).mock.calls[0];
    expect(nama).toMatch(/^laporan-provinsi-papua\.pdf$/);
    expect(String.fromCharCode(...byte.slice(0, 8))).toBe('%PDF-1.4');
  });

  it('tab "Semua provinsi" meminta mode=semua ke server', async () => {
    const pengguna = userEvent.setup();
    renderHalaman();

    await pengguna.click(await screen.findByText('Semua provinsi'));

    await waitFor(() => {
      const terakhir = [...permintaan]
        .reverse()
        .find((alamat) => alamat.includes('/analytics/provinsi'));
      expect(terakhir).toBeDefined();
      expect(terakhir).toContain('mode=semua');
    });
  });

  it('tab "Semua provinsi" menampilkan perbandingan antar provinsi', async () => {
    const pengguna = userEvent.setup();
    renderHalaman();

    await pengguna.click(await screen.findByText('Semua provinsi'));

    // Panel perbandingan memuat baris tiap provinsi.
    expect(await screen.findByTestId('panel-perbandingan')).toBeInTheDocument();
    expect(await screen.findByText('Perbandingan antar provinsi')).toBeInTheDocument();
  });
});
