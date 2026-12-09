import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LegacyPagination } from './LegacyPagination';

/**
 * Kontrak LegacyPagination:
 * - "Records : X of Y" selalu tampil,
 * - select "Page", input "Limit", dan tombol halaman hanya tampil bila
 *   total baris lebih dari satu halaman (paritas `libs/Pagination.php`),
 * - nomor halaman aktif ditandai `aria-current="page"`.
 */
describe('LegacyPagination', () => {
  it('menampilkan jumlah record pada satu halaman', () => {
    const { container } = render(
      <LegacyPagination page={1} limit={100} total={10} onPageChange={() => {}} onLimitChange={() => {}} />,
    );

    // Posisi record = min(page * limit, total) = 10; total record = 10.
    expect(container.querySelector('.record-position')?.textContent).toBe('10');
    expect(container.querySelector('.total-records')?.textContent).toBe('10');
    expect(container.querySelector('.text-primary')?.textContent).toMatch(/Records\s*:\s*10\s*of\s*10/);
  });

  it('tidak merender kontrol halaman bila hanya satu halaman', () => {
    render(
      <LegacyPagination page={1} limit={100} total={10} onPageChange={() => {}} onLimitChange={() => {}} />,
    );

    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: /halaman berikutnya|next/i })).toBeNull();
  });

  it('merender navigasi bila lebih dari satu halaman', () => {
    render(
      <LegacyPagination page={1} limit={100} total={250} onPageChange={() => {}} onLimitChange={() => {}} />,
    );

    expect(screen.getByRole('combobox')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /berikutnya|next/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sebelumnya|previous|prev/i })).toBeInTheDocument();
  });

  it('halaman aktif ditandai aria-current', () => {
    render(
      <LegacyPagination page={2} limit={100} total={250} onPageChange={() => {}} onLimitChange={() => {}} />,
    );

    const aktif = screen.getByRole('button', { name: '2' });
    expect(aktif).toHaveAttribute('aria-current', 'page');
  });

  it('klik nomor halaman memanggil onPageChange', async () => {
    const onPageChange = vi.fn();
    render(
      <LegacyPagination page={1} limit={100} total={250} onPageChange={onPageChange} onLimitChange={() => {}} />,
    );

    await userEvent.click(screen.getByRole('button', { name: '2' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('ubah limit memanggil onLimitChange', async () => {
    const onLimitChange = vi.fn();
    render(
      <LegacyPagination page={1} limit={100} total={250} onPageChange={() => {}} onLimitChange={onLimitChange} />,
    );

    const input = screen.getByRole('spinbutton');
    // `userEvent.clear()` tidak mengubah nilai pada `input[type=number]` jsdom,
    // jadi nilai diisi langsung lewat `fireEvent.change`.
    fireEvent.change(input, { target: { value: '50' } });

    expect(onLimitChange).toHaveBeenCalledWith(50);
  });
});
