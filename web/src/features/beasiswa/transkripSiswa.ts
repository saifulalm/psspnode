/**
 * Pengumpul berkas transkrip peserta dari SEMUA tabel yang menyimpannya.
 *
 * Transkrip di sistem ini tersebar di tiga tempat dan tidak ada satu pun yang
 * lengkap:
 * - `beasiswa.final_transcript` — transkrip final per jenjang,
 * - `dokumen_upload` bertipe TRANSCRIPT — berkas transkrip per semester
 *   beserta IP/IPK dan status verifikasi,
 * - `pembayaran.transcript_link` — tautan transkrip per semester.
 *
 * Sebelumnya tiap tabel ditampilkan di tab yang berbeda, sehingga pengguna
 * melihat "transkrip" yang tidak sesuai dengan yang dia cari: ada semester
 * yang transkripnya hanya tercatat di `pembayaran`, ada yang hanya di
 * `dokumen_upload`. Fungsi ini menyatukannya menjadi satu daftar berurutan
 * per jenjang + tahun + semester, dengan penanda dari tabel mana asalnya.
 *
 * Tidak ada nilai rekaan: berkas yang tidak punya tautan tetap ditampilkan
 * sebagai baris tanpa tautan supaya lubangnya terlihat.
 */

import { namaBerkas } from '../../lib/tautanBerkas';
import { kodeJenjang, peringkatJenjang } from '../../lib/jenjang';
import { tahunAkademik } from './riwayatJenjang';

/** Satu berkas transkrip hasil gabungan. */
export interface BerkasTranskrip {
  /** Kunci unik untuk React & dedupe. */
  kunci: string;
  /** Jenjang studi berkas ini (S1, S2, …); null bila tidak tercatat. */
  jenjang: string | null;
  /** Tahun akademik (angka) bila terbaca. */
  tahun: number | null;
  /** Semester apa adanya dari database. */
  semester: string | null;
  /** Nama berkas yang ditampilkan. */
  nama: string | null;
  /** Nilai mentah tautan (dipakai `tautanBerkas`). */
  tautan: string | null;
  /** Ketersediaan berkas di server; `undefined` = belum diperiksa. */
  tersedia?: boolean;
  /** IP semester ini bila ada. */
  ip: number | null;
  /** IPK yang tercatat pada berkas ini bila ada. */
  ipk: number | null;
  /** Status verifikasi berkas (mis. "Diterima"). */
  status: string | null;
  /** Asal data — supaya pengguna tahu dari tabel mana baris ini datang. */
  sumber: 'berkas terunggah' | 'data pembayaran' | 'data dokumen' | 'data beasiswa';
  /** Transkrip final (bukan per semester) — ditandai terpisah di UI. */
  final: boolean;
}

/** Baris `dokumen_upload` yang dipakai pengumpul. */
export interface UnggahanTranskrip {
  id: number;
  tipe: string;
  jenjang: string | null;
  tahun_akademik: number | null;
  semester: string | null;
  nama_berkas: string;
  nama_asli: string | null;
  status: string | null;
  ip: number | null;
  ipk: number | null;
}

/** Baris `pembayaran` yang dipakai pengumpul. */
export interface PembayaranTranskrip {
  id: number;
  jenjang: string | null;
  tahun_akademik: number | string | null;
  semester: string | null;
  transcript_link: string | null;
  berkas?: { transcript: boolean } | null;
}

/** Baris `dokumen` yang dipakai pengumpul (link transkrip per jenjang). */
export interface DokumenTranskrip {
  id: number;
  jenjang: string | null;
  tahun_akademik: number | string | null;
  transkrip: string | null;
  link_transkrip: string | null;
  status_transkrip: string | null;
  tanggal_transkrip: string | null;
}

/** Baris `beasiswa` yang dipakai pengumpul (transkrip final per jenjang). */
export interface BeasiswaTranskrip {
  id: number;
  jenjang_pendidikan: string | null;
  final_transcript: string | null | undefined;
}

/** Apakah tipe unggahan ini sebuah transkrip? */
export function tipeTranskrip(tipe: string | null | undefined): boolean {
  return /transcript|transkrip/i.test(String(tipe ?? ''));
}

/**
 * Kunci dedupe: satu berkas transkrip yang sama boleh muncul di beberapa
 * tabel, dan kita tidak ingin menampilkannya dua kali.
 *
 * Kunci memakai NAMA BERKAS — bukan periode. Penyimpanan lama sering
 * mencatat berkas yang sama untuk periode berbeda (mis. unggahan 2025
 * dan pembayaran 2024 menunjuk PDF yang identik). Kalau kunci ikut
 * periode, berkas itu tampil dua kali dan daftar terlihat "tidak sesuai".
 *
 * Baris tanpa berkas (semester tercatat, tautan kosong) tetap perlu
 * dihitung sendiri, jadi kuncinya memakai periode.
 *
 * @param jenjang Jenjang baris.
 * @param tahun Tahun akademik.
 * @param semester Semester.
 * @param nama Nama berkas (boleh null untuk baris tanpa berkas).
 */
function kunciBaris(
  jenjang: string | null,
  tahun: number | null,
  semester: string | null,
  nama: string | null,
): string {
  if (nama) return `berkas|${nama.toLowerCase()}`;

  return [
    'baris',
    kodeJenjang(jenjang) ?? jenjang ?? '-',
    tahun ?? '-',
    String(semester ?? '-').toLowerCase(),
  ].join('|');
}

/**
 * Urutkan berkas transkrip: jenjang termuda dulu, lalu tahun menurun,
 * lalu semester, lalu transkrip final di akhir.
 *
 * @param a Berkas pertama.
 * @param b Berkas kedua.
 */
