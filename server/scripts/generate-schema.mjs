/**
 * Generator Prisma schema dari metadata DDL MySQL legacy.
 *
 * Sumber kebenaran: `server/prisma/legacy-columns.tsv` (ekstrak `SHOW CREATE TABLE`
 * dari database MySQL legacy `pssp`). Script ini deterministik — mengubahnya
 * berarti mengubah kontrak data, jadi perubahannya harus di-review.
 *
 * Jalankan: `node scripts/generate-schema.mjs` (dari folder `server/`).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const serverRoot = resolve(here, '..');

/** Kolom bertipe ENUM di MySQL -> enum Prisma. */
const ENUM_MAP = {
  'alumni.Jenis_Kelamin': 'JenisKelamin',
  'siswa.jkelamin': 'JenisKelamin',
  'beasiswa.jenis_kelamin': 'JenisKelamin',
  'beasiswa.kelulusan_tepat_waktu': 'KelulusanTepatWaktu',
  'users.email_status': 'EmailStatus',
  'users.account_status': 'AccountStatus',
  'audit_log.action': 'AuditAction',
};

/** Foreign key -> (model target, nama field relasi di sisi anak). */
const FK = {
  'beasiswa.siswa_id': ['Siswa', 'siswa'],
  'dokumen.siswa_id': ['Siswa', 'siswa'],
  'dokumen_upload.siswa_id': ['Siswa', 'siswa'],
  'dokumen_upload.document_type_id': ['DokumenTipe', 'dokumenTipe'],
  'indeks_akademik.siswa_id': ['Siswa', 'siswa'],
  'pembayaran.siswa_id': ['Siswa', 'siswa'],
  'jurusan.universitas_id': ['Universitas', 'universitas'],
  'news.category_id': ['Categories', 'category'],
  'role_permissions.role_id': ['Roles', 'role'],
  'm_stateprovince.country_id': ['MCountry', 'country'],
};

/** Kolom dengan nama field berbeda dari nama kolom DB (API expose nama legacy). */
const FIELD_OVERRIDE = {
  'siswa.profielephoto': 'profilephoto',
};

/**
 * UNIQUE komposit per tabel — dari `information_schema.STATISTICS` MySQL legacy.
 * Kolom tunggal bertanda `UNI` ditangani otomatis lewat `COLUMN_KEY`.
 */
const COMPOSITE_UNIQUE = {
  role_permissions: ['role_id', 'page_name', 'action_name'],
};

/** Nama model Prisma untuk tabel dengan pola non-standar. */
const MODEL_NAME = {
  m_country: 'MCountry',
  m_stateprovince: 'MStateprovince',
  m_provinsi: 'MProvinsi',
  m_kabkota: 'MKabkota',
  m_kecamatan: 'MKecamatan',
  m_kelurahan: 'MKelurahan',
  m_semester: 'MSemester',
  m_tahun_akademik: 'MTahunAkademik',
  dokumen_tipe: 'DokumenTipe',
  dokumen_upload: 'DokumenUpload',
  indeks_akademik: 'IndeksAkademik',
  role_permissions: 'RolePermission',
  audit_log: 'AuditLog',
  app_logs: 'AppLogs',
};

/** Ubah nama kolom MySQL (kapitalisasi campuran) menjadi snake_case. */
function toSnake(name) {
  return name
    .replace(/(?<=[a-z0-9])(?=[A-Z])/g, '_')
    .replace(/(?<=[A-Z])(?=[A-Z][a-z])/g, '_')
    .replace(/ /g, '_')
    .toLowerCase();
}

function modelName(table) {
  return MODEL_NAME[table] ?? table.split('_').map((p) => p[0].toUpperCase() + p.slice(1)).join('');
}

