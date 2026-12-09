import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProfilUniversitasPage } from './ProfilUniversitasPage';

/**
 * Kontrak halaman Profil Universitas (Atrium Virtual):
 * - judul panggung & CTA ke katalog jurusan,
 * - angka ringkas berasal dari API, bukan hardcode,
 * - kartu universitas menampilkan jurusan aktif,
 * - keadaan kosong dan galat punya jalur lanjut.
 */

const RINGKASAN = {
  data: { totalUniversitas: 12, totalJurusan: 406, perNegara: [{ negara: 'Indonesia', total: 9 }] },
};

const UNIVERSITAS = {
  data: [
    {
      id: 1,
      nama_universitas: 'Universitas Cenderawasih',
      status_universitas: 'Negeri',
      negara: 'Indonesia',
      negara_bagian: 'Papua',
      website_universitas: null,
      jumlahJurusan: 4,
      jurusan: [
        { id: 10, jurusan: 'Teknik Informatika' },
        { id: 11, jurusan: 'Ilmu Hukum' },
      ],
    },
  ],
  meta: { total: 1, page: 1, limit: 9, pages: 1 },
};

/** Mock fetch berbasis URL. */
function mockFetch(options: { kosong?: boolean; galat?: boolean } = {}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (options.galat) {
      return new Response(JSON.stringify({ error: { message: 'Server sedang sibuk' } }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/akademik/ringkasan')) {
      return new Response(JSON.stringify(options.kosong ? { data: { totalUniversitas: 0, totalJurusan: 0, perNegara: [] } } : RINGKASAN), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/universitas')) {
      return new Response(JSON.stringify(options.kosong ? { data: [], meta: { total: 0 } } : UNIVERSITAS), {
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
        <ProfilUniversitasPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ProfilUniversitasPage', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('menampilkan panggung, CTA jurusan, dan angka dari API', async () => {
    mockFetch();
    renderHalaman();

    expect(
      screen.getByRole('heading', { level: 1, name: /Kampus tujuan beasiswa/i }),
    ).toBeInTheDocument();

    const cta = screen.getAllByRole('link', { name: /Jelajahi jurusan/i })[0];
    expect(cta).toHaveAttribute('href', '/jurusan');

    await waitFor(() => {
      expect(screen.getByText('406')).toBeInTheDocument();
    });
    expect(screen.getByText('12')).toBeInTheDocument();
  });

  it('menampilkan kartu kampus dengan jurusan aktifnya', async () => {
    mockFetch();
    renderHalaman();

    expect(await screen.findByText('Universitas Cenderawasih')).toBeInTheDocument();
    expect(screen.getByText('Teknik Informatika')).toBeInTheDocument();
    expect(screen.getByText(/Papua, Indonesia/)).toBeInTheDocument();
  });

  it('menampilkan keadaan kosong dengan langkah berikutnya', async () => {
    mockFetch({ kosong: true });
    renderHalaman();

    expect(await screen.findByText(/Belum ada universitas yang terdaftar/i)).toBeInTheDocument();
  });

  it('menampilkan galat dan tombol coba lagi', async () => {
    mockFetch({ galat: true });
    renderHalaman();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Server sedang sibuk/i);
    expect(screen.getByRole('button', { name: /Coba lagi/i })).toBeInTheDocument();
  });
});
