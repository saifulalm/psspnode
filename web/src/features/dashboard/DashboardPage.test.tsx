import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DashboardPage } from './DashboardPage';

/**
 * Kontrak halaman dashboard:
 * - kartu statistik menampilkan total siswa, beasiswa, dan universitas,
 * - rekap per provinsi ditampilkan,
 * - data diambil dari `/api/dashboard/stats`.
 */

/**
 * Role yang dipakai mock AuthContext.
 *
 * Dashboard tidak butuh hak akses khusus untuk role utama, tapi role
 * `siswa`/`gubernur`/`kemenlu` melihat empty state (R14) — jadi mock
 * harus bisa diubah per test.
 */
let mockRole = 'administrator';

/** Mock AuthContext — dashboard tidak butuh hak akses khusus. */
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      name: 'Administrator PSSP',
      email: 'admin@pssp.ac.id',
      roles: mockRole,
      provinsi: null,
      kabkota: null,
      profile_photo: null,
    },
    permissions: {},
    loading: false,
    login: async () => {},
    logout: async () => {},
    refresh: async () => {},
    can: () => true,
  }),
}));

/** Payload statistik dari server. */
const STATS = {
  totalSiswa: 120,
  totalBeasiswa: 45,
  totalUniversitas: 8,
  perProvinsi: [
    { provinsi: 'Jawa Barat', total: 70 },
    { provinsi: 'Maluku', total: 50 },
  ],
  perStatusSiswa: [
    { status_siswa: 'Aktif', total: 30 },
    { status_siswa: 'Wisuda', total: 15 },
  ],
};

/** Payload agregasi analytics dari server. */
const ANALYTICS = {
  totalSiswa: 120,
  totalBeasiswa: 45,
  totalUniversitas: 8,
  rerataIpk: 3.42,
  totalBiaya: 135000000,
  totalRealisasi: 120000000,
  perProvinsi: [
    { provinsi: 'Jawa Barat', total: 70 },
    { provinsi: 'Maluku', total: 50 },
  ],
  perStatusSiswa: [
    { status_siswa: 'Aktif', total: 30 },
    { status_siswa: 'Wisuda', total: 15 },
  ],
  perStatusBeasiswa: [
    { status_beasiswa: 'Aktif', total: 30 },
    { status_beasiswa: 'Arsip', total: 15 },
  ],
  perJenjang: [{ jenjang: 'S1', total: 45 }],
  perNegara: [{ negara: 'Indonesia', total: 45 }],
  trenBulanan: [{ bulan: '2024-01', total: 12 }],
};