/** Petakan tipe MySQL -> tipe Prisma + native type PostgreSQL. */
function mapType(mysqlType) {
  if (mysqlType.startsWith('bigint')) return ['BigInt', '@db.BigInt'];
  if (mysqlType.startsWith('int')) return ['Int', '@db.Int'];
  if (mysqlType.startsWith('tinyint(1)')) return ['Boolean', null];
  if (mysqlType.startsWith('smallint')) return ['Int', '@db.SmallInt'];
  if (mysqlType.startsWith('decimal')) {
    const precision = mysqlType.slice(mysqlType.indexOf('(') + 1, mysqlType.indexOf(')'));
    return ['Decimal', `@db.Decimal(${precision.replace(',', ', ')})`];
  }
  if (mysqlType.startsWith('year')) return ['Int', '@db.SmallInt'];
  if (mysqlType.startsWith('json')) return ['Json', null];
  if (mysqlType.startsWith('date')) return ['DateTime', '@db.Date'];
  if (mysqlType.startsWith('timestamp')) return ['DateTime', null];
  if (mysqlType.startsWith('longtext') || mysqlType.startsWith('text')) return ['String', '@db.Text'];
  if (mysqlType.startsWith('char(')) {
    const len = mysqlType.slice(mysqlType.indexOf('(') + 1, mysqlType.indexOf(')'));
    return ['String', `@db.Char(${len})`];
  }
  const varcharMatch = mysqlType.match(/varchar\((\d+)\)/);
  if (varcharMatch) return ['String', `@db.VarChar(${varcharMatch[1]})`];
  if (mysqlType === 'varchar') return ['String', '@db.VarChar(255)'];
  throw new Error(`Tipe MySQL belum dipetakan: ${mysqlType}`);
}

/** Baca TSV metadata -> { tabel: [kolom] }. */
function readLegacyColumns() {
  const tsv = readFileSync(resolve(serverRoot, 'prisma/legacy-columns.tsv'), 'utf-8');
  const tables = new Map();
  for (const line of tsv.split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const [table, name, type, nullable, key, extra, defaultValue] = line.split('\t');
    if (!tables.has(table)) tables.set(table, []);
    tables.get(table).push({ name, type, nullable, key, extra, defaultValue });
  }
  return tables;
}

const tables = readLegacyColumns();

/** Primary key tiap model (dipakai untuk `references`). */
const primaryKeys = new Map();
for (const [table, columns] of tables) {
  const pkColumns = columns.filter((c) => c.key === 'PRI').map((c) => c.name);
  primaryKeys.set(modelName(table), pkColumns.includes('id') ? 'id' : pkColumns[0]);
}

/** Relasi balik: model induk -> daftar model anak. */
const backRelations = new Map();
for (const key of Object.keys(FK)) {
  const [target] = FK[key];
  const [sourceTable] = key.split('.');
  if (!backRelations.has(target)) backRelations.set(target, []);
  backRelations.get(target).push(sourceTable);
}

/** Peta kolom yang nullable -> dipakai untuk menentukan relasi opsional. */
const columnOptional = new Map();
for (const [table, columns] of tables) {
  for (const column of columns) {
    columnOptional.set(`${table}.${column.name}`, column.nullable === 'YES');
  }
}

const lines = [];
const w = (text = '') => lines.push(text);

w('// Prisma schema untuk sistem PSSP (rebuild Node.js).');
w('//');
w('// SUMBER KEBENARAN: DDL database MySQL legacy `pssp` (28 tabel), bukan kode legacy PHP.');
w("// Nama kolom PERSIS sama dengan MySQL (termasuk kapitalisasi campuran) -> pakai @map.");
w("// Kolom quirky: `siswa.profielephoto` (1 huruf 'l' di DB) tetap di-map ke nama API `profilephoto`.");
w('//');
w('// File ini di-generate oleh `scripts/generate-schema.mjs` — jangan diedit manual.');
w('');
w('generator client {');
w('  provider = "prisma-client-js"');
w('}');
w('');
w('datasource db {');
w('  provider = "postgresql"');
w('  url      = env("DATABASE_URL")');
w('}');
w('');
w('enum JenisKelamin {');
w('  Pria');
w('  Wanita');
w('}');
w('');
w('enum KelulusanTepatWaktu {');
w('  Ya');
w('  Tidak');
w('}');
w('');
w('enum EmailStatus {');
w('  verified');
w('  pending');
w('}');
w('');
w('enum AccountStatus {');
w('  active');
w('  inactive');
w('  pending');
w('  banned');
w('}');
w('');
w('enum AuditAction {');
w('  INSERT');
w('  UPDATE');
w('  DELETE');
w('}');
w('');

