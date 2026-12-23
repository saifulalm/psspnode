import type { Request, Response } from 'express';
import {
  getBeasiswaDetail,
  listBeasiswa,
  listPesertaBeasiswa,
  type BeasiswaListParams,
} from '../services/beasiswa.service';
import {
  createBeasiswa,
  deleteBeasiswa,
  findBeasiswaForPrint,
  updateBeasiswa,
  type BeasiswaMutationContext,
} from '../services/beasiswa.mutation.service';
import { renderPrintPreview, type PrintField } from '../lib/print';
import { serialize } from '../lib/serialize';
import { notFound, unauthorized } from '../lib/errors';

/**
 * Controller Beasiswa.
 *
 * R1 mencakup list, create, update, soft-delete, dan print preview.
 * Mutasi enforcing RBAC + row-scope di server — menyembunyikan tombol di UI
 * bukan penjaga tunggal.
 */

/** Ambil user session; konsisten dengan middleware `requireAuth`. */
function currentUser(req: Request) {
  const user = req.session?.user;
  if (!user) throw unauthorized();
  return user;
}

/** Susun konteks mutasi (user, IP, URL) untuk pencatatan audit. */
function mutationContext(req: Request): BeasiswaMutationContext {
  return {
    user: currentUser(req),
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl ?? null,
  };
}

/** Ambil body yang sudah divalidasi oleh middleware `validateBody`. */
function validatedBody<T>(req: Request): T {
  return (req as Request & { validatedBody?: T }).validatedBody as T;
}

/** Ambil query yang sudah divalidasi oleh middleware `validateQuery`. */
function validatedQuery<T>(req: Request): T {
  return (req as Request & { validatedQuery?: T }).validatedQuery as T;
}

/** GET /api/beasiswa */
export async function listBeasiswaHandler(req: Request, res: Response): Promise<void> {
  const query = validatedQuery<BeasiswaListParams>(req);

  const params: BeasiswaListParams = {
    search: query.search,
    page: query.page,
    limit: query.limit,
    orderby: query.orderby,
    ordertype: query.ordertype,
    field: query.field,
    value: query.value,
    status_siswa: query.status_siswa,
    status_beasiswa: query.status_beasiswa,
    status_universitas: query.status_universitas,
    provinsi: query.provinsi,
    negara: query.negara,
    universitas: query.universitas,
    jurusan: query.jurusan,
    jenjang_pendidikan: query.jenjang_pendidikan,
    kelulusan_tepat_waktu: query.kelulusan_tepat_waktu,
  };

  const result = await listBeasiswa(params, currentUser(req));

  res.json({
    data: serialize(result.data),
    meta: result.meta,
  });
}

/**
 * GET /api/beasiswa/peserta
 *
 * Daftar yang dikelompokkan per PESERTA (bukan per baris scholarship).
 *
 * Ini yang dipakai halaman Profil Beasiswa: seorang peserta dengan
 * jenjang S1 & S2 tampil SATU BARIS dengan kedua jenjang tertera, dan
 * drawer detailnya menampilkan seluruh baris S1 + S2 sekaligus.
 */
export async function listPesertaBeasiswaHandler(req: Request, res: Response): Promise<void> {
  const query = validatedQuery<BeasiswaListParams>(req);

  const params: BeasiswaListParams = {
    search: query.search,
    page: query.page,
    limit: query.limit,
    orderby: query.orderby,
    ordertype: query.ordertype,
    field: query.field,
    value: query.value,
    status_siswa: query.status_siswa,
    status_beasiswa: query.status_beasiswa,
    status_universitas: query.status_universitas,
    provinsi: query.provinsi,
    negara: query.negara,
    universitas: query.universitas,
    jurusan: query.jurusan,
    jenjang_pendidikan: query.jenjang_pendidikan,
    kelulusan_tepat_waktu: query.kelulusan_tepat_waktu,
    transkrip: query.transkrip,
    invoice: query.invoice,
  };

  const result = await listPesertaBeasiswa(params, currentUser(req));

  res.json({
    data: serialize(result.data),
    meta: result.meta,
  });
}

/**
 * GET /api/beasiswa/:id
 *
 * Baris di luar row-scope_user dianggap tidak ada (404), bukan 403 — supaya
 * keberadaan baris milik wilayah lain tidak bocor.
 */
export async function getBeasiswaHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const result = await getBeasiswaDetail(id, currentUser(req));

  if (!result) {
    throw notFound(`Beasiswa dengan id ${id} tidak ditemukan`);
  }

  res.json({ data: serialize(result) });
}

