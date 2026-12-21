import type { NextFunction, Request, Response } from 'express';
import { forbidden } from '../lib/errors';
import { resolveStudentForUser } from '../services/portal.service';
import { bolehAkses, type FiturSiswa } from '../services/siswa-akses.service';

/**
 * Penjaga akses fitur untuk role `siswa`.
 *
 * Administrator menentukan centang per siswa; bila belum pernah diatur,
 * server memakai default turunan data (lihat `siswa-akses.service.ts`).
 *
 * Peran lain (petugas/administrator) TIDAK dibatasi oleh penjaga ini —
 * batas mereka sudah ditetapkan matriks ACL (`requirePermission`). Menyembunyikan
 * menu di UI bukan penjaga tunggal: endpoint ini yang menolak permintaan
 * langsung dengan 403.
 *
 * @param fitur Nama fitur yang dijaga.
 */
export function requireFiturSiswa(fitur: FiturSiswa) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = req.user ?? req.session?.user;
      if (!user) {
        next(forbidden());
        return;
      }
      // Hanya role siswa yang dibatasi per-siswa.
      if (user.roles.trim().toLowerCase() !== 'siswa') {
        next();
        return;
      }
      const siswa = await resolveStudentForUser(user);
      // Belum tertaut ke baris `siswa`: tak ada centang administrator, jadi
      // ikuti default paritas legacy (boleh) — row-scope modulnya sendiri
      // yang mengembalikan 0 baris.
      if (!siswa) {
        next();
        return;
      }
      if (!(await bolehAkses(siswa.id, fitur))) {
        next(forbidden('Fitur ini belum diaktifkan untuk akun Anda'));
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
