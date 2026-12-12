/**
 * Pencatatan audit untuk skrip impor.
 *
 * SKRIP `.mjs` TIDAK boleh mengimpor `src/services/audit.service.ts`:
 * service itu TypeScript yang baru ada setelah build ke `dist/`, dan skrip
 * importer harus bisa dijalankan tanpa build. Modul ini menyalin aturan yang
 * sama: satu mutasi + satu baris `app_logs` + satu baris `audit_log`, ditulis
 * dalam TRANSAKSI YANG SAMA sehingga kegagalan audit membatalkan mutasi.
 *
 * Aturan serialisasi mengikuti `audit.service.ts`:
 * - `BigInt` -> string
 * - `Decimal`  -> number
 * - `Date`     -> ISO string
 */

/**
 * Penanda proses yang menulis baris.
 *
 * Nilainya `import-staging` — sama dengan yang dipakai
 * `scripts/import-staging.mjs` dan yang sudah ada di database (363 baris
 * `siswa` memakai nilai ini). Memorial ini memakai nilai yang sama supaya
 * operator bisa mencari semua baris yang berasal dari impor dengan satu
 * filter, tanpa membedakan importer mana yang menulisnya.
 */
const PENYIMPANAN = 'import-staging';

/** Ubah nilai apa pun menjadi objek JSON-safe. */
export function toJsonSafe(nilai) {
  if (nilai === null || nilai === undefined) return null;
  if (typeof nilai === 'bigint') return nilai.toString();
  if (nilai instanceof Date) return nilai.toISOString();
  if (typeof nilai === 'object' && typeof nilai.toFixed === 'function' && typeof nilai.toString === 'function') {
    // Prisma.Decimal: punya toFixed, dan bentuk internalnya tidak boleh
    // masuk ke kolom JSONB.
    const angka = Number(nilai.toString());
    return Number.isFinite(angka) ? angka : nilai.toString();
  }
  if (Array.isArray(nilai)) return nilai.map((item) => toJsonSafe(item));
  if (typeof nilai === 'object') {
    const keluar = {};
    for (const [k, v] of Object.entries(nilai)) keluar[k] = toJsonSafe(v);
    return keluar;
  }
  return nilai;
}

/** Ubah nilai menjadi teks JSON, atau `undefined` bila tidak bisa. */
export function toJsonText(nilai) {
  if (nilai === undefined || nilai === null) return undefined;
  try {
    return JSON.stringify(toJsonSafe(nilai));
  } catch {
    return undefined;
  }
}

/**
 * Tulis jejak audit + log aplikasi dalam transaksi yang sama dengan mutasi.
 *
 * Jejak harus bisa dicari kembali. Karena impor bukan request HTTP, tidak ada
 * `user_id` maupun `request_url` yang bermakna. Yang dipakai adalah penanda
 * proses:
 * - `audit_log.changed_by`   = `import-staging`
 * - `app_logs.user_id`       = `import-staging`
 * - `app_logs.request_url`   = `import:pssp`
 *
 * Dengan begitu operator bisa memfilter seluruh baris yang berasal dari
 * impor dengan satu filter, dan kriteria "tiap mutasi punya pasangan audit"
 * bisa dibuktikan lewat hitungan baris.
 *
 * @param {object} tx klien transaksi Prisma
 * @param {object} entry
 * @param {string} entry.table nama tabel yang dimutasi
 * @param {'INSERT'|'UPDATE'|'DELETE'} entry.action jenis aksi
 * @param {string|number} entry.recordId id baris yang dimutasi
 * @param {unknown} [entry.oldData] data lama
 * @param {unknown} [entry.newData] data baru
 * @param {string} [entry.penyimpan] penanda proses pada kolom `changed_by`
 */
export async function tulisAudit(tx, entry) {
  const recordId = String(entry.recordId);
  const oldText = toJsonText(entry.oldData);
  const newData = entry.newData === undefined ? undefined : toJsonSafe(entry.newData);
  const penyimpan = entry.penyimpan ?? PENYIMPANAN;

  await tx.appLogs.create({
    data: {
      timestamp: new Date(),
      action: entry.action,
      table_name: entry.table,
      record_id: recordId,
      user_id: penyimpan,
      server_ip: null,
      request_url: `import:${entry.table}`,
      request_data: newData === undefined ? (oldText ?? null) : JSON.stringify(newData),
      request_completed: 'true',
      request_msg: null,
    },
  });

  await tx.auditLog.create({
    data: {
      table_name: entry.table,
      action: entry.action,
      old_data: oldText ?? null,
      new_data: newData === undefined ? null : newData,
      changed_by: penyimpan,
      server_ip: null,
      record_id: recordId,
      changed_at: new Date(),
    },
  });

  return penyimpan;
}

export { PENYIMPANAN };
