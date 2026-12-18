import { describe, it, expect } from 'vitest';
import {
  SUMBER_RELASI,
  parseAlamat,
  relasiAnak,
  relasiNaik,
  scalarModel,
  sumberRelasi,
} from '../../src/services/reports.relasi';
import {
  DATASET_REGISTRY,
  ambilDataset,
  cariField,
  daftarField,
} from '../../src/services/reports.dataset';

/**
 * Uji registry relasi & skema dataset berbasis alamat (R27).
 *
 * Fokus:
 * 1. Parser alamat: native vs jalur, batas level.
 * 2. Sisi relasi dari DMMF: `naik` (model pegang FK) vs `anak`.
 * 3. Skema dataset: field relasi punya `alamat`, `sisi`, `sumber`.
 * 4. PII `users` tak pernah diekspos.
 */

describe('Registry relasi report (R27)', () => {
  it('mengurai alamat native & jalur', () => {
    expect(parseAlamat('ipk')).toEqual({ jalur: [], field: 'ipk' });
    expect(parseAlamat('siswa.provinsi')).toEqual({
      jalur: ['siswa'],
      field: 'provinsi',
    });
    expect(parseAlamat('dokumen_upload.dokumen_tipe.nama_tipe')).toEqual({
      jalur: ['dokumen_upload', 'dokumen_tipe'],
      field: 'nama_tipe',
    });
  });

  it('menolak alamat tak valid atau terlalu dalam', () => {
    expect(() => parseAlamat('')).toThrow();
    expect(() => parseAlamat('a.b.c.d')).toThrow();
    expect(() => parseAlamat('1abc.x')).toThrow();
    expect(() => parseAlamat('a-b.c')).toThrow();
  });

  it('registry sumber memuat 13 sumber termasuk dataset baru', () => {
    expect(SUMBER_RELASI.length).toBe(13);
    for (const kunci of [
      'beasiswa',
      'siswa',
      'pembayaran',
      'dokumen',
      'dokumen_upload',
      'indeks_akademik',
      'alumni',
      'universitas',
      'jurusan',
      'users',
      'm_provinsi',
      'm_kabkota',
      'dokumen_tipe',
    ]) {
      expect(sumberRelasi(kunci), `sumber ${kunci}`).toBeDefined();
    }
  });

  it('katalog hanya untuk beasiswa (join by name)', () => {
    const beasiswa = sumberRelasi('beasiswa');
    expect(beasiswa?.katalog.map((k) => k.prefix)).toEqual([
      'katalog',
      'katalog_jurusan',
    ]);
    expect(sumberRelasi('siswa')?.katalog).toEqual([]);
  });

  it('sisi relasi ditentukan DMMF: naik pegang FK, anak dikasih FK', () => {
    // `Beasiswa` pegang FK `siswa_id` ⇒ `siswa` = naik.
    const naikBeasiswa = relasiNaik('Beasiswa');
    expect(naikBeasiswa.map((r) => r.field)).toContain('siswa');

    // `Siswa` punya array `beasiswaSiswa` ⇒ anak.
    const anakSiswa = relasiAnak('Siswa');
    expect(anakSiswa.map((r) => r.field)).toContain('beasiswaSiswa');
    expect(anakSiswa.map((r) => r.field)).toContain('pembayaranSiswa');
  });

  it('scalar model hanya berisi field scalar', () => {
    const siswa = scalarModel('Siswa');
    expect(siswa.has('provinsi')).toBe(true);
    expect(siswa.has('beasiswaSiswa')).toBe(false);
    expect(siswa.has('user')).toBe(false);
  });
});

describe('Skema dataset berbasis alamat (R27)', () => {
  it('field native punya alamat tanpa titik & sisi native', () => {
    const dataset = ambilDataset('beasiswa');
    expect(dataset).toBeDefined();
    const ipk = cariField(dataset!, 'ipk');
    expect(ipk?.alamat).toBe('ipk');
    expect(ipk?.sisi).toBe('native');
    expect(ipk?.sumber).toBe('beasiswa');
  });

  it('dataset baru terdaftar di registry', () => {
    for (const kunci of [
      'indeks_akademik',
      'universitas',
      'jurusan',
      'm_provinsi',
      'm_kabkota',
      'users',
      'dokumen_tipe',
    ]) {
      expect(ambilDataset(kunci), `dataset ${kunci}`).toBeDefined();
    }
    expect(DATASET_REGISTRY.length).toBe(13);
  });

  it('dimension naik dari relasi siswa tersedia untuk beasiswa', () => {
    const dataset = ambilDataset('beasiswa');
    const fields = daftarField(dataset!);
    const alamat = fields.map((f) => f.alamat);

    // Dimensi native tetap ada (kompatibilitas R26).
    expect(alamat).toContain('provinsi');
    // Dimensi naik: dari relasi `siswa`.
    expect(alamat).toContain('siswa.provinsi');
    expect(alamat).toContain('siswa.kabkota');
    // Metrik anak: lewat relasi `siswa` → `pembayaran`.
    expect(alamat).toContain('siswa.pembayaran.total_invoice');
    // Join by name: atribut katalog universitas.
    expect(alamat).toContain('katalog.negara');
    expect(alamat).toContain('katalog.status_universitas');
  });

  it('field anak hanya boleh jadi metrik, tak boleh jadi dimensi', () => {
    const dataset = ambilDataset('beasiswa');
    const fields = daftarField(dataset!);
    const pembayaran = fields.find(
      (f) => f.alamat === 'siswa.pembayaran.total_invoice',
    );
    expect(pembayaran?.klasifikasi).toBe('metrik');
    expect(pembayaran?.sisi).toBe('anak');

    const dims = fields
      .filter((f) => f.klasifikasi === 'dimensi')
      .map((f) => f.alamat);
    expect(dims).not.toContain('siswa.pembayaran.total_invoice');
    expect(dims).not.toContain('siswa.pembayaran.status_pembayaran');
  });

  it('PII users tak pernah diekspos', () => {
    const dataset = ambilDataset('users');
    const fields = daftarField(dataset!);
    const alamat = fields.map((f) => f.alamat);
    for (const pii of [
      'password',
      'email',
      'phone',
      'login_session_key',
      'password_reset_key',
      'profile_photo',
      'name',
    ]) {
      expect(alamat, `PII ${pii}`).not.toContain(pii);
    }
  });
});
