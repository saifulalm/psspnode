import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UserListPage } from './UserListPage';

/**
 * AuthContext tiruan — administrator logged in, boleh ubah role.
 *
 * Tanpa mock ini `useAuthOptional()` mengembalikan null (tak ada
 * provider) sehingga `can('users','edit')` false dan seluruh dropdown
 * role terkunci — menguji kunci yang salah.
 */
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, name: 'Administrator PSSP', roles: 'administrator' },
    permissions: {},
    loading: false,
    login: async () => {},
    logout: async () => {},
    refresh: async () => {},
    can: () => true,
  }),
  useAuthOptional: () => ({
    user: { id: 1, name: 'Administrator PSSP', roles: 'administrator' },
    permissions: {},
    loading: false,
    login: async () => {},
    logout: async () => {},
    refresh: async () => {},
    can: () => true,
  }),
}));

/**
 * Kontrak halaman Manajemen User (R16).
 *
 * READ-ONLY: endpoint `GET /api/users/:id` & `PATCH /api/users/:id` belum
 * ada, jadi halaman ini menampilkan daftar + rincian — tanpa tombol
 * tambah/edit/hapus yang tak bisa berfungsi.
 */

/** Dua user contoh. */
const USERS = [
  {
    id: 386,
    name: 'Administrator PSSP',
    email: 'admin@pssp.ac.id',
    roles: 'administrator',
    provinsi: null,
    kabkota: null,
    account_status: 'active',
    email_status: 'verified',
    created_at: '2026-01-02T03:04:05.000Z',
  },
  {
    id: 387,
    name: 'Operator Provinsi Papua',
    email: 'provinsi@pssp.ac.id',
    roles: 'provinsi',
    provinsi: 'Papua',
    kabkota: 'Jayapura',
    account_status: 'active',
    email_status: 'unverified',
    created_at: '2026-02-03T04:05:06.000Z',
  },
];

