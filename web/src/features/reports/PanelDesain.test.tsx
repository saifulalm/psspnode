import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PanelField, ShelfZona } from './PanelDesain';
import type { FieldReport, FilterReport, MetrikReport, SkemaDataset } from './reportData';

/**
 * Uji panel desain R29.
 *
 * Yang diuji adalah PERILAKU UI yang tak tercakup helper murni:
 * - field tampil berkelompok dan bisa dicari;
 * - klik field membuka menu zona dan memanggil `onTambah`;
 * - zona menampilkan chip, menghitung batas, dan memanggil handler hapus;
 * - field yang sudah penuh zonanya ditandai nonaktif.
 */

/** Field dimensi. */
const F_PROVINSI: FieldReport = {
  field: 'provinsi',
  alamat: 'provinsi',
  sumber: 'beasiswa',
  sumberLabel: 'Beasiswa',
  sumberLabelEn: 'Scholarship',
  sisi: 'native',
  kolom: 'provinsi',
  klasifikasi: 'dimensi',
  tipe: 'teks',
  label: 'Provinsi',
  labelEn: 'Province',
  agregat: [],
};

/** Field dimensi kedua (tabel relasi). */
const F_KABKOTA: FieldReport = {
  ...F_PROVINSI,
  field: 'kabkota',
  alamat: 'siswa.kabkota',
  sisi: 'naik',
  label: 'Kabupaten/Kota',
  labelEn: 'City/Regency',
  kolom: 'kabkota',
};

/** Field metrik. */
const F_IPK: FieldReport = {
  field: 'ipk',
  alamat: 'ipk',
  sumber: 'beasiswa',
  sumberLabel: 'Beasiswa',
  sumberLabelEn: 'Scholarship',
  sisi: 'native',
  kolom: 'ipk',
  klasifikasi: 'metrik',
  tipe: 'angka',
  label: 'IPK',
  labelEn: 'GPA',
  agregat: ['sum', 'avg'],
};

/** Skema uji. */
const SKEMA: SkemaDataset = {
  kunci: 'beasiswa',
  label: 'Beasiswa',
  labelEn: 'Scholarship',
  scope: 'relasi',
  basis: 'baris',
  dimensi: [F_PROVINSI, F_KABKOTA],
  metrik: [F_IPK],
  filter: [F_PROVINSI, F_KABKOTA, F_IPK],
  geografi: ['provinsi'],
};

/** Props ShelfZona dengan default kosong. */
function propsShelf(override: Partial<Parameters<typeof ShelfZona>[0]> = {}) {
  return {
    skema: SKEMA,
    dimensi: [] as string[],
    kolom: [] as string[],
    metrik: [] as MetrikReport[],
    filter: [] as FilterReport[],
    onJatuhkan: vi.fn(),
    onGantiDimensi: vi.fn(),
    onGantiKolom: vi.fn(),
    onGantiMetrik: vi.fn(),
    onGantiFilter: vi.fn(),
    onMuatNilai: vi.fn(async () => ['Papua', 'Jawa Barat']),
    ...override,
  };
}

describe('PanelField', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('menampilkan field per tabel dan menyembunyikan field yang tak bisa dipakai', async () => {
    render(
      <PanelField
        skema={SKEMA}
        zonaPenuh={[]}
        terpakai={() => []}
        onTambah={vi.fn()}
      />,
    );

    // Field native → kelompok "beasiswa"; field relasi → kelompok "siswa".
    const daftar = screen.getByTestId('daftar-field');
    expect(within(daftar).getByText('beasiswa')).toBeInTheDocument();
    expect(within(daftar).getByText('siswa')).toBeInTheDocument();
    expect(screen.getByTestId('field-provinsi')).toBeInTheDocument();
    expect(screen.getByTestId('field-ipk')).toBeInTheDocument();
  });

  it('menyaring field lewat kotak pencarian', async () => {
    const pengguna = userEvent.setup();
    render(
      <PanelField skema={SKEMA} zonaPenuh={[]} terpakai={() => []} onTambah={vi.fn()} />,
    );

    await pengguna.type(screen.getByLabelText('Cari field…'), 'kab');

    expect(screen.getByTestId('field-siswa.kabkota')).toBeInTheDocument();
    expect(screen.queryByTestId('field-ipk')).not.toBeInTheDocument();
    expect(screen.queryByTestId('field-provinsi')).not.toBeInTheDocument();
  });

  it('klik field membuka menu zona dan memanggil onTambah', async () => {
    const pengguna = userEvent.setup();
    const onTambah = vi.fn();
    render(
      <PanelField
        skema={SKEMA}
        zonaPenuh={[]}
        terpakai={() => []}
        onTambah={onTambah}
      />,
    );

    await pengguna.click(screen.getByTestId('field-provinsi'));
    // Metrik tak boleh masuk zona Baris ⇒ hanya Baris/Kolom/Filter ditawarkan.
    await pengguna.click(screen.getByText('Tambah ke Baris'));

    expect(onTambah).toHaveBeenCalledWith('provinsi', 'baris');
  });

  it('metrik hanya menawarkan zona Nilai dan Filter', async () => {
    const pengguna = userEvent.setup();
    const onTambah = vi.fn();
    render(
      <PanelField skema={SKEMA} zonaPenuh={[]} terpakai={() => []} onTambah={onTambah} />,
    );

    await pengguna.click(screen.getByTestId('field-ipk'));

    expect(screen.queryByText('Tambah ke Baris')).not.toBeInTheDocument();
    expect(screen.getByText('Tambah ke Nilai')).toBeInTheDocument();
    expect(screen.getByText('Tambah ke Filter')).toBeInTheDocument();
  });

  it('menandai field nonaktif saat semua zonanya penuh', () => {
    render(
      <PanelField
        skema={SKEMA}
        zonaPenuh={['baris', 'kolom', 'filter']}
        terpakai={() => []}
        onTambah={vi.fn()}
      />,
    );

    expect(screen.getByTestId('field-provinsi')).toBeDisabled();
    // Metrik masih punya zona Nilai yang belum penuh.
    expect(screen.getByTestId('field-ipk')).not.toBeDisabled();
  });

  it('menampilkan badge zona yang sedang memakai field', () => {
    render(
      <PanelField
        skema={SKEMA}
        zonaPenuh={[]}
        terpakai={(alamat) => (alamat === 'provinsi' ? ['baris', 'filter'] : [])}
        onTambah={vi.fn()}
      />,
    );

    const tombol = screen.getByTestId('field-provinsi');
    expect(within(tombol).getByTitle('Dipakai di Baris')).toBeInTheDocument();
    expect(within(tombol).getByTitle('Dipakai di Filter')).toBeInTheDocument();
  });

  it('menu tak menawarkan zona yang sudah memuat field itu', async () => {
    const pengguna = userEvent.setup();
    render(
      <PanelField
        skema={SKEMA}
        zonaPenuh={[]}
        terpakai={(alamat) => (alamat === 'provinsi' ? ['baris'] : [])}
        onTambah={vi.fn()}
      />,
    );

    await pengguna.click(screen.getByTestId('field-provinsi'));

    expect(screen.queryByText('Tambah ke Baris')).not.toBeInTheDocument();
    expect(screen.getByText('Tambah ke Kolom')).toBeInTheDocument();
    expect(screen.getByText('Tambah ke Filter')).toBeInTheDocument();
  });
});

