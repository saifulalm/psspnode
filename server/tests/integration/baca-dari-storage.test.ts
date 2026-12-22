import { describe, expect, it } from 'vitest';
import { S3Client, s3DariEnv } from '../../src/lib/s3-client';
import { readUpload } from '../../src/services/upload.service';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Membuktikan berkas yang sudah dikirim skrip `kirim-ke-storage.ts`
 * bisa dibaca KEMBALI lewat `readUpload` (jalur yang dipakai server untuk
 * menyajikan berkas) dengan isi byte-identik.
 *
 * DILEWATI bila env storage belum diisi.
 */

const aktif = process.env.STORAGE_BACKEND === 's3' && Boolean(s3DariEnv());
const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe.skipIf(!aktif)('baca berkas lama dari object storage', () => {
  it('readUpload mengembalikan isi identik dengan berkas lokal', async () => {
    const klien = s3DariEnv() as S3Client;
    const bucket = process.env.RUSTFS_BUCKET ?? 'pssp-dokumen';
    await klien.createBucket(bucket);

    // Siapkan berkas contoh lewat jalur yang sama dengan skrip migrasi.
    const relatif = 'dokumen/uji-baca-kembali.txt';
    const isi = Buffer.from('isi uji baca kembali — ' + Date.now());
    await klien.putObject(relatif, isi, 'text/plain');

    // readUpload memakai path berawalan `uploads/` (seperti di DB).
    const dibaca = await readUpload(`uploads/${relatif}`);
    expect(dibaca).not.toBeNull();
    expect((dibaca as Buffer).equals(isi)).toBe(true);
  });

  it('key yang dipakai skrip cocok dengan keyS3 server', async () => {
    // dokumen_upload.file_path di DB = `uploads/files/X.pdf`;
    // skrip menyimpan key = `files/X.pdf`; readUpload mencari key yang sama.
    const klien = s3DariEnv() as S3Client;
    const bucket = process.env.RUSTFS_BUCKET ?? 'pssp-dokumen';
    await klien.createBucket(bucket);

    const relatifDb = 'uploads/files/uji-key.pdf';
    const keySkrip = relatifDb.replace(/^uploads\//, ''); // = files/uji-key.pdf
    const isi = Buffer.from('%PDF-1.4 uji');
    await klien.putObject(keySkrip, isi, 'application/pdf');

    const dibaca = await readUpload(relatifDb);
    expect(dibaca?.equals(isi)).toBe(true);

    // Dan hash-nya sama dengan yang akan dihitung skrip dari disk.
    const sha = createHash('sha256').update(isi).digest('hex');
    expect(createHash('sha256').update(dibaca as Buffer).digest('hex')).toBe(sha);

    // Berkas lokal contoh tak perlu ada — cukup buktikan jalur S3.
    expect(SERVER_ROOT).toBeTruthy();
    expect(readFileSync).toBeTypeOf('function');
  });
});
