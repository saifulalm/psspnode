import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '../../i18n/I18nProvider';
import { AnalysisPage } from './AnalysisPage';
import { unduhPdf } from '../../lib/unduh';

vi.mock('../../lib/unduh', async (importOriginal) => {
  const asli = await importOriginal<typeof import('../../lib/unduh')>();
  return { ...asli, unduhPdf: vi.fn() };
});

const DATA = {
  totalSiswa: 1691,
  totalBeasiswa: 1691,
  totalUniversitas: 42,
  rerataIpk: 2.92,
  totalBiaya: 135000000,
  totalRealisasi: 120000000,
  mataUangBiaya: 'USD',
  jumlahInvoice: 120,
  invoiceTerbaca: 96,
  perProvinsi: [
    { provinsi: 'Provinsi Papua', total: 894 },
    { provinsi: 'Provinsi Papua Pegunungan', total: 527 },
  ],
  perStatusSiswa: [
    { status_siswa: 'Aktif', total: 1200 },
    { status_siswa: 'Wisuda', total: 491 },
  ],
  perStatusBeasiswa: [{ status_beasiswa: 'Aktif', total: 377 }],
  perJenjang: [
    { jenjang: 'S1', total: 1600 },
    { jenjang: 'S2', total: 91 },
  ],
  perNegara: [{ negara: 'Indonesia', total: 1680 }],
  trenBulanan: [{ bulan: '2026-01', total: 100 }],
  kelanjutanJenjang: {
    totalMahasiswa: 1691,
    totalLanjut: 38,
    persenLanjut: 2.2,
    transisi: [
      { dari: 'S1', ke: 'S2', total: 38 },
      { dari: 'S1', ke: 'S3', total: 12 },
    ],
    perJenjang: [
      { jenjang: 'S1', total: 1600, lanjut: 38 },
      { jenjang: 'S2', total: 91, lanjut: 0 },
    ],
  },
};

const DETAIL_KELANJUTAN = {
  dimensi: 'kelanjutan',
  nilai: 'S1→S2',
  total: 2,
  tersaring: 2,
  dibatasi: false,
  facet: { jenjang: [], statusSiswa: [], statusBeasiswa: [], universitas: [] },
  baris: [
    {
      beasiswaId: '11', siswaId: '21', nama: 'Yohana Wenda', universitas: 'Universitas Indonesia',
      jurusan: 'Biologi', jenjang: 'S2', statusSiswa: 'Aktif', statusBeasiswa: 'Aktif',
      negara: 'Indonesia', provinsi: 'Papua', ipk: 3.7, jenjangAwal: 'S1',
    },
    {
      beasiswaId: '12', siswaId: '22', nama: 'Marthen Kogoya', universitas: 'Universitas Gadjah Mada',
      jurusan: 'Antropologi', jenjang: 'S2', statusSiswa: 'Aktif', statusBeasiswa: 'Aktif',
      negara: 'Indonesia', provinsi: 'Papua', ipk: 3.5, jenjangAwal: 'S1',
    },
  ],
};

let permintaan: string[] = [];

beforeEach(() => {
  permintaan = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (alamat: string) => {
      permintaan.push(String(alamat));
      const isi = String(alamat).includes('/analytics/detail') ? DETAIL_KELANJUTAN : DATA;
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
          <AnalysisPage />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('AnalysisPage — paket laporan', () => {
  it('menampilkan paket laporan dan mengunduh PDF berisi byte PDF', async () => {
    const pengguna = userEvent.setup();
    renderHalaman();

    expect(await screen.findByText('Paket laporan')).toBeInTheDocument();
    expect(screen.getByText('Ringkasan enam angka kunci dan porsi irisan filter')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/2 provinsi/)).toBeInTheDocument());

    await pengguna.click(await screen.findByRole('button', { name: /Unduh PDF/i }));

    await waitFor(() => expect(unduhPdf).toHaveBeenCalledTimes(1));
    const [nama, byte] = vi.mocked(unduhPdf).mock.calls[0];
    expect(nama).toMatch(/^laporan-analisis-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(String.fromCharCode(...byte.slice(0, 8))).toBe('%PDF-1.4');
  });

  it('menyediakan CSV laporan dengan tombol terpisah', async () => {
    renderHalaman();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Unduh CSV laporan/i })).toBeEnabled(),
    );
  });
});

describe('AnalysisPage — kelanjutan jenjang', () => {
  it('menampilkan ringkasan dan transisi jenjang', async () => {
    renderHalaman();

    expect(
      await screen.findByText(/dari 1\.691 mahasiswa melanjutkan ke jenjang lebih tinggi \(2,2%\)/),
    ).toBeInTheDocument();
    // Kedua transisi tampil dengan jumlah mahasiswanya.
    expect(screen.getByRole('button', { name: 'Lihat rincian S1→S2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lihat rincian S1→S3' })).toBeInTheDocument();
    expect(screen.getAllByText('38').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('12').length).toBeGreaterThanOrEqual(1);
  });

  it('membuka rincian mahasiswa dengan dimensi kelanjutan saat transisi diklik', async () => {
    const pengguna = userEvent.setup();
    renderHalaman();

    await pengguna.click(
      await screen.findByRole('button', { name: 'Lihat rincian S1→S2' }),
    );

    await waitFor(() => {
      expect(
        permintaan.some(
          (alamat) =>
            alamat.includes('dimensi=kelanjutan') &&
            alamat.includes(encodeURIComponent('S1→S2')),
        ),
      ).toBe(true);
    });

    expect(await screen.findByText('Yohana Wenda')).toBeInTheDocument();
    expect(screen.getAllByText('Dari S1')).toHaveLength(2);
    expect(screen.queryByText('Marthen Kogoya')).toBeInTheDocument();
  });
});
