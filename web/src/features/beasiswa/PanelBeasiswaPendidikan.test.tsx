import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { BeasiswaDetailPage } from './BeasiswaDetailPage';

// Halaman butuh sesi (hak akses) — di test seluruh aksi dianggap diizinkan.
vi.mock('../../auth/AuthContext', async (importOriginal) => {
  const asli = await importOriginal<typeof import('../../auth/AuthContext')>();
  return { ...asli, useAuth: () => ({ can: () => true }) };
});

/**
 * Kontrak tab "Beasiswa & Pendidikan" (R26).
 *
 * Fokus: elemen yang ditandai panah merah pada gambar acuan —
 * kotak "Jurusan (Indonesia)", kotak "Tanggal Kelulusan", KPI SKS
 * ditempuh/lulus, badge status akademik, dan legenda 4 kategori.
 */

interface MockBaris {
  id: number;
  nama_siswa: string;
  jenjang_pendidikan: string;
  status_siswa: string;
  status_beasiswa: string;
  ipk: number | null;
  universitas: string;
  jurusan: string;
  jurusan_indo?: string | null;
  tanggal_lulus?: string | null;
  total_sks_ditempuh?: number | null;
  total_sks_lulus?: number | null;
  status_akademik?: string | null;
  hasil_evaluasi?: string | null;
  rekomendasi?: string | null;
  univ?: {
    nama: string | null;
    negara: string | null;
    negara_bagian: string | null;
    website: string | null;
    alamat: string | null;
    status: string | null;
  } | null;
  siswa: Record<string, unknown>;
}

const BARIS: MockBaris = {
  id: 1,
  nama_siswa: 'Andi Prasetyo',
  jenjang_pendidikan: 'S1',
  status_siswa: 'Aktif',
  status_beasiswa: 'Aktif',
  ipk: 3.4,
  universitas: 'Universitas Cenderawasih',
  jurusan: 'Teknik Informatika',
  jurusan_indo: 'Ilmu Komputer',
  tanggal_lulus: '2025-08-01T00:00:00.000Z',
  total_sks_ditempuh: 140,
  total_sks_lulus: 138,
  status_akademik: 'Sangat Baik',
  hasil_evaluasi: 'Siswa sudah lulus.',
  rekomendasi: 'Lanjutkan studi pascasarjana.',
  univ: {
    nama: 'Universitas Cenderawasih',
    negara: 'Indonesia',
    negara_bagian: 'Papua',
    website: 'https://unc.ac.id',
    alamat: 'Jl.学子 −',
    status: 'Aktif',
  },
  siswa: {
    nama: 'Andi Prasetyo',
    provinsi: 'Papua',
    kabkota: 'Jayapura',
    nik: '3171010101900001',
    email: 'andi@pssp.ac.id',
    notelp: '081210000000',
    alamat: 'Jl. Contoh No. 1',
    jkelamin: 'Pria',
    tanggallahir: '1990-01-01',
    profilephoto: null,
  },
};

/** Pasang mock fetch untuk endpoint halaman profil. */
function pasangFetch(baris: Partial<MockBaris> = {}) {
  const gabung: MockBaris = { ...BARIS, ...baris };

  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    if (url.includes('/api/siswa/') && url.includes('/beasiswa')) {
      return new Response(JSON.stringify({ data: [gabung] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ data: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  vi.stubGlobal('fetch', fetchMock);

  return fetchMock;
}

/** Render halaman dengan QueryClient terisolasi. */
function renderHalaman() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <BeasiswaDetailPage siswaId={1} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Panel Beasiswa & Pendidikan (R26)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('menampilkan kotak Jurusan (Indonesia) di bawah field Jurusan', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByTestId('kotak-jurusan-indonesia')).toBeInTheDocument();
    });

    const kotak = screen.getByTestId('kotak-jurusan-indonesia');
    expect(kotak.textContent?.toUpperCase()).toContain('JURUSAN (INDONESIA)');
    expect(kotak.textContent).toContain('Ilmu Komputer');
  });

  it('menampilkan kotak Tanggal Kelulusan dengan tanda pisah bila kosong', async () => {
    pasangFetch({ tanggal_lulus: null });
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByTestId('kotak-tanggal-kelulusan')).toBeInTheDocument();
    });

    const kotak = screen.getByTestId('kotak-tanggal-kelulusan');
    expect(kotak.textContent?.toUpperCase()).toContain('TANGGAL KELULUSAN');
    expect(kotak.textContent).toContain('—');
  });

  it('menampilkan KPI SKS ditempuh, SKS lulus, dan badge status akademik', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByTestId('kpi-sks-ditempuh')).toBeInTheDocument();
    });

    expect(screen.getByTestId('kpi-sks-ditempuh').textContent).toContain('140');
    expect(screen.getByTestId('kpi-sks-lulus').textContent).toContain('138');
    expect(screen.getByTestId('badge-status-akademik').textContent).toContain('Sangat Baik');
  });

  it('menampilkan legenda 4 kategori status akademik', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByTestId('legenda-status-akademik')).toBeInTheDocument();
    });

    const legenda = screen.getByTestId('legenda-status-akademik');
    for (const kategori of ['Sangat Baik', 'Baik', 'Cukup', 'Kurang']) {
      expect(legenda.textContent).toContain(kategori);
    }
  });

  it('menampilkan tabel riwayat pendidikan dengan kolom acuan', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByTestId('kartu-riwayat-pendidikan')).toBeInTheDocument();
    });

    const kartu = screen.getByTestId('kartu-riwayat-pendidikan');
    for (const kolom of [
      'NO.',
      'JENJANG PENDIDIKAN',
      'UNIVERSITAS',
      'NEGARA',
      'NEGARA BAGIAN',
      'JURUSAN',
      'JURUSAN (INDONESIA)',
      'TANGGAL KELULUSAN',
      'IPK',
    ]) {
      expect(kartu.textContent).toContain(kolom);
    }
  });

  it('menampilkan kartu biaya, universitas, dan hasil evaluasi', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByTestId('kartu-informasi-biaya')).toBeInTheDocument();
    });

    expect(screen.getByTestId('kotak-invoice-terbaru')).toBeInTheDocument();
    expect(screen.getByTestId('kartu-informasi-universitas').textContent).toContain('https://unc.ac.id');
    expect(screen.getByTestId('kotak-hasil-evaluasi').textContent).toContain('Siswa sudah lulus.');
    expect(screen.getByTestId('kotak-rekomendasi').textContent).toContain('Lanjutkan studi pascasarjana.');
  });
});
