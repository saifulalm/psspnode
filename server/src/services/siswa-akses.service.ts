import { prisma } from '../lib/prisma';
import { notFound } from '../lib/errors';
import { writeAudit } from './audit.service';

/**
 * Akses fitur per siswa.
 *
 * Administrator menentukan centang untuk setiap siswa; bila belum pernah
 * diatur, server menghitung **default dari data yang sudah ada** supaya
 * siswa yang datanya memang ada tidak terkunci dan siswa tanpa data tidak
 * melihat menu kosong. Centang administrator selalu menang atas default.
 */

/** Fitur yang dapat diatur. `portal`, `profil`, dan `forum` selalu aktif. */
export const FITUR_SISWA = ['beasiswa', 'pembayaran', 'dokumen', 'universitas'] as const;
export type FiturSiswa = typeof FITUR_SISWA[number];

/** Keputusan administrator: `true`/`false` per fitur; `undefined` = belum diatur. */
export type AksesSiswa = Partial<Record<FiturSiswa, boolean>>;

/** Satu baris fitur beserta asal keputusannya. */
export interface FiturEfektif {
  fitur: FiturSiswa;
  diizinkan: boolean;
  /** `true` bila nilai datang dari centang administrator, bukan default data. */
  diatur: boolean;
}

/** Label kolom profil yang dihitung pada indikator kekurangan data. */
const KOLOM_DATA: { kunci: FiturSiswa; label: string; kolom: string[] }[] = [
  { kunci: 'beasiswa', label: 'Profil Beasiswa', kolom: ['universitas', 'jenjang_pendidikan', 'status_siswa'] },
  { kunci: 'pembayaran', label: 'Invoice & Transkrip', kolom: ['Invoice_Link', 'Status_Pembayaran'] },
  { kunci: 'dokumen', label: 'Arsip & Dokumen', kolom: ['KTP', 'Passport'] },
  { kunci: 'universitas', label: 'Profil Universitas', kolom: ['universitas'] },
];

/** Baca centang tersimpan milik satu siswa (tanpa default). */
export async function bacaAksesSiswa(siswaId: bigint): Promise<AksesSiswa> {
  const rows = await prisma.$queryRaw<{ fitur: FiturSiswa; diizinkan: boolean }[]>`
    SELECT fitur, diizinkan FROM siswa_akses WHERE siswa_id = ${siswaId}`;
  return Object.fromEntries(rows.map(({ fitur, diizinkan }) => [fitur, diizinkan]));
}

/**
 * Data yang sudah dimiliki siswa — dasar indikator kekurangan data.
 *
 * Nilai ini HANYA informatif: administrator yang memutuskan centang.
 * Server tidak pernah memakai fungsi ini untuk membuka/menutup akses.
 */
export async function hitungDefault(siswaId: bigint): Promise<Record<FiturSiswa, boolean>> {
  const [beasiswa, pembayaran, dokumen, unggahan] = await Promise.all([
    prisma.beasiswa.count({ where: { siswa_id: siswaId, deleted_at: null } }),
    prisma.pembayaran.count({ where: { siswa_id: siswaId, deleted_at: null } }),
    prisma.dokumen.count({ where: { siswa_id: siswaId, deleted_at: null } }),
    prisma.dokumenUpload.count({ where: { siswa_id: siswaId, is_deleted: false } }),
  ]);
  return {
    beasiswa: beasiswa > 0,
    pembayaran: pembayaran > 0,
    dokumen: dokumen > 0 || unggahan > 0,
    universitas: beasiswa > 0,
  };
}

/**
 * Gabungkan default dengan centang administrator.
 *
 * Default = **boleh** (paritas legacy: role `siswa` punya `list`+`view` dan
 * row-scope mengembalikan 0 baris). Centang administrator yang menentukan
 * akses akhir; fitur yang belum pernah diatur tetap mengikuti default.
 */