/** Mock fetch endpoint statistik dashboard. */
function mockFetch() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (url.includes('/api/dashboard/stats')) {
      return new Response(JSON.stringify({ data: STATS }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Endpoint analytics — agregasi lanjutan untuk chart & filter.
    if (url.includes('/api/dashboard/analytics')) {
      return new Response(JSON.stringify({ data: ANALYTICS }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Endpoint list beasiswa untuk tabel drill-down.
    if (url.includes('/api/beasiswa')) {
      return new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 100, pages: 1 } }), {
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

/** Render halaman dashboard. */
function renderHalaman() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <DashboardPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockRole = 'administrator';
  });

  it('membungkus halaman dengan wrapper modern (R11)', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('120')).toBeInTheDocument();
    });

    // Kanvas modern R11 — membuktikan theme bersarang dipakai.
    expect(screen.getByTestId('modern-page')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
  });

  it('grid KPI memakai auto-fit sehingga kartu ke-4 tidak pernah terpotong (R11)', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('120')).toBeInTheDocument();
    });

    // Regresi R10: breakpoint `lg` membuat kartu ke-4 terpotong pada
    // viewport 1309px. Grid auto-fit + minmax menyelesaikannya permanen.
    const grid = screen.getByTestId('kpi-grid');
    expect(grid.getAttribute('style')).toContain('repeat(auto-fit');
    expect(grid.getAttribute('style')).toContain('minmax(220px');
  });

  it('kartu KPI memakai border modern #E5E8EC (R11)', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('120')).toBeInTheDocument();
    });

    const kartu = screen.getAllByTestId('kpi-card')[0];
    expect(kartu).not.toBeNull();
    const style = window.getComputedStyle(kartu as Element);
    expect(style.borderTopColor).toBe('rgb(229, 232, 236)');
  });

  it('menampilkan kartu statistik dari API', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('120')).toBeInTheDocument();
    });

    expect(screen.getByText('Total Siswa')).toBeInTheDocument();
    expect(screen.getByText('Total Beasiswa')).toBeInTheDocument();
    expect(screen.getByText('Total Universitas')).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
  });

  it('menampilkan sebaran siswa per provinsi pada bar chart', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Jawa Barat')).toBeInTheDocument();
    });

    // Bar chart SVG menampilkan label provinsi & nilainya.
    expect(screen.getByText('Maluku')).toBeInTheDocument();
    expect(screen.getByText('70')).toBeInTheDocument();
    expect(screen.getByText('50')).toBeInTheDocument();
  });

  it('menampilkan kontrol filter dashboard', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Jawa Barat')).toBeInTheDocument();
    });

    expect(screen.getByLabelText('Provinsi')).toBeInTheDocument();
    expect(screen.getByLabelText('Status Siswa')).toBeInTheDocument();
    expect(screen.getByLabelText('Status Beasiswa')).toBeInTheDocument();
    expect(screen.getByLabelText('Jenjang')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
  });

  it('meneruskan filter provinsi ke endpoint analytics (F16)', async () => {
    const fetchMock = mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Jawa Barat')).toBeInTheDocument();
    });

    // Klik bar "Maluku" → filter provinsi terpasang & dikirim ke API.
    await userEvent.click(screen.getByText('Maluku'));

    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((call) => String(call[0]));
      expect(
        urls.some((url) => url.includes('/api/dashboard/analytics?provinsi=Maluku')),
      ).toBe(true);
    });
  });

  it('menghapus chip filter provinsi melepas filter (R11)', async () => {
    const fetchMock = mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Jawa Barat')).toBeInTheDocument();
    });

    // Klik bar "Maluku" → filter provinsi terpasang → chip muncul.
    await userEvent.click(screen.getByText('Maluku'));
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Hapus filter Provinsi' })).toBeInTheDocument();
    });

    // Hapus chip → permintaian analytics berikutnya tanpa filter provinsi.
    await userEvent.click(screen.getByRole('img', { name: 'Hapus filter Provinsi' }));
    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((call) => String(call[0]));
      const terakhir = urls.filter((url) => url.includes('/api/dashboard/analytics')).pop();
      expect(terakhir).toBeDefined();
      expect(terakhir).not.toContain('provinsi=');
    });
  });

  it('opsi dropdown provinsi tetap lengkap setelah filter diterapkan (R11)', async () => {
    // Analytics TANPA filter → semua provinsi; analytics TERFILTER → 1 provinsi.
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/dashboard/stats')) {
        return new Response(JSON.stringify({ data: STATS }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/dashboard/analytics')) {
        const terfilter = url.includes('provinsi=');
        return new Response(
          JSON.stringify({
            data: terfilter
              ? { ...ANALYTICS, perProvinsi: [{ provinsi: 'Maluku', total: 50 }] }
              : ANALYTICS,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 100, pages: 1 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Jawa Barat')).toBeInTheDocument();
    });

    // Klik bar "Maluku" → filter provinsi terpasang.
    await userEvent.click(screen.getByText('Maluku'));
    await waitFor(() => {
      expect(screen.getByText('Filter aktif: 1')).toBeInTheDocument();
    });

    // Dropdown provinsi harus MASIH memuat "Jawa Barat" — user tak boleh
    // terkunci pada satu provinsi tanpa cara lain kecuali Reset.
    await userEvent.click(screen.getByLabelText('Provinsi'));
    const opsi = await screen.findAllByRole('option');
    const teksOpsi = opsi.map((o) => o.textContent?.trim());
    expect(teksOpsi).toContain('Jawa Barat');
    expect(teksOpsi).toContain('Maluku');
  });

  it('menampilkan pesan galat bila API gagal', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Gagal memuat data' } }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });

  it('role `siswa` melihat empty state dashboard, bukan tabel kosong (R14)', async () => {
    // Paritas legacy: `app/views/partials/home/index.php` hanya menyisipkan
    // iframe Zoho untuk role Administrator/Kemendagri/Provinsi/KabKota — role
    // `siswa` mendapat kotak kosong, bukan error.
    //
    // R14: server membalas 200 dengan agregat 0 baris (fail-closed), jadi
    // frontend menampilkan empty state yang jelas.
    mockRole = 'siswa';
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(
        screen.getByText(/Ringkasan dashboard hanya tersedia untuk Administrator/i),
      ).toBeInTheDocument();
    });

    // Tak ada agregat global yang bocor ke layar.
    expect(screen.queryByText('120')).not.toBeInTheDocument();
    expect(screen.queryByText('Jawa Barat')).not.toBeInTheDocument();
  });

  it('role `siswa` tidak memanggil endpoint analytics dashboard (R14)', async () => {
    // Tak perlu menarik agregat global untuk role yang tak boleh melihatnya.
    mockRole = 'siswa';
    const fetchMock = mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(
        screen.getByText(/Ringkasan dashboard hanya tersedia untuk Administrator/i),
      ).toBeInTheDocument();
    });

    const dipanggil = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(dipanggil.some((u) => u.includes('/api/dashboard/analytics'))).toBe(false);
  });
  it('semua chart memakai lebar penuh, tak ada kolom menyempit (F28)', async () => {
    // R15: dashboard tak lagi dibagi grid 2/3 : 1/3. Semua chart berada
    // di wrapper `chart-col-full` yang lebarnya penuh.
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Sebaran Siswa per Provinsi')).toBeInTheDocument();
    });

    const kolomPenuh = document.querySelectorAll('[data-testid="chart-col-full"]');

    // Globe + donut + tren + biaya = 4 chart, semuanya kolom penuh.
    expect(kolomPenuh).toHaveLength(4);
    // Tak boleh ada kolom 1/3 (md:4) lagi.
    expect(document.querySelector('[data-testid="chart-col-right"]')).toBeNull();
  });
});
