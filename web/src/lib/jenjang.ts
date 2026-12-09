/** Label jenjang studi yang ringkas dan konsisten di seluruh layar. */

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
