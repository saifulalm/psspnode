// Distribusi sumber data + cakupan kata "kredit" untuk SKS.
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const rows = await prisma.beasiswa.findMany({
  where: { deleted_at: null },
  select: {
    hasil_evaluasi: true,
    rekomendasi: true,
    catatan_evaluasi_transkrip_khs: true,
    notes: true,
    status_akademik: true,
  },
});
let jumlahKredit = 0;
const contoh = [];
for (const r of rows) {
  const teks = [r.hasil_evaluasi, r.rekomendasi, r.catatan_evaluasi_transkrip_khs]
    .filter(Boolean)
    .join(' | ');
  const m = teks.match(/(\d{1,3})\s*(kredit|credits|sks)/gi);
  if (m) {
    jumlahKredit += 1;
    if (contoh.length < 6) contoh.push([r.notes, m.join(', '), teks.slice(0, 110)]);
  }
}
console.log('baris dengan angka kredit:', jumlahKredit, 'dari', rows.length);
for (const c of contoh) console.log('  ', JSON.stringify(c));

await prisma.$disconnect();
