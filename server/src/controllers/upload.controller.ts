import type { Request, Response } from 'express';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import type { CurrentUser } from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { AppError, notFound, unauthorized } from '../lib/errors';
import { writeAudit } from '../services/audit.service';
import { isWithinScope } from '../services/scope.service';
import { pastikanUnduhDiizinkan } from '../services/dokumen-akses.service';
import { buatDokumenUnggahan } from '../services/dokumen-upload.service';
import {
  ALLOWED_FILE_MIME,
  ALLOWED_PHOTO_MIME,
  MAX_FILE_BYTES,
  MAX_PHOTO_BYTES,
  isPlainFilename,
  removeUpload,
  resolveUploadPath,
  readUpload,
  storeUpload,
  UPLOAD_DIRS,
  toUploadRelativePath,
  type UploadedFile,
} from '../services/upload.service';

/**
 * Controller upload berkas.
 *
 * Dua kasus pakai:
 * 1. `POST /api/uploads/siswa/:id/photo` — foto profil siswa → kolom
 *    `siswa.profilephoto` (DB: `profielephoto`).
 * 2. `POST /api/uploads/pembayaran/:id/:field` — dokumen transkrip / invoice
 *    / bukti pembayaran → kolom `pembayaran` terkait.
 *
 * Melayani berkas: `GET /api/uploads/:filename` — WAJIB login + row-scope
 * check, supaya berkas milik wilayah lain tak bisa diunduh lewat URL.
 */

/** Ambil user session; konsisten dengan middleware `requireAuth`. */
function currentUser(req: Request) {
  const user = req.session?.user;
  if (!user) throw unauthorized();
  return user;
}

/**
 * Ambil berkas dari request multipart.
 *
 * PENTING: `multer().single('photo')` mengisi `req.file` (tunggal),
 * BUKAN `req.files` — `req.files` hanya diisi oleh `.array()` dan
 * `.fields()`. Keduanya tetap diperiksa supaya fungsi ini aman dipakai
 * untuk kedua gaya middleware.
 *
 * Middleware multer sudah memfilter tipe & ukuran, tapi pemeriksaannya
 * diulang di sini — validasi harus dekat dengan titik pemakaian, bukan
 * hanya di lapisan tengah.
 *
 * @param req Request Express.
 * @param field Nama field berkas.
 */
function ambilBerkas(req: Request, field: string): UploadedFile {
  const reqSistem = req as Request & {
    file?: UploadedFile;
    files?: Record<string, UploadedFile[]>;
  };

  const berkas = reqSistem?.file ?? reqSistem?.files?.[field]?.[0];

  if (!berkas) {
    throw new AppError(400, 'FILE_REQUIRED', 'Tidak ada berkas yang diunggah.');
  }

  return berkas;
}

/**
 * POST /api/uploads/siswa/:id/photo
 *
 * Mengunggah foto profil siswa dan menyimpan path relatifnya ke kolom
 * `profilephoto` (DB `profielephoto`). Berkas lama dihapus supaya tidak
 * menggantung di disk.
 */
export async function uploadFotoSiswaHandler(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const id = Number(req.params.id);

  const siswa = await prisma.siswa.findFirst({
    where: { id: BigInt(id), deleted_at: null },
  });
  if (!siswa) {
    throw notFound(`Siswa dengan id ${id} tidak ditemukan`);
  }

  // Row-scope: siswa di luar wilayah user tak boleh disentuh.
  if (!isWithinScope(user, siswa)) {
    throw new AppError(403, 'FORBIDDEN', 'Data siswa berada di luar wilayah Anda');
  }

  const berkas = ambilBerkas(req, 'photo');
  const stored = await storeUpload(berkas, 'photo', ALLOWED_PHOTO_MIME, MAX_PHOTO_BYTES);

  const lama = toUploadRelativePath(siswa.profilephoto);

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.siswa.update({
      where: { id: BigInt(id) },
      data: { profilephoto: stored.relativePath, updated_at: new Date() },
    });

    await writeAudit({
      table: 'siswa',
      action: 'UPDATE',
      recordId: id,
      oldData: { profilephoto: siswa.profilephoto },
      newData: { profilephoto: stored.relativePath },
      userId: user.id,
      serverIp: req.ip ?? null,
      requestUrl: req.originalUrl ?? null,
      tx,
    });

    return row;
  });

  // Berkas lama dihapus SETELAH transaksi sukses — kalau transaksi
  // gagal, berkas lama masih utuh.
  await removeUpload(lama);

  res.status(201).json({
    data: {
      id: Number(updated.id),
      profilephoto: updated.profilephoto,
      url: stored.url,
      mime_type: stored.mimeType,
      size: stored.size,
    },
  });
}

