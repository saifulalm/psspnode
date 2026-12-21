import { Router } from 'express';
import {
  listUsersHandler,
  myPermissionsHandler,
  permissionMatrixHandler,
} from '../controllers/dashboard.controller';
import {
  createStudentAccountHandler,
  resendCredentialsHandler,
  studentOptionsHandler,
  updateUserRoleHandler,
} from '../controllers/user-admin.controller';
import { requireAuth, requireCsrf } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { requireNotSiswa } from '../middleware/blokirSiswa';
import { validateBody, validateQuery } from '../middleware/errorHandler';
import { roleUpdateSchema, studentOptionQuerySchema } from '../services/user-admin.schema';

/**
 * Router pengguna & hak akses.
 *
 * `/api/users/permissions/me` hanya butuh login — setiap role perlu tahu hak
 * aksesnya sendiri agar UI bisa menyembunyikan menu yang tidak boleh diakses.
 *
 * Pengelolaan akun (ubah role, kirim kredensial, buat akun mahasiswa) dijaga
 * `requirePermission('users', 'edit'/'accountedit')` yang hanya dimiliki
 * administrator — menyembunyikan tombol di UI bukan penjaga tunggal.
 */
export const userRouter = Router();

userRouter.get('/permissions/me', requireAuth, myPermissionsHandler);

// Route statis harus didaftarkan SEBELUM `/:id` supaya tidak tertangkap `id`.
userRouter.get(
  '/students/options',
  requireAuth,
  requireNotSiswa(),
  requirePermission('users', 'list'),
  validateQuery(studentOptionQuerySchema),
  studentOptionsHandler,
);

userRouter.post(
  '/students/:siswaId/account',
  requireAuth,
  requireCsrf,
  requirePermission('users', 'edit'),
  createStudentAccountHandler,
);

// Daftar akun & matriks role: role `siswa` DITOLAK. ACL legacy memberi
// role `siswa` aksi `list` pada halaman `users` (paritas `libs/ACL.php`),
// tapi karena semua mahasiswa satu role, jalur itu membocorkan daftar
// seluruh akun. Matriks ACL sendiri tak diubah — paritas tetap utuh.
userRouter.get('/', requireAuth, requireNotSiswa(), requirePermission('users', 'list'), listUsersHandler);

userRouter.get(
  '/permissions',
  requireAuth,
  requireNotSiswa(),
  requirePermission('users', 'list'),
  permissionMatrixHandler,
);

userRouter.patch(
  '/:id/role',
  requireAuth,
  requireCsrf,
  requirePermission('users', 'edit'),
  validateBody(roleUpdateSchema),
  updateUserRoleHandler,
);

userRouter.post(
  '/:id/credentials/resend',
  requireAuth,
  requireCsrf,
  requirePermission('users', 'accountedit'),
  resendCredentialsHandler,
);

/**
 * Router hak akses milik sendiri.
 *
 * Dipasang di `/api/permissions` supaya kontrak endpoint di spec §6.1
 * (`GET /api/permissions/me`) terpenuhi tanpa prefiks `/users`.
 */
export const permissionRouter = Router();

permissionRouter.get('/me', requireAuth, myPermissionsHandler);
