import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { AppError } from '../lib/errors';
import { writeAudit } from './audit.service';
import {
  PASSWORD_RESET_LINK_TABLE,
  requestPasswordReset,
} from './password-reset.service';
import {
  ALL_ROLES,
  ROLE_PAGES,
  EXCLUDE_PAGE_ACTIONS,
  EXCLUDE_PAGE_CHECK,
  allowedActions,
  type Action,
  type CurrentUser,
  type Role,
} from '@pssp/shared';

/**
 * Service pengguna & hak akses.
 *
 * R1 bersifat **read-only**: daftar user + matriks permission. Pengelolaan
 * (tambah/ubah role permission) masuk R2.
 *
 * Catatan penting: sumber kebenaran RBAC adalah matriks hardcoded di
 * `@pssp/shared` (paritas dengan legacy `libs/ACL.php`), bukan tabel
 * `role_permissions` di database. Tabel itu hanya ditampilkan sebagai
 * informasi.
 */

/** Baris user yang dikembalikan (tanpa data sensitif). */
export interface UserListRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  roles: string;
  provinsi: string | null;
  kabkota: string | null;
  account_status: string;
  email_status: string;
  created_at: string | null;
  /** Baris mahasiswa yang tertaut ke akun ini (role `siswa`). */
  siswa: { id: number; nama: string } | null;
}

/**
 * Daftar seluruh user.
 *
 * Password dan `password_reset_key` tidak pernah dikembalikan.
 */
export async function listUsers(): Promise<UserListRow[]> {
  const rows = await prisma.users.findMany({
    where: { deleted_at: null },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      roles: true,
      provinsi: true,
      kabkota: true,
      account_status: true,
      email_status: true,
      created_at: true,
      siswa: { select: { id: true, nama: true } },
    },
  });

  return rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    email: row.email,
    phone: row.phone,
    roles: row.roles,
    provinsi: row.provinsi,
    kabkota: row.kabkota,
    account_status: row.account_status,
    email_status: row.email_status,
    created_at: row.created_at ? row.created_at.toISOString() : null,
    siswa: row.siswa ? { id: Number(row.siswa.id), nama: row.siswa.nama } : null,
  }));
}

/** Matriks permission seluruh role (untuk layar manajemen user). */
export function getPermissionMatrix(): Record<string, Record<string, Action[]>> {
  const matrix: Record<string, Record<string, Action[]>> = {};
  for (const role of Object.keys(ROLE_PAGES) as Role[]) {
    matrix[role] = {};
    for (const page of Object.keys(ROLE_PAGES[role])) {
      matrix[role][page] = allowedActions(role, page);
    }
  }
  return matrix;
}

/**
 * Peta halaman -> aksi yang boleh dilakukan role tertentu.
 * Dipakai `GET /api/permissions/me` untuk menentukan menu & tombol di UI.
 *
 * Halaman exclude (mis. `home`, dipakai menu "Dashboard") **juga** disertakan
 * dengan aksi `['list', 'view']`. Di legacy (`libs/ACL.php`) halaman exclude
 * selalu boleh diakses; tanpa ini frontend menyaring menu "Dashboard" karena
 * `permissions['home']` undefined. `ROLE_PAGES` sendiri **tidak** diubah —
 * paritas dengan legacy tetap utuh.
 */
export function getPermissionsForRole(role: string): Record<string, Action[]> {
  const normalized = role.trim().toLowerCase();
  const pages = ROLE_PAGES[normalized as Role];
  if (!pages) return {};

  const result: Record<string, Action[]> = {};

  // Halaman exclude (mis. 'home') selalu boleh diakses di legacy. Di sini
  // halaman exclude tetap BUKAN bagian dari ROLE_PAGES — aksi diberikan
  // terpisah supaya frontend bisa menyaring menu memakai key yang sama.
  for (const page of EXCLUDE_PAGE_CHECK) {
    result[page] = [...EXCLUDE_PAGE_ACTIONS];
  }

  for (const page of Object.keys(pages)) {
    result[page] = allowedActions(normalized, page);
  }
  return result;
}

/* ------------------------------------------------------------------------- *
 * Pengelolaan akun (administrator)
 * ------------------------------------------------------------------------- */

/** `roles` yang boleh ditetapkan lewat UI — sama dengan matriks ACL. */
export const ASSIGNABLE_ROLES: readonly Role[] = ALL_ROLES;

function normalizeRole(role: string): Role {
  const value = role.trim().toLowerCase() as Role;
  if (!ALL_ROLES.includes(value)) {
    throw new AppError(
      422,
      'INVALID_ROLE',
      `Role "${role}" tidak dikenal. Pilihan: ${ALL_ROLES.join(', ')}.`,
    );
  }
  return value;
}

