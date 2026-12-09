import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SiswaFormModal } from './SiswaFormModal';

/**
 * Kontrak SiswaFormModal — redesign R12 (wizard 3 langkah):
 * - judul tetap "Form Tambah Peserta Beasiswa" (parity label),
 * - langkah-langkah terlihat sebagai stepper,
 * - navigasi langkah: isi biodata → lanjut → isi data beasiswa → simpan,
 * - validasi zod tetap bekerja per field,
 * - submit tidak dipanggil bila field wajib kosong,
 * - mode edit memakai judul "Form Edit Peserta Beasiswa".
 */

/**
 * Render modal dengan provider lengkap.
 *
 * @param props Props tambahan untuk `SiswaFormModal`.
 */
function renderModal(props: Partial<React.ComponentProps<typeof SiswaFormModal>> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <SiswaFormModal open onSubmit={() => {}} onClose={() => {}} {...props} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('SiswaFormModal — wizard R12', () => {
  it('menampilkan judul "Form Tambah Peserta Beasiswa"', async () => {
    renderModal();

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Form Tambah Peserta Beasiswa')).toBeInTheDocument();
  });

  it('menampilkan nama langkah wizard', async () => {
    renderModal();

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Data Peserta')).toBeInTheDocument();
    expect(within(dialog).getByText('Data Beasiswa')).toBeInTheDocument();
  });

  it('langkah 1 menampilkan field biodata & menandai field wajib', async () => {
    const { baseElement } = renderModal();

    await screen.findByRole('dialog');
    expect(baseElement.querySelectorAll('.required-mark').length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/^nama/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/provinsi/i)).toBeInTheDocument();
  });

  it('validasi menampilkan pesan bila nama kosong', async () => {
    renderModal();

    await screen.findByRole('dialog');
    await userEvent.click(screen.getByRole('button', { name: /simpan/i }));

    expect(await screen.findByText(/nama wajib diisi/i)).toBeInTheDocument();
  });

  it('langkah 1 bisa diisi lalu pindah ke langkah Data Beasiswa', async () => {
    renderModal();

    await screen.findByRole('dialog');
    await userEvent.type(screen.getByLabelText(/^nama/i), 'Budi Santoso');
    await userEvent.type(screen.getByLabelText(/email/i), 'budi@example.com');
    await userEvent.type(screen.getByLabelText(/provinsi/i), 'Papua');

    await userEvent.click(screen.getByRole('button', { name: /lanjut/i }));

    // PENTING: pakai label yang TEKSNYA PERSIS. Label "Rekening
    // Universitas" juga memuat kata "universitas", sehingga regex
    // `/universitas/i` cocok ke DUA input → ambigu.
    expect(await screen.findByLabelText(/^Universitas \*$/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Jurusan \*$/)).toBeInTheDocument();
  });

  it('mengirim onSubmit dengan data peserta dan beasiswa', async () => {
    const onSubmit = vi.fn();
    renderModal({ onSubmit });

    await screen.findByRole('dialog');
    await userEvent.type(screen.getByLabelText(/^nama/i), 'Budi Santoso');
    await userEvent.type(screen.getByLabelText(/email/i), 'budi@example.com');
    await userEvent.type(screen.getByLabelText(/provinsi/i), 'Papua');

    await userEvent.click(screen.getByRole('button', { name: /lanjut/i }));

    await userEvent.type(await screen.findByLabelText(/^Universitas \*$/), 'Universitas Xunit');
    await userEvent.type(screen.getByLabelText(/^IPK$/), '3.5');

    await userEvent.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    const nilai = onSubmit.mock.calls[0]![0] as Record<string, unknown>;
    expect(nilai.nama).toBe('Budi Santoso');
    expect(nilai.provinsi).toBe('Papua');
    expect(nilai.universitas).toBe('Universitas Xunit');
    expect(nilai.ipk).toBe('3.5');
  });

  it('mode edit menampilkan judul "Form Edit Peserta Beasiswa"', async () => {
    renderModal({
      initialValues: { id: 7, nama: 'Siti Aminah', email: 'siti@example.com' },
    });

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Form Edit Peserta Beasiswa')).toBeInTheDocument();
  });
});
