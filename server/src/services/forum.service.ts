import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { notFound } from '../lib/errors';
import { writeAudit } from './audit.service';

const select = {
  id: true, judul: true, isi: true, created_at: true,
  penulis: { select: { name: true } },
} satisfies Prisma.ForumPostingSelect;
type Posting = Prisma.ForumPostingGetPayload<{ select: typeof select }>;
const dto = ({ id, judul, isi, created_at, penulis }: Posting) => ({
  id: String(id), judul, isi, created_at, penulis: penulis.name?.trim() && !penulis.name.includes('@') ? penulis.name : 'Siswa',
});

async function halaman(tx: Prisma.TransactionClient, parent_id: bigint | null, cursor?: bigint) {
  const limit = parent_id === null ? 20 : 30;
  const rows = await tx.forumPosting.findMany({ select, take: limit + 1, orderBy: { id: 'desc' },
    where: { parent_id, deleted_at: null, ...(cursor !== undefined ? { id: { lt: cursor } } : {}) } });
  const items = rows.slice(0, limit).map(dto);
  return { items, nextCursor: rows.length > limit ? items.at(-1)?.id ?? null : null };
}

export const daftarTopik = (cursor?: bigint) => halaman(prisma, null, cursor);

export function detailTopik(id: bigint, cursor?: bigint) {
  return prisma.$transaction(async (tx) => {
    const topik = await tx.forumPosting.findFirst({ where: { id, parent_id: null, deleted_at: null }, select });
    if (!topik) throw notFound('Topik tidak ditemukan');
    return { topik: dto(topik), balasan: await halaman(tx, id, cursor) };
  }, { isolationLevel: 'RepeatableRead' });
}

export function tulisPosting(userId: number, isi: string, judul?: string, parent_id?: bigint) {
  return prisma.$transaction(async (tx) => {
    if (parent_id !== undefined) {
      // Kunci induk agar moderasi dan balasan tidak melewati satu sama lain.
      const induk = await tx.$queryRaw<{ id: bigint }[]>`SELECT id FROM forum_posting
        WHERE id = ${parent_id} AND parent_id IS NULL AND deleted_at IS NULL FOR UPDATE`;
      if (!induk.length) throw notFound('Topik tidak ditemukan');
    }
    const row = await tx.forumPosting.create({ data: { user_id: BigInt(userId), isi, judul, parent_id }, select });
    await writeAudit({ tx, userId, table: 'forum_posting', action: 'INSERT', recordId: String(row.id),
      newData: { judul, isi, parent_id: parent_id?.toString() } });
    return dto(row);
  });
}

export function sembunyikanPosting(userId: number, id: bigint) {
  return prisma.$transaction(async (tx) => {
    const deleted_at = new Date();
    const hasil = await tx.forumPosting.updateMany({ where: { id, deleted_at: null }, data: { deleted_at } });
    if (!hasil.count) throw notFound('Posting tidak ditemukan');
    await writeAudit({ tx, userId, table: 'forum_posting', action: 'DELETE', recordId: String(id), newData: { deleted_at } });
  });
}
