import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { notFound } from '../lib/errors';
import { writeAudit } from './audit.service';

/**
 * Layanan forum siswa — bentuk forum umum (XenForo): kategori → topik →
 * balasan.
 *
 * Tiga hal yang membuat tampilannya terasa seperti forum sungguhan:
 * 1. **Indeks kategori** — tiap kategori punya deskripsi, jumlah topik,
 *    jumlah balasan, dan topik terbaru.
 * 2. **Daftar topik** — kolom penulis, balasan, dilihat, aktivitas
 *    terakhir, plus penanda "disematkan"/"terkunci".
 * 3. **Halaman topik** — balasan dipaginasi per halaman (bukan cursor),
 *    panel penulis di tiap post, dan penghitung kunjungan.
 */

/** Kolom posting yang selalu dipilih. */
const select = {
  id: true, judul: true, isi: true, created_at: true,
  views: true, dipin: true, dikunci: true,
  penulis: { select: { name: true } },
} satisfies Prisma.ForumPostingSelect;
type Posting = Prisma.ForumPostingGetPayload<{ select: typeof select }>;

/**
 * Ubah baris posting menjadi DTO.
 *
 * Nama penulis yang ternyata alamat email tidak ditampilkan apa adanya —
 * forum publik tidak boleh membocorkan email penulis.
 */
const dto = ({ id, judul, isi, created_at, views, dipin, dikunci, penulis }: Posting) => ({
  id: String(id), judul, isi, created_at, views, dipin, dikunci,
  penulis: penulis.name?.trim() && !penulis.name.includes('@') ? penulis.name : 'Siswa',
});

/** Jumlah topik per halaman daftar. */
export const TOPIK_PER_HALAMAN = 20;
/** Jumlah balasan per halaman topik. */
export const BALASAN_PER_HALAMAN = 15;

/** Rentang baris yang dilewati untuk halaman tertentu (1-based). */
const skip = (halaman: number, perHalaman: number) => (Math.max(1, halaman) - 1) * perHalaman;

/**
 * Indeks forum: semua kategori + statistiknya.
 *
 * Statistik dihitung per kategori dengan satu query agregat (bukan N+1),
 * lalu topik terbaru tiap kategori diambil dari satu query kedua.
 */
export async function daftarKategori() {
  const [kategori, pengaturan] = await Promise.all([
    prisma.forumKategori.findMany({ orderBy: [{ urutan: 'asc' }, { id: 'asc' }] }),
    bacaPengaturan(),
  ]);
  if (kategori.length === 0) return { pengaturan, items: [] };

  // Topik aktif per kategori — dasar seluruh angka di indeks.
  const topik = await prisma.forumPosting.findMany({
    where: { parent_id: null, deleted_at: null },
    select: { id: true, kategori_id: true, judul: true, created_at: true, penulis: { select: { name: true } } },
    orderBy: { id: 'desc' },
  });
  const balasan = await prisma.forumPosting.groupBy({
    by: ['parent_id'],
    where: { parent_id: { not: null }, deleted_at: null },
    _count: { _all: true },
  });
  // Balasan dikelompokkan menurut topik induknya; peta induk → kategori.
  const kategoriInduk = new Map<string, string>();
  for (const row of topik) kategoriInduk.set(String(row.id), String(row.kategori_id));
  const jumlahBalasan = new Map<string, number>();
  for (const row of balasan) {
    const induk = row.parent_id === null ? null : kategoriInduk.get(String(row.parent_id));
    if (induk) jumlahBalasan.set(induk, (jumlahBalasan.get(induk) ?? 0) + row._count._all);
  }

  const items = kategori.map((k) => {
    const id = String(k.id);
    const milik = topik.filter((t) => String(t.kategori_id) === id);
    const terbaru = milik[0];
    return {
      id, slug: k.slug, nama: k.nama, deskripsi: k.deskripsi, urutan: k.urutan,
      jumlah_topik: milik.length,
      jumlah_balasan: jumlahBalasan.get(id) ?? 0,
      terbaru: terbaru
        ? {
            id: String(terbaru.id),
            judul: terbaru.judul,
            created_at: terbaru.created_at,
            penulis: terbaru.penulis.name?.trim() && !terbaru.penulis.name.includes('@')
              ? terbaru.penulis.name
              : 'Siswa',
          }
        : null,
    };
  });
  return { pengaturan, items };
}

