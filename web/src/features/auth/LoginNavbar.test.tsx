import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LoginNavbar } from './LoginNavbar';

/**
 * Kontrak navbar halaman login legacy.
 *
 * Legacy `app/views/partials/appheader.php` tetap merender `#topbar`
 * (navbar gelap 59px) di halaman login juga — hanya isinya kosong karena
 * belum login. Web baru memakai komponen kecil khusus login (bukan
 * `AppShell`, karena shell memuat sidebar 250px yang butuh session).
 */
describe('LoginNavbar', () => {
  it('merender logo PSSP dengan tinggi 30px', () => {
    render(<LoginNavbar />);

    const logo = screen.getByAltText('PSSP');
    expect(logo).toBeInTheDocument();
    expect(logo).toHaveAttribute('src', '/images/logo.png');
    expect(logo).toHaveStyle({ height: '30px' });
  });

  it('memakai gradien navbar legacy dengan tinggi 59px', () => {
    render(<LoginNavbar />);

    const navbar = screen.getByTestId('login-navbar');
    expect(navbar).toHaveStyle({ height: '59px' });
    // JSDOM tidak mengurai gradient shorthand, jadi bandingkan nilai
    // `background` yang benar-benar dipakai MUI.
    const style = getComputedStyle(navbar);
    expect(style.background).toContain('linear-gradient');
    expect(style.background).toContain('rgb(4, 81, 155)');
    expect(style.background).toContain('rgb(3, 60, 115)');
    expect(style.background).toContain('rgb(2, 50, 95)');
  });
});
