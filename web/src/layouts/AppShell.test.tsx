import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppShell, filterNavItems } from '../layouts/AppShell';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../auth/AuthContext';
import { NAV_ITEMS, type NavItem } from '@pssp/shared';

/**
 * Kontrak AppShell:
 * - menu sidebar hanya menampilkan item yang boleh diakses role,
 * - `filterNavItems` menyaring item & submenu sesuai permission,
 * - shell memakai navbar legacy 59px + sidebar gelap 250px.
 */

/** Item nav dummy untuk menguji penyaringan. */
const CONTOH: NavItem[] = [
  { path: 'siswa', label: 'Data Siswa', icon: 'people', page: 'siswa' },
  { path: 'users', label: 'Manajemen User', icon: 'manage_accounts', page: 'users' },
  {
    path: 'dokumen',
    label: 'Arsip & Dokumen',
    icon: 'folder_shared',
    page: 'dokumen',
    children: [
      { path: 'dokumen', label: 'Link Arsip', icon: 'archive', page: 'dokumen' },
      { path: 'dokumen-upload', label: 'Upload Dokumen', icon: 'cloud_upload', page: 'dokumen_upload' },
    ],
  },
];

describe('filterNavItems', () => {
  it('menyaring item yang tidak punya permission', () => {
    const hasil = filterNavItems(CONTOH, (page) => page === 'siswa');
    expect(hasil.map((item) => item.page)).toEqual(['siswa']);
  });

  it('menyaring submenu yang tidak punya permission', () => {
    const hasil = filterNavItems(CONTOH, (page) => page === 'dokumen');
    expect(hasil).toHaveLength(1);
    expect(hasil[0].children?.map((item) => item.page)).toEqual(['dokumen']);
  });

  it('membuang item yang seluruh submemenunya tidak punya permission', () => {
    const hasil = filterNavItems(CONTOH, (page) => page === 'dokumen_upload');
    expect(hasil.map((item) => item.page)).toEqual([]);
  });

  it('NAV_ITEMS bawaan memuat halaman dashboard & siswa', () => {
    expect(NAV_ITEMS.some((item) => item.page === 'home')).toBe(true);
    expect(NAV_ITEMS.some((item) => item.page === 'beasiswa')).toBe(true);
  });

  it('menu Dashboard dibuang bila role tak boleh melihat isi dashboard (F25)', () => {
    // Role `siswa`/`gubernur`/`kemenlu` tak melihat dashboard di legacy.
    // Menu harus dibuang — bukan ditampilkan lalu memberi 403 saat diklik.
    const hasil = filterNavItems(NAV_ITEMS, () => true, false);

    expect(hasil.some((item) => item.page === 'home')).toBe(false);
  });

  it('menu Dashboard tetap ada bila role boleh melihat isinya (F25)', () => {
    const hasil = filterNavItems(NAV_ITEMS, () => true, true);

    expect(hasil.some((item) => item.page === 'home')).toBe(true);
  });
});

