/**
 * Pengumpul dokumen (transkrip & invoice) per PESERTA — versi SERVER.
 *
 * Halaman Profil Beasiswa menampilkan daftar peserta lintas siswa beserta
 * chip berkas transkrip & invoice. Kalau klien yang mengumpulkan, ia harus
 * memanggil 3 endpoint per baris (N+1) dan row-scope jadi tersebar di UI.
 * Karena itu pengumpulan dilakukan sekali di server untuk SELURUH peserta
 * hasil filter — satu query per sumber tabel.
 *
 * Sumber berkas (sama dengan panel transkrip di web, `transkripSiswa.ts`):
 * - `pembayaran`  → `Transcript_Link` & `Invoice_Link` per semester,
 * - `dokumen_upload` → berkas terunggah; tipenya menentukan transkrip/invoice,
 * - `dokumen`     → tautan transkrip & invoice per jenjang,
 * - `beasiswa`    → `final_transcript` (transkrip final per jenjang).
 *
 * Dedupe memakai NAMA BERKAS (huruf kecil), bukan periode: penyimpanan lama
 * mencatat PDF yang sama untuk periode berbeda, dan menampilkannya dua kali
 * membuat daftar terlihat "tidak sesuai".
 */

import { prisma } from '../lib/prisma';

/** Satu berkas dokumen milik peserta. */
export interface BerkasDokumenPeserta {
  /** Nama berkas yang ditampilkan (sudah berupa nama polos). */
  nama: string;
  /** Nilai mentah dari database — dipakai `tautanBerkas`/viewer di web. */
  tautan: string;
  /** Periode berkas (mis. "2024 Ganjil") bila tercatat. */
  periode: string | null;
  /** Asal tabel — supaya pengguna tahu dari mana baris ini datang. */
  sumber: 'pembayaran' | 'unggahan' | 'dokumen' | 'beasiswa';
}

/** Dokumen satu peserta. */
export interface DokumenPeserta {
  /** Berkas transkrip (semua sumber, sudah didedupe). */
  transkrip: BerkasDokumenPeserta[];
  /** Berkas invoice / tagihan. */
  invoice: BerkasDokumenPeserta[];
  /** Periode/semester terakhir yang tercatat di data pembayaran. */
  semester: string | null;
}

/** Peta dokumen per `siswa_id` (kunci string karena BigInt). */
export type PetaDokumenPeserta = Map<string, DokumenPeserta>;

/** Baris `beasiswa` yang dibutuhkan pengumpul (transkrip final). */
export interface BeasiswaTranskripFinal {
  siswa_id: bigint;
  final_transcript: string | null;
  jenjang_pendidikan: string | null;
}

