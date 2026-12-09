import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { PasswordResetUpdatePage } from './PasswordResetUpdatePage';

/**
 * Kontrak halaman penetapan kata sandi baru.
 *
 * Replika `app/views/partials/passwordmanager/password_reset_form.php`:
 * - judul "Password Reset" + `<hr>`,
 * - dua input password ("Your New Password" / "Confirm Password"),
 * - tombol "Ganti Password".
 *
 * Plus alur: token diambil dari query string, submit ke API, tampilan
 * pesan legacy saat konfirmasi tidak cocok, dan kartu "berhasil diubah".
 */
describe('PasswordResetUpdatePage', () => {
  /** intercepted fetch. */
  function stubFetch(respons: { status?: number; body?: unknown } = {}) {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify(respons.body ?? { data: { success: true } }),
        {
          status: respons.status ?? 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('menampilkan judul, pemisah, dan dua input password', () => {
    stubFetch();
    render(
      <MemoryRouter initialEntries={['/passwordmanager/updatepassword?key=TOK']}>
        <PasswordResetUpdatePage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 3, name: /password reset/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Your New Password')).toHaveAttribute(
      'type',
      'password',
    );
    expect(screen.getByPlaceholderText('Confirm Password')).toHaveAttribute(
      'type',
      'password',
    );
    expect(screen.getByRole('button', { name: /ganti password/i })).toBeInTheDocument();
  });

  it('mengirim key dari query string ke endpoint reset', async () => {
    const fetchMock = stubFetch();
    render(
      <MemoryRouter initialEntries={['/passwordmanager/updatepassword?key=TOK123']}>
        <PasswordResetUpdatePage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByPlaceholderText('Your New Password'), 'PasswordBaru123!');
    await userEvent.type(screen.getByPlaceholderText('Confirm Password'), 'PasswordBaru123!');
    await userEvent.click(screen.getByRole('button', { name: /ganti password/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/password/reset',
        expect.objectContaining({ method: 'POST' }),
      );
    });
    const [, opsi] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(opsi.body))).toEqual({
      key: 'TOK123',
      password: 'PasswordBaru123!',
      cpassword: 'PasswordBaru123!',
    });
  });

  it('menampilkan pesan legacy saat konfirmasi tidak konsisten', async () => {
    stubFetch({
      status: 400,
      body: {
        error: {
          code: 'BAD_REQUEST',
          message: 'Your password confirmation is not consistent',
        },
      },
    });
    render(
      <MemoryRouter initialEntries={['/passwordmanager/updatepassword?key=TOK']}>
        <PasswordResetUpdatePage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByPlaceholderText('Your New Password'), 'PasswordBaru123!');
    await userEvent.type(screen.getByPlaceholderText('Confirm Password'), 'PasswordLain123!');
    await userEvent.click(screen.getByRole('button', { name: /ganti password/i }));

    expect(
      await screen.findByText('Your password confirmation is not consistent'),
    ).toBeInTheDocument();
  });

  it('menampilkan kartu berhasil setelah reset sukses', async () => {
    stubFetch();
    render(
      <MemoryRouter initialEntries={['/passwordmanager/updatepassword?key=TOK']}>
        <PasswordResetUpdatePage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByPlaceholderText('Your New Password'), 'PasswordBaru123!');
    await userEvent.type(screen.getByPlaceholderText('Confirm Password'), 'PasswordBaru123!');
    await userEvent.click(screen.getByRole('button', { name: /ganti password/i }));

    expect(
      await screen.findByText(/Kata sandi Anda telah berhasil diubah/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Klik disini untuk login/i }),
    ).toHaveAttribute('href', '/login');
  });

  it('menampilkan pesan token tidak valid bila key kosong', () => {
    stubFetch();
    render(
      <MemoryRouter initialEntries={['/passwordmanager/updatepassword']}>
        <PasswordResetUpdatePage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Invalid Password Reset Key/i)).toBeInTheDocument();
  });

  /**
   * Zod mengembalikan 422 dengan peta `fields` per-field. Tanpa itu, user
   * hanya melihat "Data yang dikirim tidak valid" tanpa tahu password-nya
   * terlalu pendek.
   */
  it('menampilkan pesan validasi per-field di bawah input', async () => {
    stubFetch({
      status: 422,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Data yang dikirim tidak valid',
          fields: { password: 'Kata sandi minimal 8 karakter' },
        },
      },
    });
    render(
      <MemoryRouter initialEntries={['/passwordmanager/updatepassword?key=TOK']}>
        <PasswordResetUpdatePage />
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByPlaceholderText('Your New Password'), 'pendek');
    await userEvent.type(screen.getByPlaceholderText('Confirm Password'), 'pendek');
    await userEvent.click(screen.getByRole('button', { name: /ganti password/i }));

    expect(await screen.findByTestId('pm-error-password')).toHaveTextContent(
      'Kata sandi minimal 8 karakter',
    );
  });
});
