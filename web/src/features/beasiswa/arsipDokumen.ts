/**
 * Penyusun data tab "Arsip & Dokumen".
 *
 * Tab ini menampilkan SATU baris per JENIS dokumen (KTP, Paspor, Visa, FERPA,
 * I-20, Surat Sponsor, Panduan Kurikulum, Ijazah/Diploma, Transkrip, Invoice),
 * bukan satu kartu per baris database. Alasannya: satu jenis dokumen bisa
 * tersebar di EMPAT sumber (tabel `dokumen`, `dokumen_upload`, `pembayaran`,
 * dan kolom berkas pada `beasiswa`), sehingga daftar per-sumber membuat
 * berkas yang sama muncul berkali-kali dan user kehilangan gambaran
 * "dokumen apa yang sudah lengkap".
 *
 * Seluruh fungsi di file ini murni (tanpa React/Prisma) supaya bisa diuji
 * langsung dengan data contoh.
 */

/** Kategori section pada tab arsip. */
export type KategoriArsip = 'pribadi' | 'beasiswa' | 'akademik';

/** Satu berkas (chip) di dalam baris arsip. */
export interface BerkasArsip {
  /** Nilai mentah kolom berkas — dipakai `TombolLihatBerkas`/`tautanBerkas`. */
  nilai: string;
  /** Nama berkas yang ditampilkan pada chip. */
  label: string;
}

/** Satu baris tabel arsip = satu jenis dokumen. */
export interface BarisArsip {
  /** Kunci stabil untuk React + pencarian. */
  kunci: string;
  /** Judul jenis dokumen, mis. "KTP" atau "Transkrip". */
  jenis: string;
  /** Berkas yang menempel pada jenis ini (boleh kosong). */
  berkas: BerkasArsip[];
  /** Tanggal pengeluaran (section pribadi & beasiswa). */
  tanggalPengeluaran: string | null;
  /** Tanggal berakhir/kadaluarsa (section pribadi & beasiswa). */
  tanggalBerakhir: string | null;
  /** Semester transkrip/invoice (section akademik). */
  semester: string | null;
  /** Tanggal rilis/transaksi (section akademik). */
  tanggal: string | null;
  /** Keterangan bebas / status (section akademik). */
  keterangan: string | null;
}

/** Satu section tabel pada tab arsip. */
export interface SeksiArsip {
  kategori: KategoriArsip;
  judul: string;
  /** Varian kolom: pribadi/beasiswa memakai tanggal, akademik memakai semester. */
  varian: 'tanggal' | 'akademik';
  baris: BarisArsip[];
}

/** Baris `GET /api/siswa/:id/dokumen` (subset yang dipakai tab arsip). */
export interface DokumenArsip {
  id?: number;
  ktp: string | null;
  ferpa: string | null;
  i20: string | null;
  passport: string | null;
  visa: string | null;
  surat_sponsor: string | null;
  panduan_kurikulum: string | null;
  tahun_akademik: string | null;
  transkrip: string | null;
  link_transkrip: string | null;
  tanggal_transkrip: string | null;
  status_transkrip: string | null;
  invoice: string | null;
  link_invoice: string | null;
  tanggal_invoice: string | null;
  status_invoice: string | null;
  keterangan: string | null;
}

/** Baris `GET /api/siswa/:id/unggahan` (subset yang dipakai tab arsip). */
export interface UnggahanArsip {
  id: number;
  tipe: string;
  jenjang?: string | null;
  tahun_akademik?: number | null;
  semester: string | null;
  nama_berkas: string;
  nama_asli: string | null;
  tipe_berkas?: string | null;
  ukuran_berkas?: number | null;
  ip?: number | null;
  ipk?: number | null;
  diunggah_pada?: string | null;
  tanggal_terbit: string | null;
  tanggal_kadaluarsa: string | null;
  status: string | null;
  catatan: string | null;
}

