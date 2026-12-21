import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ForumPage } from './ForumPage';

/**
 * Kontrak UI forum.
 *
 * Forum berbentuk tiga tingkat: indeks kategori → daftar topik → halaman
 * topik. Tes ini mengunci perilaku tiap tingkat: kategori tampil dengan
 * statistik, siswa bisa menulis topik, administrator hanya bisa memoderasi.
 */

/** Pasang `fetch` tiruan; rute dipilih menurut potongan URL yang diminta. */
function pasangFetch(peta: Record<string, unknown>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      for (const [kunci, isi] of Object.entries(peta)) {
        if (url.includes(kunci)) return Response.json(isi);
      }
      return Response.json(
        { error: { code: 'NOT_FOUND', message: `Tidak ada rute ${url}` } },
        { status: 404 },
      );
    }),
  );
}

/** Render forum dengan klien query bersih. */
function bukaForum(admin: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ForumPage admin={admin} />
    </QueryClientProvider>,
  );
}

/** Klik tombol kategori pada indeks (nama unik per kategori). */
async function bukaKategori(nama: string) {
  fireEvent.click(await screen.findByRole('button', { name: nama }));
}

const KATEGORI = {
  '/api/forum/kategori': {
    data: {
      pengaturan: { nama: 'Forum Siswa PSSP', deskripsi: 'Diskusi lintas provinsi.' },
      items: [
        { id: '1', slug: 'umum', nama: 'Umum', deskripsi: 'Diskusi bebas.', urutan: 1,
          jumlah_topik: 0, jumlah_balasan: 0, terbaru: null },
      ],
    },
  },
};

const DAFTAR_KOSONG = {
  '/api/forum/topik': {
    data: { kategori: { id: '1', slug: 'umum', nama: 'Umum', deskripsi: 'Diskusi bebas.' },
      halaman: 1, perHalaman: 20, total: 0, totalHalaman: 1, cari: null, items: [] },
  },
};

afterEach(() => vi.unstubAllGlobals());

it('menampilkan indeks kategori dengan statistik topik dan balasan', async () => {
  pasangFetch({
    '/api/forum/kategori': {
      data: { pengaturan: { nama: 'Forum Siswa PSSP', deskripsi: null },
        items: [{ id: '1', slug: 'beasiswa', nama: 'Beasiswa', deskripsi: 'Info beasiswa.', urutan: 2,
          jumlah_topik: 12, jumlah_balasan: 48, terbaru: null }] },
    },
  });
  bukaForum(false);

  expect(await screen.findByTestId('forum-indeks')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Beasiswa' })).toBeInTheDocument();
  expect(screen.getByText('12')).toBeInTheDocument();
  expect(screen.getByText('48')).toBeInTheDocument();
  expect(screen.getByText('Info beasiswa.')).toBeInTheDocument();
});

it('menampilkan empty state saat belum ada kategori', async () => {
  pasangFetch({ '/api/forum/kategori': { data: { pengaturan: { nama: 'Forum', deskripsi: null }, items: [] } } });
  bukaForum(false);
  expect(await screen.findByText('Belum ada kategori forum')).toBeInTheDocument();
});

it('menampilkan galat ketika forum gagal dimuat', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
    Response.json({ error: { code: 'FORBIDDEN', message: 'Akses ditolak' } }, { status: 403 }),
  ));
  bukaForum(false);
  expect(await screen.findByRole('alert')).toHaveTextContent('Akses ditolak');
});

it('siswa dapat membuka kategori kosong dan melihat form tulis topik', async () => {
  pasangFetch({ ...KATEGORI, ...DAFTAR_KOSONG });
  bukaForum(false);
  await bukaKategori('Umum');

  expect(await screen.findByText('Belum ada topik di kategori ini')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: /Judul topik/ })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Buat topik' })).toBeDisabled();
});

it('administrator dapat membuka kategori tanpa form tulis topik', async () => {
  pasangFetch({ ...KATEGORI, ...DAFTAR_KOSONG });
  bukaForum(true);
  await bukaKategori('Umum');

  expect(await screen.findByText('Belum ada topik di kategori ini')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Buat topik' })).not.toBeInTheDocument();
  expect(screen.queryByRole('textbox', { name: /Judul topik/ })).not.toBeInTheDocument();
});

it('judul forum mengikuti pengaturan dari server', async () => {
  pasangFetch({
    '/api/forum/kategori': {
      data: {
        pengaturan: { nama: 'Forum PSSP Terpadu', deskripsi: 'Diskusi lintas provinsi.' },
        items: [{ id: '1', slug: 'umum', nama: 'Umum', deskripsi: null, urutan: 1,
          jumlah_topik: 0, jumlah_balasan: 0, terbaru: null }],
      },
    },
  });
  bukaForum(false);
  expect(await screen.findByText('Forum PSSP Terpadu')).toBeInTheDocument();
  expect(screen.getByText('Diskusi lintas provinsi.')).toBeInTheDocument();
});

it('administrator melihat panel pengaturan forum, siswa tidak', async () => {
  pasangFetch({ ...KATEGORI, ...DAFTAR_KOSONG });
  bukaForum(true);
  expect(await screen.findByTestId('forum-pengaturan')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Simpan pengaturan' })).toBeEnabled();
  // Kategori dapat diubah administrator.
  expect(screen.getByRole('textbox', { name: /Nama kategori \(umum\)/ })).toBeInTheDocument();
});

it('siswa tidak melihat panel pengaturan forum', async () => {
  pasangFetch({ ...KATEGORI, ...DAFTAR_KOSONG });
  bukaForum(false);
  await screen.findByTestId('forum-indeks');
  expect(screen.queryByTestId('forum-pengaturan')).not.toBeInTheDocument();
});

it('kotak pencarian topik mengirim kata kunci ke server', async () => {
  const panggilan: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      panggilan.push(url);
      if (url.includes('/api/forum/kategori')) return Response.json(KATEGORI['/api/forum/kategori']);
      return Response.json(DAFTAR_KOSONG['/api/forum/topik']);
    }),
  );
  bukaForum(false);
  await bukaKategori('Umum');

  const kotak = await screen.findByRole('textbox', { name: 'Cari topik' });
  fireEvent.change(kotak, { target: { value: 'beasiswa' } });
  await vi.waitFor(() => {
    expect(panggilan.some((url) => url.includes('cari=beasiswa'))).toBe(true);
  });
});

it('daftar kosong saat mencari menjelaskan tidak ada judul yang cocok', async () => {
  pasangFetch({ ...KATEGORI, ...DAFTAR_KOSONG });
  bukaForum(false);
  await bukaKategori('Umum');
  fireEvent.change(await screen.findByRole('textbox', { name: 'Cari topik' }), {
    target: { value: 'zzz' },
  });
  expect(await screen.findByText('Tidak ada topik yang cocok')).toBeInTheDocument();
});

it('administrator melihat tombol sematkan dan kunci pada daftar topik', async () => {
  pasangFetch({
    ...KATEGORI,
    '/api/forum/topik': {
      data: {
        kategori: { id: '1', slug: 'umum', nama: 'Umum', deskripsi: null },
        halaman: 1, perHalaman: 20, total: 1, totalHalaman: 1, cari: null,
        items: [{ id: '9', judul: 'Topik penting', penulis: 'Siswa', created_at: new Date().toISOString(),
          jumlah_balasan: 0, dipin: false, dikunci: false }],
      },
    },
  });
  bukaForum(true);
  await bukaKategori('Umum');
  expect(await screen.findByRole('button', { name: 'Sematkan' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Kunci' })).toBeEnabled();
});
