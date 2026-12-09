import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JurusanPage } from './JurusanPage';

/**
 * Kontrak halaman Katalog Jurusan:
 * - daftar & total dari API,
 * - pencarian mengirim `search` ke server (debounce),
 * - memilih baris membuka panel detail tanpa berpindah halaman,
 * - keadaan kosong menawarkan reset saringan.
 */

const UNIVERSITAS = {
  data: [
    {
      id: 1,
      nama_universitas: 'Universitas Cenderawasih',
      negara: 'Indonesia',
      jumlahJurusan: 2,
      jurusan: [
        { id: 10, jurusan: 'Teknik Informatika' },
        { id: 11, jurusan: 'Ilmu Hukum' },
      ],
    },
  ],
  meta: { total: 1, page: 1, limit: 12, pages: 1 },
};

const JURUSAN = {
  data: [
    {
      id: 10,
      jurusan: 'Teknik Informatika',
      panduan_kurikulum: 'kurikulum-2024.pdf',
      universitas_id: 1,
      universitas: 'Universitas Cenderawasih',
      negara: 'Indonesia',
      status_universitas: 'Negeri',
    },
    {
      id: 11,
      jurusan: 'Ilmu Hukum',
      panduan_kurikulum: null,
      universitas_id: 1,
      universitas: 'Universitas Cenderawasih',
      negara: 'Indonesia',
      status_universitas: 'Negeri',
    },
  ],
  meta: { total: 42, page: 1, limit: 15, pages: 3 },
};

/** Mock fetch berbasis URL, mencatat URL yang dipanggil. */
function mockFetch(options: { kosong?: boolean; galat?: boolean } = {}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (options.galat) {
      return new Response(JSON.stringify({ error: { message: 'Daftar jurusan gagal dimuat' } }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/universitas')) {
      return new Response(JSON.stringify(UNIVERSITAS), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/jurusan')) {
      return new Response(JSON.stringify(options.kosong ? { data: [], meta: { total: 0 } } : JURUSAN), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ data: {} }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Render dengan provider yang dibutuhkan halaman. */
function renderHalaman() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <JurusanPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('JurusanPage', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('menampilkan judul, total, dan baris jurusan dari API', async () => {
    mockFetch();
    renderHalaman();

    expect(
      screen.getByRole('heading', { level: 1, name: /Jurusan, tanpa berpindah halaman/i }),
    ).toBeInTheDocument();

    expect(await screen.findByText('Teknik Informatika')).toBeInTheDocument();
    expect(screen.getByText('42 jurusan')).toBeInTheDocument();
    expect(screen.getByText('Halaman 1 dari 3')).toBeInTheDocument();
  });

  it('mengirim kata kunci pencarian ke server setelah debounce', async () => {
    const fetchMock = mockFetch();
    const user = userEvent.setup();
    renderHalaman();

    await screen.findByText('Teknik Informatika');
    await user.type(screen.getByLabelText(/Cari jurusan atau universitas/i), 'hukum');

    await waitFor(() => {
      const url = fetchMock.mock.calls
        .map((call) => String(call[0]))
        .find((item) => item.includes('/api/jurusan') && item.includes('search=hukum'));
      expect(url).toBeTruthy();
    });
  });

  it('membuka panel detail saat baris dipilih tanpa pindah halaman', async () => {
    mockFetch();
    const user = userEvent.setup();
    renderHalaman();

    const baris = await screen.findByRole('button', { name: /Ilmu Hukum/i });
    await user.click(baris);

    expect(screen.getByText('Detail jurusan')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Ilmu Hukum' })).toBeInTheDocument();
    expect(screen.getByText('Negeri')).toBeInTheDocument();
    expect(screen.getByText('Belum diunggah')).toBeInTheDocument();
  });

  it('menampilkan keadaan kosong dan tombol reset', async () => {
    mockFetch({ kosong: true });
    renderHalaman();

    expect(await screen.findByText(/Tidak ada jurusan yang cocok/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Atur ulang pencarian/i })).toBeInTheDocument();
  });

  it('menampilkan galat dengan tombol coba lagi', async () => {
    mockFetch({ galat: true });
    renderHalaman();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Daftar jurusan gagal dimuat/i);
    expect(screen.getByRole('button', { name: /Coba lagi/i })).toBeInTheDocument();
  });
});
