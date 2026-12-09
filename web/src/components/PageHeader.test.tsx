import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PageHeader } from './PageHeader';

/**
 * Kontrak PageHeader:
 * - judul halaman tampil sebagai heading h4 (semantik legacy `h4.record-title`),
 * - area aksi dari children dirender,
 * - tidak ada deskripsi (legacy tidak punya).
 */
describe('PageHeader', () => {
  it('menampilkan judul halaman sebagai heading level 4', () => {
    render(<PageHeader title="Siswa" />);
    expect(screen.getByRole('heading', { level: 4, name: 'Siswa' })).toBeInTheDocument();
  });

  it('merender area aksi dari children', () => {
    render(
      <PageHeader title="Siswa">
        <button type="button">Cari</button>
      </PageHeader>,
    );
    expect(screen.getByRole('button', { name: 'Cari' })).toBeInTheDocument();
  });

  it('tidak merender elemen deskripsi', () => {
    const { container } = render(<PageHeader title="Siswa" />);
    expect(container.querySelector('.page-description')).toBeNull();
  });
});
