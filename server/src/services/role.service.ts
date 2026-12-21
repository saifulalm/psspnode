import {
  ACTION_LABELS,
  ALL_ROLES,
  PAGE_LABELS,
  ROLE_META,
  ROLE_PAGES,
  ROLE_SISWA,
  SISWA_BLOKED_PAGES,
  allowedActions,
  type Action,
  type Role,
} from '@pssp/shared';
import { prisma } from '../lib/prisma';
import { writeAudit } from './audit.service';
import { AppError } from '../lib/errors';

/**
 * Service registry role & hak akses.
 *
 * Dua sumber data digabung di sini:
 * 1. **Kode** (`ROLE_PAGES` di `@pssp/shared`) — satu-satunya sumber yang
 *    MENEGAKKAN akses (`requirePermission`). Paritas legacy `libs/ACL.php`.
 * 2. **Database** (`roles`, `role_permissions`) — tabel tampilan: nama,
 *    deskripsi, dan cermin matriks untuk dibaca administrator.
 *
 * Aturan penting: tabel `role_permissions` TIDAK dipakai untuk gating.
 * `sinkronkanMatriks()` menyalin `ROLE_PAGES` ke tabel itu supaya apa yang
 * dibaca administrator di UI sama dengan yang benar-benar ditegakkan server.
 */

/** Halaman yang muncul di matriks tapi bukan bagian `ROLE_PAGES`. */
const HALAMAN_EXCLUDE = ['home'] as const;

/** Satu baris role beserta jumlah halaman/aksi & jumlah akunnya. */
export interface RoleRingkas {
  /** Nama role (lowercase, kunci ACL). */
  role: Role;
  /** Label tampilan (dari DB bila ada, kalau tidak dari kode). */
  label: string;
  /** Deskripsi (dari DB bila ada, kalau tidak dari kode). */
  description: string;
  /** Jumlah halaman yang boleh diakses role ini. */
  jumlah_halaman: number;
  /**
   * Jumlah halaman yang tercentang di matriks legacy tapi diblokir server
   * untuk role ini (hanya role `siswa`).
   */
  jumlah_halaman_terblokir: number;
  /** Jumlah aksi (halaman × aksi) yang dimiliki role ini. */
  jumlah_aksi: number;
  /** Jumlah akun aktif dengan role ini. */
  jumlah_akun: number;
  /** Apakah role ini role tunggal untuk seluruh mahasiswa. */
  role_siswa: boolean;
}

/** Satu sel matriks: halaman + aksi yang diizinkan. */
export interface BarisMatriks {
  /** Nama halaman (kunci ACL). */
  halaman: string;
  /** Label halaman untuk ditampilkan. */
  label: string;
  /** Aksi yang diizinkan role ini pada halaman tersebut. */
  aksi: Action[];
  /** Benar bila halaman hanya boleh diakses semua role (halaman exclude). */
  exclude: boolean;
  /**
   * Benar bila halaman ini tak bisa dibuka role meski matriks ACL legacy
   * mencentangnya (hanya berlaku untuk role `siswa`).
   */
  dibatasi: boolean;
}

/** Matriks rinci satu role. */
export interface MatriksRole {
  role: Role;
  label: string;
  description: string;
  halaman: BarisMatriks[];
  /** Label tiap aksi untuk header tabel. */
  label_aksi: Record<string, string>;
}

/**
 * Label halaman: pakai peta label bersama, jatuh ke nama halaman mentah.
 *
 * @param halaman Nama halaman (kunci ACL).
 */
export function labelHalaman(halaman: string): string {
  return PAGE_LABELS[halaman] ?? halaman;
}

/** Semua halaman yang punya daftar aksi eksplisit di seluruh role. */
function semuaHalaman(): string[] {
  const set = new Set<string>();
  for (const role of ALL_ROLES) {
    for (const halaman of Object.keys(ROLE_PAGES[role])) set.add(halaman);
  }
  for (const halaman of HALAMAN_EXCLUDE) set.add(halaman);
  return [...set].sort((a, b) => labelHalaman(a).localeCompare(labelHalaman(b), 'id'));
}

/** Semua aksi yang muncul di matriks (untuk kolom tabel). */
function semuaAksi(): Action[] {
  const set = new Set<Action>();
  for (const role of ALL_ROLES) {
    for (const halaman of Object.keys(ROLE_PAGES[role])) {
      for (const aksi of ROLE_PAGES[role][halaman]) set.add(aksi);
    }
  }
  for (const aksi of ['list', 'view'] as Action[]) set.add(aksi);
  return [...set];
}

/** Metadata aksi (label + urutan tampil) untuk header kolom UI. */
export function metaAksi(): { aksi: Action; label: string }[] {
  return semuaAksi().map((aksi) => ({ aksi, label: ACTION_LABELS[aksi] ?? aksi }));
}

