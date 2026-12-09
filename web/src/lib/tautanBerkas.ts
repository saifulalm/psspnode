/**
 * Tautan berkas unggahan legacy.
 *
 * Nilai di database bisa berupa:
 * - nama saja (`invoice.pdf`),
 * - path legacy (`uploads/files/invoice.pdf`),
 * - URL absolut (`https://pssp.dev/uploads/files/invoice.pdf`).
 *
 * Server baru hanya menyajikan `GET /api/uploads/<nama>` (nama saja, tanpa
 * subfolder). Semua bentuk di atas karena itu dinormalkan ke endpoint itu;
 * URL absolut yang bukan berkas uploads (mis. situs kampus) dibiarkan apa
 * adanya.
 */

function dekode(nilai: string): string {
  try {
    return decodeURIComponent(nilai);
  } catch {
    return nilai;
  }
}

/** Nama berkas dari path/URL (tanpa query/hash), sudah di-decode. */
export function namaBerkas(nilai: string | null | undefined): string | null {
  const url = nilai?.trim();
  if (!url) return null;
  const bersih = url.replace(/\\+/g, '/').split(/[?#]/)[0];
  const nama = bersih.split('/').filter(Boolean).pop();
  return nama ? dekode(nama) : null;
}

/**
 * Href yang aman untuk sebuah berkas unggahan.
 *
 * @param nilai Nilai mentah dari database.
 * @returns URL lokal `/api/uploads/...`, URL absolut non-uploads, atau null.
 */
export function tautanBerkas(nilai: string | null | undefined): string | null {
  const url = nilai?.trim();
  if (!url) return null;

  if (/^(javascript|data|vbscript):/i.test(url)) return null;

  if (/^https?:\/\//i.test(url)) {
    try {
      const parsed = new URL(url);
      // URL lama ke folder uploads: pakai salinan lokal yang disajikan server.
      if (/\/uploads\//i.test(parsed.pathname)) {
        const nama = namaBerkas(parsed.pathname);
        return nama ? `/api/uploads/${encodeURIComponent(nama)}` : null;
      }
      return parsed.href;
    } catch {
      return null;
    }
  }

  const nama = namaBerkas(url);
  return nama ? `/api/uploads/${encodeURIComponent(nama)}` : null;
}
