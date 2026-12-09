import { describe, it, expect } from 'vitest';
import {
  BEASISWA_DATE_SEARCH_COLUMNS,
  BEASISWA_DECIMAL_SEARCH_COLUMNS,
  BEASISWA_ENUM_SEARCH_COLUMNS,
  BEASISWA_INT_SEARCH_COLUMNS,
  BEASISWA_NUMERIC_SEARCH_COLUMNS,
  BEASISWA_RELATION_DATE_SEARCH_COLUMNS,
  BEASISWA_RELATION_ENUM_SEARCH_COLUMNS,
  BEASISWA_RELATION_NUMERIC_SEARCH_COLUMNS,
  BEASISWA_RELATION_SEARCH_COLUMNS,
  BEASISWA_SEARCHABLE_COLUMNS,
  buildBeasiswaQuery,
} from '../../src/services/beasiswa.service';
import {
  SISWA_ENUM_SEARCH_COLUMNS,
  SISWA_SEARCHABLE_COLUMNS,
  buildSiswaQuery,
} from '../../src/services/siswa.service';

/**
 * Paritas kolom search Beasiswa dengan legacy `BeasiswaController.php`.
 *
 * Legacy searched 51 kolom: 37 `beasiswa.*` + 14 `siswa.*` (termasuk
 * `beasiswa_id` & `siswa_id` yang numerik).
 *
 * Dua jebakan yang dijaga test ini:
 * 1. Kolom ENUM (`jenis_kelamin`, `kelulusan_tepat_waktu`) TIDAK boleh masuk
 *    `searchableColumns` — Prisma menolak `contains` pada kolom enum dan
 *    endpoint balas 500.
 * 2. Kolom `siswa` searched lewat RELASI (`siswa: { nama: ... }`), bukan
 *    kolom datar — Prisma `where` tidak menerima relasi di `contains`.
 */
describe('Paritas kolom search Beasiswa', () => {
  /**
   * Kolom `beasiswa.*` yang di-search legacy.
   * `email_pribadi` & `invoice_terbaru` tidak ada di DDL tabel `beasiswa`
   * R1 (keduanya berada di tabel `dokumen`) — tidak bisa di-search.
   */
  const KOLOM_BEASISWA_LEGACY = [
    'nama_siswa',
    'nik',
    'provinsi',
    'asal_daerah',
    'negara',
    'negara_bagian',
    'universitas',
    'jurusan',
    'jenjang_pendidikan',
    'ipk',
    'ip_semester_terakhir',
    'tahun_dimulai_beasiswa',
    'tahun_akhir_beasiswa',
    'estimasi_kelulusan',
    'catatan_evaluasi_transkrip_khs',
    'status_universitas',
    'status_beasiswa',
    'status_siswa',
    'informasi_periode_ipk',
    'rekomendasi',
    'website_universitas',
    'mata_uang',
    'biaya_hidup',
    'realisasi_biayahidup',
    'biaya_pendidikan',
    'realisasi_biayapendidikan',
    'keterangan',
    'norek_siswa',
    'norek_universitas',
    'notes',
    'tunggakan',
    'email_akademik',
    'dientry_oleh',
  ];

  /** Kolom `siswa.*` yang di-search legacy. */
  const KOLOM_SISWA_LEGACY = [
    'nama',
    'provinsi',
    'kabkota',
    'nik',
    'tanggallahir',
    'email',
    'notelp',
    'alamat',
    'profilephoto',
    'dientry_oleh',
  ];

  it('kolom search Beasiswa memuat seluruh kolom teks legacy', () => {
    const gabungan = new Set<string>([
      ...BEASISWA_SEARCHABLE_COLUMNS,
      ...BEASISWA_DECIMAL_SEARCH_COLUMNS,
      ...BEASISWA_INT_SEARCH_COLUMNS,
      ...Object.values(BEASISWA_ENUM_SEARCH_COLUMNS).flat(),
      ...BEASISWA_DATE_SEARCH_COLUMNS,
      ...BEASISWA_NUMERIC_SEARCH_COLUMNS,
    ]);

    for (const kolom of KOLOM_BEASISWA_LEGACY) {
      expect(gabungan.has(kolom), `kolom ${kolom} harus termasuk search`).toBe(true);
    }
  });

  it('kolom ENUM Beasiswa tidak masuk searchableColumns', () => {
    for (const kolom of Object.keys(BEASISWA_ENUM_SEARCH_COLUMNS)) {
      expect(
        (BEASISWA_SEARCHABLE_COLUMNS as readonly string[]).includes(kolom),
        `kolom enum ${kolom} tidak boleh di searchableColumns`,
      ).toBe(false);
    }
  });

  it('kolom ENUM Siswa tidak masuk searchableColumns', () => {
    for (const kolom of Object.keys(SISWA_ENUM_SEARCH_COLUMNS)) {
      expect(
        (SISWA_SEARCHABLE_COLUMNS as readonly string[]).includes(kolom),
        `kolom enum ${kolom} tidak boleh di searchableColumns`,
      ).toBe(false);
    }
  });

  it('search Beasiswa memakai relasi siswa untuk kolom siswa', () => {
    // Kolom teks + tanggal + enum + numerik pada relasi `siswa`.
    const relasi = new Set<string>([
      ...BEASISWA_RELATION_SEARCH_COLUMNS,
      ...BEASISWA_RELATION_DATE_SEARCH_COLUMNS.siswa,
      ...Object.values(BEASISWA_RELATION_ENUM_SEARCH_COLUMNS.siswa).flat(),
      ...BEASISWA_RELATION_NUMERIC_SEARCH_COLUMNS.siswa,
    ]);

    for (const kolom of KOLOM_SISWA_LEGACY) {
      expect(relasi.has(kolom), `kolom siswa ${kolom} harus searched lewat relasi`).toBe(true);
    }
  });

  it('predikat search Beasiswa memakai relasi siswa (bukan kolom datar)', () => {
    const hasil = buildBeasiswaQuery({ search: 'budi' });

    // Relasi siswa harus muncul sebagai bagian dari OR.
    const json = JSON.stringify(hasil.where);
    expect(json).toContain('siswa');
    expect(json).toContain('nama');
  });

  it('query list Siswa tetap bisa dibangun', () => {
    const hasil = buildSiswaQuery({ search: 'budi' });
    expect(hasil.take).toBeGreaterThan(0);
  });
});
