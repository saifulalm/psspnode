import type { NextFunction, Request, Response } from 'express';
import { forbidden } from '../lib/errors';
import { isRoleSiswa } from '@pssp/shared';

/**
 * Penjaga: tolak role `siswa` pada endpoint administrasi.
 *
 * **Kenapa perlu?** Matriks ACL legacy memberi role `siswa` aksi `list`
 * pada halaman `users` (paritas `libs/ACL.php`). Matriks itu tak pernah
 * membedakan "siswa boleh daftar peserta" dari "siswa boleh daftar akun
 * petugas" — sehingga bila seluruh mahasiswa memakai satu role `siswa`,
 * setiap mahasiswa bisa membaca `/api/users` (daftar seluruh akun) dan
 * `/api/users/students/options` (daftar peserta).
 *
 * Guard ini menutup jalur itu **tanpa** mengubah matriks ACL — jadi paritas
 * `ROLE_PAGES` dengan legacy tetap utuh (test `packages/shared/tests/acl.test.ts`
 * membandingkannya byte-per-byte dengan `docs/legacy-acl-matrix.json`).
 *
 * Peran lain (`provinsi`, `kabkota`, dst.) tetap mengikuti ACL legacy.
 */
export function requireNotSiswa() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.session?.user;
    if (!user) {
      next(forbidden('Halaman ini khusus administrator'));
      return;
    }
    if (isRoleSiswa(user.roles)) {
      next(forbidden('Halaman ini khusus administrator'));
      return;
    }
    next();
  };
}
