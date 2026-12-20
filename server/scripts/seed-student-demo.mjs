import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const url = new URL(process.env.DATABASE_URL ?? '');
if (!process.argv.includes('--confirm-local-demo') || process.env.NODE_ENV === 'production'
  || !['postgresql:', 'postgres:'].includes(url.protocol)
  || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  || url.search || !/^\/[a-zA-Z0-9_]+_(test|demo)$/.test(url.pathname)) {
  throw new Error('Seed demo hanya untuk DB lokal _test atau _demo dengan --confirm-local-demo.');
}
const db = new PrismaClient({ datasourceUrl: url.href });
try {
  const password = await bcrypt.hash('password123', 12);
  await db.$transaction(async (tx) => {
    const [target] = await tx.$queryRaw`SELECT current_database() AS nama`;
    if (target?.nama !== url.pathname.slice(1)) throw new Error('Nama DB aktual tidak cocok.');
    for (const [kode, provinsi] of [['a', 'Papua'], ['b', 'Jawa Barat']]) {
      const email = `siswa-demo-${kode}@pssp.test`;
      const name = `Siswa Demo ${kode.toUpperCase()}`;
      const kondisi = { equals: email, mode: 'insensitive' };
      if (await tx.users.findFirst({ where: { OR: [{ email: kondisi }, { name: kondisi }] } })
        || await tx.siswa.findFirst({ where: { email: kondisi } })) {
        throw new Error(`Identitas demo ${email} sudah ada. Tidak ada akun diubah.`);
      }
      const { id } = await tx.users.create({ data: { email, name, password, provinsi,
        roles: 'siswa', email_status: 'verified', account_status: 'active' } });
      await tx.siswa.create({ data: { email, nama: name, provinsi, user_id: id } });
    }
  });
  console.log('Dua akun siswa demo dibuat.');
} finally {
  await db.$disconnect();
}