export async function aksesEfektifSiswa(siswaId: bigint): Promise<FiturEfektif[]> {
  const tersimpan = await bacaAksesSiswa(siswaId);
  return FITUR_SISWA.map((fitur) => {
    const diatur = tersimpan[fitur];
    return { fitur, diizinkan: diatur ?? true, diatur: diatur !== undefined };
  });
}

/** Cek satu fitur untuk satu siswa. */
export async function bolehAkses(siswaId: bigint, fitur: FiturSiswa): Promise<boolean> {
  const daftar = await aksesEfektifSiswa(siswaId);
  return daftar.find((baris) => baris.fitur === fitur)?.diizinkan ?? false;
}

/**
 * Simpan centang administrator untuk satu siswa.
 *
 * Hanya fitur yang dikirim yang berubah; fitur lain dibiarkan. Perubahan
 * menulis `audit_log` + `app_logs` di transaksi yang sama.
 */
export async function simpanAksesSiswa(siswaId: bigint, akses: AksesSiswa, actor: number) {
  return prisma.$transaction(async (tx) => {
    const ada = await tx.$queryRaw<{ id: bigint }[]>`
      SELECT id FROM siswa WHERE id = ${siswaId} AND deleted_at IS NULL FOR UPDATE`;
    if (!ada.length) throw notFound('Siswa tidak ditemukan');

    for (const fitur of FITUR_SISWA) {
      const nilai = akses[fitur];
      if (nilai === undefined) continue;
      const [lama] = await tx.$queryRaw<{ id: bigint; diizinkan: boolean }[]>`
        SELECT id, diizinkan FROM siswa_akses WHERE siswa_id = ${siswaId} AND fitur = ${fitur}`;
      if (lama?.diizinkan === nilai) continue;

      const [row] = await tx.$queryRaw<{ id: bigint }[]>`
        INSERT INTO siswa_akses (siswa_id, fitur, diizinkan, diatur_oleh)
        VALUES (${siswaId}, ${fitur}, ${nilai}, ${BigInt(actor)})
        ON CONFLICT (siswa_id, fitur) DO UPDATE
          SET diizinkan = EXCLUDED.diizinkan,
              diatur_oleh = EXCLUDED.diatur_oleh,
              updated_at = CURRENT_TIMESTAMP
        RETURNING id`;
      await writeAudit({
        tx,
        table: 'siswa_akses',
        action: lama ? 'UPDATE' : 'INSERT',
        recordId: String(row.id),
        userId: actor,
        oldData: lama ? { diizinkan: lama.diizinkan } : null,
        newData: { siswa_id: String(siswaId), fitur, diizinkan: nilai },
      });
    }
  });
}

/** Ringkasan indikator: kolom data yang masih kosong untuk siswa ini. */
export interface IndikatorSiswa {
  siswa_id: number;
  nama: string;
  provinsi: string | null;
  email: string | null;
  /** Nama fitur yang datanya masih kosong — panduan keputusan administrator. */
  kurang: string[];
  akses: FiturEfektif[];
}

/**
 * Baris tabel Akses Siswa — satu siswa beserta kelengkapan datanya.
 *
 * `jumlah_*` dipakai untuk kolom tabel; `kurang` tetap dipakai sebagai
 * panduan administrator (fitur yang datanya belum ada).
 */
export interface BarisAksesSiswa extends IndikatorSiswa {
  /** Kunci baris tabel (sama dengan `siswa_id`). */
  id: number;
  /** Nomor induk kependudukan (identitas peserta). */
  nik: string | null;
  /** Kabupaten/kota peserta. */
  kabkota: string | null;
  /** Apakah peserta sudah punya akun login. */
  punya_akun: boolean;
  /** Jumlah baris beasiswa (S1/S2/S3). */
  jumlah_beasiswa: number;
  /** Jumlah invoice/transkrip. */
  jumlah_pembayaran: number;
  /** Jumlah arsip dokumen (termasuk berkas unggahan). */
  jumlah_dokumen: number;
  /** Jumlah fitur yang dimatikan administrator. */
  jumlah_dimatikan: number;
  /** Jumlah fitur yang punya keputusan administrator tersimpan. */
  jumlah_diatur: number;
}

