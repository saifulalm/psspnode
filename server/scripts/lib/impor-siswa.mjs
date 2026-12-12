/**
 * Perencanaan impor identitas siswa dari tab `dataset_siswa`.
 *
 * Fungsi di sini murni (tanpa database) supaya bisa diuji dan dipakai ulang:
 * membaca baris CSV, memetakan kolom lewat PETA_SISWA, lalu menghasilkan patch
 * per siswa. Aturan pengisian: hanya kolom yang masih kosong di database.
 */
import { parseTanggal } from './csv.mjs';
import { PETA_SISWA, petaIndeks } from './peta-kolom.mjs';

const rapi = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

export function teksNilai(nilai) {
  const s = rapi(nilai);
  return s ? s : null;
}

export function teleponNilai(nilai) {
  const s = rapi(nilai).replace(/^'+/, '');
  if (!s) return null;
  if (!/^\+?[0-9][0-9\s()-]{5,}$/.test(s)) return null;
  return s;
}

export function emailNilai(nilai) {
  const s = rapi(nilai).toLowerCase();
  if (!s) return null;
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s) ? s : null;
}

export function jkelaminNilai(nilai) {
  const s = rapi(nilai).toLowerCase();
  if (s === 'pria' || s === 'laki-laki' || s === 'laki laki') return 'Pria';
  if (s === 'wanita' || s === 'perempuan') return 'Wanita';
  return null;
}

export function kabkotaNilai(nilai) {
  const s = rapi(nilai);
  if (!s) return null;
  return s;
}

export function alamatNilai(nilai) {
  const s = rapi(nilai);
  if (!s) return null;
  return s;
}

const PENGURAI = {
  tanggal: parseTanggal,
  email: emailNilai,
  telepon: teleponNilai,
  jkelamin: jkelaminNilai,
  kabkota: kabkotaNilai,
  alamat: alamatNilai,
};

/**
 * Susun rencana impor dari header + baris CSV.
 *
 * Mengembalikan `rencana` (satu entri per baris berisi kunci pencocokan dan
 * patch) serta `statistik` per kolom: terisi, kosong di sheet, dan tidak valid.
 */
export function rencanakanSiswa(header, baris) {
  const { indeks, hilang } = petaIndeks(header, PETA_SISWA);
  const lapangan = PETA_SISWA.filter((e) => e.field);
  const statistik = new Map(lapangan.map((e) => [e.field, { terisi: 0, kosong: 0, tidakValid: 0 }]));

  const rencana = [];
  for (const [no, r] of baris.entries()) {
    const ambil = (kunci) => (indeks[kunci] === undefined ? '' : rapi(r[indeks[kunci]]));
    const kunciId = ambil('kunciId');
    const nik = ambil('nik');
    const nama = ambil('nama');
    if (!kunciId && !nik && !nama) continue;

    const patch = {};
    for (const e of lapangan) {
      const mentah = ambil(e.kunci);
      const stats = statistik.get(e.field);
      if (!mentah) {
        stats.kosong += 1;
        continue;
      }
      const hasil = e.parse ? PENGURAI[e.parse]?.(mentah) ?? null : teksNilai(mentah);
      if (hasil === null || hasil === undefined) {
        stats.tidakValid += 1;
        continue;
      }
      patch[e.field] = hasil;
      stats.terisi += 1;
    }

    rencana.push({ baris: no + 1, kunciId, nik, nama, patch });
  }

  return { rencana, statistik, kolomHilang: hilang };
}

/** Saring patch: hanya field yang belum berisi di database (kecuali `timpa`). */
export function patchUntuk(sekarang, patch, timpa = false) {
  const hasil = {};
  for (const [k, v] of Object.entries(patch)) {
    const lama = sekarang?.[k];
    const kosong = lama === null || lama === undefined || String(lama).trim() === '';
    if (timpa || kosong) hasil[k] = v;
  }
  return hasil;
}
