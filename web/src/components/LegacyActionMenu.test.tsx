import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LegacyActionMenu } from './LegacyActionMenu';

/**
 * Kontrak LegacyActionMenu:
 * - pemicu berupa tombol `menu` (ikon material),
 * - item menu memakai label & ikon legacy,
 * - memilih item memanggil onSelect.
 */
describe('LegacyActionMenu', () => {
  it('memakai pemicu tombol dengan ikon menu', () => {
    const { container } = render(<LegacyActionMenu items={[]} />);
    expect(container.querySelector('span.material-icons')?.textContent).toBe('menu');
  });

  it('merender item menu dengan ikon dan label', async () => {
    render(
      <LegacyActionMenu
        items={[{ label: 'Hapus', icon: 'clear', onSelect: () => {} }]}
      />,
    );

    await userEvent.click(screen.getByRole('button'));
    expect(screen.getByText('Hapus')).toBeInTheDocument();
    expect(screen.getByText('clear')).toBeInTheDocument();
  });

  it('memilih item memanggil onSelect', async () => {
    const onSelect = vi.fn();
    render(
      <LegacyActionMenu
        items={[{ label: 'Edit', icon: 'edit', onSelect }]}
      />,
    );

    await userEvent.click(screen.getByRole('button'));
    await userEvent.click(screen.getByText('Edit'));
    expect(onSelect).toHaveBeenCalled();
  });
});
