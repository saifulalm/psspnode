import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '../../i18n/I18nProvider';
import { unduhCsv, unduhPdf } from '../../lib/unduh';
import {
  AnalisisDetailPanel,
  type DetailFilter,
  type DetailTarget,
} from './AnalisisDetailPanel';

/**
 * Kontrak panel rincian provinsi.
 *
 * Keluhan yang dijaga: dulu daftar nama tidak bisa dicari. Panel sekarang
 * punya kolom cari (server-side `q`), chip facet (jenjang, status, tahun
 * masuk), dan ekspor PDF/CSV yang mengikuti saringan yang sedang tampil.
 */

vi.mock('../../lib/unduh', () => ({
  unduhCsv: vi.fn(),
  unduhPdf: vi.fn(),
}));

interface BarisMock {
  beasiswaId: string;
  siswaId: string;
  nama: string;
  universitas: string;
  jurusan: string;
  jenjang: string;
  tahunMasuk: number | null;
  statusSiswa: string;
  statusBeasiswa: string;
  negara: string;
  provinsi: string;
  ipk: number;
}

const SEMUA_BARIS: BarisMock[] = [
  {
    beasiswaId: '1',
    siswaId: '11',
    nama: 'Siswa Papua 1',
    universitas: 'Universitas Cenderawasih',
    jurusan: 'Teknik Informatika',
    jenjang: 'S1',
    tahunMasuk: 2021,
    statusSiswa: 'Aktif',
    statusBeasiswa: 'Aktif',
    negara: 'Indonesia',
    provinsi: 'Papua',
    ipk: 3.5,
  },
  {
    beasiswaId: '2',
    siswaId: '12',
    nama: 'Siswa Papua 2',
    universitas: 'Universitas Cenderawasih',
    jurusan: 'Akuntansi',
    jenjang: 'S1',
    tahunMasuk: 2020,
    statusSiswa: 'Aktif',
    statusBeasiswa: 'Aktif',
    negara: 'Indonesia',
    provinsi: 'Papua',
    ipk: 3.2,
  },
  {
    beasiswaId: '3',
    siswaId: '13',
    nama: 'Siswa Papua 3',
    universitas: 'Institut Teknologi Bandung',
    jurusan: 'Teknik Sipil',
    jenjang: 'S1',
    tahunMasuk: 2021,
    statusSiswa: 'Wisuda',
    statusBeasiswa: 'Aktif',
    negara: 'Indonesia',
    provinsi: 'Papua',
    ipk: 3.8,
  },
];

const FILTER: DetailFilter = {
  provinsi: '',
  status_siswa: '',
  status_beasiswa: '',
  jenjang_pendidikan: '',
  negara: '',
};

let permintaan: string[] = [];

beforeEach(() => {
  permintaan = [];
  vi.clearAllMocks();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (alamat: string) => {
      permintaan.push(alamat);
      const url = new URL(alamat, 'http://localhost');
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      const fStatus = url.searchParams.get('f_status_siswa') ?? '';
      const fTahun = url.searchParams.get('f_tahun') ?? '';
      let baris = SEMUA_BARIS;
      if (q) baris = baris.filter((row) => row.nama.toLowerCase().includes(q));
      if (fStatus) baris = baris.filter((row) => row.statusSiswa === fStatus);
      if (fTahun) baris = baris.filter((row) => String(row.tahunMasuk) === fTahun);

      const data = {
        dimensi: 'provinsi',
        nilai: 'Papua',
        total: SEMUA_BARIS.length,
        tersaring: baris.length,
        dibatasi: false,
        baris,
        facet: {
          jenjang: [{ nilai: 'S1', total: 3 }],
          statusSiswa: [
            { nilai: 'Aktif', total: 2 },
            { nilai: 'Wisuda', total: 1 },
          ],
          statusBeasiswa: [{ nilai: 'Aktif', total: 3 }],
          tahun: [
            { nilai: '2021', total: 2 },
            { nilai: '2020', total: 1 },
          ],
        },
      };

      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ success: true, data }),
      };
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const TARGET_PAPUA: DetailTarget = { dimensi: 'provinsi', nilai: 'Papua' };

function pohon(target: DetailTarget, client: QueryClient) {
  return (
    <QueryClientProvider client={client}>
      <I18nProvider>
        <MemoryRouter>
          <AnalisisDetailPanel
            target={target}
            filter={FILTER}
            onClose={() => {}}
            onTerapkanFilter={() => {}}
          />
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}

function renderPanel(target: DetailTarget = TARGET_PAPUA) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const hasil = render(pohon(target, client));
  return {
    ...hasil,
    gantiTarget: (berikutnya: DetailTarget) => hasil.rerender(pohon(berikutnya, client)),
  };
}

function teksLatin1(byte: Uint8Array): string {
  return Array.from(byte, (b) => String.fromCharCode(b)).join('');
}

