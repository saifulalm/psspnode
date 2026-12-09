import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Konverter dump MySQL `backup.sql` (server legacy) menjadi JSON per tabel.
 *
 * Hanya tabel yang diminta yang diekstrak. Keluaran berformat:
 *   { source, generatedAt, tables: { pembayaran: [ { id: 1, ... } ] } }
 *
 * Nilai tetap berupa string/NULL seperti di dump; pemetaan tipe dilakukan
 * oleh `import-dump.mjs` supaya konverter ini bisa dipakai ulang.
 *
 * Pemakaian:
 *   node scripts/dump-to-json.mjs
 *   node scripts/dump-to-json.mjs --file ../backup.sql --out reports/dump.json
 *   node scripts/dump-to-json.mjs --tables pembayaran,dokumen --pretty
 */

const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Tabel yang relevan untuk aplikasi Node.js. */
export const DEFAULT_TABLES = [
  'dokumen_tipe',
  'dokumen',
  'dokumen_upload',
  'pembayaran',
];

/**
 * Parse daftar argumen `--nama nilai` menjadi objek.
 * @param {string[]} argv
 */
export function parseArgs(argv) {
  const hasil = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const nama = token.slice(2);
    const berikut = argv[i + 1];
    if (!berikut || berikut.startsWith('--')) {
      hasil[nama] = true;
    } else {
      hasil[nama] = berikut;
      i += 1;
    }
  }
  return hasil;
}

/**
 * Cari blok `INSERT [IGNORE] INTO \`tabel\` (...) VALUES ...;` untuk tabel tertentu.
 *
 * Pemindaian dilakukan karakter demi karakter agar titik koma di dalam
 * string kutip tidak memotong blok lebih awal.
 *
 * @param {string} sql Isi file dump.
 * @param {string} table Nama tabel.
 * @returns {string[]} Daftar tuple mentah `( ... )`.
 */
export function extractRows(sql, table) {
  const penanda = new RegExp(
    `INSERT\\s+(?:IGNORE\\s+)?INTO\\s+\`${table}\`\\s*\\(([^)]*)\\)\\s*VALUES`,
    'g',
  );
  const tuples = [];

  const match = penanda.exec(sql);
  if (!match) return tuples;

  const kolom = match[1]
    .split(',')
    .map((k) => k.trim().replace(/^`|`$/g, ''))
    .filter(Boolean);

  let i = penanda.lastIndex;
  let dalamKutip = false;
  let escape = false;
  let mulai = -1;

  for (; i < sql.length; i += 1) {
    const c = sql[i];

    if (dalamKutip) {
      if (escape) {
        escape = false;
      } else if (c === '\\') {
        escape = true;
      } else if (c === "'") {
        // Kutip ganda '' di dalam string = satu kutip literal.
        if (sql[i + 1] === "'") {
          i += 1;
        } else {
          dalamKutip = false;
        }
      }
      continue;
    }

    if (c === "'") {
      dalamKutip = true;
      continue;
    }
    if (c === '(') {
      mulai = i;
      continue;
    }
    if (c === ')' && mulai >= 0) {
      tuples.push({ kolom, tuple: sql.slice(mulai, i + 1) });
      mulai = -1;
      continue;
    }
    if (c === ';') break;
  }

  return tuples;
}

/**
 * Ubah isi satu tuple `( ... )` menjadi array nilai JS.
 *
 * Aturan: `NULL` → null, angka → number, string kutip → string dengan
 * escape MySQL (`\'`, `\\`, `\n`, `\r`, `\t`, `\/`) diurai.
 *
 * @param {string} tuple
 * @returns {(string|number|null)[]}
 */
export function parseTuple(tuple) {
  const nilai = [];
  let i = 1; // lewati '('
  const akhir = tuple.length - 1; // lewati ')'

  while (i < akhir) {
    while (i < akhir && /\s|,/.test(tuple[i])) i += 1;
    if (i >= akhir) break;

    const c = tuple[i];

    if (c === "'") {
      i += 1;
      let teks = '';
      while (i < akhir) {
        const ch = tuple[i];
        if (ch === '\\') {
          const next = tuple[i + 1];
          const peta = {
            n: '\n',
            r: '\r',
            t: '\t',
            0: '\0',
            Z: '\x1a',
            '/': '/',
            "'": "'",
            '"': '"',
            '\\': '\\',
          };
          teks += peta[next] ?? next;
          i += 2;
          continue;
        }
        if (ch === "'") {
          if (tuple[i + 1] === "'") {
            teks += "'";
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        teks += ch;
        i += 1;
      }
      nilai.push(teks);
      continue;
    }

    let mentah = '';
    while (i < akhir && tuple[i] !== ',') {
      mentah += tuple[i];
      i += 1;
    }
    const trimmed = mentah.trim();
    if (/^null$/i.test(trimmed)) {
      nilai.push(null);
    } else if (/^-?\d+$/.test(trimmed)) {
      nilai.push(Number.parseInt(trimmed, 10));
    } else if (/^-?\d*\.\d+$/.test(trimmed)) {
      nilai.push(Number.parseFloat(trimmed));
    } else {
      nilai.push(trimmed);
    }
  }

  return nilai;
}

/**
 * Ekstrak seluruh tabel yang diminta dari dump.
 *
 * @param {string} sql
 * @param {string[]} tables
 * @returns {{ tables: Record<string, object[]>, jumlah: Record<string, number> }}
 */
export function dumpToTables(sql, tables) {
  const hasil = {};
  const jumlah = {};

  for (const table of tables) {
    const baris = extractRows(sql, table).map(({ kolom, tuple }) => {
      const nilai = parseTuple(tuple);
      const objek = {};
      kolom.forEach((nama, index) => {
        objek[nama] = nilai[index] ?? null;
      });
      return objek;
    });
    hasil[table] = baris;
    jumlah[table] = baris.length;
  }

  return { tables: hasil, jumlah };
}

/** Jalur relatif di-resolve dari root `server/`, bukan dari cwd npm. */
export function resolveFromServer(input) {
  if (!input) return null;
  return path.isAbsolute(input) ? input : path.resolve(SERVER_DIR, input);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const sumber = resolveFromServer(args.file ?? '../backup.sql');
  const tujuan = resolveFromServer(args.out ?? 'reports/dump-legacy.json');
  const tables = args.tables
    ? String(args.tables).split(',').map((t) => t.trim()).filter(Boolean)
    : DEFAULT_TABLES;

  if (!existsSync(sumber)) {
    console.error(`Dump tidak ditemukan: ${sumber}`);
    process.exit(1);
  }

  const sql = await readFile(sumber, 'utf8');
  const { tables: hasil, jumlah } = dumpToTables(sql, tables);

  await mkdir(path.dirname(tujuan), { recursive: true });
  await writeFile(
    tujuan,
    JSON.stringify(
      {
        source: path.basename(sumber),
        generatedAt: new Date().toISOString(),
        tables: hasil,
      },
      null,
      args.pretty ? 2 : 0,
    ),
    'utf8',
  );

  console.log(`Dump  : ${sumber}`);
  console.log(`JSON  : ${tujuan}`);
  for (const table of tables) {
    console.log(`  ${table}: ${jumlah[table]} baris`);
  }
}

const dijalankanLangsung = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (dijalankanLangsung) {
  main().catch((error) => {
    console.error('Konversi dump gagal:', error);
    process.exit(1);
  });
}
