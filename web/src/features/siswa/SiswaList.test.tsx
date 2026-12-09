import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SiswaListPage } from './SiswaListPage';

/**
 * Kontrak halaman Siswa (paritas legacy `siswa/list.php`):
 * - judul blok "Siswa",
 * - kolom legacy tampil (Nama, Kelamin, Kabkota, Provinsi, Profilephoto),
 * - pencarian mengisi query server (bukan filter lokal),
 * - dropdown aksi berisi Lihat/Edit/Hapus sesuai permission,
 * - **tanpa** bulk-select (legacy tidak punya di halaman Siswa),
 * - `limit` default 100 (`MAX_RECORD_COUNT`).
 */

/** Izin yang dimiliki role pada test ini — bisa diubah per test. */
let izin: Record<string, string[]> = {};

/** Mock AuthContext supaya hak akses bisa dikontrol per test. */
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, name: 'Administrator PSSP', email: 'admin@pssp.ac.id', roles: 'administrator', provinsi: null, kabkota: null, profile_photo: null },
    permissions: izin,
    loading: false,
    login: async () => {},
    logout: async () => {},
    refresh: async () => {},
    can: (page: string, action = 'list') => (izin[page] ?? []).includes(action),
  }),
}));

/** Data siswa contoh untuk response API. */
const BARIS = [
  {
    id: 1,
    nama: 'Budi Santoso',
    jkelamin: 'Pria',
    kabkota: 'Bandung',
    provinsi: 'Jawa Barat',
    profilephoto: 'budi.png',
  },
  {
    id: 2,
    nama: 'Siti Aminah',
    jkelamin: 'Wanita',
    kabkota: 'Ambon',
    provinsi: 'Maluku',
    profilephoto: null,
  },
];

/**
 * Mock fetch: `/api/siswa` mengembalikan daftar baris, sisanya 200 kosong.
 *
 * @param payload Payload baris yang dikembalikan endpoint list.
 */
function mockFetch(payload: unknown[] = BARIS) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (url.includes('/api/siswa/bulk-delete')) {
      return new Response(JSON.stringify({ data: { deleted: 2 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/siswa')) {
      return new Response(JSON.stringify({ data: payload, meta: { total: payload.length, page: 1, limit: 100, pages: 1 } }), {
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

/** Render halaman Siswa dengan provider lengkap. */
function renderHalaman() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <SiswaListPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('SiswaListPage', () => {
  beforeEach(() => {
    izin = { siswa: ['list', 'view', 'add', 'edit', 'delete'] };
  });

  it('menampilkan judul halaman "Siswa"', async () => {
    mockFetch();

    renderHalaman();

    expect(screen.getByRole('heading', { level: 4, name: 'Siswa' })).toBeInTheDocument();
  });

  it('menampilkan kolom legacy: Nama, Kelamin, Kabkota, Provinsi, Profilephoto', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
    });

    expect(screen.getByText('Nama')).toBeInTheDocument();
    expect(screen.getByText('Kelamin')).toBeInTheDocument();
    expect(screen.getByText('Kabkota')).toBeInTheDocument();
    expect(screen.getByText('Provinsi')).toBeInTheDocument();
    expect(screen.getByText('Profilephoto')).toBeInTheDocument();
  });

  it('mengirim limit default 100 ke server', async () => {
    const fetchMock = mockFetch();

    renderHalaman();

    await waitFor(() => {
      const panggilan = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/siswa'));
      expect(String(panggilan?.[0])).toContain('limit=100');
    });
  });

  it('pencarian mengirim parameter search ke server', async () => {
    const fetchMock = mockFetch();

    renderHalaman();

    const input = await screen.findByLabelText(/cari|search/i);
    await userEvent.type(input, 'Budi');

    await waitFor(() => {
      const adaSearch = fetchMock.mock.calls.some(([url]) => String(url).includes('search=Budi'));
      expect(adaSearch).toBe(true);
    });
  });

  it('dropdown aksi berisi Lihat, Edit, dan Hapus', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
    });

    await userEvent.click(screen.getAllByRole('button', { name: /aksi/i })[0]!);

    expect(await screen.findByText('Lihat')).toBeInTheDocument();
    expect(screen.getByText('Edit')).toBeInTheDocument();
    expect(screen.getByText('Hapus')).toBeInTheDocument();
  });

  it('dropdown aksi tetap ada tetapi isinya mengikuti izin role', async () => {
    izin = { siswa: ['list'] };
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
    });

    // Legacy selalu merender kolom aksi; isinya (Lihat/Edit/Hapus) yang
    // bergantung pada permission.
    await userEvent.click(screen.getAllByRole('button', { name: /aksi/i })[0]!);

    expect(screen.queryByText('Lihat')).toBeNull();
    expect(screen.queryByText('Edit')).toBeNull();
    expect(screen.queryByText('Hapus')).toBeNull();
  });

  it('tidak menyediakan bulk-select di halaman Siswa', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
    });

    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /hapus terpilih/i })).toBeNull();
  });
});
