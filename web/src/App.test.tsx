import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ACCOUNT_NAV, NAV_ITEMS, NAV_TOP_RIGHT, type NavItem } from '@pssp/shared';
import { App } from './App';
import { RUTE, ruteBeasiswaDetail } from './lib/rute';

/**
 * Kontrak routing aplikasi.
 *
 * Fokus: TIDAK boleh ada path yang menghasilkan halaman kosong. Legacy
 * `passwordmanager` bisa diakses sebelum maupun sesudah login; web baru
 * harus selalu merender sesuatu.
 */

/** State auth yang dikontrol tiap test. */
const authState = {
  user: null as { id: number; name: string } | null,
  loading: false,
};

/** Mock AuthContext — `App` hanya butuh `user` & `loading`. */
vi.mock('./auth/AuthContext', () => ({
  useAuth: () => ({
    user: authState.user,
    permissions: {},
    loading: authState.loading,
    login: async () => {},
    logout: async () => {},
    refresh: async () => {},
    can: () => false,
  }),
  useAuthOptional: () => undefined,
}));

describe('App routing', () => {
  it('merender halaman login untuk path tak dikenal saat belum login', () => {
    authState.user = null;
    authState.loading = false;

    render(
      <MemoryRouter initialEntries={['/halaman-yang-tidak-ada']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 4, name: /user login/i })).toBeInTheDocument();
  });

  it('merender halaman reset password untuk path /passwordmanager saat belum login', () => {
    authState.user = null;
    authState.loading = false;

    render(
      <MemoryRouter initialEntries={['/passwordmanager']}>
        <App />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { level: 3, name: /password reset/i }),
    ).toBeInTheDocument();
  });

  it('tidak menghasilkan halaman kosong untuk path tak dikenal setelah login', () => {
    authState.user = { id: 1, name: 'Admin PSSP' };
    authState.loading = false;

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/halaman-yang-tidak-ada']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Halaman kosong berarti tidak ada elemen yang ter-render sama sekali.
    expect(container.textContent?.trim()).not.toBe('');
  });

  it('tidak menghasilkan halaman kosong untuk /passwordmanager setelah login', () => {
    authState.user = { id: 1, name: 'Admin PSSP' };
    authState.loading = false;

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/passwordmanager']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(container.textContent?.trim()).not.toBe('');
  });

  it('menampilkan halaman reset password, bukan dashboard, saat sudah login (F7)', () => {
    authState.user = { id: 1, name: 'Admin PSSP' };
    authState.loading = false;

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/passwordmanager']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Legacy `passwordmanager` tetap bisa dibuka setelah login — jangan
    // redirect ke dashboard (deviasi D10 yang ditutup di R8).
    expect(
      screen.getByRole('heading', { level: 3, name: /password reset/i }),
    ).toBeInTheDocument();
  });

  it('merender halaman set password baru dari query token', () => {
    authState.user = null;
    authState.loading = false;

    render(
      <MemoryRouter initialEntries={['/passwordmanager/updatepassword?key=TOK']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByPlaceholderText('Your New Password')).toBeInTheDocument();
  });

  it('membuka halaman Jurusan lewat path /jurusan (tautan dari profil kampus)', () => {
    authState.user = { id: 1, name: 'Admin PSSP' };
    authState.loading = false;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/jurusan']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /Jurusan, tanpa berpindah halaman/i }),
    ).toBeInTheDocument();
  });

  it('membuka halaman Profil Universitas lewat path /profil-universitas (tautan dari jurusan)', () => {
    authState.user = { id: 1, name: 'Admin PSSP' };
    authState.loading = false;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/profil-universitas']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /Kampus tujuan beasiswa/i }),
    ).toBeInTheDocument();
  });

  it('membuka halaman Lengkapi Profil siswa lewat path /portal/profil', () => {
    authState.user = { id: 1, name: 'Gloria G A Rumbino' };
    authState.loading = false;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/portal/profil']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /Lengkapi profil/i }),
    ).toBeInTheDocument();
  });

  /**
   * Setiap path yang dipakai menu (sidebar, menu akun, navbar kanan) harus
   * mendarat di halamannya sendiri, bukan dipantulkan ke beranda. Catch-all
   * `path="*"` mengganti URL, jadi URL sesudah render adalah bukti bahwa
   * rutenya benar-benar terdaftar. Daftar ini dibaca dari definisi menu yang
   * sama dengan yang dirender `AppShell`, jadi menambah menu tanpa rute
   * langsung menggagalkan tes.
   */
  function pathMenu(items: NavItem[]): string[] {
    return items.flatMap((item) => [
      `/${item.path}`,
      ...(item.children ?? []).map((anak) => `/${anak.path}`),
    ]);
  }

  const DAFTAR_RUTE: string[] = [
    ...new Set([
      ...pathMenu([...NAV_ITEMS, ...ACCOUNT_NAV, ...NAV_TOP_RIGHT]),
      // Rute yang bukan item menu: detail peserta dan alur portal siswa.
      RUTE.siswa,
      RUTE.portal,
      RUTE.portalProfil,
      ruteBeasiswaDetail(151),
    ]),
  ];

  it.each(DAFTAR_RUTE)('rute %s memuat halamannya sendiri', (path) => {
    authState.user = { id: 1, name: 'Admin PSSP' };
    authState.loading = false;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    let lokasiAkhir = '';
    function PengintaiLokasi() {
      lokasiAkhir = useLocation().pathname;
      return null;
    }

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[path]}>
          <App />
          <PengintaiLokasi />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(lokasiAkhir).toBe(path);
    expect(screen.getAllByRole('heading').length).toBeGreaterThan(0);
    expect(container.textContent?.trim().length ?? 0).toBeGreaterThan(40);
  });
});
