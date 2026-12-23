import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, LinearProgress, Tab, Tabs, Typography } from '@mui/material';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernCard } from '../../components/modern/ModernCard';
import { ModernInfoRow } from '../../components/modern/ModernInfoRow';
import { ModernStatusChip } from '../../components/modern/ModernStatusChip';
import { ModernJenjangChip } from '../../components/modern/ModernJenjangChip';
import { apiGet, apiPatch, apiUpload } from '../../api/client';
import { MODERN } from '../../theme/modernTokens';
import { LEGACY_SIZE } from '../../theme/legacyTokens';
import { ProfilFoto } from './ProfilFoto';
import { PanelBeasiswaPendidikan } from './PanelBeasiswaPendidikan';
import { BerkasLink } from './BerkasLink';
import {
  gabungIdentitas,
  hitungKelengkapan,
  ringkasAkademik,
  type NilaiBersumber,
} from './profilLengkap';
import type { BeasiswaBaris } from './BeasiswaDetailDrawer';
import { gelarRingkas } from '../../lib/jenjang';
import { PanelTranskrip } from './PanelTranskrip';
import { PanelArsipDokumen } from './PanelArsipDokumen';
import { bukaPrintPreview } from './printPreview';
import { RUTE } from '../../lib/rute';
import { useAuth } from '../../auth/AuthContext';
import { SiswaFormModal, type PesertaFormValues } from '../siswa/SiswaFormModal';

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

