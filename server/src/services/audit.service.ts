import { Prisma } from '@prisma/client';
import { decimalToNumber, isDecimalPayload } from '../lib/decimal';
import { prisma } from '../lib/prisma';

/**
 * Service audit trail.
 *
 * Paritas dengan legacy `BaseController::write_to_log()`:
 * - setiap mutasi menulis baris `app_logs` (log aplikasi),
 * - dan baris `audit_log` (jejak perubahan data).
 *
 * Kedua tulisan dilakukan dalam satu `$transaction` supaya log tidak pernah
 * setengah jadi: kalau `app_logs` gagal, `audit_log` ikut dibatalkan.
 *
 * PENTUNG: mutasi (perubahan data) juga harus berada dalam transaksi yang
 * SAMA dengan audit — kalau tidak, kegagalan audit meninggalkan data yang
 * sudah berubah tanpa jejak. Karena itu `writeAudit` menerima client
 * transaksi opsional (`tx`).
 */

/** Klien yang bisa dipakai untuk menulis (klien global atau klien transaksi). */
export type AuditClient = Prisma.TransactionClient | typeof prisma;

/** Aksi yang dicatat pada `audit_log`. */
export type AuditAction = 'INSERT' | 'UPDATE' | 'DELETE';

/** Parameter pencatatan audit. */
export interface AuditEntry {
  /** Nama tabel yang dimutasi (mis. `siswa`). */
  table: string;
  /** Jenis aksi. */
  action: AuditAction;
  /** Id baris yang dimutasi (dikenalkan jadi string). */
  recordId: string | number;
  /** Data lama (untuk UPDATE/DELETE). */
  oldData?: unknown;
  /** Data baru (untuk INSERT/UPDATE). */
  newData?: unknown;
  /** Id user yang melakukan aksi. */
  userId?: number | null;
  /** Alamat IP server. */
  serverIp?: string | null;
  /** URL request yang dipanggil. */
  requestUrl?: string | null;
  /**
   * Klien transaksi tempat mutasi dijalankan. Bila diisi, penulisan audit
   * terjadi di transaksi yang sama — sehingga kegagalan audit membatalkan
   * perubahan data.
   */
  tx?: AuditClient;
}

/**
 * Ubah nilai apa pun menjadi objek JSON-safe.
 *
 * `BigInt` -> Number, `Date` -> ISO, `Prisma.Decimal` -> number.
 *
 * PENTING: `Prisma.Decimal` HARUS dikonversi. Tanpa itu, `JSON.stringify`
 * pada objek Decimal menghasilkan `{s,e,d}` (bentuk internal), dan kolom
 * JSONB `audit_log.new_data` menolaknya → mutasi gagal dengan HTTP 500
 * padahal datanya sendiri valid. Kolom `ipk`, `biaya_*`, dan
 * `realisasi_*` pada tabel `beasiswa` bertipe Decimal.
 *
 * @param value Nilai yang akan diserialisasi.
 */
function toJsonSafe(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === 'bigint') return Number(value);
  if (value instanceof Date) return value.toISOString();
  if (isDecimalPayload(value)) {
    return decimalToNumber(value);
  }
  if (Array.isArray(value)) return value.map((item) => toJsonSafe(item));
  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      result[key] = toJsonSafe(item);
    }
    return result;
  }
  return value;
}

/** Ubah nilai apa pun menjadi JSON string yang aman disimpan di TEXT. */
function toJsonText(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  try {
    return JSON.stringify(toJsonSafe(value));
  } catch {
    return undefined;
  }
}

/**
 * Tulis jejak audit + log aplikasi dalam satu transaksi.
 *
 * Bila `entry.tx` diisi, penulisan terjadi di transaksi yang sama dengan
 * mutasi — kegagalan audit lalu membatalkan perubahan data.
 *
 * @returns jumlah baris audit yang ditulis (selalu 1 bila sukses).
 */
export async function writeAudit(entry: AuditEntry): Promise<number> {
  const recordId = String(entry.recordId);
  const oldText = toJsonText(entry.oldData);
  const newData =
    entry.newData === undefined
      ? undefined
      : (toJsonSafe(entry.newData) as Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput);

  // Bila `tx` dipakai, kedua tulisan dijalankan langsung di transaksi yang
  // sedang berjalan — `Prisma.TransactionClient` TIDAK punya `$transaction`
  // sendiri (hanya klien global yang punya). Bila `tx` kosong, keduanya
  // dibungkus `$transaction` agar tidak pernah tertulis sebagian.
  const client = entry.tx ?? prisma;

  const tulisAppLog = () =>
    client.appLogs.create({
      data: {
        timestamp: new Date(),
        action: entry.action,
        table_name: entry.table,
        record_id: recordId,
        user_id: entry.userId ? String(entry.userId) : null,
        server_ip: entry.serverIp ?? null,
        request_url: entry.requestUrl ?? null,
        request_data: newData === undefined ? oldText : JSON.stringify(newData),
        request_completed: 'true',
        request_msg: null,
      },
    });

  const tulisAuditLog = () =>
    client.auditLog.create({
      data: {
        table_name: entry.table,
        action: entry.action,
        old_data: oldText ?? null,
        new_data: newData === undefined ? Prisma.DbNull : newData,
        changed_by: entry.userId ? String(entry.userId) : null,
        server_ip: entry.serverIp ?? null,
        record_id: recordId,
        changed_at: new Date(),
      },
    });

  if (entry.tx) {
    // Sudah berada di dalam transaksi mutasi — tulis berurutan di dalamnya.
    await tulisAppLog();
    const audit = await tulisAuditLog();
    return Number(audit.id);
  }

  const [, audit] = await prisma.$transaction([tulisAppLog(), tulisAuditLog()]);

  return Number(audit.id);
}
