import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { SideNav } from './SideNav';
import { NAV_ITEMS } from '@pssp/shared';

/**
 * Kontrak SideNav:
 * - semua item menu dirender beserta submenunya,
 * - ikon memakai kelas `.material-icons` (font ligature, bukan SVG MUI),
 * - item yang sedang aktif ditandai `aria-current="page"`.
 */
describe('SideNav', () => {
  it('merender seluruh item menu', () => {
    render(
      <MemoryRouter>
        <SideNav items={NAV_ITEMS} collapsed={false} activePath="siswa" onNavigate={() => {}} />
      </MemoryRouter>,
    );

    for (const item of NAV_ITEMS) {
      expect(screen.getByText(item.label)).toBeInTheDocument();
    }
  });

  it('merender submenu anak (bukan hanya induk)', () => {
    render(
      <MemoryRouter>
        <SideNav items={NAV_ITEMS} collapsed={false} activePath="siswa" onNavigate={() => {}} />
      </MemoryRouter>,
    );

    // Induk "Arsip & Dokumen" sudah mengarah ke `/dokumen`, jadi child
    // dengan path yang sama dibuang — tak ada "/dokumen" ganda di sidebar.
    expect(screen.getByText('Arsip & Dokumen')).toBeInTheDocument();
    expect(screen.getByText('Upload Dokumen')).toBeInTheDocument();
    expect(screen.queryByText('Link Arsip')).not.toBeInTheDocument();
  });

  it('ikon memakai span material-icons, bukan SVG MUI', () => {
    const { container } = render(
      <MemoryRouter>
        <SideNav items={NAV_ITEMS} collapsed={false} activePath="siswa" onNavigate={() => {}} />
      </MemoryRouter>,
    );

    expect(container.querySelectorAll('span.material-icons').length).toBeGreaterThan(0);
    expect(container.querySelectorAll('svg').length).toBe(0);
  });

  it('item aktif ditandai aria-current', () => {
    render(
      <MemoryRouter>
        <SideNav items={NAV_ITEMS} collapsed={false} activePath="siswa/create" onNavigate={() => {}} />
      </MemoryRouter>,
    );

    const aktif = screen.getByText('Data Entry');
    expect(aktif.closest('a')).toHaveAttribute('aria-current', 'page');
  });

  it('klik item memanggil onNavigate dengan path tanpa slash', async () => {
    const onNavigate = vi.fn();
    render(
      <MemoryRouter>
        <SideNav items={NAV_ITEMS} collapsed={false} activePath="siswa" onNavigate={onNavigate} />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByText('Profil Beasiswa'));
    expect(onNavigate).toHaveBeenCalledWith('beasiswa');
  });

  /**
   * Grouping sidebar: judul kelompok muncul satu kali per kelompok, di atas
   * item pertama kelompok itu. Judul yang sama tak boleh diulang.
   */
  it('merender judul kelompok menu satu kali per kelompok', () => {
    render(
      <MemoryRouter>
        <SideNav items={NAV_ITEMS} collapsed={false} activePath="siswa" onNavigate={() => {}} />
      </MemoryRouter>,
    );

    const judul = screen.getAllByTestId('judul-kelompok-menu');
    const teks = judul.map((el) => el.textContent);

    // Tak ada judul yang sama muncul dua kali.
    expect(new Set(teks).size).toBe(teks.length);

    // Setiap kelompok di nav tampil judulnya.
    const kelompok = NAV_ITEMS.map((item) => item.group).filter(Boolean);
    for (const nama of new Set(kelompok)) {
      expect(teks).toContain(nama);
    }
  });

  it('judul kelompok disembunyikan saat sidebar collapsed', () => {
    render(
      <MemoryRouter>
        <SideNav items={NAV_ITEMS} collapsed activePath="siswa" onNavigate={() => {}} />
      </MemoryRouter>,
    );

    expect(screen.queryAllByTestId('judul-kelompok-menu')).toHaveLength(0);
  });
});
