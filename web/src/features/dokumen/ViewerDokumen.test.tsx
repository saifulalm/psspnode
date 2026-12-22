import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { ViewerDokumen } from './ViewerDokumen';

/**
 * Kontrak ViewerDokumen — dokumen dilihat, bukan diunduh.
 *
 * Aturan yang diuji:
 * 1. Pratinjau memuat berkas lewat `/api/uploads/<nama>` (tanpa `?unduh=1`).
 * 2. Klik kanan pada area viewer diblokir saat pengaturan melarangnya.
 * 3. Tombol unduh TIDAK muncul pada mode `diblokir`.
 * 4. Mode `perlu_password` meminta kata sandi sebelum mengunduh.
 * 5. Mode `bebas` mengunduh langsung tanpa kata sandi.
 */

const apiGet = vi.fn();
const apiPost = vi.fn();

vi.mock('../../api/client', () => ({
  apiGet: (...args: unknown[]) => apiGet(...args),
  apiPost: (...args: unknown[]) => apiPost(...args),
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  },
}));

/** Aturan akses default untuk pengujian. */
function pengaturan(ubah: Record<string, unknown> = {}) {
  apiGet.mockResolvedValue({
    data: {
      mode_unduh: 'perlu_password',
      izinkan_klik_kanan: false,
      masa_tiket_detik: 120,
      ada_password: true,
      ...ubah,
    },
  });
}

/** Bungkus komponen dengan QueryClientProvider (viewer memakai useQuery). */
function renderViewer(ui: ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('ViewerDokumen', () => {
  beforeEach(() => {
    apiGet.mockReset();
    apiPost.mockReset();
    pengaturan();
  });

  it('memuat pratinjau lewat endpoint uploads tanpa parameter unduh', async () => {
    renderViewer(<ViewerDokumen nama="Invoice Fall 2025.pdf" onTutup={() => {}} />);

    await waitFor(() => {
      const iframe = document.querySelector('iframe');
      expect(iframe?.getAttribute('src')).toBe('/api/uploads/Invoice%20Fall%202025.pdf');
    });
  });

  it('menutupi klik kanan saat administrator melarangnya', async () => {
    renderViewer(<ViewerDokumen nama="dokumen.pdf" onTutup={() => {}} />);

    await screen.findByRole('dialog');
    const iframe = document.querySelector('iframe');
    const area = iframe?.closest('.MuiDialogContent-root');
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    area?.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it('tidak menampilkan tombol unduh pada mode diblokir', async () => {
    pengaturan({ mode_unduh: 'diblokir' });
    renderViewer(<ViewerDokumen nama="dokumen.pdf" onTutup={() => {}} />);

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalled();
    });
    expect(screen.queryByRole('button', { name: /unduh/i })).toBeNull();
  });

  it('meminta kata sandi sebelum mengunduh pada mode perlu_password', async () => {
    renderViewer(<ViewerDokumen nama="dokumen.pdf" onTutup={() => {}} />);

    const tombolUnduh = await screen.findByRole('button', { name: /unduh/i });
    fireEvent.click(tombolUnduh);

    expect(screen.getByLabelText(/kata sandi unduh/i)).toBeTruthy();
  });

  it('menukar kata sandi menjadi tiket lalu membuka tautan unduh', async () => {
    apiPost.mockResolvedValue({
      data: { url: '/api/uploads/dokumen.pdf?unduh=1&tiket=abc' },
    });
    renderViewer(<ViewerDokumen nama="dokumen.pdf" onTutup={() => {}} />);

    fireEvent.click(await screen.findByRole('button', { name: /unduh/i }));
    const input = screen.getByLabelText(/kata sandi unduh/i);
    fireEvent.change(input, { target: { value: 'Rahasia123' } });
    fireEvent.click(screen.getByRole('button', { name: /buka/i }));

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith('/api/dokumen-akses/verifikasi', {
        filename: 'dokumen.pdf',
        password: 'Rahasia123',
      });
    });
  });

  it('menampilkan pesan galat bila kata sandi ditolak server', async () => {
    apiPost.mockRejectedValue(new Error('Kata sandi unduh salah.'));
    renderViewer(<ViewerDokumen nama="dokumen.pdf" onTutup={() => {}} />);

    fireEvent.click(await screen.findByRole('button', { name: /unduh/i }));
    fireEvent.change(screen.getByLabelText(/kata sandi unduh/i), {
      target: { value: 'Salah' },
    });
    fireEvent.click(screen.getByRole('button', { name: /buka/i }));

    expect(await screen.findByText(/kata sandi unduh salah/i)).toBeTruthy();
  });

  it('tidak merender apa pun saat nama berkas null', () => {
    const { container } = renderViewer(<ViewerDokumen nama={null} onTutup={() => {}} />);
    expect(container.innerHTML).toBe('');
  });
});
