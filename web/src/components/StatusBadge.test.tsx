import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusBadge } from './StatusBadge';

/**
 * Kontrak StatusBadge:
 * - "Tidak Aktif" → badge-danger,
 * - "Aktif" → badge-primary,
 * - "Wisuda" → badge-success,
 * - nilai kosong tidak merender badge.
 */
describe('StatusBadge', () => {
  it('status Aktif memakai badge-primary', () => {
    render(<StatusBadge value="Aktif" />);
    const badge = screen.getByText('Aktif');
    expect(badge.className).toContain('badge-primary');
  });

  it('status Wisuda memakai badge-success', () => {
    render(<StatusBadge value="Wisuda" />);
    expect(screen.getByText('Wisuda').className).toContain('badge-success');
  });

  it('status Tidak Aktif memakai badge-danger', () => {
    render(<StatusBadge value="Tidak Aktif" />);
    expect(screen.getByText('Tidak Aktif').className).toContain('badge-danger');
  });

  it('nilai kosong tidak merender badge', () => {
    const { container } = render(<StatusBadge value={null} />);
    expect(container.querySelector('.badge')).toBeNull();
  });
});
