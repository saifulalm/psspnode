import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { conflict, notFound, validationError } from '../lib/errors';
import { writeAudit } from './audit.service';
import { ambilDataset, cariField, FIELD_BARIS } from './reports.dataset';
import type {
  FilterReport,
  MetrikReport,
  SortReport,
} from './reports.query.service';

/**
 * Service CRUD konfigurasi report pribadi (R26).
 *
 * Report PRIVAT per user: satu user tak bisa membaca/mengubah/menghapus
 * report milik user lain. Tak ada preset bersama.
 *
 * Unik nama berlaku pada baris AKTIF saja (`deleted_at IS NULL`) — aturan
 * ditegakkan partial unique index di database
 * (`scripts/ensure-report-config.mjs`), jadi report soft-deleted tak
 * memblokir pemakaian ulang nama.
 */

/** Konfigurasi report yang disimpan (JSONB). */
export interface KonfigurasiReport {
  /** Dimensi baris (1–2). */
  dimensi: string[];
  /** Dimensi kolom (0–1). */
  kolom: string[];
  /** Metrik laporan. */
  metrik: MetrikReport[];
  /** Filter AND. */
  filter: FilterReport[];
  /** Pengurutan. */
  sort?: SortReport;
  /** Jenis chart yang dipilih di builder. */
  chart?: string;
  /** Batas baris pivot. */
  limit?: number;
}

/** Data report tersimpan (versi API). */
export interface ReportTersimpan {
  id: string;
  nama: string;
  dataset: string;
  konfigurasi: KonfigurasiReport;
  dibuat_at: string;
  diperbarui_at: string;
}

/** Baris database `report_configs` (versi mentah). */
type BarisReportConfig = {
  id: bigint;
  user_id: bigint;
  nama: string;
  dataset: string;
  konfigurasi: Prisma.JsonValue;
  dibuat_at: Date;
  diperbarui_at: Date;
};

/**
 * Ubah baris database menjadi payload API.
 *
 * @param baris Baris `report_configs`.
 */
function kePayload(baris: BarisReportConfig): ReportTersimpan {
  return {
    id: String(baris.id),
    nama: baris.nama,
    dataset: baris.dataset,
    konfigurasi: baris.konfigurasi as unknown as KonfigurasiReport,
    dibuat_at: baris.dibuat_at.toISOString(),
    diperbarui_at: baris.diperbarui_at.toISOString(),
  };
}

/**
 * Validasi konfigurasi report terhadap registry dataset.
 *
 * Konfigurasi tak boleh menunjuk field yang tak dikenal — laporan lama
 * tetap bisa dibuka, tapi konfigurasi baru harus valid.
 *
 * @param dataset Kunci dataset.
 * @param konfigurasi Konfigurasi yang akan disimpan.
 */
export function validasiKonfigurasi(
  dataset: string,
  konfigurasi: KonfigurasiReport,
): void {
  const entry = ambilDataset(dataset);
  if (!entry) {
    throw validationError('Dataset tidak dikenal', {
      dataset: `Dataset "${dataset}" tidak tersedia`,
    });
  }

  if (!konfigurasi.dimensi?.length || konfigurasi.dimensi.length > 2) {
    throw validationError('Dimensi baris harus 1 atau 2', {
      dimensi: 'Pilih satu atau dua dimensi baris',
    });
  }
  if ((konfigurasi.kolom?.length ?? 0) > 1) {
    throw validationError('Dimensi kolom maksimum 1', {
      kolom: 'Pilih paling banyak satu dimensi kolom',
    });
  }
  if (!konfigurasi.metrik?.length) {
    throw validationError('Metrik wajib dipilih', {
      metrik: 'Pilih minimal satu metrik',
    });
  }

  // Alamat field (native/naik/anak/katalog) harus benar-benar ADA di
  // dataset — report tersimpan tak boleh menyimpan alamat ngawur.
  const alamat = [
    ...(konfigurasi.dimensi ?? []),
    ...(konfigurasi.kolom ?? []),
    ...(konfigurasi.metrik ?? []).map((metrik) => metrik.field),
    ...(konfigurasi.filter ?? []).map((filter) => filter.field),
  ];
  for (const item of alamat) {
    // `_baris` = metrik sintetis (jumlah baris), bukan kolom nyata.
    if (item === FIELD_BARIS) continue;
    if (!cariField(entry, item)) {
      throw validationError('Field tidak dikenal', {
        field: `Field "${item}" tidak tersedia pada dataset "${dataset}"`,
      });
    }
  }
}

/**
 * Daftar report milik user (aktif saja).
 *
 * @param userId Id user pemilik.
 */
export async function daftarReport(userId: number): Promise<ReportTersimpan[]> {
  const baris = await prisma.reportConfig.findMany({
    where: { user_id: BigInt(userId), deleted_at: null },
    orderBy: { diperbarui_at: 'desc' },
  });
  return baris.map((item) =>
    kePayload(item as unknown as BarisReportConfig),
  );
}

/**
 * Ambil satu report milik user.
 *
 * @param id Id report.
 * @param userId Id user pemilik.
 */
export async function ambilReport(
  id: string,
  userId: number,
): Promise<ReportTersimpan> {
  const baris = await prisma.reportConfig.findFirst({
    where: {
      id: BigInt(id),
      user_id: BigInt(userId),
      deleted_at: null,
    },
  });
  if (!baris) {
    throw notFound('Report tidak ditemukan');
  }
  return kePayload(baris as unknown as BarisReportConfig);
}

