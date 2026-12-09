import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DrilldownTable } from './DrilldownTable';
import type { DashboardFilterState } from './DashboardFilters';

/**
 * Kontrak tabel drill-down (R11 — chip filter aktif pindah ke `FilterBar`
 * di bagian atas halaman, supaya tidak ada kontrol ganda):
 * - baris & kolom dirender dari `GET /api/beasiswa`,
 * - filter aktif diteruskan ke query string,
 * - state kosong menampilkan empty-state modern,
 * - galat tampil dengan `role="alert"`.
 */

const FILTER_AKTIF: DashboardFilterState = {
  provinsi: 'Papua',
  statusSiswa: '',
  statusBeasiswa: '',
  jenjang: '',
};

/** Mock fetch yang merekam URL pemanggilan. */
function mockFetch(
  payload: unknown = { data: [], meta: { total: 0, page: 1, limit: 100, pages: 1 } },
) {
  const fetchMock = vi.fn(async (_input: RequestInfo | URL) =>
    new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Render tabel drill-down dengan query client baru. */
function renderTabel(
  filter: DashboardFilterState = FILTER_AKTIF,
  queryClient: QueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  }),
) {
  return render(
    <QueryClientProvider client={queryClient}>
      <DrilldownTable filter={filter} />
    </QueryClientProvider>,
  );
}

/**
 * Render ulang tabel dengan filter berbeda.
 *
 * Memakai `rerender` supaya instance komponen yang sama tetap hidup —
 * dengan begitu perubahan filter terlihat sebagai perubahan prop, bukan
 * remount baru.
 *
 * @param container Container hasil render sebelumnya.
 * @param filter Filter baru.
 */
function gantiFilter(
  container: HTMLElement,
  filter: DashboardFilterState,
  queryClient: QueryClient,
) {
  render(
    <QueryClientProvider client={queryClient}>
      <DrilldownTable filter={filter} />
    </QueryClientProvider>,
    { container },
  );
}

describe('DrilldownTable modern R11', () => {
  it('meneruskan filter provinsi ke query list beasiswa', async () => {
    const fetchMock = mockFetch();

    renderTabel();

    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((call) => String(call[0]));
      expect(urls.some((url) => url.includes('provinsi=Papua'))).toBe(true);
    });
  });

  it('menampilkan baris data dari API', async () => {
    mockFetch({
      data: [
        {
          id: 1,
          nama_siswa: 'Andi Prasetyo',
          provinsi: 'Papua',
          kabkota: 'Jayapura',
          status_siswa: 'Aktif',
          status_beasiswa: 'Aktif',
          universitas: 'Universitas Cenderawasih',
          jurusan: 'Teknik Informatika',
          ipk: 3.5,
        },
      ],
      meta: { total: 1, page: 1, limit: 100, pages: 1 },
    });

    renderTabel();

    await waitFor(() => {
      expect(screen.getByText('Andi Prasetyo')).toBeInTheDocument();
    });
    expect(screen.getByText('Universitas Cenderawasih')).toBeInTheDocument();
    expect(screen.getByText('3.50')).toBeInTheDocument();
  });

  it('Kab/Kota diambil dari relasi siswa bila kolom tabel kosong', async () => {
    mockFetch({
      data: [
        {
          id: 1,
          nama_siswa: 'Andi Prasetyo',
          provinsi: 'Papua',
          kabkota: null,
          status_siswa: 'Aktif',
          status_beasiswa: 'Aktif',
          universitas: 'Universitas Cenderawasih',
          jurusan: 'Teknik Informatika',
          ipk: 3.5,
          siswa: { nama: 'Andi Prasetyo', provinsi: 'Papua', kabkota: 'Jayapura' },
        },
      ],
      meta: { total: 1, page: 1, limit: 100, pages: 1 },
    });

    renderTabel();

    await waitFor(() => {
      expect(screen.getByText('Jayapura')).toBeInTheDocument();
    });
  });

  it('mengembalikan ke halaman 1 saat filter berubah', async () => {
    const fetchMock = mockFetch({
      data: [
        {
          id: 1,
          nama_siswa: 'Andi Prasetyo',
          provinsi: 'Papua',
          kabkota: 'Jayapura',
          status_siswa: 'Aktif',
          status_beasiswa: 'Aktif',
          universitas: 'Universitas Cenderawasih',
          jurorsan: 'Teknik Informatika',
          ipk: 3.5,
        },
      ],
      meta: { total: 250, page: 1, limit: 100, pages: 3 },
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const { container } = renderTabel(FILTER_AKTIF, queryClient);

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(0);
    });

    // Pindah ke halaman 2. `limit` drill-down = 100 → butuh total > 100
    // agar tombol "berikutnya" aktif.
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((call) => String(call[0]));
      expect(urls.length).toBeGreaterThan(0);
    });

    const next = screen.getByRole('button', { name: 'Halaman berikutnya' });
    expect((next as HTMLButtonElement).disabled).toBe(false);
    await userEvent.click(next);

    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((call) => String(call[0]));
      expect(urls.some((url) => url.includes('page=2'))).toBe(true);
    });

    // Ganti filter → halaman kembali ke 1.
    gantiFilter(container, { ...FILTER_AKTIF, statusSiswa: 'Aktif' }, queryClient);

    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((call) => String(call[0]));
      const terakhir = urls.filter((url) => url.includes('/api/beasiswa')).pop();
      expect(terakhir).toContain('page=1');
    });
  });

  it('menampilkan empty-state saat tidak ada baris', async () => {
    mockFetch();

    renderTabel();

    await waitFor(() => {
      expect(screen.getByText('Tidak ada data')).toBeInTheDocument();
    });
  });

  it('menampilkan galat dengan role alert bila API gagal', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memuat' } }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    renderTabel();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Gagal memuat');
    });
  });
});