async function findActiveUser(id: number) {
  const user = await prisma.users.findFirst({ where: { id: BigInt(id), deleted_at: null } });
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'Pengguna tidak ditemukan.');
  return user;
}

/**
 * Ubah role satu akun.
 *
 * - Administrator tidak bisa mengubah role akunnya sendiri (mencegah lockout).
 * - Administrator terakhir tidak bisa diturunkan.
 */
export async function updateUserRole(input: {
  actor: CurrentUser;
  userId: number;
  role: string;
  serverIp?: string | null;
  requestUrl?: string | null;
}): Promise<{ id: number; roles: Role }> {
  const role = normalizeRole(input.role);
  const target = await findActiveUser(input.userId);
  const current = target.roles.trim().toLowerCase();

  if (Number(target.id) === input.actor.id) {
    throw new AppError(
      400,
      'SELF_ROLE_CHANGE',
      'Anda tidak dapat mengubah role akun sendiri. Minta administrator lain.',
    );
  }

  if (current === 'administrator' && role !== 'administrator') {
    const admins = await prisma.users.count({
      where: { roles: 'administrator', deleted_at: null, account_status: 'active' },
    });
    if (admins <= 1) {
      throw new AppError(
        400,
        'LAST_ADMINISTRATOR',
        'Akun ini adalah administrator aktif terakhir dan tidak bisa diturunkan.',
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.users.update({ where: { id: target.id }, data: { roles: role } });
    await writeAudit({
      table: 'users',
      action: 'UPDATE',
      recordId: String(target.id),
      oldData: { roles: target.roles },
      newData: { roles: role },
      userId: input.actor.id,
      serverIp: input.serverIp ?? null,
      requestUrl: input.requestUrl ?? null,
      tx,
    });
  });

  return { id: Number(target.id), roles: role };
}

/** Normalisasi nomor telepon Indonesia → format `wa.me` (62…). */
export function toWhatsAppNumber(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

export interface CredentialDelivery {
  user: { id: number; name: string; email: string; phone: string | null; roles: string };
  expiresAt: string;
  resetUrl: string;
  message: string;
  emailLink: string | null;
  whatsappLink: string | null;
}

/**
 * Terbitkan tautan atur-ulang kata sandi untuk satu akun, lalu kembalikan
 * pesan siap-kirim beserta tautan `mailto:` dan `wa.me`.
 *
 * Catatan jujur: server ini belum punya transport SMTP/WhatsApp, jadi pesan
 * TIDAK dikirim otomatis. Administrator membuka salah satu tautan (email atau
 * WhatsApp) dari perangkatnya sendiri — penerima melihat pengirim yang
 * sebenarnya, bukan alamat palsu.
 */
export async function resendCredentials(input: {
  actor: CurrentUser;
  userId: number;
  serverIp?: string | null;
  requestUrl?: string | null;
  /** Origin browser administrator; tautan memakai host ini bila valid. */
  webOrigin?: string | null;
}): Promise<CredentialDelivery> {
  const target = await findActiveUser(input.userId);

  const { expiresAt } = await requestPasswordReset({
    email: target.email,
    serverIp: input.serverIp ?? null,
    requestUrl: input.requestUrl ?? null,
  });

  const log = await prisma.appLogs.findFirst({
    where: { table_name: PASSWORD_RESET_LINK_TABLE, record_id: String(target.id) },
    orderBy: { id: 'desc' },
  });
  const payload = log?.request_data ? (JSON.parse(log.request_data) as { resetUrl?: string }) : {};
  if (!payload.resetUrl) {
    throw new AppError(
      500,
      'RESET_LINK_MISSING',
      'Tautan reset gagal dibuat. Coba lagi atau periksa log aplikasi.',
    );
  }

  // Tautan bawaan memakai WEB_ORIGIN server; untuk pengiriman manual pakai
  // origin tempat administrator membuka aplikasi (mis. preview 0.0.0.0:5050).
  const origin = input.webOrigin?.replace(/\/+$/, '');
  const resetUrl =
    origin && /^https?:\/\//i.test(origin)
      ? payload.resetUrl.replace(/^https?:\/\/[^/]+/i, origin)
      : payload.resetUrl;

  const expiry = expiresAt.toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
  const message = [
    `Halo ${target.name},`,
    '',
    'Berikut tautan resmi PSSP untuk mengatur kata sandi akun Anda:',
    resetUrl,
    '',
    `Tautan berlaku sampai ${expiry}.`,
    'Jika Anda tidak meminta ini, abaikan pesan ini — kata sandi lama tetap berlaku sampai tautan dipakai.',
    '',
    'Salam,',
    'Administrator PSSP',
  ].join('\n');

  const subject = 'Kredensial Akun PSSP';
  const phone = toWhatsAppNumber(target.phone);

  return {
    user: {
      id: Number(target.id),
      name: target.name,
      email: target.email,
      phone: target.phone,
      roles: target.roles,
    },
    expiresAt: expiresAt.toISOString(),
    resetUrl,
    message,
    emailLink: `mailto:${encodeURIComponent(target.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`,
    whatsappLink: phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : null,
  };
}

/**
 * Buat akun login untuk satu mahasiswa, atau tautkan akun yang sudah ada
 * dengan email yang sama. Kata sandi diisi acak (tidak dapat ditebak); akses
 * diberikan lewat tautan atur-ulang yang dikirim administrator.
 */
export async function createStudentAccount(input: {
  actor: CurrentUser;
  siswaId: number;
  serverIp?: string | null;
  requestUrl?: string | null;
}): Promise<{ id: number; name: string; email: string; created: boolean }> {
  const siswa = await prisma.siswa.findFirst({
    where: { id: BigInt(input.siswaId), deleted_at: null },
  });
  if (!siswa) throw new AppError(404, 'SISWA_NOT_FOUND', 'Mahasiswa tidak ditemukan.');
  if (!siswa.email) {
    throw new AppError(422, 'SISWA_EMAIL_MISSING', 'Mahasiswa ini belum punya alamat email.');
  }
  const emailSiswa = siswa.email;

  if (siswa.user_id) {
    const linked = await findActiveUser(Number(siswa.user_id));
    return { id: Number(linked.id), name: linked.name, email: linked.email, created: false };
  }

  const existing = await prisma.users.findFirst({
    where: { email: { equals: siswa.email, mode: 'insensitive' }, deleted_at: null },
  });
  if (existing) {
    await prisma.$transaction(async (tx) => {
      await tx.siswa.update({ where: { id: siswa.id }, data: { user_id: existing.id } });
      await writeAudit({
        table: 'siswa',
        action: 'UPDATE',
        recordId: String(siswa.id),
        oldData: { user_id: null },
        newData: { user_id: String(existing.id) },
        userId: input.actor.id,
        serverIp: input.serverIp ?? null,
        requestUrl: input.requestUrl ?? null,
        tx,
      });
    });
    return {
      id: Number(existing.id),
      name: existing.name,
      email: existing.email,
      created: false,
    };
  }

  const randomPassword = randomBytes(24).toString('base64url');
  const passwordHash = await bcrypt.hash(randomPassword, 10);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.users.create({
      data: {
        name: siswa.nama,
        email: emailSiswa,
        password: passwordHash,
        phone: siswa.notelp,
        roles: 'siswa',
        provinsi: siswa.provinsi,
        kabkota: siswa.kabkota,
        account_status: 'active',
        email_status: 'verified',
      },
    });
    await tx.siswa.update({ where: { id: siswa.id }, data: { user_id: user.id } });
    await writeAudit({
      table: 'users',
      action: 'INSERT',
      recordId: String(user.id),
      newData: {
        name: user.name,
        email: user.email,
        roles: user.roles,
        siswa_id: String(siswa.id),
      },
      userId: input.actor.id,
      serverIp: input.serverIp ?? null,
      requestUrl: input.requestUrl ?? null,
      tx,
    });
    return user;
  });

  return {
    id: Number(created.id),
    name: created.name,
    email: created.email,
    created: true,
  };
}

export interface StudentAccountOption {
  id: number;
  nama: string;
  email: string | null;
  nik: string | null;
  hasAccount: boolean;
}

/**
 * Cari mahasiswa untuk pembuatan akun login (maks. 10 baris).
 * Tanpa kata kunci: 10 mahasiswa terbaru yang belum punya akun.
 */
export async function searchStudentsForAccount(search?: string): Promise<StudentAccountOption[]> {
  const term = search?.trim();
  const rows = await prisma.siswa.findMany({
    where: {
      deleted_at: null,
      ...(term
        ? {
            OR: [
              { nama: { contains: term, mode: 'insensitive' as const } },
              { email: { contains: term, mode: 'insensitive' as const } },
              { nik: { contains: term } },
            ],
          }
        : { user_id: null }),
    },
    orderBy: term ? { nama: 'asc' } : { id: 'desc' },
    take: 10,
    select: { id: true, nama: true, email: true, nik: true, user_id: true },
  });

  return rows.map((row) => ({
    id: Number(row.id),
    nama: row.nama,
    email: row.email,
    nik: row.nik,
    hasAccount: row.user_id !== null,
  }));
}
