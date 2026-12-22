import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '../../../i18n/I18nProvider';
import { DashboardAnalisisPage } from './DashboardAnalisisPage';
import { apiGet } from '../../../api/client';

/**
 * Kontrak halaman "Dashboard Analisis & Demografi" (R25).
 *
 * Yang dijaga:
 * - seluruh isi halaman berasal dari SATU request demografi,
 * - KPI menampilkan angka dari payload apa adanya,
 * - filter yang dipilih dikirim ke server sebagai query string,
 * - pilihan provinsi mengosongkan kab/kota (mencegah filter 0 baris).
 */

vi.mock('../../../api/client', () => ({
  apiGet: vi.fn(),
}));

const PAYLOAD = {
  kpi: {
    penerimaBeasiswa: 1622,
    barisBeasiswa: 1702,
    negaraTujuan: 17,
    universitas: 283,
    provinsiAsal: 8,
    asalDaerah: 36,
    pertumbuhanTahun: { tahun: 2022, nilai: 12, sebelum: 58, delta: -46 },
  },
  petaNegara: {
    total: 1702,
    daftar: [
      { nama: 'Indonesia', namaGeo: 'Indonesia', total: 1017, porsi: 59.8 },
      { nama: 'United States', namaGeo: 'United States of America', total: 421, porsi: 24.7 },
    ],
  },
  petaKabkota: {
    total: 1685,
    daftar: [
      {
        nama: 'Kota Jayapura',
        namaGeo: 'kota jayapura',
        provinsi: 'Papua',
        total: 430,
        porsi: 25.5,
      },
      {
        nama: 'Kabupaten Jayapura',
        namaGeo: 'jayapura',
        provinsi: 'Papua',
        total: 236,
        porsi: 14,
      },
    ],
  },
  perJenjang: [{ label: 'S1', total: 1289, porsi: 75.7 }],
  perGender: [
    { label: 'Wanita', total: 204, porsi: 54.7 },
    { label: 'Pria', total: 169, porsi: 45.3 },
  ],
  perProvinsi: [{ label: 'Papua', total: 899, porsi: 52.8 }],
  ipk: {
    total: 314,
    rerata: 2.94,
    simpangan: 0.568,
    histogram: [
      { batas: '0,0', min: 0, maks: 0.5, total: 0 },
      { batas: '0,5', min: 0.5, maks: 1, total: 3 },
      { batas: '1,0', min: 1, maks: 1.5, total: 9 },
      { batas: '1,5', min: 1.5, maks: 2, total: 4 },
      { batas: '2,0', min: 2, maks: 2.5, total: 43 },
      { batas: '2,5', min: 2.5, maks: 3, total: 138 },
      { batas: '3,0', min: 3, maks: 3.5, total: 116 },
      { batas: '3,5', min: 3.5, maks: 4, total: 66 },
    ],
    kategori: [
      { label: 'Sangat Memuaskan', total: 66, porsi: 17.4 },
      { label: 'Memuaskan', total: 116, porsi: 30.6 },
      { label: 'Cukup', total: 138, porsi: 36.4 },
      { label: 'Perlu Perhatian', total: 59, porsi: 15.6 },
    ],
    // R33: peserta tanpa IPK — baris "Kosong / -" di tabel rentang GPA.
    tanpaIpk: 1308,
  },
  keberlanjutan: {
    total: 1622,
    kategori: [
      { label: 'Cuti/Penangguhan', total: 94, porsi: 5.8 },
      { label: 'Perpanjangan/Evaluasi', total: 0, porsi: 0 },
      { label: 'Wisuda/Lulus', total: 344, porsi: 21.2 },
      { label: 'Aktif Studi', total: 537, porsi: 33.1 },
      { label: 'Belum Terdata', total: 647, porsi: 39.9 },
    ],
    tepatWaktu: { ya: 202, tidak: 56, belum: 1364, persen: 78 },
  },
  basis: {
    penerima: 'siswa',
    jenjang: 'siswa',
    negara: 'siswa',
    gender: 'siswa',
    provinsi: 'siswa',
    ipk: 'siswa',
    keberlanjutan: 'siswa',
  },
  opsi: {
    program: ['Beasiswa Siswa Unggul Papua'],
    tahunAngkatan: [2020, 2021],
    jenjang: ['S1', 'S2'],
    negara: ['Indonesia'],
    provinsi: ['Papua', 'Papua Pegunungan'],
    kabkota: ['Kota Jayapura', 'Kabupaten Jayapura'],
  },
};