/** Filter status akses yang bisa dipilih administrator. */
export type FilterStatusAkses = 'semua' | 'diatur' | 'otomatis' | 'dimatikan';

/** Parameter daftar Akses Siswa. */
export interface ParamsAksesSiswa {
  /** Kata kunci nama/email/NIK. */
  cari?: string;
  /** Filter provinsi (persis, tanpa prefiks "Provinsi "). */
  provinsi?: string;
  /** Filter status akses. */
  status?: FilterStatusAkses;
  /** Halaman aktif (1-based). */
  page?: number;
  /** Jumlah baris per halaman. */
  limit?: number;
}

/** Hasil daftar berpaginasi. */
export interface HasilAksesSiswa {
  data: BarisAksesSiswa[];
  meta: { total: number; page: number; limit: number; pages: number };
}

/** Batas baris per halaman — cukup untuk administrator memindai daftar. */
const LIMIT_MAKS = 200;

/**
 * Daftar Akses Siswa yang bisa dipaginasi & difilter.
 *
 * Penghitungan jumlah data (`beasiswa`, `pembayaran`, `dokumen`) memakai
 * `groupBy` per halaman — bukan satu query per baris — supaya daftar 1.622
 * peserta tetap cepat.
 */
export async function daftarAksesSiswaTerpaginasi(
  params: ParamsAksesSiswa = {},
): Promise<HasilAksesSiswa> {
  const kata = params.cari?.trim();
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(LIMIT_MAKS, Math.max(1, params.limit ?? 25));

  const where = {
    deleted_at: null,
    ...(kata
      ? {
          OR: [
            { nama: { contains: kata, mode: 'insensitive' as const } },
            { email: { contains: kata, mode: 'insensitive' as const } },
            { nik: { contains: kata } },
          ],
        }
      : {}),
    ...(params.provinsi?.trim()
      ? { provinsi: { equals: params.provinsi.trim(), mode: 'insensitive' as const } }
      : {}),
  };

  const total = await prisma.siswa.count({ where });
  const siswa = await prisma.siswa.findMany({
    where,
    orderBy: { nama: 'asc' },
    skip: (page - 1) * limit,
    take: limit,
    select: {
      id: true,
      nama: true,
      provinsi: true,
      kabkota: true,
      email: true,
      nik: true,
      user_id: true,
    },
  });

  const ids = siswa.map((baris) => baris.id);
  const [beasiswa, pembayaran, dokumen, unggahan, tersimpan] = await Promise.all([
    prisma.beasiswa.groupBy({
      by: ['siswa_id'],
      where: { siswa_id: { in: ids }, deleted_at: null },
      _count: { _all: true },
    }),
    prisma.pembayaran.groupBy({
      by: ['siswa_id'],
      where: { siswa_id: { in: ids }, deleted_at: null },
      _count: { _all: true },
    }),
    prisma.dokumen.groupBy({
      by: ['siswa_id'],
      where: { siswa_id: { in: ids }, deleted_at: null },
      _count: { _all: true },
    }),
    prisma.dokumenUpload.groupBy({
      by: ['siswa_id'],
      where: { siswa_id: { in: ids }, is_deleted: false },
      _count: { _all: true },
    }),
    prisma.$queryRaw<{ siswa_id: bigint; fitur: FiturSiswa; diizinkan: boolean }[]>`
      SELECT siswa_id, fitur, diizinkan FROM siswa_akses WHERE siswa_id = ANY(${ids})`,
  ]);

  const jumlah = (rows: { siswa_id: bigint | null; _count?: { _all: number } }[]) => {
    const peta = new Map<string, number>();
    for (const row of rows) peta.set(String(row.siswa_id), Number(row._count?._all ?? 0));
    return peta;
  };
  const petaBeasiswa = jumlah(beasiswa);
  const petaPembayaran = jumlah(pembayaran);
  const petaDokumen = jumlah(dokumen);
  const petaUnggahan = jumlah(unggahan);

  const petaCentang = new Map<string, AksesSiswa>();
  for (const row of tersimpan) {
    const kunci = String(row.siswa_id);
    petaCentang.set(kunci, { ...(petaCentang.get(kunci) ?? {}), [row.fitur]: row.diizinkan });
  }

  const baris: BarisAksesSiswa[] = siswa.map((row) => {
    const kunci = String(row.id);
    const default_: Record<FiturSiswa, boolean> = {
      beasiswa: (petaBeasiswa.get(kunci) ?? 0) > 0,
      pembayaran: (petaPembayaran.get(kunci) ?? 0) > 0,
      dokumen: (petaDokumen.get(kunci) ?? 0) > 0 || (petaUnggahan.get(kunci) ?? 0) > 0,
      universitas: (petaBeasiswa.get(kunci) ?? 0) > 0,
    };
    const centang = petaCentang.get(kunci) ?? {};
    // Default = boleh (paritas legacy); centang administrator yang mengubah.
    const akses = FITUR_SISWA.map((fitur) => ({
      fitur,
      diizinkan: centang[fitur] ?? true,
      diatur: centang[fitur] !== undefined,
    }));

    return {
      id: Number(row.id),
      siswa_id: Number(row.id),
      nama: row.nama,
      provinsi: row.provinsi,
      kabkota: row.kabkota,
      email: row.email,
      nik: row.nik,
      punya_akun: row.user_id !== null,
      jumlah_beasiswa: petaBeasiswa.get(kunci) ?? 0,
      jumlah_pembayaran: petaPembayaran.get(kunci) ?? 0,
      jumlah_dokumen: (petaDokumen.get(kunci) ?? 0) + (petaUnggahan.get(kunci) ?? 0),
      jumlah_dimatikan: akses.filter((item) => item.diatur && !item.diizinkan).length,
      jumlah_diatur: akses.filter((item) => item.diatur).length,
      kurang: KOLOM_DATA.filter((item) => !default_[item.kunci]).map((item) => item.label),
      akses,
    };
  });

  const tersaring = baris.filter((item) => {
    if (params.status === 'diatur') return item.jumlah_diatur > 0;
    if (params.status === 'otomatis') return item.jumlah_diatur === 0;
    if (params.status === 'dimatikan') return item.jumlah_dimatikan > 0;
    return true;
  });

  return {
    data: tersaring,
    meta: {
      total,
      page,
      limit,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

/**
 * Ringkasan angka untuk kartu statistik Akses Siswa.
 *
 * Dihitung di server agar angka di layar sama dengan isi tabel.
 */
export async function ringkasanAksesSiswa(): Promise<{
  total_siswa: number;
  dengan_akun: number;
  dengan_beasiswa: number;
  tanpa_dokumen: number;
}> {
  const [totalSiswa, denganAkun, denganBeasiswa, tanpaDokumen] = await Promise.all([
    prisma.siswa.count({ where: { deleted_at: null } }),
    prisma.siswa.count({ where: { deleted_at: null, user_id: { not: null } } }),
    prisma.beasiswa.groupBy({
      by: ['siswa_id'],
      where: { deleted_at: null },
      _count: { _all: true },
    }),
    prisma.dokumen.groupBy({
      by: ['siswa_id'],
      where: { deleted_at: null },
      _count: { _all: true },
    }),
  ]);

  return {
    total_siswa: totalSiswa,
    dengan_akun: denganAkun,
    dengan_beasiswa: denganBeasiswa.length,
    tanpa_dokumen: totalSiswa - tanpaDokumen.length,
  };
}

/**
 * Daftar siswa + indikator kekurangan data + akses efektif (khusus administrator).
 *
 * Versi tanpa paginasi — dipakai bila pemanggil butuh seluruh daftar.
 */
export async function daftarAksesSiswa(cari?: string): Promise<IndikatorSiswa[]> {
  const hasil = await daftarAksesSiswaTerpaginasi({ cari, limit: LIMIT_MAKS });
  return hasil.data;
}