/**
 * Normalisasi nama role dari input pengguna; tolak bila tak dikenal.
 *
 * @param nilai Nama role mentah.
 */
export function normalisasiRole(nilai: string): Role {
  const role = nilai.trim().toLowerCase() as Role;
  if (!ALL_ROLES.includes(role)) {
    throw new AppError(
      422,
      'INVALID_ROLE',
      `Role "${nilai}" tidak dikenal. Pilihan: ${ALL_ROLES.join(', ')}.`,
    );
  }
  return role;
}

/**
 * Daftar role beserta metadata & jumlah akunnya.
 *
 * Label diambil dari tabel `roles` bila barisnya ada — administrator boleh
 * menyuntingnya tanpa mengubah kunci ACL.
 */
export async function daftarRole(): Promise<RoleRingkas[]> {
  const [roles, akun] = await Promise.all([
    prisma.roles.findMany(),
    prisma.users.groupBy({ by: ['roles'], where: { deleted_at: null }, _count: { _all: true } }),
  ]);

  const petaDb = new Map(roles.map((row) => [row.role_name.trim().toLowerCase(), row]));
  const petaAkun = new Map(
    akun.map((row) => [row.roles.trim().toLowerCase(), Number(row._count?._all ?? 0)]),
  );

  return ALL_ROLES.map((role) => {
    const db = petaDb.get(role);
    const semua = Object.keys(ROLE_PAGES[role]);
    // Halaman yang diblokir server (hanya untuk role `siswa`) tak dihitung,
    // supaya angka yang tampil mencerminkan akses efektif — bukan centang
    // matriks legacy yang tak bisa dipakai.
    const terblokir = semua.filter(
      (page) =>
        role === ROLE_SISWA && (SISWA_BLOKED_PAGES as readonly string[]).includes(page),
    );
    const halaman = semua.filter((page) => !terblokir.includes(page));
    const jumlahAksi = halaman.reduce((total, page) => total + ROLE_PAGES[role][page].length, 0);
    return {
      role,
      label: db?.display_name?.trim() || ROLE_META[role].label,
      description: db?.description?.trim() || ROLE_META[role].description,
      jumlah_halaman: halaman.length,
      jumlah_halaman_terblokir: terblokir.length,
      jumlah_aksi: jumlahAksi,
      jumlah_akun: petaAkun.get(role) ?? 0,
      role_siswa: role === ROLE_SISWA,
    };
  });
}

/**
 * Matriks rinci satu role: seluruh halaman + aksi yang diizinkan.
 *
 * Halaman exclude (`home`) selalu boleh diakses semua role di legacy, jadi
 * barisnya ditandai `exclude` dan aksinya `list` + `view`.
 *
 * @param nilai Nama role (boleh huruf besar/kecil).
 */
export async function matriksRole(nilai: string): Promise<MatriksRole> {
  const role = normalisasiRole(nilai);
  const roles = await prisma.roles.findMany();
  const db = roles.find((row) => row.role_name.trim().toLowerCase() === role);

  const halaman: BarisMatriks[] = semuaHalaman().map((page) => {
    const exclude = (HALAMAN_EXCLUDE as readonly string[]).includes(page);
    const aksi = exclude
      ? (['list', 'view'] as Action[])
      : allowedActions(role, page);
    // Role `siswa` tak bisa membuka halaman administrasi walau ACL legacy
    // mencentangnya — tandai supaya tampilan tak menyesatkan.
    const dibatasi =
      role === ROLE_SISWA && (SISWA_BLOKED_PAGES as readonly string[]).includes(page);
    return { halaman: page, label: labelHalaman(page), aksi, exclude, dibatasi };
  });

  return {
    role,
    label: db?.display_name?.trim() || ROLE_META[role].label,
    description: db?.description?.trim() || ROLE_META[role].description,
    halaman,
    label_aksi: Object.fromEntries(metaAksi().map((item) => [item.aksi, item.label])),
  };
}

/**
 * Perbandingan matriks kode vs isi tabel `role_permissions`.
 *
 * Dipakai halaman Role Permissions untuk menunjukkan bahwa tabel itu cermin,
 * bukan sumber kebenaran — sekaligus mendeteksi baris yang menyimpang
 * (mis. `printpreview` yang ada di DB tapi tak ada di kode).
 */
export interface SelisihMatriks {
  role: string;
  halaman: string;
  aksi: string;
  /** `kode` = hanya ada di kode, `db` = hanya ada di tabel. */
  hanya_di: 'kode' | 'db';
}