/** Baris `GET /api/pembayaran?siswa_id=` (subset yang dipakai tab arsip). */
export interface PembayaranArsip {
  id: number;
  tahun_akademik: number | string | null;
  semester: string | null;
  jenjang?: string | null;
  invoice_link?: string | null;
  bukti_pembayaran?: string | null;
  total_invoice?: number | string | null;
  transcript_link?: string | null;
  tanggal_rilis_invoice: string | null;
  tanggal_rilis_transcript: string | null;
  status_pembayaran?: string | null;
  keterangan_invoice?: string | null;
}

/** Kolom berkas per jenjang pada baris beasiswa. */
export interface BeasiswaArsip {
  id: number;
  jenjang_pendidikan: string | null;
  final_transcript?: string | null;
  ijazah_diploma?: string | null;
  panduan_kurikulum?: string | null;
}

/** Seluruh sumber data tab arsip. */
export interface SumberArsip {
  dokumen: DokumenArsip[];
  unggahan: UnggahanArsip[];
  pembayaran: PembayaranArsip[];
  beasiswa: BeasiswaArsip[];
}

/** Nama pendek berkas untuk label chip (tanpa folder, maks. 28 karakter). */
export function labelBerkas(nilai: string): string {
  const bersih = nilai.split('?')[0].split(/[\\/]/).pop() ?? nilai;
  return bersih.length > 28 ? `${bersih.slice(0, 25)}…` : bersih;
}

/** Kata kunci per jenis dokumen untuk memetakan baris `dokumen_upload`. */
const KATA_KUNCI: Record<string, string[]> = {
  ktp: ['ktp', 'kartu tanda'],
  paspor: ['paspor', 'passport'],
  visa: ['visa'],
  ferpa: ['ferpa'],
  i20: ['i-20', 'i20'],
  sponsor: ['sponsor'],
  panduan: ['kurikulum', 'curriculum'],
  ijazah: ['ijazah', 'diploma', 'degree certificate'],
  transkrip: ['transkrip', 'transcript'],
  invoice: ['invoice', 'tagihan'],
};

/**
 * Cocokkan tipe unggahan dengan jenis dokumen.
 *
 * @param tipe `dokumen_upload.tipe` / `nama_tipe` bebas dari master data.
 * @param kunci Kunci jenis pada {@link KATA_KUNCI}.
 */
function cocok(tipe: string, kunci: string): boolean {
  const teks = tipe.toLowerCase();
  return (KATA_KUNCI[kunci] ?? []).some((kata) => teks.includes(kata));
}

/** Buat baris kosong dengan metadata bawaan null. */
function barisKosong(kunci: string, jenis: string): BarisArsip {
  return {
    kunci,
    jenis,
    berkas: [],
    tanggalPengeluaran: null,
    tanggalBerakhir: null,
    semester: null,
    tanggal: null,
    keterangan: null,
  };
}

/** Tambahkan berkas unik (dedupe berdasarkan nilai mentah). */
function tambahBerkas(baris: BarisArsip, nilai: string | null | undefined): void {
  const teks = (nilai ?? '').trim();
  if (!teks) return;
  if (baris.berkas.some((item) => item.nilai === teks)) return;
  baris.berkas.push({ nilai: teks, label: labelBerkas(teks) });
}

/** Field teks yang boleh diisi sekali oleh sumber pertama. */
type FieldTeks = 'tanggalPengeluaran' | 'tanggalBerakhir' | 'semester' | 'tanggal' | 'keterangan';

/** Isi metadata hanya bila field masih kosong (sumber pertama menang). */
function isiSekali(baris: BarisArsip, nilai: string | null | undefined, field: FieldTeks): void {
  const teks = (nilai ?? '').trim();
  if (!teks) return;
  if (baris[field] !== null) return;
  baris[field] = teks;
}

