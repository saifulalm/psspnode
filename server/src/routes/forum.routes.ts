import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { buatBalasan, buatTopik, detailForum, listForum, moderasiForum } from '../controllers/forum.controller';
import { forbidden } from '../lib/errors';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { validateBody } from '../middleware/errorHandler';

const role = (...roles: string[]): RequestHandler => (req, _res, next) => {
  if (!roles.includes(req.user?.roles ?? '')) return next(forbidden());
  next();
};
const isi = z.string().trim().min(1).max(4000);
const siswa = role('siswa');
export const forumRouter = Router();
forumRouter.use(requireAuth, role('siswa', 'administrator'));
forumRouter.get('/topik', listForum);
forumRouter.get('/topik/:id', detailForum);
forumRouter.post('/topik', siswa, requireCsrf,
  validateBody(z.object({ judul: z.string().trim().min(1).max(160), isi }).strict()), buatTopik);
forumRouter.post('/topik/:id/balasan', siswa, requireCsrf,
  validateBody(z.object({ isi }).strict()), buatBalasan);
forumRouter.delete('/posting/:id', role('administrator'), requireCsrf, moderasiForum);
