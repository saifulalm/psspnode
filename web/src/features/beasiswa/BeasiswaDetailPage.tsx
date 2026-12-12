import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, Grid, LinearProgress, Tab, Tabs, Typography } from '@mui/material';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernCard } from '../../components/modern/ModernCard';
import { ModernInfoRow } from '../../components/modern/ModernInfoRow';
import { ModernStatusChip } from '../../components/modern/ModernStatusChip';
import { ModernJenjangChip } from '../../components/modern/ModernJenjangChip';
import { apiGet, apiUpload } from '../../api/client';
import { MODERN } from '../../theme/modernTokens';
import { LEGACY_SIZE } from '../../theme/legacyTokens';
import { ProfilFoto } from './ProfilFoto';
import { BarisDetail } from './BarisDetail';
import { BerkasLink, BarisBerkas } from './BerkasLink';
import { RincianBiaya, formatUang, tagihanTerbaca, useRincianPembayaran } from './RincianBiaya';
import { KepalaKelompok, RingkasanJenjang } from './RingkasanJenjang';
import {
  kelompokkanBerkasPerJenjang,
  kelompokkanPerJenjang,
  petunjukJenjangDariBerkas,
  rentangTahun,
  tahunAkademik,
} from './riwayatJenjang';
import {
  gabungIdentitas,
  hitungKelengkapan,
  ringkasAkademik,
  type NilaiBersumber,
} from './profilLengkap';
import { tautanBerkas } from '../../lib/tautanBerkas';
import type { BeasiswaBaris } from './BeasiswaDetailDrawer';
import { gelarRingkas, kodeJenjang } from '../../lib/jenjang';
import { RUTE } from '../../lib/rute';

/**
 * Halaman profil Beasiswa (R15) — PENUH, bukan drawer.
 *
 * Sebelum R15 detail peserta dibuka lewat drawer 560px di sisi kanan —
 * persis "sidebar" yang dikeluhkan user. Sekarang jadi halaman penuh:
 * kartu identitas (foto + field) di kiri, tiga tab di kanan. Paritas
 * dengan legacy `/beasiswa/view/1` yang punya kartu Biodata + tabs.
 *
 * Tiga tab:
 * 1. Beasiswa — detail per jenjang (S1/S2/S3).
 * 2. Arsip & Dokumen — KTP, FERPA, transkrip, invoice (endpoint R15).
 * 3. Transkrip & Invoice — transaksi pembayaran.
 */

/** Bentuk baris dokumen dari `GET /api/siswa/:id/dokumen`. */
interface DokumenSiswa {
  id: number;
  ktp: string | null;
  ferpa: string | null;
  i20: string | null;
  passport: string | null;
  visa: string | null;
  surat_sponsor: string | null;
  panduan_kurikulum: string | null;
  tahun_akademik: string | null;
  jenjang: string | null;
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

/** Bentuk baris pembayaran dari `GET /api/pembayaran?siswa_id=`. */
interface PembayaranSiswa {
  id: number;
  tahun_akademik: number | string | null;
  semester: string | null;
  jenjang: string | null;
  tanggal_rilis_transcript: string | null;
  tanggal_rilis_invoice: string | null;
  total_invoice: number | string | null;
  bukti_pembayaran: string | null;
  status_pembayaran: string | null;
  invoice_link: string | null;
  transcript_link: string | null;
  keterangan_invoice: string | null;
  tanggal_pembayaran: string | null;
  /** Ketersediaan berkas di server — `false` = data ada, file tidak ikut termigrasi. */
  berkas?: { invoice: boolean; transcript: boolean; bukti: boolean } | null;
}

/** Bentuk baris unggahan dari `GET /api/siswa/:id/unggahan`. */
interface UnggahanSiswa {
  id: number;
  tipe: string;
  jenjang: string | null;
  tahun_akademik: number | null;
  semester: string | null;
  nama_berkas: string;
  nama_asli: string | null;
  tipe_berkas: string | null;
  ukuran_berkas: number | null;
  tanggal_terbit: string | null;
  tanggal_kadaluarsa: string | null;
  status: string | null;
  catatan: string | null;
  ip: number | null;
  ipk: number | null;
  diunggah_pada: string | null;
}

/** Props BeasiswaDetailPage. */
export interface BeasiswaDetailPageProps {
  /** Id peserta yang profilnya dibuka. */
  siswaId: number;
}

/**
 * Ambil array dari respons API — server bisa mengirim array langsung
 * atau dibungkus `{ data: [...] }`.
 *
 * @param data Nilai respons yang sudah di-unwrap `data`.
 */
function sebagaiArray<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === 'object') {
    const bungkus = (data as { data?: unknown }).data;
    if (Array.isArray(bungkus)) return bungkus as T[];
  }

  return [];
}

