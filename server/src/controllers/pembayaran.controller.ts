import type { Request, Response } from 'express';
import {
  getPembayaranDetail,
  getPembayaranOptions,
  listPembayaran,
  type PembayaranListParams,
} from '../services/pembayaran.service';
import {
  createPembayaran,
  deletePembayaran,
  findPembayaranForPrint,
  updatePembayaran,
  type PembayaranMutationContext,
} from '../services/pembayaran.mutation.service';
import { renderPrintPreview, type PrintField } from '../lib/print';
import { serialize } from '../lib/serialize';
import { notFound, unauthorized } from '../lib/errors';
import { getRincianInvoice, namaBerkasLink } from '../services/invoice-rincian.service';
import { uploadFileExists } from '../services/upload.service';

/**
 * Controller Pembayaran (Invoice & Transkrip).
 *
 * Modul ini adalah padanan Node dari legacy `PembayaranController.php`.
 * RBAC + row-scope ditegakkan di server — menyembunyikan tombol di UI
 * bukan penjaga tunggal.
 */

/** Ambil user session; konsisten dengan middleware `requireAuth`. */
function currentUser(req: Request) {
  const user = req.session?.user;
  if (!user) throw unauthorized();
  return user;
}

/** Susun konteks mutasi (user, IP, URL) untuk pencatatan audit. */
function mutationContext(req: Request): PembayaranMutationContext {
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

/** GET /api/pembayaran */
export async function listPembayaranHandler(req: Request, res: Response): Promise<void> {
  const query = validatedQuery<PembayaranListParams>(req);

  const params: PembayaranListParams = {
    search: query.search,
    page: query.page,
    limit: query.limit,
    orderby: query.orderby,
    ordertype: query.ordertype,
    field: query.field,
    value: query.value,
    status_pembayaran: query.status_pembayaran,
    status_pembayaran_exact: query.status_pembayaran_exact,
    tahun_akademik: query.tahun_akademik,
    semester: query.semester,
    jenjang: query.jenjang,
    provinsi: query.provinsi,
    siswa_id: query.siswa_id,
  };

  const result = await listPembayaran(params, currentUser(req));

  // Tautan berkas hanya bisa dibuka bila filenya benar-benar ada di disk.
  // Ratusan baris legacy menunjuk PDF yang tidak ikut termigrasi, jadi UI
  // perlu tahu bedanya tanpa mencoba membuka tiap tautan satu per satu.
  const bisaDibuka = (nilai: unknown): boolean => {
    if (nilai == null) return false;
    const teks = String(nilai).trim();
    if (!teks) return false;
    if (/^https?:\/\//i.test(teks)) return true;
    return uploadFileExists(namaBerkasLink(teks), 'file');
  };

  const data = (result.data as Record<string, unknown>[]).map((row) => ({
    ...row,
    berkas: {
      invoice: bisaDibuka(row.invoice_link),
      transcript: bisaDibuka(row.transcript_link),
      bukti: bisaDibuka(row.bukti_pembayaran),
    },
  }));

  res.json({
    data: serialize(data),
    meta: result.meta,
  });
}

/** GET /api/pembayaran/options */
export async function optionsPembayaranHandler(req: Request, res: Response): Promise<void> {
  const result = await getPembayaranOptions(currentUser(req));
  res.json({ data: serialize(result) });
}

/** GET /api/pembayaran/:id */
export async function getPembayaranHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const result = await getPembayaranDetail(id, currentUser(req));

  if (!result) {
    throw notFound(`Pembayaran dengan id ${id} tidak ditemukan`);
  }

  res.json({ data: serialize(result) });
}

/**
 * GET /api/pembayaran/:id/rincian
 *
 * Rincian nominal yang terbaca dari invoice PDF baris ini. Bila invoice
 * berupa scan (tidak ada teks) hasilnya `tersedia: false` — UI lalu
 * mengandalkan tautan PDF, bukan angka kosong.
 */
export async function getRincianPembayaranHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const result = await getPembayaranDetail(id, currentUser(req));

  if (!result) {
    throw notFound(`Pembayaran dengan id ${id} tidak ditemukan`);
  }

  const baris = result as { invoice_link?: string | null; total_invoice?: unknown };
  const rincian = getRincianInvoice(baris.invoice_link);

  res.json({
    data: {
      tersedia: Boolean(rincian),
      sumber: rincian?.file ?? null,
      currency: rincian?.currency ?? 'USD',
      charges: rincian?.charges ?? null,
      credits: rincian?.credits ?? null,
      balance: rincian?.balance ?? null,
      total: rincian?.total ?? null,
      jenis: rincian?.jenis ?? null,
      total_invoice: baris.total_invoice === null || baris.total_invoice === undefined
        ? null
        : Number(baris.total_invoice),
      statement_date: rincian?.statement_date ?? null,
      due_date: rincian?.due_date ?? null,
      due_date_text: rincian?.due_date_text ?? null,
      invoice_number: rincian?.invoice_number ?? null,
      semester: rincian?.semester ?? null,
      student_name: rincian?.student_name ?? null,
    },
  });
}
export async function createPembayaranHandler(req: Request, res: Response): Promise<void> {
  const input = validatedBody<Parameters<typeof createPembayaran>[0]>(req);
  const result = await createPembayaran(input, mutationContext(req));

  res.status(201).json({ data: serialize(result.data) });
}