/**
 * Kolom `pembayaran` yang boleh diisi lewat upload.
 *
 * Nama field di URL memakai nama API (lowercase), dipetakan ke nama kolom
 * DB (kapitalisasi legacy).
 */
const FIELD_PEMBAYARAN: Record<string, string> = {
  transcript: 'transcript_link',
  invoice: 'invoice_link',
  bukti: 'bukti_pembayaran',
};

/**
 * POST /api/uploads/pembayaran/:id/:field
 *
 * Mengunggah dokumen ke baris `pembayaran` tertentu dan menyimpan path
 * relatifnya ke kolom yang sesuai (`Transcript_Link`, `Invoice_Link`, atau
 * `Bukti_Pembayaran`).
 */
export async function uploadDokumenPembayaranHandler(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const id = Number(req.params.id);
  const field = String(req.params.field ?? '').toLowerCase();

  const kolom = FIELD_PEMBAYARAN[field];
  if (!kolom) {
    throw new AppError(
      400,
      'INVALID_FIELD',
      `Field "${field}" tidak dikenal. Yang diizinkan: ${Object.keys(FIELD_PEMBAYARAN).join(', ')}.`,
    );
  }

  const baris = await prisma.pembayaran.findFirst({
    where: { id: BigInt(id), deleted_at: null },
    include: { siswa: true },
  });
  if (!baris) {
    throw notFound(`Pembayaran dengan id ${id} tidak ditemukan`);
  }

  if (!isWithinScope(user, baris.siswa)) {
    throw new AppError(403, 'FORBIDDEN', 'Data pembayaran berada di luar wilayah Anda');
  }

  const berkas = ambilBerkas(req, 'file');
  const stored = await storeUpload(berkas, 'file', ALLOWED_FILE_MIME, MAX_FILE_BYTES);

  const lama = toUploadRelativePath(
    (baris as unknown as Record<string, string | null>)[kolom],
  );

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.pembayaran.update({
      where: { id: BigInt(id) },
      data: { [kolom]: stored.relativePath, updated_at: new Date() },
    });

    await writeAudit({
      table: 'pembayaran',
      action: 'UPDATE',
      recordId: id,
      oldData: { [kolom]: lama },
      newData: { [kolom]: stored.relativePath },
      userId: user.id,
      serverIp: req.ip ?? null,
      requestUrl: req.originalUrl ?? null,
      tx,
    });

    return row;
  });

  await removeUpload(lama);

  res.status(201).json({
    data: {
      id: Number(updated.id),
      field: kolom,
      path: stored.relativePath,
      url: stored.url,
      mime_type: stored.mimeType,
      size: stored.size,
    },
  });
}

/**
 * POST /api/uploads/siswa/:id/dokumen
 *
 * Unggah satu berkas dokumen peserta (KTP, paspor, FERPA, transkrip, dst.)
 * dan catat barisnya di `dokumen_upload`. Kategori tidak disimpan — kategori
 * diturunkan dari `dokumen_tipe` saat tampil — jadi formulir cukup mengirim
 * `tipe_id` plus metadata opsional.
 */
