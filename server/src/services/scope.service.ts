import type { Prisma } from '@prisma/client';
import type { CurrentUser } from '@pssp/shared';
import { varianKabkota, varianProvinsi } from '@pssp/shared';

/**
 * Row-level scoping — paritas dengan `WHERE CASE WHEN ...` di legacy controller.
 *
 * Aturan (spec §4.3):
 * - `administrator` / `kemendagri` -> semua baris
 * - `provinsi`  -> baris dengan `siswa.provinsi = users.provinsi`
 * - `kabkota`   -> baris dengan `siswa.kabkota  = users.kabkota`
 * - role lain   -> semua baris (dibatasi ACL halaman)
 *
 * Penting: user `provinsi`/`kabkota` yang wilayahnya NULL di tabel `users`
 * harus menghasilkan **0 baris**, bukan error 500. Legacy `CASE WHEN` di
 * situation ini menghasilkan NULL sehingga query hilang / crash.
 *
 * CATATAN PENTING (R14) — behavior role `siswa`/`gubernur`/`kemenlu`:
 *
 * Spec §4.3 menulis "Kemenlu / Gubernur / Siswa → 1=1 (dibatasi ACL halaman)".
 * Tapi legacy SQL-nya adalah:
 * ```sql
 * WHERE (CASE WHEN 'Administrator' ='<role>' THEN 1=1
 *              WHEN 'Kemendagri'  ='<role>' THEN 1=1
 *              WHEN 'Provinsi'    ='<role>' THEN siswa.provinsi = (...)
 *              WHEN 'KabKota'     ='<role>' THEN siswa.kabkota  = (...) END)
 * ```
 * CASE itu **tidak punya ELSE**, jadi role yang tak terlisted menghasilkan
 * NULL → predicate tak pernah TRUE → **0 baris**.
 *
 * `PDODb::where()` memancarkan string CASE itu apa adanya (tanpa binding),
 * jadi MySQL benar-benar mengeksekusinya — sudah diverifikasi empiris di
 * MySQL 8.4.3 (`pssp_render`): role `siswa` → 0 baris, `administrator` →
 * semua baris.
 *
 * Kontrak yang dipakai di sistem baru (R14, sudah disetujui): **fail-closed**
 * — role yang tak tercakup CASE legacy = 0 baris, BUKAN 1=1. Ini yang
 * membuat role `siswa` tidak membaca data peserta milik wilayah lain.
 *
 * Konsekuensi untuk halaman `siswa`/`beasiswa`: role `siswa` yang memang
 * butuh data miliknya sendiri harus memfilter `email` (lihat
 * `buildSelfScopePredicate`) — persis pola legacy
 * `V_biodataController` yang memakai `get_active_user('email')`.
 */

/**
 * Predikat `provinsi` yang toleran terhadap awalan "Provinsi ".
 *
 * Data impor menyimpan `siswa.provinsi` = "Provinsi Papua" (847 baris)
 * sementara baris seed & user role `provinsi` memakai "Papua". Dengan
 * `equals` polos, user provinsi hanya melihat 4 dari 547 baris wilayahnya
 * sendiri. Predikat ini menerima KEDUA ejaan — dan tak pernah membuat
 * "Provinsi Provinsi Papua".
 *
 * @param nilai Nilai wilayah dari user.
 */
function predikatProvinsi(nilai: string): Prisma.SiswaWhereInput {
  const varian = varianProvinsi(nilai);
  if (varian.length === 0) return { id: { in: [] } };
  return {
    OR: varian.map((v) => ({ provinsi: { equals: v, mode: 'insensitive' } })),
  } as Prisma.SiswaWhereInput;
}

/**
 * Predikat `kabkota` yang toleran terhadap awalan "Kabupaten "/"Kota ".
 *
 * "Kabupaten Jayapura" dan "Kota Jayapura" TIDAK digabung — dua jenis
 * wilayah berbeda. Nilai polos ("Jayapura") dipetakan ke regency.
 *
 * @param nilai Nilai wilayah dari user.
 */
function predikatKabkota(nilai: string): Prisma.SiswaWhereInput {
  const varian = varianKabkota(nilai);
  if (varian.length === 0) return { id: { in: [] } };
  return {
    OR: varian.map((v) => ({ kabkota: { equals: v, mode: 'insensitive' } })),
  } as Prisma.SiswaWhereInput;
}

