import { describe, expect, it } from 'vitest';
import { S3Client, S3Error, tandaTangani } from '../src/lib/s3-client';

/**
 * Test klien S3 tanpa network.
 *
 * Fokus: tanda tangan AWS SigV4 harus PERSIS cocok dengan test vector
 * resmi AWS (AWS4-HMAC-SHA256, "get-vanilla"), karena itu satu-satunya
 * cara memastikan tanda tangan kita benar tanpa server sungguhan.
 */

/** Kredensial umum untuk test non-vektor. */
const KREDENSIAL = {
  region: 'us-east-1',
  accessKeyId: 'AKIDEXAMPLE',
  secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
};

/** Test vector resmi AWS (dokumen S3 SigV4): GET /test.txt pada bucket. */
const VECTOR = {
  method: 'GET',
  path: '/test.txt',
  query: '',
  payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  headers: {
    host: 'examplebucket.s3.amazonaws.com',
    range: 'bytes=0-9',
  },
  kredensial: {
    region: 'us-east-1',
    accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
    secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  },
  expected:
    'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, ' +
    'SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, ' +
    'Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
};

describe('tandaTangani (SigV4)', () => {
  it('cocok dengan test vector resmi AWS S3 (GET /test.txt)', () => {
    const header = tandaTangani({
      method: VECTOR.method,
      path: VECTOR.path,
      query: VECTOR.query,
      headers: VECTOR.headers,
      payloadHash: VECTOR.payloadHash,
      ...VECTOR.kredensial,
      now: new Date('2013-05-24T00:00:00Z'),
    });

    expect(header['x-amz-date']).toBe('20130524T000000Z');
    expect(header.Authorization).toBe(VECTOR.expected);
  });

  it('menyertakan hash payload kosong yang benar untuk body kosong', () => {
    const header = tandaTangani({
      method: 'GET',
      path: '/bucket',
      headers: { host: 'example.amazonaws.com' },
      payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      ...KREDENSIAL,
      now: new Date('2015-08-30T12:36:00Z'),
    });
    expect(header['x-amz-content-sha256']).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('menyertakan token sesi bila diberikan', () => {
    const header = tandaTangani({
      method: 'GET',
      path: '/bucket',
      headers: { host: 'example.amazonaws.com' },
      payloadHash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      ...KREDENSIAL,
      sessionToken: 'token-abc',
      now: new Date('2015-08-30T12:36:00Z'),
    });
    expect(header['x-amz-security-token']).toBe('token-abc');
  });
});

describe('S3Client', () => {
  const buat = () =>
    new S3Client({
      endpoint: 'http://127.0.0.1:9000',
      region: 'us-east-1',
      accessKeyId: 'AKIDEXAMPLE',
      secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
      bucket: 'pssp-dokumen',
    });

  /** Tangkap request yang dikirim ke fetch. */
  function tangkap(fn: () => Promise<unknown>) {
    const asli = globalThis.fetch;
    const tangkap: { url?: string; init?: RequestInit } = {};
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      tangkap.url = String(url);
      tangkap.init = init;
      return new Response('', { status: 200 });
    }) as typeof fetch;
    return fn()
      .catch(() => undefined)
      .finally(() => {
        globalThis.fetch = asli;
      })
      .then(() => tangkap);
  }

  it('menggunakan path-style addressing', async () => {
    const t = await tangkap(() => buat().putObject('dokumen/a b.pdf', Buffer.from('x')));
    expect(t.url).toBe('http://127.0.0.1:9000/pssp-dokumen/dokumen/a%20b.pdf');
  });

  it('menyertakan header Authorization bertanda tangan', async () => {
    const t = await tangkap(() => buat().putObject('a.pdf', Buffer.from('x')));
    const headers = t.init?.headers as Record<string, string>;
    expect(headers.Authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\//);
    expect(headers['x-amz-content-sha256']).toBeTruthy();
  });

  it('melempar S3Error dengan kode dari XML AWS', async () => {
    const asli = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response('<Error><Code>NoSuchBucket</Code><Message>Bucket tidak ada</Message></Error>', {
        status: 404,
      })) as typeof fetch;
    try {
      await buat().putObject('a.pdf', Buffer.from('x'));
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(S3Error);
      expect((e as S3Error).code).toBe('NoSuchBucket');
      expect((e as S3Error).message).toContain('Bucket tidak ada');
    } finally {
      globalThis.fetch = asli;
    }
  });

  it('bucketExists mengembalikan false untuk 404', async () => {
    const asli = globalThis.fetch;
    globalThis.fetch = (async () => new Response('', { status: 404 })) as typeof fetch;
    try {
      expect(await buat().bucketExists('tidak-ada')).toBe(false);
    } finally {
      globalThis.fetch = asli;
    }
  });

  it('deleteObject mengabaikan 404 (objek sudah tidak ada)', async () => {
    const asli = globalThis.fetch;
    globalThis.fetch = (async () => new Response('', { status: 404 })) as typeof fetch;
    try {
      await expect(buat().deleteObject('a.pdf')).resolves.toBeUndefined();
    } finally {
      globalThis.fetch = asli;
    }
  });

  it('headObject memakai Content-Length dari HEAD bila ada', async () => {
    const asli = globalThis.fetch;
    let dipanggil = 0;
    globalThis.fetch = (async () => {
      dipanggil += 1;
      return new Response('', { status: 200, headers: { 'content-length': '1234' } });
    }) as typeof fetch;
    try {
      const info = await buat().headObject('a.pdf');
      expect(info?.size).toBe(1234);
      expect(dipanggil).toBe(1);
    } finally {
      globalThis.fetch = asli;
    }
  });

  it('headObject mengambil ukuran dari Content-Range bila HEAD tak memberi Content-Length', async () => {
    // Proxy di depan RustFS membuang Content-Length pada respons HEAD —
    // tanpa fallback ini ukuran objek terbaca 0.
    const asli = globalThis.fetch;
    const dipanggil: string[] = [];
    globalThis.fetch = (async (_url: string | URL, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      dipanggil.push(headers.range ?? 'head');
      if (headers.range) {
        return new Response('', {
          status: 206,
          headers: { 'content-range': 'bytes 0-0/98765' },
        });
      }
      return new Response('', { status: 200, headers: { etag: '"abc"' } });
    }) as typeof fetch;
    try {
      const info = await buat().headObject('a.pdf');
      expect(info?.size).toBe(98765);
      expect(dipanggil).toEqual(['head', 'bytes=0-0']);
    } finally {
      globalThis.fetch = asli;
    }
  });

  it('headObject mengembalikan null untuk objek tak ada', async () => {
    const asli = globalThis.fetch;
    globalThis.fetch = (async () => new Response('', { status: 404 })) as typeof fetch;
    try {
      expect(await buat().headObject('tidak-ada.pdf')).toBeNull();
    } finally {
      globalThis.fetch = asli;
    }
  });

  it('listObjects mengurai XML menjadi daftar key', async () => {
    const asli = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        '<ListBucketResult><Contents><Key>a.pdf</Key></Contents><Contents><Key>b.pdf</Key></Contents></ListBucketResult>',
        { status: 200 },
      )) as typeof fetch;
    try {
      expect(await buat().listObjects()).toEqual(['a.pdf', 'b.pdf']);
    } finally {
      globalThis.fetch = asli;
    }
  });

  it('listObjects membuka entitas XML pada nama berkas', async () => {
    // Nama berkas nyata mengandung `&` dan `'` — S3 mengembalikannya
    // ter-escape; tanpa pembukaan entitas, key tidak cocok dengan
    // `file_path` di database.
    const asli = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        '<ListBucketResult>' +
          '<Contents><Key>files/Invoice A &amp; B.pdf</Key></Contents>' +
          "<Contents><Key>files/Marike&apos;s FG.pdf</Key></Contents>" +
          '<Contents><Key>files/plain.pdf</Key></Contents>' +
          '</ListBucketResult>',
        { status: 200 },
      )) as typeof fetch;
    try {
      expect(await buat().listObjects()).toEqual([
        'files/Invoice A & B.pdf',
        "files/Marike's FG.pdf",
        'files/plain.pdf',
      ]);
    } finally {
      globalThis.fetch = asli;
    }
  });
});
