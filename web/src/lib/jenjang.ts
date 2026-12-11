/** Label jenjang studi yang ringkas dan konsisten di seluruh layar. */

/**
 * Kelompok jenjang dikenali dari awal teksnya. Urutan pola menentukan
 * pemenang saat satu nilai cocok dengan beberapa pola ("S2/PPDS" -> S2).
 */
const POLA_KELOMPOK: { pola: RegExp; kode: string }[] = [
  { pola: /^S3\b/, kode: 'S3' },
  { pola: /^S2\b/, kode: 'S2' },
  { pola: /^S1\b/, kode: 'S1' },
  { pola: /^D4\b/, kode: 'D4' },
  { pola: /^D3\b/, kode: 'D3' },
  { pola: /^Profesi/i, kode: 'Profesi' },
  { pola: /^Lisensi/i, kode: 'Lisensi' },
  { pola: /^Associate/i, kode: 'Associate Degree' },
];

/**
 * Kode kelompok sebuah jenjang ("S1", "S2", "D3", …).
 *
 * Dataset PSSP menulis jenjang dengan banyak bentuk ("S1", "Associate
 * Degree", "S2/PPDS", "D4 Profesi Ners"). Kode ini dipakai untuk
 * mengelompokkan transaksi/dokumen per jenjang tanpa kehilangan bentuk
 * aslinya.
 */
export function kodeJenjang(jenjang?: string | null): string | null {
  if (!jenjang) return null;
  return POLA_KELOMPOK.find((k) => k.pola.test(jenjang))?.kode ?? null;
}

/** Urutan tampil jenjang: S1, S2, S3, D3, D4, … (S1 paling awal). */
export function peringkatJenjang(jenjang?: string | null): number {
  const kode = kodeJenjang(jenjang);
  const urutan = ['S1', 'S2', 'S3', 'D3', 'D4', 'Profesi', 'Associate Degree', 'Lisensi'];
  const posisi = kode ? urutan.indexOf(kode) : -1;
  return posisi === -1 ? urutan.length : posisi;
}

/** Nama gelar singkat per jenjang (bahasa Inggris, tanpa kata "Degree"). */
const GELAR_RINGKAS: Record<string, string> = {
  S1: "Bachelor's",
  S2: "Master's",
  S3: 'Doctoral',
  D3: 'Diploma',
  D4: 'Applied Bachelor',
  Profesi: 'Professional',
  'Associate Degree': 'Associate',
  'S2/PPDS': 'Specialist',
  Lisensi: 'License',
  'D4 Profesi Ners': 'Applied Bachelor',
  'S1 + Profesi Apoteker': 'Professional',
};

function cariGelar(jenjang: string): string | null {
  const kunci = Object.keys(GELAR_RINGKAS).find(
    (k) => jenjang.toLowerCase() === k.toLowerCase() || jenjang.toLowerCase().startsWith(`${k.toLowerCase()} `),
  );
  return kunci ? GELAR_RINGKAS[kunci] : null;
}

/**
 * Gelar singkat untuk sebuah jenjang, mis. "S1" -> "Bachelor's".
 * Bila jenjang tidak dikenal, pakai `degree_en` tanpa kata "Degree".
 */
export function gelarRingkas(jenjang?: string | null, degreeEn?: string | null): string | null {
  if (!jenjang) return null;
  const dariPeta = cariGelar(jenjang);
  if (dariPeta) return dariPeta;
  const dariDegree = degreeEn?.replace(/\s*Degree$/i, '').trim();
  return dariDegree || null;
}

/** Label gabungan, mis. "S1 · Bachelor's". */
export function labelJenjang(jenjang?: string | null, degreeEn?: string | null): string | null {
  if (!jenjang) return null;
  const gelar = gelarRingkas(jenjang, degreeEn);
  return gelar ? `${jenjang} · ${gelar}` : jenjang;
}
