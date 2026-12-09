import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModernTable, type ModernColumn, type ModernTableProps } from './ModernTable';

interface Baris {
  id: number;
  nama: string;
  kota: string | null;
}

const BARIS: Baris[] = [
  { id: 1, nama: 'Andi Prasetyo', kota: 'Jayapura' },
  { id: 2, nama: 'Budi Santoso', kota: null },
];

const KOLOM: ModernColumn<Baris>[] = [
  { field: 'nama', header: 'Nama Siswa', sortable: true },
  { field: 'kota', header: 'Kab/Kota', render: (row) => row.kota ?? '-' },
];

function renderTabel(over: Partial<ModernTableProps<Baris>> = {}) {
  const defaultProps = {
    rows: BARIS,
    columns: KOLOM,
    total: 25,
    page: 1,
    limit: 10,
    sortField: 'nama' as string | null,
    sortDirection: 'asc' as 'asc' | 'desc',
    onPageChange: vi.fn(),
    onLimitChange: vi.fn(),
    onSortChange: vi.fn(),
  };
  const props = { ...defaultProps, ...over };
  const utils = render(<ModernTable {...props} />);
  return { ...utils, ...props };
}

describe('ModernTable modern R11', () => {
  it('merender header & isi baris dengan render kustom', () => {
    renderTabel();
    expect(screen.getByRole('columnheader', { name: /nama siswa/i })).toBeInTheDocument();
    expect(screen.getByText('Andi Prasetyo')).toBeInTheDocument();
    // render kustom: null → dash
    expect(screen.getByText('-')).toBeInTheDocument();
  });

  it('klik header terurut memanggil onSortChange dengan arah berbalik', async () => {
    const user = userEvent.setup();
    const { onSortChange } = renderTabel();

    await user.click(screen.getByRole('columnheader', { name: /nama siswa/i }));
    expect(onSortChange).toHaveBeenCalledWith('nama', 'desc');
  });

  it('klik baris memanggil onRowClick dengan baris tersebut', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    renderTabel({ onRowClick });

    await user.click(screen.getByText('Andi Prasetyo'));
    expect(onRowClick).toHaveBeenCalledWith(BARIS[0]);
  });

  it('menampilkan empty state saat tidak ada baris', () => {
    renderTabel({ rows: [] });
    expect(screen.getByText('Tidak ada data')).toBeInTheDocument();
  });

  it('menampilkan galat dengan role alert', () => {
    renderTabel({ error: 'Gagal memuat' });
    expect(screen.getByRole('alert')).toHaveTextContent('Gagal memuat');
  });

  it('pagination menampilkan rentang & memanggil onPageChange', async () => {
    const user = userEvent.setup();
    const { onPageChange } = renderTabel();

    expect(screen.getByText(/Menampilkan 1–10 dari 25/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Halaman berikutnya' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});