describe('AppShell', () => {
  /** Klien query bersih — AppShell memakai react-query untuk akses fitur siswa. */
  const klien = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

  it('merender navbar atas dan sidebar gelap', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED' } }), { status: 401 }),
      ),
    );

    const { container } = render(
      <QueryClientProvider client={klien()}>
        <MemoryRouter>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Navbar: elemen dengan data-testid="legacy-navbar"
    expect(container.querySelector('[data-testid="legacy-navbar"]')).toBeInTheDocument();
    // Sidebar: elemen dengan data-testid="legacy-sidebar"
    expect(container.querySelector('[data-testid="legacy-sidebar"]')).toBeInTheDocument();
  });

  it('navbar memiliki tinggi 59px dan sidebar 250px di atas navbar', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED' } }), { status: 401 }),
      ),
    );

    const { container } = render(
      <QueryClientProvider client={klien()}>
        <MemoryRouter>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const navbar = container.querySelector('[data-testid="legacy-navbar"]') as HTMLElement;
    const sidebar = container.querySelector('[data-testid="legacy-sidebar"]') as HTMLElement;

    expect(navbar).toHaveStyle({ height: '59px' });
    expect(sidebar).toHaveStyle({ width: '250px', top: '59px' });
  });

  it('user dropdown menampilkan tombol akun', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED' } }), { status: 401 }),
      ),
    );

    render(
      <QueryClientProvider client={klien()}>
        <MemoryRouter>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Tidak login → tetap harus ada tombol dropdown user di navbar.
    expect(screen.getByRole('button', { name: /akun|admin|account|keluar/i })).toBeInTheDocument();
  });

  it('menu Dashboard tampil saat session memuat permission halaman exclude', async () => {
    // Sesi sudah login dengan permission `home` (halaman exclude) — inilah
    // bentuk payload yang dikirim server setelah Task 1.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();

        if (url.includes('/api/auth/me')) {
          return new Response(
            JSON.stringify({
              data: {
                user: {
                  id: 1,
                  name: 'Administrator PSSP',
                  email: 'admin@pssp.ac.id',
                  roles: 'administrator',
                  provinsi: null,
                  kabkota: null,
                  profile_photo: null,
                },
                permissions: {
                  home: ['list', 'view'],
                  index: ['list', 'view'],
                  account: ['list', 'view'],
                  info: ['list', 'view'],
                  masterdetail: ['list', 'view'],
                  siswa: ['list', 'view'],
                  beasiswa: ['list', 'view'],
                },
                csrfToken: 'token-uji',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }

        return new Response(JSON.stringify({ data: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );

    render(
      <QueryClientProvider client={klien()}>
        <MemoryRouter>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Menu "Dashboard" (page `home`) harus lolos saringan ACL.
    expect(await screen.findByText('Dashboard')).toBeInTheDocument();
  });

  it('menu Dashboard disembunyikan saat permission halaman exclude tidak ada', async () => {
    // Tanpa key `home` di payload permission → menu Dashboard dibuang.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();

        if (url.includes('/api/auth/me')) {
          return new Response(
            JSON.stringify({
              data: {
                user: {
                  id: 1,
                  name: 'Administrator PSSP',
                  email: 'admin@pssp.ac.id',
                  roles: 'administrator',
                  provinsi: null,
                  kabkota: null,
                  profile_photo: null,
                },
                permissions: { siswa: ['list', 'view'], beasiswa: ['list', 'view'] },
                csrfToken: 'token-uji',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }

        return new Response(JSON.stringify({ data: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );

    render(
      <QueryClientProvider client={klien()}>
        <MemoryRouter>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Tunggu session termuat, lalu pastikan Dashboard tidak dirender.
    await screen.findByText('Profil Beasiswa');
    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument();
  });

  it('menu Dashboard disembunyikan untuk role tanpa akses dashboard (F25)', async () => {
    // Role `siswa` punya permission halaman exclude (`home`) — tapi tak boleh
    // melihat ISI dashboard (paritas legacy). Menunya harus disembunyikan,
    // bukan ditampilkan lalu memberi 403 saat diklik.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();

        if (url.includes('/api/auth/me')) {
          return new Response(
            JSON.stringify({
              data: {
                user: {
                  id: 2,
                  name: 'Siswa Demo',
                  email: 'siswa@pssp.ac.id',
                  roles: 'siswa',
                  provinsi: 'Papua',
                  kabkota: 'Jayapura',
                  profile_photo: null,
                },
                permissions: {
                  home: ['list', 'view'],
                  index: ['list', 'view'],
                  account: ['list', 'view'],
                  info: ['list', 'view'],
                  masterdetail: ['list', 'view'],
                  siswa: ['list', 'view'],
                  beasiswa: ['list', 'view'],
                },
                csrfToken: 'token-uji',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }

        return new Response(JSON.stringify({ data: {} }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );

    render(
      <QueryClientProvider client={klien()}>
        <MemoryRouter>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Tunggu session termuat lewat item menu lain yang boleh diakses.
    await screen.findByText('Profil Beasiswa');
    expect(screen.queryByText('Dashboard')).not.toBeInTheDocument();
  });
});
