/**
 * Susun & bangun PDF invoice dari data baris `pembayaran`.
 *
 * Berdiri di atas generator PDF R23 (`laporanPdf.ts`) — tanpa dependensi
 * baru, dan karena dibangun di klien, seluruh label otomatis mengikuti
 * bahasa aktif (Indonesia / English).
 *
 * Dua dokumen dihasilkan:
 * - `susunIsiInvoicePdf` — satu invoice lengkap (dipakai tombol
 *   "Unduh Invoice" per baris).
 * - `susunIsiRekapInvoicePdf` — PDF gabungan: sampul + KPI agregat +
 *   tabel rekap + satu bagian per invoice (dipakai "Unduh Semua").
 */
import {
  buatPdfLaporan,
  type BagianLaporan,
  type IsiLaporan,
  type KotakKpi,
} from '../analysis/laporanPdf';
import { formatTanggalBahasa, type Bahasa, type KunciTerjemah } from '../../i18n/kamus';

/** Bentuk ringkas rincian invoice (dari `GET /api/pembayaran/:id/rincian`). */
export interface RincianInvoicePdf {
  tersedia: boolean;
  sumber: string | null;
  currency: string;
  charges: number | null;
  credits: number | null;
  balance: number | null;
  total: number | null;
  jenis: 'charges' | 'balance' | null;
  total_invoice: number | null;
  statement_date: string | null;
  due_date: string | null;
  due_date_text: string | null;
  invoice_number: string | null;
  semester: string | null;
  student_name: string | null;
}

/** Bentuk baris pembayaran yang dipakai penyusun invoice. */
export interface BarisInvoicePdf {
  id: number;
  siswa_id: number;
  tahun_akademik: number | null;
  semester: string | null;
  jenjang: string | null;
  nama_siswa: string | null;
  provinsi: string | null;
  kabkota: string | null;
  transcript_link: string | null;
  tanggal_rilis_transcript: string | null;
  invoice_link: string | null;
  tanggal_rilis_invoice: string | null;
  total_invoice: number | null;
  keterangan_invoice: string | null;
  tanggal_pembayaran: string | null;
  bukti_pembayaran: string | null;
  status_pembayaran: string | null;
  aktif_record: boolean;
  dientry_oleh: string | null;
  siswa?: {
    nama?: string | null;
    provinsi?: string | null;
    kabkota?: string | null;
    nik?: string | null;
    email?: string | null;
    notelp?: string | null;
    jkelamin?: string | null;
  } | null;
}

/** Fungsi terjemah (pola sama dengan `useI18n`). */
export type Terjemah = (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string;

/** Nilai kosong yang dipakai seragam di seluruh PDF invoice. */
const KOSONG = '—';

/** Tanda untuk nilai yang tak terbaca dari berkas invoice. */
function tandaTakTerbaca(t: Terjemah): string {
  return t('bayar.pdf.tidakTerbaca');
}

/**
 * Format nominal rupiah (IDR) mengikuti bahasa aktif.
 *
 * Angka tak terbaca (null / NaN) menjadi tanda pisah, bukan "Rp 0" —
 * "Rp 0" disalahartikan sebagai invoice tanpa tagihan.
 */
export function formatNominal(
  nilai: number | null | undefined,
  bahasa: Bahasa,
): string {
  if (nilai === null || nilai === undefined) return KOSONG;
  const angka = Number(nilai);
  if (Number.isNaN(angka)) return KOSONG;
  return new Intl.NumberFormat(bahasa === 'en' ? 'en-US' : 'id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(angka);
}

/**
 * Format nominal mata uang yang tertera pada invoice (biasanya USD).
 *
 * Mata uang tak dikenal dipakai apa adanya supaya `Intl` tak melempar.
 */
export function formatMataUang(
  nilai: number | null | undefined,
  currency: string,
  bahasa: Bahasa,
): string {
  if (nilai === null || nilai === undefined) return KOSONG;
  const angka = Number(nilai);
  if (Number.isNaN(angka)) return KOSONG;
  // Mata uang dolar lazim ditulis dengan pemisah ribuan koma
  // ("US$10,891.00") — format id-ID ("US$10.891,00") membingungkan
  // pembaca karena titik terbaca sebagai pemisah ribuan.
  const kode = (currency || 'USD').toUpperCase();
  const locale = kode === 'USD' || kode === 'EUR' || kode === 'GBP' ? 'en-US' : bahasa === 'en' ? 'en-US' : 'id-ID';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: kode,
      maximumFractionDigits: 2,
    }).format(angka);
  } catch {
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(angka);
  }
}