/** Nama berkas polos dari path/URL (tanpa query/hash). */
function namaPolos(nilai: string | null | undefined): string | null {
  const url = nilai?.trim();
  if (!url) return null;
  const bersih = url.replace(/\\+/g, '/').split(/[?#]/)[0];
  const nama = bersih.split('/').filter(Boolean).pop();
  if (!nama) return null;
  try {
    return decodeURIComponent(nama);
  } catch {
    return nama;
  }
}

/** Apakah nama/kode tipe menandakan transkrip? */
function tipeTranskrip(...nilai: (string | null | undefined)[]): boolean {
  return nilai.some((item) => /transcript|transkrip/i.test(String(item ?? '')));
}

/** Apakah nama/kode tipe menandakan invoice/tagihan? */
function tipeInvoice(...nilai: (string | null | undefined)[]): boolean {
  return nilai.some((item) => /invoice|tagihan/i.test(String(item ?? '')));
}

/** Periode ringkas dari tahun akademik + semester apa adanya. */
function periode(tahun: number | null | undefined, semester: string | null | undefined): string | null {
  const bagian = [tahun ? String(tahun) : null, semester?.trim() || null].filter(Boolean);
  return bagian.length > 0 ? bagian.join(' ') : null;
}

/** Dokumen kosong — dipakai peserta yang belum punya berkas apa pun. */
const DOKUMEN_KOSONG: DokumenPeserta = { transkrip: [], invoice: [], semester: null };

/**
 * Kumpulkan transkrip & invoice seluruh peserta yang diminta.
 *
 * @param siswaIds Id peserta (hasil row-scope + filter list sudah diterapkan
 *   pemanggil — fungsi ini TIDAK melakukan row-scope sendiri).
 * @param barisBeasiswa Baris `beasiswa` milik peserta tersebut; dipakai untuk
 *   transkrip final supaya tidak perlu query `beasiswa` kedua kalinya.
 */
export async function kumpulkanDokumenPeserta(
  siswaIds: bigint[],
  barisBeasiswa: BeasiswaTranskripFinal[] = [],
): Promise<PetaDokumenPeserta> {
  const peta: PetaDokumenPeserta = new Map();
  if (siswaIds.length === 0) return peta;

  const [pembayaran, unggahan, dokumen] = await Promise.all([
    prisma.pembayaran.findMany({
      where: { siswa_id: { in: siswaIds }, deleted_at: null },
      select: {
        siswa_id: true,
        tahun_akademik: true,
        semester: true,
        transcript_link: true,
        invoice_link: true,
      },
      orderBy: [{ tahun_akademik: 'desc' }],
    }),
    prisma.dokumenUpload.findMany({
      where: { siswa_id: { in: siswaIds }, is_deleted: false },
      select: {
        siswa_id: true,
        tahun_akademik: true,
        semester: true,
        filename: true,
        original_filename: true,
        file_path: true,
        dokumenTipe: { select: { kode_tipe: true, nama_tipe: true } },
      },
      orderBy: [{ tahun_akademik: 'desc' }],
    }),
    prisma.dokumen.findMany({
      where: { siswa_id: { in: siswaIds }, deleted_at: null },
      select: {
        siswa_id: true,
        tahun_akademik: true,
        transkrip: true,
        link_transkrip: true,
        invoice: true,
        link_invoice: true,
      },
    }),
  ]);

  /** Ambil (atau buat) entri peserta. */
  function entri(siswaId: bigint): DokumenPeserta {
    const kunci = siswaId.toString();
    const ada = peta.get(kunci);
    if (ada) return ada;
    const baru: DokumenPeserta = { transkrip: [], invoice: [], semester: null };
    peta.set(kunci, baru);
    return baru;
  }

  /** Tambah berkas bila nama belum ada di daftar yang sama. */
  function tambah(daftar: BerkasDokumenPeserta[], berkas: BerkasDokumenPeserta): void {
    const kunci = berkas.nama.toLowerCase();
    if (daftar.some((item) => item.nama.toLowerCase() === kunci)) return;
    daftar.push(berkas);
  }

  // 1. Data pembayaran — tautan transkrip & invoice per semester.
  for (const baris of pembayaran) {
    const peserta = entri(baris.siswa_id);
    const period = periode(baris.tahun_akademik, baris.semester);
    if (peserta.semester === null && period) peserta.semester = period;

    const namaTranskrip = namaPolos(baris.transcript_link);
    if (baris.transcript_link && namaTranskrip) {
      tambah(peserta.transkrip, {
        nama: namaTranskrip,
        tautan: baris.transcript_link,
        periode: period,
        sumber: 'pembayaran',
      });
    }

    const namaInvoice = namaPolos(baris.invoice_link);
    if (baris.invoice_link && namaInvoice) {
      tambah(peserta.invoice, {
        nama: namaInvoice,
        tautan: baris.invoice_link,
        periode: period,
        sumber: 'pembayaran',
      });
    }
  }

  // 2. Berkas terunggah — tipenya menentukan transkrip atau invoice.
  for (const baris of unggahan) {
    const nama = namaPolos(baris.original_filename ?? baris.filename ?? baris.file_path);
    if (!nama) continue;

    const period = periode(baris.tahun_akademik, baris.semester);
    const kode = baris.dokumenTipe?.kode_tipe;
    const namaTipe = baris.dokumenTipe?.nama_tipe;
    const berkas: BerkasDokumenPeserta = {
      nama,
      tautan: baris.file_path,
      periode: period,
      sumber: 'unggahan',
    };

    if (tipeTranskrip(kode, namaTipe)) tambah(entri(baris.siswa_id).transkrip, berkas);
    else if (tipeInvoice(kode, namaTipe)) tambah(entri(baris.siswa_id).invoice, berkas);
  }

  // 3. Tabel dokumen — tautan transkrip & invoice per jenjang.
  for (const baris of dokumen) {
    const peserta = entri(baris.siswa_id);
    const period = String(baris.tahun_akademik ?? '').trim() || null;

    const transkripMentah = baris.link_transkrip ?? baris.transkrip;
    const namaTranskrip = namaPolos(transkripMentah);
    if (transkripMentah && namaTranskrip) {
      tambah(peserta.transkrip, {
        nama: namaTranskrip,
        tautan: transkripMentah,
        periode: period,
        sumber: 'dokumen',
      });
    }

    const invoiceMentah = baris.link_invoice ?? baris.invoice;
    const namaInvoice = namaPolos(invoiceMentah);
    if (invoiceMentah && namaInvoice) {
      tambah(peserta.invoice, {
        nama: namaInvoice,
        tautan: invoiceMentah,
        periode: period,
        sumber: 'dokumen',
      });
    }
  }

  // 4. Transkrip final per jenjang dari data beasiswa.
  for (const baris of barisBeasiswa) {
    const nama = namaPolos(baris.final_transcript);
    if (!baris.final_transcript || !nama) continue;
    tambah(entri(baris.siswa_id).transkrip, {
      nama,
      tautan: baris.final_transcript,
      periode: baris.jenjang_pendidikan,
      sumber: 'beasiswa',
    });
  }

  return peta;
}

/** Ringkasan ketersediaan dokumen untuk kartu statistik halaman. */
export interface RingkasanDokumen {
  /** Peserta yang punya minimal satu berkas (transkrip atau invoice). */
  siswa_berdokumen: number;
  /** Peserta yang transkrip & invoice-nya sama-sama kosong. */
  siswa_tanpa_dokumen: number;
  /** Jumlah total berkas transkrip. */
  file_transkrip: number;
  /** Jumlah peserta yang punya minimal satu transkrip. */
  siswa_punya_transkrip: number;
  /** Jumlah total berkas invoice. */
  file_invoice: number;
  /** Jumlah peserta yang punya minimal satu invoice. */
  siswa_punya_invoice: number;
}

/**
 * Hitung ringkasan dokumen dari peta hasil `kumpulkanDokumenPeserta`.
 *
 * @param peta Peta dokumen.
 * @param siswaIds Daftar peserta yang dihitung (peserta tanpa entri di peta
 *   dianggap tidak punya dokumen).
 */
export function ringkasanDokumen(peta: PetaDokumenPeserta, siswaIds: bigint[]): RingkasanDokumen {
  const hasil: RingkasanDokumen = {
    siswa_berdokumen: 0,
    siswa_tanpa_dokumen: 0,
    file_transkrip: 0,
    siswa_punya_transkrip: 0,
    file_invoice: 0,
    siswa_punya_invoice: 0,
  };

  for (const id of siswaIds) {
    const dok = peta.get(id.toString()) ?? DOKUMEN_KOSONG;
    hasil.file_transkrip += dok.transkrip.length;
    hasil.file_invoice += dok.invoice.length;
    if (dok.transkrip.length > 0) hasil.siswa_punya_transkrip += 1;
    if (dok.invoice.length > 0) hasil.siswa_punya_invoice += 1;
    if (dok.transkrip.length > 0 || dok.invoice.length > 0) hasil.siswa_berdokumen += 1;
    else hasil.siswa_tanpa_dokumen += 1;
  }

  return hasil;
}
