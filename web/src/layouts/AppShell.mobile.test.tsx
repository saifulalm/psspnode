import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from './AppShell';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../auth/AuthContext';

/**
 * Kontrak AppShell di layar sempit (R12 — mobile):
 * - sidebar menjadi OFF-CANVAS (tergeser keluar) saat tertutup,
 * - konten utama tidak digeser margin sidebar (ml = 0),
 * - tombol "Buka/tutup menu" membuka sidebar di mobile,
 * - konten punya `min-width: 0` supaya tabel lebar tidak memaksa
 *   halaman scroll horizontal.
 *
 * Desktop (≥768px) TIDAK berubah — paritas visual harness mengukur
 * sidebar 250px pada viewport 1440px.
 */

/** Simpan implementasi asli matchMedia. */
const matchMediaAsli = window.matchMedia;

/**
 * Stub matchMedia agar selalu "mobile".
 *
 * @param cocok Apakah query dianggap cocok.
 */
function stubMobile(cocok: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: cocok,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

/** Render AppShell dengan fetch yang selalu 401 (belum login). */
function renderShell() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED' } }), { status: 401 }),
    ),
  );

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AppShell — tampilan mobile (R12)', () => {
  beforeEach(() => {
    stubMobile(true);
  });

  afterEach(() => {
    window.matchMedia = matchMediaAsli;
  });

  it('sidebar tertutup tersembunyi keluar layar (off-canvas)', () => {
    const { container } = renderShell();

    const sidebar = container.querySelector('[data-testid="legacy-sidebar"]') as HTMLElement;
    expect(sidebar).toHaveStyle({ transform: 'translateX(-100%)' });
  });

  it('konten utama tidak digeser margin sidebar', () => {
    const { container } = renderShell();

    const main = container.querySelector('main') as HTMLElement;
    // ml harus 0 di mobile — sidebar jadi overlay, bukan pendorong layout.
    expect(main).toHaveStyle({ marginLeft: '0px' });
    // `min-width: 0` mencegah tabel lebar memaksa halaman scroll horizontal.
    expect(main).toHaveStyle({ minWidth: '0px' });
  });

  it('tombol menu membuka sidebar di layar sempit', async () => {
    const { container } = renderShell();

    const tombol = screen.getByRole('button', { name: /buka\/tutup menu/i });
    await import('@testing-library/user-event').then(({ default: userEvent }) =>
      userEvent.click(tombol),
    );

    const sidebar = container.querySelector('[data-testid="legacy-sidebar"]') as HTMLElement;
    expect(sidebar).toHaveStyle({ transform: 'translateX(0)' });
  });

  it('lebar sidebar tetap 250px (parity desktop tak berubah)', () => {
    const { container } = renderShell();

    const sidebar = container.querySelector('[data-testid="legacy-sidebar"]') as HTMLElement;
    expect(sidebar).toHaveStyle({ width: '250px' });
  });
});