for (const [table, columns] of tables) {
  const currentModel = modelName(table);
  w(`model ${currentModel} {`);

  const relationFields = new Map();

  for (const column of columns) {
    const key = `${table}.${column.name}`;
    const field = FIELD_OVERRIDE[key] ?? toSnake(column.name);
    const attributes = [];

    if (ENUM_MAP[key]) {
      const optional = column.nullable === 'YES' ? '?' : '';
      if (key === 'users.email_status') attributes.push('@default(pending)');
      if (key === 'users.account_status') attributes.push('@default(active)');
      if (field !== column.name) attributes.push(`@map("${column.name}")`);
      w(`  ${field} ${ENUM_MAP[key]}${optional}${attributes.length ? ` ${attributes.join(' ')}` : ''}`);
      continue;
    }

    const [type] = mapType(column.type);
    const optional = column.nullable === 'YES' ? '?' : '';

    if (column.key === 'PRI') {
      attributes.push('@id');
      if (column.extra === 'auto_increment') attributes.push('@default(autoincrement())');
      // PK selalu dipetakan eksplisit agar paritas nama kolom terlihat jelas.
      attributes.push(`@map("${column.name}")`);
    }

    // Kolom bertanda UNI pada DDL legacy harus tetap UNIQUE di PostgreSQL —
    // tanpa ini email ganda bisa masuk dan login jadi ambigu.
    if (column.key === 'UNI') {
      attributes.push('@unique');
    }

    if (FK[key]) {
      const [target, relationName] = FK[key];
      relationFields.set(relationName, [target, field]);
    }

    if (column.defaultValue === 'CURRENT_TIMESTAMP' && column.nullable !== 'YES') {
      attributes.push('@default(now())');
    }
    if (field !== column.name) attributes.push(`@map("${column.name}")`);

    w(`  ${field} ${type}${optional}${attributes.length ? ` ${attributes.join(' ')}` : ''}`);
  }

  // Relasi ke induk (sisi anak).
  for (const [relationName, [target, field]] of relationFields) {
    // `news.category_id` nullable -> relasi harus opsional (aturan validasi Prisma).
    const optional = columnOptional.get(`${table}.${field}`) ? '?' : '';
    w(
      `  ${relationName} ${target}${optional} @relation(fields: [${field}], references: [${primaryKeys.get(target)}], onDelete: Cascade)`,
    );
  }

  // Relasi balik (sisi induk) untuk anak yang berelasi ke model ini.
  for (const sourceTable of backRelations.get(currentModel) ?? []) {
    if (sourceTable === table) continue;
    const sourceModel = modelName(sourceTable);
    w(`  ${toSnake(sourceTable)}${currentModel} ${sourceModel}[]`);
  }

  // UNIQUE komposit (mis. `role_permissions`).
  const composite = COMPOSITE_UNIQUE[table];
  if (composite) {
    const fields = composite.map((name) => {
      const column = columns.find((c) => c.name === name);
      return FIELD_OVERRIDE[`${table}.${name}`] ?? toSnake(name ?? '');
    });
    w(`  @@unique([${fields.join(', ')}])`);
  }

  w(`  @@map("${table}")`);
  w('}');
  w('');
}

// Tabel `sessions` dipakai express-session (paritas dengan MySQL legacy).
w('model Sessions {');
w('  id            String   @id @db.VarChar(255)');
w('  user_id       BigInt?');
w('  ip_address    String?  @db.VarChar(45)');
w('  user_agent    String?');
w('  payload       String?');
w('  last_activity DateTime?');
w('');
w('  @@map("sessions")');
w('}');
w('');

// Tabel `migrations` = tracker versi migrasi yang ikut di DB legacy.
w('model Migrations {');
w('  id           Int      @id @default(autoincrement())');
w('  migration    String   @db.VarChar(255)');
w('  batch        Int');
w('  created_at   DateTime @default(now()) @map("created_at")');
w('');
w('  @@map("migrations")');
w('}');

const target = resolve(serverRoot, 'prisma/schema.prisma');
writeFileSync(target, lines.join('\n'), 'utf-8');
console.log(`[generate-schema] ${tables.size} tabel -> ${target}`);
