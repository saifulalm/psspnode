import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Windows: `core.autocrlf=true` membuat working tree memakai CRLF, sedangkan
// assertion di bawah membandingkan string literal ber-\n. Normalisasi dulu
// supaya test ini tak bergantung pada setelan git tiap mesin.
const schema = readFileSync(resolve(__dirname, '../../prisma/schema.prisma'), 'utf-8').replace(
  /\r\n/g,
  '\n',
);

/**
 * Skema Prisma harus mencerminkan DDL MySQL legacy (28 tabel) apa adanya,
 * termasuk kolom quirky dan kapitalisasi campuran.
 */
describe('Prisma schema mencerminkan DDL MySQL legacy', () => {
  const EXPECTED_TABLES = [
    'siswa',
    'beasiswa',
    'users',
    'roles',
    'role_permissions',
    'audit_log',
    'app_logs',
    'dokumen',
    'dokumen_tipe',
    'dokumen_upload',
    'indeks_akademik',
    'universitas',
    'jurusan',
    'pembayaran',
    'alumni',
    'categories',
    'authors',
    'news',
    'm_country',
    'm_stateprovince',
    'm_provinsi',
    'm_kabkota',
    'm_kecamatan',
    'm_kelurahan',
    'm_semester',
    'm_tahun_akademik',
    'sessions',
  ];

  it('semua tabel wajib ada', () => {
    for (const t of EXPECTED_TABLES) {
      expect(schema).toContain(`@@map("${t}")`);
    }
  });

  it('kolom quirk "profielephoto" dipetakan ke nama API "profilephoto"', () => {
    expect(schema).toContain('@map("profielephoto")');
    expect(schema).toMatch(/profilephoto\s+String\?/);
  });

  it('kolom legacy yang tidak ada di DB TIDAK ikut dibuat', () => {
    expect(schema).not.toContain('email_pribadi');
    expect(schema).not.toContain('beasiswa_id');
  });

  it('kolom dataset PSSP dan jenjang dokumen ikut dibuat', () => {
    for (const kolom of [
      'degree_en',
      'jurusan_indo',
      'program_beasiswa',
      'invoice_terakhir',
      'invoice_terbaru',
      'status_akademik',
      'total_sks_ditempuh',
      'total_sks_lulus',
      'final_transcript',
      'ijazah_diploma',
      'panduan_kurikulum',
      'tanggal_lulus',
    ]) {
      expect(schema).toContain(kolom);
    }
    expect(schema).toMatch(/model Dokumen \{[\s\S]*?jenjang\s+String\?/);
    expect(schema).toMatch(/model DokumenUpload \{[\s\S]*?jenjang\s+String\?/);
    expect(schema).toMatch(/model Pembayaran \{[\s\S]*?jenjang\s+String\?/);
  });

  it('PK beasiswa adalah "id" (bukan "beasiswa_id")', () => {
    expect(schema).toMatch(/model Beasiswa \{[\s\S]*?@id[\s\S]*?@map\("id"\)/);
  });

  it('enum domain nilainya persis sama dengan MySQL', () => {
    expect(schema).toContain('enum JenisKelamin {\n  Pria\n  Wanita\n}');
    expect(schema).toContain('enum KelulusanTepatWaktu {\n  Ya\n  Tidak\n}');
    expect(schema).toContain('enum AuditAction {\n  INSERT\n  UPDATE\n  DELETE\n}');
  });

  it('kolom campuran kapitalisasi tetap dipetakan (paritas nama kolom)', () => {
    expect(schema).toContain('@map("Tahun_Akademik")');
    expect(schema).toContain('@map("Nama_Siswa")');
    expect(schema).toContain('@map("PIC_Internasional_Nama")');
  });

  /**
   * Kolom bertanda `UNI` pada DDL MySQL legacy WAJIB punya constraint UNIQUE
   * di PostgreSQL — tanpa itu, email ganda bisa masuk dan login jadi ambigu.
   */
  it('kolom UNI di DDL legacy punya constraint UNIQUE', () => {
    const wajibUnique: Array<[string, RegExp]> = [
      ['users.email', /model Users \{[\s\S]*?email\s+String\b[^\n]*@unique/],
      ['siswa.email', /model Siswa \{[\s\S]*?email\s+String\b[^\n]*@unique/],
      ['siswa.nik', /model Siswa \{[\s\S]*?nik\s+String\?[^\n]*@unique/],
      ['alumni.Email', /model Alumni \{[\s\S]*?email\s+String\b[^\n]*@unique/],
      ['authors.email', /model Authors \{[\s\S]*?email\s+String\b[^\n]*@unique/],
      ['roles.role_name', /model Roles \{[\s\S]*?role_name\s+String\b[^\n]*@unique/],
      ['m_country.code', /model MCountry \{[\s\S]*?code\s+String\b[^\n]*@unique/],
      ['dokumen_tipe.kode_tipe', /model DokumenTipe \{[\s\S]*?kode_tipe\s+String\b[^\n]*@unique/],
    ];

    for (const [kolom, pola] of wajibUnique) {
      expect(pola.test(schema), `kolom ${kolom} harus punya @unique`).toBe(true);
    }
  });

  /**
   * `role_permissions` punya UNIQUE komposit (role_id, page_name, action_name)
   * di MySQL legacy — supaya satu role tidak bisa punya dua baris aksi yang sama.
   */
  it('role_permissions punya UNIQUE komposit sesuai DDL legacy', () => {
    expect(schema).toMatch(
      /model RolePermission \{[\s\S]*?@@unique\(\[role_id, page_name, action_name\]\)/,
    );
  });
});
