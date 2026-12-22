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
import { PanelBeasiswaPendidikan } from './PanelBeasiswaPendidikan';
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
import { TombolLihatBerkas } from '../dokumen/TombolLihatBerkas';
import { gelarRingkas, kodeJenjang } from '../../lib/jenjang';
import { PanelTranskrip } from './PanelTranskrip';
import { tipeTranskrip } from './transkripSiswa';
import { RUTE } from '../../lib/rute';

/**
 * Halaman profil Beasiswa (R15) — PENUH, bukan drawer.
 *
 * Sebelum R15 detail peserta dibuka lewat drawer 560px di sisi kanan —
 * persis "sidebar" yang dikeluhkan user. Sekarang jadi halaman penuh:
 * kartu identitas (foto + field) di kiri, DUA tab di kanan. Paritas
 * dengan legacy `/beasiswa/view/1` yang punya kartu Biodata + tabs.
 *
 * Dua tab:
 * 1. Beasiswa & Pendidikan — detail per jenjang (S1/S2/S3) + panel
 *    transkrip terpadu (semua sumber transkrip digabung di sini).
 * 2. Arsip & Dokumen — dokumen administrasi, berkas terunggah, dan
 *    transaksi invoice.
 *
 * Tab ketiga "Transkrip & Invoice" DIHAPUS (Permintaan user): transkrip
 * kini hanya tampil di tab "Beasiswa & Pendidikan", jadi tak ada lagi
 * transkrip yang muncul di dua tab sekaligus.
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
        {/* Transkrip SENGAJA tak diulang di sini — seluruh transkrip
            (dari unggahan, pembayaran, dokumen, dan beasiswa) sudah
            dikumpulkan di panel "Transkrip" di atas tab ini. MemLINK-nya
            lagi per transaksi membuat berkas yang sama tampil dua kali
            dan itu yang membuat daftar terasa "tidak sesuai". */}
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

  // Tab 1 — dokumen administrasi & transaksi invoice.
  //
  // Tab "Transkrip & Invoice" dihapus, jadi panel transkrip pindah ke tab
  // "Beasiswa & Pendidikan" (tab 0). Panel itu menyatukan transkrip dari
  // berkas terunggah, pembayaran, dokumen, dan transkrip final per jenjang —
  // jadi dokumen & pembayaran dibutuhkan di kedua tab. Konsekuensinya kedua
  // query tak bisa lagi purely-lazy: tab 0 sudah menampilkan transkrip
  // gabungan yang memuat keduanya.
  const dokumenQuery = useQuery({
    queryKey: ['siswa-dokumen', siswaId],
    queryFn: async () => {
      const response = await apiGet<unknown>(`/api/siswa/${siswaId}/dokumen`);
      return sebagaiArray<DokumenSiswa>(response.data);
    },
    enabled: siswaId > 0,
  });

  const pembayaranQuery = useQuery({
    queryKey: ['siswa-pembayaran', siswaId],
    queryFn: async () => {
      const response = await apiGet<unknown>(`/api/pembayaran?siswa_id=${siswaId}`);
      return sebagaiArray<PembayaranSiswa>(response.data);
    },
    enabled: siswaId > 0,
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
  // Transkrip punya panel sendiri di tab "Beasiswa & Pendidikan" — jangan
  // tampilkan lagi di tab Arsip supaya tak ada tab ganda.
  const unggahanNonTranskrip = unggahan.filter((item) => !tipeTranskrip(item.tipe));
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
          <ModernCard title="Biodata" fullHeight>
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
                <Typography role="alert" sx={{ fontSize: '12px', color: MODERN.danger, textAlign: 'center' }}>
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
              <ModernInfoRow
                label="Tanggal Lahir"
                value={formatTanggal(siswa?.tanggallahir)}
              />
              <ModernInfoRow label="NIK" value={identitas.nik.nilai} hint={asal(identitas.nik)} />
              <ModernInfoRow label="Jenis Kelamin" value={identitas.jenisKelamin.nilai} hint={asal(identitas.jenisKelamin)} />
              <ModernInfoRow label="Provinsi" value={identitas.provinsi.nilai} hint={asal(identitas.provinsi)} />
              <ModernInfoRow label="Asal Daerah" value={identitas.kabKota.nilai} hint={asal(identitas.kabKota)} />
              <ModernInfoRow label="Email Pribadi" value={siswa?.email ?? null} />
              <ModernInfoRow label="Email Akademik" value={utama?.email_akademik ?? null} />
              <ModernInfoRow label="No. Telp" value={identitas.telepon.nilai} hint={asal(identitas.telepon)} />
              <ModernInfoRow label="Alamat" value={identitas.alamat.nilai} hint={asal(identitas.alamat)} />
            </Box>

            {/* Logo Papua di bagian bawah sidebar — penanda identitas
                institusi, terpisah dari blok data peserta. */}
            <Box sx={{ mt: '16px', display: 'flex', justifyContent: 'center' }}>
              <img
                src="/images/logo.png"
                alt="Logo Papua"
                style={{ maxHeight: 56, width: 'auto', opacity: 0.9 }}
              />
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
                <Typography sx={{ fontSize: '12px', color: MODERN.success, lineHeight: 1.5 }}>
                  Semua field identitas terisi.
                </Typography>
              ) : (
                <Box component="ul" sx={{ m: 0, pl: '16px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {kelengkapan.kosong.map((field) => (
                    <Typography component="li" key={field.kunci} sx={{ fontSize: '12px', color: MODERN.textMuted, lineHeight: 1.5 }}>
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
              <Tab label="Beasiswa & Pendidikan" id="tab-beasiswa" />
              <Tab label="Arsip & Dokumen" id="tab-dokumen" />
            </Tabs>
          </Box>

          {/* Tab 0 dirender di luar kartu besar: panelnya sudah punya
              kartu-kartu sendiri (Informasi Beasiswa, Monitoring Akademik,
              Riwayat Pendidikan, dst) sesuai acuan desain. */}
          {tab === 0 ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <PanelBeasiswaPendidikan baris={baris} akademik={akademik} />

              {/* Panel transkrip terpadu — SEMUA sumber transkrip digabung
                  jadi satu tabel (berkas terunggah, data pembayaran, data
                  dokumen, transkrip final per jenjang). Ini satu-satunya
                  tempat transkrip tampil; tab "Transkrip & Invoice" sudah
                  dihapus dan baris "Transkrip Final" per jenjang di bawah
                  tetap dipakai sebagai rujukan status berkas. */}
              <ModernCard title="Transkrip">
                <PanelTranskrip
                  unggahan={unggahan}
                  pembayaran={(pembayaranQuery.data ?? []) as unknown as import('./transkripSiswa').PembayaranTranskrip[]}
                  dokumen={(dokumenQuery.data ?? []) as unknown as import('./transkripSiswa').DokumenTranskrip[]}
                  beasiswa={baris.map((item) => ({
                    id: item.id,
                    jenjang_pendidikan: item.jenjang_pendidikan,
                    final_transcript: item.final_transcript,
                  }))}
                />
              </ModernCard>

              {/* Detail per jenjang: berkas akademik & data akademik yang
                  tidak muat pada kartu ringkasan di atas. */}
              {baris.length > 0 ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {baris.map((item) => (
                    <Box
                      key={`detail-${item.id}`}
                      sx={{
                        border: `1px solid ${MODERN.border}`,
                        borderRadius: `${MODERN.radius.card}px`,
                        p: '14px',
                      }}
                    >
                      <Box sx={{ display: 'flex', gap: '8px', marginBottom: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <ModernJenjangChip
                          value={item.jenjang_pendidikan}
                          degree={gelarRingkas(item.jenjang_pendidikan, item.degree_en)}
                          withDegree
                        />
                        <ModernStatusChip value={item.status_beasiswa} prefix="Beasiswa" />
                      </Box>

                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <ModernInfoRow label="Jenjang (English)" value={item.degree_en} />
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
                        <ModernInfoRow label="Catatan Status" value={item.catatan_status_siswa} />
                      </Box>

                      <Box sx={{ mt: '10px', pt: '8px', borderTop: `1px dashed ${MODERN.border}`, display: 'flex', flexDirection: 'column', gap: '6px' }}>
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
                  ))}
                </Box>
              ) : null}
            </Box>
          ) : null}

          {/* Kartu hanya untuk tab "Arsip & Dokumen". Isi tab
              "Beasiswa & Pendidikan" dirender di atas (di luar kartu) karena
              panelnya sudah punya kartu-kartu sendiri. */}
          {tab === 1 ? (
          <ModernCard title="Arsip & Dokumen" fullHeight>


            {tab === 1 ? (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Berkas yang benar-benar diunggah lewat aplikasi
                    (dokumen_upload): KTP, FERPA, ijazah, dll. Transkrip
                    SENGAJA dikecualikan di sini — seluruh transkrip sudah
                    dikumpulkan di panel "Transkrip" pada tab "Beasiswa &
                    Pendidikan". Tanpa pengecualian ini berkas transkrip tampil
                    di dua tab sekaligus (tab ganda yang dikeluhkan user). */}
                {unggahanNonTranskrip.length > 0 ? (
                  <Box>
                    <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text, mb: '8px' }}>
                      Berkas Terunggah ({unggahanNonTranskrip.length})
                    </Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {unggahanNonTranskrip.map((unggah) => (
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
                            <TombolLihatBerkas
                              nilai={unggah.nama_berkas}
                              judul={unggah.nama_asli ?? unggah.nama_berkas}
                              sx={{
                                mt: '6px',
                                alignSelf: 'flex-start',
                                px: '12px',
                                py: '5px',
                                borderRadius: '8px',
                                border: `1px solid ${MODERN.border}`,
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                color: MODERN.primary,
                                '&:hover': { background: MODERN.surfaceMuted },
                              }}
                            >
                              Buka berkas
                            </TombolLihatBerkas>
                          ) : null}
                          <Typography sx={{ fontSize: '12px', color: MODERN.textMuted, mt: '2px' }}>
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
                            <Typography sx={{ fontSize: '12px', color: MODERN.textMuted, mt: '4px', fontStyle: 'italic' }}>
                              {unggah.catatan}
                            </Typography>
                          ) : null}
                        </Box>
                      ))}
                    </Box>
                  </Box>
                ) : null}

                {(dokumenQuery.data ?? []).length === 0 && unggahanNonTranskrip.length === 0 ? (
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
                                {/* Catatan: tautan transkrip & invoice TIDAK ditampilkan
                                    di sini. Semuanya sudah ada di tab "Transkrip &
                                    Invoice" lewat panel transkrip terpadu —
                                    menampilkannya dua kali membuat user mengira
                                    datanya dobel dan "tidak sesuai". */}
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
                {/* Transaksi & Invoice — pindah ke tab "Arsip & Dokumen"
                    setelah tab "Transkrip & Invoice" dihapus. Data invoice
                    tak boleh hilang, dan tak ada lagi tempat lain yang
                    menampilkannya. */}
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <Typography sx={{ fontSize: '0.9375rem', fontWeight: 700, color: MODERN.text }}>
                    Transaksi &amp; Invoice
                  </Typography>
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
              </Box>
            ) : null}
          </ModernCard>
          ) : null}

            {memuat ? (
              <Typography variant="body2" sx={{ color: MODERN.textMuted, mt: '12px' }}>
                Memuat data…
              </Typography>
            ) : null}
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
