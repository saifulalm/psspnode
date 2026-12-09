import type { Prisma } from '@prisma/client';
import type { CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { buildRelationScopePredicate, buildSiswaScopePredicate } from './scope.service';

/**
 * Service dokumen peserta (R15).
 *
 * Tabel `dokumen` menyimpan berkas administrative tiap peserta: KTP,
 * FERPA, I20, paspor, visa, surat sponsor, panduan kurikulum, transkrip,
 * dan invoice. Modul ini hanya dibaca (read-only) — dipakai tab "Arsip &
 * Dokumen" pada halaman profil beasiswa.
 *
 * Row-scope: `dokumen` punya relasi `siswa`, jadi predicate-nya sama
 * dengan `buildRelationScopePredicate` — role `provinsi` hanya melihat
 * dokumen peserta di wilayahnya, role `kabkota` sesuai kabupaten/kota,
 * dan role tak tercakup CASE legacy (siswa, gubernur, kemenlu) tidak
 * melihat baris mana pun (fail-closed).
 */

/** Bentuk baris dokumen yang dikembalikan ke klien (snake_case). */
export interface DokumenSiswa {
  /** Id baris dokumen. */
  id: number;
  /** Berkas KTP. */
  ktp: string | null;
  /** Berkas FERPA. */
  ferpa: string | null;
  /** Berkas I20. */
  i20: string | null;
  /** Berkas paspor. */
  passport: string | null;
  /** Berkas visa. */
  visa: string | null;
  /** Surat sponsor. */
  surat_sponsor: string | null;
  /** Panduan kurikulum. */
  panduan_kurikulum: string | null;
  /** Tahun akademik berkas. */
  tahun_akademik: string | null;
  /** Jenjang studi yang menjadi konteks berkas ini. */
  jenjang: string | null;
  /** Nama berkas transkrip. */
  transkrip: string | null;
  /** Tautan transkrip. */
  link_transkrip: string | null;
  /** Tanggal rilis transkrip (ISO). */
  tanggal_transkrip: string | null;
  /** Status transkrip. */
  status_transkrip: string | null;
  /** Nama berkas invoice. */
  invoice: string | null;
  /** Tautan invoice. */
  link_invoice: string | null;
  /** Tanggal rilis invoice (ISO). */
  tanggal_invoice: string | null;
  /** Status invoice. */
  status_invoice: string | null;
  /** Keterangan. */
  keterangan: string | null;
}

/** Ubah nilai tanggal Prisma menjadi string ISO (atau null). */
function isoTanggal(nilai: Date | null): string | null {
  return nilai ? nilai.toISOString() : null;
}

/**
 * Ambil seluruh dokumen milik seorang peserta.
 *
 * Mengembalikan `null` bila peserta tak ada ATAU berada di luar wilayah
 * user — konsisten dengan `getSiswaDetail`. Kedua kondisi sengaja
 * disamakan agar keberadaan peserta di luar wilayah tak bocor lewat
 * perbedaan kode status.
 *
 * @param siswaId Id peserta.
 * @param user User yang sedang login (untuk row-scope).
 */
export async function listDokumenSiswa(
  siswaId: number,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<DokumenSiswa[] | null> {
  const scopeSiswa = buildSiswaScopePredicate<Prisma.SiswaWhereInput>(user);
  const scopeDokumen = buildRelationScopePredicate<Prisma.DokumenWhereInput>(user);

  // Cek keberadaan peserta DULU, dengan scope yang sama — supaya siswa
  // di luar wilayah menghasilkan 404, bukan array kosong.
  //
  // `buildSiswaScopePredicate` (bukan `buildRelationScopePredicate`) karena
  // tabel `siswa` tak punya relasi `siswa` ke dirinya sendiri.
  const siswa = await prisma.siswa.findFirst({
    where: {
      id: BigInt(siswaId),
      deleted_at: null,
      AND: [scopeSiswa],
    },
    select: { id: true },
  });

  if (!siswa) return null;

  const rows = await prisma.dokumen.findMany({
    where: {
      siswa_id: BigInt(siswaId),
      deleted_at: null,
      AND: [scopeDokumen],
    },
    orderBy: { id: 'asc' },
  });

  return rows.map((baris) => ({
    id: Number(baris.id),
    ktp: baris.ktp,
    ferpa: baris.ferpa,
    i20: baris.i20,
    passport: baris.passport,
    visa: baris.visa,
    surat_sponsor: baris.surat_sponsor,
    panduan_kurikulum: baris.panduan_kurikulum,
    tahun_akademik: baris.tahun_akademik,
    jenjang: baris.jenjang,
    transkrip: baris.transkrip,
    link_transkrip: baris.link_transkrip,
    tanggal_transkrip: isoTanggal(baris.tanggal_transkrip),
    status_transkrip: baris.status_transkrip,
    invoice: baris.invoice,
    link_invoice: baris.link_invoice,
    tanggal_invoice: isoTanggal(baris.tanggal_invoice),
    status_invoice: baris.status_invoice,
    keterangan: baris.keterangan,
  }));
}