/** Kartu statistik mini di sisi kanan hero profil. */
function MiniStat({ label, value, sub }: { label: string; value: string; sub?: string | null }) {
  return (
    <Box
      sx={{
        background: MODERN.surfaceMuted,
        border: `1px solid ${MODERN.border}`,
        borderRadius: '8px',
        p: '10px 12px',
        minWidth: 0,
      }}
    >
      <Typography
        sx={{
          fontSize: '0.625rem',
          fontWeight: 700,
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
          color: MODERN.textMuted,
          mb: '2px',
        }}
      >
        {label}
      </Typography>
      <Typography
        title={value}
        sx={{
          fontSize: '0.9375rem',
          fontWeight: 700,
          color: MODERN.text,
          fontVariantNumeric: 'tabular-nums',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {value}
      </Typography>
      {sub ? (
        <Typography sx={{ fontSize: '0.6875rem', color: MODERN.textMuted, mt: '2px' }}>{sub}</Typography>
      ) : null}
    </Box>
  );
}

/**
 * Halaman profil Beasiswa penuh.
 *
 * Susunan (acuan redesign "Profil Penerima Beasiswa"):
 * 1. Top action bar — Kembali, Edit Data, Unduh PDF Profil.
 * 2. Hero card — foto/inisial + nama + NIK + pill metadata di kiri,
 *    empat mini stat (IPK, Provinsi, Jenjang, Status) di kanan.
 * 3. Tabs — Beasiswa & Pendidikan | Arsip & Dokumen.
 *
 * Tab "Transkrip & Invoice" SENGAJA tidak ada: transkrip sudah menyatu di
 * tab "Beasiswa & Pendidikan" dan invoice tampil sebagai baris pada tabel
 * "Dokumen Akademik" di tab "Arsip & Dokumen".
 *
 * @param props Props komponen.
 */
export function BeasiswaDetailPage({ siswaId }: BeasiswaDetailPageProps) {
  const [tab, setTab] = useState(0);
  const [galatFoto, setGalatFoto] = useState<string | null>(null);
  const [mengunggahFoto, setMengunggahFoto] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [editGalat, setEditGalat] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { can } = useAuth();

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

  /**
   * Simpan perubahan data peserta dari modal "Edit Data".
   *
   * Hanya field peserta yang dikirim; upload foto memakai endpoint foto
   * yang sama dengan tombol "Ganti foto".
   */
  async function simpanProfil(values: PesertaFormValues) {
    setEditGalat(null);
    setEditBusy(true);
    try {
      await apiPatch(`/api/siswa/${siswaId}`, {
        nama: values.nama,
        nik: values.nik || undefined,
        jkelamin: values.jkelamin || undefined,
        email: values.email,
        notelp: values.notelp || undefined,
        provinsi: values.provinsi,
        kabkota: values.kabkota || undefined,
        alamat: values.alamat || undefined,
        dientry_oleh: values.dientry_oleh || undefined,
      });
      if (values.__fotoFile) {
        const form = new FormData();
        form.append('photo', values.__fotoFile);
        await apiUpload(`/api/uploads/siswa/${siswaId}/photo`, form);
      }
      await queryClient.invalidateQueries({ queryKey: ['halaman-siswa-beasiswa', siswaId] });
      setEditOpen(false);
    } catch (error) {
      setEditGalat(error instanceof Error ? error.message : 'Data gagal disimpan');
    } finally {
      setEditBusy(false);
    }
  }

  const beasiswaQuery = useQuery({
    // Key-nya dibedakan dari `BeasiswaDetailDrawer` yang memakai
    // `['siswa-beasiswa', id]`. Keduanya memanggil endpoint yang sama, tapi
    // bentuk parsing-nya berbeda — bila key-nya sama, cache bisa berisi
    // bentuk data yang salah saat keduanya hidup bersamaan.
    queryKey: ['halaman-siswa-beasiswa', siswaId],
    queryFn: async () => {
      const response = await apiGet<unknown>(`/api/siswa/${siswaId}/beasiswa`);
      return sebagaiArray<BeasiswaBaris>(response.data);
    },
    enabled: siswaId > 0,
  });

  // Dokumen & pembayaran dipakai di kedua tab: transkrip gabungan (tab 0)
  // dan tabel arsip (tab 1). Karena itu keduanya tidak lagi lazy.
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
  // ringkasan akademik (IPK/periode dari transkrip) dan tabel arsip.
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
  const jenjangTerakhir = utama?.jenjang_pendidikan ?? null;
  const ipk = akademik.ipk.nilai ?? (utama?.ipk !== null && utama?.ipk !== undefined ? String(utama.ipk) : null);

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

      {/* -----------------------------------------------
       * TOP ACTION BAR — kembali, edit, unduh PDF.
       * ----------------------------------------------- */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '8px',
          mb: '16px',
        }}
      >
        <Button
          component={Link}
          to={RUTE.beasiswa}
          variant="outlined"
          size="small"
          disableElevation
          startIcon={
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
              arrow_back
            </span>
          }
          sx={{
            textTransform: 'none',
            borderRadius: '8px',
            borderColor: MODERN.border,
            color: MODERN.textTable,
            background: MODERN.surface,
          }}
        >
          Kembali ke Daftar
        </Button>

        <Box sx={{ ml: 'auto', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {can('siswa', 'edit') ? (
            <Button
              type="button"
              variant="outlined"
              size="small"
              disableElevation
              onClick={() => {
                setEditGalat(null);
                setEditOpen(true);
              }}
              startIcon={
                <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
                  edit
                </span>
              }
              sx={{
                textTransform: 'none',
                borderRadius: '8px',
                borderColor: MODERN.border,
                color: MODERN.textTable,
                background: MODERN.surface,
              }}
            >
              Edit Data
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outlined"
            size="small"
            disableElevation
            disabled={!utama}
            onClick={() => {
              if (utama) void bukaPrintPreview(utama.id);
            }}
            startIcon={
              <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
                file_download
              </span>
            }
            sx={{
              textTransform: 'none',
              borderRadius: '8px',
              borderColor: MODERN.border,
              color: MODERN.textTable,
              background: MODERN.surface,
            }}
          >
            Unduh PDF Profil
          </Button>
        </Box>
      </Box>

      {/* -----------------------------------------------
       * HERO CARD — identitas peserta + 4 stat mini.
       * ----------------------------------------------- */}
      <ModernCard>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'flex-start' }}>
          {/* Sisi kiri: foto, nama, NIK, pill metadata. */}
          <Box sx={{ display: 'flex', gap: '14px', alignItems: 'flex-start', minWidth: 260, flex: '0 1 380px' }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
              <ProfilFoto nama={nama} foto={foto} ukuran={76} />
              <Button
                component="label"
                size="small"
                variant="text"
                disabled={mengunggahFoto || siswaId <= 0}
                sx={{ textTransform: 'none', fontSize: '0.6875rem', minWidth: 0 }}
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
            </Box>

            <Box sx={{ minWidth: 0 }}>
              <Typography
                component="h2"
                sx={{ fontSize: '1.125rem', fontWeight: 700, color: MODERN.text, lineHeight: 1.3 }}
              >
                {nama ?? '—'}
              </Typography>
              <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textMuted, mt: '2px' }}>
                NIK: {identitas.nik.nilai ?? '—'}
              </Typography>

              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px', mt: '10px' }}>
                {[
                  identitas.jenisKelamin.nilai,
                  formatTanggal(siswa?.tanggallahir),
                  identitas.kabKota.nilai,
                  utama?.program_beasiswa ?? null,
                ]
                  .filter((nilai): nilai is string => Boolean(nilai))
                  .map((nilai) => (
                    <Box
                      component="span"
                      key={nilai}
                      sx={{
                        fontSize: '0.6875rem',
                        fontWeight: 600,
                        color: MODERN.textTable,
                        border: `1px solid ${MODERN.border}`,
                        borderRadius: '9999px',
                        px: '9px',
                        py: '2px',
                        background: MODERN.surfaceMuted,
                      }}
                    >
                      {nilai}
                    </Box>
                  ))}
              </Box>

              <Box sx={{ display: 'flex', gap: '6px', flexWrap: 'wrap', mt: '10px' }}>
                <ModernStatusChip value={utama?.status_beasiswa} prefix="Beasiswa" />
                <ModernStatusChip value={utama?.status_siswa} prefix="Siswa" />
              </Box>

              {galatFoto ? (
                <Typography role="alert" sx={{ fontSize: '12px', color: MODERN.danger, mt: '6px' }}>
                  {galatFoto}
                </Typography>
              ) : null}
            </Box>
          </Box>

          {/* Sisi kanan: 4 mini stat sejajar. */}
          <Box
            data-testid="ringkasan-akademik"
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
              gap: '10px',
              flex: '1 1 420px',
              minWidth: 0,
            }}
          >
            <MiniStat
              label={`IPK Kumulatif${jenjangTerakhir ? ` (${jenjangTerakhir})` : ''}`}
              value={ipk ?? '—'}
              sub={[asal(akademik.ipk), akademik.periode.nilai].filter(Boolean).join(' · ') || null}
            />
            <MiniStat label="Provinsi" value={identitas.provinsi.nilai ?? '—'} />
            <MiniStat
              label="Jenjang Pendidikan"
              value={jenjangTerakhir ?? '—'}
              sub={gelarRingkas(jenjangTerakhir, utama?.degree_en) ?? null}
            />
            <MiniStat label="Status Siswa" value={utama?.status_siswa ?? '—'} />
          </Box>
        </Box>

        {/* Identitas lengkap + kelengkapan profil di bawah hero. */}
        <Box
          sx={{
            mt: '16px',
            pt: '12px',
            borderTop: `1px solid ${MODERN.border}`,
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 2fr) minmax(260px, 1fr)' },
            gap: '18px',
          }}
        >
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, columnGap: '18px' }}>
            <ModernInfoRow label="Tanggal Lahir" value={formatTanggal(siswa?.tanggallahir)} />
            <ModernInfoRow label="Jenis Kelamin" value={identitas.jenisKelamin.nilai} hint={asal(identitas.jenisKelamin)} />
            <ModernInfoRow label="Provinsi" value={identitas.provinsi.nilai} hint={asal(identitas.provinsi)} />
            <ModernInfoRow label="Asal Daerah" value={identitas.kabKota.nilai} hint={asal(identitas.kabKota)} />
            <ModernInfoRow label="Email Pribadi" value={siswa?.email ?? null} />
            <ModernInfoRow label="Email Akademik" value={utama?.email_akademik ?? null} />
            <ModernInfoRow label="No. Telp" value={identitas.telepon.nilai} hint={asal(identitas.telepon)} />
            <ModernInfoRow label="Alamat" value={identitas.alamat.nilai} hint={asal(identitas.alamat)} />
          </Box>

          <Box data-testid="kelengkapan-profil">
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: '6px' }}>
              <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text }}>
                Kelengkapan Profil
              </Typography>
              <Typography
                sx={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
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
        </Box>
      </ModernCard>

      {/* -----------------------------------------------
       * TAB NAVIGASI — garis bawah biru pada tab aktif.
       * ----------------------------------------------- */}
      <Box
        data-testid="tab-sticky"
        sx={{
          position: 'sticky',
          top: LEGACY_SIZE.navbarHeight,
          zIndex: 2,
          background: MODERN.canvas,
          mt: '16px',
          pt: '2px',
          pb: '4px',
          mb: '12px',
          borderBottom: `1px solid ${MODERN.border}`,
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

      {/* Tab 0 — panel beasiswa, transkrip terpadu, rincian per jenjang. */}
      {tab === 0 ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <PanelBeasiswaPendidikan baris={baris} akademik={akademik} />

          {/* Panel transkrip terpadu — SEMUA sumber transkrip digabung jadi
              satu tabel (berkas terunggah, data pembayaran, data dokumen,
              transkrip final per jenjang). Satu-satunya tempat transkrip
              tampil; tidak ada tab "Transkrip & Invoice" terpisah. */}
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

          {baris.length > 0 ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {baris.map((item) => (
                <Box
                  key={`detail-${item.id}`}
                  sx={{
                    border: `1px solid ${MODERN.border}`,
                    borderRadius: `${MODERN.radius.card}px`,
                    background: MODERN.surface,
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

      {/* Tab 1 — Arsip & Dokumen: satu kartu, tabel per kategori. */}
      {tab === 1 ? (
        <PanelArsipDokumen
          siswaId={siswaId}
          sumber={{
            dokumen: (dokumenQuery.data ?? []) as unknown as import('./arsipDokumen').DokumenArsip[],
            unggahan: unggahan as unknown as import('./arsipDokumen').UnggahanArsip[],
            pembayaran: (pembayaranQuery.data ?? []) as unknown as import('./arsipDokumen').PembayaranArsip[],
            beasiswa: baris.map((item) => ({
              id: item.id,
              jenjang_pendidikan: item.jenjang_pendidikan,
              final_transcript: item.final_transcript ?? null,
              ijazah_diploma: item.ijazah_diploma ?? null,
              panduan_kurikulum: item.panduan_kurikulum ?? null,
            })),
          }}
        />
      ) : null}

      {memuat ? (
        <Typography variant="body2" sx={{ color: MODERN.textMuted, mt: '12px' }}>
          Memuat data…
        </Typography>
      ) : null}

      {/* Modal Edit Data — memakai ulang form peserta (Data Siswa). */}
      <SiswaFormModal
        open={editOpen}
        initialValues={{
          nama: nama ?? '',
          nik: identitas.nik.nilai ?? '',
          jkelamin: (identitas.jenisKelamin.nilai ?? undefined) as PesertaFormValues['jkelamin'],
          email: siswa?.email ?? '',
          notelp: identitas.telepon.nilai ?? '',
          provinsi: identitas.provinsi.nilai ?? '',
          kabkota: identitas.kabKota.nilai ?? '',
          alamat: identitas.alamat.nilai ?? '',
          profilephoto: foto ?? '',
          dientry_oleh: utama?.dientry_oleh ?? '',
          id: siswaId,
        }}
        busy={editBusy}
        error={editGalat ?? undefined}
        onClose={() => setEditOpen(false)}
        onSubmit={(values) => {
          void simpanProfil(values);
        }}
      />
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