/**
 * Daftar topik dalam satu kategori (atau seluruh forum bila `slug` kosong).
 *
 * @param slug Slug kategori; `undefined` berarti seluruh kategori.
 * @param halaman Halaman 1-based.
 */
export async function daftarTopik(slug: string | undefined, halaman: number, cari?: string) {
  const kategori = slug
    ? await prisma.forumKategori.findUnique({ where: { slug } })
    : null;
  if (slug && !kategori) throw notFound('Kategori tidak ditemukan');

  const kata = cari?.trim();
  const where: Prisma.ForumPostingWhereInput = {
    parent_id: null,
    deleted_at: null,
    ...(kategori ? { kategori_id: kategori.id } : {}),
    // Pencarian judul topik — mode insensitive agar huruf besar/kecil bebas.
    ...(kata ? { judul: { contains: kata, mode: 'insensitive' } } : {}),
  };
  const perHalaman = TOPIK_PER_HALAMAN;
  const [total, rows] = await Promise.all([
    prisma.forumPosting.count({ where }),
    prisma.forumPosting.findMany({
      where, select,
      // Topik disematkan selalu di atas, sisanya terbaru dulu.
      orderBy: [{ dipin: 'desc' }, { id: 'desc' }],
      skip: skip(halaman, perHalaman),
      take: perHalaman,
    }),
  ]);

  const ids = rows.map((r) => r.id);
  const jumlahBalasan = await prisma.forumPosting.groupBy({
    by: ['parent_id'],
    where: { parent_id: { in: ids }, deleted_at: null },
    _count: { _all: true },
  });
  const petaBalasan = new Map(jumlahBalasan.map((b) => [String(b.parent_id), b._count._all]));

  // Aktivitas terakhir = balasan terbaru tiap topik; satu query untuk semua baris.
  const balasanTerakhir = await prisma.forumPosting.findMany({
    where: { parent_id: { in: ids }, deleted_at: null },
    select: { parent_id: true, created_at: true, penulis: { select: { name: true } } },
    orderBy: { id: 'desc' },
  });
  const petaTerakhir = new Map<string, { created_at: Date; penulis: string }>();
  for (const b of balasanTerakhir) {
    const kunci = String(b.parent_id);
    if (petaTerakhir.has(kunci)) continue;
    petaTerakhir.set(kunci, {
      created_at: b.created_at,
      penulis: b.penulis.name?.trim() && !b.penulis.name.includes('@') ? b.penulis.name : 'Siswa',
    });
  }

  return {
    kategori: kategori ? { id: String(kategori.id), slug: kategori.slug, nama: kategori.nama, deskripsi: kategori.deskripsi } : null,
    cari: kata ?? null,
    halaman: Math.max(1, halaman),
    perHalaman,
    total,
    totalHalaman: Math.max(1, Math.ceil(total / perHalaman)),
    items: rows.map((r) => ({
      ...dto(r),
      jumlah_balasan: petaBalasan.get(String(r.id)) ?? 0,
      terakhir: petaTerakhir.get(String(r.id)) ?? null,
    })),
  };
}

/**
 * Detail satu topik + balasan satu halaman.
 *
 * Membuka topik menambah penghitung `views` — sama seperti forum umum.
 * Penambahan dilakukan di luar transaksi baca supaya kegagalan hit tidak
 * menggagalkan tampilan topik.
 *
 * @param id ID topik.
 * @param halaman Halaman balasan 1-based.
 */
