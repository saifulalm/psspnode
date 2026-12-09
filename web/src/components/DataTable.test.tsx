import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataTable, type LegacyColumn } from './DataTable';

/**
 * Kontrak DataTable:
 * - memakai markup `<table>` HTML dengan class legacy, bukan MUI DataGrid,
 * - header tabel memakai gradient primary dan teks putih,
 * - klik header yang sortable memanggil onSortChange,
 * - paginasi memakai komponen legacy.
 */
interface Baris {
  id: number;
  nama: string;
  provinsi: string;
}

const BARIS: Baris[] = [
  { id: 1, nama: 'Budi Santoso', provinsi: 'Papua' },
  { id: 2, nama: 'Citra Dewi', provinsi: 'Jawa Barat' },
];

const KOLOM: LegacyColumn<Baris>[] = [
  { field: 'nama', header: 'Nama', sortable: true },
  { field: 'provinsi', header: 'Provinsi' },
];

describe('DataTable', () => {
  it('merender tabel HTML dengan class legacy', () => {
    const { container } = render(
      <DataTable
        rows={BARIS}
        columns={KOLOM}
        total={2}
        page={1}
        limit={100}
        onPageChange={() => {}}
        onLimitChange={() => {}}
        onSortChange={() => {}}
      />,
    );

    const table = container.querySelector('table');
    expect(table).toBeInTheDocument();
    expect(table?.className).toContain('table-bordered');
    expect(table?.className).toContain('table-striped');
    expect(container.querySelector('.MuiDataGrid-root')).toBeNull();
  });

  it('header memakai kelas bg-primary text-white', () => {
    const { container } = render(
      <DataTable
        rows={BARIS}
        columns={KOLOM}
        total={2}
        page={1}
        limit={100}
        onPageChange={() => {}}
        onLimitChange={() => {}}
        onSortChange={() => {}}
      />,
    );

    const thead = container.querySelector('thead');
    expect(thead?.className).toContain('bg-primary');
    expect(thead?.className).toContain('text-white');
  });

  it('menampilkan seluruh baris dan header kolom', () => {
    render(
      <DataTable
        rows={BARIS}
        columns={KOLOM}
        total={2}
        page={1}
        limit={100}
        onPageChange={() => {}}
        onLimitChange={() => {}}
        onSortChange={() => {}}
      />,
    );

    expect(screen.getByText('Nama')).toBeInTheDocument();
    expect(screen.getByText('Provinsi')).toBeInTheDocument();
    expect(screen.getByText('Budi Santoso')).toBeInTheDocument();
    expect(screen.getByText('Jawa Barat')).toBeInTheDocument();
  });

  it('klik header sortable memanggil onSortChange', async () => {
    const onSortChange = vi.fn();
    render(
      <DataTable
        rows={BARIS}
        columns={KOLOM}
        total={2}
        page={1}
        limit={100}
        onPageChange={() => {}}
        onLimitChange={() => {}}
        onSortChange={onSortChange}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /Nama/ }));
    expect(onSortChange).toHaveBeenCalledWith('nama', 'asc');
  });

  it('header yang sedang aktif terurut desc switching ke asc', async () => {
    const onSortChange = vi.fn();
    render(
      <DataTable
        rows={BARIS}
        columns={KOLOM}
        total={2}
        page={1}
        limit={100}
        sortField="nama"
        sortDirection="desc"
        onPageChange={() => {}}
        onLimitChange={() => {}}
        onSortChange={onSortChange}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: /Nama/ }));
    expect(onSortChange).toHaveBeenCalledWith('nama', 'asc');
  });

  it('merender pesan kosong bila tidak ada baris', () => {
    render(
      <DataTable
        rows={[]}
        columns={KOLOM}
        total={0}
        page={1}
        limit={100}
        emptyText="No record found"
        onPageChange={() => {}}
        onLimitChange={() => {}}
        onSortChange={() => {}}
      />,
    );

    expect(screen.getByText('No record found')).toBeInTheDocument();
  });

  it('merender galat sebagai alert', () => {
    render(
      <DataTable
        rows={[]}
        columns={KOLOM}
        total={0}
        page={1}
        limit={100}
        error="Gagal memuat data"
        onPageChange={() => {}}
        onLimitChange={() => {}}
        onSortChange={() => {}}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Gagal memuat data');
  });
});
