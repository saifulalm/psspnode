import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BeasiswaListPage } from './BeasiswaListPage';

/**
 * Kontrak halaman Profil Beasiswa — desain modern R11:
 * - judul "Profil Beasiswa" + subtitle,
 * - 10 kolom data tetap tampil (parity data),
 * - filter (search, status siswa, status beasiswa) bekerja,
 * - baris dapat diklik → drawer detail terbuka (aksi "Lihat" tak lagi noop),
 * - galat pada drawer ditampilkan, bukan membuat halaman crash.
 */

/** Paksa `useMediaQuery` desktop (min-width 900px terpenuhi). */
function stubMatchMediaDesktop() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

/** Komponen pemantau rute — mencatat path tujuan navigasi. */
function RuteTerpantau() {
  const lokasi = useLocation();

  return <div data-testid="rute-terpantau">{lokasi.pathname}</div>;
}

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

/**
 * Data peserta contoh — bentuk BARIS per PESERTA (R13).
 *
 * `jenjang_list` berisi seluruh jenjang milik peserta, jadi satu baris
 * tabel bisa mewakili S1 + S2 sekaligus.
 */
const BARIS = [
  {
    id: 1,
    siswa_id: 100,
    nama_siswa: 'Andi Pratama',
    provinsi: 'Jawa Barat',
    kabkota: 'Bandung',
    status_siswa: 'Aktif',
    status_beasiswa: 'Aktif',
    negara: 'Amerika Serikat',
    negara_bagian: 'California',
    universitas: 'Universitas Xunit',
    jurusan: 'Teknik Informatika',
    jenjang_pendidikan: 'S1',
    jenjang_list: ['S1'],
    jumlah_jenjang: 1,
    siswa: { id: 100, nama: 'Andi Pratama', provinsi: 'Jawa Barat', kabkota: 'Bandung' },
  },
  {
    id: 2,
    siswa_id: 101,
    nama_siswa: 'Budi Santoso',
    provinsi: 'Maluku',
    kabkota: 'Ambon',
    status_siswa: 'Wisuda',
    status_beasiswa: 'Aktif',
    negara: 'Australia',
    negara_bagian: 'Victoria',
    universitas: 'Universitas Y',
    jurusan: 'Ekonomi',
    jenjang_pendidikan: 'S2',
    jenjang_list: ['S2'],
    jumlah_jenjang: 1,
    siswa: { id: 101, nama: 'Budi Santoso', provinsi: 'Maluku', kabkota: 'Ambon' },
  },
  {
    // Peserta dengan DUA jenjang — harus tampil SATU baris dengan chip
    // "S1" dan "S2" (R13).
    id: 3,
    siswa_id: 102,
    nama_siswa: 'Citra Dewi',
    provinsi: 'Jawa Barat',
    kabkota: 'Bandung',
    status_siswa: 'Aktif',
    status_beasiswa: 'Aktif',
    negara: 'Amerika Serikat',
    negara_bagian: 'California',
    universitas: 'Universitas Z',
    jurusan: 'Manajemen',
    jenjang_pendidikan: 'S1 · S2',
    jenjang_list: ['S1', 'S2'],
    jumlah_jenjang: 2,
    siswa: { id: 102, nama: 'Citra Dewi', provinsi: 'Jawa Barat', kabkota: 'Bandung' },
  },
];

/**
 * Detail beasiswa — bentuk ARRAY per jenjang (R13).
 *
 * Endpoint `GET /api/siswa/:id/beasiswa` mengembalikan seluruh baris
 * beasiswa milik seorang peserta sekaligus.
 */
const DETAIL = [
  {
    id: 1,
    nama_siswa: 'Andi Pratama',
    nik: '3201010101900001',
    jenis_kelamin: 'Pria',
    provinsi: 'Jawa Barat',
    negara: 'Amerika Serikat',
    negara_bagian: 'California',
    universitas: 'Universitas Xunit',
    jurusan: 'Teknik Informatika',
    jenjang_pendidikan: 'S1',
    status_siswa: 'Aktif',
    status_beasiswa: 'Aktif',
    status_universitas: 'Aktif',
    ipk: 3.5,
    tahun_dimulai_beasiswa: 2024,
    tahun_akhir_beasiswa: 2028,
    email_akademik: 'andi@pssp.ac.id',
    website_universitas: 'https://univ.test',
    catatan_evaluasi_transkrip_khs: 'Evaluasi positif',
    siswa: {
      nama: 'Andi Pratama',
      provinsi: 'Jawa Barat',
      kabkota: 'Bandung',
      nik: '3201010101900001',
      email: 'andi@pssp.ac.id',
      notelp: '081200000000',
      alamat: 'Jl. Contoh No. 1',
      jkelamin: 'Pria',
      tanggallahir: null,
    },
  },
];