/** Bandingkan matriks kode dengan isi tabel `role_permissions`. */
export async function selisihMatriks(): Promise<SelisihMatriks[]> {
  const rows = await prisma.rolePermission.findMany({
    include: { role: { select: { role_name: true } } },
  });

  const petaDb = new Set(
    rows.map((row) => `${row.role.role_name.trim().toLowerCase()}|${row.page_name}|${row.action_name}`),
  );
  const petaKode = new Set<string>();
  for (const role of ALL_ROLES) {
    for (const page of Object.keys(ROLE_PAGES[role])) {
      for (const aksi of ROLE_PAGES[role][page]) petaKode.add(`${role}|${page}|${aksi}`);
    }
  }

  const selisih: SelisihMatriks[] = [];
  for (const kunci of petaKode) {
    if (!petaDb.has(kunci)) {
      const [role, halaman, aksi] = kunci.split('|');
      selisih.push({ role, halaman, aksi, hanya_di: 'kode' });
    }
  }
  for (const kunci of petaDb) {
    if (!petaKode.has(kunci)) {
      const [role, halaman, aksi] = kunci.split('|');
      selisih.push({ role, halaman, aksi, hanya_di: 'db' });
    }
  }
  return selisih;
}

/**
 * Salin matriks kode (`ROLE_PAGES`) ke tabel `role_permissions`.
 *
 * Tabel itu display-only (tidak dipakai gating), jadi operasi ini hanya
 * menyelaraskan apa yang dibaca administrator dengan yang ditegakkan server.
 * Baris role yang tak ada di kode dihapus, lalu ditulis ulang — dalam satu
 * transaksi bersama jejak audit.
 *
 * @param actor Konteks aktor untuk audit.
 */
export async function sinkronkanMatriks(actor: {
  userId: number;
  serverIp?: string | null;
  requestUrl?: string | null;
}): Promise<{ ditulis: number; dihapus: number }> {
  return prisma.$transaction(async (tx) => {
    const peran = await tx.roles.findMany();
    const petaId = new Map(peran.map((row) => [row.role_name.trim().toLowerCase(), row.id]));

    // Role yang ada di kode tapi belum ada di tabel `roles` dibuat lebih dulu.
    for (const role of ALL_ROLES) {
      if (petaId.has(role)) continue;
      const dibuat = await tx.roles.create({
        data: {
          role_name: role,
          display_name: ROLE_META[role].label,
          description: ROLE_META[role].description,
        },
      });
      petaId.set(role, dibuat.id);
    }

    const dihapus = await tx.rolePermission.deleteMany({});
    const data: { role_id: bigint; page_name: string; action_name: string }[] = [];
    for (const role of ALL_ROLES) {
      const roleId = petaId.get(role);
      if (!roleId) continue;
      for (const page of Object.keys(ROLE_PAGES[role])) {
        for (const aksi of ROLE_PAGES[role][page]) {
          data.push({ role_id: roleId, page_name: page, action_name: aksi });
        }
      }
    }
    await tx.rolePermission.createMany({ data });

    await writeAudit({
      table: 'role_permissions',
      action: 'UPDATE',
      recordId: 'all',
      oldData: { dihapus: dihapus.count },
      newData: { ditulis: data.length, role: ALL_ROLES.length },
      userId: actor.userId,
      serverIp: actor.serverIp ?? null,
      requestUrl: actor.requestUrl ?? null,
      tx,
    });

    return { ditulis: data.length, dihapus: dihapus.count };
  });
}

/**
 * Perbarui nama & deskripsi tampilan satu role.
 *
 * Hanya metadata tampilan yang berubah — kunci role dan hak aksesnya
 * (yang ditegakkan dari kode) tidak tersentuh.
 *
 * @param nilai Nama role.
 * @param patch `display_name` dan/atau `description`.
 * @param actor Konteks aktor untuk audit.
 */
export async function perbaruiMetaRole(
  nilai: string,
  patch: { display_name?: string; description?: string },
  actor: { userId: number; serverIp?: string | null; requestUrl?: string | null },
): Promise<{ role: Role; label: string; description: string }> {
  const role = normalisasiRole(nilai);

  return prisma.$transaction(async (tx) => {
    const lama = await tx.roles.findFirst({ where: { role_name: role } });
    const data = {
      display_name: patch.display_name?.trim() || lama?.display_name || ROLE_META[role].label,
      description: patch.description?.trim() || lama?.description || ROLE_META[role].description,
    };

    const baris = lama
      ? await tx.roles.update({ where: { id: lama.id }, data })
      : await tx.roles.create({ data: { role_name: role, ...data } });

    await writeAudit({
      table: 'roles',
      action: lama ? 'UPDATE' : 'INSERT',
      recordId: String(baris.id),
      oldData: lama ? { display_name: lama.display_name, description: lama.description } : null,
      newData: data,
      userId: actor.userId,
      serverIp: actor.serverIp ?? null,
      requestUrl: actor.requestUrl ?? null,
      tx,
    });

    return { role, label: data.display_name, description: data.description };
  });
}
