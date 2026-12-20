import { existsSync } from 'node:fs';
import type { CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { writeAudit } from './audit.service';
import type { PortalProfilInput } from './portal.schema';
import { AppError } from '../lib/errors';
import { resolveUploadRelativePath } from './upload.service';

/**
 * Portal siswa — data milik SATU mahasiswa yang sedang login.
 *
 * Semua query di sini memakai `siswa_id` hasil `resolveStudentForUser()`,
 * bukan filter dari request. Dengan begitu role `siswa` tidak pernah bisa
 * membaca data mahasiswa lain lewat parameter URL. Portal hanya mengizinkan
 * perubahan profil kontak/domisili miliknya sendiri; data akademik tetap
 * wewenang administrator.
 */

/** Cari baris `siswa` berdasarkan tautan akun yang sudah terverifikasi. */
export async function resolveStudentForUser(user: CurrentUser) {
  if (user.roles.trim().toLowerCase() !== 'siswa') {
    throw new AppError(403, 'FORBIDDEN', 'Portal hanya untuk akun siswa');
  }

  const userId = BigInt(user.id);
  const linked = await prisma.siswa.findFirst({
    where: { user_id: userId, deleted_at: null },
  });
  if (linked) return linked;

  return null;
}

export interface PortalOverview {
  siswa: {
    id: number;
    nama: string;
    nik: string | null;
    email: string | null;
    notelp: string | null;
    jkelamin: string | null;
    tanggallahir: string | null;
    provinsi: string | null;
    kabkota: string | null;
    alamat: string | null;
    profilephoto: string | null;
  };
  akademik: {
    universitas: string | null;
    jurusan: string | null;
    jenjang: string | null;
    negara: string | null;
    ipk: string | null;
    status_siswa: string | null;
    status_beasiswa: string | null;
    tahun_dimulai: number | null;
    tahun_akhir: number | null;
    pembiayaan: {
      biaya_hidup: string | null;
      biaya_pendidikan: string | null;
      realisasi_hidup: string | null;
      realisasi_pendidikan: string | null;
      tunggakan: string | null;
      mata_uang: string | null;
    };
  } | null;
  ringkasan: {
    total_tagihan: number;
    sudah_dibayar: number;
    belum_dibayar: number;
    nominal_tagihan: string;
    nominal_dibayar: string;
    dokumen: number;
  };
  pembayaran: Array<{
    id: number;
    tahun_akademik: number | null;
    semester: string | null;
    total_invoice: string | null;
    status_pembayaran: string | null;
    invoice_link: string | null;
    /** `/api/uploads/<berkas>` hanya bila berkasnya benar-benar ada di disk. */
    invoice_url: string | null;
    bukti_url: string | null;
    tanggal_rilis_invoice: string | null;
    tanggal_pembayaran: string | null;
    bukti_pembayaran: string | null;
  }>;
  dokumen: Array<{
    id: number;
    tipe: string;
    nama_file: string;
    /** URL yang disajikan server (`/api/uploads/<berkas>`). */
    url: string;
    tahun_akademik: number | null;
    semester: string | null;
    status: string | null;
    tanggal: string | null;
  }>;
}

function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

function dec(value: { toString(): string } | null | undefined): string | null {
  return value === null || value === undefined ? null : value.toString();
}

export async function getPortalOverview(user: CurrentUser): Promise<PortalOverview> {
  const siswa = await resolveStudentForUser(user);
  if (!siswa) {
    throw new AppError(
      404,
      'STUDENT_NOT_LINKED',
      'Akun ini belum terhubung ke data mahasiswa. Hubungi administrator PSSP.',
    );
  }

  const [beasiswa, pembayaran, dokumen] = await Promise.all([
    prisma.beasiswa.findFirst({
      where: { siswa_id: siswa.id, deleted_at: null },
      orderBy: [{ tahun_akhir_beasiswa: 'desc' }, { id: 'desc' }],
    }),
    prisma.pembayaran.findMany({
      where: { siswa_id: siswa.id, deleted_at: null, aktif_record: true },
      orderBy: [{ tanggal_rilis_invoice: 'desc' }, { id: 'desc' }],
      take: 100,
      select: {
        id: true,
        tahun_akademik: true,
        semester: true,
        total_invoice: true,
        status_pembayaran: true,
        invoice_link: true,
        tanggal_rilis_invoice: true,
        tanggal_pembayaran: true,
        bukti_pembayaran: true,
      },
    }),
    prisma.dokumenUpload.findMany({
      where: { siswa_id: siswa.id, is_deleted: false },
      orderBy: { created_at: 'desc' },
      take: 100,
      select: {
        id: true,
        tahun_akademik: true,
        semester: true,
        original_filename: true,
        filename: true,
        status: true,
        created_at: true,
        dokumenTipe: { select: { nama_tipe: true } },
      },
    }),
  ]);

  const sudah = pembayaran.filter((row) => row.status_pembayaran === 'Sudah Dibayar');
  const belum = pembayaran.filter((row) => row.status_pembayaran !== 'Sudah Dibayar');
  const nominal = (rows: typeof pembayaran) =>
    rows.reduce((sum, row) => sum + Number(row.total_invoice ?? 0), 0);

  const berkasUrl = (relative: string | null): string | null => {
    const absolute = resolveUploadRelativePath(relative);
    if (!absolute || !existsSync(absolute)) return null;
    const name = relative!.split('/').filter(Boolean).pop();
    return name ? `/api/uploads/${encodeURIComponent(name)}` : null;
  };

  return {
    siswa: {
      id: Number(siswa.id),
      nama: siswa.nama,
      nik: siswa.nik,
      email: siswa.email,
      notelp: siswa.notelp,
      jkelamin: siswa.jkelamin,
      tanggallahir: iso(siswa.tanggallahir),
      provinsi: siswa.provinsi,
      kabkota: siswa.kabkota,
      alamat: siswa.alamat,
      profilephoto: siswa.profilephoto,
    },
    akademik: beasiswa
      ? {
          universitas: beasiswa.universitas,
          jurusan: beasiswa.jurusan,
          jenjang: beasiswa.jenjang_pendidikan,
          negara: beasiswa.negara,
          ipk: dec(beasiswa.ipk),
          status_siswa: beasiswa.status_siswa,
          status_beasiswa: beasiswa.status_beasiswa,
          tahun_dimulai: beasiswa.tahun_dimulai_beasiswa,
          tahun_akhir: beasiswa.tahun_akhir_beasiswa,
          pembiayaan: {
            biaya_hidup: dec(beasiswa.biaya_hidup),
            biaya_pendidikan: dec(beasiswa.biaya_pendidikan),
            realisasi_hidup: dec(beasiswa.realisasi_biayahidup),
            realisasi_pendidikan: dec(beasiswa.realisasi_biayapendidikan),
            tunggakan: dec(beasiswa.tunggakan),
            mata_uang: beasiswa.mata_uang,
          },
        }
      : null,
    ringkasan: {
      total_tagihan: pembayaran.length,
      sudah_dibayar: sudah.length,
      belum_dibayar: belum.length,
      nominal_tagihan: nominal(pembayaran).toFixed(2),
      nominal_dibayar: nominal(sudah).toFixed(2),
      dokumen: dokumen.length,
    },
    pembayaran: pembayaran.map((row) => ({
      id: Number(row.id),
      tahun_akademik: row.tahun_akademik,
      semester: row.semester,
      total_invoice: dec(row.total_invoice),
      status_pembayaran: row.status_pembayaran,
      invoice_link: row.invoice_link,
      invoice_url: berkasUrl(row.invoice_link),
      bukti_url: berkasUrl(row.bukti_pembayaran),
      tanggal_rilis_invoice: iso(row.tanggal_rilis_invoice),
      tanggal_pembayaran: iso(row.tanggal_pembayaran),
      bukti_pembayaran: row.bukti_pembayaran,
    })),
    dokumen: dokumen.map((row) => ({
      id: Number(row.id),
      tipe: row.dokumenTipe.nama_tipe,
      nama_file: row.original_filename ?? row.filename,
      url: `/api/uploads/${encodeURIComponent(row.filename)}`,
      tahun_akademik: row.tahun_akademik,
      semester: row.semester,
      status: row.status,
      tanggal: iso(row.created_at),
    })),
  };
}

/** Label kolom profil yang dihitung pada indikator kelengkapan. */
const KOLOM_PROFIL: { kunci: keyof ProfilSiswa; label: string }[] = [
  { kunci: 'nik', label: 'NIK' },
  { kunci: 'email', label: 'Email' },
  { kunci: 'notelp', label: 'Nomor telepon' },
  { kunci: 'alamat', label: 'Alamat' },
  { kunci: 'provinsi', label: 'Provinsi' },
  { kunci: 'kabkota', label: 'Kabupaten / kota' },
  { kunci: 'jkelamin', label: 'Jenis kelamin' },
  { kunci: 'tanggallahir', label: 'Tanggal lahir' },
  { kunci: 'profilephoto', label: 'Foto profil' },
];

/** Data profil yang boleh dibaca pemiliknya. */
export interface ProfilSiswa {
  id: number;
  nama: string;
  nik: string | null;
  email: string | null;
  notelp: string | null;
  jkelamin: string | null;
  tanggallahir: string | null;
  provinsi: string | null;
  kabkota: string | null;
  alamat: string | null;
  profilephoto: string | null;
}

export interface KelengkapanProfil {
  persen: number;
  terisi: string[];
  kosong: string[];
  total: number;
}

export interface PortalProfil {
  siswa: ProfilSiswa;
  kelengkapan: KelengkapanProfil;
  bolehDiubah: string[];
}

const KOLOM_MANDIRI = ['notelp', 'alamat', 'provinsi', 'kabkota', 'jkelamin', 'tanggallahir'] as const;
const kosongMandiri = (nilai: string | Date | null) =>
  nilai === null || (typeof nilai === 'string' && nilai.trim() === '');

/** Ubah baris `siswa` menjadi profil + indikator kelengkapan. */
function profilDariSiswa(siswa: {
  id: bigint;
  nama: string;
  nik: string | null;
  email: string | null;
  notelp: string | null;
  jkelamin: string | null;
  tanggallahir: Date | null;
  provinsi: string | null;
  kabkota: string | null;
  alamat: string | null;
  profilephoto: string | null;
}): PortalProfil {
  const siswaProfil: ProfilSiswa = {
    id: Number(siswa.id),
    nama: siswa.nama,
    nik: siswa.nik,
    email: siswa.email,
    notelp: siswa.notelp,
    jkelamin: siswa.jkelamin,
    tanggallahir: iso(siswa.tanggallahir),
    provinsi: siswa.provinsi,
    kabkota: siswa.kabkota,
    alamat: siswa.alamat,
    profilephoto: siswa.profilephoto,
  };

  const terisi: string[] = [];
  const kosong: string[] = [];
  for (const kolom of KOLOM_PROFIL) {
    const nilai = siswaProfil[kolom.kunci];
    if (nilai === null || nilai === undefined || String(nilai).trim() === '') kosong.push(kolom.label);
    else terisi.push(kolom.label);
  }

  return {
    siswa: siswaProfil,
    kelengkapan: {
      persen: Math.round((terisi.length / KOLOM_PROFIL.length) * 100),
      terisi,
      kosong,
      total: KOLOM_PROFIL.length,
    },
    bolehDiubah: KOLOM_MANDIRI.filter((kolom) => kosongMandiri(siswa[kolom])),
  };
}

/** Profil mahasiswa yang login, beserta indikator kelengkapan datanya. */
export async function getPortalProfil(user: CurrentUser): Promise<PortalProfil> {
  const siswa = await resolveStudentForUser(user);
  if (!siswa) {
    throw new AppError(
      404,
      'STUDENT_NOT_LINKED',
      'Akun ini belum terhubung ke data mahasiswa. Hubungi administrator PSSP.',
    );
  }
  return profilDariSiswa(siswa);
}

/**
 * Simpan perubahan profil milik akun siswa yang login.
 *
 * Hanya kolom kontak/domisili yang diterima; identitas akademik tidak bisa
 * diubah dari portal. `siswa_id` selalu diambil dari sesi, bukan dari body.
 */
export async function updatePortalProfil(
  user: CurrentUser,
  input: PortalProfilInput,
): Promise<PortalProfil> {
  const siswa = await resolveStudentForUser(user);
  if (!siswa) {
    throw new AppError(
      404,
      'STUDENT_NOT_LINKED',
      'Akun ini belum terhubung ke data mahasiswa. Hubungi administrator PSSP.',
    );
  }

  const { tanggallahir, ...teks } = input;
  const data = { ...teks, ...(tanggallahir ? { tanggallahir: new Date(`${tanggallahir}T00:00:00Z`) } : {}) };
  const kolom = KOLOM_MANDIRI.filter((kunci) => input[kunci] !== undefined);
  const konflik = () => new AppError(422, 'VALIDATION_ERROR',
    'Kolom sudah terisi. Hubungi administrator untuk koreksi.');
  if (kolom.some((kunci) => !kosongMandiri(siswa[kunci]))) throw konflik();

  return prisma.$transaction(async (tx) => {
    const awal = Object.fromEntries(kolom.map((kunci) => [kunci, siswa[kunci]]));
    // PostgreSQL memeriksa ulang kondisi setelah menunggu penulis lain.
    const hasil = await tx.siswa.updateMany({
      where: { ...awal, id: siswa.id, user_id: BigInt(user.id), deleted_at: null },
      data,
    });
    if (hasil.count !== 1) throw konflik();
    await writeAudit({ tx, table: 'siswa', action: 'UPDATE', recordId: String(siswa.id),
      userId: user.id, oldData: awal, newData: data });
    return profilDariSiswa(await tx.siswa.findUniqueOrThrow({ where: { id: siswa.id } }));
  });
}