/** PATCH /api/pembayaran/:id */
export async function updatePembayaranHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const input = validatedBody<Parameters<typeof updatePembayaran>[1]>(req);
  const result = await updatePembayaran(id, input, mutationContext(req));

  res.json({ data: serialize(result.data) });
}

/** DELETE /api/pembayaran/:id */
export async function deletePembayaranHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const result = await deletePembayaran(id, mutationContext(req));

  res.json({ data: { id: result.id, deleted: true } });
}

/**
 * POST /api/pembayaran/:id/print
 *
 * Mengembalikan HTML siap cetak (bukan JSON) supaya bisa langsung dibuka
 * di tab baru dan dicetak dari browser.
 */
export async function printPembayaranHandler(req: Request, res: Response): Promise<void> {
  const id = Number(req.params.id);
  const result = await findPembayaranForPrint(id, currentUser(req));

  if (!result) {
    throw notFound(`Pembayaran dengan id ${id} tidak ditemukan`);
  }

  const fields: PrintField[] = [
    { label: 'ID Pembayaran', value: result.data.id },
    { label: 'Nama Siswa', value: result.siswa.nama ?? result.data.nama_siswa },
    { label: 'NIK', value: result.siswa.nik },
    { label: 'Provinsi', value: result.siswa.provinsi ?? result.data.provinsi },
    { label: 'Kab/Kota', value: result.siswa.kabkota },
    { label: 'Tahun Akademik', value: result.data.tahun_akademik },
    { label: 'Semester', value: result.data.semester },
    { label: 'Status Pembayaran', value: result.data.status_pembayaran },
    { label: 'Total Invoice', value: result.data.total_invoice },
    { label: 'Dokumen Transkrip', value: result.data.transcript_link },
    { label: 'Tanggal Rilis Transkrip', value: result.data.tanggal_rilis_transcript },
    { label: 'Dokumen Invoice', value: result.data.invoice_link },
    { label: 'Tanggal Rilis Invoice', value: result.data.tanggal_rilis_invoice },
    { label: 'Keterangan Invoice', value: result.data.keterangan_invoice },
    { label: 'Tanggal Pembayaran', value: result.data.tanggal_pembayaran },
    { label: 'Bukti Pembayaran', value: result.data.bukti_pembayaran },
    { label: 'Aktif Record', value: result.data.aktif_record },
    { label: 'Dientry Oleh', value: result.data.dientry_oleh },
  ];

  res.type('html').send(renderPrintPreview('Rincian Invoice & Transkrip', fields));
}
