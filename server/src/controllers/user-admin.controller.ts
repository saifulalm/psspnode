import type { Request, Response } from 'express';
import { unauthorized } from '../lib/errors';
import {
  createStudentAccount,
  resendCredentials,
  searchStudentsForAccount,
  updateUserRole,
} from '../services/user.service';
import { getPortalOverview } from '../services/portal.service';

function currentUser(req: Request) {
  const user = req.session?.user;
  if (!user) throw unauthorized();
  return user;
}

function context(req: Request) {
  const originHeader = req.get('origin');
  return {
    actor: currentUser(req),
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl ?? null,
    webOrigin: originHeader ?? `${req.protocol}://${req.get('host') ?? ''}`,
  };
}

/** GET /api/portal/me — data pribadi mahasiswa yang login (read-only). */
export async function portalOverviewHandler(req: Request, res: Response): Promise<void> {
  const overview = await getPortalOverview(currentUser(req));
  res.json({ data: overview });
}

/** PATCH /api/users/:id/role */
export async function updateUserRoleHandler(req: Request, res: Response): Promise<void> {
  const { role } = (req as Request & { validatedBody: { role: string } }).validatedBody;
  const result = await updateUserRole({ ...context(req), userId: Number(req.params.id), role });
  res.json({ data: result });
}

/** POST /api/users/:id/credentials/resend */
export async function resendCredentialsHandler(req: Request, res: Response): Promise<void> {
  const delivery = await resendCredentials({
    ...context(req),
    userId: Number(req.params.id),
  });
  res.json({ data: delivery });
}

/** POST /api/users/students/:siswaId/account */
export async function createStudentAccountHandler(req: Request, res: Response): Promise<void> {
  const siswaId = Number(req.params.siswaId);
  const account = await createStudentAccount({ ...context(req), siswaId });
  res.status(account.created ? 201 : 200).json({ data: account });
}

/** GET /api/users/students/options?search= */
export async function studentOptionsHandler(req: Request, res: Response): Promise<void> {
  const query = (req as Request & { validatedQuery?: { search?: string } }).validatedQuery ?? {};
  const rows = await searchStudentsForAccount(query.search);
  res.json({ data: rows });
}
