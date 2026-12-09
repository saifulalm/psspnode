import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { InfoLayout } from './InfoLayout';

/**
 * Kontrak layout `info_layout.php` legacy.
 *
 * Yang diuji: navbar gelap fixed (59px), logo, dan footer `appfooter.php`.
 * Layout ini dipakai modul password manager — BUKAN `AppShell` (sidebar
 * 250px butuh session, sedangkan halaman ini terbuka untuk tamu).
 */
describe('InfoLayout', () => {
  it('navbar gelap setinggi 59px dengan gradien Cerulean gelap', () => {
    render(
      <InfoLayout>
        <p>isi</p>
      </InfoLayout>,
    );

    const navbar = screen.getByTestId('info-navbar');
    expect(navbar).toHaveStyle({ height: '59px' });
    expect(navbar).toHaveStyle({ position: 'fixed', top: '0px' });

    // JSDOM tidak mengurai shorthand `background` — bandingkan
    // `backgroundImage` per-property (pelajaran R7).
    const gaya = getComputedStyle(navbar);
    expect(gaya.backgroundImage).toBe(
      'linear-gradient(rgb(4, 81, 155), rgb(3, 60, 115) 60%, rgb(2, 50, 95))',
    );
  });

  it('body digeser 50px oleh padding-top legacy', () => {
    render(
      <InfoLayout>
        <p>isi</p>
      </InfoLayout>,
    );

    expect(screen.getByTestId('info-body')).toHaveStyle({ paddingTop: '50px' });
  });

  it('menampilkan logo navbar setinggi 30px', () => {
    render(
      <InfoLayout>
        <p>isi</p>
      </InfoLayout>,
    );

    const logo = screen.getByAltText('PSSP');
    expect(logo).toHaveAttribute('src', '/images/logo.png');
    expect(logo).toHaveStyle({ height: '30px' });
  });

  it('footer memuat copyright versi legacy', () => {
    render(
      <InfoLayout>
        <p>isi</p>
      </InfoLayout>,
    );

    const footer = screen.getByTestId('info-footer');
    expect(footer).toHaveTextContent(/All Rights Reserved \| © BUP@PSSP 2024/i);
    expect(footer).toHaveTextContent(/Ver\.2\.0/);
  });

  it('merender children di dalam area konten', () => {
    render(
      <InfoLayout>
        <p>Konten_RESET</p>
      </InfoLayout>,
    );

    expect(screen.getByText('Konten_RESET')).toBeInTheDocument();
  });
});