export function urutBerkasTranskrip(a: BerkasTranskrip, b: BerkasTranskrip): number {
  const jenjang = peringkatJenjang(a.jenjang) - peringkatJenjang(b.jenjang);
  if (jenjang !== 0) return jenjang;

  const tahun = (b.tahun ?? 0) - (a.tahun ?? 0);
  if (tahun !== 0) return tahun;

  const semester = String(a.semester ?? '').localeCompare(String(b.semester ?? ''), 'id');
  if (semester !== 0) return semester;

  return Number(a.final) - Number(b.final);
}

/**
 * Gabungkan seluruh sumber transkrip menjadi satu daftar tanpa duplikat.
 *
 * Prioritas saat nama berkas sama: berkas terunggah (punya IP/IPK & status
 * verifikasi) menang atas tautan pembayaran, yang menang atas tautan
 * beasiswa. Baris tetap muncul walau tautannya kosong bila tabel asalnya
 * memang mencatat sebuah transkrip (mis. `pembayaran` dengan semester
 * tetapi `Transcript_Link` null) — supaya kekosongan itu terlihat.
 *
 * @param unggahan Berkas terunggah peserta.
 * @param pembayaran Transaksi pembayaran peserta.
 * @param beasiswa Baris beasiswa peserta (transkrip final per jenjang).
 */
export function kumpulkanTranskrip(
  unggahan: UnggahanTranskrip[],
  pembayaran: PembayaranTranskrip[],
  beasiswa: BeasiswaTranskrip[],
  dokumen: DokumenTranskrip[] = [],
): BerkasTranskrip[] {
  const peta = new Map<string, BerkasTranskrip>();

  /** Tambah baris bila kuncinya belum ada (yang pertama menang). */
  function tambah(baris: BerkasTranskrip) {
    if (!peta.has(baris.kunci)) peta.set(baris.kunci, baris);
  }

  // 1. Berkas yang benar-benar diunggah lewat aplikasi.
  for (const item of unggahan) {
    if (!tipeTranskrip(item.tipe)) continue;
    const nama = namaBerkas(item.nama_asli ?? item.nama_berkas);
    tambah({
      // Kunci SAMA dengan sumber lain (berkas terunggah vs pembayaran)
      // supaya berkas yang sama tak tampil dua kali. Nama berkas dipakai,
      // bukan id baris — karena id berbeda antar tabel.
      kunci: kunciBaris(item.jenjang, item.tahun_akademik, item.semester, nama),
      jenjang: item.jenjang,
      tahun: item.tahun_akademik,
      semester: item.semester,
      nama,
      tautan: item.nama_berkas,
      ip: item.ip,
      ipk: item.ipk,
      status: item.status,
      sumber: 'berkas terunggah',
      final: false,
    });
  }

  // 2. Tautan transkrip pada data pembayaran.
  for (const item of pembayaran) {
    const tahun = tahunAkademik(item.tahun_akademik);
    const nama = namaBerkas(item.transcript_link);
    // Baris tanpa tautan DAN tanpa tahun/semester tidak membawa informasi —
    // lewati supaya daftar tidak penuh baris kosong.
    if (!nama && !tahun && !item.semester) continue;

    tambah({
      kunci: kunciBaris(item.jenjang, tahun, item.semester, nama),
      jenjang: item.jenjang,
      tahun,
      semester: item.semester,
      nama,
      tautan: item.transcript_link,
      tersedia: item.berkas?.transcript,
      ip: null,
      ipk: null,
      status: null,
      sumber: 'data pembayaran',
      final: false,
    });
  }

  // 3. Tautan transkrip pada data dokumen per jenjang.
  for (const item of dokumen) {
    const tahun = tahunAkademik(item.tahun_akademik);
    const mentah = item.link_transkrip ?? item.transkrip;
    const nama = namaBerkas(mentah);
    if (!nama && !tahun) continue;

    tambah({
      kunci: kunciBaris(item.jenjang, tahun, null, nama),
      jenjang: item.jenjang,
      tahun,
      semester: null,
      nama,
      tautan: mentah,
      tersedia: undefined,
      ip: null,
      ipk: null,
      status: item.status_transkrip,
      sumber: 'data dokumen',
      final: false,
    });
  }

  // 4. Transkrip final per jenjang dari data beasiswa.
  for (const item of beasiswa) {
    if (!item.final_transcript) continue;
    const nama = namaBerkas(item.final_transcript);
    tambah({
      kunci: `final-${item.id}`,
      jenjang: item.jenjang_pendidikan,
      tahun: null,
      semester: null,
      nama,
      tautan: item.final_transcript,
      ip: null,
      ipk: null,
      status: null,
      sumber: 'data beasiswa',
      final: true,
    });
  }

  return [...peta.values()].sort(urutBerkasTranskrip);
}

/**
 * Ringkas jumlah berkas per jenjang.
 *
 * @param berkas Daftar hasil `kumpulkanTranskrip`.
 */
export function ringkasPerJenjang(
  berkas: BerkasTranskrip[],
): { jenjang: string | null; jumlah: number; terverifikasi: number }[] {
  const peta = new Map<string, { jenjang: string | null; jumlah: number; terverifikasi: number }>();

  for (const item of berkas) {
    const kunci = kodeJenjang(item.jenjang) ?? item.jenjang ?? '-';
    const ada = peta.get(kunci) ?? { jenjang: item.jenjang, jumlah: 0, terverifikasi: 0 };
    ada.jumlah += 1;
    if (item.status !== null) ada.terverifikasi += 1;
    peta.set(kunci, ada);
  }

  return [...peta.values()].sort((a, b) => peringkatJenjang(a.jenjang) - peringkatJenjang(b.jenjang));
}
