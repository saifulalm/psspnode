// Import stylesheet ikon legacy HARUS pertama agar `@font-face` tidak tertimpa.
import './styles/material-icons.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from './App';
import { AuthProvider } from './auth/AuthContext';
import { I18nProvider } from './i18n/I18nProvider';
import { theme } from './theme';

/**
 * Titik masuk aplikasi web PSSP.
 */

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Data master jarang berubah; refetch saat fokus dinonaktifkan agar
      // tidak membebani server saat pengguna berpindah tab.
      refetchOnWindowFocus: false,
      staleTime: 30_000,
      retry: 1,
    },
  },
});

const rootElement = document.getElementById('root');

if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <I18nProvider>
              <AuthProvider>
                <App />
              </AuthProvider>
            </I18nProvider>
          </BrowserRouter>
        </QueryClientProvider>
      </ThemeProvider>
    </StrictMode>,
  );
}