/** Format tanggal ISO mengikuti bahasa; nilai kosong jadi tanda pisah. */
export function formatTanggal(
  nilai: string | null | undefined,
  bahasa: Bahasa,
): string {
  if (!nilai) return KOSONG;
  const teks = formatTanggalBahasa(nilai, bahasa);
  return teks === '—' ? KOSONG : teks;
}

/** Nama berkas dari path relatif / URL absolut. */
export function namaBerkas(nilai: string | null | undefined): string {
  if (!nilai) return KOSONG;
  const potong = String(nilai).split(/[?#]/)[0].split('/').pop() ?? '';
  return potong || KOSONG;
}

/** Label status pembayaran — nilai enum legacy dipertahankan apa adanya. */
function labelStatus(status: string | null | undefined): string {
  if (!status) return KOSONG;
  // Enum DB = nilai legacy persis ("Belum Dibayar" / "Siap Dibayar" /
  // "Sudah Dibayar"). Nilainya tak diterjemahkan supaya identik dengan
  // filter di layar — menerjemahkannya akan merusak kecocokan filter.
  return status;
}

/** Nama peserta, jatuh ke relasi `siswa` bila snapshot kosong. */
function namaPeserta(baris: BarisInvoicePdf): string {
  return baris.nama_siswa ?? baris.siswa?.nama ?? KOSONG;
}

/**
 * Baris label–nilai untuk tabel detail.
 *
 * Nilai kosong (null / string kosong) dibuang supaya tabel tak penuh
 * baris "—". Nilai `false` tetap ditampilkan (mis. "Aktif Record").
 */
function barisDetail(
  t: Terjemah,
  pasang: Array<[KunciTerjemah, string | null | undefined]>,
): Array<[string, string]> {
  return pasang
    .filter(([, nilai]) => nilai !== null && nilai !== undefined && nilai !== '')
    .map(([kunci, nilai]) => [t(kunci), nilai as string]);
}

/** Kotak KPI ringkas satu invoice. */
function kpiInvoice(
  baris: BarisInvoicePdf,
  rincian: RincianInvoicePdf | undefined,
  t: Terjemah,
  bahasa: Bahasa,
): KotakKpi[] {
  const takTerbaca = tandaTakTerbaca(t);
  const currency = rincian?.currency ?? 'USD';

  return [
    {
      label: t('bayar.pdf.kpiTotalInvoice'),
      nilai: formatNominal(baris.total_invoice, bahasa),
      satuan:
        baris.total_invoice !== null && baris.total_invoice !== undefined
          ? t('bayar.pdf.satuanKolomDb')
          : '',
    },
    {
      label: t('bayar.pdf.kpiTagihan'),
      nilai: rincian?.charges != null ? formatMataUang(rincian.charges, currency, bahasa) : takTerbaca,
      satuan: currency,
    },
    {
      label: t('bayar.pdf.kpiKredit'),
      nilai: rincian?.credits != null ? formatMataUang(rincian.credits, currency, bahasa) : takTerbaca,
      satuan: currency,
    },
    {
      label: t('bayar.pdf.kpiSisa'),
      nilai: rincian?.balance != null ? formatMataUang(rincian.balance, currency, bahasa) : takTerbaca,
      satuan: currency,
    },
    {
      label: t('bayar.pdf.kpiStatus'),
      nilai: labelStatus(baris.status_pembayaran),
      satuan: t('bayar.pdf.satuanStatus'),
    },
    {
      label: t('bayar.pdf.kpiJatuhTempo'),
      nilai:
        rincian?.due_date_text ||
        (rincian?.due_date ? formatTanggal(rincian.due_date, bahasa) : takTerbaca),
      satuan: rincian?.due_date_text ? t('bayar.pdf.satuanJatuhTempoTeks') : currency,
    },
  ];
}

/**
 * Susun isi PDF satu invoice.
 *
 * @param baris Baris pembayaran.
 * @param rincian Rincian dari invoice PDF (boleh `undefined`).
 * @param t Fungsi terjemah.
 * @param bahasa Bahasa aktif.
 */
export function susunIsiInvoicePdf(
  baris: BarisInvoicePdf,
  rincian: RincianInvoicePdf | undefined,
  t: Terjemah,
  bahasa: Bahasa,
): IsiLaporan {
  const currency = rincian?.currency ?? 'USD';
  const takTerbaca = tandaTakTerbaca(t);

  // Invoice bisa terbaca sebagian: misalnya hanya "balance" yang terbaca
  // sementara "charges" & "credits" kosong. Catatan metodologi harus
  // membedakan kedua kasus — jangan menulis "tidak terbaca" padahal
  // sebagian angka sudah terbaca.
  const terbacaSebagian =
    rincian?.tersedia === true &&
    (rincian.charges !== null ||
      rincian.credits !== null ||
      rincian.balance !== null);

  // Identitas peserta — dari snapshot baris, jatuh ke relasi `siswa`.
  const identitas = barisDetail(t, [
    ['bayar.pdf.kolomNama', namaPeserta(baris)],
    ['bayar.pdf.kolomNik', baris.siswa?.nik],
    ['bayar.pdf.kolomGender', baris.siswa?.jkelamin],
    ['bayar.pdf.kolomProvinsi', baris.provinsi ?? baris.siswa?.provinsi],
    ['bayar.pdf.kolomKabkota', baris.kabkota ?? baris.siswa?.kabkota],
    ['bayar.pdf.kolomEmail', baris.siswa?.email],
    ['bayar.pdf.kolomTelepon', baris.siswa?.notelp],
    ['bayar.pdf.kolomJenjang', baris.jenjang],
    ['bayar.pdf.kolomTahunAkademik', baris.tahun_akademik ? String(baris.tahun_akademik) : null],
    ['bayar.pdf.kolomSemester', baris.semester],
  ]);

  // Rincian yang dibaca dari berkas invoice asli.
  const rincianBaris = barisDetail(t, [
    ['bayar.pdf.kolomNomorInvoice', rincian?.invoice_number],
    ['bayar.pdf.kolomSemesterInvoice', rincian?.semester],
    ['bayar.pdf.kolomNamaMahasiswa', rincian?.student_name],
    ['bayar.pdf.kolomTanggalTerbit', rincian?.statement_date ? formatTanggal(rincian.statement_date, bahasa) : null],
    ['bayar.pdf.kolomJatuhTempo', rincian?.due_date_text || (rincian?.due_date ? formatTanggal(rincian.due_date, bahasa) : null)],
    ['bayar.pdf.kolomMataUang', currency],
    ['bayar.pdf.kolomSumber', rincian?.sumber],
  ]);

  // Dokumen & administrasi.
  const administrasi = barisDetail(t, [
    ['bayar.pdf.kolomDokumenInvoice', baris.invoice_link ? namaBerkas(baris.invoice_link) : null],
    ['bayar.pdf.kolomDokumenTranskrip', baris.transcript_link ? namaBerkas(baris.transcript_link) : null],
    ['bayar.pdf.kolomBuktiPembayaran', baris.bukti_pembayaran ? namaBerkas(baris.bukti_pembayaran) : null],
    ['bayar.pdf.kolomRilisInvoice', baris.tanggal_rilis_invoice ? formatTanggal(baris.tanggal_rilis_invoice, bahasa) : null],
    ['bayar.pdf.kolomRilisTranskrip', baris.tanggal_rilis_transcript ? formatTanggal(baris.tanggal_rilis_transcript, bahasa) : null],
    ['bayar.pdf.kolomTanggalBayar', baris.tanggal_pembayaran ? formatTanggal(baris.tanggal_pembayaran, bahasa) : null],
    ['bayar.pdf.kolomKeterangan', baris.keterangan_invoice],
    ['bayar.pdf.kolomDientryOleh', baris.dientry_oleh],
    [
      'bayar.pdf.kolomAktifRecord',
      baris.aktif_record ? t('bayar.pdf.ya') : t('bayar.pdf.tidak'),
    ],
  ]);

  const meta = [
    t('bayar.pdf.metaTahunAkademik', {
      tahun: baris.tahun_akademik ? String(baris.tahun_akademik) : takTerbaca,
    }),
    t('bayar.pdf.metaSemester', { semester: baris.semester ?? takTerbaca }),
    t('bayar.pdf.metaWilayah', {
      provinsi: baris.provinsi ?? baris.siswa?.provinsi ?? takTerbaca,
      kabkota: baris.kabkota ?? baris.siswa?.kabkota ?? takTerbaca,
    }),
  ];

  return {
    judul: t('bayar.pdf.judul'),
    subjudul: t('bayar.pdf.subjudul', { nama: namaPeserta(baris) }),
    meta,
    judulRingkasan: t('bayar.pdf.judulRingkasan'),
    judulWawasan: '',
    labelRekomendasi: '',
    judulCatatan: t('bayar.pdf.judulCatatan'),
    ringkasan: [],
    kpi: kpiInvoice(baris, rincian, t, bahasa),
    bagian: [
      {
        judul: t('bayar.pdf.bagianIdentitas'),
        kunci: 'identitas',
        tabel: {
          kolom: [
            { judul: t('bayar.pdf.kolomLabel'), lebar: 2 },
            { judul: t('bayar.pdf.kolomNilai'), lebar: 3 },
          ],
          baris: identitas,
        },
      },
      {
        judul: t('bayar.pdf.bagianRincian'),
        kunci: 'rincian',
        paragraf: rincian?.tersedia
          ? [t('bayar.pdf.catatanTerbaca', { sumber: rincian.sumber ?? t('bayar.pdf.sumberTidakDiketahui') })]
          : [t('bayar.pdf.catatanTidakTerbaca')],
        tabel: {
          kolom: [
            { judul: t('bayar.pdf.kolomLabel'), lebar: 2 },
            { judul: t('bayar.pdf.kolomNilai'), lebar: 3 },
          ],
          baris: rincianBaris,
        },
      },
      {
        judul: t('bayar.pdf.bagianAdministrasi'),
        kunci: 'administrasi',
        tabel: {
          kolom: [
            { judul: t('bayar.pdf.kolomLabel'), lebar: 2 },
            { judul: t('bayar.pdf.kolomNilai'), lebar: 3 },
          ],
          baris: administrasi,
        },
      },
    ],
    wawasan: [],
    catatan: [
      t('bayar.pdf.catatanAngka'),
      ...(terbacaSebagian
        ? [t('bayar.pdf.catatanSebagianTerbaca')]
        : [t('bayar.pdf.catatanTidakTerbaca')]),
      t('bayar.pdf.catatanSumber'),
    ],
    kaki: t('bayar.pdf.kaki', { nama: namaPeserta(baris) }),
  };
}

/** Bangun PDF satu invoice. */
export function buatPdfInvoice(
  baris: BarisInvoicePdf,
  rincian: RincianInvoicePdf | undefined,
  t: Terjemah,
  bahasa: Bahasa,
): Uint8Array {
  return buatPdfLaporan(susunIsiInvoicePdf(baris, rincian, t, bahasa));
}

/**
 * Susun isi PDF rekap gabungan beberapa invoice.
 *
 * @param baris Daftar baris yang akan dipaketkan.
 * @param rincian Peta id → rincian invoice (boleh kosong).
 * @param t Fungsi terjemah.
 * @param bahasa Bahasa aktif.
 * @param konteks Konteks dokumen (filter aktif, waktu unduh).
 */
export function susunIsiRekapInvoicePdf(
  baris: BarisInvoicePdf[],
  rincian: Map<number, RincianInvoicePdf>,
  t: Terjemah,
  bahasa: Bahasa,
  konteks: { filter: string; waktu: string },
): IsiLaporan {
  const takTerbaca = tandaTakTerbaca(t);

  const total = baris.length;
  const sudah = baris.filter((b) => b.status_pembayaran === 'Sudah Dibayar').length;
  const siap = baris.filter((b) => b.status_pembayaran === 'Siap Dibayar').length;
  const belum = baris.filter((b) => b.status_pembayaran === 'Belum Dibayar').length;
  const nominal = baris.reduce((n, b) => n + (b.total_invoice ?? 0), 0);
  const nominalTerbayar = baris
    .filter((b) => b.status_pembayaran === 'Sudah Dibayar')
    .reduce((n, b) => n + (b.total_invoice ?? 0), 0);
  // Kalau tak satu pun baris punya nominal, jangan tulis "Rp 0" — itu
  // disalahartikan sebagai "invoice bernilai nol", bukan "belum diisi".
  const adaNominal = baris.some((b) => b.total_invoice !== null && b.total_invoice !== undefined);
  const adaNominalTerbayar = baris.some(
    (b) =>
      b.status_pembayaran === 'Sudah Dibayar' &&
      b.total_invoice !== null &&
      b.total_invoice !== undefined,
  );

  const kpi: KotakKpi[] = [
    { label: t('bayar.pdf.kpiJumlahInvoice'), nilai: String(total), satuan: t('bayar.pdf.satuanDokumen') },
    {
      label: t('bayar.pdf.kpiTotalNilai'),
      nilai: adaNominal ? formatNominal(nominal, bahasa) : t('bayar.pdf.belumTerisi'),
      satuan: adaNominal ? t('bayar.pdf.satuanNilaiInvoice') : '',
    },
    { label: t('bayar.pdf.kpiSudahDibayar'), nilai: String(sudah), satuan: t('bayar.pdf.satuanDokumen') },
    { label: t('bayar.pdf.kpiSiapDibayar'), nilai: String(siap), satuan: t('bayar.pdf.satuanDokumen') },
    { label: t('bayar.pdf.kpiBelumDibayar'), nilai: String(belum), satuan: t('bayar.pdf.satuanDokumen') },
    {
      label: t('bayar.pdf.kpiNilaiTerbayar'),
      nilai: adaNominalTerbayar ? formatNominal(nominalTerbayar, bahasa) : t('bayar.pdf.belumTerisi'),
      satuan: adaNominalTerbayar ? t('bayar.pdf.satuanNilaiInvoice') : '',
    },
  ];

  // Tabel rekap: satu baris per invoice.
  const rekapBaris = baris.map((b) => [
    namaPeserta(b),
    b.tahun_akademik ? String(b.tahun_akademik) : KOSONG,
    b.semester ?? KOSONG,
    b.jenjang ?? KOSONG,
    labelStatus(b.status_pembayaran),
    formatNominal(b.total_invoice, bahasa),
    b.tanggal_pembayaran ? formatTanggal(b.tanggal_pembayaran, bahasa) : KOSONG,
  ]);

  // Satu bagian per invoice, masing-masing dengan kop sendiri.
  const bagian: BagianLaporan[] = baris.map((b, index) => {
    const isiSatu = susunIsiInvoicePdf(b, rincian.get(b.id), t, bahasa);
    const detail = isiSatu.bagian.find((bagianItem) => bagianItem.kunci === 'identitas');
    const administrasi = isiSatu.bagian.find((bagianItem) => bagianItem.kunci === 'administrasi');
    const ringkas = isiSatu.kpi ?? [];

    return {
      judul: t('bayar.pdf.bagianInvoice', { nomor: index + 1, nama: namaPeserta(b) }),
      kunci: `invoice-${b.id}`,
      halamanBaru: true,
      kop: {
        judul: t('bayar.pdf.kopInvoice', { nama: namaPeserta(b) }),
        subjudul: t('bayar.pdf.kopInvoiceSub', {
          tahun: b.tahun_akademik ? String(b.tahun_akademik) : takTerbaca,
          semester: b.semester ?? takTerbaca,
        }),
        meta: [
          t('bayar.pdf.kopInvoiceMeta', {
            status: labelStatus(b.status_pembayaran),
            total: formatNominal(b.total_invoice, bahasa),
          }),
        ],
      },
      tabel: {
        kolom: [
          { judul: t('bayar.pdf.kolomLabel'), lebar: 2 },
          { judul: t('bayar.pdf.kolomNilai'), lebar: 3 },
        ],
        baris: [
          ...ringkas.map((k) => [
            k.label,
            k.satuan ? `${k.nilai} · ${k.satuan}` : k.nilai,
          ]),
          ...(detail?.tabel?.baris ?? []),
          ...(administrasi?.tabel?.baris ?? []),
        ],
      },
    };
  });

  return {
    judul: t('bayar.pdf.judulRekap'),
    subjudul: t('bayar.pdf.subjudulRekap', { total }),
    meta: [
      t('bayar.pdf.metaFilter', { filter: konteks.filter }),
      t('bayar.pdf.metaWaktu', { waktu: konteks.waktu }),
    ],
    judulRingkasan: t('bayar.pdf.judulRingkasan'),
    judulWawasan: '',
    labelRekomendasi: '',
    judulCatatan: t('bayar.pdf.judulCatatan'),
    ringkasan: [],
    kpi,
    judulDaftarIsi: t('bayar.pdf.judulDaftarIsi'),
    daftarIsi: [
      {
        nomor: '1',
        judul: t('bayar.pdf.bagianRekap'),
        halaman: '?',
        kunci: 'rekap',
      },
      ...baris.map((b, index) => ({
        nomor: String(index + 2),
        judul: t('bayar.pdf.bagianInvoice', { nomor: index + 1, nama: namaPeserta(b) }),
        halaman: '?',
        kunci: `invoice-${b.id}`,
      })),
    ],
    bagian: [
      {
        judul: t('bayar.pdf.bagianRekap'),
        kunci: 'rekap',
        tabel: {
          // Header tabel rekap memakai label PENDEK — lebar kolom tak
          // cukup untuk "Th. Akademik"/"Tanggal bayar", sehingga teks
          // terpotong ("Th.", "Tanggal") dan tak terbaca utuh.
          kolom: [
            { judul: t('bayar.pdf.kolomNama'), lebar: 3 },
            { judul: t('bayar.pdf.rekapKolomTahun'), lebar: 1, rata: 'kanan' },
            { judul: t('bayar.pdf.kolomSemester'), lebar: 1 },
            { judul: t('bayar.pdf.kolomJenjang'), lebar: 1 },
            { judul: t('bayar.pdf.kolomStatus'), lebar: 1 },
            { judul: t('bayar.pdf.rekapKolomTotal'), lebar: 1, rata: 'kanan' },
            { judul: t('bayar.pdf.rekapKolomTanggal'), lebar: 1 },
          ],
          baris: rekapBaris,
        },
      },
      ...bagian,
    ],
    wawasan: [],
    catatan: [
      t('bayar.pdf.catatanAngka'),
      t('bayar.pdf.catatanTidakTerbaca'),
      t('bayar.pdf.catatanSumber'),
    ],
    kaki: t('bayar.pdf.kakiRekap', { total }),
  };
}

/** Bangun PDF rekap gabungan. */
export function buatPdfRekapInvoice(
  baris: BarisInvoicePdf[],
  rincian: Map<number, RincianInvoicePdf>,
  t: Terjemah,
  bahasa: Bahasa,
  konteks: { filter: string; waktu: string },
): Uint8Array {
  return buatPdfLaporan(susunIsiRekapInvoicePdf(baris, rincian, t, bahasa, konteks));
}

/**
 * Nama berkas unduhan — tanpa karakter yang tak sah di filesystem.
 *
 * @param id Id baris pembayaran.
 * @param nama Nama peserta.
 * @param bahasa Bahasa aktif (dipakai untuk label bercampur).
 */
export function namaBerkasInvoice(
  id: number,
  nama: string | null | undefined,
  bahasa: Bahasa,
): string {
  const bersih = String(nama ?? '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .toLowerCase()
    .slice(0, 48);
  const prefiks = bahasa === 'en' ? 'invoice' : 'invoice';
  return `${prefiks}-${bersih || id}-${id}.pdf`;
}

/** Nama berkas unduhan PDF rekap. */
export function namaBerkasRekap(jumlah: number, bahasa: Bahasa): string {
  const prefiks = bahasa === 'en' ? 'invoice-summary' : 'rekap-invoice';
  return `${prefiks}-${jumlah}.pdf`;
}
