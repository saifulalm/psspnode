import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ForumPage } from './ForumPage';

function bukaForum(admin: boolean, response: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ForumPage admin={admin} /></QueryClientProvider>);
}

afterEach(() => vi.unstubAllGlobals());

it('siswa bisa menulis topik saat daftar kosong', async () => {
  bukaForum(false, Response.json({ data: { items: [], nextCursor: null } }));
  expect(await screen.findByText('Belum ada topik.')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: /Judul topik/ })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Buat topik' })).toBeDisabled();
});

it('administrator bisa menyembunyikan topik, bukan menulis', async () => {
  bukaForum(true, Response.json({ data: { items: [{ id: '1', judul: 'Beasiswa', isi: 'Diskusi',
    penulis: 'Siswa A', created_at: '2026-12-19T00:00:00Z' }], nextCursor: null } }));
  expect(await screen.findByRole('button', { name: 'Sembunyikan topik' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Buat topik' })).not.toBeInTheDocument();
});

it('menampilkan galat ketika forum gagal dimuat', async () => {
  bukaForum(false, Response.json({ error: { code: 'FORBIDDEN', message: 'Akses ditolak' } }, { status: 403 }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Akses ditolak');
});
