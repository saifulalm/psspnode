import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { RolePermissionsPage } from './RolePermissionsPage';

/**
 * Kontrak UI Role Permissions.
 *
 * Yang dikunci: matriks menampilkan halaman × aksi berlabel Indonesia,
 * dan tabel database bisa disinkronkan ke matriks kode.
 */

/** Pasang `fetch` tiruan untuk daftar role, matriks, aksi, dan selisih. */
function pasangFetch() {
  const panggilan: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      panggilan.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.includes('/api/roles/matrix/actions')) {
        return Response.json({
          data: [
            { aksi: 'list', label: 'Lihat daftar' },
            { aksi: 'view', label: 'Lihat rincian' },
            { aksi: 'add', label: 'Tambah' },
          ],
        });
      }
      if (url.includes('/api/roles/matrix/selisih')) {
        return Response.json({ data: [] });
      }
      if (url.includes('/api/roles/matrix/sinkron')) {
        return Response.json({ data: { ditulis: 12, dihapus: 3 } });
      }
      if (url.includes('/matrix')) {
        return Response.json({
          data: {
            role: 'administrator',
            label: 'Administrator',
            description: 'Akses penuh',
            label_aksi: { list: 'Lihat daftar', view: 'Lihat rincian', add: 'Tambah' },
            halaman: [
              { halaman: 'users', label: 'Manajemen User', aksi: ['list', 'view'], exclude: false },
              { halaman: 'beasiswa', label: 'Profil Beasiswa', aksi: ['list', 'view', 'add'], exclude: false },
            ],
          },
        });
      }
      return Response.json({
        data: [
          {
            role: 'administrator',
            label: 'Administrator',
            description: 'Akses penuh',
            jumlah_halaman: 35,
            jumlah_halaman_terblokir: 0,
            jumlah_aksi: 211,
            jumlah_akun: 1,
            role_siswa: false,
          },
          {
            role: 'siswa',
            label: 'Siswa',
            description: 'Akses data pribadi',
            jumlah_halaman: 31,
            jumlah_halaman_terblokir: 5,
            jumlah_aksi: 63,
            jumlah_akun: 2,
            role_siswa: true,
          },
        ],
      });
    }),
  );
  return panggilan;
}

/** Render halaman dengan klien query bersih. */
function bukaHalaman() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RolePermissionsPage />
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

it('menampilkan matriks halaman × aksi berlabel Indonesia', async () => {
  pasangFetch();
  bukaHalaman();

  expect(await screen.findByText('Manajemen User')).toBeInTheDocument();
  expect(screen.getByText('Profil Beasiswa')).toBeInTheDocument();
  // Header kolom memakai label aksi dari server.
  expect(screen.getByText('Lihat daftar')).toBeInTheDocument();
  expect(screen.getByText('Tambah')).toBeInTheDocument();
});

it('menampilkan ringkasan jumlah role, aksi, dan selisih', async () => {
  pasangFetch();
  bukaHalaman();

  expect(await screen.findByText('Jumlah role')).toBeInTheDocument();
  expect(screen.getByText('Aksi tersedia')).toBeInTheDocument();
  expect(screen.getByText('Selisih vs database')).toBeInTheDocument();
});

it('menyatakan tabel database sinkron ketika selisih kosong', async () => {
  pasangFetch();
  bukaHalaman();

  expect(await screen.findByText(/tak ada selisih/i)).toBeInTheDocument();
});

it('sinkronisasi matriks memanggil endpoint sinkron', async () => {
  const panggilan = pasangFetch();
  bukaHalaman();

  const tombol = await screen.findByRole('button', { name: /sinkronkan ke database/i });
  tombol.click();

  await waitFor(() => {
    expect(panggilan.some((p) => p.startsWith('POST') && p.includes('/api/roles/matrix/sinkron'))).toBe(true);
  });
  expect(await screen.findByText(/disinkronkan/i)).toBeInTheDocument();
});
