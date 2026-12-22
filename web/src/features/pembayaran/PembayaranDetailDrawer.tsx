import { Alert, Box, Chip, Drawer, IconButton, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../../api/client';
import { ModernInfoRow } from '../../components/modern/ModernInfoRow';
import { ModernStatCard } from '../../components/modern/ModernStatCard';
import { ModernStatusChip } from '../../components/modern/ModernStatusChip';
import { ModernEmptyState } from '../../components/modern/ModernEmptyState';
import { labelJenjang } from '../../lib/jenjang';
import { TombolLihatBerkas } from '../dokumen/TombolLihatBerkas';
import {
  MODERN,
  MODERN_ANIM,
  MODERN_GRADIENT,
  MODERN_MOTION,
  MODERN_SHADOW,
} from '../../theme/modernTokens';

/**
 * Drawer detail Invoice & Transkrip (R13).
 *
 * Menampilkan satu baris `pembayaran` secara lengkap:
 * - header: nama peserta, status chip, lokasi,
 * - KPI: nominal invoice, tahun akademik, status, tanggal bayar,
 * - section: Dokumen, Rilis & Tanggal, Pembayaran, Administrasi.
 *
 * Bila endpoint gagal, pesan galat tampil DI DALAM drawer — halaman
 * utama tidak boleh ikut crash.
 */

/** Bentuk detail pembayaran dari API. */
export interface PembayaranDetail {
  id: number;
  siswa_id: number;
  tahun_akademik: number | null;
  semester: string | null;
  /** Jenjang studi invoice/transkrip ini (S1, S2, D3, Profesi, ...). */
  jenjang?: string | null;
  nama_siswa: string | null;
  provinsi: string | null;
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
  created_at?: string | null;
  updated_at?: string | null;
  /** Relasi siswa. */
  siswa?: {
    nama: string | null;
    provinsi: string | null;
    kabkota: string | null;
    nik?: string | null;
    email?: string | null;
    notelp?: string | null;
    jkelamin?: string | null;
  } | null;
}

/** Props PembayaranDetailDrawer. */
export interface PembayaranDetailDrawerProps {
  /** Drawer terbuka? */
  open: boolean;
  /** Id baris yang dipilih (null = tak ada detail). */
  id: number | null;
  /** Dipanggil saat drawer ditutup. */
  onClose: () => void;
}

/**
 * Format nominal invoice.
 *
 * @param nilai Nominal mentah.
 */
function formatNominal(nilai: number | null | undefined): string {
  if (nilai === null || nilai === undefined) return '—';
  const angka = Number(nilai);
  if (Number.isNaN(angka)) return '—';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(angka);
}

/**
 * Format tanggal menjadi `DD MMM YYYY`.
 *
 * @param nilai Tanggal mentah (ISO atau YYYY-MM-DD).
 */
function formatTanggal(nilai: string | null | undefined): string {
  if (!nilai) return '—';
  const parsed = new Date(nilai);
  if (Number.isNaN(parsed.getTime())) return nilai;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

/**
 * Tautan unduh dokumen.
 *
 * Path relatif (`uploads/files/xxx.pdf`) disajikan lewat
 * `/api/uploads/<nama>` — endpoint yang butuh login + row-scope check.
 * URL absolut (data legacy) dipakai apa adanya.
 *
 * @param nilai Path / URL dokumen.
 */
function tautanDokumen(nilai: string | null | undefined): string | null {
  if (!nilai) return null;
  if (/^https?:\/\//i.test(nilai)) return nilai;
  const nama = nilai.split('/').pop();
  return nama ? `/api/uploads/${nama}` : null;
}

/**
 * Satu section data di dalam kartu.
 *
 * @param props Props section.
 */
function Section({
  judul,
  ikon,
  children,
}: {
  judul: string;
  ikon: string;
  children: ReactNode;
}) {
  return (
    <Box
      data-testid="pembayaran-section"
      sx={{
        background: MODERN.surface,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN.radius.card}px`,
        boxShadow: MODERN_SHADOW.sm,
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          px: '14px',
          py: '10px',
          background: MODERN_GRADIENT.neutralSoft,
          borderBottom: `1px solid ${MODERN.border}`,
        }}
      >
        <span
          className="material-icons"
          aria-hidden="true"
          style={{ fontSize: 16, color: MODERN.primary }}
        >
          {ikon}
        </span>
        <Typography
          component="h3"
          sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text }}
        >
          {judul}
        </Typography>
      </Box>
      <Box sx={{ px: '14px', py: '4px' }}>{children}</Box>
    </Box>
  );
}

/**
 * Drawer detail invoice & transkrip.
 *
 * @param props Props drawer.
 */
export function PembayaranDetailDrawer({ open, id, onClose }: PembayaranDetailDrawerProps) {
  const detailQuery = useQuery({
    queryKey: ['pembayaran-detail', id],
    queryFn: async () => {
      const response = await apiGet<PembayaranDetail>(`/api/pembayaran/${id}`);
      return response.data;
    },
    enabled: open && id !== null,
  });

  const data = detailQuery.data;
  const nama = data?.nama_siswa ?? data?.siswa?.nama ?? null;
  const lokasi = [data?.provinsi ?? data?.siswa?.provinsi, data?.siswa?.kabkota]
    .filter(Boolean)
    .join(', ');

  const tautanInvoice = tautanDokumen(data?.invoice_link);
  const tautanTranskrip = tautanDokumen(data?.transcript_link);
  const tautanBukti = tautanDokumen(data?.bukti_pembayaran);
  const jenjangDokumen = data?.jenjang ? ` ${data.jenjang}` : '';

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: {
            width: { xs: '100%', sm: 520 },
            maxWidth: '100%',
            background: MODERN.canvas,
            boxShadow: MODERN_SHADOW.lg,
          },
        },
      }}
    >
      {/* HEADER — identitas peserta */}
      <Box
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 2,
          background: MODERN_GRADIENT.paperSoft,
          borderBottom: `1px solid ${MODERN.border}`,
          px: { xs: '16px', sm: '20px' },
          pt: '14px',
          pb: '16px',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
          <Box
            aria-hidden="true"
            sx={{
              width: 44,
              height: 44,
              borderRadius: `${MODERN.radius.circle}px`,
              background: MODERN.primaryLight,
              color: MODERN.primary,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <span className="material-icons" style={{ fontSize: 22 }}>
              receipt
            </span>
          </Box>

          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography
              component="h2"
              sx={{ fontSize: '1.0625rem', fontWeight: 700, color: MODERN.text, lineHeight: 1.3 }}
            >
              {nama ?? (id !== null ? `Memuat data #${id}…` : '—')}
            </Typography>
            <Typography component="p" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
              Invoice &amp; Transkrip
            </Typography>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px', mt: '8px' }}>
              <ModernStatusChip value={data?.status_pembayaran} prefix="Status" />
              {data?.semester ? (
                <Chip
                  label={`Semester ${data.semester}`}
                  size="small"
                  variant="outlined"
                  sx={{ borderRadius: `${MODERN.radius.chip}px`, borderColor: MODERN.border }}
                />
              ) : null}
            </Box>
          </Box>

          <IconButton
            aria-label="Tutup detail"
            onClick={onClose}
            size="small"
            sx={{
              color: MODERN.textMuted,
              background: MODERN.surface,
              borderRadius: '8px',
              flexShrink: 0,
              '&:hover': { background: MODERN.hover, color: MODERN.text },
            }}
          >
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
              close
            </span>
          </IconButton>
        </Box>

        {lokasi ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '4px', mt: '10px' }}>
            <span
              className="material-icons"
              aria-hidden="true"
              style={{ fontSize: 14, color: MODERN.textMuted }}
            >
              location_on
            </span>
            <Typography component="span" sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
              {lokasi}
            </Typography>
          </Box>
        ) : null}
      </Box>

      {/* ISI — KPI + section */}
      <Box sx={{ px: { xs: '16px', sm: '20px' }, py: '16px', overflowY: 'auto' }}>
        {detailQuery.isError ? (
          <Alert severity="error" role="alert" sx={{ mb: '16px' }}>
            {detailQuery.error instanceof Error
              ? detailQuery.error.message
              : 'Gagal memuat detail invoice'}
          </Alert>
        ) : null}

        {detailQuery.isPending ? (
          <Typography component="p" sx={{ fontSize: '0.875rem', color: MODERN.textMuted }}>
            Memuat detail…
          </Typography>
        ) : null}

        {data ? (
          <Box
            sx={{
              display: 'grid',
              gap: '16px',
              animation: `${MODERN_ANIM.fadeUp} ${MODERN_MOTION.base} ${MODERN_MOTION.easeOut} both`,
            }}
          >
            {/* KPI ringkas */}
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                gap: '12px',
              }}
            >
              <ModernStatCard
                label="Total Invoice"
                value={formatNominal(data.total_invoice)}
                icon="account_balance_wallet"
                caption={`Tahun ${data.tahun_akademik ?? '—'}${data.semester ? ` · ${data.semester}` : ''}`}
                accent={MODERN.primary}
                background={MODERN_GRADIENT.primarySoft}
              />
              <ModernStatCard
                label="Status Pembayaran"
                value={data.status_pembayaran ?? '—'}
                icon="done_all"
                caption={`Dibayar ${formatTanggal(data.tanggal_pembayaran)}`}
                accent={
                  data.status_pembayaran === 'Sudah Dibayar' ? MODERN.success : MODERN.warning
                }
                background={
                  data.status_pembayaran === 'Sudah Dibayar'
                    ? MODERN_GRADIENT.successSoft
                    : MODERN_GRADIENT.warningSoft
                }
              />
            </Box>

            <Section judul="Peserta" ikon="person">
              <ModernInfoRow label="Nama Siswa" value={data.nama_siswa ?? data.siswa?.nama} />
              <ModernInfoRow label="NIK" value={data.siswa?.nik} />
              <ModernInfoRow label="Jenis Kelamin" value={data.siswa?.jkelamin} />
              <ModernInfoRow label="Provinsi" value={data.provinsi ?? data.siswa?.provinsi} />
              <ModernInfoRow label="Kab/Kota" value={data.siswa?.kabkota} />
              <ModernInfoRow label="Email" value={data.siswa?.email} />
              <ModernInfoRow label="No. Telp" value={data.siswa?.notelp} />
            </Section>

            <Section judul="Dokumen" ikon="description">
              {tautanInvoice || tautanTranskrip || tautanBukti ? (
                <Box sx={{ display: 'grid', gap: '8px', py: '10px' }}>
                  {tautanInvoice ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span
                        className="material-icons"
                        aria-hidden="true"
                        style={{ fontSize: 16, color: MODERN.primary }}
                      >
                        picture_as_pdf
                      </span>
                      <TombolLihatBerkas
                        nilai={data.invoice_link}
                        judul={`Invoice${jenjangDokumen}`}
                        sx={{ fontSize: '0.8125rem', color: MODERN.primary, wordBreak: 'break-all', '&:hover': { textDecoration: 'underline' } }}
                      >
                        Invoice{jenjangDokumen} — {(data.invoice_link ?? '').split('/').pop()}
                      </TombolLihatBerkas>
                    </Box>
                  ) : null}
                  {tautanTranskrip ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span
                        className="material-icons"
                        aria-hidden="true"
                        style={{ fontSize: 16, color: MODERN.primary }}
                      >
                        description
                      </span>
                      <TombolLihatBerkas
                        nilai={data.transcript_link}
                        judul={`Transkrip${jenjangDokumen}`}
                        sx={{ fontSize: '0.8125rem', color: MODERN.primary, wordBreak: 'break-all', '&:hover': { textDecoration: 'underline' } }}
                      >
                        Transkrip{jenjangDokumen} — {(data.transcript_link ?? '').split('/').pop()}
                      </TombolLihatBerkas>
                    </Box>
                  ) : null}
                  {tautanBukti ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span
                        className="material-icons"
                        aria-hidden="true"
                        style={{ fontSize: 16, color: MODERN.primary }}
                      >
                        receipt
                      </span>
                      <TombolLihatBerkas
                        nilai={data.bukti_pembayaran}
                        judul="Bukti Pembayaran"
                        sx={{ fontSize: '0.8125rem', color: MODERN.primary, wordBreak: 'break-all', '&:hover': { textDecoration: 'underline' } }}
                      >
                        Bukti Pembayaran — {(data.bukti_pembayaran ?? '').split('/').pop()}
                      </TombolLihatBerkas>
                    </Box>
                  ) : null}
                </Box>
              ) : (
                <Box sx={{ py: '10px' }}>
                  <ModernEmptyState
                    title="Belum ada dokumen"
                    description="Dokumen invoice, transkrip, atau bukti pembayaran belum diunggah untuk baris ini."
                    icon="description"
                  />
                </Box>
              )}
              <ModernInfoRow label="Keterangan Invoice" value={data.keterangan_invoice} />
            </Section>

            <Section judul="Rilis & Tanggal" ikon="date_range">
              <ModernInfoRow
                label="Tahun Akademik"
                value={data.tahun_akademik !== null ? String(data.tahun_akademik) : null}
              />
              <ModernInfoRow label="Semester" value={data.semester} />
              <ModernInfoRow label="Jenjang Studi" value={labelJenjang(data.jenjang)} />
              <ModernInfoRow
                label="Tanggal Rilis Invoice"
                value={formatTanggal(data.tanggal_rilis_invoice)}
              />
              <ModernInfoRow
                label="Tanggal Rilis Transkrip"
                value={formatTanggal(data.tanggal_rilis_transcript)}
              />
              <ModernInfoRow
                label="Tanggal Pembayaran"
                value={formatTanggal(data.tanggal_pembayaran)}
              />
            </Section>

            <Section judul="Administrasi" ikon="label">
              <ModernInfoRow label="Aktif Record" value={data.aktif_record ? 'Ya' : 'Tidak'} />
              <ModernInfoRow label="Dientry Oleh" value={data.dientry_oleh} />
              <ModernInfoRow label="Dibuat" value={formatTanggal(data.created_at)} />
              <ModernInfoRow label="Diperbarui" value={formatTanggal(data.updated_at)} />
            </Section>
          </Box>
        ) : null}
      </Box>
    </Drawer>
  );
}
