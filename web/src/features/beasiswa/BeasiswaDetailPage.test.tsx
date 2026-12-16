import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BeasiswaDetailPage } from './BeasiswaDetailPage';

/**
 * Kontrak `BeasiswaDetailPage` (R15).
 *
 * Halaman profil penuh menggantikan drawer 560px (itulah "sidebar" yang
 * dikeluhkan user). Layout: kartu identitas (foto + field) di kiri,
 * 3 tab di kanan — paritas legacy `/beasiswa/view/1` yang punya kartu
 * Biodata + tabs.
 *
 * Tab: Beasiswa | Arsip & Dokumen | Transkrip & Invoice.
 */

interface MockBaris {
  id: number;
  nama_siswa: string;
  nik: string;
  jenjang_pendidikan: string;
  status_siswa: string;
  status_beasiswa: string;
  ipk: number | null;
  tahun_dimulai_beasiswa: number;
  tahun_akhir_beasiswa: number;
  universitas: string;
  jurusan: string;
  /** Kolom snapshot asal daerah — sumber cadangan Kab/Kota. */
  asal_daerah?: string | null;
  siswa: {
    nama: string;
    provinsi: string;
    kabkota: string | null;
    nik: string;
    email: string;
    notelp: string;
    alamat: string;
    jkelamin: string;
    profilephoto: string | null;
  };
}

const BARIS: MockBaris = {
  id: 1,
  nama_siswa: 'Andi Prasetyo',
  nik: '3171010101900001',
  jenjang_pendidikan: 'S1',
  status_siswa: 'Aktif',
  status_beasiswa: 'Aktif',
  ipk: 3.0,
  tahun_dimulai_beasiswa: 2024,
  tahun_akhir_beasiswa: 2028,
  universitas: 'Universitas Cenderawasih',
  jurusan: 'Teknik Informatika',
  siswa: {
    nama: 'Andi Prasetyo',
    provinsi: 'Papua',
    kabkota: 'Jayapura',
    nik: '3171010101900001',
    email: 'andi.prasetyo@pssp.ac.id',
    notelp: '081210000000',
    alamat: 'Jl. Contoh No. 1',
    jkelamin: 'Pria',
    profilephoto: null,
  },
};

