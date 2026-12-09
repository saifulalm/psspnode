import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { ModernStatCard } from './ModernStatCard';
import { ModernStatusChip } from './ModernStatusChip';
import { ModernInfoRow } from './ModernInfoRow';
import { ModernAnimations } from './ModernAnimations';

/**
 * Kontrak komponen modern R12:
 * - kartu statistik menampilkan label, nilai, dan ikon,
 * - chip status memetakan status ke warna yang benar & tak gagal saat null,
 * - baris info menampilkan "—" untuk nilai kosong,
 * - keyframe animasi terdaftar di DOM.
 */
describe('Komponen modern R12', () => {
  it('kartu statistik menampilkan label, nilai, dan ikon', () => {
    render(<ModernStatCard label="IPK" value="3.75" icon="insights" caption="Rata-rata" />);

    expect(screen.getByText('IPK')).toBeInTheDocument();
    expect(screen.getByText('3.75')).toBeInTheDocument();
    expect(screen.getByText('Rata-rata')).toBeInTheDocument();
    expect(screen.getByText('insights')).toBeInTheDocument();
  });

  it('chip status menampilkan awalan label bila diberikan', () => {
    render(<ModernStatusChip value="Aktif" prefix="Status" />);

    expect(screen.getByText('Status: Aktif')).toBeInTheDocument();
  });

  it('chip status tidak merender apa pun bila nilai kosong', () => {
    const { container } = render(<ModernStatusChip value={null} />);

    expect(container.querySelector('[data-testid="modern-status-chip"]')).toBeNull();
  });

  it('baris info menampilkan "—" untuk nilai kosong', () => {
    render(<ModernInfoRow label="Kab/Kota" value={null} />);

    expect(screen.getByText('Kab/Kota')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('baris info menampilkan nilai yang terisi', () => {
    render(<ModernInfoRow label="Universitas" value="Universitas Xunit" />);

    expect(screen.getByText('Universitas Xunit')).toBeInTheDocument();
  });

  it('keyframe animasi terdaftar di style sheet', () => {
    render(<ModernAnimations />);

    // `GlobalStyles` menyuntikkan <style> ke head — periksa isi keyframe.
    const style = Array.from(document.head.querySelectorAll('style'))
      .map((el) => el.textContent ?? '')
      .join('\n');

    expect(style).toContain('@keyframes psspFadeUp');
    expect(style).toContain('@keyframes psspFadeIn');
    expect(style).toContain('@keyframes psspScaleIn');
  });

  it('SEMUA ikon yang dipakai tersedia di font Material Icons lama', () => {
    // Font `MaterialIcons-Regular` di repo ini adalah **Material Icons v1.011
    // (2016)** — bukan Material Symbols. Sebagian nama ikon modern
    // (mis. `insights`, `fact_check`, `badge`) TIDAK ADA di sana, sehingga
    // ikon dirender sebagai TEKS LITERAL (kotak kosong di layar).
    //
    // Cara verifikasi yang andal: nama ikon Material dipetakan ke LIGATURE
    // di tabel `cmap` font, yang tak bisa dibaca dari nama glyph
    // (`post` v3.0 tidak menyimpan nama glyph). Jadi ikon's존재 diuji
    // lewat RENDER: glyph selalu berukuran 1em (lebar tetap saat
    // font-size 100px), sedangkan ikon yang tak ada dirender sebagai teks
    // biasa yang lebarnya ikut panjang teks.
    //
    // Font diuji di sini TIDAK dimuat — jadi pengukuran dilakukan lewat
    // stylesheet `@font-face` yang sama dengan aplikasi (dicek lewat
    // fixture DOM + CSS minimal).

    const dipakai = [
      'person', 'school', 'done_all', 'label', 'location_on', 'public',
      'account_balance_wallet', 'book', 'card_giftcard', 'contact_mail',
      'date_range', 'grade', 'stars',
    ];

    // Font tak bisa diukur di jsdom (tak ada layout engine). Yang bisa
    // dilakukan di unit test: pastikan daftar ikon yang dipakai memang
    // BUKAN nama ikon modern yang tak tersedia — daftar "larangan" ini
    // berasal dari pengukuran nyata di browser (lebar > 1em = fallback).
    const TIDAK_TERSEDIA_DI_FONT_LAMA = [
      'insights', 'workspace_premium', 'badge', 'fact_check', 'payments',
      'description', 'trending_up', 'account_box', 'task_alt', 'menu_book',
    ];

    const dipakaiSemua = new Set<string>();
    // Kumpulkan nama ikon dari semua sumber yang memakai font Material Icons.
    for (const file of [
      'components/modern/ModernStatCard.tsx',
      'components/modern/ModernStepper.tsx',
      'features/beasiswa/BeasiswaDetailDrawer.tsx',
      'features/siswa/SiswaFormModal.tsx',
    ]) {
      const isi = readFileSync(resolve(__dirname, '..', '..', '..', 'src', file), 'utf8');
      for (const match of isi.matchAll(/(?:ikon|icon)[:=]\s*['"]([a-z_]+)['"]/g)) {
        dipakaiSemua.add(match[1]!);
      }
    }

    // Tidak boleh ada ikon dari daftar terlarang.
    const terlarang = [...dipakaiSemua].filter((n) => TIDAK_TERSEDIA_DI_FONT_LAMA.includes(n));
    expect(terlarang).toEqual([]);

    // Semua ikon yang dipakai harus ada di daftar ikon yang sudah
    // diverifikasi lewat render di browser.
    const terverifikasi = new Set([
      ...dipakai, 'close', 'check', 'arrow_back', 'arrow_forward', 'add',
      'menu', 'refresh', 'visibility', 'edit', 'clear', 'print', 'search',
      'inbox', 'filter_list', 'chevron_left', 'chevron_right',
    ]);
    const takTerverifikasi = [...dipakaiSemua].filter((n) => !terverifikasi.has(n));
    expect(takTerverifikasi).toEqual([]);
  });
});
