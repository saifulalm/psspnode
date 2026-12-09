import type { Request, Response } from 'express';
import { listAppLogs, listAuditLogs, type LogListParams } from '../services/log.service';
import { serialize } from '../lib/serialize';

/**
 * Controller log aplikasi & jejak audit (READ-ONLY).
 */

/** Ambil query yang sudah divalidasi oleh middleware `validateQuery`. */
function validatedQuery<T>(req: Request): T {
  return (req as Request & { validatedQuery?: T }).validatedQuery as T;
}

/** GET /api/app_logs */
export async function listAppLogsHandler(req: Request, res: Response): Promise<void> {
  const query = validatedQuery<LogListParams>(req);

  const result = await listAppLogs(
    {
      page: query.page,
      limit: query.limit,
      ordertype: query.ordertype,
      action: query.action,
      table_name: query.table_name,
    },
    // Role pemanggil dibutuhkan untuk menentukan apakah tautan reset password
    // boleh ditampilkan apa adanya (hanya administrator/operator).
    { role: req.session?.user?.roles },
  );

  res.json({
    data: serialize(result.data),
    meta: result.meta,
  });
}

/** GET /api/audit_log */
export async function listAuditLogsHandler(req: Request, res: Response): Promise<void> {
  const query = validatedQuery<LogListParams>(req);

  const result = await listAuditLogs({
    page: query.page,
    limit: query.limit,
    ordertype: query.ordertype,
    action: query.action,
    table_name: query.table_name,
  });

  res.json({
    data: serialize(result.data),
    meta: result.meta,
  });
}
