import { createHash, createHmac } from 'node:crypto';

/**
 * Klien S3 minimal (AWS Signature V4) — tanpa dependency.
 *
 * Dipakai untuk RustFS / MinIO / S3 apa pun yang path-style. Hanya butuh
 * `node:crypto` dan `fetch` bawaan Node 18+.
 *
 * Yang sengaja TIDAK ada: multipart upload, presigned URL, ACL, policy,
 * dan streaming body. Berkas aplikasi maksimal 10 MB sehingga satu PUT
 * sudah cukup (`ponytail:` tambahkan multipart bila batas naik >100 MB).
 */

/** Konfigurasi koneksi S3. */
export interface S3ClientOptions {
  /** Endpoint dasar, mis. `http://127.0.0.1:9000`. */
  endpoint: string;
  /** Region; RustFS mengabaikan isinya tapi wajib ada di tanda tangan. */
  region?: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Bucket bawaan — dipakai bila metode tidak menyebut bucket lain. */
  bucket: string;
  /** Token sesi sementara (opsional). */
  sessionToken?: string;
  /** Batas waktu satu permintaan (ms). */
  timeoutMs?: number;
}

/** Metadata satu objek. */
export interface ObjekInfo {
  size: number;
  contentType: string | null;
  etag: string | null;
  lastModified: string | null;
}

/** Error dari server S3, membawa kode XML AWS. */
export class S3Error extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null,
    readonly body: string,
  ) {
    super(message);
    this.name = 'S3Error';
  }
}

