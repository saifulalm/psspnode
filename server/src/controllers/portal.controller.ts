import type { Request, Response } from 'express';
import type { CurrentUser } from '@pssp/shared';
import { unauthorized } from '../lib/errors';
import type { PortalProfilInput } from '../services/portal.schema';
import { getPortalProfil, updatePortalProfil } from '../services/portal.service';

/**
 * Handler profil siswa.
 *
 * Identitas mahasiswa selalu diambil dari sesi (`requireUser`), tidak pernah
 * dari parameter URL, sehingga akun siswa hanya bisa membaca dan mengubah
 * barisnya sendiri.
 */

/** Ambil user sesi atau lempar 401. */
function requireUser(req: Request): CurrentUser {
  const user = req.session?.user;
  if (!user) throw unauthorized();
  return user;
}

/** GET /api/portal/profil */
export async function getPortalProfilHandler(req: Request, res: Response): Promise<void> {
  const profil = await getPortalProfil(requireUser(req));
  res.json({ data: profil });
}

/** PATCH /api/portal/profil */
export async function updatePortalProfilHandler(req: Request, res: Response): Promise<void> {
  const input = (req as Request & { validatedBody: PortalProfilInput }).validatedBody;
  const profil = await updatePortalProfil(requireUser(req), input);
  res.json({ data: profil });
}
