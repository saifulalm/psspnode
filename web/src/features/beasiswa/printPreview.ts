/**
 * Pembuka print preview beasiswa.
 *
 * Endpoint print memakai POST (paritas legacy: aksi "cetak" dikirim sebagai
 * POST form) dan mengembalikan HTML, bukan PDF. Karena itu response diambil
 * lewat fetch, lalu dibuka sebagai blob di tab baru.
 */

/**
 * Minta print preview dan buka di tab baru.
 *
 * @param id Id baris beasiswa.
 */
export async function bukaPrintPreview(id: number): Promise<void> {
  const response = await fetch(`/api/beasiswa/${id}/print`, {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'text/html' },
  });

  if (!response.ok) {
    throw new Error('Gagal membuka print preview');
  }

  const html = await response.text();
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const tab = window.open(url, '_blank', 'noopener,noreferrer');
  if (!tab) {
    // Popup diblokir browser — buka manual lewat tab baru.
    window.open(url, '_blank');
  }

  // Beri waktu tab baru memuat dokumen sebelum blob dicabut.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