/**
 * Simpan report baru.
 *
 * Konflik nama (pada report aktif) ⇒ 409 `CONFLICT`.
 *
 * @param params Parameter simpan.
 */
export async function simpanReport(params: {
  nama: string;
  dataset: string;
  konfigurasi: KonfigurasiReport;
  userId: number;
  serverIp?: string | null;
  requestUrl?: string | null;
}): Promise<ReportTersimpan> {
  validasiKonfigurasi(params.dataset, params.konfigurasi);

  try {
    const baris = await prisma.$transaction(async (tx) => {
      const dibuat = await tx.reportConfig.create({
        data: {
          user_id: BigInt(params.userId),
          nama: params.nama,
          dataset: params.dataset,
          konfigurasi: params.konfigurasi as unknown as Prisma.InputJsonValue,
          dibuat_at: new Date(),
          diperbarui_at: new Date(),
        },
      });

      await writeAudit({
        table: 'report_configs',
        action: 'INSERT',
        recordId: String(dibuat.id),
        newData: {
          nama: params.nama,
          dataset: params.dataset,
          konfigurasi: params.konfigurasi,
        },
        userId: params.userId,
        serverIp: params.serverIp,
        requestUrl: params.requestUrl,
        tx,
      });

      return dibuat;
    });

    return kePayload(baris as unknown as BarisReportConfig);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      // P2002 = unique violation (partial unique index nama aktif).
      if (error.code === 'P2002') {
        throw conflict('Nama report sudah dipakai');
      }
    }
    throw error;
  }
}

/**
 * Ubah report milik user.
 *
 * @param params Parameter ubah.
 */
export async function ubahReport(params: {
  id: string;
  nama?: string;
  dataset?: string;
  konfigurasi?: KonfigurasiReport;
  userId: number;
  serverIp?: string | null;
  requestUrl?: string | null;
}): Promise<ReportTersimpan> {
  const lama = await prisma.reportConfig.findFirst({
    where: {
      id: BigInt(params.id),
      user_id: BigInt(params.userId),
      deleted_at: null,
    },
  });
  if (!lama) {
    throw notFound('Report tidak ditemukan');
  }

  const dataset = params.dataset ?? lama.dataset;
  const konfigurasi = params.konfigurasi ?? (lama.konfigurasi as unknown as KonfigurasiReport);
  validasiKonfigurasi(dataset, konfigurasi);

  try {
    const baris = await prisma.$transaction(async (tx) => {
      const diubah = await tx.reportConfig.update({
        where: { id: lama.id },
        data: {
          ...(params.nama !== undefined ? { nama: params.nama } : {}),
          dataset,
          konfigurasi: konfigurasi as unknown as Prisma.InputJsonValue,
          diperbarui_at: new Date(),
        },
      });

      await writeAudit({
        table: 'report_configs',
        action: 'UPDATE',
        recordId: String(lama.id),
        oldData: {
          nama: lama.nama,
          dataset: lama.dataset,
          konfigurasi: lama.konfigurasi,
        },
        newData: {
          nama: params.nama ?? lama.nama,
          dataset,
          konfigurasi,
        },
        userId: params.userId,
        serverIp: params.serverIp,
        requestUrl: params.requestUrl,
        tx,
      });

      return diubah;
    });

    return kePayload(baris as unknown as BarisReportConfig);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw conflict('Nama report sudah dipakai');
      }
    }
    throw error;
  }
}

/**
 * Hapus report milik user (soft delete).
 *
 * Soft delete ⇒ nama yang sama bisa dipakai lagi.
 *
 * @param params Parameter hapus.
 */
export async function hapusReport(params: {
  id: string;
  userId: number;
  serverIp?: string | null;
  requestUrl?: string | null;
}): Promise<void> {
  const lama = await prisma.reportConfig.findFirst({
    where: {
      id: BigInt(params.id),
      user_id: BigInt(params.userId),
      deleted_at: null,
    },
  });
  if (!lama) {
    throw notFound('Report tidak ditemukan');
  }

  await prisma.$transaction(async (tx) => {
    await tx.reportConfig.update({
      where: { id: lama.id },
      data: { deleted_at: new Date(), diperbarui_at: new Date() },
    });

    await writeAudit({
      table: 'report_configs',
      action: 'DELETE',
      recordId: String(lama.id),
      oldData: {
        nama: lama.nama,
        dataset: lama.dataset,
        konfigurasi: lama.konfigurasi,
      },
      userId: params.userId,
      serverIp: params.serverIp,
      requestUrl: params.requestUrl,
      tx,
    });
  });
}

/**
 * Duplikasi report milik user (nama baru = "<nama> (salinan)").
 *
 * @param params Parameter duplikasi.
 */
export async function duplikasiReport(params: {
  id: string;
  namaBaru?: string;
  userId: number;
}): Promise<ReportTersimpan> {
  const lama = await prisma.reportConfig.findFirst({
    where: {
      id: BigInt(params.id),
      user_id: BigInt(params.userId),
      deleted_at: null,
    },
  });
  if (!lama) {
    throw notFound('Report tidak ditemukan');
  }

  return simpanReport({
    nama: params.namaBaru ?? `${lama.nama} (salinan)`,
    dataset: lama.dataset,
    konfigurasi: lama.konfigurasi as unknown as KonfigurasiReport,
    userId: params.userId,
  });
}