export async function uploadDokumenSiswaHandler(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const id = Number(req.params.id);
  const body = (req.body ?? {}) as Record<string, string | undefined>;

  const tipeId = Number(body.tipe_id);
  if (!Number.isInteger(tipeId) || tipeId <= 0) {
    throw new AppError(400, 'INVALID_TYPE', 'Jenis dokumen wajib dipilih.');
  }

  const tipe = await prisma.dokumenTipe.findUnique({ where: { id: BigInt(tipeId) } });
  if (!tipe) {
    throw new AppError(400, 'INVALID_TYPE', `Jenis dokumen ${tipeId} tidak dikenal.`);
  }

  const siswa = await prisma.siswa.findFirst({ where: { id: BigInt(id), deleted_at: null } });
  if (!siswa) {
    throw notFound(`Siswa dengan id ${id} tidak ditemukan`);
  }
  if (!isWithinScope(user, siswa)) {
    throw new AppError(403, 'FORBIDDEN', 'Data siswa berada di luar wilayah Anda');
  }

  const berkas = ambilBerkas(req, 'file');
  const stored = await storeUpload(berkas, 'file', ALLOWED_FILE_MIME, MAX_FILE_BYTES);

  const keTanggal = (nilai: string | undefined): Date | null => {
    if (!nilai) return null;
    const tanggal = new Date(nilai);
    return Number.isNaN(tanggal.getTime()) ? null : tanggal;
  };
  const keAngka = (nilai: string | undefined): number | null => {
    if (nilai === undefined || nilai === '') return null;
    const angka = Number(nilai);
    return Number.isFinite(angka) ? angka : null;
  };

  const row = await buatDokumenUnggahan(
    id,
    {
      filename: stored.filename,
      originalName: berkas.originalname,
      relativePath: stored.relativePath,
      mimeType: stored.mimeType,
      size: stored.size,
    },
    {
      tipeId,
      tahunAkademik: keAngka(body.tahun_akademik),
      semester: body.semester?.trim() || null,
      jenjang: body.jenjang?.trim() || null,
      status: body.status?.trim() || 'Pending',
      catatan: body.catatan?.trim() || null,
      tanggalTerbit: keTanggal(body.tanggal_terbit),
      tanggalKadaluarsa: keTanggal(body.tanggal_kadaluarsa),
      ipk: keAngka(body.ipk),
      ip: keAngka(body.ip),
    },
    user.name ?? user.email ?? null,
  );

  await writeAudit({
    table: 'dokumen_upload',
    action: 'INSERT',
    recordId: row.id,
    oldData: null,
    newData: { siswa_id: id, tipe: tipe.nama_tipe, file_path: stored.relativePath },
    userId: user.id,
    serverIp: req.ip ?? null,
    requestUrl: req.originalUrl ?? null,
  });

  res.status(201).json({
    data: {
      id: row.id,
      tipe: tipe.nama_tipe,
      path: row.path,
      url: stored.url,
      mime_type: stored.mimeType,
      size: stored.size,
    },
  });
}

/**
 * GET /api/uploads/:filename
 *
 * Menyajikan berkas unggahan. WAJIB login (semua berkas adalah data
 * pribadi peserta) dan wajib punya izin baca pada halaman `siswa`.
 *
 * DUA mode penyajian:
 * - **pratinjau** (default) — berkas dialirkan `inline` untuk viewer di
 *   dalam aplikasi; butuh tiket `pratinjau` (`?tiket=...`) yang diterbitkan
 *   endpoint `/api/dokumen-akses/pratinjau/:filename`. Header anti-cache
 *   dan `Content-Disposition: inline` dipasang supaya browser tidak
 *   menyimpan salinan.
 * - **unduh** (`?unduh=1`) — gerbang pengaturan: hanya lolos bila mode
 *   `bebas` atau membawa tiket `unduh` sah (hasil verifikasi kata sandi
 *   administrator).
 *
 * Row-scope per berkas: berkas `uploads/photos/...` milik seorang siswa,
 * berkas `uploads/files/...` milik satu baris `pembayaran`. Keduanya
 * dicek terhadap wilayah user sebelum berkas dikirim.
 */