/**
 * Mock fetch untuk endpoint beasiswa.
 *
 * @param payload Baris yang dikembalikan endpoint list.
 * @param detail Payload detail; `null` membuat endpoint detail gagal 404.
 */
function mockFetch(payload: unknown[] = BARIS, detail: unknown = DETAIL) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();

    // Endpoint multi-jenjang (drawer): `/api/siswa/:id/beasiswa`.
    if (/\/api\/siswa\/\d+\/beasiswa/.test(url)) {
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

    if (url.includes('/api/beasiswa')) {
      return new Response(
        JSON.stringify({
          data: payload,
          meta: {
            total: payload.length,
            page: 1,
            limit: 100,
            pages: 1,
            // Ringkasan inventaris (kartu atas) + opsi dropdown dinamis.
            ringkasan: {
              siswa_berdokumen: 2,
              siswa_tanpa_dokumen: 1,
              file_transkrip: 3,
              siswa_punya_transkrip: 2,
              file_invoice: 2,
              siswa_punya_invoice: 1,
              total_siswa: 3,
              total_siswa_keseluruhan: 3,
              luar_negeri: 2,
              dalam_negeri: 1,
            },
            facet: {
              negara: ['Amerika Serikat', 'Australia'],
              provinsi: ['Jawa Barat', 'Maluku'],
              universitas: ['Universitas Xunit', 'Universitas Y', 'Universitas Z'],
              jurusan: ['Teknik Informatika', 'Ekonomi', 'Manajemen'],
              jenjang: ['S1', 'S2'],
              status_siswa: ['Aktif', 'Wisuda'],
            },
          },
        }),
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

/** Render halaman dengan callback navigasi (untuk memeriksa rute tujuan). */
function renderDenganRouter(rute: string[] = ['/beasiswa']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <MemoryRouter initialEntries={rute}>
      <QueryClientProvider client={queryClient}>
        <BeasiswaListPage />
      </QueryClientProvider>
      <RuteTerpantau />
    </MemoryRouter>,
  );
}

/** Render halaman Profil Beasiswa. */
function renderHalaman() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <BeasiswaListPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('BeasiswaListPage — desain modern R11', () => {
  beforeEach(() => {
    izin = { beasiswa: ['list', 'view', 'add', 'edit', 'printpreview'] };
  });

  it('menampilkan judul "Katalog & Arsip Transkrip & Invoice" dengan heading level 1', async () => {
    mockFetch();

    renderHalaman();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Katalog & Arsip Transkrip & Invoice' }),
    ).toBeInTheDocument();
  });

  it('menampilkan 9 kolom data', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Andi Pratama')).toBeInTheDocument();
    });

    // Header kolom diperiksa lewat peran `columnheader` — label filter
    // (mis. "Negara") sama dengan nama kolom, jadi `getByText` ambigu.
    const headerTeks = screen
      .getAllByRole('columnheader')
      .map((el) => el.textContent?.trim() ?? '');
    for (const judul of [
      'No.',
      'Siswa',
      'Universitas',
      'Negara',
      'Provinsi',
      'Semester',
      'Dokumen Transkrip',
      'Dokumen Invoice',
      'Aksi',
    ]) {
      // Teks header ikut ikon sort, jadi diperiksa dengan `includes`.
      expect(headerTeks.some((teks) => teks.includes(judul))).toBe(true);
    }
  });

  it('provinsi diambil dari relasi siswa bila kolom tabel kosong', async () => {
    mockFetch([
      {
        ...BARIS[0],
        provinsi: null,
        siswa: { nama: 'Andi Pratama', provinsi: 'DKI Jakarta', kabkota: 'Jakarta' },
      },
    ]);

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('DKI Jakarta')).toBeInTheDocument();
    });
  });

  it('status siswa dirender sebagai badge', async () => {
    mockFetch();

    const { container } = renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Andi Pratama')).toBeInTheDocument();
    });

    const badgeAktif = container.querySelector('.badge-primary');
    expect(badgeAktif?.textContent).toBe('Aktif');
    expect(container.querySelector('.badge-success')?.textContent).toBe('Wisuda');
  });

  it('mengirim orderby nama_siswa asc secara default', async () => {
    const fetchMock = mockFetch();

    renderHalaman();

    await waitFor(() => {
      const panggilan = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/beasiswa'));
      expect(panggilan).toBeDefined();
      expect(String(panggilan?.[0])).toContain('orderby=nama_siswa');
      expect(String(panggilan?.[0])).toContain('ordertype=asc');
    });
  });

  it('filter status siswa mengirim parameter status_siswa', async () => {
    const fetchMock = mockFetch();

    renderHalaman();

    const select = await screen.findByLabelText(/status siswa/i);
    await userEvent.click(select);
    await userEvent.click(await screen.findByRole('option', { name: 'Wisuda' }));

    await waitFor(() => {
      const ada = fetchMock.mock.calls.some(([url]) =>
        String(url).includes('status_siswa=Wisuda'),
      );
      expect(ada).toBe(true);
    });
  });

  it('dropdown aksi berisi Print, Lihat, dan Edit — tanpa Hapus', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Andi Pratama')).toBeInTheDocument();
    });

    await userEvent.click(screen.getAllByRole('button', { name: /aksi/i })[0]!);

    expect(await screen.findByText('Print')).toBeInTheDocument();
    expect(screen.getByText('Lihat')).toBeInTheDocument();
    expect(screen.getByText('Edit')).toBeInTheDocument();
    expect(screen.queryByText('Hapus')).toBeNull();
  });

  it('item Print tidak tampil bila role tidak punya izin printpreview', async () => {
    izin = { beasiswa: ['list', 'view'] };
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Andi Pratama')).toBeInTheDocument();
    });

    await userEvent.click(screen.getAllByRole('button', { name: /aksi/i })[0]!);

    expect(await screen.findByText('Lihat')).toBeInTheDocument();
    expect(screen.queryByText('Print')).toBeNull();
  });

  it('aksi Edit membuka form modal edit — bukan noop', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Andi Pratama')).toBeInTheDocument();
    });

    await userEvent.click(screen.getAllByRole('button', { name: /aksi/i })[0]!);
    await userEvent.click(await screen.findByText('Edit'));

    // Form edit terbuka dengan judul yang jelas.
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/edit beasiswa/i)).toBeInTheDocument();
    // Field kunci terisi dari data baris.
    expect(within(dialog).getByDisplayValue('Universitas Xunit')).toBeInTheDocument();
  });

  it('tombol Tambah membuka modal form siswa, bukan link ke route tak ada', async () => {
    mockFetch();

    renderHalaman();

    const tombolTambah = await screen.findByRole('button', { name: /tambah/i });
    // Tombol harus benar-benar membuka modal (legacy → `siswa/add`).
    await userEvent.click(tombolTambah);

    // Modal form memuat field "Nama" — penanda form siswa terbuka.
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/^Nama/)).toBeInTheDocument();
  });

  it('klik baris membuka drawer detail dan mengambil data dari API', async () => {
    const fetchMock = mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Andi Pratama')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByText('Andi Pratama'));

    // Permintaan detail harus terjadi — R13 memakai endpoint MULTI-JENJANG
    // (`/api/siswa/:id/beasiswa`), bukan `/api/beasiswa/:id` yang hanya
    // mengambil satu baris.
    await waitFor(() => {
      const ada = fetchMock.mock.calls.some(([url]) =>
        String(url).includes('/api/siswa/'),
      );
      expect(ada).toBe(true);
    });

    // Drawer menampilkan detail.
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('3201010101900001')).toBeInTheDocument();
    // Email muncul di section Identitas DAN Beasiswa (per jenjang) —
    // pakai getAllByText supaya query tak ambigu.
    expect(within(drawer).getAllByText('andi@pssp.ac.id').length).toBeGreaterThan(0);
    expect(within(drawer).getAllByText('Evaluasi positif').length).toBeGreaterThan(0);
  });

  it('drawer menampilkan pesan galat bila endpoint detail gagal', async () => {
    mockFetch(BARIS, null);

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Andi Pratama')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByText('Andi Pratama'));

    const drawer = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(drawer).getByRole('alert')).toBeInTheDocument();
    });
  });

  it('aksi Lihat membuka drawer yang sama', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Andi Pratama')).toBeInTheDocument();
    });

    await userEvent.click(screen.getAllByRole('button', { name: /aksi/i })[0]!);
    await userEvent.click(await screen.findByText('Lihat'));

    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('3201010101900001')).toBeInTheDocument();
  });

  // ---------------------------------------------------------------
  // R13 — multi-jenjang
  // ---------------------------------------------------------------

  it('mengambil data dari endpoint /api/beasiswa/peserta (kelompok per peserta)', async () => {
    const fetchMock = mockFetch();

    renderHalaman();

    await waitFor(() => {
      const panggilan = fetchMock.mock.calls.find(([url]) =>
        String(url).includes('/api/beasiswa'),
      );
      expect(panggilan).toBeDefined();
      expect(String(panggilan?.[0])).toContain('/api/beasiswa/peserta');
    });
  });

  it('menampilkan seluruh jenjang peserta dalam SATU baris', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Citra Dewi')).toBeInTheDocument();
    });

    // Peserta dengan S1 + S2 tampil sekali, dengan kedua jenjang
    // sebagai chip terpisah.
    const barisCitra = screen.getByText('Citra Dewi').closest('tr');
    expect(barisCitra).not.toBeNull();
    expect(within(barisCitra as HTMLElement).getByText('S1')).toBeInTheDocument();
    expect(within(barisCitra as HTMLElement).getByText('S2')).toBeInTheDocument();

    // Dan tak ada baris kedua untuk peserta yang sama.
    expect(screen.getAllByText('Citra Dewi')).toHaveLength(1);
  });

  it('filter jenjang mengirim parameter jenjang_pendidikan', async () => {
    const fetchMock = mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Andi Pratama')).toBeInTheDocument();
    });

    const select = await screen.findByLabelText(/jenjang/i);
    await userEvent.click(select);
    await userEvent.click(await screen.findByRole('option', { name: 'S2' }));

    await waitFor(() => {
      const ada = fetchMock.mock.calls.some(([url]) =>
        String(url).includes('jenjang_pendidikan=S2'),
      );
      expect(ada).toBe(true);
    });
  });

  it('klik baris membuka drawer multi-jenjang', async () => {
    mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Citra Dewi')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByText('Citra Dewi'));

    // Drawer memuat SATU KARTU PER JENJANG.
    await screen.findByRole('dialog');
    await waitFor(() => {
      const kartu = document.body.querySelectorAll('[data-testid="profil-jenjang"]');
      expect(kartu.length).toBeGreaterThan(0);
    });
  });
  it('di layar lebar klik baris membuka HALAMAN PENUH, bukan drawer (F31)', async () => {
    // R15: di desktop, detail peserta jadi halaman penuh `/beasiswa/:id`.
    // Drawer 560px hanya jadi fallback mobile.
    stubMatchMediaDesktop();

    mockFetch();
    renderDenganRouter();

    await waitFor(() => {
      expect(screen.getByText('Andi Pratama')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByText('Andi Pratama'));

    await waitFor(() => {
      expect(screen.getByTestId('rute-terpantau')).toHaveTextContent('/beasiswa/100');
    });

    // Drawer tak boleh terbuka di layar lebar.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('menampilkan chip dokumen transkrip & invoice per peserta', async () => {
    mockFetch([
      {
        ...BARIS[0],
        semester: '2025 Spring',
        transkrip: [
          {
            nama: 'transkrip.pdf',
            tautan: '/api/uploads/transkrip.pdf',
            periode: '2025 Spring',
            sumber: 'pembayaran',
          },
        ],
        invoice: [
          {
            nama: 'invoice.pdf',
            tautan: '/api/uploads/invoice.pdf',
            periode: '2025 Spring',
            sumber: 'pembayaran',
          },
        ],
      },
    ]);

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByTestId('chip-transkrip')).toBeInTheDocument();
    });
    expect(screen.getByTestId('chip-invoice')).toBeInTheDocument();
    expect(screen.getByText('transkrip.pdf')).toBeInTheDocument();
    expect(screen.getByText('invoice.pdf')).toBeInTheDocument();
    // Semester terakhir dari data pembayaran ikut tampil.
    expect(screen.getByText('2025 Spring')).toBeInTheDocument();
  });

  it('kartu ringkasan total transkrip menjadi filter cepat transkrip=ada', async () => {
    const fetchMock = mockFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Andi Pratama')).toBeInTheDocument();
    });

    const kartu = screen
      .getAllByTestId('modern-stat-card')
      .find((el) => /Total Berkas Transkrip/.test(el.textContent ?? ''));
    expect(kartu).toBeDefined();
    await userEvent.click(kartu!);

    await waitFor(() => {
      const ada = fetchMock.mock.calls.some(([url]) => String(url).includes('transkrip=ada'));
      expect(ada).toBe(true);
    });
  });
});