/**
 * Susun seluruh section arsip dari empat sumber data.
 *
 * Urutan baris mengikuti acuan desain dan TIDAK bergantung pada data:
 * Jenis dokumen yang belum punya berkas tetap tampil dengan tanda "-"
 * supaya user tahu apa yang masih kurang.
 *
 * @param sumber Kumpulan baris dari API.
 */
export function susunArsip(sumber: SumberArsip): SeksiArsip[] {
  const pribadi: BarisArsip[] = [
    barisKosong('pribadi-ktp', 'KTP'),
    barisKosong('pribadi-paspor', 'Paspor'),
    barisKosong('pribadi-visa', 'Visa'),
  ];
  const beasiswa: BarisArsip[] = [
    barisKosong('beasiswa-ferpa', 'FERPA'),
    barisKosong('beasiswa-i20', 'I-20'),
    barisKosong('beasiswa-sponsor', 'Surat Sponsor'),
    barisKosong('beasiswa-panduan', 'Panduan Kurikulum'),
    barisKosong('beasiswa-ijazah', 'Ijazah / Diploma'),
  ];
  const akademik: BarisArsip[] = [
    barisKosong('akademik-transkrip', 'Transkrip'),
    barisKosong('akademik-invoice', 'Invoice'),
  ];

  const cari = (daftar: BarisArsip[], kunci: string) => daftar.find((baris) => baris.kunci === kunci)!;

  // 1. Arsip tautan (tabel `dokumen`) — satu baris per jenjang/tahun.
  for (const dok of sumber.dokumen) {
    tambahBerkas(cari(pribadi, 'pribadi-ktp'), dok.ktp);
    tambahBerkas(cari(pribadi, 'pribadi-paspor'), dok.passport);
    tambahBerkas(cari(pribadi, 'pribadi-visa'), dok.visa);

    tambahBerkas(cari(beasiswa, 'beasiswa-ferpa'), dok.ferpa);
    tambahBerkas(cari(beasiswa, 'beasiswa-i20'), dok.i20);
    tambahBerkas(cari(beasiswa, 'beasiswa-sponsor'), dok.surat_sponsor);
    tambahBerkas(cari(beasiswa, 'beasiswa-panduan'), dok.panduan_kurikulum);

    const transkrip = cari(akademik, 'akademik-transkrip');
    tambahBerkas(transkrip, dok.transkrip);
    tambahBerkas(transkrip, dok.link_transkrip);
    isiSekali(transkrip, dok.tahun_akademik, 'semester');
    isiSekali(transkrip, dok.tanggal_transkrip, 'tanggal');
    isiSekali(transkrip, dok.status_transkrip, 'keterangan');

    const invoice = cari(akademik, 'akademik-invoice');
    tambahBerkas(invoice, dok.invoice);
    tambahBerkas(invoice, dok.link_invoice);
    isiSekali(invoice, dok.tahun_akademik, 'semester');
    isiSekali(invoice, dok.tanggal_invoice, 'tanggal');
    isiSekali(invoice, dok.status_invoice, 'keterangan');
    isiSekali(invoice, dok.keterangan, 'keterangan');
  }

  // 2. Berkas per jenjang pada baris beasiswa (ijazah, panduan, transkrip final).
  for (const item of sumber.beasiswa) {
    const jenjang = item.jenjang_pendidikan ? ` (${item.jenjang_pendidikan})` : '';
    const panduan = cari(beasiswa, 'beasiswa-panduan');
    tambahBerkas(panduan, item.panduan_kurikulum);
    const ijazah = cari(beasiswa, 'beasiswa-ijazah');
    tambahBerkas(ijazah, item.ijazah_diploma);
    if (jenjang) isiSekali(ijazah, jenjang.trim(), 'keterangan');
    tambahBerkas(cari(akademik, 'akademik-transkrip'), item.final_transcript);
  }

  // 3. Berkas terunggah (`dokumen_upload`) — dipetakan lewat kata kunci tipe.
  for (const unggah of sumber.unggahan) {
    const tujuan = [
      ['pribadi-ktp', pribadi],
      ['pribadi-paspor', pribadi],
      ['pribadi-visa', pribadi],
      ['beasiswa-ferpa', beasiswa],
      ['beasiswa-i20', beasiswa],
      ['beasiswa-sponsor', beasiswa],
      ['beasiswa-panduan', beasiswa],
      ['beasiswa-ijazah', beasiswa],
      ['akademik-transkrip', akademik],
      ['akademik-invoice', akademik],
    ].find(([kunci, daftar]) => cocok(unggah.tipe, (kunci as string).split('-')[1]) && daftar.length > 0);

    if (!tujuan) continue;
    const baris = cari(tujuan[1] as BarisArsip[], tujuan[0] as string);
    tambahBerkas(baris, unggah.nama_berkas);
    isiSekali(baris, unggah.tanggal_terbit, 'tanggalPengeluaran');
    isiSekali(baris, unggah.tanggal_kadaluarsa, 'tanggalBerakhir');
    isiSekali(baris, unggah.semester, 'semester');
    isiSekali(baris, unggah.tanggal_terbit, 'tanggal');
    isiSekali(baris, unggah.status, 'keterangan');
    isiSekali(baris, unggah.catatan, 'keterangan');
  }

  // 4. Berkas dari transaksi pembayaran (invoice & transkrip per semester).
  for (const bayar of sumber.pembayaran) {
    const periode = [bayar.tahun_akademik, bayar.semester].filter(Boolean).join(' · ');
    const invoice = cari(akademik, 'akademik-invoice');
    tambahBerkas(invoice, bayar.invoice_link);
    tambahBerkas(invoice, bayar.bukti_pembayaran);
    isiSekali(invoice, periode, 'semester');
    isiSekali(invoice, bayar.tanggal_rilis_invoice, 'tanggal');
    isiSekali(invoice, bayar.status_pembayaran ?? null, 'keterangan');

    const transkrip = cari(akademik, 'akademik-transkrip');
    tambahBerkas(transkrip, bayar.transcript_link);
    isiSekali(transkrip, periode, 'semester');
    isiSekali(transkrip, bayar.tanggal_rilis_transcript, 'tanggal');
  }

  return [
    { kategori: 'pribadi', judul: 'Dokumen Pribadi', varian: 'tanggal', baris: pribadi },
    { kategori: 'beasiswa', judul: 'Dokumen Beasiswa', varian: 'tanggal', baris: beasiswa },
    { kategori: 'akademik', judul: 'Dokumen Akademik', varian: 'akademik', baris: akademik },
  ];
}