export async function detailTopik(id: bigint, halaman: number) {
  const perHalaman = BALASAN_PER_HALAMAN;
  const hasil = await prisma.$transaction(async (tx) => {
    const topik = await tx.forumPosting.findFirst({
      where: { id, parent_id: null, deleted_at: null },
      select: { ...select, kategori: { select: { slug: true, nama: true } } },
    });
    if (!topik) throw notFound('Topik tidak ditemukan');

    const where = { parent_id: id, deleted_at: null } satisfies Prisma.ForumPostingWhereInput;
    const [total, rows] = await Promise.all([
      tx.forumPosting.count({ where }),
      tx.forumPosting.findMany({
        where, select, orderBy: { id: 'asc' },
        skip: skip(halaman, perHalaman), take: perHalaman,
      }),
    ]);
    return { topik, total, rows };
  }, { isolationLevel: 'RepeatableRead' });

  // Hit kunjungan tidak boleh menggagalkan render halaman.
  await prisma.forumPosting.update({ where: { id }, data: { views: { increment: 1 } } })
    .catch(() => undefined);

  return {
    topik: {
      ...dto(hasil.topik),
      kategori: { slug: hasil.topik.kategori.slug, nama: hasil.topik.kategori.nama },
      views: hasil.topik.views + 1,
    },
    halaman: Math.max(1, halaman),
    perHalaman,
    total: hasil.total,
    totalHalaman: Math.max(1, Math.ceil(hasil.total / perHalaman)),
    balasan: hasil.rows.map(dto),
  };
}

/**
 * Tulis topik baru atau balasan baru.
 *
 * @param userId ID pengguna penulis.
 * @param isi Isi postingan.
 * @param opsi `judul` + `kategoriId` untuk topik, atau `parentId` untuk balasan.
 */
export function tulisPosting(
  userId: number,
  isi: string,
  opsi: { judul: string; kategoriId: bigint } | { parentId: bigint },
) {
  return prisma.$transaction(async (tx) => {
    if ('parentId' in opsi) {
      // Kunci induk agar moderasi dan balasan tidak melewati satu sama lain.
      const induk = await tx.$queryRaw<{ id: bigint; dikunci: boolean; kategori_id: bigint }[]>`SELECT id, dikunci, kategori_id FROM forum_posting
        WHERE id = ${opsi.parentId} AND parent_id IS NULL AND deleted_at IS NULL FOR UPDATE`;
      if (!induk.length) throw notFound('Topik tidak ditemukan');
      if (induk[0].dikunci) throw notFound('Topik terkunci');
      const row = await tx.forumPosting.create({
        data: { user_id: BigInt(userId), isi, parent_id: opsi.parentId, kategori_id: induk[0].kategori_id },
        select,
      });
      await writeAudit({ tx, userId, table: 'forum_posting', action: 'INSERT', recordId: String(row.id),
        newData: { isi, parent_id: opsi.parentId.toString() } });
      return dto(row);
    }

    const row = await tx.forumPosting.create({
      data: { user_id: BigInt(userId), isi, judul: opsi.judul, kategori_id: opsi.kategoriId },
      select,
    });
    await writeAudit({ tx, userId, table: 'forum_posting', action: 'INSERT', recordId: String(row.id),
      newData: { judul: opsi.judul, isi } });
    return dto(row);
  });
}

/**
 * Sembunyikan topik (beserta balasannya) atau satu balasan.
 *
 * Penghapusan lunak: `deleted_at` diisi, baris tetap ada untuk audit.
 *
 * @param userId ID administrator yang memoderasi.
 * @param id ID posting.
 */
export function sembunyikanPosting(userId: number, id: bigint) {
  return prisma.$transaction(async (tx) => {
    const deleted_at = new Date();
    const hasil = await tx.forumPosting.updateMany({ where: { id, deleted_at: null }, data: { deleted_at } });
    if (!hasil.count) throw notFound('Posting tidak ditemukan');
    await writeAudit({ tx, userId, table: 'forum_posting', action: 'DELETE', recordId: String(id), newData: { deleted_at } });
  });
}