/** Pasang mock fetch untuk endpoint halaman profil. */
function pasangFetch(
  opsi: {
    foto?: string | null;
    dokumen?: unknown[];
    pembayaran?: unknown[];
    unggahan?: unknown[];
    rincian?: Record<number, unknown>;
    baris?: Partial<Omit<MockBaris, 'siswa'>>;
    siswa?: Partial<MockBaris['siswa']>;
  } = {},
) {
  const baris: MockBaris = {
    ...BARIS,
    ...opsi.baris,
    siswa: {
      ...BARIS.siswa,
      profilephoto: opsi.foto ?? null,
      ...opsi.siswa,
    },
  };

  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();

      const cocokRincian = url.match(/\/api\/pembayaran\/(\d+)\/rincian/);
      if (cocokRincian) {
        return new Response(
          JSON.stringify({ data: opsi.rincian?.[Number(cocokRincian[1])] ?? { tersedia: false } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.includes('/unggahan')) {
        return new Response(JSON.stringify({ data: opsi.unggahan ?? [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('/dokumen')) {
        return new Response(JSON.stringify({ data: opsi.dokumen ?? [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('/api/pembayaran')) {
        return new Response(JSON.stringify({ data: opsi.pembayaran ?? [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('/beasiswa')) {
        return new Response(JSON.stringify({ data: [baris] }), {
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
function renderHalaman(siswaId = 1) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <BeasiswaDetailPage siswaId={siswaId} />
    </QueryClientProvider>,
  );
}

describe('BeasiswaDetailPage (R15)', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('menampilkan nama peserta & identitas (F29)', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Andi Prasetyo/ })).toBeInTheDocument();
    });

    expect(screen.getByText('3171010101900001')).toBeInTheDocument();
    expect(screen.getByText('Pria')).toBeInTheDocument();
    expect(screen.getByText(/Papua/)).toBeInTheDocument();
  });

  it('menampilkan fallback inisial bila foto profil null (F29)', async () => {
    pasangFetch({ foto: null });
    const { container } = renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Andi Prasetyo/ })).toBeInTheDocument();
    });

    // Hanya foto profil yang diuji di sini — logo Papua di sidebar punya
    // `alt` sendiri.
    expect(container.querySelector('img[alt^="Foto profil"]')).toBeNull();
    expect(container.textContent).toContain('AP');
  });

  it('menampilkan foto profil bila tersedia (F29)', async () => {
    pasangFetch({ foto: 'andi.jpg' });
    const { container } = renderHalaman();

    await waitFor(() => {
      expect(container.querySelector('img[alt^="Foto profil"]')).not.toBeNull();
    });

    expect(container.querySelector('img[alt^="Foto profil"]')?.getAttribute('src')).toBe('/api/uploads/andi.jpg');
  });

  it('menampilkan tiga tab (F29)', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Beasiswa & Pendidikan' })).toBeInTheDocument();
    });

    expect(screen.getByRole('tab', { name: 'Arsip & Dokumen' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Transkrip & Invoice' })).toBeInTheDocument();
  });

  it('tab Beasiswa menampilkan detail jenjang (F29)', async () => {
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      // Nama kampus muncul pada kartu informasi, tabel riwayat, dan
      // detail per jenjang — yang diuji hanya bahwa ia tampil.
      expect(screen.getAllByText('Universitas Cenderawasih').length).toBeGreaterThan(0);
    });

    expect(screen.getAllByText('Teknik Informatika').length).toBeGreaterThan(0);
  });

  it('tab Arsip & Dokumen menampilkan data dokumen (F29)', async () => {
    pasangFetch({
      dokumen: [
        {
          id: 1,
          ktp: 'KTP-001',
          ferpa: 'FERPA-001',
          i20: null,
          passport: null,
          visa: null,
          surat_sponsor: null,
          panduan_kurikulum: null,
          tahun_akademik: '2024/2025',
          transkrip: null,
          link_transkrip: null,
          tanggal_transkrip: null,
          status_transkrip: 'Selesai',
          invoice: null,
          link_invoice: null,
          tanggal_invoice: null,
          status_invoice: null,
          keterangan: null,
        },
      ],
    });
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Arsip & Dokumen' })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('tab', { name: 'Arsip & Dokumen' }));

    await waitFor(() => {
      expect(screen.getByText('KTP-001')).toBeInTheDocument();
    });

    expect(screen.getByText('FERPA-001')).toBeInTheDocument();
  });

  it('tab Arsip & Dokumen menampilkan empty state jujur (F29)', async () => {
    pasangFetch({ dokumen: [] });
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Arsip & Dokumen' })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('tab', { name: 'Arsip & Dokumen' }));

    await waitFor(() => {
      expect(screen.getByText('Belum ada dokumen')).toBeInTheDocument();
    });
  });

  it('tab Transkrip & Invoice menampilkan data pembayaran (F29)', async () => {
    pasangFetch({
      pembayaran: [
        {
          id: 1,
          tahun_akademik: '2024/2025',
          semester: 'Ganjil',
          tanggal_rilis_transcript: null,
          tanggal_rilis_invoice: null,
          total_invoice: '15000000',
          bukti_pembayaran: null,
          status_pembayaran: 'Lunas',
        },
      ],
    });
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Transkrip & Invoice' })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('tab', { name: 'Transkrip & Invoice' }));

    await waitFor(() => {
      expect(screen.getByText('2024/2025')).toBeInTheDocument();
    });

    expect(screen.getByText('Ganjil')).toBeInTheDocument();
    // Chip status dirender sebagai "Status: Lunas" (prefix + nilai).
    expect(screen.getByText(/Lunas/)).toBeInTheDocument();
  });

  it('tab Transkrip & Invoice menampilkan empty state jujur (F29)', async () => {
    pasangFetch({ pembayaran: [] });
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Transkrip & Invoice' })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('tab', { name: 'Transkrip & Invoice' }));

    await waitFor(() => {
      expect(screen.getByText('Belum ada transaksi')).toBeInTheDocument();
    });
  });

  it('menampilkan pesan galat tanpa crash (F29)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Gagal' } }), { status: 500 })),
    );

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });
  });
  it('tab daftarاحية sticky agar tak tersesat saat scroll (F34)', async () => {
    // Halaman profil memuat 3 tab + foto → tinggi > 1 layar. Tablist
    // harus sticky supaya user tak kehilangan konteks saat scroll.
    pasangFetch();
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Beasiswa & Pendidikan' })).toBeInTheDocument();
    });

    // Sticky dipasang pada wrapper di luar `Tabs` & di luar `ModernCard`
    // — `MuiTabs-root` dan `MuiPaper-root` sama-sama punya
    // `overflow: hidden`, yang membuat elemen di dalamnya tak bisa sticky.
    const wrapper = screen.getByTestId('tab-sticky');
    const gaya = getComputedStyle(wrapper);

    expect(gaya.position).toBe('sticky');
    // Tab harus menempel DI BAWAH navbar fixed (59px), bukan tertutupnya.
    expect(gaya.top).toBe('59px');

    // Dan wrapper tak boleh berada di dalam kartu (overflow: hidden).
    expect(wrapper.closest('.MuiPaper-root')).toBeNull();
  });
  it('queryKey halaman dibedakan dari queryKey drawer (F37)', async () => {
    // Halaman & drawer memakai queryKey SAMA (`['siswa-beasiswa', id]`)
    // tapi bentuk parsing berbeda: halaman `apiGet<unknown>` +
    // `sebagaiArray`, drawer `apiGet<BeasiswaBaris[]>`. Kalau keduanya
    // hidup bersamaan (transisi mobile → desktop), cache bisa berisi
    // bentuk berbeda untuk key yang sama.
    //
    // Fix: key halaman memakai awalan berbeda, mis. `['halaman-siswa-…']`.
    pasangFetch();

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <BeasiswaDetailPage siswaId={1} />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Andi Prasetyo/ })).toBeInTheDocument();
    });

    const kunci = queryClient.getQueryCache().getAll().map((q) => q.queryKey);

    // Key halaman tak boleh sama dengan key drawer.
    expect(kunci.some((k) => k[0] === 'siswa-beasiswa')).toBe(false);
    expect(kunci.some((k) => k[0] === 'halaman-siswa-beasiswa')).toBe(true);
  });
  it('tab yang belum diklik tak memicu fetch (F38)', async () => {
    // Halaman memuat 3 tab; tab "Arsip & Dokumen" & "Transkrip & Invoice"
    // belum pernah dibuka saat halaman pertama kali dimuat. Fetch-nya
    // harus LAZY — kalau eager, 3 request terjadi walau user cuma
    // melihat tab "Beasiswa".
    const fetchMock = pasangFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Andi Prasetyo/ })).toBeInTheDocument();
    });

    const dipanggil = fetchMock.mock.calls.map((c) => String(c[0]));

    // Hanya endpoint beasiswa yang boleh terpanggil.
    expect(dipanggil.some((u) => u.includes('/beasiswa'))).toBe(true);
    expect(dipanggil.some((u) => u.includes('/dokumen'))).toBe(false);
    expect(dipanggil.some((u) => u.includes('/pembayaran'))).toBe(false);
  });

  it('tab Arsip & Dokumen memicu fetch saat diklik (F38)', async () => {
    const fetchMock = pasangFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Arsip & Dokumen' })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('tab', { name: 'Arsip & Dokumen' }));

    await waitFor(() => {
      const dipanggil = fetchMock.mock.calls.map((c) => String(c[0]));
      expect(dipanggil.some((u) => u.includes('/dokumen'))).toBe(true);
    });
  });

  it('tab Transkrip & Invoice memicu fetch saat diklik (F38)', async () => {
    const fetchMock = pasangFetch();

    renderHalaman();

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Transkrip & Invoice' })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('tab', { name: 'Transkrip & Invoice' }));

    await waitFor(() => {
      const dipanggil = fetchMock.mock.calls.map((c) => String(c[0]));
      expect(dipanggil.some((u) => u.includes('/pembayaran'))).toBe(true);
    });
  });

  it('menampilkan riwayat transaksi terpisah per jenjang S1 & S2 (F40)', async () => {
    pasangFetch({
      pembayaran: [
        {
          id: 11,
          tahun_akademik: 2024,
          semester: 'Fall',
          jenjang: 'S1',
          total_invoice: 12000,
          invoice_link: 'undergrad_invoice.pdf',
          transcript_link: null,
          status_pembayaran: null,
        },
        {
          id: 12,
          tahun_akademik: 2025,
          semester: 'Spring',
          jenjang: 'S2',
          total_invoice: null,
          invoice_link: 'master_invoice.pdf',
          transcript_link: null,
          status_pembayaran: null,
        },
      ],
      rincian: {
        12: {
          tersedia: true,
          jenis: 'charges',
          total: 9000,
          total_invoice: 9000,
          currency: 'USD',
        },
      },
    });
    renderHalaman();

    await userEvent.click(
      await screen.findByRole('tab', { name: 'Transkrip & Invoice' }),
    );

    await waitFor(() => {
      expect(screen.getAllByTestId('ringkasan-jenjang')).toHaveLength(2);
    });

    const [s1, s2] = screen.getAllByTestId('ringkasan-jenjang');

    // Kepala kelompok menjelaskan jenjang, program, periode, dan jumlah.
    expect(s1.textContent).toContain('S1');
    expect(s1.textContent).toContain('Bachelor');
    expect(s1.textContent).toContain('Universitas Cenderawasih · Teknik Informatika');
    expect(s1.textContent).toContain('Periode beasiswa 2024–2028');
    expect(s1.textContent).toContain('1 semester');
    expect(s1.textContent).toContain('12.000');

    expect(s2.textContent).toContain('S2');
    expect(s2.textContent).toContain('1 semester');
    // Nominal S2 tidak ada di database → dibaca dari teks invoice PDF.
    expect(s2.textContent).toContain('9.000');
    expect(s2.textContent).toContain('1 dari 1 semester');
  });

  it('menandai transaksi yang nama berkasnya menyebut jenjang lain (F40)', async () => {
    pasangFetch({
      pembayaran: [
        {
          id: 21,
          tahun_akademik: 2020,
          semester: 'Summer',
          jenjang: 'S2',
          total_invoice: null,
          invoice_link: 'Rumadas_A_Papuan Undergrad Jayapura W24 T&F.pdf',
          transcript_link: null,
          status_pembayaran: null,
        },
      ],
    });
    renderHalaman();

    await userEvent.click(
      await screen.findByRole('tab', { name: 'Transkrip & Invoice' }),
    );

    await waitFor(() => {
      const catatan = screen.getAllByRole('note').map((n) => n.textContent).join(' ');
      expect(catatan).toContain('Undergraduate');
      expect(catatan).toContain('(S1)');
    });

    const catatan = screen.getAllByRole('note').map((n) => n.textContent).join(' ');
    expect(catatan.toLowerCase()).toContain('nama berkas invoice menyebut');
    expect(catatan).toContain('S2');
  });

  it('tab Arsip & Dokumen mengelompokkan dokumen per jenjang (F40)', async () => {
    pasangFetch({
      dokumen: [
        {
          id: 1,
          ktp: 'KTP-001',
          ferpa: null,
          i20: null,
          passport: null,
          visa: null,
          surat_sponsor: null,
          panduan_kurikulum: null,
          tahun_akademik: '2024/2025',
          transkrip: null,
          link_transkrip: null,
          tanggal_transkrip: null,
          status_transkrip: null,
          invoice: null,
          link_invoice: null,
          tanggal_invoice: null,
          status_invoice: null,
          keterangan: null,
          jenjang: 'S1',
        },
      ],
    });
    renderHalaman();

    await userEvent.click(await screen.findByRole('tab', { name: 'Arsip & Dokumen' }));

    await waitFor(() => {
      expect(screen.getByTestId('ringkasan-jenjang')).toBeInTheDocument();
    });

    const kepala = screen.getByTestId('ringkasan-jenjang');
    expect(kepala.textContent).toContain('S1');
    expect(kepala.textContent).toContain('1 dokumen');
    expect(screen.getByText('KTP-001')).toBeInTheDocument();
  });
});

