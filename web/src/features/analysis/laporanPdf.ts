/**
 * Generator PDF laporan Analysis — tanpa dependensi baru.
 *
 * Menulis PDF 1.4 sederhana (Helvetica + WinAnsiEncoding) langsung ke byte:
 * kop aksen, ringkasan angka, tabel sebaran, wawasan/rekomendasi, catatan
 * metodologi, dan nomor halaman. Dipakai tombol "Unduh PDF" di halaman
 * Analysis agar laporan bisa dibagikan tanpa mencetak layar.
 *
 * Batas yang disadari: teks hanya WinAnsi (Latin-1); karakter di luar itu
 * diganti "?". Tidak ada gambar/tautan — laporan ini murni tabel dan teks.
 */

export interface KolomTabel {
  judul: string;
  /** Bobot lebar relatif; total bobot dinormalisasi ke lebar isi. */
  lebar: number;
  rata?: 'kiri' | 'kanan';
}

export interface TabelLaporan {
  kolom: KolomTabel[];
  baris: string[][];
}

export interface BagianLaporan {
  judul: string;
  paragraf?: string[];
  tabel?: TabelLaporan;
  /** Grafik pendukung bagian ini (opsional). */
  grafik?: GrafikLaporan;
  /**
   * Kop ringkas khusus bagian ini.
   *
   * Dipakai saat satu dokumen memuat banyak unit mandiri (mis. satu
   * bagian per invoice pada PDF rekap): tiap unit punya judul & konteks
   * sendiri tanpa harus jadi dokumen terpisah.
   */
  kop?: { judul: string; subjudul?: string; meta?: string[] };
  /**
   * Paksa bagian ini mulai pada halaman baru.
   *
   * Dipakai untuk unit mandiri yang tak boleh terpotong antar halaman.
   */
  halamanBaru?: boolean;
  /**
   * Kunci stabil untuk pemetaan halaman daftar isi.
   *
   * Wajib diisi supaya daftar isi bisa mencantumkan nomor halaman yang
   * akurat (hasil dua-pass render). Bila kosong, bagian tetap dirender
   * tetapi nomor halamannya tak bisa dipetakan.
   */
  kunci?: string;
}

export type TingkatLaporan = 'risiko' | 'perhatian' | 'kuat';

/** Nada warna untuk sebuah item grafik. */
export type NadaGrafik = 'aksen' | 'risiko' | 'perhatian' | 'kuat' | 'muted' | 'lembut';

/** Satu item pada grafik (bar, donut, garis, atau progress). */
export interface ItemGrafik {
  /** Label kategori — di kiri bar, di legenda donut, atau di bawah titik garis. */
  label: string;
  /** Nilai numerik: jumlah baris, persentase, atau tinggi tren. */
  nilai: number;
  /** Teks yang ditampilkan di samping nilai (mis. "430 (25,3%)"). */
  tampil?: string;
  /** Nada warna item. */
  nada?: NadaGrafik;
}

/**
 * Grafik ringkas yang bisa dipasang pada sebuah bagian laporan.
 *
 * Empat jenis yang didukung:
 * - `bar` — bar horizontal (sebaran kategori).
 * - `donut` — komposisi lingkaran (gender, status).
 * - `garis` — garis tren (tren bulanan).
 * - `progress` — bar persentase (kelengkapan data).
 */
export interface GrafikLaporan {
  jenis: 'bar' | 'donut' | 'garis' | 'progress';
  /** Item data grafik. */
  item: ItemGrafik[];
  /** Catatan kecil di bawah grafik (mis. "Sumber: …"). */
  catatan?: string;
  /** Label sumbu kiri untuk grafik `garis`. */
  labelY?: string;
}

/** Kotak KPI: label kecil, nilai besar, satuan opsional. */
export interface KotakKpi {
  label: string;
  nilai: string;
  /** Satuan / keterangan kecil di bawah nilai (mis. "3,00 dari 4,00"). */
  satuan?: string;
}

export interface WawasanLaporan {
  tingkat: TingkatLaporan;
  judul: string;
  uraian: string;
  rekomendasi: string;
}

export interface IsiLaporan {
  judul: string;
  subjudul: string;
  meta: string[];
  judulRingkasan: string;
  judulWawasan: string;
  judulCatatan: string;
  labelRekomendasi: string;
  ringkasan: { label: string; nilai: string }[];
  /** Kotak KPI (ringkasan visual) — dipakai sebagai pengganti/penyerta `ringkasan`. */
  kpi?: KotakKpi[];
  /** Judul bagian daftar isi (kosong = tak ada daftar isi). */
  judulDaftarIsi?: string;
  /** Isi daftar isi: nomor, judul bagian, dan keterangan halaman. */
  daftarIsi?: { nomor: string; judul: string; halaman: string; kunci?: string }[];
  /**
   * Callback peta halaman.
   *
   * Dipanggil sekali per bagian saat bagian itu mulai dirender, dengan kunci
   * bagian dan nomor halaman (1-based). Dipakai penyusun laporan untuk
   * mengisi nomor halaman daftar isi secara akurat (dua-pass: pass pertama
   * mengukur, pass kedua menulis).
   */
  petaHalaman?: (kunci: string, halaman: number) => void;
  bagian: BagianLaporan[];
  wawasan: WawasanLaporan[];
  catatan: string[];
  kaki: string;
}

const LEBAR = 595.28;
const TINGGI = 841.89;
const MARGIN = 46;
const ISI = LEBAR - MARGIN * 2;
const BAWAH = 64;