/** POST /api/beasiswa */
export async function createBeasiswaHandler(req: Request, res: Response): Promise<void> {
  const input = validatedBody<Parameters<typeof createBeasiswa>[0]>(req);
  const result = await createBeasiswa(input, mutationContext(req));

  res.status(201).json({ data: serialize(result.data) });
}

/** PATCH /api/beasiswa/:id */
export async function updateBeasiswaHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const input = validatedBody<Parameters<typeof updateBeasiswa>[1]>(req);
  const result = await updateBeasiswa(id, input, mutationContext(req));

  res.json({ data: serialize(result.data) });
}

/** DELETE /api/beasiswa/:id */
export async function deleteBeasiswaHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const result = await deleteBeasiswa(id, mutationContext(req));

  res.json({ data: { id: result.id, deleted: true } });
}

/**
 * POST /api/beasiswa/:id/print
 *
 * Mengembalikan HTML siap cetak (bukan JSON) supaya bisa langsung dibuka
 * di tab baru dan dicetak dari browser.
 */
export async function printBeasiswaHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const result = await findBeasiswaForPrint(id, currentUser(req));

  if (!result) {
    throw notFound(`Beasiswa dengan id ${id} tidak ditemukan`);
  }

  // Label memakai nama kolom yang sama seperti legacy agar hasil cetak
  // mudah dibandingkan dengan dokumen lama.
  const fields: PrintField[] = [
    { label: 'ID Beasiswa', value: result.data.id },
    { label: 'Nama Siswa', value: result.siswa.nama ?? result.data.nama_siswa },
    { label: 'Nama Siswa (Snapshot)', value: result.data.nama_siswa },
    { label: 'NIK', value: result.siswa.nik ?? result.data.nik },
    { label: 'Jenis Kelamin', value: result.data.jenis_kelamin ?? result.siswa.jkelamin },
    { label: 'Email', value: result.siswa.email },
    { label: 'Telepon', value: result.siswa.notelp },
    { label: 'Provinsi', value: result.siswa.provinsi },
    { label: 'Kabupaten/Kota', value: result.siswa.kabkota },
    { label: 'Alamat', value: result.siswa.alamat },
    { label: 'Status Siswa', value: result.data.status_siswa },
    { label: 'Status Beasiswa', value: result.data.status_beasiswa },
    { label: 'Negara', value: result.data.negara },
    { label: 'Negara Bagian', value: result.data.negara_bagian },
    { label: 'Universitas', value: result.data.universitas },
    { label: 'Jurusan', value: result.data.jurusan },
    { label: 'Jenjang Pendidikan', value: result.data.jenjang_pendidikan },
    { label: 'Tanggal Release Transkrip', value: result.data.tanggal_release_transkrip },
    { label: 'IPK', value: result.data.ipk },
    { label: 'IP Semester Terakhir', value: result.data.ip_semester_terakhir },
    { label: 'Tahun Dimulai Beasiswa', value: result.data.tahun_dimulai_beasiswa },
    { label: 'Tahun Akhir Beasiswa', value: result.data.tahun_akhir_beasiswa },
    { label: 'Estimasi Kelulusan', value: result.data.estimasi_kelulusan },
    { label: 'Kelulusan Tepat Waktu', value: result.data.kelulusan_tepat_waktu },
    { label: 'Status Universitas', value: result.data.status_universitas },
    { label: 'Informasi Periode IPK', value: result.data.informasi_periode_ipk },
    { label: 'Rekomendasi', value: result.data.rekomendasi },
    { label: 'Website Universitas', value: result.data.website_universitas },
    { label: 'Mata Uang', value: result.data.mata_uang },
    { label: 'Biaya Hidup', value: result.data.biaya_hidup },
    { label: 'Realisasi Biaya Hidup', value: result.data.realisasi_biayahidup },
    { label: 'Biaya Pendidikan', value: result.data.biaya_pendidikan },
    { label: 'Realisasi Biaya Pendidikan', value: result.data.realisasi_biayapendidikan },
    { label: 'Tunggakan', value: result.data.tunggakan },
    { label: 'Rekening Siswa', value: result.data.norek_siswa },
    { label: 'Rekening Universitas', value: result.data.norek_universitas },
    { label: 'Catatan Evaluasi Transkrip KHS', value: result.data.catatan_evaluasi_transkrip_khs },
    { label: 'Keterangan', value: result.data.keterangan },
    { label: 'Notes', value: result.data.notes },
    { label: 'Email Akademik', value: result.data.email_akademik },
    { label: 'Dientry Oleh', value: result.data.dientry_oleh },
  ];

  res.type('html').send(renderPrintPreview('Detail Beasiswa', fields));
}
