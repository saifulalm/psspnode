import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { PasswordResetRequestPage } from './PasswordResetRequestPage';

/**
 * Kontrak halaman permintaan reset password.
 *
 * Replika `app/views/partials/passwordmanager/index.php`:
 * - judul "Password Reset" (`h3`),
 * - sub-judul kecil abu-abu,
 * - input email + tombol "Send" (ikon `email`) dalam `.col-md-8`,
 * - info bawah berwarna `text-info`.
 *
 * Plus alur fungsional: submit ke API, tampilan pesan legacy saat email
 * tidak terdaftar, dan tampilan "link terkirim" saat berhasil.
 */
describe('PasswordResetRequestPage', () => {
  /** intercepted fetch — mengembalikan respons API yang diminta test. */
  function stubFetch(respons: { status?: number; body?: unknown } = {}) {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify(
          respons.body ?? {
            data: {
              sent: true,
              email: 'admin@pssp.ac.id',
              resetUrl: 'http://localhost:5173/passwordmanager/updatepassword?key=TOK',
              expiresAt: '2026-11-20T00:00:00.000Z',
            },
          },
        ),
        {
          status: respons.status ?? 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('menampilkan judul dan sub-judul legacy', () => {
    stubFetch();
    render(
      <MemoryRouter>
        <PasswordResetRequestPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 3, name: /password reset/i })).toBeInTheDocument();
    expect(
      screen.getByText(/Harap berikan alamat email valid/i),
    ).toBeInTheDocument();
  });

  it('input email memakai gaya form-control legacy', () => {
    stubFetch();
    render(
      <MemoryRouter>
        <PasswordResetRequestPage />
      </MemoryRouter>,
    );

    const input = screen.getByPlaceholderText('Enter Your Email Address');
    expect(input.tagName).toBe('INPUT');
    expect(input).toHaveAttribute('type', 'email');
    expect(input).toBeRequired();
    expect(input).toHaveStyle({
      height: '38px',
      borderRadius: '4px',
      padding: '6px 12px',
      fontSize: '16px',
    });
    const gaya = getComputedStyle(input);
    expect(gaya.borderTopWidth).toBe('1px');
    expect(gaya.borderTopColor).toBe('rgb(206, 212, 218)');
  });

  it('tombol Send memakai gaya btn-success legacy', () => {
    stubFetch();
    render(
      <MemoryRouter>
        <PasswordResetRequestPage />
      </MemoryRouter>,
    );

    const tombol = screen.getByRole('button', { name: /send/i });
    expect(tombol).toHaveStyle({
      minHeight: '40px',
      fontSize: '16px',
      padding: '6px 12px',
      borderRadius: '4px',
    });
    expect(tombol.querySelector('.material-icons')?.textContent).toBe('email');
  });

  it('info bawah berwarna legacy text-info', () => {
    stubFetch();
    render(
      <MemoryRouter>
        <PasswordResetRequestPage />
      </MemoryRouter>,
    );

    const info = screen.getByTestId('pm-info');
    expect(info).toHaveStyle({ color: 'rgb(3, 60, 115)', fontSize: '16px' });
  });

  it('mengirim email ke endpoint request-reset', async () => {
    const fetchMock = stubFetch();
    render(
      <MemoryRouter>
        <PasswordResetRequestPage />
      </MemoryRouter>,
    );

    await userEvent.type(
      screen.getByPlaceholderText('Enter Your Email Address'),
      'admin@pssp.ac.id',
    );
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/password/request-reset',
        expect.objectContaining({ method: 'POST' }),
      );
    });
    const [, opsi] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(opsi.body))).toEqual({ email: 'admin@pssp.ac.id' });
  });

  it('menampilkan pesan link terkirim setelah berhasil', async () => {
    stubFetch();
    render(
      <MemoryRouter>
        <PasswordResetRequestPage />
      </MemoryRouter>,
    );

    await userEvent.type(
      screen.getByPlaceholderText('Enter Your Email Address'),
      'admin@pssp.ac.id',
    );
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    expect(
      await screen.findByText(/Pesan telah dikirim ke email Anda/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Klik disini untuk Login/i }),
    ).toHaveAttribute('href', '/login');
  });

  it('menampilkan pesan legacy saat email tidak terdaftar', async () => {
    stubFetch({
      status: 404,
      body: {
        error: {
          code: 'EMAIL_NOT_REGISTERED',
          message: 'The email address is not registered on the system',
        },
      },
    });
    render(
      <MemoryRouter>
        <PasswordResetRequestPage />
      </MemoryRouter>,
    );

    await userEvent.type(
      screen.getByPlaceholderText('Enter Your Email Address'),
      'tidak@ada.co',
    );
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    expect(
      await screen.findByText(
        'The email address is not registered on the system',
      ),
    ).toBeInTheDocument();
  });

  /**
   * Sistem belum mengirim email (mode "link"). UI harus jujur soal itu —
   * kalau tidak, user menunggu email yang tak akan pernah datang.
   */
  it('menandakan bahwa tautan diambil administrator dari App Logs', async () => {
    stubFetch();
    render(
      <MemoryRouter>
        <PasswordResetRequestPage />
      </MemoryRouter>,
    );

    await userEvent.type(
      screen.getByPlaceholderText('Enter Your Email Address'),
      'admin@pssp.ac.id',
    );
    await userEvent.click(screen.getByRole('button', { name: /send/i }));

    const catatan = await screen.findByTestId('pm-operator-note');
    expect(catatan).toHaveTextContent(/App Logs/i);
    expect(catatan).toHaveTextContent(/belum mengirim email/i);
  });
});
