import { describe, it, expect } from 'vitest';
import {
  isAllowed,
  allowedActions,
  ROLE_PAGES,
  ALL_ROLES,
  EXCLUDE_PAGE_ACTIONS,
  DASHBOARD_ROLES,
  canAccessDashboard,
} from '../src/acl';
import legacyMatrix from '../../../docs/legacy-acl-matrix.json';

/**
 * Paritas RBAC dengan legacy `libs/ACL.php`.
 * Fixture: docs/legacy-acl-matrix.json (ekstrak otomatis dari legacy).
 */
describe('ACL paritas dengan legacy libs/ACL.php', () => {
  it('matriks hardcoded sama persis dengan fixture legacy', () => {
    for (const role of ALL_ROLES) {
      expect(ROLE_PAGES[role]).toEqual((legacyMatrix as Record<string, unknown>)[role]);
    }
  });

  it('administrator boleh list/add/edit/delete pada halaman siswa', () => {
    expect(isAllowed('administrator', 'siswa', 'list')).toBe(true);
    expect(isAllowed('administrator', 'siswa', 'add')).toBe(true);
    expect(isAllowed('administrator', 'siswa', 'edit')).toBe(true);
    expect(isAllowed('administrator', 'siswa', 'delete')).toBe(true);
  });

  it('provinsi hanya boleh list/view (bukan add/edit/delete)', () => {
    expect(isAllowed('provinsi', 'siswa', 'list')).toBe(true);
    expect(isAllowed('provinsi', 'siswa', 'view')).toBe(true);
    expect(isAllowed('provinsi', 'siswa', 'add')).toBe(false);
    expect(isAllowed('provinsi', 'siswa', 'delete')).toBe(false);
  });

  it('halaman exclude_page_check terbuka untuk semua role', () => {
    for (const role of ALL_ROLES) {
      expect(isAllowed(role, 'home', 'list')).toBe(true);
      expect(isAllowed(role, 'account', 'list')).toBe(true);
    }
  });

  it('aksi "index" diperlakukan sebagai "list"', () => {
    expect(isAllowed('provinsi', 'siswa', 'index')).toBe(true);
    expect(isAllowed('provinsi', 'siswa', '')).toBe(true);
  });

  it('role tidak dikenal ditolak total (fail-closed)', () => {
    expect(isAllowed('hacker', 'siswa', 'list')).toBe(false);
    expect(isAllowed('', 'siswa', 'list')).toBe(false);
  });

  it('nama role tidak case-sensitive', () => {
    expect(isAllowed('Administrator', 'siswa', 'list')).toBe(true);
  });

  it('allowedActions mengembalikan daftar aksi dari matriks', () => {
    expect(allowedActions('administrator', 'beasiswa')).toContain('printpreview');
    expect(allowedActions('provinsi', 'beasiswa')).toContain('printpreview');
    expect(allowedActions('provinsi', 'beasiswa')).not.toContain('add');
  });

  it('EXCLUDE_PAGE_ACTIONS memberi akses list dan view', () => {
    expect(EXCLUDE_PAGE_ACTIONS).toEqual(['list', 'view']);
  });

  it('halaman exclude tetap punya izin lewat isAllowed', () => {
    // Halaman exclude (mis. 'home') selalu boleh diakses — paritas legacy.
    expect(isAllowed('administrator', 'home', 'list')).toBe(true);
    expect(isAllowed('siswa', 'home', 'list')).toBe(true);
    // Tapi halaman exclude BUKAN bagian dari ROLE_PAGES — jangan diubah.
    expect('home' in ROLE_PAGES.administrator).toBe(false);
  });

  it('DASHBOARD_ROLES hanya berisi role yang boleh melihat isi dashboard', () => {
    // Paritas legacy `app/views/partials/home/index.php`: dashboard hanya
    // dirender untuk Administrator, Kemendagri, Provinsi, KabKota.
    expect([...DASHBOARD_ROLES].sort()).toEqual(
      ['administrator', 'kabkota', 'kemendagri', 'provinsi'].sort(),
    );
  });

  it('canAccessDashboard menolak role non-wilayah', () => {
    expect(canAccessDashboard('administrator')).toBe(true);
    expect(canAccessDashboard('kemendagri')).toBe(true);
    expect(canAccessDashboard('provinsi')).toBe(true);
    expect(canAccessDashboard('kabkota')).toBe(true);

    expect(canAccessDashboard('siswa')).toBe(false);
    expect(canAccessDashboard('gubernur')).toBe(false);
    expect(canAccessDashboard('kemenlu')).toBe(false);
    expect(canAccessDashboard('')).toBe(false);
    expect(canAccessDashboard('hacker')).toBe(false);
  });

  it('canAccessDashboard case-insensitive & menolak role multi-role (fail-closed)', () => {
    expect(canAccessDashboard('Administrator')).toBe(true);
    expect(canAccessDashboard('  PROVINSI  ')).toBe(true);

    // Role multi-role tak dikenal → ditolak (fail-closed), bukan diberikan
    // akses hanya karena salah satu komponennya boleh.
    expect(canAccessDashboard('provinsi,kemendagri')).toBe(false);
    expect(canAccessDashboard('administrator,siswa')).toBe(false);
  });
});