describe('AnalisisDetailPanel', () => {
  it('menampilkan jumlah penerima sebagai judul dan daftar nama', async () => {
    renderPanel();

    expect(await screen.findByText('Siswa Papua 1')).toBeInTheDocument();
    expect(screen.getByText('Siswa Papua 3')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '3 penerima' })).toBeInTheDocument();
    expect(permintaan[0]).toContain('limit=200');
  });

  it('mencari nama lewat parameter q dan menyaring daftar', async () => {
    const pengguna = userEvent.setup();
    renderPanel();
    await screen.findByText('Siswa Papua 1');

    await pengguna.type(screen.getByLabelText('Cari peserta pada irisan ini'), 'Papua 2');

    await waitFor(() => {
      expect(permintaan.some((alamat) => alamat.includes('q=Papua+2'))).toBe(true);
    });
    await waitFor(() => {
      expect(screen.getByText('Siswa Papua 2')).toBeInTheDocument();
      expect(screen.queryByText('Siswa Papua 1')).not.toBeInTheDocument();
    });
    expect(screen.getByText(/1 dari 3 peserta cocok/i)).toBeInTheDocument();
  });

  it('chip status siswa menyaring lewat f_status_siswa tanpa mengubah total', async () => {
    const pengguna = userEvent.setup();
    renderPanel();
    await screen.findByText('Siswa Papua 1');

    await pengguna.click(screen.getByText('Wisuda · 1'));

    await waitFor(() => {
      expect(permintaan.some((alamat) => alamat.includes('f_status_siswa=Wisuda'))).toBe(true);
    });
    await waitFor(() => {
      expect(screen.getByText('Siswa Papua 3')).toBeInTheDocument();
      expect(screen.queryByText('Siswa Papua 1')).not.toBeInTheDocument();
    });
    // Total irisan tetap 3 walau hasil saringan 1.
    expect(screen.getByText(/1 dari 3 peserta cocok/i)).toBeInTheDocument();
  });

  it('chip tahun masuk menyaring lewat f_tahun', async () => {
    const pengguna = userEvent.setup();
    renderPanel();
    await screen.findByText('Siswa Papua 1');

    await pengguna.click(screen.getByText('2020 · 1'));

    await waitFor(() => {
      expect(permintaan.some((alamat) => alamat.includes('f_tahun=2020'))).toBe(true);
    });
    await waitFor(() => {
      expect(screen.getByText('Siswa Papua 2')).toBeInTheDocument();
      expect(screen.queryByText('Siswa Papua 1')).not.toBeInTheDocument();
    });
    expect(screen.getByText(/1 dari 3 peserta cocok/i)).toBeInTheDocument();
  });

  it('ekspor PDF meminta seluruh hasil saringan, bukan halaman pertama', async () => {
    const pengguna = userEvent.setup();
    renderPanel();
    await screen.findByText('Siswa Papua 1');

    await pengguna.type(screen.getByLabelText('Cari peserta pada irisan ini'), 'Papua 1');
    await waitFor(() => {
      expect(permintaan.some((alamat) => alamat.includes('q=Papua+1'))).toBe(true);
    });

    permintaan = [];
    await pengguna.click(screen.getByRole('button', { name: 'PDF daftar ini' }));

    await waitFor(() => expect(unduhPdf).toHaveBeenCalledTimes(1));
    const [nama, isi] = vi.mocked(unduhPdf).mock.calls[0];
    expect(nama).toMatch(/^rincian-provinsi-papua-\d{4}-\d{2}-\d{2}\.pdf$/);
    const teks = teksLatin1(isi);
    expect(teks.startsWith('%PDF-1.4')).toBe(true);
    expect(teks).toContain('Daftar penerima beasiswa');
    expect(teks).toContain('Cari: Papua 1');
    expect(teks).toContain('Siswa Papua 1');

    const ekspor = permintaan.filter((alamat) => alamat.includes('limit=1000'));
    expect(ekspor).toHaveLength(1);
    expect(ekspor[0]).toContain('q=Papua+1');
  });

  it('ekspor CSV memuat kolom tahun masuk', async () => {
    const pengguna = userEvent.setup();
    renderPanel();
    await screen.findByText('Siswa Papua 1');

    await pengguna.click(screen.getByRole('button', { name: 'CSV daftar ini' }));

    await waitFor(() => expect(unduhCsv).toHaveBeenCalledTimes(1));
    const [, kolom, baris] = vi.mocked(unduhCsv).mock.calls[0];
    expect(kolom).toContain('tahun_masuk');
    expect(kolom.indexOf('tahun_masuk')).toBe(kolom.indexOf('jenjang') + 1);
    expect(baris[0]).toContain('2021');
  });

  it('menampilkan keadaan kosong dengan tombol hapus saringan', async () => {
    const pengguna = userEvent.setup();
    renderPanel();
    await screen.findByText('Siswa Papua 1');

    await pengguna.type(screen.getByLabelText('Cari peserta pada irisan ini'), 'zzz');

    expect(await screen.findByText('Tidak ada yang cocok')).toBeInTheDocument();
    const kartu = screen.getByText('Tidak ada yang cocok').closest('div') as HTMLElement;
    expect(within(kartu).getByRole('button', { name: 'Hapus saringan' })).toBeInTheDocument();
  });

  it('menautkan baris ke profil memakai id siswa, bukan id beasiswa', async () => {
    renderPanel();
    const tautan = await screen.findByRole('link', { name: /Siswa Papua 1/ });
    expect(tautan).toHaveAttribute('href', '/beasiswa/11');
  });

  it('mengosongkan pencarian saat irisan berganti', async () => {
    const pengguna = userEvent.setup();
    const panel = renderPanel();
    await screen.findByText('Siswa Papua 1');

    const cari = screen.getByLabelText('Cari peserta pada irisan ini');
    await pengguna.type(cari, 'Papua 2');
    await waitFor(() => {
      expect(permintaan.some((alamat) => alamat.includes('q=Papua+2'))).toBe(true);
    });

    permintaan = [];
    panel.gantiTarget({ dimensi: 'provinsi', nilai: 'Jawa Barat' });

    await waitFor(() => {
      expect(cari).toHaveValue('');
    });
    await waitFor(() => {
      const untukIrisanBaru = permintaan.filter((alamat) => alamat.includes('nilai=Jawa+Barat'));
      expect(untukIrisanBaru.length).toBeGreaterThan(0);
      expect(untukIrisanBaru.every((alamat) => !alamat.includes('q='))).toBe(true);
    });
  });
});
