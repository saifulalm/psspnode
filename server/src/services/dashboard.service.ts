import type { Prisma } from '@prisma/client';
import { type CurrentUser, normalisasiProvinsi } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { applyRowScope, buildRelationScopePredicate } from './scope.service';

/**
 * Service statistik dashboard.
 *
 * Legacy menampilkan dashboard lewat iframe Zoho; R1 menggantinya dengan
 * kartu statistik yang dihitung langsung dari database.
 *
 * Semua angka **dibatasi row-scope** user: role `provinsi` hanya melihat
 * total wilayahnya sendiri, bukan seluruh tabel.
 */

/** Hasil statistik dashboard. */
export interface DashboardStats {
  totalSiswa: number;
  totalBeasiswa: number;
  totalUniversitas: number;
  /** Jumlah siswa per provinsi (hanya provinsi yang ada di wilayah user). */
  perProvinsi: { provinsi: string; total: number }[];
  /** Jumlah beasiswa per status siswa. */
  perStatusSiswa: { status_siswa: string; total: number }[];
}

/**
 * Hitung statistik dashboard untuk user yang sedang login.
 */
export async function getDashboardStats(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<DashboardStats> {
  // Scope untuk tabel `siswa` (berisi kolom provinsi/kabkota sendiri).
  const siswaWhere = applyRowScope({ deleted_at: null }, user) as Prisma.SiswaWhereInput;
  // Scope untuk tabel `beasiswa` (berbasis kolom `siswa`).
  const beasiswaScope = buildRelationScopePredicate<Prisma.BeasiswaWhereInput>(user);
  const beasiswaWhere = {
    AND: [{ deleted_at: null }, beasiswaScope],
  } as Prisma.BeasiswaWhereInput;

  const [totalSiswa, totalBeasiswa, totalUniversitas] = await prisma.$transaction([
    prisma.siswa.count({ where: siswaWhere }),
    prisma.beasiswa.count({ where: beasiswaWhere }),
    prisma.universitas.count({ where: { deleted_at: null } }),
  ]);

  // Rekap per provinsi — hanya untuk baris yang lolos row-scope.
  const perProvinsi = await prisma.siswa.groupBy({
    by: ['provinsi'],
    where: siswaWhere,
    _count: { _all: true },
  });

  // Rekap per status siswa untuk tabel beasiswa.
  const perStatus = await prisma.beasiswa.groupBy({
    by: ['status_siswa'],
    where: beasiswaWhere,
    _count: { _all: true },
  });

  return {
    totalSiswa,
    totalBeasiswa,
    totalUniversitas,
    perProvinsi: perProvinsi
      .map((row) => ({
        // Label dinormalisasi supaya "Provinsi Papua" & "Papua" terhitung
        // sebagai satu wilayah (bukan dua label terpisah).
        provinsi: normalisasiProvinsi(row.provinsi) || '(Tidak Diisi)',
        total: row._count._all,
      }))
      .sort((a, b) => a.provinsi.localeCompare(b.provinsi)),
    perStatusSiswa: perStatus
      .map((row) => ({
        status_siswa: row.status_siswa ?? '(Tidak Diisi)',
        total: row._count._all,
      }))
      .sort((a, b) => a.status_siswa.localeCompare(b.status_siswa)),
  };
}