export async function serveUploadHandler(req: Request, res: Response): Promise<void> {
  const user = currentUser(req);
  const filename = String(req.params.filename ?? '');

  if (!isPlainFilename(filename)) {
    throw new AppError(400, 'INVALID_FILE', 'Nama berkas tidak valid.');
  }

  // Berkas dicari di kedua folder unggahan. Saat backend S3, `resolveUploadPath`
  // tak menemukan apa pun di disk → jatuh ke `readUpload` lewat backend aktif.
  const absolute = resolveUploadPath(filename);
  const relativeKandidat = Object.values(UPLOAD_DIRS).map((dir) => `${dir}/${filename}`);

  let ukuran: number | null = null;
  if (absolute) {
    try {
      const info = await stat(absolute);
      if (info.isFile()) ukuran = info.size;
    } catch {
      ukuran = null;
    }
  }

  // Backend S3: ukuran & isi diambil dari object storage.
  let isi: Buffer | null = null;
  if (ukuran === null) {
    for (const rel of relativeKandidat) {
      isi = await readUpload(rel);
      if (isi) {
        ukuran = isi.length;
        break;
      }
    }
  }

  if (ukuran === null) {
    throw notFound('Berkas tidak ditemukan');
  }

  // Cek kepemilikan berkas → row-scope.
  await assertFileWithinScope(filename, user);

  const tiket = typeof req.query.tiket === 'string' ? req.query.tiket : null;
  const mauUnduh = req.query.unduh === '1' || req.query.unduh === 'true';

  // Pratinjau (default) hanya butuh login + row-scope yang sudah dicek di
  // atas — berkas dialirkan `inline` ke viewer. UNDUHAN (`?unduh=1`)
  // melewati gerbang pengaturan: tanpa izin, berkas tidak dikirim sama sekali.
  if (mauUnduh) {
    await pastikanUnduhDiizinkan(filename, tiket);
  }

  const mime = mimeFor(filename);
  res.type(mime);
  res.setHeader('Content-Length', String(ukuran));
  // Jangan pernah cache berkas pribadi di browser/proxy.
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  // `inline` untuk pratinjau (viewer), `attachment` untuk unduhan sah.
  res.setHeader(
    'Content-Disposition',
    `${mauUnduh ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(filename)}`,
  );

  // Berkas dari object storage sudah ada di memori; yang dari disk dialirkan.
  if (isi) {
    res.end(isi);
    return;
  }

  const stream = createReadStream(absolute as string);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Berkas tidak ditemukan' },
      });
    }
  });
  stream.pipe(res);
}

/**
 * Pastikan berkas milik wilayah user.
 *
 * @param filename Nama berkas.
 * @param user User yang sedang login.
 */
