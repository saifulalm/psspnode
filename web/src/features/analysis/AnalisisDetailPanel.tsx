import { useQuery } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
  Drawer,
  IconButton,
  Skeleton,
  Typography,
} from '@mui/material';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import { useI18n } from '../../i18n/I18nProvider';
import { apiGet } from '../../api/client';
import { PETA, PETA_NUMERIC, PETA_RADIUS, PETA_SHADOW } from '../../theme/petaTenang';

/** Dimensi grafik yang bisa dibuka detailnya. */
export type DimensiDetail = 'provinsi' | 'status_siswa' | 'status_beasiswa' | 'jenjang' | 'negara';

/** Sasaran drill-down: satu irisan grafik. */
export interface DetailTarget {
  dimensi: DimensiDetail;
  nilai: string;
}

/** Filter aktif halaman Analysis (dikirim ulang agar irisan tetap konsisten). */
export interface DetailFilter {
  provinsi: string;
  status_siswa: string;
  status_beasiswa: string;
  jenjang_pendidikan: string;
  negara: string;
}

interface DetailBaris {
  beasiswaId: string;
  siswaId: string | null;
  nama: string;
  universitas: string | null;
  jurusan: string | null;
  jenjang: string | null;
  statusSiswa: string | null;
  statusBeasiswa: string | null;
  negara: string | null;
  provinsi: string | null;
  ipk: number | null;
}

interface DetailHasil {
  dimensi: DimensiDetail;
  nilai: string;
  total: number;
  baris: DetailBaris[];
  dibatasi: boolean;
}

const angka = new Intl.NumberFormat('id-ID');

/**
 * Panel kanan berisi daftar peserta di balik satu angka grafik.
 *
 * Angka `total` berasal dari endpoint yang memakai filter & row-scope sama
 * dengan agregasi, jadi selalu sama dengan label pada baris yang diklik.
 */
