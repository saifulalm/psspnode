import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  bacaPengaturanForum,
  buatBalasan,
  buatTopik,
  detailForum,
  listForum,
  listKategori,
  moderasiForum,
  moderasiTopikForum,
  simpanPengaturanForum,
  ubahKategoriForum,
} from '../controllers/forum.controller';
import { forbidden } from '../lib/errors';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { validateBody } from '../middleware/errorHandler';

/**
 * Rute forum siswa.
 *
 * Bentuk URL mengikuti forum umum: indeks kategori, daftar topik per
 * kategori, lalu halaman topik dengan nomor halaman.
 */
const role = (...roles: string[]): RequestHandler => (req, _res, next) => {
  if (!roles.includes(req.user?.roles ?? '')) return next(forbidden());
  next();
};
const isi = z.string().trim().min(1).max(4000);
const siswa = role('siswa');
export const forumRouter = Router();
forumRouter.use(requireAuth, role('siswa', 'administrator'));
forumRouter.get('/kategori', listKategori);
forumRouter.get('/topik', listForum);
forumRouter.get('/topik/:id', detailForum);
forumRouter.post('/topik', siswa, requireCsrf,
  validateBody(z.object({
    judul: z.string().trim().min(1).max(160),
    isi,
    // ID kategori dikirim sebagai string agar aman untuk bigint.
    kategoriId: z.string().regex(/^[1-9]\d{0,18}$/),
  }).strict()), buatTopik);
forumRouter.post('/topik/:id/balasan', siswa, requireCsrf,
  validateBody(z.object({ isi }).strict()), buatBalasan);
forumRouter.delete('/posting/:id', role('administrator'), requireCsrf, moderasiForum);

// Pengaturan forum — dibaca semua anggota, diubah hanya administrator.
forumRouter.get('/pengaturan', bacaPengaturanForum);
forumRouter.put('/pengaturan', role('administrator'), requireCsrf,
  validateBody(z.object({
    nama: z.string().trim().min(1).max(120),
    deskripsi: z.string().trim().max(2000).optional(),
  }).strict()), simpanPengaturanForum);

// Moderasi kategori & topik — khusus administrator.
forumRouter.patch('/kategori/:id', role('administrator'), requireCsrf,
  validateBody(z.object({
    nama: z.string().trim().min(1).max(120).optional(),
    deskripsi: z.string().trim().max(2000).nullable().optional(),
    urutan: z.number().int().min(0).max(9999).optional(),
  }).strict()), ubahKategoriForum);
forumRouter.patch('/topik/:id', role('administrator'), requireCsrf,
  validateBody(z.object({
    dipin: z.boolean().optional(),
    dikunci: z.boolean().optional(),
    judul: z.string().trim().min(1).max(160).optional(),
  }).strict()), moderasiTopikForum);
