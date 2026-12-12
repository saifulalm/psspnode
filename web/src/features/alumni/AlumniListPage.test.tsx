import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AlumniListPage } from './AlumniListPage';

/**
 * Kontrak halaman Alumni (R20):
 * - judul & angka ringkas berasal dari API, bukan hardcode,
 * - baris alumni menampilkan nama, wilayah, dan kampus,
 * - filter facet memakai nilai dari endpoint ringkasan,
 * - keadaan kosong dan galat punya jalur lanjut.
 */

/** Respons endpoint ringkasan. */
const RINGKASAN = {
  data: {
    total: 2,
    bekerja: 1,
    belumBekerja: 1,
    statusPekerjaan: [
      { nilai: 'Bekerja', total: 1 },
      { nilai: 'Belum Bekerja', total: 1 },
    ],
    asalProvinsi: [
      { nilai: 'Jawa Barat', total: 1 },
      { nilai: 'Papua', total: 1 },
    ],
    programBeasiswa: [{ nilai: 'Beasiswa Unggulan', total: 2 }],
    tahunWisuda: [{ nilai: '2022', total: 1 }],
  },
};

/** Respons endpoint daftar. */
const DAFTAR = {
  data: [
    {
      id: 1,
      nama: 'Rina Wulandari',
      jenis_kelamin: 'Wanita',
      tanggal_lahir: '1995-04-12T00:00:00.000Z',
      email: 'rina.wulandari@alumni.test',
      no_telp: '081200000001',
      alamat_domisili: 'Jl. Razakudin No. 1',
      asal_provinsi: 'Papua',
      kab_kota: 'Jayapura',
      nama_program_beasiswa: 'Beasiswa Unggulan',
      tahun_mulai_beasiswa: 2018,
      tahun_akhir_beasiswa: 2022,
      nama_universitas: 'Universitas Cenderawasih',
      jurusan: 'Teknik Informatika',
      jenjang_kuliah: 'S1',
      tahun_wisuda: 2022,
      status_pekerjaan: 'Bekerja',
      nama_perusahaan: 'PT Nirwana Digital',
      jabatan: 'Software Engineer',
      job_desc: 'Mengembangkan aplikasi internal',
      alamat_perusahaan: 'Jl. Sudirman No. 20',
      negara: 'Indonesia',
      negara_bagian: 'Papua',
      linked_in_profile: 'https://linkedin.com/in/rina',
      facebok_profile: null,
      instagram: '@rinaw',
      twitter: null,
      suku: 'Asmat',
      visi_target: 'Engineer di perusahaan teknologi nasional',
      photo_upload: null,
      timestamp: '2022-07-01T00:00:00.000Z',
    },
    {
      id: 2,
      nama: 'Agus Setiawan',
      jenis_kelamin: 'Pria',
      tanggal_lahir: null,
      email: 'agus.setiawan@alumni.test',
      no_telp: null,
      alamat_domisili: null,
      asal_provinsi: 'Jawa Barat',
      kab_kota: 'Bandung',
      nama_program_beasiswa: 'Beasiswa Unggulan',
      tahun_mulai_beasiswa: 2019,
      tahun_akhir_beasiswa: 2023,
      nama_universitas: 'Universitas Padjadjaran',
      jurusan: 'Ilmu Hukum',
      jenjang_kuliah: 'S1',
      tahun_wisuda: 2023,
      status_pekerjaan: 'Belum Bekerja',
      nama_perusahaan: null,
      jabatan: null,
      job_desc: null,
      alamat_perusahaan: null,
      negara: 'Indonesia',
      negara_bagian: 'Jawa Barat',
      linked_in_profile: null,
      facebok_profile: null,
      instagram: null,
      twitter: null,
      suku: null,
      visi_target: null,
      photo_upload: null,
      timestamp: '2023-08-15T00:00:00.000Z',
    },
  ],
  meta: { total: 2, page: 1, limit: 20, pages: 1 },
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

    if (url.includes('/api/alumni/ringkasan')) {
      return new Response(JSON.stringify(RINGKASAN), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/alumni')) {
      return new Response(
        JSON.stringify(
          options.kosong ? { data: [], meta: { total: 0, page: 1, limit: 20, pages: 1 } } : DAFTAR,
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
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
        <AlumniListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AlumniListPage', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('menampilkan judul halaman dan angka ringkas dari API', async () => {
    mockFetch();
    renderHalaman();

    expect(screen.getByRole('heading', { level: 1, name: /Alumni/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getAllByText('2').length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/Total alumni/i)).toBeInTheDocument();
  });

  it('menampilkan baris alumni dengan nama, wilayah, dan kampus', async () => {
    mockFetch();
    renderHalaman();

    expect(await screen.findByText('Rina Wulandari')).toBeInTheDocument();
    expect(screen.getByText(/Papua/)).toBeInTheDocument();
    expect(screen.getByText(/Universitas Cenderawasih/)).toBeInTheDocument();
    expect(screen.getByText('Agus Setiawan')).toBeInTheDocument();
  });

  it('menampilkan status pekerjaan sebagai pil', async () => {
    mockFetch();
    renderHalaman();

    // "Belum Bekerja" hanya muncul sebagai pil pada baris — label StatTile
    // memakai huruf kecil ("Belum bekerja"), jadi pencocokan ini unik.
    // `findByText` dipakai karena menunggu list benar-benar termuat.
    expect(await screen.findByText('Belum Bekerja')).toBeInTheDocument();
    expect(await screen.findByText('Rina Wulandari')).toBeInTheDocument();
  });

  it('filter facet memakai nilai dari endpoint ringkasan', async () => {
    mockFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByLabelText(/Provinsi asal/i)).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Status pekerjaan/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Program beasiswa/i)).toBeInTheDocument();
  });

  it('mengirim parameter filter ke server saat filter dipilih', async () => {
    const fetchMock = mockFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByLabelText(/Provinsi asal/i)).toBeInTheDocument();
    });

    await userEvent.click(screen.getByLabelText(/Provinsi asal/i));
    await userEvent.click(await screen.findByRole('option', { name: /Papua/ }));

    await waitFor(() => {
      const dipanggil = fetchMock.mock.calls
        .map((panggilan) => String(panggilan[0]))
        .filter((url) => url.includes('/api/alumni?'));
      expect(dipanggil.some((url) => url.includes('asal_provinsi=Papua'))).toBe(true);
    });
  });

  it('menampilkan keadaan kosong dengan langkah berikutnya', async () => {
    mockFetch({ kosong: true });
    renderHalaman();

    expect(await screen.findByText(/Belum ada data alumni/i)).toBeInTheDocument();
  });

  it('menampilkan galat dengan pesan server', async () => {
    mockFetch({ galat: true });
    renderHalaman();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Server sedang sibuk/i);
  });
});
