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

/** Bentuk satu berkas unggahan peserta (tabel `dokumen_upload`). */
export interface UnggahanSiswa {
  /** Id baris unggahan. */
  id: number;
  /** Nama jenis dokumen (KTP, transkrip, invoice, …). */
  tipe: string;
  /** Jenjang studi berkas ini (S1, S2, Profesi, …). */
  jenjang: string | null;
  /** Tahun akademik berkas. */
  tahun_akademik: number | null;
  /** Semester berkas (Ganjil/Genap). */
  semester: string | null;
  /** Nama berkas di server. */
  nama_berkas: string;
  /** Nama berkas asli saat diunggah. */
  nama_asli: string | null;
  /** MIME berkas. */
  tipe_berkas: string | null;
  /** Ukuran berkas (byte). */
  ukuran_berkas: number | null;
  /** Tanggal terbit berkas (ISO). */
  tanggal_terbit: string | null;
  /** Tanggal kadaluarsa berkas (ISO). */
  tanggal_kadaluarsa: string | null;
  /** Status berkas (mis. Terverifikasi). */
  status: string | null;
  /** Catatan verifikator. */
  catatan: string | null;
  /** IP semester pada berkas transkrip. */
  ip: number | null;
  /** IPK pada berkas transkrip. */
  ipk: number | null;
  /** Waktu unggah (ISO). */
  diunggah_pada: string | null;
}

/** Ubah nilai tanggal Prisma menjadi string ISO (atau null). */
function isoTanggal(nilai: Date | null): string | null {
  return nilai ? nilai.toISOString() : null;
}

/** Ubah `Decimal` Prisma menjadi angka biasa (atau null). */
function angkaDesimal(nilai: Prisma.Decimal | null): number | null {
  return nilai === null ? null : Number(nilai);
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

/**
 * Daftar berkas unggahan peserta (`dokumen_upload`).
 *
 * Tabel `dokumen` di atas menyimpan tautan administratif lama; berkas yang
 * benar-benar diunggah lewat aplikasi tersimpan di `dokumen_upload` beserta
 * jenjang, tahun akademik, dan IP/IPK transkrip. Tanpa endpoint ini berkas
 * tersebut tidak pernah tampil di profil peserta.
 *
 * Row-scope sama dengan `listDokumenSiswa`: peserta di luar wilayah
 * menghasilkan `null` → controller melempar 404.
 *
 * @param siswaId Id peserta.
 * @param user User yang sedang login (untuk row-scope).
 */
export async function listUnggahanSiswa(
  siswaId: number,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Promise<UnggahanSiswa[] | null> {
  const scopeSiswa = buildSiswaScopePredicate<Prisma.SiswaWhereInput>(user);

  const siswa = await prisma.siswa.findFirst({
    where: {
      id: BigInt(siswaId),
      deleted_at: null,
      AND: [scopeSiswa],
    },
    select: { id: true },
  });

  if (!siswa) return null;

  const rows = await prisma.dokumenUpload.findMany({
    where: {
      siswa_id: BigInt(siswaId),
      is_deleted: false,
    },
    include: {
      dokumenTipe: { select: { nama_tipe: true } },
    },
    orderBy: [{ tahun_akademik: 'desc' }, { id: 'desc' }],
  });

  return rows.map((baris) => ({
    id: Number(baris.id),
    tipe: baris.dokumenTipe.nama_tipe,
    jenjang: baris.jenjang,
    tahun_akademik: baris.tahun_akademik,
    semester: baris.semester,
    nama_berkas: baris.filename,
    nama_asli: baris.original_filename,
    tipe_berkas: baris.file_type,
    ukuran_berkas: baris.file_size,
    tanggal_terbit: isoTanggal(baris.issue_date),
    tanggal_kadaluarsa: isoTanggal(baris.expiry_date),
    status: baris.status,
    catatan: baris.notes,
    ip: angkaDesimal(baris.ip),
    ipk: angkaDesimal(baris.ipk),
    diunggah_pada: isoTanggal(baris.created_at),
  }));
}