/**
 * Row-scope **fail-closed** — sumber tunggal untuk tabel yang punya relasi ke
 * `siswa` (`beasiswa`, `pembayaran`, `dokumen`).
 *
 * Menggantikan perilaku lama `buildRelationScopePredicate()` yang memberi
 * 1=1 untuk role di luar {administrator, kemendagri, provinsi, kabkota}.
 * Perilaku lama itu menyebabkan role `siswa` membaca SELURUH data
 * peserta lintas provinsi (terverifikasi: 11 baris dari 3 provinsi).
 *
 * Legacy `CASE ... END` tanpa ELSE → NULL → 0 baris. Perilaku itu yang
 * dipakai di sini.
 *
 * @param user User yang sedang login.
 */
export function buildRelationScopePredicate<T = Prisma.SiswaWhereInput>(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): T {
  const role = user.roles.trim().toLowerCase();

  if (role === 'provinsi') {
    const value = user.provinsi?.trim();
    // Wilayah kosong -> 0 baris, bukan crash.
    return {
      siswa: value ? predikatProvinsi(value) : { id: { in: [] } },
    } as T;
  }

  if (role === 'kabkota') {
    const value = user.kabkota?.trim();
    return {
      siswa: value ? predikatKabkota(value) : { id: { in: [] } },
    } as T;
  }

  // Administrator & Kemendagri -> semua baris (1=1 di legacy CASE).
  if (role === 'administrator' || role === 'kemendagri') {
    return {} as T;
  }

  // Role lain (siswa, gubernur, kemenlu) -> TIDAK tercakup CASE legacy
  // -> NULL -> 0 baris (fail-closed).
  return { siswa: { id: { in: [] } } } as T;
}

/**
 * Row-scope untuk tabel `siswa` sendiri (memakai kolomnya langsung, bukan
 * relasi).
 *
 * Sama dengan `buildRelationScopePredicate()`: fail-closed untuk role yang
 * tak tercakup CASE legacy.
 */
export function buildSiswaScopePredicate<T = Prisma.SiswaWhereInput>(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): T {
  const role = user.roles.trim().toLowerCase();

  if (role === 'provinsi') {
    const value = user.provinsi?.trim();
    return (value ? predikatProvinsi(value) : { id: { in: [] } }) as T;
  }

  if (role === 'kabkota') {
    const value = user.kabkota?.trim();
    return (value ? predikatKabkota(value) : { id: { in: [] } }) as T;
  }

  if (role === 'administrator' || role === 'kemendagri') {
    return {} as T;
  }

  // Fail-closed — role tak tercakup CASE legacy.
  return { id: { in: [] } } as T;
}

/**
 * Row-scope **fail-closed** khusus tabel `pembayaran`.
 *
 * Fungsi ini tetap dipertahankan sebagai alias eksplisit karena
 * `PembayaranController::index()` legacy memakai CASE yang sama persis
 * dengan modul lain — dipisah agar maksudnya jelas saat dibaca.
 *
 * @param user User yang sedang login.
 */
export function buildPembayaranScopePredicate<T = Prisma.SiswaWhereInput>(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): T {
  return buildRelationScopePredicate<T>(user);
}

/**
 * Row-scope untuk "data saya sendiri" — dipakai halaman pribadi siswa.
 *
 * Paritas legacy `V_biodataController` / `V_akademikController` /
 * `V_alumniController` / `V_siswaController`: role `siswa` (dan `user`)
 * melihat **hanya** baris dengan `email` miliknya sendiri.
 *
 * Untuk role lain (administrator/provinsi/kabkota) fungsi ini mengembalikan
 * `{}` (1=1) supaya scoped-lembut tetap berlaku.
 */
export function buildSelfScopePredicate<T = Prisma.SiswaWhereInput>(
  user: Pick<CurrentUser, 'roles' | 'email'>,
): T {
  const role = user.roles.trim().toLowerCase();

  // Hanya role "siswa" yang punya konsep "data saya sendiri".
  if (role === 'siswa' || role === 'user') {
    const email = user.email?.trim();
    return (email ? { email: { equals: email } } : { id: { in: [] } }) as T;
  }

  return {} as T;
}