function renderHalaman() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <I18nProvider>
          <DashboardAnalisisPage />
        </I18nProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}


/**
 * Buka dropdown MUI Select lalu pilih satu opsi.
 *
 * MUI Select membuka menu pada `mousedown` (bukan `click`) — `user.click`
 * biasa tak membuka popup, jadi harus `fireEvent.mouseDown` dulu.
 */
async function pilihOpsi(idSelect: string, labelOpsi: string) {
  // Tunggu sampai baris filter benar-benar ter-render (baris filter baru
  // muncul setelah payload diterima).
  const pemicu = await waitFor(() => {
    const el = document.getElementById(idSelect);
    expect(el).not.toBeNull();
    return el as HTMLElement;
  });
  fireEvent.mouseDown(pemicu);
  const opsi = await screen.findByRole('option', { name: labelOpsi });
  fireEvent.click(opsi);
}

describe('DashboardAnalisisPage', () => {
  beforeEach(() => {
    vi.mocked(apiGet).mockResolvedValue({ data: PAYLOAD });
  });

  it('meminta satu endpoint demografi', async () => {
    renderHalaman();
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith('/api/dashboard/analytics/demografi');
    });
  });

  it('menampilkan angka KPI dari payload', async () => {
    renderHalaman();
    await waitFor(() => {
      expect(screen.getByText('1.622')).toBeInTheDocument();
    });
    // "1.702" muncul di catatan KPI penerima ("1.702 baris beasiswa").
    expect(screen.getByText(/1\.702 baris beasiswa/)).toBeInTheDocument();
    expect(screen.getByText('283')).toBeInTheDocument();
    expect(screen.getByText('36')).toBeInTheDocument();
  });

  it('menampilkan seluruh panel utama', async () => {
    renderHalaman();
    await waitFor(() => {
      expect(screen.getByTestId('peta-negara')).toBeInTheDocument();
    });
    expect(screen.getByTestId('peta-kabkota')).toBeInTheDocument();
    expect(screen.getByTestId('panel-jenjang')).toBeInTheDocument();
    expect(screen.getByTestId('panel-gender')).toBeInTheDocument();
    expect(screen.getByTestId('panel-provinsi')).toBeInTheDocument();
    expect(screen.getByTestId('panel-ipk')).toBeInTheDocument();
    expect(screen.getByTestId('panel-keberlanjutan')).toBeInTheDocument();
  });

  it('mempertahankan kategori keberlanjutan bernilai 0 di legenda', async () => {
    renderHalaman();
    await waitFor(() => {
      expect(screen.getByTestId('panel-keberlanjutan')).toBeInTheDocument();
    });
    // Kategori "Perpanjangan/Evaluasi" bernilai 0 — tetap harus tampil supaya
    // user tak mengira kategorinya tak pernah ada.
    expect(screen.getByText('Perpanjangan/Evaluasi')).toBeInTheDocument();
  });

  it('menampilkan tabel rentang GPA + baris "Kosong / -" (R33)', async () => {
    renderHalaman();
    await waitFor(() => {
      expect(screen.getByTestId('panel-ipk')).toBeInTheDocument();
    });
    // Header tabel rentang (referensi §G.1).
    expect(screen.getByText('Rentang GPA')).toBeInTheDocument();
    expect(screen.getByText('Jumlah Siswa')).toBeInTheDocument();
    // Baris peserta tanpa IPK — harus tampil, bukan disembunyikan.
    expect(screen.getByText('Kosong / -')).toBeInTheDocument();
    // Rentang kategori.
    expect(screen.getByText('≥ 3.50')).toBeInTheDocument();
    expect(screen.getByText('≥ 3.00 – 3.49')).toBeInTheDocument();
  });

  it('panel keberlanjutan memakai gaya progress bar "persen · N Siswa"', async () => {
    renderHalaman();
    await waitFor(() => {
      expect(screen.getByTestId('panel-keberlanjutan')).toBeInTheDocument();
    });
    expect(screen.getByText(/94 Siswa/)).toBeInTheDocument();
  });

  it('mengirim filter terpilih ke server sebagai query string', async () => {
    renderHalaman();
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith('/api/dashboard/analytics/demografi');
    });

    await pilihOpsi('filter-provinsi', 'Papua');

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(
        '/api/dashboard/analytics/demografi?provinsi=Papua',
      );
    });
  });

  it('menyaring daftar kabupaten/kota saat provinsi dipilih', async () => {
    renderHalaman();
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith('/api/dashboard/analytics/demografi');
    });

    await pilihOpsi('filter-provinsi', 'Papua');

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(
        '/api/dashboard/analytics/demografi?provinsi=Papua',
      );
    });

    // Pilih kab/kota → harus terkirim DAN accompanied provinsi (filter
    // kab/kota tak boleh sendirian karena tak ada di dropdown új).
    await pilihOpsi('filter-kabkota', 'Kota Jayapura');

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(
        '/api/dashboard/analytics/demografi?provinsi=Papua&kabkota=Kota+Jayapura',
      );
    });
  });

  it('menampilkan pesan error saat request gagal', async () => {
    vi.mocked(apiGet).mockRejectedValueOnce(new Error('boom'));
    renderHalaman();
    await waitFor(() => {
      expect(
        screen.getByText('Gagal memuat data dashboard demografi.'),
      ).toBeInTheDocument();
    });
  });

  // ─── Interaktivitas (klik-untuk-saring + chip) ────────────────────────────

  it('menyaring jenjang saat legenda panel jenjang diklik', async () => {
    renderHalaman();
    const legenda = await screen.findByRole('button', { name: /^S1 ·/ });
    fireEvent.click(legenda);

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(
        '/api/dashboard/analytics/demografi?jenjang_pendidikan=S1',
      );
    });
  });

  it('menyaring negara saat legenda peta negara diklik', async () => {
    renderHalaman();
    const legenda = await screen.findByRole('button', { name: /^Indonesia ·/ });
    fireEvent.click(legenda);

    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(
        '/api/dashboard/analytics/demografi?negara=Indonesia',
      );
    });
  });

  it('menampilkan chip filter aktif setelah panel diklik', async () => {
    renderHalaman();
    fireEvent.click(await screen.findByRole('button', { name: /^S1 ·/ }));

    const chips = await screen.findByTestId('filter-chips');
    expect(chips).toBeInTheDocument();
    expect(chips.textContent).toContain('Jenjang: S1');
  });

  it('menghapus satu dimensi filter saat chip dihapus', async () => {
    renderHalaman();
    fireEvent.click(await screen.findByRole('button', { name: /^S1 ·/ }));

    const chip = await screen.findByLabelText(/Hapus filter Jenjang: S1/);
    // MUI Chip memicu onDelete lewat klik pada ikon delete.
    const ikon = chip.querySelector('.MuiChip-deleteIcon');
    fireEvent.click(ikon ?? chip);

    await waitFor(() => {
      expect(apiGet).toHaveBeenLastCalledWith('/api/dashboard/analytics/demografi');
    });
  });

  it('melepas filter saat item yang sama diklik ulang', async () => {
    renderHalaman();
    const legenda = await screen.findByRole('button', { name: /^S1 ·/ });
    fireEvent.click(legenda);
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledWith(
        '/api/dashboard/analytics/demografi?jenjang_pendidikan=S1',
      );
    });

    fireEvent.click(await screen.findByRole('button', { name: /^S1 ·/ }));
    await waitFor(() => {
      expect(apiGet).toHaveBeenLastCalledWith('/api/dashboard/analytics/demografi');
    });
  });

  it('KPI dapat diklik untuk drill-down (tombol, bukan div)', async () => {
    renderHalaman();
    const kartu = await screen.findByRole('button', { name: /Penerima Beasiswa/ });
    // jsdom tak punya scrollIntoView — cukup pastikan handler tak melempar.
    expect(() => fireEvent.click(kartu)).not.toThrow();
  });
});