/** Pengaturan forum (baris tunggal) — nama & deskripsi yang diatur administrator. */
export async function bacaPengaturan() {
  const rows = await prisma.$queryRaw<{ nama: string; deskripsi: string | null }[]>`
    SELECT nama, deskripsi FROM forum_pengaturan WHERE id = 1`;
  return rows[0] ?? { nama: 'Forum Siswa PSSP', deskripsi: null };
}

/**
 * Simpan pengaturan forum.
 *
 * @param userId ID administrator yang mengubah.
 * @param input Nama dan/atau deskripsi baru.
 */
export function simpanPengaturan(userId: number, input: { nama: string; deskripsi?: string }) {
  return prisma.$transaction(async (tx) => {
    const lama = await tx.$queryRaw<{ nama: string; deskripsi: string | null }[]>`
      SELECT nama, deskripsi FROM forum_pengaturan WHERE id = 1 FOR UPDATE`;
    const deskripsi = input.deskripsi ?? null;
    await tx.$executeRaw`
      INSERT INTO forum_pengaturan (id, nama, deskripsi, updated_by, updated_at)
      VALUES (1, ${input.nama}, ${deskripsi}, ${BigInt(userId)}, CURRENT_TIMESTAMP)
      ON CONFLICT (id) DO UPDATE SET nama = EXCLUDED.nama, deskripsi = EXCLUDED.deskripsi,
        updated_by = EXCLUDED.updated_by, updated_at = CURRENT_TIMESTAMP`;
    await writeAudit({ tx, userId, table: 'forum_pengaturan', action: 'UPDATE', recordId: '1',
      oldData: lama[0] ?? null, newData: { nama: input.nama, deskripsi } });
    return { nama: input.nama, deskripsi };
  });
}

/**
 * Ubah kategori (nama, deskripsi, urutan) — khusus administrator.
 *
 * @param userId ID administrator.
 * @param id ID kategori.
 * @param input Kolom yang diubah.
 */
export function ubahKategori(userId: number, id: bigint, input: {
  nama?: string; deskripsi?: string | null; urutan?: number;
}) {
  return prisma.$transaction(async (tx) => {
    const lama = await tx.forumKategori.findUnique({ where: { id } });
    if (!lama) throw notFound('Kategori tidak ditemukan');
    const row = await tx.forumKategori.update({ where: { id }, data: input });
    await writeAudit({ tx, userId, table: 'forum_kategori', action: 'UPDATE', recordId: String(id),
      oldData: { nama: lama.nama, deskripsi: lama.deskripsi, urutan: lama.urutan },
      newData: { nama: row.nama, deskripsi: row.deskripsi, urutan: row.urutan } });
    return { id: String(row.id), slug: row.slug, nama: row.nama, deskripsi: row.deskripsi, urutan: row.urutan };
  });
}

/**
 * Moderasi satu topik: sematkan, kunci, atau ubah judul — khusus administrator.
 *
 * @param userId ID administrator.
 * @param id ID topik.
 * @param input Kolom moderasi yang diubah.
 */
export function moderasiTopik(userId: number, id: bigint, input: {
  dipin?: boolean; dikunci?: boolean; judul?: string;
}) {
  return prisma.$transaction(async (tx) => {
    const lama = await tx.forumPosting.findFirst({
      where: { id, parent_id: null, deleted_at: null },
      select: { id: true, dipin: true, dikunci: true, judul: true },
    });
    if (!lama) throw notFound('Topik tidak ditemukan');
    const row = await tx.forumPosting.update({ where: { id }, data: input, select });
    await writeAudit({ tx, userId, table: 'forum_posting', action: 'UPDATE', recordId: String(id),
      oldData: { dipin: lama.dipin, dikunci: lama.dikunci, judul: lama.judul },
      newData: { dipin: row.dipin, dikunci: row.dikunci, judul: row.judul } });
    return dto(row);
  });
}
