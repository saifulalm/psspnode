import { Router } from 'express';
import { authRouter } from './auth.routes';
import {
  akademikRouter,
  jurusanRouter,
  universitasRouter,
} from './akademik.routes';
import { alumniRouter } from './alumni.routes';
import { beasiswaRouter } from './beasiswa.routes';
import { dashboardRouter } from './dashboard.routes';
import { dokumenRouter } from './dokumen.routes';
import { dokumenAksesRouter } from './dokumen-akses.routes';
import { logRouter } from './log.routes';
import { pembayaranRouter } from './pembayaran.routes';
import { passwordRouter } from './password.routes';
import { forumRouter } from './forum.routes';
import { portalRouter } from './portal.routes';
import { aksesSiswaRouter } from './siswa-akses.routes';
import { siswaRouter } from './siswa.routes';
import { reportsRouter } from './reports.routes';
import { roleRouter } from './role.routes';
import { uploadRouter } from './upload.routes';
import { userRouter, permissionRouter } from './user.routes';
import { requirePasswordChangeDone } from '../middleware/auth';

/**
 * Router utama API.
 * Setiap modul domain mendaftarkan router-nya sendiri di sini.
 */
export const router = Router();

router.use('/auth', authRouter);
// Guard "wajib ganti kata sandi" dipasang SETELAH router auth (supaya
// `/api/auth/me`, `/api/auth/ganti-password`, dan `/api/auth/logout` tetap
// bisa dipakai) dan SEBELUM router domain lain.
router.use(requirePasswordChangeDone);
router.use('/siswa', siswaRouter);
router.use('/beasiswa', beasiswaRouter);
router.use('/pembayaran', pembayaranRouter);
router.use('/dashboard', dashboardRouter);
router.use('/reports', reportsRouter);
router.use('/password', passwordRouter);
router.use('/uploads', uploadRouter);
router.use('/users', userRouter);
router.use('/roles', roleRouter);
router.use('/portal', portalRouter);
router.use('/akses-siswa', aksesSiswaRouter);
router.use('/forum', forumRouter);
router.use('/dokumen-akses', dokumenAksesRouter);

// Arsip & Dokumen (READ-ONLY) — path sama dengan nama tabel legacy.
router.use('/', dokumenRouter);

// Modul Alumni (READ-ONLY) — path sama dengan nama tabel legacy.
router.use('/', alumniRouter);

// Alias tanpa prefiks `/users` supaya kontrak endpoint di spec §6.1
// (`GET /api/permissions/me`) terpenuhi.
router.use('/permissions', permissionRouter);

// Log aplikasi & jejak audit (READ-ONLY) — path persis seperti nama
// tabelnya, mengikuti modul legacy `app_logs` & `audit_log`.
router.use('/', logRouter);

// Profil Universitas, Jurusan & ringkasan akademik (READ-ONLY).
router.use('/universitas', universitasRouter);
router.use('/jurusan', jurusanRouter);
router.use('/akademik', akademikRouter);