/**
 * Keterangan asal nilai untuk baris info: "dari data beasiswa", "dari berkas
 * transkrip", atau null bila nilai kosong (tidak ada yang perlu dijelaskan).
 *
 * @param nilai Nilai bersumber hasil gabungan tabel.
 */
function asal(nilai: NilaiBersumber): string | null {
  return nilai.sumber ? `dari ${nilai.sumber}` : null;
}

/**
 * Format tanggal ISO menjadi tanggal lokal ringkas.
 *
 * @param nilai String ISO.
 */
function formatTanggal(nilai: string | null | undefined): string | null {
  if (!nilai) return null;

  const tanggal = new Date(nilai);
  if (Number.isNaN(tanggal.getTime())) return nilai;

  return tanggal.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Satu kartu transaksi semester: total tagihan, tanggal, keterangan,
 * tautan berkas, dan rincian biaya yang terbaca dari invoice.
 */
function KartuPembayaran({ bayar, mataUang }: { bayar: PembayaranSiswa; mataUang?: string | null }) {
  const rincian = useRincianPembayaran(bayar.id);
  const totalDb = bayar.total_invoice === null || bayar.total_invoice === '' ? null : Number(bayar.total_invoice);
  const totalValid = totalDb !== null && Number.isFinite(totalDb) ? totalDb : null;
  const mataUangAktif = mataUang ?? rincian.data?.currency ?? 'USD';
  const terbaca = tagihanTerbaca(rincian.data);
  const nilaiCadangan = totalValid === null && terbaca !== null ? formatUang(terbaca, mataUangAktif) : null;
  const sumber = totalValid !== null
    ? 'tercatat di data pembayaran'
    : terbaca !== null
      ? 'dibaca dari teks invoice PDF (Total Charges)'
      : rincian.data?.jenis === 'balance'
        ? 'invoice hanya menulis sisa tagihan (balance), bukan total tagihan'
        : rincian.data && !rincian.data.tersedia
          ? 'berkas invoice tidak ditemukan di server atau berupa hasil scan'
          : rincian.isLoading
            ? 'membaca invoice…'
            : 'Belum terbaca dari invoice — buka berkas PDF untuk melihat nominal';
  const petunjukJenjang = petunjukJenjangDariBerkas(bayar.invoice_link);
  const jenjangBerbeda = petunjukJenjang !== null && petunjukJenjang.kode !== (kodeJenjang(bayar.jenjang) ?? bayar.jenjang);

  return (
    <Box
      sx={{
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN.radius.card}px`,
        p: '14px',
      }}
    >
      <Box sx={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography component="span" sx={{ fontSize: '0.9375rem', fontWeight: 700, color: MODERN.text }}>
          <span>{bayar.tahun_akademik ?? 'Tahun belum tercatat'}</span>
          {' · '}
          <span>{bayar.semester ?? 'Semester belum tercatat'}</span>
        </Typography>
        <ModernJenjangChip value={bayar.jenjang} withDegree />
        <ModernStatusChip value={bayar.status_pembayaran} prefix="Status" />
      </Box>

      <BarisDetail
        label="Total Invoice"
        value={formatUang(totalValid, mataUangAktif) ?? nilaiCadangan}
        hint={sumber}
        labelWidth={168}
      />
      <BarisDetail label="Rilis Invoice" value={formatTanggal(bayar.tanggal_rilis_invoice)} labelWidth={168} />
      <BarisDetail label="Rilis Transkrip" value={formatTanggal(bayar.tanggal_rilis_transcript)} labelWidth={168} />
      <BarisDetail label="Tanggal Pembayaran" value={formatTanggal(bayar.tanggal_pembayaran)} labelWidth={168} />
      <BarisDetail label="Keterangan" value={bayar.keterangan_invoice} labelWidth={168} />

      {jenjangBerbeda ? (
        <Typography
          role="note"
          sx={{
            mt: '6px',
            px: '10px',
            py: '6px',
            borderRadius: '8px',
            border: `1px solid ${MODERN.warning}33`,
            background: MODERN.warningLight,
            color: '#92400E',
            fontSize: '0.75rem',
            lineHeight: 1.5,
          }}
        >
          Nama berkas invoice menyebut <strong>{petunjukJenjang.istilah}</strong> ({petunjukJenjang.kode}),
          sedangkan jenjang pada data transaksi <strong>{bayar.jenjang ?? 'tidak diisi'}</strong>. Perlu dicek
          di menu Pembayaran.
        </Typography>
      ) : null}

      <Box sx={{ mt: '10px', pt: '4px' }}>
        <BarisBerkas
          label={`Invoice${bayar.jenjang ? ` ${bayar.jenjang}` : ''}${bayar.semester || bayar.tahun_akademik ? ` · ${[bayar.tahun_akademik, bayar.semester].filter(Boolean).join(' · ')}` : ''}`}
          nilai={bayar.invoice_link}
          kosong="Invoice belum diunggah"
          tersedia={bayar.berkas?.invoice}
        />
        <BarisBerkas
          label={`Transkrip${bayar.jenjang ? ` ${bayar.jenjang}` : ''}${bayar.semester || bayar.tahun_akademik ? ` · ${[bayar.tahun_akademik, bayar.semester].filter(Boolean).join(' · ')}` : ''}`}
          nilai={bayar.transcript_link}
          kosong="Transkrip belum diunggah"
          tersedia={bayar.berkas?.transcript}
        />
        <BarisBerkas
          label="Bukti pembayaran"
          nilai={bayar.bukti_pembayaran}
          kosong="Belum diunggah"
          tersedia={bayar.berkas?.bukti}
        />
      </Box>

      <RincianBiaya id={bayar.id} invoiceLink={bayar.invoice_link} mataUang={mataUang} />
    </Box>
  );
}

/**
 * Halaman profil Beasiswa penuh.
 *
 * @param props Props komponen.
 */
export function BeasiswaDetailPage({ siswaId }: BeasiswaDetailPageProps) {
  const [tab, setTab] = useState(0);
  const [galatFoto, setGalatFoto] = useState<string | null>(null);
  const [mengunggahFoto, setMengunggahFoto] = useState(false);
  const queryClient = useQueryClient();

  async function unggahFoto(berkas: File | null | undefined) {
    if (!berkas) return;
    setGalatFoto(null);
    setMengunggahFoto(true);
    try {
      const form = new FormData();
      form.append('photo', berkas);
      await apiUpload(`/api/uploads/siswa/${siswaId}/photo`, form);
      await queryClient.invalidateQueries({ queryKey: ['halaman-siswa-beasiswa', siswaId] });
    } catch (error) {
      setGalatFoto(error instanceof Error ? error.message : 'Foto gagal diunggah');
    } finally {
      setMengunggahFoto(false);
    }
  }

  const beasiswaQuery = useQuery({
    // Key-nya dibedakan dari `BeasiswaDetailDrawer` yang memakai
    // `['siswa-beasiswa', id]`. Keduanya memanggil endpoint yang sama,
    // tapi bentuk parsing-nya berbeda — bila key-nya sama, cache bisa
    // berisi bentuk data yang salah saat keduanya hidup bersamaan
    // (mis. transisi mobile → desktop).
    queryKey: ['halaman-siswa-beasiswa', siswaId],
    queryFn: async () => {
      const response = await apiGet<unknown>(`/api/siswa/${siswaId}/beasiswa`);
      return sebagaiArray<BeasiswaBaris>(response.data);
    },
    enabled: siswaId > 0,
  });

  // Tab 1 — hanya diambil saat tab "Arsip & Dokumen" dibuka. Query LAZY:
  // saat halaman pertama kali dimuat user hanya melihat tab "Beasiswa",
  // jadi request ke tab lain tak perlu dikirim.
  const dokumenQuery = useQuery({
    queryKey: ['siswa-dokumen', siswaId],
    queryFn: async () => {
      const response = await apiGet<unknown>(`/api/siswa/${siswaId}/dokumen`);
      return sebagaiArray<DokumenSiswa>(response.data);
    },
    enabled: siswaId > 0 && tab === 1,
  });

  // Tab 2 — hanya diambil saat tab "Transkrip & Invoice" dibuka (lazy,
  // alasan sama seperti tab 1).
  const pembayaranQuery = useQuery({
    queryKey: ['siswa-pembayaran', siswaId],
    queryFn: async () => {
      const response = await apiGet<unknown>(`/api/pembayaran?siswa_id=${siswaId}`);
      return sebagaiArray<PembayaranSiswa>(response.data);
    },
    enabled: siswaId > 0 && tab === 2,
  });

  const baris = beasiswaQuery.data ?? [];
  const utama = baris[baris.length - 1] ?? baris[0];
  const siswa = utama?.siswa;

  // Berkas yang benar-benar diunggah (dokumen_upload) — dipakai untuk
  // ringkasan akademik (IPK/periode dari transkrip) dan tab Arsip & Dokumen.
  const unggahanQuery = useQuery({
    queryKey: ['siswa-unggahan', siswaId],
    queryFn: async () => {
      const response = await apiGet<unknown>(`/api/siswa/${siswaId}/unggahan`);
      return sebagaiArray<UnggahanSiswa>(response.data);
    },
    enabled: siswaId > 0,
  });

  const unggahan = unggahanQuery.data ?? [];
  const identitas = gabungIdentitas(siswa ?? null, utama ?? null);
  const kelengkapan = hitungKelengkapan(identitas);
  const akademik = ringkasAkademik(utama ?? null, unggahan);

  const nama = utama?.nama_siswa ?? siswa?.nama ?? null;
  const foto = siswa?.profilephoto ?? null;

  const galat = beasiswaQuery.error ?? unggahanQuery.error ?? dokumenQuery.error ?? pembayaranQuery.error;
  const memuat = beasiswaQuery.isLoading || unggahanQuery.isLoading || dokumenQuery.isLoading || pembayaranQuery.isLoading;

  return (
    <ModernPage>
      <ModernPageHeader
        title="Profil Beasiswa"
        subtitle={nama ?? `Peserta #${siswaId}`}
      />

      {galat ? (
        <Alert severity="error" role="alert" sx={{ mb: '16px' }}>
          {galat instanceof Error ? galat.message : 'Gagal memuat data profil'}
        </Alert>
      ) : null}

      <Grid container spacing={2}>
        {/* -----------------------------------------------
         * KARTU IDENTITAS — foto + field peserta (kiri).
         * ----------------------------------------------- */}
        <Grid size={{ xs: 12, md: 4 }}>
          <ModernCard title="Identitas Peserta" fullHeight>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
              <ProfilFoto nama={nama} foto={foto} ukuran={120} />

              <Button
                component="label"
                size="small"
                variant="text"
                disabled={mengunggahFoto || siswaId <= 0}
                sx={{ textTransform: 'none', fontSize: '0.75rem', mt: '-8px' }}
              >
                {mengunggahFoto ? 'Mengunggah…' : foto ? 'Ganti foto' : 'Unggah foto'}
                <input
                  hidden
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => {
                    void unggahFoto(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </Button>

              {galatFoto ? (
                <Typography role="alert" sx={{ fontSize: '0.6875rem', color: MODERN.danger, textAlign: 'center' }}>
                  {galatFoto}
                </Typography>
              ) : null}

              <Typography
                component="h2"
                sx={{
                  fontSize: '1.125rem',
                  fontWeight: 700,
                  color: MODERN.text,
                  textAlign: 'center',
                }}
              >
                {nama ?? '—'}
              </Typography>

              <Box sx={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <ModernStatusChip value={utama?.status_beasiswa} prefix="Beasiswa" />
                <ModernStatusChip value={utama?.status_siswa} prefix="Siswa" />
              </Box>
            </Box>

            <Box sx={{ mt: '16px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <ModernInfoRow label="NIK" value={identitas.nik.nilai} hint={asal(identitas.nik)} />
              <ModernInfoRow label="Jenis Kelamin" value={identitas.jenisKelamin.nilai} hint={asal(identitas.jenisKelamin)} />
              <ModernInfoRow label="Provinsi" value={identitas.provinsi.nilai} hint={asal(identitas.provinsi)} />
              <ModernInfoRow label="Kab/Kota" value={identitas.kabKota.nilai} hint={asal(identitas.kabKota)} />
              <ModernInfoRow label="Email" value={identitas.email.nilai} hint={asal(identitas.email)} />
              <ModernInfoRow label="No. Telp" value={identitas.telepon.nilai} hint={asal(identitas.telepon)} />
              <ModernInfoRow label="Alamat" value={identitas.alamat.nilai} hint={asal(identitas.alamat)} />
            </Box>

            {/* Panel kelengkapan: berapa field identitas terisi dan ke mana
                masing-masing field kosong harus diisi. Tanpa ini user hanya
                melihat deretan "—" tanpa tahu cara memperbaikinya. */}
            <Box
              data-testid="kelengkapan-profil"
              sx={{ mt: '14px', pt: '10px', borderTop: `1px dashed ${MODERN.border}` }}
            >
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: '6px' }}>
                <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text }}>
                  Kelengkapan Profil
                </Typography>
                <Typography
                  sx={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: kelengkapan.persen >= 70 ? MODERN.success : kelengkapan.persen > 0 ? MODERN.warning : MODERN.danger,
                  }}
                >
                  {kelengkapan.terisi}/{kelengkapan.total} terisi
                </Typography>
              </Box>
              <LinearProgress
                variant="determinate"
                value={kelengkapan.persen}
                aria-label={`Kelengkapan profil ${kelengkapan.persen} persen`}
                sx={{ height: 6, borderRadius: 3, mb: '8px' }}
              />
              {kelengkapan.kosong.length === 0 ? (
                <Typography sx={{ fontSize: '0.6875rem', color: MODERN.success, lineHeight: 1.5 }}>
                  Semua field identitas terisi.
                </Typography>
              ) : (
                <Box component="ul" sx={{ m: 0, pl: '16px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {kelengkapan.kosong.map((field) => (
                    <Typography component="li" key={field.kunci} sx={{ fontSize: '0.6875rem', color: MODERN.textMuted, lineHeight: 1.5 }}>
                      <strong>{field.label}</strong> — {field.tempatPengisian}
                    </Typography>
                  ))}
                </Box>
              )}
            </Box>
          </ModernCard>
        </Grid>

        {/* -----------------------------------------------
         * TAB — detail beasiswa, arsip, transkrip (kanan).
         * ----------------------------------------------- */}
        <Grid size={{ xs: 12, md: 8 }}>
          {/* Tab sticky: halaman profil memuat 3 tab + kartu identitas,
                sehingga isinya lebih panjang dari satu layar. Tanpa
                sticky, user kehilangan konteks tab saat scroll.

                PENTING: `position: sticky` dipasang pada WRAPPER di luar
                `Tabs` **dan di luar `ModernCard`**. Dua alasan:
                1. `MuiTabs-root` (variant scrollable) memakai
                   `overflow: hidden` — elemen dengan overflow terpotong
                   tak bisa jadi sticky.
                2. `ModernCard` juga memakai `overflow: hidden` (untuk
                   memotong radius sudut), sehingga anak-anaknya tak bisa
                   sticky selama masih di dalam kartu.

                `top: navbarHeight` karena navbar shell legacy bersifat
                fixed setinggi 59px — tab harus menempel DI BAWAH navbar,
                bukan tertutupnya. */}
          <Box
            data-testid="tab-sticky"
            sx={{
              position: 'sticky',
              top: LEGACY_SIZE.navbarHeight,
              zIndex: 2,
              background: MODERN.canvas,
              pt: '4px',
              pb: '8px',
              mb: '8px',
            }}
          >
            <Tabs
              value={tab}
              onChange={(_event, nilai: number) => setTab(nilai)}
              variant="scrollable"
              scrollButtons="auto"
              sx={{ minHeight: 42 }}
            >
              <Tab label="Beasiswa" id="tab-beasiswa" />
              <Tab label="Arsip & Dokumen" id="tab-dokumen" />
              <Tab label="Transkrip & Invoice" id="tab-transkrip" />
            </Tabs>
          </Box>

          <ModernCard title="Rincian Peserta" fullHeight>

            {tab === 0 ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Ringkasan akademik lintas sumber: IPK dari data beasiswa,
                    atau dari berkas transkrip terbaru bila kolom beasiswa
                    kosong. Muncul hanya bila ada nilai yang bisa ditampilkan. */}
                {akademik.ipk.nilai !== null ||
                akademik.periode.nilai !== null ||
                akademik.sksDitempuh.nilai !== null ||
                akademik.statusAkademik.nilai !== null ? (
                  <Box
                    data-testid="ringkasan-akademik"
                    sx={{
                      border: `1px solid ${MODERN.border}`,
                      borderRadius: `${MODERN.radius.card}px`,
                      p: '14px',
                    }}
                  >
                    <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text, mb: '6px' }}>
                      Ringkasan Akademik
                    </Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <ModernInfoRow label="IPK Terakhir" value={akademik.ipk.nilai} hint={asal(akademik.ipk)} />
                      <ModernInfoRow label="Periode IPK" value={akademik.periode.nilai} hint={asal(akademik.periode)} />
                      <ModernInfoRow label="SKS Ditempuh" value={akademik.sksDitempuh.nilai} hint={asal(akademik.sksDitempuh)} />
                      <ModernInfoRow label="SKS Lulus" value={akademik.sksLulus.nilai} hint={asal(akademik.sksLulus)} />
                      <ModernInfoRow label="Status Akademik" value={akademik.statusAkademik.nilai} hint={asal(akademik.statusAkademik)} />
                    </Box>
                    {akademik.ipk.sumber === 'berkas transkrip' ? (
                      <Typography sx={{ fontSize: '0.6875rem', color: MODERN.textMuted, mt: '6px', lineHeight: 1.5 }}>
                        Kolom IPK pada data beasiswa kosong — nilai di atas dibaca otomatis dari berkas transkrip terbaru yang diunggah.
                      </Typography>
                    ) : null}
                  </Box>
                ) : null}
                {baris.length === 0 ? (
                  <Typography variant="body2" sx={{ color: MODERN.textMuted }}>
                    Belum ada data beasiswa
                  </Typography>
                ) : (
                  baris.map((item, index) => (
                    <Box
                      key={item.id}
                      sx={{
                        border: `1px solid ${MODERN.border}`,
                        borderRadius: `${MODERN.radius.card}px`,
                        p: '14px',
                      }}
                    >
                      <Box sx={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                        <ModernJenjangChip
                          value={item.jenjang_pendidikan}
                          degree={gelarRingkas(item.jenjang_pendidikan, item.degree_en)}
                          withDegree
                        />
                        <ModernStatusChip value={item.status_beasiswa} prefix="Beasiswa" />
                        {baris.length > 1 ? (
                          <Typography
                            component="span"
                            sx={{ fontSize: '0.75rem', color: MODERN.textMuted, alignSelf: 'center' }}
                          >
                            Jenjang {index + 1} dari {baris.length}
                          </Typography>
                        ) : null}
                      </Box>

                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <ModernInfoRow label="Universitas" value={item.universitas} />
                        <ModernInfoRow label="Jurusan" value={item.jurusan} />
                        <ModernInfoRow
                          label="IPK"
                          value={item.ipk === null ? null : item.ipk.toFixed(2)}
                        />
                        <ModernInfoRow
                          label="Periode"
                          value={
                            item.tahun_dimulai_beasiswa && item.tahun_akhir_beasiswa
                              ? `${item.tahun_dimulai_beasiswa} – ${item.tahun_akhir_beasiswa}`
                              : null
                          }
                        />
                        <ModernInfoRow label="Negara" value={item.negara} />
                        <ModernInfoRow label="Status Siswa" value={item.status_siswa} />
                        <ModernInfoRow label="Status Universitas" value={item.status_universitas} />
                      </Box>

                      <Box sx={{ mt: '10px', pt: '8px', borderTop: `1px dashed ${MODERN.border}` }}>
                        <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text, mb: '2px' }}>
                          Data Akademik
                        </Typography>
                        <ModernInfoRow label="Jenjang (English)" value={item.degree_en} />
                        <ModernInfoRow label="Jurusan (Indonesia)" value={item.jurusan_indo} />
                        <ModernInfoRow label="Program Beasiswa" value={item.program_beasiswa} />
                        <ModernInfoRow label="Status Akademik" value={item.status_akademik} />
                        <ModernInfoRow
                          label="SKS Ditempuh / Lulus"
                          value={
                            item.total_sks_ditempuh !== null && item.total_sks_ditempuh !== undefined
                              ? `${item.total_sks_ditempuh} / ${item.total_sks_lulus ?? '—'}`
                              : null
                          }
                        />
                        <ModernInfoRow label="Tanggal Lulus" value={formatTanggal(item.tanggal_lulus)} />
                        <ModernInfoRow label="Invoice Terakhir" value={item.invoice_terakhir} />
                        <ModernInfoRow label="Invoice Terbaru" value={item.invoice_terbaru} />
                        <ModernInfoRow label="Hasil Evaluasi" value={item.hasil_evaluasi} />
                        <ModernInfoRow label="Catatan Status" value={item.catatan_status_siswa} />
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px', mt: '8px' }}>
                          <Box sx={{ display: 'flex', gap: '8px', alignItems: 'baseline' }}>
                            <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted, minWidth: 150 }}>
                              Transkrip Final
                            </Typography>
                            <BerkasLink nilai={item.final_transcript} />
                          </Box>
                          <Box sx={{ display: 'flex', gap: '8px', alignItems: 'baseline' }}>
                            <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted, minWidth: 150 }}>
                              Ijazah / Diploma
                            </Typography>
                            <BerkasLink nilai={item.ijazah_diploma} />
                          </Box>
                          <Box sx={{ display: 'flex', gap: '8px', alignItems: 'baseline' }}>
                            <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted, minWidth: 150 }}>
                              Panduan Kurikulum
                            </Typography>
                            <BerkasLink nilai={item.panduan_kurikulum} />
                          </Box>
                        </Box>
                      </Box>

                      <Box sx={{ mt: '10px', pt: '8px', borderTop: `1px dashed ${MODERN.border}` }}>
                        <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text, mb: '2px' }}>
                          Rincian Biaya
                        </Typography>
                        <BarisDetail
                          label="Mata uang"
                          value={item.mata_uang}
                          hint={item.mata_uang ? null : 'Mata uang belum tercatat di data peserta'}
                        />
                        <BarisDetail
                          label="Biaya hidup"
                          value={formatUang(item.biaya_hidup, item.mata_uang ?? undefined)}
                          hint={item.biaya_hidup === null ? 'Belum diisi di data beasiswa' : null}
                        />
                        <BarisDetail
                          label="Realisasi biaya hidup"
                          value={formatUang(item.realisasi_biayahidup, item.mata_uang ?? undefined)}
                        />
                        <BarisDetail
                          label="Sisa biaya hidup"
                          value={
                            item.biaya_hidup !== null && item.realisasi_biayahidup !== null
                              ? formatUang(item.biaya_hidup - item.realisasi_biayahidup, item.mata_uang ?? undefined)
                              : null
                          }
                        />
                        <BarisDetail
                          label="Biaya pendidikan"
                          value={formatUang(item.biaya_pendidikan, item.mata_uang ?? undefined)}
                          hint={item.biaya_pendidikan === null ? 'Belum diisi di data beasiswa' : null}
                        />
                        <BarisDetail
                          label="Realisasi pendidikan"
                          value={formatUang(item.realisasi_biayapendidikan, item.mata_uang ?? undefined)}
                        />
                        <BarisDetail
                          label="Sisa pendidikan"
                          value={
                            item.biaya_pendidikan !== null && item.realisasi_biayapendidikan !== null
                              ? formatUang(item.biaya_pendidikan - item.realisasi_biayapendidikan, item.mata_uang ?? undefined)
                              : null
                          }
                        />
                        <BarisDetail
                          label="Tunggakan"
                          value={formatUang(item.tunggakan, item.mata_uang ?? undefined)}
                        />
                        <Typography sx={{ fontSize: '0.6875rem', color: MODERN.textMuted, mt: '6px', lineHeight: 1.5 }}>
                          Nominal per semester (tagihan, kredit, sisa) ada di tab Transkrip &amp; Invoice,
                          dibaca dari berkas invoice masing-masing.
                        </Typography>
                      </Box>
                    </Box>
                  ))
                )}
              </Box>
            ) : null}

            {tab === 1 ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Berkas yang benar-benar diunggah lewat aplikasi
                    (dokumen_upload): KTP, transkrip per jenjang/tahun, invoice,
                    lengkap dengan status dan IP/IPK transkrip. */}
                {unggahan.length > 0 ? (
                  <Box>
                    <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text, mb: '8px' }}>
                      Berkas Terunggah ({unggahan.length})
                    </Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {unggahan.map((unggah) => (
                        <Box
                          key={unggah.id}
                          data-testid="kartu-unggahan"
                          sx={{
                            border: `1px solid ${MODERN.border}`,
                            borderRadius: `${MODERN.radius.card}px`,
                            p: '12px 14px',
                          }}
                        >
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                            <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text }}>
                              {unggah.tipe}
                              {unggah.jenjang ? ` · ${unggah.jenjang}` : ''}
                              {unggah.tahun_akademik !== null ? ` · ${unggah.tahun_akademik}/${unggah.tahun_akademik + 1}` : ''}
                              {unggah.semester ? ` · ${unggah.semester}` : ''}
                            </Typography>
                            {unggah.status ? (
                              <ModernStatusChip value={unggah.status} />
                            ) : null}
                          </Box>
                          <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted, mt: '4px', wordBreak: 'break-all' }}>
                            {unggah.nama_asli ?? unggah.nama_berkas}
                            {unggah.ukuran_berkas !== null
                              ? ` · ${(unggah.ukuran_berkas / 1024).toFixed(0)} KB`
                              : ''}
                          </Typography>
                          {tautanBerkas(unggah.nama_berkas) ? (
                            <Button
                              component="a"
                              href={tautanBerkas(unggah.nama_berkas) ?? '#'}
                              target="_blank"
                              rel="noreferrer"
                              size="small"
                              variant="outlined"
                              sx={{ mt: '6px', textTransform: 'none', fontSize: '0.75rem', alignSelf: 'flex-start' }}
                            >
                              Buka berkas
                            </Button>
                          ) : null}
                          <Typography sx={{ fontSize: '0.6875rem', color: MODERN.textMuted, mt: '2px' }}>
                            {[
                              unggah.diunggah_pada ? `Diunggah ${formatTanggal(unggah.diunggah_pada)}` : null,
                              unggah.tanggal_terbit ? `Terbit ${formatTanggal(unggah.tanggal_terbit)}` : null,
                              unggah.tanggal_kadaluarsa ? `Kadaluarsa ${formatTanggal(unggah.tanggal_kadaluarsa)}` : null,
                              unggah.ip !== null ? `IP ${unggah.ip.toLocaleString('id-ID')}` : null,
                              unggah.ipk !== null ? `IPK ${unggah.ipk.toLocaleString('id-ID')}` : null,
                            ]
                              .filter((bagian) => bagian !== null)
                              .join(' · ') || 'Tanpa rincian tanggal'}
                          </Typography>
                          {unggah.catatan ? (
                            <Typography sx={{ fontSize: '0.6875rem', color: MODERN.textMuted, mt: '4px', fontStyle: 'italic' }}>
                              {unggah.catatan}
                            </Typography>
                          ) : null}
                        </Box>
                      ))}
                    </Box>
                  </Box>
                ) : null}

                {(dokumenQuery.data ?? []).length === 0 && unggahan.length === 0 ? (
                  <Typography variant="body2" sx={{ color: MODERN.textMuted }}>
                    Belum ada dokumen
                  </Typography>
                ) : (
                  kelompokkanBerkasPerJenjang(baris, dokumenQuery.data ?? []).map((kelompok) => (
                    <Box key={`dok-${kelompok.kunci}`}>
                      <KepalaKelompok
                        jenjang={kelompok.jenjang}
                        gelar={kelompok.gelar}
                        universitas={kelompok.universitas}
                        jurusan={kelompok.jurusan}
                        periode={kelompok.periode}
                        status={kelompok.status}
                        jumlah={kelompok.berkas.length}
                        satuan="dokumen"
                        rentang={rentangTahun(
                          kelompok.berkas.map((d) => tahunAkademik(d.tahun_akademik)),
                        )}
                      />
                      {kelompok.berkas.length === 0 ? (
                        <Typography variant="body2" sx={{ color: MODERN.textMuted, fontStyle: 'italic' }}>
                          Belum ada dokumen untuk jenjang ini.
                        </Typography>
                      ) : (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {kelompok.berkas.map((dok) => (
                            <Box
                              key={dok.id}
                              sx={{
                                border: `1px solid ${MODERN.border}`,
                                borderRadius: `${MODERN.radius.card}px`,
                                p: '14px',
                              }}
                            >
                              <Box
                                sx={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  flexWrap: 'wrap',
                                  mb: '8px',
                                }}
                              >
                                <Typography
                                  component="span"
                                  sx={{ fontSize: '0.9375rem', fontWeight: 700, color: MODERN.text }}
                                >
                                  Dokumen Administrasi
                                </Typography>
                                {dok.tahun_akademik ? (
                                  <Box
                                    component="span"
                                    sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}
                                  >
                                    {dok.tahun_akademik}
                                  </Box>
                                ) : null}
                              </Box>

                              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <BarisBerkas label="KTP" nilai={dok.ktp} />
                                <BarisBerkas label="FERPA" nilai={dok.ferpa} />
                                <BarisBerkas label="I-20" nilai={dok.i20} />
                                <BarisBerkas label="Paspor" nilai={dok.passport} />
                                <BarisBerkas label="Visa" nilai={dok.visa} />
                                <BarisBerkas label="Surat Sponsor" nilai={dok.surat_sponsor} />
                                <BarisBerkas label="Panduan Kurikulum" nilai={dok.panduan_kurikulum} />
                                <BarisBerkas
                                  label={`Transkrip${dok.jenjang ? ` ${dok.jenjang}` : ''}${dok.tahun_akademik ? ` · ${dok.tahun_akademik}` : ''}`}
                                  nilai={dok.link_transkrip ?? dok.transkrip}
                                />
                                <BarisBerkas
                                  label={`Invoice${dok.jenjang ? ` ${dok.jenjang}` : ''}${dok.tahun_akademik ? ` · ${dok.tahun_akademik}` : ''}`}
                                  nilai={dok.link_invoice ?? dok.invoice}
                                />
                                <ModernInfoRow label="Tahun Akademik" value={dok.tahun_akademik} />
                                <ModernInfoRow label="Status Transkrip" value={dok.status_transkrip} />
                                <ModernInfoRow
                                  label="Tanggal Transkrip"
                                  value={formatTanggal(dok.tanggal_transkrip)}
                                />
                                <ModernInfoRow label="Status Invoice" value={dok.status_invoice} />
                                <ModernInfoRow
                                  label="Tanggal Invoice"
                                  value={formatTanggal(dok.tanggal_invoice)}
                                />
                                <ModernInfoRow label="Keterangan" value={dok.keterangan} />
                              </Box>
                            </Box>
                          ))}
                        </Box>
                      )}
                    </Box>
                  ))
                )}
              </Box>
            ) : null}

            {tab === 2 ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {(pembayaranQuery.data ?? []).length === 0 ? (
                  <Typography variant="body2" sx={{ color: MODERN.textMuted }}>
                    Belum ada transaksi
                  </Typography>
                ) : (
                  kelompokkanPerJenjang(baris, pembayaranQuery.data ?? []).map((kelompok) => (
                    <Box
                      key={kelompok.kunci}
                      data-testid={`kelompok-jenjang-${kelompok.jenjang ?? 'tanpa-jenjang'}`}
                    >
                      <RingkasanJenjang
                        kelompok={kelompok}
                        mataUang={baris[0]?.mata_uang ?? null}
                      />
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {kelompok.transaksi.map((bayar) => (
                          <KartuPembayaran
                            key={bayar.id}
                            bayar={bayar}
                            mataUang={baris[0]?.mata_uang ?? null}
                          />
                        ))}
                      </Box>
                    </Box>
                  ))
                )}
              </Box>
            ) : null}

            {memuat ? (
              <Typography variant="body2" sx={{ color: MODERN.textMuted, mt: '12px' }}>
                Memuat data…
              </Typography>
            ) : null}
          </ModernCard>
        </Grid>
      </Grid>
    </ModernPage>
  );
}

/**
 * Rute halaman profil — membaca `id` dari URL.
 *
 * Id yang bukan angka → balik ke daftar beasiswa (bukan crash).
 */
export function BeasiswaDetailPageRoute() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  if (!Number.isFinite(id) || id <= 0) {
    return <Navigate to={RUTE.beasiswa} replace />;
  }

  return <BeasiswaDetailPage siswaId={id} />;
}
