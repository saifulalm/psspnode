import { describe, expect, it } from 'vitest';
import { S3Client, s3DariEnv } from '../../src/lib/s3-client';
import { infoBerkas, readUpload } from '../../src/services/upload.service';
import { capJariBerkas } from '../../src/services/dokumen-akses.service';

/**
 * Membuktikan jalur UNDUHAN BERTIKET tetap hidup di backend object
 * storage. Sebelum perbaikan, tiket bergantung pada `resolveUploadPath`
 * (disk-only) sehingga unduhan mati begitu backend pindah ke S3.
 *
 * DILEWATI bila env storage belum diisi.
 */

const aktif = process.env.STORAGE_BACKEND === 's3' && Boolean(s3DariEnv());
const bucket = process.env.RUSTFS_BUCKET ?? 'pssp-dokumen';

describe.skipIf(!aktif)('unduhan bertiket di backend object storage', () => {
  it('infoBerkas menemukan berkas di S3 dan menghasilkan sidik jari stabil', async () => {
    const klien = s3DariEnv() as S3Client;
    await klien.createBucket(bucket);

    const nama = `uji-tiket-${Date.now()}.txt`;
    const relatif = `files/${nama}`;
    await klien.putObject(relatif, Buffer.from('isi untuk tiket'), 'text/plain');

    const info = await infoBerkas(nama);
    expect(info, 'berkas harus ditemukan lewat S3').not.toBeNull();
    expect(info?.relatif).toBe(`uploads/${relatif}`);
    expect(info?.ukuran).toBe(15);
    expect(info?.capJari.startsWith('s3:')).toBe(true);

    // Sidik jari harus STABIL antar pemanggilan (tiket dibandingkan ulang).
    const lagi = await infoBerkas(nama);
    expect(lagi?.capJari).toBe(info?.capJari);
    expect(capJariBerkas(info!.capJari)).toBe(capJariBerkas(lagi!.capJari));

    // Dan isinya bisa diambil untuk disajikan.
    const isi = await readUpload(`uploads/${relatif}`);
    expect(isi?.toString()).toBe('isi untuk tiket');
  });

  it('infoBerkas mengembalikan null untuk nama tidak valid', async () => {
    expect(await infoBerkas('../rahasia.txt')).toBeNull();
    expect(await infoBerkas('tidak-ada-berkas-ini.txt')).toBeNull();
  });
});
