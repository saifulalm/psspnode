import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nProvider, useI18n } from './I18nProvider';
import { LanguageSwitcher } from './LanguageSwitcher';

function Contoh() {
  const { t } = useI18n();
  return (
    <div>
      <p data-testid="judul">{t('rincian.judul')}</p>
      <p data-testid="belum">{t('umum.belumTercatat')}</p>
      <LanguageSwitcher />
    </div>
  );
}

describe('bahasa antarmuka', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = '';
  });

  it('memakai Bahasa Indonesia sebagai default', () => {
    render(
      <I18nProvider>
        <Contoh />
      </I18nProvider>,
    );

    expect(screen.getByTestId('judul').textContent).toBe('Rincian Biaya');
    expect(screen.getByTestId('belum').textContent).toBe('Belum tercatat');
    expect(document.documentElement.lang).toBe('id');
  });

  it('berganti ke English dan menyimpan pilihan', () => {
    render(
      <I18nProvider>
        <Contoh />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'English' }));

    expect(screen.getByTestId('judul').textContent).toBe('Cost Breakdown');
    expect(screen.getByTestId('belum').textContent).toBe('Not recorded yet');
    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem('pssp.bahasa')).toBe('en');
  });

  it('memulihkan bahasa tersimpan saat dimuat ulang', () => {
    window.localStorage.setItem('pssp.bahasa', 'en');

    render(
      <I18nProvider>
        <Contoh />
      </I18nProvider>,
    );

    expect(screen.getByTestId('judul').textContent).toBe('Cost Breakdown');
  });
});