export function AnalisisDetailPanel({
  target,
  filter,
  onClose,
  onTerapkanFilter,
}: {
  target: DetailTarget | null;
  filter: DetailFilter;
  onClose: () => void;
  onTerapkanFilter: (dimensi: DimensiDetail, nilai: string) => void;
}) {
  const { t } = useI18n();

  const detailQuery = useQuery({
    queryKey: ['analisis-detail', target?.dimensi, target?.nilai, filter],
    enabled: target !== null,
    queryFn: async () => {
      const response = await apiGet<DetailHasil>(
        `/api/dashboard/analytics/detail?${new URLSearchParams({
          dimensi: target?.dimensi ?? 'provinsi',
          nilai: target?.nilai ?? '',
          ...(filter.provinsi ? { provinsi: filter.provinsi } : {}),
          ...(filter.status_siswa ? { status_siswa: filter.status_siswa } : {}),
          ...(filter.status_beasiswa ? { status_beasiswa: filter.status_beasiswa } : {}),
          ...(filter.jenjang_pendidikan ? { jenjang_pendidikan: filter.jenjang_pendidikan } : {}),
          ...(filter.negara ? { negara: filter.negara } : {}),
        }).toString()}`,
      );
      return response.data;
    },
  });

  const labelDimensi = target
    ? t(`analisis.dimensi.${target.dimensi}` as 'analisis.dimensi.provinsi')
    : '';

  return (
    <Drawer
      anchor="right"
      open={target !== null}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: {
            width: { xs: '100%', sm: 480, md: 520 },
            bgcolor: PETA.bg,
            borderLeft: `1px solid ${PETA.border}`,
            boxShadow: PETA_SHADOW.md,
          },
        },
      }}
    >
      <Box
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 1,
          bgcolor: PETA.surface,
          borderBottom: `1px solid ${PETA.border}`,
          px: 2.5,
          pt: 2.25,
          pb: 2,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography
              sx={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: PETA.accentDark,
              }}
            >
              {labelDimensi}
            </Typography>
            <Typography
              component="h2"
              sx={{
                mt: 0.5,
                fontSize: 19,
                fontWeight: 700,
                lineHeight: 1.3,
                color: PETA.text,
                overflowWrap: 'anywhere',
              }}
            >
              {target?.nilai || '—'}
            </Typography>
            {detailQuery.data ? (
              <Typography sx={{ mt: 0.75, fontSize: 12.5, color: PETA.muted }}>
                {t('analisis.detailTotal', { jumlah: angka.format(detailQuery.data.total) })}
                {detailQuery.data.dibatasi
                  ? ` · ${t('analisis.detailDibatasi', {
                      tampil: angka.format(detailQuery.data.baris.length),
                      total: angka.format(detailQuery.data.total),
                    })}`
                  : ''}
              </Typography>
            ) : null}
          </Box>
          <IconButton
            aria-label={t('umum.tutup')}
            onClick={onClose}
            sx={{ color: PETA.muted, minWidth: 44, minHeight: 44 }}
          >
            <CloseOutlinedIcon fontSize="small" />
          </IconButton>
        </Box>
        {target ? (
          <Button
            size="small"
            onClick={() => onTerapkanFilter(target.dimensi, target.nilai)}
            startIcon={<FilterAltOutlinedIcon sx={{ fontSize: 16 }} />}
            sx={{
              mt: 1.25,
              textTransform: 'none',
              fontSize: 12.5,
              fontWeight: 600,
              minHeight: 40,
              color: PETA.accentDark,
              bgcolor: PETA.accentSoft,
              borderRadius: '999px',
              px: 1.5,
              '&:hover': { bgcolor: PETA.accentLine },
            }}
          >
            {t('analisis.detailTerapkan')}
          </Button>
        ) : null}
      </Box>

      <Box sx={{ px: 2.5, py: 2, display: 'grid', gap: 1.25 }}>
        {detailQuery.isLoading ? (
          <>
            <Skeleton variant="rounded" height={78} sx={{ borderRadius: `${PETA_RADIUS.card}px` }} />
            <Skeleton variant="rounded" height={78} sx={{ borderRadius: `${PETA_RADIUS.card}px` }} />
            <Skeleton variant="rounded" height={78} sx={{ borderRadius: `${PETA_RADIUS.card}px` }} />
            <Skeleton variant="rounded" height={78} sx={{ borderRadius: `${PETA_RADIUS.card}px` }} />
          </>
        ) : detailQuery.isError ? (
          <Box
            sx={{
              p: 2,
              borderRadius: `${PETA_RADIUS.card}px`,
              border: `1px solid ${PETA.border}`,
              bgcolor: PETA.surface,
            }}
          >
            <Typography sx={{ fontSize: 13.5, fontWeight: 600, color: PETA.text }}>
              {t('analisis.detailGalat')}
            </Typography>
            <Typography sx={{ mt: 0.5, fontSize: 12.5, color: PETA.muted }}>
              {detailQuery.error instanceof Error ? detailQuery.error.message : ''}
            </Typography>
            <Button
              size="small"
              onClick={() => void detailQuery.refetch()}
              sx={{ mt: 1, textTransform: 'none', minHeight: 40, color: PETA.accentDark }}
            >
              {t('umum.cobaLagi')}
            </Button>
          </Box>
        ) : detailQuery.data && detailQuery.data.baris.length === 0 ? (
          <Box
            sx={{
              p: 2.5,
              textAlign: 'center',
              borderRadius: `${PETA_RADIUS.card}px`,
              border: `1px dashed ${PETA.borderStrong}`,
              bgcolor: PETA.surface,
            }}
          >
            <Typography sx={{ fontSize: 13.5, color: PETA.muted }}>
              {t('analisis.detailKosong')}
            </Typography>
          </Box>
        ) : (
          detailQuery.data?.baris.map((baris) => (
            <Box
              key={baris.beasiswaId}
              sx={{
                p: 1.5,
                borderRadius: `${PETA_RADIUS.card}px`,
                border: `1px solid ${PETA.border}`,
                bgcolor: PETA.surface,
                transition: 'border-color 140ms ease, background-color 140ms ease',
                '&:hover': { borderColor: PETA.borderStrong, bgcolor: '#FCFAF5' },
              }}
            >
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5 }}>
                <Typography
                  sx={{ fontSize: 13.5, fontWeight: 700, color: PETA.text, overflowWrap: 'anywhere' }}
                >
                  {baris.nama}
                </Typography>
                <Typography sx={{ ...PETA_NUMERIC, fontSize: 12, color: PETA.muted, flexShrink: 0 }}>
                  {baris.ipk !== null ? `IPK ${baris.ipk.toFixed(2)}` : '—'}
                </Typography>
              </Box>
              <Typography sx={{ mt: 0.25, fontSize: 12.5, color: PETA.muted, overflowWrap: 'anywhere' }}>
                {[baris.universitas, baris.jurusan].filter(Boolean).join(' · ') ||
                  t('analisis.detailTanpaKampus')}
              </Typography>
              <Box sx={{ mt: 0.75, display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                {[
                  baris.jenjang,
                  baris.statusSiswa,
                  baris.statusBeasiswa,
                  baris.provinsi,
                  baris.negara,
                ]
                  .filter((nilai): nilai is string => Boolean(nilai))
                  .map((nilai) => (
                    <Chip
                      key={nilai}
                      label={nilai}
                      size="small"
                      sx={{
                        height: 22,
                        fontSize: 11,
                        bgcolor: PETA.surfaceMuted,
                        color: PETA.muted,
                        borderRadius: '999px',
                      }}
                    />
                  ))}
              </Box>
            </Box>
          ))
        )}
      </Box>
    </Drawer>
  );
}
