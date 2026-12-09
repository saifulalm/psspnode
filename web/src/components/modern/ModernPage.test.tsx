import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ModernPage } from './ModernPage';
import { ModernPageHeader } from './ModernPageHeader';
import { ModernCard } from './ModernCard';

/**
 * Kontrak komponen dasar modern R11:
 * - `ModernPage` membungkus konten dengan font stack modern,
 * - `ModernPageHeader` memakai heading semantik + subtitle + slot aksi,
 * - `ModernCard` punya border tipis `#E5E8EC` & radius 10.
 */
describe('komponen dasar modern R11', () => {
  it('ModernPage merender anaknya dengan font modern', () => {
    const { getByTestId, getByText } = render(
      <ModernPage>
        <p>Isi halaman</p>
      </ModernPage>,
    );
    expect(getByText('Isi halaman')).toBeInTheDocument();
    const style = window.getComputedStyle(getByTestId('modern-page'));
    expect(style.fontFamily).toContain('Segoe UI');
    expect(style.background).toContain('245'); // #F5F7F9 → rgb(245, 247, 249)
  });

  it('ModernPageHeader menampilkan judul, subtitle, dan aksi', () => {
    render(
      <ModernPageHeader
        title="Profil Beasiswa"
        subtitle="Data penerima beasiswa"
        actions={<button type="button">Tambah</button>}
      />,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Profil Beasiswa' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Data penerima beasiswa')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tambah' })).toBeInTheDocument();
  });

  it('ModernCard menampilkan judul, anak, dan gaya kartu modern', () => {
    const { getByRole, getByText, container } = render(
      <ModernCard title="Status Siswa">
        <span>Konten chart</span>
      </ModernCard>,
    );
    expect(getByRole('heading', { level: 2, name: 'Status Siswa' })).toBeInTheDocument();
    expect(getByText('Konten chart')).toBeInTheDocument();
    const card = container.querySelector('.MuiCard-root');
    expect(card).not.toBeNull();
    const style = window.getComputedStyle(card as Element);
    expect(style.borderTopWidth).toBe('1px');
    expect(style.borderTopColor).toBe('rgb(229, 232, 236)'); // #E5E8EC
    expect(style.borderTopLeftRadius).toBe('10px');
  });
});
