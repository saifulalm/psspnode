import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Button, Skeleton, Typography } from '@mui/material';
import { Link, useNavigate } from 'react-router-dom';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernCard } from '../../components/modern/ModernCard';
import { ModernStatCard } from '../../components/modern/ModernStatCard';
import { ModernInfoRow } from '../../components/modern/ModernInfoRow';
import { ModernEmptyState } from '../../components/modern/ModernEmptyState';
import { useAuth } from '../../auth/AuthContext';
import { useAksesSiswa } from '../../auth/useAksesSiswa';
import { pesanGalat } from '../../lib/pesanGalat';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';
import { useI18n } from '../../i18n/I18nProvider';
import { RUTE } from '../../lib/rute';
import { fetchPortal, type PortalData } from './api';
import { TombolLihatBerkas } from '../dokumen/TombolLihatBerkas';

/**
 * Portal mahasiswa — dashboard pribadi read-only.
 *
 * Satu layar, tiga blok: identitas + status akademik, riwayat pembayaran,
 * dan dokumen. Tidak ada tombol tambah/ubah/hapus di mana pun; data diambil
 * dari `GET /api/portal/me` yang selalu memakai `siswa_id` milik akun login.
 */

/** Tanggal ISO → "12 Mei 2025" (atau "—"). */
function tanggal(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Nominal dengan 2 desimal + kode mata uang bila ada. */
function nominal(value: string | null, mataUang?: string | null): string {
  if (value === null || value === undefined) return '—';
  const angka = Number(value);
  if (Number.isNaN(angka)) return value;
  const teks = angka.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return mataUang ? `${teks} ${mataUang}` : teks;
}

/** Inisial nama untuk avatar. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/** Chip status pembayaran. */
function StatusPembayaran({ status }: { status: string | null }) {
  const lunas = status === 'Sudah Dibayar';
  const adaStatus = Boolean(status);
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        px: '9px',
        py: '2px',
        borderRadius: `${MODERN_RADIUS.chip}px`,
        fontSize: '12px',
        fontWeight: 700,
        whiteSpace: 'nowrap',
        color: lunas ? MODERN.success : adaStatus ? MODERN.warning : MODERN.textMuted,
        background: lunas ? MODERN.successLight : adaStatus ? MODERN.warningLight : MODERN.surfaceMuted,
        border: `1px solid ${MODERN.border}`,
      }}
    >
      <span className="material-icons" style={{ fontSize: 13 }}>
        {lunas ? 'check_circle' : adaStatus ? 'schedule' : 'remove_circle_outline'}
      </span>
      {lunas ? 'Sudah dibayar' : status || 'Belum ada status'}
    </Box>
  );
}

