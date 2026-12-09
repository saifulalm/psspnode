import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import {
  PASSWORD_RESET_LINK_TABLE,
  REDACTED_LOG_MESSAGE,
} from './password-reset.service';

/**
 * Service baca log aplikasi (`app_logs`) & jejak audit (`audit_log`).
 *
 * Keduanya READ-ONLY di R2 — penulisan tetap lewat `audit.service.writeAudit`
 * yang dipanggil setiap mutasi. Modul ini hanya menyediakan endpoint baca
 * supaya menu "App Logs" di sidebar tidak mengarah ke halaman kosong
 * (menu sudah ada di `packages/shared/src/nav.ts`, page `xpagelog`).
 *
 * ACL legacy memberi `list` + `view` untuk `app_logs` dan `audit_log` pada
 * SEMUA role — jadi endpoint ini tidak dibatasi per wilayah (log bersifat
 * sistem, bukan data siswa).
 *
 * PENCULLIAN KHUSUS: baris `app_logs` bertipe `password_reset_link` memuat
 * tautan reset password — token yang membuat siapa pun bisa mengambil alih
 * akun. Karena ACL legacy memberi akses baca ke semua role, nilai tautannya
 * di-redaksi untuk semua role kecuali `administrator` (operator). Metadata
 * baris tetap terbaca supaya paritas ACL tetap berlaku.
 */

/** Role yang boleh melihat tautan reset password apa adanya. */
const RESET_LINK_VISIBLE_ROLES: readonly string[] = ['administrator'];

/** Parameter query list log. */
export interface LogListParams {
  page?: number;
  limit?: number;
  ordertype?: 'asc' | 'desc';
  /** Filter action (mis. `INSERT`). */
  action?: string;
  /** Filter nama tabel (mis. `siswa`). */
  table_name?: string;
}

/** Hasil list beserta metadata paginasi. */
export interface LogListResult {
  data: unknown[];
  meta: { total: number; page: number; limit: number; pages: number };
}

/** Batas atas jumlah baris per halaman. */
const MAX_PAGE_LIMIT = 500;

/** Nilai bawaan jumlah baris per halaman. */
const DEFAULT_LIMIT = 100;

/**
 * Ubah nilai pagination menjadi bilangan bulat positif yang aman.
 * Input tak valid jatuh ke nilai bawaan (bukan error 500 dari Prisma).
 */
function toPositiveInt(nilai: number | undefined, bawaan: number): number {
  if (nilai === undefined || !Number.isFinite(nilai)) return bawaan;
  const bulat = Math.trunc(nilai);
  return bulat < 1 ? 1 : bulat;
}

/** Hitung metadata paginasi. */
function buildMeta(total: number, page: number, limit: number): LogListResult['meta'] {
  return {
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
}

/**
 * Daftar log aplikasi (`app_logs`).
 *
 * @param params Parameter query (paginasi + filter).
 * @param opts Opsi pemanggil — `role` dipakai untuk menentukan apakah tautan
 *             reset password boleh ditampilkan apa adanya.
 */
export async function listAppLogs(
  params: LogListParams,
  opts: { role?: string } = {},
): Promise<LogListResult> {
  const page = toPositiveInt(params.page, 1);
  const limit = Math.min(MAX_PAGE_LIMIT, toPositiveInt(params.limit, DEFAULT_LIMIT));

  const where: Prisma.AppLogsWhereInput = {};
  if (params.action) where.action = { equals: params.action, mode: 'insensitive' };
  if (params.table_name) where.table_name = { equals: params.table_name, mode: 'insensitive' };

  const [rows, total] = await prisma.$transaction([
    prisma.appLogs.findMany({
      where,
      orderBy: { timestamp: params.ordertype === 'asc' ? 'asc' : 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.appLogs.count({ where }),
  ]);

  // Role selain operator tidak boleh melihat tautan reset password — kalau
  // boleh, user biasa bisa mengambil alih akun siapa pun lewat tautan itu.
  const bolehLihatTautan = RESET_LINK_VISIBLE_ROLES.includes(
    (opts.role ?? '').trim().toLowerCase(),
  );

  const data = rows.map((row) => {
    if (bolehLihatTautan || row.table_name !== PASSWORD_RESET_LINK_TABLE) return row;
    return { ...row, request_data: null, request_msg: REDACTED_LOG_MESSAGE };
  });

  return { data, meta: buildMeta(total, page, limit) };
}

/**
 * Daftar jejak audit (`audit_log`).
 *
 * @param params Parameter query (paginasi + filter).
 */
export async function listAuditLogs(params: LogListParams): Promise<LogListResult> {
  const page = toPositiveInt(params.page, 1);
  const limit = Math.min(MAX_PAGE_LIMIT, toPositiveInt(params.limit, DEFAULT_LIMIT));

  const where: Prisma.AuditLogWhereInput = {};
  if (params.action) where.action = { equals: params.action.toUpperCase() as never };
  if (params.table_name) where.table_name = { equals: params.table_name, mode: 'insensitive' };

  const [rows, total] = await prisma.$transaction([
    prisma.auditLog.findMany({
      where,
      orderBy: { changed_at: params.ordertype === 'asc' ? 'asc' : 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { data: rows, meta: buildMeta(total, page, limit) };
}
