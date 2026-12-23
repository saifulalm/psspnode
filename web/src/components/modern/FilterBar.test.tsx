import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FilterBar, type FilterField } from './FilterBar';

const FIELDS: FilterField[] = [
  { name: 'search', label: 'Search' },
  { name: 'status_siswa', label: 'Status Siswa', options: ['Aktif', 'Wisuda'] },
  { name: 'provinsi', label: 'Provinsi', options: ['Papua', 'Maluku'] },
];

/** Util: render FilterBar dengan nilai berstate (controlled sungguhan). */
function renderBar(initial: Record<string, string>, onChange = vi.fn()) {
  const onReset = vi.fn();
  function Harness() {
    const [value, setValue] = useState(initial);
    return (
      <FilterBar
        fields={FIELDS}
        value={value}
        onChange={(name, next) => {
          setValue((prev) => ({ ...prev, [name]: next }));
          onChange(name, next);
        }}
        onReset={onReset}
      />
    );
  }
  const utils = render(<Harness />);
  return { ...utils, onChange, onReset };
}

describe('FilterBar modern R11', () => {
  it('mengirim perubahan nilai field lewat onChange', async () => {
    const user = userEvent.setup();
    const { onChange } = renderBar({ search: '' });

    await user.type(screen.getByLabelText('Search'), 'andi');
    expect(onChange).toHaveBeenCalledWith('search', 'a');
    expect(onChange).toHaveBeenLastCalledWith('search', 'andi');
  });

  it('select memilih opsi dan mengirim onChange', async () => {
    const user = userEvent.setup();
    const { onChange } = renderBar({ status_siswa: '' });

    await user.click(screen.getByLabelText('Status Siswa'));
    await user.click(await screen.findByRole('option', { name: 'Wisuda' }));
    expect(onChange).toHaveBeenLastCalledWith('status_siswa', 'Wisuda');
  });

  it('menampilkan chip filter aktif untuk setiap nilai terisi', () => {
    renderBar({ search: 'andi', status_siswa: 'Aktif', provinsi: '' });

    expect(screen.getByText('Filter aktif: 2')).toBeInTheDocument();
    expect(screen.getByText('Search: andi')).toBeInTheDocument();
    expect(screen.getByText('Status Siswa: Aktif')).toBeInTheDocument();
    expect(screen.queryByText('Provinsi: Papua')).not.toBeInTheDocument();
  });

  it('menghapus chip memanggil onChange dengan nilai kosong', async () => {
    const user = userEvent.setup();
    const { onChange } = renderBar({ search: 'andi', status_siswa: '' });

    await user.click(screen.getByRole('img', { name: 'Hapus filter Search' }));
    expect(onChange).toHaveBeenCalledWith('search', '');
  });

  it('tombol Reset memanggil onReset', async () => {
    const user = userEvent.setup();
    const { onReset } = renderBar({ search: 'x' });

    await user.click(screen.getByRole('button', { name: /reset/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('mode grid: wadah memakai display grid dan field dapat menentukan span', () => {
    const fields: FilterField[] = [
      { name: 'search', label: 'Cari', span: 4 },
      { name: 'provinsi', label: 'Provinsi', options: ['Papua'], span: 2 },
    ];
    const { container } = render(
      <FilterBar
        fields={fields}
        value={{ search: '', provinsi: '' }}
        onChange={vi.fn()}
        onReset={vi.fn()}
        columns={12}
      />,
    );

    // Kontainer field adalah elemen grid (bukan flex-wrap seperti default).
    const grid = container.querySelector('.MuiBox-root > .MuiBox-root') as HTMLElement | null;
    expect(grid).not.toBeNull();
    expect(getComputedStyle(grid as HTMLElement).display).toBe('grid');
    // Span hanya dipasang di breakpoint lg (media query), jadi di jsdom
    // nilai computed-nya kosong — cukup pastikan field ter-render.
    expect(screen.getByLabelText('Cari')).toBeInTheDocument();
    expect(screen.getByLabelText('Provinsi')).toBeInTheDocument();
  });
});