/**
 * Saring section berdasarkan kata kunci (jenis atau nama berkas) dan kategori.
 *
 * @param seksi Seluruh section hasil {@link susunArsip}.
 * @param kata Kata kunci pencarian (case-insensitive).
 * @param kategori `'semua'` atau salah satu kategori.
 */
export function saringArsip(
  seksi: SeksiArsip[],
  kata: string,
  kategori: KategoriArsip | 'semua',
): SeksiArsip[] {
  const cari = kata.trim().toLowerCase();
  return seksi
    .filter((item) => kategori === 'semua' || item.kategori === kategori)
    .map((item) => ({
      ...item,
      baris: item.baris.filter((baris) => {
        if (!cari) return true;
        return (
          baris.jenis.toLowerCase().includes(cari) ||
          baris.berkas.some((berkas) => berkas.label.toLowerCase().includes(cari))
        );
      }),
    }))
    .filter((item) => item.baris.length > 0);
}

/** Ringkasan jumlah jenis dokumen & berkas untuk sub-teks kartu. */
export function ringkasArsip(seksi: SeksiArsip[]): { jenis: number; berkas: number } {
  let jenis = 0;
  let berkas = 0;
  for (const item of seksi) {
    jenis += item.baris.length;
    berkas += item.baris.reduce((total, baris) => total + baris.berkas.length, 0);
  }
  return { jenis, berkas };
}
