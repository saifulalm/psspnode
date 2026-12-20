import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Action, CurrentUser } from '@pssp/shared';
import { apiGet, apiPost, setCsrfToken } from '../api/client';

/**
 * Konteks autentikasi sisi klien.
 *
 * Sumber kebenaran permission adalah server (`/api/auth/me` dan
 * `/api/permissions/me`) — bukan hardcode di frontend. Menyembunyikan tombol
 * di UI hanyalah kenyamanan; penjaga sesungguhnya ada di server.
 */

/** Nilai yang dimiliki AuthContext. */
export interface AuthContextValue {
  user: CurrentUser | null;
  permissions: Record<string, Action[]>;
  /** True ketika proses pemuatan sesi awal masih berjalan. */
  loading: boolean;
  login: (email: string, password: string, opsi?: { mode: 'siswa' }) => Promise<void>;
  logout: () => Promise<void>;
  /** Muat ulang sesi & permission dari server. */
  refresh: () => Promise<void>;
  /** Cek apakah role boleh melakukan aksi tertentu pada halaman. */
  can: (page: string, action?: Action) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Props provider. */
interface AuthProviderProps {
  children: ReactNode;
}

/**
 * Provider autentikasi.
 *
 * Saat mount, frontend mencoba memuat sesi yang sedang berjalan supaya
 * refresh halaman tidak memaksa login ulang.
 */
export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [permissions, setPermissions] = useState<Record<string, Action[]>>({});
  const [loading, setLoading] = useState(true);

  /** Muat sesi + permission dari server. */
  const refresh = useCallback(async () => {
    try {
      const response = await apiGet<{
        user: CurrentUser;
        permissions: Record<string, Action[]>;
        csrfToken: string | null;
      }>('/api/auth/me');

      // Token CSRF ikut dimuat ulang dari server — tanpa ini, refresh
      // halaman membuat semua mutasi gagal dengan 403.
      setCsrfToken(response.data.csrfToken ?? null);
      setUser(response.data.user);
      setPermissions(response.data.permissions ?? {});
    } catch {
      // Belum login / sesi kedaluwarsa — state dikosongkan.
      setCsrfToken(null);
      setUser(null);
      setPermissions({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Login: kirim kredensial, simpan user + permission + token CSRF. */
  const login = useCallback(async (email: string, password: string, opsi?: { mode: 'siswa' }) => {
    const endpoint = opsi?.mode === 'siswa' ? '/api/auth/login/siswa' : '/api/auth/login';
    const response = await apiPost<{
      user: CurrentUser;
      permissions: Record<string, Action[]>;
      csrfToken: string;
    }>(endpoint, { username: email, password });

    setCsrfToken(response.data.csrfToken ?? null);
    setUser(response.data.user);
    setPermissions(response.data.permissions ?? {});
  }, []);

  /** Logout: hapus session di server, bersihkan state lokal. */
  const logout = useCallback(async () => {
    try {
      await apiPost('/api/auth/logout');
    } finally {
      setCsrfToken(null);
      setUser(null);
      setPermissions({});
    }
  }, []);

  /** Cek hak akses role aktif. */
  const can = useCallback(
    (page: string, action: Action = 'list') => {
      const allowed = permissions[page];
      if (!allowed) return false;
      return allowed.includes(action);
    },
    [permissions],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, permissions, loading, login, logout, refresh, can }),
    [user, permissions, loading, login, logout, refresh, can],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Ambil nilai AuthContext.
 *
 * @throws Error bila dipakai di luar `AuthProvider`.
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus dipakai di dalam <AuthProvider>');
  }
  return context;
}

/**
 * Versi aman `useAuth` untuk komponen yang juga dirender di luar provider
 * (mis. test halaman): kembalikan `null` alih-alih melempar.
 */
export function useAuthOptional(): AuthContextValue | null {
  return useContext(AuthContext);
}
