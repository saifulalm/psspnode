import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { ProfilSiswaPage } from './ProfilSiswaPage';
import type { PortalProfilData } from './api';

afterEach(() => vi.unstubAllGlobals());

it('hanya mengirim kolom kosong yang diisi, lalu menguncinya setelah tersimpan', async () => {
  const awal: PortalProfilData = {
    siswa: { id: 1, nama: 'Siswa Uji', nik: null, email: 'siswa@pssp.test', notelp: null,
      jkelamin: null, tanggallahir: null, provinsi: 'Papua', kabkota: null, alamat: null, profilephoto: null },
    kelengkapan: { persen: 25, terisi: ['Provinsi'], kosong: ['Alamat'], total: 4 },
    bolehDiubah: ['alamat', 'notelp'],
  };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ data: awal }))
    .mockResolvedValueOnce(Response.json({ data: {
      siswa: { ...awal.siswa, alamat: 'Jalan Sentani 12' },
      kelengkapan: { persen: 50, terisi: ['Provinsi', 'Alamat'], kosong: [], total: 4 },
      bolehDiubah: ['notelp'],
    } }));
  vi.stubGlobal('fetch', fetchMock);
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><MemoryRouter><ProfilSiswaPage /></MemoryRouter></QueryClientProvider>);

  const alamat = await screen.findByRole('textbox', { name: 'Alamat lengkap' });
  expect(screen.getByRole('textbox', { name: 'Provinsi' })).toBeDisabled();
  const user = userEvent.setup();
  await user.type(alamat, '  Jalan Sentani 12  ');
  await user.click(screen.getByRole('button', { name: 'Simpan perubahan' }));

  expect(await screen.findByText(/Profil tersimpan/)).toBeInTheDocument();
  expect(fetchMock).toHaveBeenLastCalledWith('/api/portal/profil', expect.objectContaining({
    method: 'PATCH', body: JSON.stringify({ alamat: 'Jalan Sentani 12' }),
  }));
  expect(alamat).toHaveValue('Jalan Sentani 12');
  expect(alamat).toBeDisabled();
});