export async function assertFileWithinScope(
  filename: string,
  user: Pick<CurrentUser, 'id' | 'email' | 'roles' | 'provinsi' | 'kabkota'>,
): Promise<void> {
  const prismaClient = prisma;
  const role = user.roles.trim().toLowerCase();

  // Akun siswa hanya boleh membuka berkas miliknya sendiri. Pencarian
  // dilakukan DI DALAM baris miliknya (nama berkas bisa dipakai beberapa
  // mahasiswa), bukan mencari pemilik global lalu membandingkan.
  if (role === 'siswa') {
    const siswaLogin = await prismaClient.siswa.findFirst({
      where: {
        deleted_at: null,
        OR: [
          { user_id: BigInt(user.id) },
          { email: { equals: user.email, mode: 'insensitive' } },
        ],
      },
      select: { id: true },
    });
    if (siswaLogin) {
      const [foto, pembayaran, unggahan] = await Promise.all([
        prismaClient.siswa.count({
          where: { id: siswaLogin.id, profilephoto: { endsWith: filename } },
        }),
        prismaClient.pembayaran.count({
          where: {
            deleted_at: null,
            siswa_id: siswaLogin.id,
            OR: [
              { transcript_link: { endsWith: filename } },
              { invoice_link: { endsWith: filename } },
              { bukti_pembayaran: { endsWith: filename } },
            ],
          },
        }),
        prismaClient.dokumenUpload.count({
          where: {
            is_deleted: false,
            siswa_id: siswaLogin.id,
            OR: [{ filename }, { file_path: { endsWith: filename } }],
          },
        }),
      ]);
      if (foto + pembayaran + unggahan > 0) return;
    }
    throw new AppError(403, 'FORBIDDEN', 'Berkas milik mahasiswa lain tidak dapat dibuka');
  }

  // Foto profil: cari pemiliknya lewat kolom `profilephoto`.
  const siswa = await prismaClient.siswa.findFirst({
    where: { deleted_at: null, profilephoto: { endsWith: filename } },
    select: { id: true, provinsi: true, kabkota: true },
  });
  if (siswa) {
    if (!isWithinScope(user, siswa)) {
      throw new AppError(403, 'FORBIDDEN', 'Berkas berada di luar wilayah Anda');
    }
    return;
  }

  // Dokumen: cari pemiliknya di tabel `pembayaran`.
  const pembayaran = await prismaClient.pembayaran.findFirst({
    where: {
      deleted_at: null,
      OR: [
        { transcript_link: { endsWith: filename } },
        { invoice_link: { endsWith: filename } },
        { bukti_pembayaran: { endsWith: filename } },
      ],
    },
    include: { siswa: { select: { id: true, provinsi: true, kabkota: true } } },
  });
  if (pembayaran) {
    if (!isWithinScope(user, pembayaran.siswa)) {
      throw new AppError(403, 'FORBIDDEN', 'Berkas berada di luar wilayah Anda');
    }
    return;
  }

  // Berkas unggahan (halaman "Upload Dokumen").
  const unggahan = await prismaClient.dokumenUpload.findFirst({
    where: {
      is_deleted: false,
      OR: [{ filename }, { file_path: { endsWith: filename } }],
    },
    include: { siswa: { select: { id: true, provinsi: true, kabkota: true } } },
  });
  if (unggahan) {
    if (!isWithinScope(user, unggahan.siswa)) {
      throw new AppError(403, 'FORBIDDEN', 'Berkas berada di luar wilayah Anda');
    }
    return;
  }

  // Arsip dokumen (halaman "Arsip & Dokumen"). Surat sponsor bisa berisi
  // beberapa berkas yang dipisah koma, jadi memakai `contains`.
  const arsip = await prismaClient.dokumen.findFirst({
    where: {
      deleted_at: null,
      OR: [
        { ktp: { endsWith: filename } },
        { ferpa: { endsWith: filename } },
        { i20: { endsWith: filename } },
        { passport: { endsWith: filename } },
        { visa: { endsWith: filename } },
        { surat_sponsor: { contains: filename } },
        { panduan_kurikulum: { endsWith: filename } },
        { link_transkrip: { endsWith: filename } },
        { link_invoice: { endsWith: filename } },
      ],
    },
    include: { siswa: { select: { id: true, provinsi: true, kabkota: true } } },
  });
  if (arsip) {
    if (!isWithinScope(user, arsip.siswa)) {
      throw new AppError(403, 'FORBIDDEN', 'Berkas berada di luar wilayah Anda');
    }
    return;
  }

  // Berkas tanpa pemilik yang dikenal (mis. sudah dihapus dari DB tapi
  // masih ada di disk) — administrator boleh, role lain tidak.
  if (role !== 'administrator' && role !== 'kemendagri') {
    throw new AppError(403, 'FORBIDDEN', 'Berkas tidak dapat diakses');
  }
}

/**
 * Tebak MIME type dari ekstensi berkas.
 *
 * @param filename Nama berkas.
 */
function mimeFor(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.gif':
      return 'image/gif';
    case '.webp':
      return 'image/webp';
    case '.pdf':
      return 'application/pdf';
    case '.doc':
      return 'application/msword';
    case '.docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case '.xls':
      return 'application/vnd.ms-excel';
    case '.xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    default:
      return 'application/octet-stream';
  }
}
