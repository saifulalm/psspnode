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
}

export type TingkatLaporan = 'risiko' | 'perhatian' | 'kuat';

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

/** Bangun berkas PDF laporan dari data yang sudah diterjemahkan. */
export function buatPdfLaporan(isi: IsiLaporan): Uint8Array {
  const dokumen = new Dokumen();
  dokumen.kop(isi.judul, isi.subjudul, isi.meta);
  if (isi.ringkasan.length > 0) {
    dokumen.judulBagian(isi.judulRingkasan);
    dokumen.ringkasan(isi.ringkasan);
  }
  for (const bagian of isi.bagian) {
    dokumen.judulBagian(bagian.judul);
    for (const paragraf of bagian.paragraf ?? []) dokumen.paragraf(paragraf);
    if (bagian.tabel && bagian.tabel.baris.length > 0) {
      dokumen.tabel(bagian.tabel.kolom, bagian.tabel.baris);
    }
  }
  if (isi.wawasan.length > 0) {
    dokumen.judulBagian(isi.judulWawasan);
    dokumen.wawasan(isi.wawasan, isi.labelRekomendasi);
  }
  if (isi.catatan.length > 0) {
    dokumen.judulBagian(isi.judulCatatan);
    for (const catatan of isi.catatan) dokumen.paragraf(`• ${catatan}`, { ukuran: 8.5, warna: WARNA.muted });
  }
  return dokumen.selesai(isi.kaki);
}