/** Pasang mock fetch untuk `/api/users`. */
function pasangFetch(data: unknown[] = USERS, gagal = false) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (gagal) {
      return new Response(JSON.stringify({ error: { message: 'Gagal memuat pengguna' } }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/users')) {
      return new Response(JSON.stringify({ data }), {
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

/** Render halaman dengan QueryClient terisolasi. */
function renderHalaman() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <UserListPage />
    </QueryClientProvider>,
  );
}

describe('UserListPage', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('menampilkan daftar user dari API (F42)', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Administrator PSSP')).toBeInTheDocument();
    });

    expect(screen.getByText('admin@pssp.ac.id')).toBeInTheDocument();
    expect(screen.getByText('Operator Provinsi Papua')).toBeInTheDocument();
  });

  it('menampilkan role & wilayah (F42)', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Operator Provinsi Papua')).toBeInTheDocument();
    });

    expect(screen.getByText('Papua')).toBeInTheDocument();
    expect(screen.getByText('Jayapura')).toBeInTheDocument();
    // Role diterjemahkan ke Bahasa Indonesia (F45). Label role muncul di
    // chip DAN di dropdown — pakai pencarian jamak.
    expect(screen.getAllByText('Administrator').length).toBeGreaterThan(0);
    // "Provinsi" muncul 2× (role & kolom wilayah) — pakai getAllByText.
    expect(screen.getAllByText('Provinsi').length).toBeGreaterThan(0);
  });

  it('status akun ditampilkan sebagai chip (F42)', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Administrator PSSP')).toBeInTheDocument();
    });

    // `active` → "Aktif" (F45).
    expect(screen.getAllByText('Aktif').length).toBeGreaterThan(0);
  });

  it('rincian user terbuka saat baris diklik (F42)', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Operator Provinsi Papua')).toBeInTheDocument();
    });

    // `DataTable` tak punya `onRowClick` — baris dibuka lewat tombol
    // aksi "Lihat" (pola yang sama dipakai halaman lain).
    await userEvent.click(
      screen.getByRole('button', { name: /Lihat rincian akun Operator Provinsi Papua/i }),
    );

    await waitFor(() => {
      expect(screen.getByText('Status Akun')).toBeInTheDocument();
    });

    expect(screen.getByText('Status Email')).toBeInTheDocument();
    // `unverified` → "Belum Terverifikasi" (F45).
    expect(screen.getByText('Belum Terverifikasi')).toBeInTheDocument();
  });

  it('empty state tampil saat tak ada user (F42)', async () => {
    pasangFetch([]);
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Belum ada pengguna')).toBeInTheDocument();
    });
  });

  it('galat ditampilkan tanpa crash (F42)', async () => {
    pasangFetch([], true);
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });

  it('tak ada tombol mutasi yang belum berfungsi (F42)', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Administrator PSSP')).toBeInTheDocument();
    });

    // R16 read-only: endpoint mutasi belum ada, jadi tak boleh ada tombol
    // Tambah/Edit/Hapus yang menggantung.
    expect(screen.queryByRole('button', { name: /Tambah/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Edit$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hapus/i })).not.toBeInTheDocument();
  });
  it('kontrol paginasi tersembunyi saat data satu halaman (F44)', async () => {
    // `DataTable` selalu merender `LegacyPagination`. Dengan `total` =
    // jumlah baris & `limit` = jumlah baris, kontrolnya tak pernah
    // terlihat. Tapi kalau `limit` < total, kontrol "Limit" muncul
    // PADAHAL tak berfungsi (onLimitChange kosong) — UI menipu.
    const banyak = Array.from({ length: 120 }, (_, i) => ({
      id: i + 1,
      name: `User ${i + 1}`,
      email: `user${i + 1}@pssp.ac.id`,
      roles: 'administrator',
      provinsi: null,
      kabkota: null,
      account_status: 'active',
      email_status: 'verified',
      created_at: null,
    }));

    pasangFetch(banyak);
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('User 1')).toBeInTheDocument();
    });

    // Kontrol "Limit" tak boleh tampil karena tak berfungsi.
    expect(screen.queryByText(/Limit/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /limit/i })).not.toBeInTheDocument();
  });
  it('kontrol paginasi tak muncul walau data banyak (F44)', async () => {
    // `DataTable` selalu merender `LegacyPagination`, tapi kontrol
    // "Limit"/halaman hanya tampil bila `numofpages > 1`. Karena
    // `limit` diset ke jumlah baris, `numofpages` selalu 1 → kontrol
    // tak pernah tampil. Jadi tak ada kontrol MATI yang menyesatkan user.
    const banyak = Array.from({ length: 120 }, (_, i) => ({
      id: i + 1,
      name: `User ${i + 1}`,
      email: `user${i + 1}@pssp.ac.id`,
      roles: 'administrator',
      provinsi: null,
      kabkota: null,
      account_status: 'active',
      email_status: 'verified',
      created_at: null,
    }));

    pasangFetch(banyak);
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('User 1')).toBeInTheDocument();
    });

    // 120 baris, limit 120 → 1 halaman → tak ada kontrol paginasi.
    expect(screen.queryByText(/^Limit$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Page\s*:/i)).not.toBeInTheDocument();
  });
  it('status akun punya warna yang bisa dibedakan (F45)', async () => {
    // `ModernStatusChip` paletnya hanya berisi label Bahasa Indonesia
    // ('Aktif', 'Tidak Aktif'). Nilai enum DB `active`/`inactive`/
    // `administrator` jatuh ke warna NETRAL — jadi status akun tak bisa
    // dibedakan sekilas.
    pasangFetch();
    const { container } = renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Administrator PSSP')).toBeInTheDocument();
    });

    const chip = container.querySelector('[data-testid="modern-status-chip"]');
    const gaya = chip ? getComputedStyle(chip) : null;

    // Warna netral = teks muted abu. Status aktif harus hijau (success).
    expect(gaya?.color).not.toBe('rgb(15, 23, 42)'); // teks default
    expect(gaya?.color).toMatch(/rgb/);
  });

  it('label status akun diterjemahkan ke Bahasa Indonesia (F45)', async () => {
    // Nilai DB `active` tak boleh tampil mentah ke user — tapi HARUS
    // tetap bisa dibedakan dari `inactive`.
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Administrator PSSP')).toBeInTheDocument();
    });

    expect(screen.getAllByText('Aktif').length).toBeGreaterThan(0);
    expect(screen.queryByText('active')).not.toBeInTheDocument();
  });

  it('akun siswa terkunci: dropdown role dinonaktifkan', async () => {
    // Semua mahasiswa memakai satu role `siswa`. Akun yang tertaut ke
    // baris peserta tak boleh dipindah ke role petugas — server menolak
    // dengan `ROLE_SISWA_LOCKED`, dan UI juga mengunci dropdownnya.
    pasangFetch([
      {
        id: 501,
        name: 'Joko Susilo',
        email: 'joko.susilo@pssp.ac.id',
        roles: 'siswa',
        provinsi: 'Papua',
        kabkota: 'Jayapura',
        account_status: 'active',
        email_status: 'verified',
        created_at: null,
        siswa: { id: 77, nama: 'Joko Susilo' },
      },
    ]);
    renderHalaman();

    await waitFor(() => {
      // Nama muncul di kolom akun DAN di kolom data peserta.
      expect(screen.getAllByText('Joko Susilo').length).toBeGreaterThan(0);
    });

    const dropdown = screen.getByRole('combobox', { name: /Role untuk Joko Susilo/i });
    expect(dropdown).toBeDisabled();
    // Pesan alasannya tampil di rincian akun.
    await userEvent.click(
      screen.getByRole('button', { name: /Lihat rincian akun Joko Susilo/i }),
    );
    expect(await screen.findByText(/role terkunci/i)).toBeInTheDocument();
  });

  it('akun petugas boleh memilih role lain', async () => {
    pasangFetch([
      {
        id: 502,
        name: 'Operator Provinsi Papua',
        email: 'provinsi@pssp.ac.id',
        roles: 'provinsi',
        provinsi: 'Papua',
        kabkota: 'Jayapura',
        account_status: 'active',
        email_status: 'verified',
        created_at: null,
        siswa: null,
      },
    ]);
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Operator Provinsi Papua')).toBeInTheDocument();
    });

    const dropdown = screen.getByRole('combobox', {
      name: /Role untuk Operator Provinsi Papua/i,
    });
    expect(dropdown).not.toBeDisabled();
  });
});