/**
 * Row-scope untuk tabel `alumni`.
 *
 * Tabel `alumni` TIDAK punya relasi ke `siswa` — berdiri sendiri, dan
 * satu-satunya kuncinya yang menghubungkan ke identitas orang adalah
 * `Email`. Karena itu predicate-nya memakai kolom miliknya sendiri
 * (`asal_provinsi`, `kab_kota`), bukan `buildRelationScopePredicate()`
 * (yang JOIN lewat relasi `siswa`) dan bukan `buildSiswaScopePredicate()`
 * (yang memakai kolom tabel `siswa`).
 *
 * CATATAN PENTING — ini **deviasi sadar** dari legacy.
 * `AlumniController` legacy TIDAK punya row-scope sama sekali: setiap role
 * yang punya aksi `list` melihat SELURUH baris alumni, meski tabelnya punya
 * kolom `AsalProvinsi` dan `KabKota`. Modul lain (`siswa`, `beasiswa`,
 * `dokumen`, `pembayaran`) sudah fail-closed; tabel alumni memuat data
 * pribadi (alamat domisili, perusahaan, jabatan, profil sosial) yang tak
 * boleh bocor lintas wilayah, jadi modul ini ikut fail-closed.
 *
 * Keputusan pemilik data: D1 di
 * `docs/superpowers/specs/2026-12-13-pssp-modul-alumni-design.md`.
 *
 * @param user User yang sedang login.
 */
export function buildAlumniScopePredicate<T = Prisma.AlumniWhereInput>(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): T {
  const role = user.roles.trim().toLowerCase();

  if (role === 'provinsi') {
    const value = user.provinsi?.trim();
    // Wilayah kosong -> 0 baris, bukan crash.
    return {
      asal_provinsi: value
        ? { in: varianProvinsi(value) }
        : { in: [] },
    } as unknown as T;
  }

  if (role === 'kabkota') {
    const value = user.kabkota?.trim();
    return {
      kab_kota: value ? { in: varianKabkota(value) } : { in: [] },
    } as unknown as T;
  }

  // Administrator & Kemendagri -> semua baris (1=1 di legacy CASE).
  if (role === 'administrator' || role === 'kemendagri') {
    return {} as T;
  }

  // Role lain (siswa, gubernur, kemenlu) -> TIDAK tercakup CASE legacy
  // -> NULL -> 0 baris (fail-closed).
  return { id: { in: [] } } as unknown as T;
}

/**
 * Gabungkan predicate row-scope dengan filter lain (search/filter per-field).
 * Sifatnya AND — filter pengguna dan scoping tidak boleh saling menimpa.
 */
export function applyRowScope(
  where: Prisma.SiswaWhereInput,
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
): Prisma.SiswaWhereInput {
  const role = user.roles.trim().toLowerCase();

  // Administrator & Kemendagri → semua baris (tanpa predicate tambahan).
  if (role === 'administrator' || role === 'kemendagri') {
    return { AND: [where] };
  }

  // Role lain → predicate fail-closed (0 baris untuk role tak tercakup
  // CASE legacy, Exactly-one untuk provinsi/kabkota).
  return {
    AND: [where, buildSiswaScopePredicate<Prisma.SiswaWhereInput>(user)],
  };
}

/**
 * Cek apakah satu baris berada di dalam wilayah user.
 * Dipakai handler update/delete agar baris milik wilayah lain tidak bisa
 * disentuh lewat URL langsung.
 */
export function isWithinScope(
  user: Pick<CurrentUser, 'roles' | 'provinsi' | 'kabkota'>,
  row: { provinsi?: string | null; kabkota?: string | null },
): boolean {
  const role = user.roles.trim().toLowerCase();

  if (role === 'administrator' || role === 'kemendagri') return true;

  if (role === 'provinsi') {
    const value = user.provinsi?.trim();
    if (!value) return false;
    // Toleran awalan "Provinsi " (data impor vs seed/user).
    const varian = varianProvinsi(value).map((v) => v.toLowerCase());
    return varian.includes((row.provinsi ?? '').trim().toLowerCase());
  }

  if (role === 'kabkota') {
    const value = user.kabkota?.trim();
    if (!value) return false;
    const varian = varianKabkota(value).map((v) => v.toLowerCase());
    return varian.includes((row.kabkota ?? '').trim().toLowerCase());
  }

  // Role lain (siswa, gubernur, kemenlu) -> fail-closed: tak tercakup CASE
  // legacy, jadi tak boleh menyentuh baris mana pun lewat mutasi.
  return false;
}
