import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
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
    render(<ModernStatCard label="IPK" value="3.75" icon="trending_up" caption="Rata-rata" />);

    expect(screen.getByText('IPK')).toBeInTheDocument();
    expect(screen.getByText('3.75')).toBeInTheDocument();
    expect(screen.getByText('Rata-rata')).toBeInTheDocument();
    expect(screen.getByText('trending_up')).toBeInTheDocument();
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
    // (mis. `insights`, `bar_chart`, `groups`) TIDAK ADA di sana, sehingga
    // ikon dirender sebagai TEKS LITERAL (kata di layar), bukan glyph.
    //
    // Cara verifikasi yang andal: ukur lebar glyph di BROWSER dengan font
    // termuat — ikon yang ada selalu 1em (lebar 24px pada font-size 24px),
    // sedangkan nama yang tak ada dirender sebagai teks biasa yang lebarnya
    // ikut panjang kata. jsdom tak punya layout engine, jadi unit test di
    // sini hanya bisa membandingkan dengan daftar hasil pengukuran nyata.
    //
    // Daftar di bawah dihasilkan dari pengukuran lebar glyph di BROWSER
    // atas seluruh nama ikon yang dipakai repo. Cara mengukur ulang:
    //   const ctx = document.createElement('canvas').getContext('2d');
    //   await document.fonts.load('24px "Material Icons"', 'home');
    //   ctx.font = '24px "Material Icons"';
    //   ctx.measureText('bar_chart').width;  // 24 = ADA, lain = teks biasa
    // PENTING: halaman app harus sudah dimuat (bukan `about:blank`), kalau
    // tidak font tak ada dan SEMUA nama terukur > 24.
    const TIDAK_TERSEDIA_DI_FONT_LAMA = [
      // Material Symbols — tak ada di v1.011.
      'admin_panel_settings', 'analytics', 'area_chart', 'badge', 'bar_chart',
      'fact_check', 'female', 'filter_alt', 'folder_off', 'grid_view',
      'group_off', 'groups', 'insights', 'lock_reset', 'male',
      'manage_accounts', 'menu_book', 'outgoing_mail', 'payments',
      'receipt_long', 'rule_settings', 'shield', 'task_alt', 'view_in_ar',
      'workspace_premium', 'insert_chart_outlined', 'bolt', 'data_object',
      'database', 'drag_indicator',
      // Diukur ulang di browser (canvas measureText): lebar 192px = TEKS,
      // bukan glyph. Padanan terverifikasi: `file_download`.
      'download',
    ];

    const dipakaiSemua = new Set<string>();
    // Pindai SEMUA file sumber — bukan daftar pilihan. Ikon rusak bisa
    // muncul di halaman mana pun, dan halaman yang tak pernah dirender
    // saat tes (mis. Report Center) paling gampang luput.
    const pindai = (dir: string) => {
      for (const nama of readdirSync(dir, { withFileTypes: true })) {
        const jalur = resolve(dir, nama.name);
        if (nama.isDirectory()) {
          pindai(jalur);
          continue;
        }
        if (!/\.(ts|tsx)$/.test(nama.name)) continue;
        if (nama.name.includes('.test.')) continue;
        const isi = readFileSync(jalur, 'utf8');
        for (const match of isi.matchAll(/(?:ikon|icon)\s*[:=]\s*['"]([a-z_0-9]+)['"]/g)) {
          dipakaiSemua.add(match[1]!);
        }
      }
    };
    pindai(resolve(__dirname, '..', '..'));

    // Nav sidebar & menu akun — ikonnya string literal di array.
    const nav = readFileSync(
      resolve(__dirname, '..', '..', '..', '..', 'packages', 'shared', 'src', 'nav.ts'),
      'utf8',
    );
    for (const match of nav.matchAll(/icon:\s*'([a-z_0-9]+)'/g)) {
      dipakaiSemua.add(match[1]!);
    }

    // Tidak boleh ada ikon dari daftar terlarang.
    const terlarang = [...dipakaiSemua].filter((n) => TIDAK_TERSEDIA_DI_FONT_LAMA.includes(n));
    expect(terlarang).toEqual([]);

    // Semua ikon yang dipakai harus ada di daftar yang sudah diverifikasi
    // lewat pengukuran nyata di browser.
    const terverifikasi = new Set([
      'close', 'check', 'arrow_back', 'arrow_forward', 'add',
      'menu', 'refresh', 'visibility', 'edit', 'clear', 'print', 'search',
      'inbox', 'filter_list', 'chevron_left', 'chevron_right',
      'done_all', 'label', 'location_on', 'public', 'account_balance_wallet',
      'card_giftcard', 'contact_mail', 'date_range', 'grade', 'stars',
      // Hasil pengukuran browser: ikon pengganti & ikon lama yang valid.
      '3d_rotation', 'autorenew', 'insert_chart', 'multiline_chart',
      'view_module', 'trending_up', 'group', 'person', 'person_outline',
      'receipt', 'folder_open', 'supervisor_account', 'tune', 'security',
      'send', 'verified_user', 'home', 'beenhere', 'attach_money',
      'account_balance', 'remove_red_eye', 'map', 'book', 'business',
      'folder_shared', 'archive', 'cloud_upload', 'schedule', 'check_circle',
      'forum', 'people', 'school', 'table_chart', 'donut_large', 'grid_on',
      'show_chart', 'flash_on', 'code', 'storage', 'description',
      'account_box', 'drag_handle', 'chat_bubble_outline', 'file_download',
      // Diukur di browser 2026-12-22 (lebar 24px = glyph tersedia).
      'warning', 'open_in_new', 'lock', 'lock_open',
    ]);
    const takTerverifikasi = [...dipakaiSemua].filter((n) => !terverifikasi.has(n));
    expect(takTerverifikasi).toEqual([]);
  });
});
