import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AksesSiswaPage } from './AksesSiswaPage';

/**
 * Kontrak UI panel Akses Siswa (redesign tabel + drawer).
 *
 * Yang dikunci: daftar siswa tampil sebagai tabel, indikator kekurangan
 * data muncul di drawer rinci, centang hanya dikirim untuk fitur yang
 * berubah, dan galat server ditampilkan apa adanya.
 */

/** Pasang `fetch` tiruan untuk GET daftar, ringkasan, dan PUT simpan. */
function pasangFetch(daftar: unknown, simpan?: { status: number; body: unknown }) {
  const panggilan: { url: string; method: string; body?: string }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      panggilan.push({ url, method: init?.method ?? 'GET', body: init?.body as string });
      if (url.includes('/api/akses-siswa/ringkasan')) {
        return Response.json({
          data: { total_siswa: 2, dengan_akun: 1, dengan_beasiswa: 1, tanpa_dokumen: 1 },
        });
      }
      if (url.includes('/api/akses-siswa/')) {
        const hasil = simpan ?? { status: 200, body: { data: [] } };
        return Response.json(hasil.body, { status: hasil.status });
      }
      if (url.includes('/api/siswa/options')) {
        return Response.json({ data: { provinsi: ['Papua'], kabkota: [] } });
      }
      return Response.json(daftar);
    }),
  );
  return panggilan;
}

/** Render panel dengan klien query bersih. */
function bukaPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AksesSiswaPage />
    </QueryClientProvider>,
  );
}

const DAFTAR = {
  data: [
    {
      id: 11,
      siswa_id: 11,
      nama: 'Andi Saputra',
      provinsi: 'Papua',
      kabkota: 'Jayapura',
      email: 'andi@example.com',
      nik: '987654321',
      punya_akun: true,
      jumlah_beasiswa: 1,
      jumlah_pembayaran: 0,
      jumlah_dokumen: 0,
      jumlah_dimatikan: 0,
      jumlah_diatur: 1,
      kurang: ['Invoice & Transkrip'],
      akses: [
        { fitur: 'beasiswa', diizinkan: false, diatur: false },
        { fitur: 'pembayaran', diizinkan: false, diatur: false },
        { fitur: 'dokumen', diizinkan: true, diatur: true },
        { fitur: 'universitas', diizinkan: false, diatur: false },
      ],
    },
    {
      id: 12,
      siswa_id: 12,
      nama: 'Bunga Lestari',
      provinsi: 'Papua',
      kabkota: null,
      email: 'bunga@example.com',
      nik: null,
      punya_akun: false,
      jumlah_beasiswa: 0,
      jumlah_pembayaran: 0,
      jumlah_dokumen: 0,
      jumlah_dimatikan: 0,
      jumlah_diatur: 0,
      kurang: [],
      akses: [
        { fitur: 'beasiswa', diizinkan: true, diatur: false },
        { fitur: 'pembayaran', diizinkan: false, diatur: false },
        { fitur: 'dokumen', diizinkan: false, diatur: false },
        { fitur: 'universitas', diizinkan: true, diatur: false },
      ],
    },
  ],
  meta: { total: 2, page: 1, limit: 25, pages: 1 },
};

afterEach(() => vi.unstubAllGlobals());

it('menampilkan daftar siswa dalam tabel', async () => {
  pasangFetch(DAFTAR);
  bukaPanel();

  expect(await screen.findByText('Andi Saputra')).toBeInTheDocument();
  expect(screen.getByText('Bunga Lestari')).toBeInTheDocument();
  // Status akses memakai chip: ada yang "Diatur administrator" & "Otomatis".
  expect(screen.getByText('Diatur administrator')).toBeInTheDocument();
  expect(screen.getByText('Otomatis')).toBeInTheDocument();
});

it('ringkasan angka ditampilkan di kartu statistik', async () => {
  pasangFetch(DAFTAR);
  bukaPanel();

  expect(await screen.findByText('Total siswa')).toBeInTheDocument();
  expect(screen.getByText('Sudah punya akun')).toBeInTheDocument();
});

it('drawer rincian menampilkan indikator kekurangan data', async () => {
  pasangFetch(DAFTAR);
  bukaPanel();

  fireEvent.click(await screen.findByRole('button', { name: 'Atur akses Andi Saputra' }));

  expect(await screen.findByText('Data yang masih kurang')).toBeInTheDocument();
  // Label fitur juga tampil sebagai centang, jadi pakai pencarian jamak.
  expect(screen.getAllByText('Invoice & Transkrip').length).toBeGreaterThan(0);
});

it('menandai fitur yang masih memakai default data sebagai (otomatis)', async () => {
  pasangFetch(DAFTAR);
  bukaPanel();

  fireEvent.click(await screen.findByRole('button', { name: 'Atur akses Andi Saputra' }));
  // Tiga dari empat fitur belum pernah diatur administrator.
  await waitFor(() => {
    expect(screen.getAllByText('(otomatis)').length).toBeGreaterThan(0);
  });
});

it('mencentang fitur mengirim hanya fitur yang berubah untuk siswa tersebut', async () => {
  const panggilan = pasangFetch(DAFTAR);
  bukaPanel();

  fireEvent.click(await screen.findByRole('button', { name: 'Atur akses Andi Saputra' }));

  const kotak = await screen.findByRole('checkbox', {
    name: 'Profil Beasiswa untuk Andi Saputra',
  });
  fireEvent.click(kotak);
  fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan akses' }));

  await waitFor(() => {
    expect(panggilan.some((p) => p.method === 'PUT' && p.url.endsWith('/api/akses-siswa/11'))).toBe(true);
  });
  const kirim = panggilan.find((p) => p.method === 'PUT')!;
  expect(JSON.parse(kirim.body!)).toEqual({ beasiswa: true });
});

it('menampilkan galat server saat simpan ditolak', async () => {
  pasangFetch(DAFTAR, {
    status: 403,
    body: { error: { code: 'FORBIDDEN', message: 'Halaman ini khusus administrator' } },
  });
  bukaPanel();

  fireEvent.click(await screen.findByRole('button', { name: 'Atur akses Andi Saputra' }));
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Profil Beasiswa untuk Andi Saputra' }));
  fireEvent.click(screen.getByRole('button', { name: 'Simpan perubahan akses' }));

  // Pesan galat dipetakan `pesanGalat` menurut kode, sama seperti halaman lain.
  expect(await screen.findByRole('alert')).toHaveTextContent(/izin|administrator/i);
});

it('pencarian siswa dikirim ke server setelah jeda ketikan', async () => {
  const panggilan = pasangFetch(DAFTAR);
  bukaPanel();
  await screen.findByText('Andi Saputra');

  fireEvent.change(screen.getByRole('textbox', { name: 'Cari siswa' }), {
    target: { value: 'bunga' },
  });
  await waitFor(
    () => {
      expect(panggilan.some((p) => p.url.includes('cari=bunga'))).toBe(true);
    },
    { timeout: 2000 },
  );
});