type Warna = readonly [number, number, number];

const WARNA = {
  teks: [0.06, 0.1, 0.08] as Warna,
  muted: [0.36, 0.38, 0.35] as Warna,
  faint: [0.55, 0.55, 0.5] as Warna,
  aksen: [0.055, 0.455, 0.565] as Warna,
  aksenLembut: [0.894, 0.941, 0.949] as Warna,
  garis: [0.85, 0.84, 0.8] as Warna,
  putih: [1, 1, 1] as Warna,
  risiko: [0.7, 0.22, 0.18] as Warna,
  perhatian: [0.72, 0.5, 0.09] as Warna,
  kuat: [0.05, 0.42, 0.31] as Warna,
} as const;

const PETA_WINANSI: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

/**
 * Format angka dengan pemisah ribuan gaya Indonesia (titik).
 *
 * Contoh: 291000000 → "291.000.000"; 1622 → "1.622".
 * Angka negatif memakai tanda minus di depan.
 */
export function formatAngka(nilai: number): string {
  if (!Number.isFinite(nilai)) return '-';
  const bulat = Math.round(nilai);
  const tanda = bulat < 0 ? '-' : '';
  return tanda + String(Math.abs(bulat)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Format persentase dengan 1 desimal dan koma sebagai pemisah desimal
 * (konvensi penulisan Indonesia).
 */
export function formatPersen(nilai: number, desimal = 1): string {
  if (!Number.isFinite(nilai)) return '-';
  return nilai.toFixed(desimal).replace('.', ',');
}

/** Format nominal rupiah: "Rp 291.000.000". */
export function formatRupiah(nilai: number): string {
  return `Rp ${formatAngka(nilai)}`;
}

/** Warna nada grafik → warna RGB yang dipakai di PDF. */
function warnaNada(nada?: NadaGrafik): Warna {
  switch (nada) {
    case 'risiko':
      return WARNA.risiko;
    case 'perhatian':
      return WARNA.perhatian;
    case 'kuat':
      return WARNA.kuat;
    case 'muted':
      return WARNA.muted;
    case 'lembut':
      return WARNA.aksenLembut;
    case 'aksen':
    default:
      return WARNA.aksen;
  }
}

/** Ubah teks ke rangkaian karakter WinAnsi; karakter asing menjadi "?". */
export function keWinAnsi(teks: string): string {
  let hasil = '';
  for (const ch of teks) {
    const kode = ch.codePointAt(0) ?? 63;
    if (kode === 10) {
      hasil += '\n';
    } else if (kode < 0x80) {
      hasil += ch;
    } else if (PETA_WINANSI[kode] !== undefined) {
      hasil += String.fromCharCode(PETA_WINANSI[kode]);
    } else if (kode <= 0xff) {
      hasil += ch;
    } else {
      hasil += '?';
    }
  }
  return hasil;
}

function escapePdf(teks: string): string {
  return keWinAnsi(teks).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function rgb(warna: Warna): string {
  return warna.map((v) => v.toFixed(3)).join(' ');
}

/** Perkiraan lebar teks Helvetica (em) — cukup untuk pemenggalan baris. */
export function lebarTeks(teks: string, ukuran: number, tebal = false): number {
  let em = 0;
  for (const ch of teks) {
    if (ch === ' ') em += 0.28;
    else if (/[iIl.,:;'|!()[\]]/.test(ch)) em += 0.32;
    else if (/[MW@%m]/.test(ch)) em += 0.86;
    else if (/[A-Z]/.test(ch)) em += 0.68;
    else em += 0.55;
  }
  return em * ukuran * (tebal ? 1.04 : 1);
}

/** Bungkus teks menjadi baris yang muat pada lebar tertentu. */
export function bungkusTeks(teks: string, lebar: number, ukuran: number, tebal = false): string[] {
  const kata = teks.split(/\s+/).filter(Boolean);
  const hasil: string[] = [];
  let baris = '';
  for (const k of kata) {
    const calon = baris ? `${baris} ${k}` : k;
    if (lebarTeks(calon, ukuran, tebal) <= lebar) {
      baris = calon;
      continue;
    }
    if (baris) hasil.push(baris);
    if (lebarTeks(k, ukuran, tebal) <= lebar) {
      baris = k;
      continue;
    }
    let sisa = k;
    while (sisa.length > 1 && lebarTeks(sisa, ukuran, tebal) > lebar) {
      let potong = sisa.length;
      while (potong > 1 && lebarTeks(sisa.slice(0, potong), ukuran, tebal) > lebar) potong--;
      hasil.push(sisa.slice(0, potong));
      sisa = sisa.slice(potong);
    }
    baris = sisa;
  }
  if (baris) hasil.push(baris);
  return hasil.length > 0 ? hasil : [''];
}

interface HalamanPdf {
  isi: string[];
}

class Dokumen {
  private halaman: HalamanPdf[] = [];
  private y = TINGGI - MARGIN;

  constructor() {
    this.halamanBaru();
  }

  private get kini(): HalamanPdf {
    return this.halaman[this.halaman.length - 1];
  }

  private halamanBaru(): void {
    this.halaman.push({ isi: [] });
    this.y = TINGGI - MARGIN;
  }

  /** Nomor halaman saat ini (1-based). */
  get nomorHalaman(): number {
    return this.halaman.length;
  }

  /** Mulai halaman baru — dipakai pemanggil di luar kelas. */
  halamanBaruPublik(): void {
    this.halamanBaru();
  }

  private pastikan(tinggi: number): void {
    if (this.y - tinggi < BAWAH) this.halamanBaru();
  }

  kotak(x: number, y: number, w: number, h: number, warna: Warna): void {
    this.kini.isi.push(`${rgb(warna)} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }

  garis(x1: number, y1: number, x2: number, y2: number, warna: Warna = WARNA.garis): void {
    this.kini.isi.push(
      `${rgb(warna)} RG 0.6 w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`,
    );
  }

  teks(
    x: number,
    y: number,
    isi: string,
    opsi: { ukuran?: number; tebal?: boolean; warna?: Warna } = {},
  ): void {
    const ukuran = opsi.ukuran ?? 10;
    const tebal = opsi.tebal ?? false;
    this.kini.isi.push(
      `BT ${rgb(opsi.warna ?? WARNA.teks)} rg /${tebal ? 'F2' : 'F1'} ${ukuran} Tf 1 0 0 1 ${x.toFixed(
        2,
      )} ${y.toFixed(2)} Tm (${escapePdf(isi)}) Tj ET`,
    );
  }

  teksKanan(xKanan: number, y: number, isi: string, opsi: Parameters<Dokumen['teks']>[3] = {}): void {
    const ukuran = opsi.ukuran ?? 10;
    this.teks(xKanan - lebarTeks(isi, ukuran, opsi.tebal ?? false), y, isi, opsi);
  }

  get posisi(): number {
    return this.y;
  }

  set posisi(nilai: number) {
    this.y = nilai;
  }

  turun(nilai: number): void {
    this.y -= nilai;
  }

  kop(judul: string, subjudul: string, meta: string[]): void {
    this.kotak(0, TINGGI - 120, LEBAR, 120, WARNA.aksen);
    const judulBaris = bungkusTeks(judul, ISI, 21, true).slice(0, 2);
    let y = TINGGI - 56;
    for (const baris of judulBaris) {
      this.teks(MARGIN, y, baris, { ukuran: 21, tebal: true, warna: WARNA.putih });
      y -= 25;
    }
    for (const baris of bungkusTeks(subjudul, ISI, 10.5).slice(0, 2)) {
      this.teks(MARGIN, y, baris, { ukuran: 10.5, warna: WARNA.putih });
      y -= 14;
    }
    this.posisi = TINGGI - 136;
    for (const baris of meta) {
      this.teks(MARGIN, this.posisi, baris, { ukuran: 9, warna: WARNA.muted });
      this.turun(12);
    }
    this.turun(6);
  }

  judulBagian(judul: string): void {
    this.pastikan(38);
    this.turun(8);
    this.teks(MARGIN, this.posisi, judul, { ukuran: 12.5, tebal: true, warna: WARNA.aksen });
    this.turun(6);
    this.garis(MARGIN, this.posisi, MARGIN + ISI, this.posisi, WARNA.aksen);
    this.turun(15);
  }

  /**
   * Kop ringkas untuk satu bagian — dipakai dokumen yang memuat banyak
   * unit mandiri (mis. satu bagian per invoice pada PDF rekap).
   *
   * Beda dari `kop()`: blok aksennya lebih pendek dan tak memakai tinggi
   * penuh halaman, jadi beberapa unit bisa muat dalam satu halaman.
   */
  kopBagian(judul: string, subjudul?: string, meta?: string[]): void {
    const metaBaris = meta ?? [];
    const tinggiKop = 34 + (subjudul ? 14 : 0) + metaBaris.length * 11;
    this.pastikan(tinggiKop + 10);
    this.kotak(0, TINGGI - tinggiKop, LEBAR, tinggiKop, WARNA.aksen);
    let y = TINGGI - 22;
    for (const baris of bungkusTeks(judul, ISI, 14, true).slice(0, 1)) {
      this.teks(MARGIN, y, baris, { ukuran: 14, tebal: true, warna: WARNA.putih });
      y -= 16;
    }
    if (subjudul) {
      for (const baris of bungkusTeks(subjudul, ISI, 9.5).slice(0, 1)) {
        this.teks(MARGIN, y, baris, { ukuran: 9.5, warna: WARNA.putih });
        y -= 12;
      }
    }
    this.posisi = TINGGI - tinggiKop - 12;
    for (const baris of metaBaris) {
      this.teks(MARGIN, this.posisi, baris, { ukuran: 8.5, warna: WARNA.muted });
      this.turun(11);
    }
    this.turun(6);
  }

  paragraf(teks: string, opsi: { ukuran?: number; warna?: Warna; tebal?: boolean } = {}): void {
    const ukuran = opsi.ukuran ?? 9.5;
    const tinggiBaris = ukuran + 3.6;
    for (const baris of bungkusTeks(teks, ISI, ukuran, opsi.tebal ?? false)) {
      this.pastikan(tinggiBaris + 2);
      this.teks(MARGIN, this.posisi, baris, { ukuran, warna: opsi.warna, tebal: opsi.tebal });
      this.turun(tinggiBaris);
    }
    this.turun(3);
  }

  ringkasan(daftar: { label: string; nilai: string }[]): void {
    const lebarKolom = ISI / 2;
    const tinggiBaris = 26;
    const barisTotal = Math.ceil(daftar.length / 2);
    this.pastikan(barisTotal * tinggiBaris + 4);
    const atas = this.posisi;
    daftar.forEach((item, i) => {
      const kolom = i % 2;
      const baris = Math.floor(i / 2);
      const x = MARGIN + kolom * lebarKolom;
      const y = atas - baris * tinggiBaris;
      this.teks(x, y, item.label, { ukuran: 8.5, warna: WARNA.muted });
      this.teksKanan(x + lebarKolom - 14, y - 11, item.nilai, {
        ukuran: 11,
        tebal: true,
        warna: WARNA.teks,
      });
    });
    this.posisi = atas - barisTotal * tinggiBaris;
    this.turun(4);
  }

  /**
   * Kotak KPI — label kecil di atas, nilai besar di bawahnya, satuan kecil
   * sebagai baris ketiga. Disusun 4 kolom per baris.
   */
  kotakKpi(daftar: KotakKpi[]): void {
    if (daftar.length === 0) return;
    const kolom = 4;
    const lebarKotak = ISI / kolom;
    const tinggiKotak = 52;
    const jarak = 7;
    const lebarIsi = lebarKotak - jarak * 2;

    daftar.forEach((item, i) => {
      const baris = Math.floor(i / kolom);
      const indeks = i % kolom;
      const x = MARGIN + indeks * lebarKotak;
      const y = this.posisi - baris * (tinggiKotak + 8);

      // Kotak latar + garis tepi.
      this.kotak(x, y - tinggiKotak, lebarKotak, tinggiKotak, WARNA.putih);
      this.garis(x, y - tinggiKotak, x + lebarKotak, y - tinggiKotak, WARNA.garis);
      this.garis(x, y, x + lebarKotak, y, WARNA.garis);
      this.garis(x, y - tinggiKotak, x, y, WARNA.garis);
      this.garis(x + lebarKotak, y - tinggiKotak, x + lebarKotak, y, WARNA.garis);
      // Pita aksen di sisi atas.
      this.kotak(x, y - 3, lebarKotak, 3, WARNA.aksen);

      // Label (dibatasi 2 baris supaya kotak tak meluber).
      const labelBaris = bungkusTeks(item.label, lebarIsi, 7.5, true).slice(0, 2);
      let ly = y - 14;
      for (const barisTeks of labelBaris) {
        this.teks(x + jarak, ly, barisTeks, { ukuran: 7.5, tebal: true, warna: WARNA.muted });
        ly -= 9;
      }

      // Nilai besar — dipotong bila terlalu panjang supaya tak keluar kotak.
      const nilai = bungkusTeks(item.nilai, lebarIsi, 15, true)[0] ?? '';
      this.teks(x + jarak, y - 32, nilai, { ukuran: 15, tebal: true, warna: WARNA.teks });

      // Satuan.
      if (item.satuan) {
        const satuan = bungkusTeks(item.satuan, lebarIsi, 7)[0] ?? '';
        this.teks(x + jarak, y - 44, satuan, { ukuran: 7, warna: WARNA.faint });
      }
    });

    const barisTotal = Math.ceil(daftar.length / kolom);
    this.posisi = this.posisi - (barisTotal - 1) * (tinggiKotak + 8) - tinggiKotak;
    this.turun(10);
  }

  /**
   * Bar horizontal — label di kiri, bar memanjang, nilai di ujung bar.
   *
   * @param item Data sebaran.
   * @param lebarLebar Lebar area grafik.
   * @param tinggiBaris Tinggi satu baris (label + bar).
   * @param lebarLabel Lebar kolom label.
   */
  barHorizontal(item: ItemGrafik[], lebarLebar: number, tinggiBaris: number, lebarLabel: number): void {
    if (item.length === 0) return;
    const nilaiMaks = Math.max(...item.map((x) => x.nilai), 1);
    const lebarBar = lebarLebar - lebarLabel - 58;
    const tinggiGambar = 9;

    item.forEach((satu, i) => {
      const y = this.posisi - i * tinggiBaris;
      const yBar = y - 9;

      // Label di kiri (dipotong 1 baris).
      const label = bungkusTeks(satu.label, lebarLabel - 6, 8.5)[0] ?? '';
      this.teks(MARGIN, y - 2, label, { ukuran: 8.5, warna: WARNA.teks });

      // Rel jalur bar.
      this.kotak(MARGIN + lebarLabel, yBar, lebarBar, tinggiGambar, WARNA.aksenLembut);
      // Bar terisi.
      const isiBar = Math.max((satu.nilai / nilaiMaks) * lebarBar, satu.nilai > 0 ? 2 : 0);
      if (isiBar > 0) {
        this.kotak(MARGIN + lebarLabel, yBar, isiBar, tinggiGambar, warnaNada(satu.nada));
      }

      // Nilai di ujung bar.
      const teksNilai = satu.tampil ?? formatAngka(satu.nilai);
      this.teks(MARGIN + lebarLabel + lebarBar + 6, y - 2, teksNilai, {
        ukuran: 8.5,
        tebal: true,
        warna: WARNA.teks,
      });
    });

    this.posisi = this.posisi - item.length * tinggiBaris;
    this.turun(6);
  }

  /**
   * Donut komposisi — cincin berlubang + legenda di sebelah kanan.
   *
   * Busur digambar sebagai kurva bezier kubik dengan aproksimasi standar
   * lingkaran (kontrol di tangent, faktor 4/3 tan(delta/4)). Busur lebih
   * dari 90 derajat dipecah menjadi beberapa segmen supaya kurva tak
   * melengkung ke sisi yang salah.
   *
   * Lubang dibentuk oleh path itself (bukan kotak putih di atas) supaya tepi
   * dalam tetap bulat sempurna.
   *
   * @param item Data komposisi.
   * @param diameter Diameter lingkaran dalam pt.
   */
  donut(item: ItemGrafik[], diameter: number): void {
    if (item.length === 0) return;
    const total = item.reduce((n, x) => n + x.nilai, 0);
    const cx = MARGIN + diameter / 2;
    const cy = this.posisi - diameter / 2;
    const r = diameter / 2;
    const rLubang = r * 0.58;

    /** Titik pada radius dan sudut tertentu. */
    const titik = (radius: number, sudut: number) => ({
      x: cx + radius * Math.cos(sudut),
      y: cy + radius * Math.sin(sudut),
    });

    /**
     * Path satu irisan (cincin) dari sudut awal ke sudut akhir.
     *
     * @param sudutAwal Sudut awal (rad).
     * @param sudutAkhir Sudut akhir (rad).
     */
    const pathIrisan = (sudutAwal: number, sudutAkhir: number): string => {
      const selisih = sudutAkhir - sudutAwal;
      // Pecah busur panjang menjadi segmen maksimal 90 derajat.
      const jumlahSegmen = Math.max(1, Math.ceil(Math.abs(selisih) / (Math.PI / 2)));
      const langkah = selisih / jumlahSegmen;

      const luarAwal = titik(r, sudutAwal);
      const dalamAwal = titik(rLubang, sudutAwal);
      let perintah = `${luarAwal.x.toFixed(2)} ${luarAwal.y.toFixed(2)} m `;
      perintah += `${dalamAwal.x.toFixed(2)} ${dalamAwal.y.toFixed(2)} l `;

      for (let s = 0; s < jumlahSegmen; s++) {
        const a = sudutAwal + langkah * s;
        const b = a + langkah;
        const delta = b - a;
        // Faktor kontrol bezier untuk busur lingkaran.
        const k = (4 / 3) * Math.tan(delta / 4);

        // Busur luar dari a ke b (arah berlawanan arah jam).
        const o0 = titik(r, a);
        const o3 = titik(r, b);
        const o1 = { x: o0.x - k * r * Math.sin(a), y: o0.y + k * r * Math.cos(a) };
        const o2 = { x: o3.x + k * r * Math.sin(b), y: o3.y - k * r * Math.cos(b) };
        perintah +=
          `${o1.x.toFixed(2)} ${o1.y.toFixed(2)} ${o2.x.toFixed(2)} ${o2.y.toFixed(2)} ` +
          `${o3.x.toFixed(2)} ${o3.y.toFixed(2)} c `;

        // Busur dalam dari b kembali ke a.
        const i0 = titik(rLubang, b);
        const i3 = titik(rLubang, a);
        const i1 = { x: i0.x + k * rLubang * Math.sin(b), y: i0.y - k * rLubang * Math.cos(b) };
        const i2 = { x: i3.x - k * rLubang * Math.sin(a), y: i3.y + k * rLubang * Math.cos(a) };
        perintah +=
          `${i1.x.toFixed(2)} ${i1.y.toFixed(2)} ${i2.x.toFixed(2)} ${i2.y.toFixed(2)} ` +
          `${i3.x.toFixed(2)} ${i3.y.toFixed(2)} c `;
      }

      return `${perintah}B`;
    };

    // Tiap irisan digambar terpisah agar warnanya berbeda.
    let sudutMulai = -Math.PI / 2;
    for (const satu of item) {
      const pecahan = total > 0 ? satu.nilai / total : 0;
      if (pecahan <= 0) continue;
      const sudutAkhir = sudutMulai + pecahan * Math.PI * 2;
      this.kini.isi.push(
        `${rgb(warnaNada(satu.nada))} rg ${pathIrisan(sudutMulai, sudutAkhir)} f`,
      );
      sudutMulai = sudutAkhir;
    }

    // Total di tengah lubang — dipusatkan pada cx.
    const labelTotal = formatAngka(total);
    this.teks(cx - lebarTeks(labelTotal, 13, true) / 2, cy + 4, labelTotal, {
      ukuran: 13,
      tebal: true,
      warna: WARNA.teks,
    });

    // Legenda di sebelah kanan.
    const xLegenda = MARGIN + diameter + 18;
    item.forEach((satu, i) => {
      const y = this.posisi - i * 13;
      this.kotak(xLegenda, y - 7, 7, 7, warnaNada(satu.nada));
      const teks = satu.tampil
        ? `${satu.label} - ${satu.tampil}`
        : `${satu.label} - ${formatAngka(satu.nilai)}`;
      this.teks(xLegenda + 12, y - 6, teks, { ukuran: 8.5, warna: WARNA.teks });
    });

    this.posisi = this.posisi - Math.max(diameter, item.length * 13) - 4;
    this.turun(6);
  }

  /**
   * Grafik garis tren — sumbu, polyline, titik, dan label sumbu X.
   *
   * @param item Data tren (label = bulan, nilai = jumlah).
   * @param tinggi Tinggi area grafik.
   */
  garisTren(item: ItemGrafik[], tinggi: number): void {
    if (item.length === 0) return;
    const lebarPlot = ISI - 46;
    const xPlot = MARGIN + 34;
    const yDasar = this.posisi - 22;
    const nilaiMaks = Math.max(...item.map((x) => x.nilai), 1);

    // Grid horizontal + label sumbu Y.
    for (let i = 0; i <= 3; i++) {
      const y = yDasar - (tinggi / 3) * i;
      this.garis(xPlot, y, xPlot + lebarPlot, y, i === 0 ? WARNA.garis : WARNA.aksenLembut);
      const nilai = Math.round((nilaiMaks / 3) * i);
      this.teksKanan(xPlot - 5, y - 3, formatAngka(nilai), {
        ukuran: 7,
        warna: WARNA.faint,
      });
    }

    // Sumbu Y.
    this.garis(xPlot, yDasar - tinggi, xPlot, yDasar, WARNA.garis);

    // Polyline.
    const titik = item.map((satu, i) => ({
      x: xPlot + (lebarPlot * (item.length === 1 ? 0.5 : i / (item.length - 1))),
      y: yDasar - (satu.nilai / nilaiMaks) * tinggi,
    }));
    const jalan = titik
      .map((p, i) => `${i === 0 ? 'm' : 'l'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ');
    this.kini.isi.push(`${rgb(WARNA.aksen)} RG 1.4 w ${jalan} S`);

    // Titik data + label sumbu X (setiap titik, label dipotong).
    titik.forEach((p, i) => {
      this.kotak(p.x - 2, p.y - 2, 4, 4, WARNA.aksen);
      const label = bungkusTeks(item[i].label, 52, 7)[0] ?? '';
      this.teks(p.x - lebarTeks(label, 7) / 2, yDasar - 12, label, {
        ukuran: 7,
        warna: WARNA.muted,
      });
    });

    this.posisi = yDasar - tinggi - 14;
    this.turun(8);
  }

  /**
   * Progress bar — bar persentase dengan label, nilai, dan ambang.
   *
   * @param item Data kelengkapan (label, nilai persen 0-100).
   */
  progressBar(item: ItemGrafik[], ambang: number): void {
    if (item.length === 0) return;
    const lebarLabel = 118;
    const lebarBar = ISI - lebarLabel - 52;
    const tinggiBaris = 18;

    item.forEach((satu, i) => {
      const y = this.posisi - i * tinggiBaris;
      const yBar = y - 10;
      const persen = Math.max(0, Math.min(100, satu.nilai));

      this.teks(MARGIN, y - 2, satu.label, { ukuran: 8.5, warna: WARNA.teks });

      // Rel + bar isi.
      this.kotak(MARGIN + lebarLabel, yBar, lebarBar, 10, WARNA.aksenLembut);
      const isi = (persen / 100) * lebarBar;
      const warnaIsi = persen < ambang ? WARNA.risiko : WARNA.kuat;
      if (isi > 0) this.kotak(MARGIN + lebarLabel, yBar, isi, 10, warnaIsi);

      // Nilai persen.
      const teksNilai = satu.tampil ?? `${formatPersen(persen)}%`;
      this.teksKanan(MARGIN + lebarLabel + lebarBar + 46, y - 2, teksNilai, {
        ukuran: 8.5,
        tebal: true,
        warna: WARNA.teks,
      });
    });

    this.posisi = this.posisi - item.length * tinggiBaris;
    this.turun(6);
  }

  /** Daftar isi bernomor — judul bagian + keterangan halaman. */
  daftarIsi(daftar: { nomor: string; judul: string; halaman: string }[]): void {
    if (daftar.length === 0) return;
    const tinggiBaris = 15;
    daftar.forEach((item, i) => {
      const y = this.posisi - i * tinggiBaris;
      const nomor = `${item.nomor}.`;
      this.teks(MARGIN, y, nomor, { ukuran: 9, tebal: true, warna: WARNA.aksen });
      const xJudul = MARGIN + 22;
      const judul = bungkusTeks(item.judul, ISI - 22 - 60, 9.5)[0] ?? '';
      this.teks(xJudul, y, judul, { ukuran: 9.5, warna: WARNA.teks });
      this.teksKanan(MARGIN + ISI, y, item.halaman, { ukuran: 8.5, warna: WARNA.muted });
      this.garis(MARGIN, y - 4, MARGIN + ISI, y - 4, WARNA.aksenLembut);
    });
    this.posisi = this.posisi - daftar.length * tinggiBaris;
    this.turun(8);
  }

  /** Catatan kecil di bawah grafik. */
  catatanGrafik(teks: string): void {
    this.teks(MARGIN, this.posisi, teks, { ukuran: 7.5, warna: WARNA.faint });
    this.turun(12);
  }

  tabel(kolom: KolomTabel[], baris: string[][]): void {
    const bobot = kolom.reduce((n, k) => n + k.lebar, 0) || 1;
    const lebar = kolom.map((k) => (k.lebar / bobot) * ISI);
    const xKolom: number[] = [];
    let x = MARGIN;
    for (const w of lebar) {
      xKolom.push(x);
      x += w;
    }

    const gambarKepala = () => {
      this.pastikan(28);
      this.kotak(MARGIN, this.posisi - 15, ISI, 18, WARNA.aksenLembut);
      kolom.forEach((k, i) => {
        const judul = bungkusTeks(k.judul, lebar[i] - 8, 8, true)[0] ?? '';
        if (k.rata === 'kanan') {
          this.teksKanan(xKolom[i] + lebar[i] - 4, this.posisi - 10, judul, {
            ukuran: 8,
            tebal: true,
            warna: WARNA.aksen,
          });
        } else {
          this.teks(xKolom[i] + 4, this.posisi - 10, judul, {
            ukuran: 8,
            tebal: true,
            warna: WARNA.aksen,
          });
        }
      });
      this.turun(22);
    };

    gambarKepala();
    baris.forEach((isiBaris, indeks) => {
      const sel = kolom.map((k, i) => {
        const mentah = isiBaris[i] ?? '';
        const potong = bungkusTeks(mentah, lebar[i] - 8, 8.5);
        return potong.slice(0, 2);
      });
      const tinggiBaris = Math.max(...sel.map((s) => s.length)) * 10.5 + 8;
      if (this.posisi - tinggiBaris < BAWAH) {
        this.halamanBaru();
        gambarKepala();
      }
      if (indeks % 2 === 1) {
        this.kotak(MARGIN, this.posisi - tinggiBaris + 3, ISI, tinggiBaris, [0.972, 0.965, 0.945]);
      }
      kolom.forEach((k, i) => {
        const barisSel = sel[i];
        barisSel.forEach((teks, j) => {
          const y = this.posisi - 8 - j * 10.5;
          if (k.rata === 'kanan') {
            this.teksKanan(xKolom[i] + lebar[i] - 4, y, teks, { ukuran: 8.5, warna: WARNA.teks });
          } else {
            this.teks(xKolom[i] + 4, y, teks, { ukuran: 8.5, warna: WARNA.teks });
          }
        });
      });
      this.turun(tinggiBaris);
      this.garis(MARGIN, this.posisi + 3, MARGIN + ISI, this.posisi + 3);
    });
    this.turun(6);
  }

  wawasan(daftar: WawasanLaporan[], labelRekomendasi: string): void {
    daftar.forEach((w) => {
      this.pastikan(58);
      const warnaTingkat =
        w.tingkat === 'risiko' ? WARNA.risiko : w.tingkat === 'perhatian' ? WARNA.perhatian : WARNA.kuat;
      this.kotak(MARGIN, this.posisi - 1, 6, 6, warnaTingkat);
      const judul = bungkusTeks(w.judul, ISI - 14, 10.5, true);
      judul.forEach((baris, i) => {
        this.teks(MARGIN + 12, this.posisi - i * 12, baris, {
          ukuran: 10.5,
          tebal: true,
          warna: WARNA.teks,
        });
      });
      this.turun(judul.length * 12 + 2);
      for (const baris of bungkusTeks(w.uraian, ISI - 12, 9)) {
        this.pastikan(14);
        this.teks(MARGIN + 12, this.posisi, baris, { ukuran: 9, warna: WARNA.muted });
        this.turun(12);
      }
      this.pastikan(20);
      this.teks(MARGIN + 12, this.posisi, labelRekomendasi, {
        ukuran: 8.5,
        tebal: true,
        warna: WARNA.aksen,
      });
      this.turun(11);
      for (const baris of bungkusTeks(w.rekomendasi, ISI - 12, 9)) {
        this.pastikan(14);
        this.teks(MARGIN + 12, this.posisi, baris, { ukuran: 9, warna: WARNA.teks });
        this.turun(12);
      }
      this.turun(8);
    });
  }

  /** Render grafik sesuai jenisnya. */
  grafik(grafik: GrafikLaporan): void {
    if (grafik.item.length === 0) return;
    switch (grafik.jenis) {
      case 'bar':
        this.barHorizontal(grafik.item, ISI, 13, 150);
        break;
      case 'donut':
        this.donut(grafik.item, 118);
        break;
      case 'garis':
        this.garisTren(grafik.item, 96);
        break;
      case 'progress':
        this.progressBar(grafik.item, 90);
        break;
      default:
        break;
    }
    if (grafik.catatan) this.catatanGrafik(grafik.catatan);
  }

  /** Tutup dokumen: footer tiap halaman, lalu serialisasi PDF. */
  selesai(kaki: string): Uint8Array {
    const total = this.halaman.length;
    this.halaman.forEach((halaman, i) => {
      const y = 34;
      halaman.isi.push(
        `${rgb(WARNA.garis)} RG 0.6 w ${MARGIN} ${y + 12} m ${MARGIN + ISI} ${y + 12} l S`,
      );
      halaman.isi.push(
        `BT ${rgb(WARNA.faint)} rg /F1 8 Tf 1 0 0 1 ${MARGIN} ${y} Tm (${escapePdf(kaki)}) Tj ET`,
      );
      const nomor = `Halaman ${i + 1} / ${total}`;
      halaman.isi.push(
        `BT ${rgb(WARNA.faint)} rg /F1 8 Tf 1 0 0 1 ${(MARGIN + ISI - lebarTeks(nomor, 8)).toFixed(
          2,
        )} ${y} Tm (${escapePdf(nomor)}) Tj ET`,
      );
    });

    const objek: string[] = [];
    const kids = this.halaman.map((_, i) => `${5 + i * 2} 0 R`);
    objek[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objek[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${this.halaman.length} >>`;
    objek[3] =
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objek[4] =
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    this.halaman.forEach((halaman, i) => {
      const nomorHalaman = 5 + i * 2;
      const nomorIsi = nomorHalaman + 1;
      const isi = halaman.isi.join('\n');
      objek[nomorHalaman] =
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LEBAR} ${TINGGI}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${nomorIsi} 0 R >>`;
      objek[nomorIsi] = `<< /Length ${isi.length} >>\nstream\n${isi}\nendstream`;
    });

    let keluaran = '%PDF-1.4\n';
    const offset: number[] = [];
    for (let n = 1; n < objek.length; n++) {
      offset[n] = keluaran.length;
      keluaran += `${n} 0 obj\n${objek[n]}\nendobj\n`;
    }
    const awalXref = keluaran.length;
    keluaran += `xref\n0 ${objek.length}\n0000000000 65535 f \n`;
    for (let n = 1; n < objek.length; n++) {
      keluaran += `${String(offset[n]).padStart(10, '0')} 00000 n \n`;
    }
    keluaran += `trailer\n<< /Size ${objek.length} /Root 1 0 R >>\nstartxref\n${awalXref}\n%%EOF`;

    const byte = new Uint8Array(keluaran.length);
    for (let i = 0; i < keluaran.length; i++) byte[i] = keluaran.charCodeAt(i) & 0xff;
    return byte;
  }
}

/**
 * Render isi laporan menjadi dokumen.
 *
 * Fungsi internal: dipakai dua-pass oleh `buatPdfLaporan`.
 *
 * @param isi Isi laporan.
 * @param petaHalaman Callback pencatat nomor halaman tiap bagian.
 */
function renderIsi(isi: IsiLaporan, petaHalaman?: (kunci: string, halaman: number) => void): Dokumen {
  const dokumen = new Dokumen();
  dokumen.kop(isi.judul, isi.subjudul, isi.meta);

  // Daftar isi — pada halaman tersendiri supaya pembaca punya peta laporan.
  if (isi.daftarIsi && isi.daftarIsi.length > 0) {
    // Kop memenuhi halaman sampul; daftar isi pindah ke halaman berikutnya.
    dokumen.halamanBaruPublik();
    if (isi.judulDaftarIsi) dokumen.judulBagian(isi.judulDaftarIsi);
    dokumen.daftarIsi(isi.daftarIsi);
    // Isi laporan dimulai di halaman baru lagi agar daftar isi berdiri sendiri.
    dokumen.halamanBaruPublik();
  }

  if (isi.kpi && isi.kpi.length > 0) {
    if (petaHalaman) petaHalaman('ringkasan', dokumen.nomorHalaman);
    if (isi.judulRingkasan) dokumen.judulBagian(isi.judulRingkasan);
    dokumen.kotakKpi(isi.kpi);
  } else if (isi.ringkasan.length > 0) {
    if (petaHalaman) petaHalaman('ringkasan', dokumen.nomorHalaman);
    if (isi.judulRingkasan) dokumen.judulBagian(isi.judulRingkasan);
    dokumen.ringkasan(isi.ringkasan);
  }

  for (const bagian of isi.bagian) {
    if (bagian.kunci && petaHalaman) petaHalaman(bagian.kunci, dokumen.nomorHalaman);
    if (bagian.halamanBaru) dokumen.halamanBaruPublik();
    if (bagian.kop) {
      dokumen.kopBagian(bagian.kop.judul, bagian.kop.subjudul, bagian.kop.meta);
    }
    dokumen.judulBagian(bagian.judul);
    for (const paragraf of bagian.paragraf ?? []) dokumen.paragraf(paragraf);
    if (bagian.grafik) dokumen.grafik(bagian.grafik);
    if (bagian.tabel && bagian.tabel.baris.length > 0) {
      dokumen.tabel(bagian.tabel.kolom, bagian.tabel.baris);
    }
  }
  if (isi.wawasan.length > 0) {
    if (petaHalaman) petaHalaman('wawasan', dokumen.nomorHalaman);
    if (isi.judulWawasan) dokumen.judulBagian(isi.judulWawasan);
    dokumen.wawasan(isi.wawasan, isi.labelRekomendasi);
  }
  if (isi.catatan.length > 0) {
    if (petaHalaman) petaHalaman('catatan', dokumen.nomorHalaman);
    if (isi.judulCatatan) dokumen.judulBagian(isi.judulCatatan);
    for (const catatan of isi.catatan) dokumen.paragraf(`• ${catatan}`, { ukuran: 8.5, warna: WARNA.muted });
  }
  return dokumen;
}

/**
 * Bangun berkas PDF laporan dari data yang sudah diterjemahkan.
 *
 * Bila laporan punya daftar isi, render dilakukan dua-pass:
 * pass pertama mengukur nomor halaman tiap bagian, pass kedua menulis
 * nomor halaman itu ke daftar isi. Tanpa cara ini nomor halaman pada
 * daftar isi hanya tebakan.
 *
 * @param isi Isi laporan.
 */
export function buatPdfLaporan(isi: IsiLaporan): Uint8Array {
  // Pass 1 — ukur nomor halaman tiap bagian (bila daftar isi tersedia).
  if (!isi.daftarIsi || isi.daftarIsi.length === 0) {
    return renderIsi(isi).selesai(isi.kaki);
  }

  const peta = new Map<string, number>();
  renderIsi(isi, (kunci, halaman) => {
    if (!peta.has(kunci)) peta.set(kunci, halaman);
  });

  // Pass 2 — tulis nomor halaman yang terukur ke daftar isi.
  const daftarIsi = isi.daftarIsi.map((item) => {
    const halaman = peta.get(item.kunci ?? '');
    return { ...item, halaman: halaman ? String(halaman) : '-' };
  });

  return renderIsi({ ...isi, daftarIsi }).selesai(isi.kaki);
}
