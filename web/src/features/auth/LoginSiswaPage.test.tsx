import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LoginSiswaPage } from './LoginSiswaPage';
import { ApiError } from '../../api/client';

/**
 * Kontrak LoginSiswaPage: jalur login siswa terpisah dari login petugas.
 */

const loginMock = vi.fn(async () => {});
const navigateMock = vi.fn();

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

vi.mock('react-router-dom', async (importOriginal) => {
  const asli = await importOriginal<typeof import('react-router-dom')>();
  return { ...asli, useNavigate: () => navigateMock };
});

describe('LoginSiswaPage', () => {
  it('mengirim mode siswa dan membuka portal saat login berhasil', async () => {
    render(
      <MemoryRouter>
        <LoginSiswaPage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByLabelText('Email Terdaftar'), 'siswa@pssp.test');
    await userEvent.type(screen.getByLabelText('Password'), 'Siswa123!');
    await userEvent.click(screen.getByRole('button', { name: /^Login/ }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith('siswa@pssp.test', 'Siswa123!', { mode: 'siswa' });
    });
    expect(navigateMock).toHaveBeenCalledWith('/portal', { replace: true });
  });

  it('menampilkan pesan galat dari server saat login ditolak', async () => {
    loginMock.mockRejectedValueOnce(new ApiError(401, 'INVALID_CREDENTIALS', 'Kredensial salah'));

    render(
      <MemoryRouter>
        <LoginSiswaPage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByLabelText('Email Terdaftar'), 'siswa@pssp.test');
    await userEvent.type(screen.getByLabelText('Password'), 'salah');
    await userEvent.click(screen.getByRole('button', { name: /^Login/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Kredensial salah');
    expect(navigateMock).not.toHaveBeenCalled();
  });
});