/** Encode satu segmen key (garis miring tetap sebagai pemisah path). */
function encodeKey(key: string): string {
  return key
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

/** SHA-256 heksadesimal. */
function sha256Hex(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

/** HMAC-SHA256 biner. */
function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}

/** Format tanggal ISO8601 dasar: `20261222T031500Z`. */
function amzDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Format tanggal pendek: `20261222`. */
function shortDate(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}

/**
 * Susun header bertanda tangan SigV4 untuk satu permintaan.
 *
 * @returns Header lengkap siap dikirim (termasuk `Authorization`).
 */
export function tandaTangani(opts: {
  method: string;
  /** Path mentah yang sudah di-encode (`/bucket/key`). */
  path: string;
  /** Query string mentah tanpa `?`, sudah diurutkan & di-encode. */
  query?: string;
  headers: Record<string, string>;
  payloadHash: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  now?: Date;
}): Record<string, string> {
  const now = opts.now ?? new Date();
  const stamp = amzDate(now);
  const hari = shortDate(now);

  const headers: Record<string, string> = {
    ...opts.headers,
    'x-amz-date': stamp,
    'x-amz-content-sha256': opts.payloadHash,
  };
  if (opts.sessionToken) headers['x-amz-security-token'] = opts.sessionToken;

  // Header bertanda tangan = SEMUA header yang dikirim, TERMASUK `host`
  // (SigV4 mewajibkannya ikut ditandatangani). Kunci di-lowercase dan
  // diurutkan supaya bentuk kanonik; nilai dicari case-insensitive.
  const nilai = (nama: string): string => {
    const kunci = Object.keys(headers).find((k) => k.toLowerCase() === nama);
    return kunci ? String(headers[kunci]) : '';
  };
  const ditandatangani = Object.keys(headers)
    .map((k) => k.toLowerCase())
    .sort();

  const canonicalHeaders = ditandatangani
    .map((k) => `${k}:${nilai(k).trim().replace(/\s+/g, ' ')}\n`)
    .join('');
  const signedHeaders = ditandatangani.join(';');

  const canonicalRequest = [
    opts.method,
    opts.path,
    opts.query ?? '',
    canonicalHeaders,
    signedHeaders,
    opts.payloadHash,
  ].join('\n');

  const scope = `${hari}/${opts.region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', stamp, scope, sha256Hex(canonicalRequest)].join('\n');

  // Rantai kunci: AWS4+secret → tanggal → region → service → aws4_request
  const kTanggal = hmac(`AWS4${opts.secretAccessKey}`, hari);
  const kRegion = hmac(kTanggal, opts.region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  return {
    ...headers,
    Authorization:
      `AWS4-HMAC-SHA256 Credential=${opts.accessKeyId}/${scope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/** Ambil `<Code>`/`<Message>` dari badan XML error S3. */
function bacaErrorXml(body: string): { code: string | null; message: string | null } {
  const code = /<Code>([^<]*)<\/Code>/.exec(body)?.[1] ?? null;
  const message = /<Message>([^<]*)<\/Message>/.exec(body)?.[1] ?? null;
  return { code, message };
}

/**
 * Buka entitas XML pada nilai tag.
 *
 * Tanpa ini, nama berkas yang mengandung `&` kembali sebagai `&amp;`
 * (dan `'` sebagai `&apos;`), sehingga key tidak cocok dengan path lokal
 * maupun kolom `file_path` di database.
 */
function bukaEntitas(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, kode) => String.fromCodePoint(Number(kode)))
    .replace(/&amp;/g, '&');
}

/** Nilai tag XML pertama pada badan respons. */
function tag(body: string, nama: string): string | null {
  const m = new RegExp(`<${nama}>([\\s\\S]*?)</${nama}>`).exec(body);
  return m ? bukaEntitas(m[1]) : null;
}

/** Klien S3 path-style. */
export class S3Client {
  private readonly endpoint: string;
  private readonly region: string;
  private readonly timeoutMs: number;

  constructor(private readonly opts: S3ClientOptions) {
    this.endpoint = opts.endpoint.replace(/\/+$/, '');
    this.region = opts.region ?? 'us-east-1';
    this.timeoutMs = opts.timeoutMs ?? 30_000;
  }

  /** Path mentah untuk sebuah key di bucket tertentu. */
  private path(key = '', bucket?: string): string {
    const b = encodeURIComponent(bucket ?? this.opts.bucket);
    return key ? `/${b}/${encodeKey(key)}` : `/${b}`;
  }

  /**
   * Kirim satu permintaan bertanda tangan, dengan 3 percobaan untuk
   * 5xx dan gangguan jaringan.
   */
  private async kirim(
    method: string,
    path: string,
    init: { body?: Buffer; contentType?: string; query?: string; headers?: Record<string, string> } = {},
  ): Promise<Response> {
    const payloadHash = sha256Hex(init.body ?? '');
    const url = `${this.endpoint}${path}${init.query ? `?${init.query}` : ''}`;
    const host = new URL(this.endpoint).host;

    let terakhir: unknown;
    for (let percobaan = 1; percobaan <= 3; percobaan += 1) {
      const headers = tandaTangani({
        method,
        path,
        query: init.query,
        headers: {
          host,
          ...(init.contentType ? { 'content-type': init.contentType } : {}),
          ...(init.headers ?? {}),
        },
        payloadHash,
        region: this.region,
        accessKeyId: this.opts.accessKeyId,
        secretAccessKey: this.opts.secretAccessKey,
        sessionToken: this.opts.sessionToken,
      });

      try {
        const res = await fetch(url, {
          method,
          headers,
          body: init.body ? new Uint8Array(init.body) : undefined,
          signal: AbortSignal.timeout(this.timeoutMs),
        });

        if (res.status >= 500 && percobaan < 3) {
          terakhir = new Error(`Server S3 membalas ${res.status}.`);
          await new Promise((r) => setTimeout(r, 150 * percobaan));
          continue;
        }
        return res;
      } catch (e) {
        terakhir = e;
        if (percobaan < 3) {
          await new Promise((r) => setTimeout(r, 150 * percobaan));
          continue;
        }
      }
    }
    throw new Error(
      `Gagal menghubungi penyimpanan objek di ${this.endpoint}: ${
        terakhir instanceof Error ? terakhir.message : String(terakhir)
      }`,
    );
  }

  /** Lempar `S3Error` bila respons bukan 2xx. */
  private async pastikanOk(res: Response, aksi: string): Promise<void> {
    if (res.ok) return;
    const body = await res.text().catch(() => '');
    const { code, message } = bacaErrorXml(body);
    throw new S3Error(
      `${aksi} gagal (HTTP ${res.status})${code ? ` [${code}]` : ''}: ${message ?? body.slice(0, 200)}`,
      res.status,
      code,
      body,
    );
  }

  /** Daftar seluruh bucket yang terlihat oleh kredensial ini. */
  async listBuckets(): Promise<string[]> {
    const res = await this.kirim('GET', this.path('', ''));
    await this.pastikanOk(res, 'Daftar bucket');
    const xml = await res.text();
    const hasil: string[] = [];
    for (const m of xml.matchAll(/<Bucket>([\s\S]*?)<\/Bucket>/g)) {
      const nama = tag(m[1], 'Name');
      if (nama) hasil.push(nama);
    }
    return hasil;
  }

  /** Apakah bucket ada. */
  async bucketExists(bucket = this.opts.bucket): Promise<boolean> {
    const res = await this.kirim('HEAD', this.path('', bucket));
    if (res.status === 404) return false;
    await this.pastikanOk(res, 'Pemeriksaan bucket');
    return true;
  }

  /** Buat bucket bila belum ada. */
  async createBucket(bucket = this.opts.bucket): Promise<void> {
    if (await this.bucketExists(bucket)) return;
    const res = await this.kirim('PUT', this.path('', bucket));
    // 409 = sudah dibuat proses lain; bukan kegagalan.
    if (res.status === 409) return;
    await this.pastikanOk(res, 'Pembuatan bucket');
  }

  /** Unggah satu objek. */
  async putObject(key: string, body: Buffer, contentType?: string): Promise<void> {
    const res = await this.kirim('PUT', this.path(key), {
      body,
      contentType: contentType ?? 'application/octet-stream',
    });
    await this.pastikanOk(res, 'Unggah objek');
  }

  /** Ambil isi objek. */
  async getObject(key: string): Promise<Buffer> {
    const res = await this.kirim('GET', this.path(key));
    await this.pastikanOk(res, 'Pengambilan objek');
    return Buffer.from(await res.arrayBuffer());
  }

  /**
   * Info objek, atau `null` bila tidak ada.
   *
   * `Content-Length` pada respons HEAD TIDAK selalu bisa dipercaya: proxy
   * (Cloudflare di depan RustFS) membuangnya, sehingga ukuran terbaca 0
   * untuk objek yang sebenarnya berisi. Karena itu bila ukuran tak
   * terbaca, ukuran diambil ulang lewat `GET` berjangkauan 1 byte dan
   * dibaca dari header `Content-Range` (`bytes 0-0/1234`).
   */
  async headObject(key: string): Promise<ObjekInfo | null> {
    const res = await this.kirim('HEAD', this.path(key));
    if (res.status === 404) return null;
    await this.pastikanOk(res, 'Pemeriksaan objek');

    const etag = res.headers.get('etag');
    const contentType = res.headers.get('content-type');
    const lastModified = res.headers.get('last-modified');
    const panjang = res.headers.get('content-length');

    // Ukuran tepercaya? Pakai HEAD (murah, satu permintaan).
    if (panjang !== null) {
      return { size: Number(panjang), contentType, etag, lastModified };
    }

    // Tidak ada → tanyakan lewat GET berjangkauan.
    const ranged = await this.kirim('GET', this.path(key), {
      headers: { range: 'bytes=0-0' },
    });
    if (ranged.status === 404) return null;
    if (!ranged.ok && ranged.status !== 206) {
      // Server menolak Range (mis. 200 penuh) — tetap coba baca Content-Range.
      await this.pastikanOk(ranged, 'Pemeriksaan ukuran objek');
    }
    // Buang badan agar koneksi tidak menggantung.
    await ranged.arrayBuffer().catch(() => undefined);

    const total = /bytes\s+\d+-\d+\/(\d+)/i.exec(ranged.headers.get('content-range') ?? '');
    const size = total ? Number(total[1]) : Number(ranged.headers.get('content-length') ?? 0);

    return {
      size,
      contentType: contentType ?? ranged.headers.get('content-type'),
      etag: etag ?? ranged.headers.get('etag'),
      lastModified: lastModified ?? ranged.headers.get('last-modified'),
    };
  }

  /** Hapus objek; objek yang sudah tidak ada bukan error. */
  async deleteObject(key: string): Promise<void> {
    const res = await this.kirim('DELETE', this.path(key));
    if (res.status === 404) return;
    await this.pastikanOk(res, 'Penghapusan objek');
  }

  /** Daftar key pada sebuah prefix. */
  async listObjects(prefix = '', bucket = this.opts.bucket): Promise<string[]> {
    const hasil: string[] = [];
    let token: string | null = null;

    do {
      const query = [
        'list-type=2',
        prefix ? `prefix=${encodeURIComponent(prefix)}` : '',
        token ? `continuation-token=${encodeURIComponent(token)}` : '',
      ]
        .filter(Boolean)
        .sort()
        .join('&');

      const res = await this.kirim('GET', this.path('', bucket), { query });
      await this.pastikanOk(res, 'Daftar objek');
      const xml = await res.text();

      for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
        const key = tag(m[1], 'Key');
        if (key) hasil.push(key);
      }

      token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? tag(xml, 'NextContinuationToken') : null;
    } while (token);

    return hasil;
  }
}

/** Bangun klien dari variabel lingkungan; `null` bila belum dikonfigurasi. */
export function s3DariEnv(env: NodeJS.ProcessEnv = process.env): S3Client | null {
  const { RUSTFS_ENDPOINT, RUSTFS_ACCESS_KEY, RUSTFS_SECRET_KEY } = env;
  if (!RUSTFS_ENDPOINT || !RUSTFS_ACCESS_KEY || !RUSTFS_SECRET_KEY) return null;

  return new S3Client({
    endpoint: RUSTFS_ENDPOINT,
    region: env.RUSTFS_REGION ?? 'us-east-1',
    accessKeyId: RUSTFS_ACCESS_KEY,
    secretAccessKey: RUSTFS_SECRET_KEY,
    bucket: env.RUSTFS_BUCKET ?? 'pssp-dokumen',
  });
}
