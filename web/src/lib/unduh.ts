/** Unduh isi berbentuk Blob lalu lepaskan URL objeknya. */
export function unduhBerkas(nama: string, isi: BlobPart[], mime: string): void {
  const alamat = URL.createObjectURL(new Blob(isi, { type: mime }));
  const tautan = document.createElement('a');
  tautan.href = alamat;
  tautan.download = nama;
  document.body.appendChild(tautan);
  tautan.click();
  document.body.removeChild(tautan);
  window.setTimeout(() => URL.revokeObjectURL(alamat), 0);
}

function selCsv(isi: string): string {
  return `"${isi.replace(/"/g, '""')}"`;
}

/** Unduh CSV (UTF-8 + BOM agar Excel membaca aksen dan koma dengan benar). */
export function unduhCsv(nama: string, kepala: string[], baris: string[][]): void {
  const teks = [kepala, ...baris]
    .map((kolom) => kolom.map((isi) => selCsv(String(isi ?? ''))).join(','))
    .join('\r\n');
  unduhBerkas(nama, ['\ufeff', teks], 'text/csv;charset=utf-8');
}

/** Unduh berkas PDF dari byte yang sudah dibangun. */
export function unduhPdf(nama: string, byte: Uint8Array): void {
  unduhBerkas(nama, [byte as unknown as BlobPart], 'application/pdf');
}
