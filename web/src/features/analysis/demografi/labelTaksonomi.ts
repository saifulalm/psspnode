/**
 * Terjemahan label taksonomi dashboard demografi (R25).
 *
 * Kategori keberlanjutan & kategori IPK adalah TAKSONOMI KITA sendiri —
 * bukan data mentah dari database. Labelserver tetap sending dalam Bahasa
 * Indonesia ("Wisuda/Lulus", "Aktif Studi", "Sangat Memuaskan").
 *
 * Kalau label itu ditampilkan apa adanya, maka di mode English user
 * Ini memetakan label taksonomi → kunci i18n, sehingga semua tempat
 * (UI, PDF, CSV) memakai satu terjemahan yang sama.
 *
 * Modul ini PURE — tanpa React, tanpa jaringan.
 */
import type { KunciTerjemah } from '../../../i18n/kamus';

/** Fungsi terjemahan (sama dengan yang dihasilkan `useI18n`). */
export type Terjemah = (
  kunci: KunciTerjemah,
  vars?: Record<string, string | number>,
) => string;

/**
 * Peta label taksonomi → kunci terjemahan.
 *
 * Kunci label adalah nilai server apa adanya (huruf kapital persis).
 * Label yang tak ada di peta ini diteruskan apa adanya — lebih baik tampil
 * mentah daripada hilang.
 */
const KUNCI_LABEL: Record<string, KunciTerjemah> = {
  // Kategori keberlanjutan
  'Cuti/Penangguhan': 'demografi.kategori.cuti',
  'Perpanjangan/Evaluasi': 'demografi.kategori.perpanjangan',
  'Wisuda/Lulus': 'demografi.kategori.wisuda',
  'Aktif Studi': 'demografi.kategori.aktif',
  'Belum Terdata': 'demografi.kategori.belum',
  // Kategori IPK
  'Sangat Memuaskan': 'demografi.ipkKategori.sangat',
  'Memuaskan': 'demografi.ipkKategori.memuaskan',
  'Cukup': 'demografi.ipkKategori.cukup',
  'Perlu Perhatian': 'demografi.ipkKategori.perlu',
};

/**
 * Terjemahkan satu label taksonomi.
 *
 * @param label Label dari server (mis. "Wisuda/Lulus").
 * @param t     Fungsi terjemahan.
 */
export function terjemahLabel(label: string, t: Terjemah): string {
  const kunci = KUNCI_LABEL[label];
  return kunci ? t(kunci) : label;
}

/**
 * Terjemahkan label pada daftar sebaran (tanpa mengubah angka).
 *
 * @param daftar Baris sebaran dengan field `label`.
 * @param t     Fungsi terjemahan.
 */
export function terjemahSebaran<T extends { label: string }>(
  daftar: T[],
  t: Terjemah,
): Array<Omit<T, 'label'> & { label: string }> {
  return daftar.map((item) => ({ ...item, label: terjemahLabel(item.label, t) }));
}
