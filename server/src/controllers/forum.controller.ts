import type { Request, Response } from 'express';
import { validationError } from '../lib/errors';
import { daftarTopik, detailTopik, sembunyikanPosting, tulisPosting } from '../services/forum.service';

function idPosting(nilai: unknown): bigint {
  if (typeof nilai !== 'string' || !/^[1-9]\d{0,18}$/.test(nilai) || BigInt(nilai) > 9223372036854775807n) {
    throw validationError('ID posting atau cursor tidak valid');
  }
  return BigInt(nilai);
}

const cursor = (req: Request) => req.query.cursor === undefined ? undefined : idPosting(req.query.cursor);

export async function listForum(req: Request, res: Response) {
  res.json({ data: await daftarTopik(cursor(req)) });
}
export async function detailForum(req: Request, res: Response) {
  res.json({ data: await detailTopik(idPosting(req.params.id), cursor(req)) });
}
export async function buatTopik(req: Request, res: Response) {
  const { isi, judul } = (req as Request & { validatedBody: { isi: string; judul: string } }).validatedBody;
  res.status(201).json({ data: await tulisPosting(req.user!.id, isi, judul) });
}
export async function buatBalasan(req: Request, res: Response) {
  const { isi } = (req as Request & { validatedBody: { isi: string } }).validatedBody;
  res.status(201).json({ data: await tulisPosting(req.user!.id, isi, undefined, idPosting(req.params.id)) });
}
export async function moderasiForum(req: Request, res: Response) {
  await sembunyikanPosting(req.user!.id, idPosting(req.params.id));
  res.status(204).end();
}
