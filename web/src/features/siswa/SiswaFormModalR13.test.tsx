import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SiswaFormModal } from './SiswaFormModal';

/**
 * Kontrak R13 — wizard peserta:
 * - langkah 1 punya area UNGGAH FOTO (bukan cuma input URL),
 * - mode JENJANG GANDA bisa diaktifkan dan menambah field kelompok 2,
 * - ringkasan langkah 3 menampilkan jenjang kedua kalau terisi,
 * - berkas foto terpilih diteruskan ke pemanggil lewat `__fotoFile`.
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

/** Berkas PNG 1×1 piksel yang sah. */
const PNG_SIKIL = new File(
  [
    new Uint8Array(
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64',
      ),
    ),
  ],
  'foto.png',
  { type: 'image/png' },
);

describe('SiswaFormModal — R13 (upload foto & jenjang ganda)', () => {
  it('langkah 1 menampilkan area unggah foto', async () => {
    renderModal();

    await screen.findByRole('dialog');
    expect(screen.getByTestId('file-upload-profilephoto')).toBeInTheDocument();
  });

  it('langkah 1 tetap menyediakan input URL foto sebagai fallback', async () => {
    renderModal();

    await screen.findByRole('dialog');
    expect(screen.getByLabelText(/tautan URL foto/i)).toBeInTheDocument();
  });

  it('memilih berkas foto menandai berkas terpilih', async () => {
    renderModal();

    await screen.findByRole('dialog');
    const input = document.querySelector(
      '[data-testid="file-upload-profilephoto"] input[type="file"]',
    ) as HTMLInputElement;
    expect(input).not.toBeNull();

    await userEvent.upload(input, PNG_SIKIL);

    await waitFor(() => {
      expect(screen.getByText('foto.png')).toBeInTheDocument();
    });
  });

  it('langkah 2 menampilkan sakelar jenjang kedua', async () => {
    renderModal();

    await screen.findByRole('dialog');
    await userEvent.type(screen.getByLabelText(/^nama/i), 'Budi Santoso');
    await userEvent.type(screen.getByLabelText(/email/i), 'budi@example.com');
    await userEvent.type(screen.getByLabelText(/provinsi/i), 'Papua');
    await userEvent.click(screen.getByRole('button', { name: /lanjut/i }));

    await waitFor(() => {
      expect(screen.getByLabelText(/tambah jenjang kedua/i)).toBeInTheDocument();
    });
  });

  it('menyalakan jenjang kedua memunculkan field kelompok kedua', async () => {
    renderModal();

    await screen.findByRole('dialog');
    await userEvent.type(screen.getByLabelText(/^nama/i), 'Budi Santoso');
    await userEvent.type(screen.getByLabelText(/email/i), 'budi@example.com');
    await userEvent.type(screen.getByLabelText(/provinsi/i), 'Papua');
    await userEvent.click(screen.getByRole('button', { name: /lanjut/i }));

    const sakelar = await screen.findByLabelText(/tambah jenjang kedua/i);
    await userEvent.click(sakelar);

    await waitFor(() => {
      // Field kelompok kedua punya prefix `kedua_` pada id-nya.
      expect(document.querySelector('#field-kedua_universitas')).not.toBeNull();
      expect(document.querySelector('#field-kedua_jenjang_pendidikan')).not.toBeNull();
    });
  });

  it('onSubmit membawa kelompok jenjang kedua', async () => {
    const onSubmit = vi.fn();
    renderModal({ onSubmit });

    await screen.findByRole('dialog');
    await userEvent.type(screen.getByLabelText(/^nama/i), 'Budi Santoso');
    await userEvent.type(screen.getByLabelText(/email/i), 'budi@example.com');
    await userEvent.type(screen.getByLabelText(/provinsi/i), 'Papua');
    await userEvent.click(screen.getByRole('button', { name: /lanjut/i }));

    // Isi field wajib kelompok 1 (label teks PERSIS — regex longgar akan
    // ambigu dengan "Rekening Universitas").
    await userEvent.type(await screen.findByLabelText(/^Universitas \*$/), 'Universitas Xunit');
    await userEvent.type(screen.getByLabelText(/^Jurusan \*$/), 'Teknik Informatika');
    await userEvent.type(screen.getByLabelText(/^Negara \*$/), 'Australia');
    await userEvent.type(screen.getByLabelText(/^Negara Bagian \*$/), 'Victoria');

    // Aktifkan jenjang kedua lalu isi salah satu field-nya.
    await userEvent.click(await screen.findByLabelText(/tambah jenjang kedua/i));
    const keduaUniversitas = await screen.findByLabelText(/^Universitas$/, {
      selector: '#field-kedua_universitas',
    });
    await userEvent.type(keduaUniversitas, 'Universitas Melbourne');

    // Lanjut ke langkah tinjau & simpan.
    await userEvent.click(screen.getByRole('button', { name: /^tinjau$/i }));
    await waitFor(() => {
      // Kartu ringkasan jenjang kedua muncul kalau kelompok 2 terisi.
      expect(screen.getByText('Data Beasiswa — Jenjang Kedua')).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalled();
    });

    const nilai = onSubmit.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(nilai.kedua_universitas).toBe('Universitas Melbourne');
  });

  it('berkas foto terpilih diteruskan lewat __fotoFile', async () => {
    const onSubmit = vi.fn();
    renderModal({ onSubmit });

    await screen.findByRole('dialog');

    const input = document.querySelector(
      '[data-testid="file-upload-profilephoto"] input[type="file"]',
    ) as HTMLInputElement;
    await userEvent.upload(input, PNG_SIKIL);

    await userEvent.type(screen.getByLabelText(/^nama/i), 'Budi Santoso');
    await userEvent.type(screen.getByLabelText(/email/i), 'budi@example.com');
    await userEvent.type(screen.getByLabelText(/provinsi/i), 'Papua');
    await userEvent.click(screen.getByRole('button', { name: /lanjut/i }));

    await userEvent.type(await screen.findByLabelText(/^Universitas \*$/), 'Universitas Xunit');
    await userEvent.type(screen.getByLabelText(/^Jurusan \*$/), 'Teknik Informatika');
    await userEvent.type(screen.getByLabelText(/^Negara \*$/), 'Australia');
    await userEvent.type(screen.getByLabelText(/^Negara Bagian \*$/), 'Victoria');
    await userEvent.click(screen.getByRole('button', { name: /tinjau/i }));
    await userEvent.click(screen.getByRole('button', { name: /simpan/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalled();
    });

    const nilai = onSubmit.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(nilai.__fotoFile).toBeInstanceOf(File);
  });
});
