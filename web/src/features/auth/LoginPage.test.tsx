import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from './LoginPage';
import { ApiError } from '../../api/client';

/**
 * Kontrak LoginPage legacy (`app/views/partials/index/index.php`):
 * - judul "User Login" dengan ikon lock_open,
 * - input username/email & password,
 * - tautan "Reset Password?",
 * - tombol "Login".
 *
 * Plus paritas fungsional: kredensial dikirim ke API dan pesan galat dari
 * server ditampilkan apa adanya.
 */

/** Fungsi login yang dipanggil mock AuthContext. */
const loginMock = vi.fn(async () => {});

/** Mock AuthContext — login halaman hanya butuh fungsi `login`. */
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    permissions: {},
    loading: false,
    login: loginMock,
    logout: async () => {},
    refresh: async () => {},
    can: () => false,
  }),
}));

describe('LoginPage', () => {
  it('merender navbar legacy di halaman login', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('login-navbar')).toBeInTheDocument();
  });

  it('kartu login selebar 950px di dalam container 1140px', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    const card = screen.getByTestId('login-card');
    expect(card).toHaveStyle({
      width: '83.3333%',
      maxWidth: '1140px',
      borderRadius: '10px',
      boxShadow: '0 0 30px rgba(0,0,0,0.3)',
      marginTop: '70px',
    });
    expect(card).toHaveStyle({ backgroundColor: 'rgb(233, 236, 239)' });
  });

  it('kolom kiri memuat grafis PSSP_HomeLogo', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    const graphic = screen.getByTestId('login-graphic');
    const img = graphic.querySelector('img');
    expect(img).toHaveAttribute('src', '/images/PSSP_HomeLogo.jpeg');
    expect(img).toHaveStyle({ objectFit: 'contain' });
  });

  it('input memakai gaya form-control legacy', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    const input = screen.getByPlaceholderText(/username or email/i);
    expect(input.tagName).toBe('INPUT');
    expect(input).toHaveStyle({
      height: '38px',
      borderRadius: '4px 0 0 4px',
      padding: '6px 12px',
      fontSize: '16px',
    });
    // Border `#ced4da`; sisi kanan menyatu dengan ikon input-group-text.
    const gaya = getComputedStyle(input);
    expect(gaya.borderTopWidth).toBe('1px');
    expect(gaya.borderTopStyle).toBe('solid');
    expect(gaya.borderTopColor).toBe('rgb(206, 212, 218)');
    expect(gaya.borderRightWidth).toBe('0px');
  });

  it('ikon input berupa input-group-text abu-abu 50px', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    const ikon = screen.getAllByTestId('login-input-icon')[0];
    expect(ikon).toHaveStyle({
      width: '50px',
      backgroundColor: 'rgb(233, 236, 239)',
      border: '1px solid rgb(206, 212, 218)',
      borderRadius: '0 4px 4px 0',
    });
  });

  it('tombol login berukuran btn-md legacy', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    const tombol = screen.getByRole('button', { name: /login/i });
    expect(tombol).toHaveStyle({
      minHeight: '40px',
      fontSize: '16px',
      padding: '6px 12px',
      borderRadius: '4px',
    });
  });

  it('tautan Reset Password menuju /passwordmanager', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    const tautan = screen.getByRole('link', { name: /reset password/i });
    expect(tautan).toHaveAttribute('href', '/passwordmanager');
    expect(tautan).toHaveStyle({ color: 'rgb(199, 28, 34)' });
  });

  it('footer legacy berukuran 12.8px warna Cerulean', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    const footer = screen.getByTestId('login-footer');
    expect(footer).toHaveStyle({
      fontSize: '12.8px',
      color: 'rgb(47, 164, 231)',
      padding: '16px',
    });
  });

  it('menampilkan judul User Login', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 4, name: /user login/i })).toBeInTheDocument();
  });

  it('menampilkan input username dan password', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    expect(screen.getByPlaceholderText(/username or email/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/password/i)).toBeInTheDocument();
  });

  it('menampilkan tautan Reset Password dan tombol Login', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/reset password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /login/i })).toBeInTheDocument();
  });

  it('menampilkan pesan galat bila kredensial kosong', async () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('button', { name: /login/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('mengirim kredensial ke endpoint login dan menyimpan state user', async () => {
    loginMock.mockClear();
    loginMock.mockResolvedValue(undefined);

    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ data: { user: { id: 1 }, permissions: {} } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByPlaceholderText(/username or email/i), 'admin@pssp.ac.id');
    await userEvent.type(screen.getByPlaceholderText(/password/i), 'rahasia123');
    await userEvent.click(screen.getByRole('button', { name: /login/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith('admin@pssp.ac.id', 'rahasia123');
    });
  });

  it('menampilkan pesan error dari API ketika kredensial salah', async () => {
    loginMock.mockReset();
    loginMock.mockRejectedValue(new ApiError(401, 'INVALID_CREDENTIALS', 'Username atau password salah'));

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByPlaceholderText(/username or email/i), 'salah@pssp.ac.id');
    await userEvent.type(screen.getByPlaceholderText(/password/i), 'salah');
    await userEvent.click(screen.getByRole('button', { name: /login/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/username atau password salah/i);
    });
  });
});
