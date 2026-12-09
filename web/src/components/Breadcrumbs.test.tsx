import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Breadcrumbs } from './Breadcrumbs';

/**
 * Kontrak Breadcrumbs:
 * - menampilkan label sebelumnya dan nilai aktif,
 * - tautan kembali memakai ikon `arrow_back` legacy,
 * - elemen aktif ditandai `aria-current="page"`.
 */
describe('Breadcrumbs', () => {
  it('menampilkan label sebelumnya dan nilai aktif', () => {
    render(
      <MemoryRouter>
        <Breadcrumbs previous="Search" current="Budi" backTo="/siswa" />
      </MemoryRouter>,
    );

    expect(screen.getByText('Search')).toBeInTheDocument();
    expect(screen.getByText('Budi')).toBeInTheDocument();
  });

  it('nilai aktif ditandai aria-current', () => {
    render(
      <MemoryRouter>
        <Breadcrumbs previous="Search" current="Budi" backTo="/siswa" />
      </MemoryRouter>,
    );

    expect(screen.getByText('Budi').closest('li')).toHaveAttribute('aria-current', 'page');
  });

  it('memakai ikon material arrow_back pada tautan kembali', () => {
    const { container } = render(
      <MemoryRouter>
        <Breadcrumbs previous="Search" current="Budi" backTo="/siswa" />
      </MemoryRouter>,
    );

    const ikon = container.querySelector('span.material-icons');
    expect(ikon?.textContent).toBe('arrow_back');
  });
});