/** Isi portal setelah data tersedia. */
function PortalContent({ data }: { data: PortalData }) {
  const { t } = useI18n();
  const { boleh } = useAksesSiswa();
  const { siswa, akademik, ringkasan, pembayaran, dokumen } = data;
  // Kartu yang fiturnya dimatikan administrator disembunyikan; server tetap
  // menolak endpoint modulnya (403) bila dipanggil langsung.
  const bolehBeasiswa = boleh('beasiswa');
  const bolehPembayaran = boleh('pembayaran');
  const bolehDokumen = boleh('dokumen');

  return (
    <>
      <Box
        sx={{
          display: 'flex',
          gap: '16px',
          alignItems: 'center',
          p: '18px 20px',
          mb: '16px',
          background: MODERN.surface,
          border: `1px solid ${MODERN.border}`,
          borderRadius: `${MODERN_RADIUS.panel}px`,
        }}
      >
        <Box
          aria-hidden="true"
          sx={{
            flex: '0 0 auto',
            width: 56,
            height: 56,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            fontWeight: 800,
            fontSize: '1.125rem',
            color: MODERN.primary,
            background: MODERN.primaryLight,
          }}
        >
          {initials(siswa.nama)}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" sx={{ fontWeight: 800, fontSize: '1.125rem', color: MODERN.text }}>
            {siswa.nama}
          </Typography>
          <Typography sx={{ fontSize: '0.875rem', color: MODERN.textMuted }}>
            {akademik?.universitas ?? 'Universitas belum tercatat'}
            {akademik?.jurusan ? ` · ${akademik.jurusan}` : ''}
          </Typography>
          <Box sx={{ display: 'flex', gap: '6px', flexWrap: 'wrap', mt: '6px' }}>
            <Box
              component="span"
              sx={{
                px: '8px',
                py: '2px',
                borderRadius: `${MODERN_RADIUS.chip}px`,
                fontSize: '12px',
                fontWeight: 700,
                color: MODERN.success,
                background: MODERN.successLight,
              }}
            >
              {akademik?.status_siswa ?? 'Status belum tercatat'}
            </Box>
            <Box
              component="span"
              sx={{
                px: '8px',
                py: '2px',
                borderRadius: `${MODERN_RADIUS.chip}px`,
                fontSize: '12px',
                fontWeight: 700,
                color: MODERN.textTable,
                background: MODERN.surfaceMuted,
              }}
            >
              {siswa.email}
            </Box>
          </Box>
        </Box>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gap: '12px',
          gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' },
          mb: '16px',
        }}
      >
        {bolehPembayaran && <ModernStatCard label="Invoice" value={String(ringkasan.total_tagihan)} icon="receipt" caption="Total tagihan" />}
        {bolehPembayaran && <ModernStatCard label="Sudah dibayar" value={String(ringkasan.sudah_dibayar)} icon="check_circle" caption="Lunas" accent={MODERN.success} />}
        {bolehPembayaran && <ModernStatCard label="Belum dibayar" value={String(ringkasan.belum_dibayar)} icon="schedule" caption="Perlu tindak lanjut" accent={MODERN.warning} />}
        {bolehDokumen && <ModernStatCard label="Dokumen" value={String(ringkasan.dokumen)} icon="folder_open" caption="Tersimpan" accent={MODERN.info} />}
      </Box>

      <Box sx={{ display: 'grid', gap: '16px', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) minmax(0, 1.4fr)' } }}>
        <Box sx={{ display: 'grid', gap: '16px', alignContent: 'start' }}>
          {bolehBeasiswa && <ModernCard title={t('portal.akademik')} subtitle={t('portal.akademikSub')}>
            <Box sx={{ p: '16px', display: 'grid', gap: '10px' }}>
              <ModernInfoRow label="Universitas" value={akademik?.universitas} />
              <ModernInfoRow label="Jurusan" value={akademik?.jurusan} />
              <ModernInfoRow label="Jenjang" value={akademik?.jenjang} />
              <ModernInfoRow label="Negara" value={akademik?.negara} />
              <ModernInfoRow label="IPK" value={akademik?.ipk} />
              <ModernInfoRow
                label="Periode"
                value={
                  akademik?.tahun_dimulai || akademik?.tahun_akhir
                    ? `${akademik?.tahun_dimulai ?? '—'} – ${akademik?.tahun_akhir ?? 'sekarang'}`
                    : null
                }
              />
              <ModernInfoRow label="Status beasiswa" value={akademik?.status_beasiswa} />
            </Box>
          </ModernCard>}

          <ModernCard title={t('portal.identitas')} subtitle={t('portal.identitasSub')}>
            <Box sx={{ p: '16px', display: 'grid', gap: '10px' }}>
              <ModernInfoRow label="NIK" value={siswa.nik} />
              <ModernInfoRow label="Jenis kelamin" value={siswa.jkelamin} />
              <ModernInfoRow label="Tanggal lahir" value={tanggal(siswa.tanggallahir)} />
              <ModernInfoRow label="Telepon" value={siswa.notelp} />
              <ModernInfoRow label="Provinsi" value={siswa.provinsi} />
              <ModernInfoRow label="Alamat" value={siswa.alamat} />
            </Box>
          </ModernCard>
        </Box>

        <Box sx={{ display: 'grid', gap: '16px', alignContent: 'start' }}>
          {bolehPembayaran && <ModernCard
            title={t('portal.riwayat')}
            subtitle={t('portal.riwayatSub', { jumlah: pembayaran.length, total: nominal(ringkasan.nominal_tagihan, akademik?.pembiayaan.mata_uang) })}
          >
            {pembayaran.length === 0 ? (
              <ModernEmptyState
                icon="receipt"
                title={t('portal.tanpaInvoice')}
                description="Invoice akan muncul di sini setelah administrator menerbitkannya."
              />
            ) : (
              <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {pembayaran.map((row, index) => {
                  const url = row.invoice_url;
                  return (
                    <Box
                      component="li"
                      key={row.id}
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) auto' },
                        gap: '8px',
                        alignItems: 'center',
                        px: '16px',
                        py: '12px',
                        borderTop: index === 0 ? 'none' : `1px solid ${MODERN.rowDivider}`,
                      }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 700, fontSize: '0.875rem', color: MODERN.text }}>
                          {[row.semester, row.tahun_akademik].filter(Boolean).join(' ') || `Invoice #${row.id}`}
                        </Typography>
                        <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
                          Terbit {tanggal(row.tanggal_rilis_invoice)}
                          {row.tanggal_pembayaran ? ` · Dibayar ${tanggal(row.tanggal_pembayaran)}` : ''}
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <StatusPembayaran status={row.status_pembayaran} />
                        <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.textTable, fontVariantNumeric: 'tabular-nums' }}>
                          {nominal(row.total_invoice, akademik?.pembiayaan.mata_uang)}
                        </Typography>
                        {url ? (
                          <TombolLihatBerkas
                            nilai={url}
                            judul={`Invoice ${row.semester ?? ''} ${row.tahun_akademik ?? ''}`.trim()}
                            sx={{
                              gap: '8px',
                              px: '8px',
                              py: '6px',
                              borderRadius: '8px',
                              color: MODERN.primary,
                              fontWeight: 600,
                              '&:hover': { background: MODERN.surfaceMuted },
                            }}
                          >
                            <span className="material-icons" style={{ fontSize: 18 }}>
                              picture_as_pdf
                            </span>
                            Invoice
                          </TombolLihatBerkas>
                        ) : (
                          <Typography sx={{ fontSize: '12px', color: MODERN.textMuted }}>
                            Berkas belum tersedia
                          </Typography>
                        )}
                        {row.bukti_url ? (
                          <TombolLihatBerkas
                            nilai={row.bukti_url}
                            judul={`Bukti pembayaran ${row.semester ?? ''} ${row.tahun_akademik ?? ''}`.trim()}
                            sx={{
                              px: '8px',
                              py: '6px',
                              borderRadius: '8px',
                              color: MODERN.primary,
                              fontWeight: 600,
                              '&:hover': { background: MODERN.surfaceMuted },
                            }}
                          >
                            Bukti
                          </TombolLihatBerkas>
                        ) : null}
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            )}
          </ModernCard>}

          {bolehDokumen && <ModernCard title={t('portal.dokumen')} subtitle={t('portal.dokumenSub')}>
            {dokumen.length === 0 ? (
              <ModernEmptyState
                icon="folder_open"
                title={t('portal.tanpaDokumen')}
                description="Dokumen yang diunggah administrator akan tampil di sini."
              />
            ) : (
              <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {dokumen.map((row, index) => (
                  <Box
                    component="li"
                    key={row.id}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      px: '16px',
                      py: '12px',
                      borderTop: index === 0 ? 'none' : `1px solid ${MODERN.rowDivider}`,
                    }}
                  >
                    <Box sx={{ display: 'flex', gap: '10px', alignItems: 'center', minWidth: 0 }}>
                      <span className="material-icons" style={{ fontSize: 20, color: MODERN.primary }}>
                        description
                      </span>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontSize: '0.875rem', fontWeight: 600, color: MODERN.text }} noWrap>
                          {row.tipe}
                        </Typography>
                        <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted }} noWrap>
                          {row.nama_file} · {tanggal(row.tanggal)}
                        </Typography>
                      </Box>
                    </Box>
                    <TombolLihatBerkas
                      nilai={row.url}
                      judul={`${row.tipe}: ${row.nama_file}`}
                      sx={{
                        px: '12px',
                        py: '6px',
                        minHeight: 40,
                        borderRadius: '8px',
                        border: `1px solid ${MODERN.border}`,
                        color: MODERN.textTable,
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        '&:hover': { background: MODERN.surfaceMuted },
                      }}
                    >
                      Lihat
                    </TombolLihatBerkas>
                  </Box>
                ))}
              </Box>
            )}
          </ModernCard>}
        </Box>
      </Box>
    </>
  );
}

