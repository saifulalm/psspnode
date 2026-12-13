import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PembayaranListPage } from './PembayaranListPage';

/**
 * Kontrak halaman Invoice & Transkrip — redesign R13:
 * - judul halaman + KPI strip tampil,
 * - filter kustom bekerja (search, status, tahun, semester, provinsi),
 * - tab status cepat tersedia (Belum/Siap/Sudah Dibayar),
 * - baris dapat diklik → drawer detail terbuka,
 * - galat ditampilkan di dalam drawer, bukan membuat halaman crash.
 */

/** Izin role untuk test — diubah per test. */
let izin: Record<string, string[]> = {};

/** Mock AuthContext supaya hak akses bisa dikontrol per test. */
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      name: 'Administrator PSSP',
      email: 'admin@pssp.ac.id',
      roles: 'administrator',
      provinsi: null,
      kabkota: null,
      profile_photo: null,
    },
    permissions: izin,
    loading: false,
    login: async () => {},
    logout: async () => {},
    refresh: async () => {},
    can: (page: string, action = 'list') => (izin[page] ?? []).includes(action),
  }),
}));

/** Data pembayaran contoh. */
const BARIS = [
  {
    id: 1,
    siswa_id: 100,
    tahun_akademik: 2024,
    semester: 'Ganjil',
    nama_siswa: 'Andi Prasetyo',
    provinsi: 'Papua',
    transcript_link: 'uploads/files/transkrip-andi.pdf',
    tanggal_rilis_transcript: '2025-03-01T00:00:00.000Z',
    invoice_link: 'uploads/files/invoice-andi.pdf',
    tanggal_rilis_invoice: '2025-02-01T00:00:00.000Z',
    total_invoice: 12_500_000,
    keterangan_invoice: 'Semester ganjil',
    tanggal_pembayaran: '2025-03-05T00:00:00.000Z',
    bukti_pembayaran: null,
    status_pembayaran: 'Belum Dibayar',
    aktif_record: true,
    dientry_oleh: 'Admin PSSP',
    siswa: {
      id: 100,
      nama: 'Andi Prasetyo',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
      nik: '3171010101900001',
    },
  },
  {
    id: 2,
    siswa_id: 101,
    tahun_akademik: 2025,
    semester: 'Genap',
    nama_siswa: 'Budi Santoso',
    provinsi: 'Maluku',
    transcript_link: null,
    tanggal_rilis_transcript: null,
    invoice_link: null,
    tanggal_rilis_invoice: null,
    total_invoice: 9_750_000,
    keterangan_invoice: null,
    tanggal_pembayaran: '2025-08-10T00:00:00.000Z',
    bukti_pembayaran: 'uploads/files/bukti-budi.pdf',
    status_pembayaran: 'Sudah Dibayar',
    aktif_record: true,
    dientry_oleh: 'Admin PSSP',
    siswa: {
      id: 101,
      nama: 'Budi Santoso',
      provinsi: 'Maluku',
      kabkota: 'Ambon',
      nik: '3171010202900002',
    },
  },
];

/** Opsi dropdown dari server. */
const OPSI = {
  tahun_akademik: ['2024/2025', '2025/2026'],
  semester: ['Ganjil', 'Genap'],
  provinsi: ['Maluku', 'Papua'],
  kabkota: ['Ambon', 'Jayapura'],
};

/**
 * Mock fetch untuk endpoint pembayaran.
 *
 * @param payload Baris list (default: BARIS).
 * @param detail Detail baris (default: BARIS[0]).
 */
