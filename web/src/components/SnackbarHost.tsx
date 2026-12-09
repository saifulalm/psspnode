import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Alert, Snackbar } from '@mui/material';

/**
 * Host notifikasi (snackbar) global.
 *
 * Sengaja dipisah supaya setiap halaman tidak perlu managing state toast
 * sendiri; cukup panggil `useSnackbar().show(...)`.
 */

/** Level notifikasi. */
export type SnackbarSeverity = 'success' | 'error' | 'info' | 'warning';

/** Nilai yang dimiliki context notifikasi. */
export interface SnackbarContextValue {
  /** Tampilkan notifikasi. */
  show: (message: string, severity?: SnackbarSeverity) => void;
}

const SnackbarContext = createContext<SnackbarContextValue | null>(null);

/** Props provider. */
interface SnackbarProviderProps {
  children: ReactNode;
}

/**
 * Provider notifikasi.
 *
 * Menyimpan satu notifikasi aktif pada satu waktu; notifikasi baru
 * menggantikan yang lama.
 */
export function SnackbarProvider({ children }: SnackbarProviderProps) {
  const [notif, setNotif] = useState<{ message: string; severity: SnackbarSeverity } | null>(null);

  const show = useCallback((message: string, severity: SnackbarSeverity = 'success') => {
    setNotif({ message, severity });
  }, []);

  const value = useMemo<SnackbarContextValue>(() => ({ show }), [show]);

  return (
    <SnackbarContext.Provider value={value}>
      {children}
      <Snackbar
        open={notif !== null}
        autoHideDuration={4000}
        onClose={() => setNotif(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          severity={notif?.severity ?? 'success'}
          variant="filled"
          onClose={() => setNotif(null)}
        >
          {notif?.message ?? ''}
        </Alert>
      </Snackbar>
    </SnackbarContext.Provider>
  );
}

/**
 * Ambil akses notifikasi.
 *
 * Di luar `<SnackbarProvider>` fungsi ini TIDAK melempar error — ia
 * mengembalikan objek dengan `show` yang tak melakukan apa-apa. Alasannya:
 * halaman sering diuji sendirian (tanpa provider), dan satu notifikasi
 * yang tak muncul tak boleh menjatuhkan seluruh halaman.
 *
 * @returns Objek notifikasi — selalu punya `show`.
 */
export function useSnackbar(): SnackbarContextValue {
  const context = useContext(SnackbarContext);

  // Jaga agar referensinya stabil antar render.
  const tanpaProvider = useMemo<SnackbarContextValue>(
    () => ({ show: () => {} }),
    [],
  );

  return context ?? tanpaProvider;
}