/** Halaman portal mahasiswa. */
export function PortalPage() {
  const { t } = useI18n();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const portal = useQuery({ queryKey: ['portal', 'me'], queryFn: async () => (await fetchPortal()).data });

  async function keluar() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <ModernPage>
      <ModernPageHeader
        eyebrow={t('portal.eyebrow').toUpperCase()}
        title={t('portal.sapaan', { nama: user?.name?.split(' ')[0] ?? t('portal.siswa') })}
        subtitle={t('portal.sub')}
        meta={
          <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
            Data akademik tetap diubah lewat administrator PSSP.
          </Typography>
        }
        actions={
          <Button
            component={Link}
            to={RUTE.portalProfil}
            sx={{
              textTransform: 'none',
              fontWeight: 700,
              minHeight: 44,
              px: '16px',
              borderRadius: `${MODERN_RADIUS.control}px`,
              bgcolor: MODERN.primary,
              color: '#FFFFFF',
              boxShadow: 'none',
              '&:hover': { bgcolor: MODERN.primaryDark, boxShadow: 'none' },
            }}
          >
            Lengkapi profil
          </Button>
        }
      />

      {portal.error ? (
        <Box sx={{ maxWidth: 560 }}>
          <Alert severity="warning" role="alert" sx={{ mb: '12px' }}>
            {pesanGalat(portal.error, 'Data portal belum dapat dimuat')}
          </Alert>
          <Button variant="outlined" onClick={() => void portal.refetch()} sx={{ textTransform: 'none' }}>
            Coba lagi
          </Button>
        </Box>
      ) : portal.isLoading || !portal.data ? (
        <Box aria-busy="true" aria-label="Memuat data portal" sx={{ display: 'grid', gap: '12px' }}>
          <Skeleton variant="rounded" height={92} />
          <Box sx={{ display: 'grid', gap: '12px', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
            {[0, 1, 2, 3].map((key) => (
              <Skeleton key={key} variant="rounded" height={96} />
            ))}
          </Box>
          <Skeleton variant="rounded" height={320} />
        </Box>
      ) : (
        <PortalContent data={portal.data} />
      )}

      <Box sx={{ mt: '24px', display: 'flex', justifyContent: 'flex-end' }}>
        <Button onClick={() => void keluar()} sx={{ textTransform: 'none', color: MODERN.textMuted }}>
          Keluar dari akun
        </Button>
      </Box>
    </ModernPage>
  );
}