function mockFetch(payload: unknown[] = BARIS, detail: unknown = BARIS[0]) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();

    // Endpoint rincian invoice (dipakai penyusun PDF R24).
    if (/\/api\/pembayaran\/\d+\/rincian/.test(url)) {
      return new Response(
        JSON.stringify({
          data: {
            tersedia: true,
            sumber: 'Invoice Summer 2 2026.pdf',
            currency: 'USD',
            charges: 5078.66,
            credits: 0,
            balance: 5078.66,
            total: 5078.66,
            jenis: 'charges',
            total_invoice: null,
            statement_date: '2026-06-01',
            due_date: '2026-07-01',
            due_date_text: null,
            invoice_number: 'INV-001',
            semester: 'Summer II',
            student_name: 'Andi Prasetyo',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (url.includes('/api/pembayaran/options')) {
      return new Response(JSON.stringify({ data: OPSI }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (/\/api\/pembayaran\/\d+$/.test(url)) {
      if (detail === null) {
        return new Response(
          JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Data tidak ditemukan' } }),
          { status: 404, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ data: detail }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/pembayaran')) {
      return new Response(JSON.stringify({ data: payload, meta: { total: payload.length, page: 1, limit: 100, pages: 1 } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ data: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/**
 * Render halaman dengan provider lengkap.
 */
function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <PembayaranListPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('PembayaranListPage — Invoice & Transkrip', () => {
  beforeEach(() => {
    izin = { pembayaran: ['list', 'view', 'add', 'edit', 'delete', 'printpreview'] };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('menampilkan judul halaman & KPI strip', async () => {
    mockFetch();
    renderPage();

    // Judul halaman muncul DUA kali (h1 + subtitle drawer) — pakai
    // getAllByText agar query tak ambigu.
    expect((await screen.findAllByText('Invoice & Transkrip')).length).toBeGreaterThan(0);
    expect(await screen.findByTestId('pembayaran-kpi')).toBeInTheDocument();
  });

  it('menampilkan data invoice di tabel', async () => {
    mockFetch();
    renderPage();

    expect(await screen.findByText('Andi Prasetyo')).toBeInTheDocument();
    expect(await screen.findByText('Budi Santoso')).toBeInTheDocument();
  });

  it('menampilkan kolom Kab/Kota (parity legacy list)', async () => {
    mockFetch();
    renderPage();

    await screen.findByText('Andi Prasetyo');

    // Legacy `pembayaran/list.php` punya kolom "Kab/Kota" (kolom #5).
    const headerTeks = screen
      .getAllByRole('columnheader')
      .map((el) => el.textContent?.trim() ?? '');
    expect(headerTeks.some((teks) => teks.includes('Kab/Kota'))).toBe(true);
  });

  it('Kab/Kota diambil dari relasi siswa (kolom tak ada di tabel pembayaran)', async () => {
    mockFetch();
    renderPage();

    await screen.findByText('Andi Prasetyo');
    expect(screen.getByText('Jayapura')).toBeInTheDocument();
  });

  it('menampilkan tab status cepat untuk 3 status legacy', async () => {
    mockFetch();
    renderPage();

    await screen.findByText('Andi Prasetyo');

    expect(screen.getByTestId('status-tab-all')).toBeInTheDocument();
    expect(screen.getByTestId('status-tab-Belum Dibayar')).toBeInTheDocument();
    expect(screen.getByTestId('status-tab-Siap Dibayar')).toBeInTheDocument();
    expect(screen.getByTestId('status-tab-Sudah Dibayar')).toBeInTheDocument();
  });

  it('filter status mengirim status_pembayaran_exact ke server', async () => {
    const fetchMock = mockFetch();
    renderPage();

    await screen.findByText('Andi Prasetyo');
    await userEvent.click(screen.getByTestId('status-tab-Sudah Dibayar'));

    await waitFor(() => {
      const dipanggil = fetchMock.mock.calls.map((call) => String(call[0]));
      expect(
        dipanggil.some((url) => url.includes('status_pembayaran_exact=Sudah')),
      ).toBe(true);
    });
  });

  it('filter custom (search) menambah parameter search', async () => {
    const fetchMock = mockFetch();
    renderPage();

    await screen.findByText('Andi Prasetyo');

    const inputSearch = screen.getByLabelText('Search');
    fireEvent.change(inputSearch, { target: { value: 'Andi' } });

    await waitFor(() => {
      const dipanggil = fetchMock.mock.calls.map((call) => String(call[0]));
      expect(dipanggil.some((url) => url.includes('search=Andi'))).toBe(true);
    });
  });

  it('membuka drawer detail saat baris diklik', async () => {
    mockFetch();
    renderPage();

    await screen.findByText('Andi Prasetyo');
    await userEvent.click(screen.getByText('Andi Prasetyo'));

    // Drawer memuat nominal invoice. Nominal itu muncul di beberapa
    // tempat (tabel + KPI + drawer), jadi pakai findAllByText.
    expect((await screen.findAllByText('Rp 12.500.000')).length).toBeGreaterThan(0);
    expect(await screen.findAllByTestId('pembayaran-section')).not.toHaveLength(0);
  });

  it('menampilkan galat di dalam drawer tanpa membuat halaman crash', async () => {
    mockFetch(BARIS, null);
    renderPage();

    await screen.findByText('Andi Prasetyo');
    await userEvent.click(screen.getByText('Andi Prasetyo'));

    expect(await screen.findByText('Data tidak ditemukan')).toBeInTheDocument();
    // Halaman utama tetap hidup (judul + KPI masih ada).
    expect(screen.getByTestId('pembayaran-kpi')).toBeInTheDocument();
  });

  it('tombol Unduh Semua menghasilkan PDF dari baris yang termuat', async () => {
    const objekUrl: Blob[] = [];
    const createObjectURL = vi
      .fn((blob: Blob) => {
        objekUrl.push(blob);
        return 'blob:mock';
      });
    // JSDOM tak menyediakan createObjectURL/revokeObjectURL — stub
    // keduanya (revoke dipanggil lewat setTimeout setelah unduhan).
    class URLStub extends URL {}
    URLStub.createObjectURL = createObjectURL as unknown as typeof URL.createObjectURL;
    URLStub.revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', URLStub);
    // Klik tautan unduhan dicegat supaya tak menulis berkas sungguhan.
    const klik = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    mockFetch();
    renderPage();

    await screen.findByText('Andi Prasetyo');
    await userEvent.click(screen.getByRole('button', { name: /unduh semua/i }));

    await waitFor(() => {
      expect(createObjectURL).toHaveBeenCalled();
    });
    expect(objekUrl[0]?.type).toBe('application/pdf');
    expect(klik).toHaveBeenCalled();
    klik.mockRestore();
  });

  it('menu aksi baris punya item Unduh Invoice (PDF)', async () => {
    mockFetch();
    renderPage();

    await screen.findByText('Andi Prasetyo');
    // Buka menu aksi baris pertama.
    const tombolMenu = screen
      .getAllByRole('button')
      .find((el) => el.textContent?.trim() === 'menu');
    expect(tombolMenu).toBeDefined();
    await userEvent.click(tombolMenu!);

    expect(await screen.findByText('Unduh Invoice (PDF)')).toBeInTheDocument();
  });

  it('menyembunyikan tombol Tambah bila tak punya izin add', async () => {
    izin = { pembayaran: ['list', 'view'] };
    mockFetch();
    renderPage();

    await screen.findByText('Andi Prasetyo');
    expect(screen.queryByRole('button', { name: /tambah/i })).not.toBeInTheDocument();
  });
});
