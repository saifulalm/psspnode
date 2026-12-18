import { Box, Button, IconButton, Stack, TextField, Typography } from '@mui/material';
import { useI18n } from '../../i18n/I18nProvider';
import { ModernCard } from '../../components/modern/ModernCard';
import { MODERN } from '../../theme/modernTokens';
import type { ReportTersimpan } from './reportData';

/**
 * Panel report tersimpan — daftar report milik user.
 *
 * Report bersifat PRIVAT: daftar ini hanya berisi report milik user yang
 * sedang login (server enforcing lewat filter `user_id`).
 */

/** Props PanelReportTersimpan. */
export interface PanelReportTersimpanProps {
  daftar: ReportTersimpan[];
  /** Id report yang sedang diedit (null = mode baru). */
  editId: string | null;
  /** Nama report yang diketik. */
  nama: string;
  onGantiNama: (nama: string) => void;
  onSimpan: () => void;
  onMuat: (report: ReportTersimpan) => void;
  onHapus: (id: string) => void;
  onDuplikat: (id: string) => void;
  onBaru: () => void;
}

/**
 * Panel report tersimpan.
 *
 * @param props Props komponen.
 */
export function PanelReportTersimpan(props: PanelReportTersimpanProps) {
  const { t } = useI18n();

  return (
    <ModernCard title={t('laporan.terimpan.judul')} subtitle={t('laporan.terimpan.subjudul')}>
      <Stack spacing={1.5}>
        <TextField
          size="small"
          fullWidth
          label={t('laporan.terimpan.nama')}
          value={props.nama}
          onChange={(event) => props.onGantiNama(event.target.value)}
        />

        <Stack direction="row" spacing={1}>
          <Button
            variant="contained"
            size="small"
            fullWidth
            onClick={props.onSimpan}
          >
            {props.editId ? t('laporan.terimpan.ubah') : t('laporan.terimpan.simpan')}
          </Button>
          {props.editId ? (
            <Button variant="text" size="small" onClick={props.onBaru}>
              {t('laporan.terimpan.baru')}
            </Button>
          ) : null}
        </Stack>

        {props.daftar.length === 0 ? (
          <Typography sx={{ fontSize: 12.5, color: MODERN.textMuted }}>
            {t('laporan.terimpan.kosong')}
          </Typography>
        ) : (
          <Stack spacing={0.5}>
            {props.daftar.map((report) => (
              <Box
                key={report.id}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  p: '6px 8px',
                  borderRadius: '6px',
                  border: `1px solid ${
                    props.editId === report.id ? MODERN.primary : MODERN.border
                  }`,
                  background:
                    props.editId === report.id ? MODERN.surfaceMuted : 'transparent',
                }}
              >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography
                    sx={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: MODERN.text,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                    title={report.nama}
                  >
                    {report.nama}
                  </Typography>
                  <Typography sx={{ fontSize: 10.5, color: MODERN.textMuted }}>
                    {report.dataset}
                  </Typography>
                </Box>
                <IconButton
                  size="small"
                  aria-label={t('laporan.terimpan.muat')}
                  onClick={() => props.onMuat(report)}
                >
                  <span style={{ fontSize: 14 }}>↺</span>
                </IconButton>
                <IconButton
                  size="small"
                  aria-label={t('laporan.terimpan.duplikat')}
                  onClick={() => props.onDuplikat(report.id)}
                >
                  <span style={{ fontSize: 14 }}>⧉</span>
                </IconButton>
                <IconButton
                  size="small"
                  aria-label={t('laporan.terimpan.hapus')}
                  onClick={() => props.onHapus(report.id)}
                >
                  <span style={{ fontSize: 14 }}>×</span>
                </IconButton>
              </Box>
            ))}
          </Stack>
        )}
      </Stack>
    </ModernCard>
  );
}
