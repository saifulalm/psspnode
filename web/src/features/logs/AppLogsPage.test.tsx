import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppLogsPage, formatWaktuLokal, ringkasPayload } from './AppLogsPage';

/**
 * Kontrak halaman App Logs (R16).
 *
 * Tiga hal yang wajib benar:
 * 1. **Waktu lokal** — `timestamp` dari server adalah ISO UTC; ditampilkan
 *    dalam zona `Asia/Jakarta`.
 * 2. **`request_data` tak tampil utuh di tabel** — isinya berisi payload
 *    API mentah (NIK, email, alamat). Kolom tabel hanya ringkasan; payload
 *    penuh dibuka lewat modal.
 * 3. **Empty state & galat** — tabel `app_logs` bisa kosong di install
 *    baru; galat tak boleh bikin halaman crash.
 */

/** Baris log contoh. */
const BARIS = {
  id: 481,
  timestamp: '2026-11-21T07:30:00.000Z',
  action: 'INSERT',
  table_name: 'siswa',
  record_id: '1523',
  sql_query: null,
  user_id: '386',
  server_ip: '::1',
  request_url: '/api/siswa',
  request_data: JSON.stringify({
    id: 1523,
    nama: 'Siswa Uji',
    nik: '3171010101900001',
    email: 'uji@pssp.ac.id',
    alamat: 'Jl. Rahasia No. 1',
  }),
};

