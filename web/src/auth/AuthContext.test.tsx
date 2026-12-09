import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './AuthContext';
import { getCsrfToken, setCsrfToken } from '../api/client';

/**
 * Token CSRF harus bertahan setelah halaman di-reload.
 *
 * Setelah reload, frontend hanya punya session cookie (bukan response login),
 * jadi token CSRF harus diambil ulang dari `/api/auth/me`. Tanpa itu, semua
 * mutasi(create/update/delete) gagal dengan 403.
 */

/** Body respons `/api/auth/me` yang sudah login. */
const BODY_ME = {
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
    permissions: { siswa: ['list', 'view'] },
    csrfToken: 'token-dari-server',
  },
};

describe('Token CSRF setelah refresh sesi', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setCsrfToken(null);
  });

  it('token CSRF dimuat ulang dari /api/auth/me', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();

        if (url.includes('/api/auth/me')) {
          return new Response(JSON.stringify(BODY_ME), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        return new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }),
    );

    render(
      <MemoryRouter>
        <AuthProvider>
          <div>siap</div>
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(getCsrfToken()).toBe('token-dari-server');
    });
  });

  it('token CSRF dibersihkan saat sesi hilang', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    render(
      <MemoryRouter>
        <AuthProvider>
          <div>siap</div>
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(getCsrfToken()).toBeNull();
    });
  });
});
