import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SebaranPage } from './SebaranPage';

/**
 * Halaman Sebaran Siswa — kontrak yang dikunci:
 * - angka ringkas & daftar provinsi berasal dari `/api/akademik/sebaran`,
 * - memilih provinsi mengganti panel kampus,
 * - keadaan kosong dan galat punya jalan keluar (tautan / tombol ulang).
 */

const SEBARAN = {
  data: {
    perProvinsi: [
      {
        provinsi: 'Provinsi Papua',
        total: 38,
        totalKampus: 2,
        totalJurusan: 3,
        kampusTanpaKatalog: 1,
        kampus: [
          {
            universitas: 'Universitas Cenderawasih',
            total: 30,
            jurusan: [{ nama: 'Teknik Informatika', total: 20 }],
            terdaftar: true,
          },
          {
            universitas: 'STIKES Belum Katalog',
            total: 8,
            jurusan: [],
            terdaftar: false,
          },
        ],
      },
      {
        provinsi: 'Provinsi Maluku',
        total: 12,
        totalKampus: 1,
        totalJurusan: 1,
        kampusTanpaKatalog: 0,
        kampus: [
          {
            universitas: 'Universitas Pattimura',
            total: 12,
            jurusan: [{ nama: 'Ilmu Hukum', total: 12 }],
            terdaftar: true,
          },
        ],
      },
    ],
    ringkas: {
      totalMahasiswaAktif: 50,
      totalProvinsi: 2,
      totalKampus: 3,
      totalJurusan: 4,
      totalKampusTanpaKatalog: 1,
      provinsiTanpaKatalog: 1,
    },
  },
};

const SEBARAN_KOSONG = {
  data: {
    perProvinsi: [],
    ringkas: {
      totalMahasiswaAktif: 0,
      totalProvinsi: 0,
      totalKampus: 0,
      totalJurusan: 0,
      totalKampusTanpaKatalog: 0,
      provinsiTanpaKatalog: 0,
    },
  },
};

const GEO_MINIMAL = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'Papua', slug: 'papua' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [130, -9],
            [141, -9],
            [141, -2],
            [130, -2],
            [130, -9],
          ],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Aceh', slug: 'aceh' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [95, 3],
            [98, 3],
            [98, 5],
            [95, 5],
            [95, 3],
          ],
        ],
      },
    },
  ],
};

function responsJson(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Mock fetch berbasis URL. */
function mockFetch(mode: 'normal' | 'kosong' | 'galat' = 'normal') {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.includes('/geo/indonesia-provinsi.json')) return responsJson(GEO_MINIMAL);
    if (url.includes('/api/akademik/sebaran')) {
      if (mode === 'galat') {
        return responsJson({ error: { message: 'Sebaran siswa gagal dimuat' } }, 500);
      }
      return responsJson(mode === 'kosong' ? SEBARAN_KOSONG : SEBARAN);
    }
    return responsJson({ data: {} });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderHalaman() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <SebaranPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('SebaranPage', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('menampilkan judul, angka ringkas, dan kampus provinsi teratas', async () => {
    mockFetch();
    renderHalaman();

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /Dari provinsi mana mereka datang/i,
      }),
    ).toBeInTheDocument();

    expect(await screen.findByText('50')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: 'Peringkat provinsi' })).toBeInTheDocument();

    expect(await screen.findByText('Universitas Cenderawasih')).toBeInTheDocument();
    expect(screen.getAllByText('STIKES Belum Katalog').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Papua · 38/ })).toBeInTheDocument();
  });

  it('mengganti panel kampus ketika provinsi lain dipilih', async () => {
    mockFetch();
    const pengguna = userEvent.setup();
    renderHalaman();

    await pengguna.click(await screen.findByRole('button', { name: /Maluku · 12/ }));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Maluku' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Universitas Pattimura')).toBeInTheDocument();
  });

  it('menampilkan keadaan kosong beserta langkah berikutnya', async () => {
    mockFetch('kosong');
    renderHalaman();

    expect(await screen.findByText(/Belum ada mahasiswa aktif/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Buka data beasiswa/i })).toHaveAttribute('href', '/beasiswa');
  });

  it('provinsi tanpa mahasiswa tetap bisa diklik dan menampilkan keadaan kosong', async () => {
    mockFetch();
    const pengguna = userEvent.setup();
    renderHalaman();

    const aceh = await screen.findByRole('button', { name: /^Aceh, 0 mahasiswa aktif$/i });
    await pengguna.click(aceh);

    expect(await screen.findByRole('heading', { level: 2, name: 'Aceh' })).toBeInTheDocument();
    expect(
      screen.getByText(/Belum ada mahasiswa aktif dari provinsi ini/i),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Tambah data siswa/i })).toHaveAttribute(
      'href',
      '/siswa/create',
    );
  });

  it('menampilkan galat dan bisa mencoba ulang', async () => {
    const fetchMock = mockFetch('galat');
    renderHalaman();

    expect(await screen.findByText('Sebaran siswa gagal dimuat')).toBeInTheDocument();
    const sebelum = fetchMock.mock.calls.filter(([url]) => String(url).includes('/api/akademik/sebaran')).length;

    await userEvent.setup().click(screen.getByRole('button', { name: /Coba lagi/i }));

    await waitFor(() => {
      const sesudah = fetchMock.mock.calls.filter(([url]) =>
        String(url).includes('/api/akademik/sebaran'),
      ).length;
      expect(sesudah).toBeGreaterThan(sebelum);
    });
  });
});