describe('BeasiswaDetailPage — data lintas tabel', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('mengisi Kab/Kota dari asal_daerah beasiswa dan menandai sumbernya', async () => {
    pasangFetch({
      siswa: { kabkota: null },
      baris: { asal_daerah: 'Kabupaten Mamberamo Raya' },
    });
    renderHalaman();

    await waitFor(() => {
      expect(screen.getByText('Kabupaten Mamberamo Raya')).toBeInTheDocument();
    });

    // Nilai tetap diberi keterangan asalnya, bukan tampil seolah dari siswa.
    expect(screen.getAllByText('dari data beasiswa', { exact: false }).length).toBeGreaterThan(0);
  });

  it('menampilkan panel kelengkapan profil beserta arahan pengisian field kosong', async () => {
    pasangFetch({
      siswa: { nik: '', jkelamin: '', email: '', notelp: '', alamat: '' },
      baris: { nik: '', asal_daerah: null },
    });
    renderHalaman();

    const panel = await screen.findByTestId('kelengkapan-profil');
    // Hanya provinsi & kab/kota (dari siswa) yang terisi → 2/7.
    await waitFor(() => {
      expect(panel.textContent).toContain('2/7 terisi');
    });
    expect(panel.textContent).toContain('No. Telp');
    expect(panel.textContent).toContain('Form peserta');
    expect(panel.textContent).toContain('Jenis Kelamin');
  });

  it('membaca IPK dari berkas transkrip saat kolom IPK beasiswa kosong', async () => {
    pasangFetch({
      baris: { ipk: null },
      unggahan: [
        {
          id: 7,
          tipe: 'Transkrip Nilai',
          jenjang: 'S1',
          tahun_akademik: 2024,
          semester: 'Genap',
          nama_berkas: 'transkrip-2024.pdf',
          nama_asli: 'Transkrip 2024.pdf',
          tipe_berkas: 'application/pdf',
          ukuran_berkas: 204800,
          tanggal_terbit: null,
          tanggal_kadaluarsa: null,
          status: 'Terverifikasi',
          catatan: null,
          ip: 3.5,
          ipk: 3.4,
          diunggah_pada: '2025-01-10T08:00:00.000Z',
        },
      ],
    });
    renderHalaman();

    const panel = await screen.findByTestId('ringkasan-akademik');
    expect(panel.textContent).toContain('3,40');
    expect(panel.textContent).toContain('dari berkas transkrip');
    expect(panel.textContent).toContain('2024/2025 · Genap');
  });

  it('tab Arsip & Dokumen menampilkan berkas terunggah beserta rinciannya', async () => {
    pasangFetch({
      unggahan: [
        {
          id: 9,
          tipe: 'Transkrip Nilai',
          jenjang: 'S2',
          tahun_akademik: 2024,
          semester: 'Ganjil',
          nama_berkas: 'transkrip-s2.pdf',
          nama_asli: 'Transkrip S2.pdf',
          tipe_berkas: 'application/pdf',
          ukuran_berkas: 512000,
          tanggal_terbit: null,
          tanggal_kadaluarsa: null,
          status: null,
          catatan: null,
          ip: null,
          ipk: 3.8,
          diunggah_pada: '2025-02-01T08:00:00.000Z',
        },
      ],
    });
    renderHalaman();

    await userEvent.click(await screen.findByRole('tab', { name: 'Arsip & Dokumen' }));

    const kartu = await screen.findByTestId('kartu-unggahan');
    expect(kartu.textContent).toContain('Transkrip Nilai');
    expect(kartu.textContent).toContain('S2');
    expect(kartu.textContent).toContain('2024/2025');
    expect(kartu.textContent).toContain('Transkrip S2.pdf');
    expect(kartu.textContent).toContain('IPK 3,8');
    // Tidak lagi menampilkan "Belum ada dokumen" saat berkas ada.
    expect(screen.queryByText('Belum ada dokumen')).not.toBeInTheDocument();
  });
});
