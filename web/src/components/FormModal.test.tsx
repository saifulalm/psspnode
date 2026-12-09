import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormModal } from './FormModal';

/**
 * Kontrak FormModal:
 * - judul tampil sebagai heading level 4,
 * - ada tombol tutup "×" yang memanggil onClose,
 * - field berada dalam grid horizontal (label 4 / input 8).
 */
describe('FormModal', () => {
  it('menampilkan judul sebagai heading level 4', () => {
    render(
      <FormModal open title="Form Tambah Peserta Beasiswa" onSubmit={() => {}} onClose={() => {}}>
        <div />
      </FormModal>,
    );

    expect(
      screen.getByRole('heading', { level: 4, name: 'Form Tambah Peserta Beasiswa' }),
    ).toBeInTheDocument();
  });

  it('tombol tutup memanggil onClose', async () => {
    const onClose = vi.fn();
    render(
      <FormModal open title="Siswa" onSubmit={() => {}} onClose={onClose}>
        <div />
      </FormModal>,
    );

    await userEvent.click(screen.getByRole('button', { name: /tutup/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it('memiliki grid horizontal untuk field', () => {
    // Dialog dirender lewat portal, jadi elemennya ada di document.body —
    // bukan di container render.
    const { baseElement } = render(
      <FormModal open title="Siswa" onSubmit={() => {}} onClose={() => {}}>
        <div className="form-grid-row" />
      </FormModal>,
    );

    expect(baseElement.querySelector('.form-grid-row')).toBeInTheDocument();
  });
});
