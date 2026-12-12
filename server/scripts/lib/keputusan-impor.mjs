/**
 * Berkas keputusan pemilik data untuk jalur impor.
 *
 * Isi berkas (JSON):
 * ```json
 * {
 *   "sumberSha256": "e2d77b18...",
 *   "disetujuiOleh": "Nama pemilik data",
 *   "disetujuiPada": "2026-12-12",
 *   "disetujui": [{ "baris": 219, "alasan": "NIK dan nama sudah diverifikasi" }]
 * }
 * ```
 *
 * Aturan penting:
 * - Keputusan terikat pada SHA-256 sumber. Bila sumber berubah, keputusan lama
 *   tidak lagi berlaku dan importer menolak jalan.
 * - Hanya nomor baris dan alasan yang dicatat. Identitas mentah peserta tidak
 *   masuk berkas ini.
 * - Berkas ini tidak masuk Git.
 */
import { readFile } from 'node:fs/promises';

/** Path default berkas keputusan. */
export const PATH_DEFAULT = 'data/keputusan-impor.json';

/**
 * Baca dan validasi berkas keputusan.
 *
 * @param {string} path path berkas
 * @param {string} shaSekarang SHA-256 sumber yang sedang diimpor
 * @returns {Promise<{disetujui: Map<number,string>, meta: object}>}
 */
export async function bacaKeputusan(path, shaSekarang) {
  const isi = await readFile(path, 'utf8');
  const data = JSON.parse(isi);

  if (!data.sumberSha256) throw new Error('berkas keputusan tidak punya sumberSha256');
  if (data.sumberSha256 !== shaSekarang) {
    throw new Error(
      `berkas keputusan tidak berlaku untuk sumber ini: berkas berpasangan dengan ${data.sumberSha256}, ` +
        `sumber sekarang ${shaSekarang}. Keputusan pemilik harus diulang pada versi sumber ini.`,
    );
  }
  if (!Array.isArray(data.disetujui)) throw new Error('berkas keputusan tidak punya daftar disetujui');

  const disetujui = new Map();
  for (const item of data.disetujui) {
    const baris = Number(item.baris);
    if (!Number.isInteger(baris) || baris < 1) {
      throw new Error(`nomor baris tidak sah di berkas keputusan: ${item.baris}`);
    }
    if (disetujui.has(baris)) {
      throw new Error(`nomor baris ${baris} dipakai lebih dari sekali di berkas keputusan`);
    }
    disetujui.set(baris, String(item.alasan ?? ''));
  }

  return { disetujui, meta: { disetujuiOleh: data.disetujuiOleh ?? null, disetujuiPada: data.disetujuiPada ?? null } };
}

/**
 * Tentukan baris yang boleh ditulis.
 *
 * Baris `ditahan` hanya boleh ditulis bila pemilik menandainya di berkas
 * keputusan. Baris `dilewati` tidak pernah ditulis.
 */
export function bolehTulis(rencana, disetujui) {
  const lolos = [];
  const ditolak = [];
  for (const item of rencana) {
    if (item.aksi === 'diproses') {
      lolos.push(item);
      continue;
    }
    if (item.aksi === 'dilewati') {
      continue;
    }
    if (disetujui.has(item.baris)) {
      lolos.push({ ...item, aksi: 'diproses', alasan: null, disetujui: true, alasanPersetujuan: disetujui.get(item.baris) });
    } else {
      ditolak.push(item);
    }
  }
  return { lolos, ditolak };
}
