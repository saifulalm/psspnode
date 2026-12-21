import { expect, it } from 'vitest';
import { bolehHalamanSiswa } from './useAksesSiswa';

/**
 * Pemetaan halaman → fitur siswa.
 *
 * Menu bukan penjaga tunggal (server tetap menolak 403), tapi pemetaan ini
 * menentukan apa yang tampil. Yang penting: halaman yang bukan milik siswa
 * (Data Entry, Manajemen User, App Logs) tidak pernah lolos hanya karena ACL
 * legacy memberi `list` ke role `siswa`.
 */

const SEMUA_AKTIF = [
  { fitur: 'beasiswa' as const, diizinkan: true, diatur: true },
  { fitur: 'pembayaran' as const, diizinkan: true, diatur: true },
  { fitur: 'dokumen' as const, diizinkan: true, diatur: true },
  { fitur: 'universitas' as const, diizinkan: true, diatur: true },
];

it('halaman portal, home, dan forum selalu boleh', () => {
  for (const page of ['home', 'portal', 'forum']) {
    expect(bolehHalamanSiswa(page, [])).toBe(true);
  }
});

it('halaman modul mengikuti fitur efektifnya', () => {
  expect(bolehHalamanSiswa('beasiswa', SEMUA_AKTIF)).toBe(true);
  expect(bolehHalamanSiswa('dokumen_upload', SEMUA_AKTIF)).toBe(true);
  expect(bolehHalamanSiswa('jurusan', SEMUA_AKTIF)).toBe(true);

  const hanyaBeasiswa = SEMUA_AKTIF.map((baris) =>
    baris.fitur === 'beasiswa' ? baris : { ...baris, diizinkan: false },
  );
  expect(bolehHalamanSiswa('beasiswa', hanyaBeasiswa)).toBe(true);
  expect(bolehHalamanSiswa('pembayaran', hanyaBeasiswa)).toBe(false);
  expect(bolehHalamanSiswa('dokumen', hanyaBeasiswa)).toBe(false);
});

it('halaman non-siswa ditolak walau akses belum dimuat', () => {
  for (const page of ['users', 'data-entry', 'app-logs', 'siswa']) {
    expect(bolehHalamanSiswa(page, SEMUA_AKTIF)).toBe(false);
    expect(bolehHalamanSiswa(page, undefined)).toBe(false);
  }
});

it('selama akses belum termuat, modul siswa mengikuti default (boleh)', () => {
  // Menu tidak boleh berkedip; server tetap penentu akhir (403).
  expect(bolehHalamanSiswa('beasiswa', undefined)).toBe(true);
  // Akses yang sudah termuat tapi kosong = tidak ada yang boleh.
  expect(bolehHalamanSiswa('beasiswa', [])).toBe(false);
});