describe('ShelfZona', () => {
  it('menampilkan empat zona dengan penghitung kapasitas', () => {
    render(<ShelfZona {...propsShelf()} />);

    expect(within(screen.getByTestId('zona-baris')).getByText('0/2')).toBeInTheDocument();
    expect(within(screen.getByTestId('zona-kolom')).getByText('0/1')).toBeInTheDocument();
    expect(within(screen.getByTestId('zona-nilai')).getByText('0/4')).toBeInTheDocument();
    expect(within(screen.getByTestId('zona-filter')).getByText('0/20')).toBeInTheDocument();
    expect(screen.getAllByText('Seret field ke sini')).toHaveLength(4);
  });

  it('menampilkan chip field dan memanggil onGantiDimensi saat dihapus', async () => {
    const pengguna = userEvent.setup();
    const onGantiDimensi = vi.fn();
    render(<ShelfZona {...propsShelf({ dimensi: ['provinsi'], onGantiDimensi })} />);

    const zona = screen.getByTestId('zona-baris');
    expect(within(zona).getByText('Provinsi')).toBeInTheDocument();

    await pengguna.click(within(zona).getByTestId('CancelIcon'));
    expect(onGantiDimensi).toHaveBeenCalledWith([]);
  });

  it('menerima field yang dijatuhkan pada zona', () => {
    const onJatuhkan = vi.fn();
    render(<ShelfZona {...propsShelf({ onJatuhkan })} />);

    const data = new Map<string, string>([['application/x-pssp-field', 'ipk']]);
    const event = new Event('drop', { bubbles: true }) as Event & {
      dataTransfer: unknown;
    };
    event.dataTransfer = {
      getData: (tipe: string) => data.get(tipe) ?? '',
      dropEffect: 'none',
    };
    screen.getByTestId('zona-nilai').dispatchEvent(event);

    expect(onJatuhkan).toHaveBeenCalledWith('ipk', 'nilai');
  });

  it('menampilkan metrik dengan dropdown agregasi dari metadata field', () => {
    render(
      <ShelfZona
        {...propsShelf({ metrik: [{ field: 'ipk', agregat: 'avg' }] })}
      />,
    );

    const zona = screen.getByTestId('zona-nilai');
    expect(within(zona).getByText('IPK')).toBeInTheDocument();
    expect(within(zona).getByText('rata-rata')).toBeInTheDocument();
    expect(within(zona).getByText('1/4')).toBeInTheDocument();
  });

  it('metrik _baris tampil sebagai label i18n, bukan nama field mentah', () => {
    render(
      <ShelfZona {...propsShelf({ metrik: [{ field: '_baris', agregat: 'count' }] })} />,
    );

    const zona = screen.getByTestId('zona-nilai');
    expect(within(zona).getByText('Jumlah baris')).toBeInTheDocument();
    expect(within(zona).queryByText('_baris')).not.toBeInTheDocument();
  });

  it('menampilkan filter dengan operator dan kolom nilai', () => {
    render(
      <ShelfZona
        {...propsShelf({
          filter: [{ field: 'provinsi', op: 'contains', value: 'Pap' }],
        })}
      />,
    );

    const zona = screen.getByTestId('zona-filter');
    expect(within(zona).getByText('mengandung')).toBeInTheDocument();
    expect(within(zona).getByDisplayValue('Pap')).toBeInTheDocument();
  });
});
