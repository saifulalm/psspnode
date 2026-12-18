/**
 * Uji cepat engine pivot Report Center (R26) — dijalankan langsung ke DB.
 *
 *   npx tsx scripts/spike-reports-pivot.ts
 *
 * Memverifikasi: agregasi, pemecahan kolom, null vs 0, dan row-scope.
 */

import { jalankanPivot, ambilNilaiField } from '../src/services/reports.query.service';
import type { CurrentUser } from '@pssp/shared';

const admin = {
  id: 1,
  roles: 'Administrator',
  provinsi: null,
  kabkota: null,
  email: null,
} as unknown as CurrentUser;

const siswaRole = {
  id: 2,
  roles: 'siswa',
  provinsi: null,
  kabkota: null,
  email: 'x@y.z',
} as unknown as CurrentUser;

async function main() {
  console.log('--- 1. Pivot beasiswa: provinsi x jenjang, metrik _baris ---');
  const p1 = await jalankanPivot(
    {
      dataset: 'beasiswa',
      dimensi: ['provinsi'],
      kolom: ['jenjang_pendidikan'],
      metrik: [{ field: '_baris', agregat: 'count' }],
      filter: [],
      limit: 5,
    },
    admin,
  );
  console.log('kolom nilai:', p1.kolom[0]?.nilai);
  console.log('baris[0]:', JSON.stringify(p1.baris[0]));
  console.log('total:', p1.total, 'basis:', p1.basis, 'meta:', p1.meta);

  console.log('\n--- 2. Pivot beasiswa: avg IPK per provinsi ---');
  const p2 = await jalankanPivot(
    {
      dataset: 'beasiswa',
      dimensi: ['provinsi'],
      kolom: [],
      metrik: [{ field: 'ipk', agregat: 'avg' }],
      filter: [],
      limit: 3,
    },
    admin,
  );
  console.log(p2.baris.map((b) => `${b.nilai[0]} = ${b.metrik[0]}`).join(' | '));

  console.log('\n--- 3. Multi-metrik (IPK avg + jumlah baris) ---');
  const p3 = await jalankanPivot(
    {
      dataset: 'beasiswa',
      dimensi: ['status_siswa'],
      kolom: [],
      metrik: [
        { field: 'ipk', agregat: 'avg' },
        { field: '_baris', agregat: 'count' },
      ],
      filter: [],
      limit: 5,
    },
    admin,
  );
  console.log(p3.baris.map((b) => `${b.nilai[0]}: ipk=${b.metrik[0]} n=${b.metrik[1]}`).join(' | '));

  console.log('\n--- 4. Sum field tahun harus DITOLAK ---');
  try {
    await jalankanPivot(
      {
        dataset: 'beasiswa',
        dimensi: ['provinsi'],
        kolom: [],
        metrik: [{ field: 'tahun_dimulai_beasiswa', agregat: 'sum' }],
        filter: [],
      },
      admin,
    );
    console.log('BUG: sum tahun tidak ditolak');
  } catch (error) {
    console.log('OK ditolak:', (error as Error).message);
  }

  console.log('\n--- 5. Field tak dikenal harus DITOLAK ---');
  try {
    await jalankanPivot(
      {
        dataset: 'beasiswa',
        dimensi: ['kolom_ngawur'],
        kolom: [],
        metrik: [{ field: '_baris', agregat: 'count' }],
        filter: [],
      },
      admin,
    );
    console.log('BUG: field ngawur tidak ditolak');
  } catch (error) {
    console.log('OK ditolak:', (error as Error).message);
  }

  console.log('\n--- 6. Row-scope: role siswa harus 0 baris ---');
  const p6 = await jalankanPivot(
    {
      dataset: 'beasiswa',
      dimensi: ['provinsi'],
      kolom: [],
      metrik: [{ field: '_baris', agregat: 'count' }],
      filter: [],
    },
    siswaRole,
  );
  console.log('total baris (siswa):', p6.total, 'baris pivot:', p6.baris.length);

  console.log('\n--- 7. Endpoint nilai unik (dalam row-scope) ---');
  const n1 = await ambilNilaiField({ dataset: 'beasiswa', field: 'status_beasiswa' }, admin);
  console.log('status_beasiswa:', n1.nilai, 'terpotong:', n1.terpotong);
  const n2 = await ambilNilaiField({ dataset: 'beasiswa', field: 'provinsi' }, admin);
  console.log('provinsi:', n2.nilai);

  console.log('\n--- 8. Filter AND ---');
  const p8 = await jalankanPivot(
    {
      dataset: 'beasiswa',
      dimensi: ['jenjang_pendidikan'],
      kolom: [],
      metrik: [{ field: '_baris', agregat: 'count' }],
      filter: [
        { field: 'provinsi', op: 'contains', value: 'Papua' },
        { field: 'status_siswa', op: 'eq', value: 'Aktif' },
      ],
      limit: 10,
    },
    admin,
  );
  console.log('total:', p8.total, p8.baris.map((b) => `${b.nilai[0]}=${b.metrik[0]}`).join(' | '));

  console.log('\n--- 9. Dataset lain: pembayaran ---');
  const p9 = await jalankanPivot(
    {
      dataset: 'pembayaran',
      dimensi: ['tahun_akademik'],
      kolom: ['status_pembayaran'],
      metrik: [
        { field: 'total_invoice', agregat: 'sum' },
        { field: '_baris', agregat: 'count' },
      ],
      filter: [],
      limit: 3,
    },
    admin,
  );
  console.log('kolom:', p9.kolom[0]?.nilai);
  console.log('baris[0]:', JSON.stringify(p9.baris[0]), 'total:', p9.total);

  console.log('\n--- 10. Dataset dokumen_upload ---');
  const p10 = await jalankanPivot(
    {
      dataset: 'dokumen_upload',
      dimensi: ['status'],
      kolom: [],
      metrik: [
        { field: 'file_size', agregat: 'avg' },
        { field: '_baris', agregat: 'count' },
      ],
      filter: [],
      limit: 5,
    },
    admin,
  );
  console.log('total:', p10.total, p10.baris.map((b) => `${b.nilai[0]}: avg=${b.metrik[0]} n=${b.metrik[1]}`).join(' | '));
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('GAGAL:', error);
    process.exit(1);
  });
