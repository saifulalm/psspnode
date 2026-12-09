/**
 * Enum domain — nilai HARUS persis sama dengan kolom ENUM di database MySQL legacy.
 * Sumber: `SHOW CREATE TABLE` pada database `pssp`.
 */

/** `siswa.jkelamin` dan `beasiswa.jenis_kelamin` */
export const JENIS_KELAMIN = ['Pria', 'Wanita'] as const;
export type JenisKelamin = (typeof JENIS_KELAMIN)[number];

/** `beasiswa.kelulusan_tepat_waktu` */
export const KELULUSAN_TEPAT_WAKTU = ['Ya', 'Tidak'] as const;
export type KelulusanTepatWaktu = (typeof KELULUSAN_TEPAT_WAKTU)[number];

/** `users.email_status` */
export const EMAIL_STATUS = ['verified', 'pending'] as const;
export type EmailStatus = (typeof EMAIL_STATUS)[number];

/** `users.account_status` */
export const ACCOUNT_STATUS = ['active', 'inactive', 'pending', 'banned'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUS)[number];

/** `audit_log.action` */
export const AUDIT_ACTION = ['INSERT', 'UPDATE', 'DELETE'] as const;
export type AuditAction = (typeof AUDIT_ACTION)[number];

/**
 * `status_siswa` — dipakai oleh `beasiswa.status_siswa`.
 * Sumber: `helpers/Menu.php::$status_siswa`.
 */
export const STATUS_SISWA = ['Aktif', 'Wisuda', 'Tidak Aktif'] as const;
export type StatusSiswa = (typeof STATUS_SISWA)[number];

/**
 * `status_universitas` — `beasiswa.status_universitas` dan `universitas.Status_Universitas`.
 * Sumber: `helpers/Menu.php::$status_universitas`.
 */
export const STATUS_UNIVERSITAS = ['Aktif', 'Tidak Aktif'] as const;
export type StatusUniversitas = (typeof STATUS_UNIVERSITAS)[number];

/**
 * `status_beasiswa` — `beasiswa.status_beasiswa`.
 * Sumber: `helpers/Menu.php::$status` (Aktif / Arsip).
 */
export const STATUS_BEASISWA = ['Aktif', 'Arsip'] as const;
export type StatusBeasiswa = (typeof STATUS_BEASISWA)[number];

/** Nilai default penomoran halaman & baris per halaman — paritas `config.php`. */
export const DEFAULT_PAGE_LIMIT = 100;
export const DEFAULT_ORDER_TYPE = 'desc' as const;