/** Pasang mock fetch untuk `/api/app_logs`. */
function pasangFetch(data: unknown[] = [BARIS], gagal = false) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (gagal) {
      return new Response(JSON.stringify({ error: { message: 'Gagal memuat log' } }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (url.includes('/api/app_logs')) {
      return new Response(JSON.stringify({ data, meta: { total: data.length } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ data: {} }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  vi.stubGlobal('fetch', fetchMock);

  return fetchMock;
}

/** Mock fetch yang TIDAK mengirim `meta` (server tanpa paginasi meta). */
function pasangFetchTanpaMeta(data: unknown[]) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (url.includes('/api/app_logs')) {
      return new Response(JSON.stringify({ data }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ data: {} }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  vi.stubGlobal('fetch', fetchMock);

  return fetchMock;
}

/** Render halaman dengan QueryClient terisolasi. */
function renderHalaman() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AppLogsPage />
    </QueryClientProvider>,
  );
}

describe('formatWaktuLokal', () => {
  it('mengubah ISO UTC ke waktu Asia/Jakarta (F41)', () => {
    // 07:30 UTC = 14:30 WIB (UTC+7).
    expect(formatWaktuLokal('2026-11-21T07:30:00.000Z')).toContain('14:30');
  });

  it('mengembalikan tanda hubung untuk nilai tak valid (F41)', () => {
    expect(formatWaktuLokal(null)).toBe('—');
    expect(formatWaktuLokal('bukan tanggal')).toBe('—');
  });
});

describe('ringkasPayload', () => {
  it('menampilkan kunci field, BUKAN nilainya (F41)', () => {
    // Kolom tabel tak boleh memuat data pribadi. Memotong 60 karakter
    // pertama tak cukup — payload `POST /api/siswa` diawali `id` & `nama`,
    // dan field sensitif bisa ada di awal.
    const json = JSON.stringify({ id: 1, nama: 'Budi', nik: '3171010101900001' });
    const hasil = ringkasPayload(json);

    expect(hasil).toContain('nik');
    expect(hasil).not.toContain('3171010101900001');
    expect(hasil).not.toContain('Budi');
  });

  it('tak menampakkan isi payload non-JSON (F41)', () => {
    const hasil = ringkasPayload('NIK=3171010101900001 panjang sekali');

    expect(hasil).not.toContain('3171010101900001');
    expect(hasil).toContain('karakter');
  });

  it('menangani payload kosong & null (F41)', () => {
    expect(ringkasPayload(null)).toBe('—');
    expect(ringkasPayload('{}')).toBe('—');
    expect(ringkasPayload('[]')).toBe('Array (0 item)');
  });
});

describe('AppLogsPage', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('menampilkan log dari API (F41)', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('INSERT')).toBeInTheDocument();
    });

    expect(screen.getByText('siswa')).toBeInTheDocument();
    expect(screen.getByText('/api/siswa')).toBeInTheDocument();
  });

  it('waktu ditampilkan dalam zona waktu lokal (F41)', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText(/14:30/)).toBeInTheDocument();
    });
  });

  it('payload request_data tak ditampilkan utuh di tabel (F41)', async () => {
    pasangFetch();
    const { container } = renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('INSERT')).toBeInTheDocument();
    });

    // NIK tak boleh bocor di tabel — hanya di modal.
    expect(container.textContent).not.toContain('3171010101900001');
  });

  it('klik tombol Rincian membuka modal berisi payload penuh (F41)', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('INSERT')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /Lihat/i }));

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    expect(screen.getByRole('dialog').textContent).toContain('3171010101900001');
  });

  it('empty state tampil saat tak ada log (F41)', async () => {
    pasangFetch([]);
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Belum ada aktivitas')).toBeInTheDocument();
    });
  });

  it('galat ditampilkan tanpa crash (F41)', async () => {
    pasangFetch([], true);
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });
  it('sorting kolom Waktu mengirim ordertype (F43)', async () => {
    const fetchMock = pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('INSERT')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /Waktu/ }));

    await waitFor(() => {
      const urls = fetchMock.mock.calls.map((c) => String(c[0]));
      expect(urls.some((u) => u.includes('ordertype='))).toBe(true);
    });
  });
  it('kolom selain Waktu tidak punya kontrol sortable (F43)', async () => {
    // Hanya kolom "Waktu" yang bisa diurutkan — kolom lain tak punya
    // tombol sortable, jadi user tak salah hope.
    const fetchMock = pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('INSERT')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /Aksi/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tabel/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Waktu/ })).toBeInTheDocument();

    // Dan request-nya tak pernah membawa `orderby` — server tak mendukungnya.
    const urls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.includes('orderby='))).toBe(false);
  });
  it('subtitle tak menampilkan total yang menyesatkan saat server tak kirim meta (F43)', async () => {
    // Tanpa `meta`, `rows.length` cuma baris di halaman aktif — bukan
    // jumlah seluruh log. Menampilkannya sebagai "N baris tercatat"
    // menyesatkan.
    pasangFetchTanpaMeta([BARIS]);
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('INSERT')).toBeInTheDocument();
    });

    expect(screen.queryByText(/baris tercatat/)).not.toBeInTheDocument();
  });

  it('subtitle menampilkan total dari meta server (F43)', async () => {
    pasangFetch([BARIS]);
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('INSERT')).toBeInTheDocument();
    });

    expect(screen.getByText(/1 baris tercatat/)).toBeInTheDocument();
  });
  it('payload non-JSON diberi penanda (F46)', async () => {
    // `request_data` bisa bukan JSON (mis. pesan error). Isinya tetap
    // ditampilkan — tapi diberi penanda supaya tak disalahartikan
    // sebagai JSON sah.
    const barisNonJson = { ...BARIS, request_data: 'NIK=3171010101900001 bukan json' };
    pasangFetch([barisNonJson]);
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('INSERT')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /Lihat/i }));

    await waitFor(() => {
      expect(screen.getByTestId('log-payload-bukan-json')).toBeInTheDocument();
    });

    expect(screen.getByTestId('log-payload-bukan-json').textContent).toContain(
      'bukan JSON valid',
    );
  });
  it('galat 403 ditampilkan dengan pesan ramah (F46)', async () => {
    // Pesan mentah server menyebut detail teknis ("Role X tidak memiliki
    // izin list pada halaman app_logs") — membingungkan untuk user biasa.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            error: {
              code: 'FORBIDDEN',
              message: 'Role "siswa" tidak memiliki izin "list" pada halaman "app_logs"',
            },
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('tidak memiliki izin untuk membuka halaman');
    expect(alert.textContent).not.toContain('Role "siswa"');
  });
});
