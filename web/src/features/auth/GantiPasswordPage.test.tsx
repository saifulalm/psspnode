import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { GantiPasswordPage } from './GantiPasswordPage';
import { ApiError } from '../../api/client';

/**
 * Kontrak GantiPasswordPage: jalan keluar untuk akun yang dibuat otomatis
 * dengan kata sandi awal. Server yang menegakkan, halaman ini cuma
 * membantu memberi jalan keluar yang rapi.
 */

const { postMock, refreshMock, navigateMock } = vi.hoisted(() => ({
  postMock: vi.fn(async () => {}),
  refreshMock: vi.fn(async () => {}),
  navigateMock: vi.fn(),
}));

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    user: { name: 'Siswa', email: 'siswa@pssp.test', roles: 'siswa' },
    permissions: {},
    loading: false,
    login: async () => {},
    logout: async () => {},
    refresh: refreshMock,
    can: () => false,
  }),
}));

vi.mock('../../api/client', async (importOriginal) => {
  const asli = await importOriginal<typeof import('../../api/client')>();
  return { ...asli, apiPost: postMock };
});

vi.mock('react-router-dom', async (importOriginal) => {
  const asli = await importOriginal<typeof import('react-router-dom')>();
  return { ...asli, useNavigate: () => navigateMock };
});

describe('GantiPasswordPage', () => {
  it('menolak submit bila konfirmasi tidak sama', async () => {
    render(
      <MemoryRouter>
        <GantiPasswordPage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByLabelText(/Kata Sandi Saat Ini/, { selector: 'input' }), 'Pssp123');
    await userEvent.type(screen.getByLabelText(/^Kata Sandi Baru/, { selector: 'input' }), 'SiswaBaru123!');
    await userEvent.type(screen.getByLabelText(/Ulangi Kata Sandi Baru/, { selector: 'input' }), 'beda');
    await userEvent.click(screen.getByRole('button', { name: /Simpan/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Konfirmasi kata sandi tidak sama');
    expect(postMock).not.toHaveBeenCalled();
  });

  it('mengirim kata sandi lama, baru, dan konfirmasi ke server', async () => {
    render(
      <MemoryRouter>
        <GantiPasswordPage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByLabelText(/Kata Sandi Saat Ini/, { selector: 'input' }), 'Pssp123');
    await userEvent.type(screen.getByLabelText(/^Kata Sandi Baru/, { selector: 'input' }), 'SiswaBaru123!');
    await userEvent.type(screen.getByLabelText(/Ulangi Kata Sandi Baru/, { selector: 'input' }), 'SiswaBaru123!');
    await userEvent.click(screen.getByRole('button', { name: /Simpan/i }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith('/api/password/ganti', {
        password_lama: 'Pssp123',
        password: 'SiswaBaru123!',
        cpassword: 'SiswaBaru123!',
      });
    });

    // Sesi dimuat ulang lalu pengguna masuk ke beranda.
    await waitFor(() => {
      expect(refreshMock).toHaveBeenCalled();
    });
    expect(navigateMock).toHaveBeenCalledWith('/', { replace: true });
  });

  it('menampilkan pesan galat dari server saat kata sandi lama salah', async () => {
    postMock.mockRejectedValueOnce(
      new ApiError(401, 'PASSWORD_LAMA_SALAH', 'Kata sandi lama salah'),
    );

    render(
      <MemoryRouter>
        <GantiPasswordPage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByLabelText(/Kata Sandi Saat Ini/, { selector: 'input' }), 'salah');
    await userEvent.type(screen.getByLabelText(/^Kata Sandi Baru/, { selector: 'input' }), 'SiswaBaru123!');
    await userEvent.type(screen.getByLabelText(/Ulangi Kata Sandi Baru/, { selector: 'input' }), 'SiswaBaru123!');
    await userEvent.click(screen.getByRole('button', { name: /Simpan/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Kata sandi lama salah');
    expect(navigateMock).not.toHaveBeenCalled();
  });
});
