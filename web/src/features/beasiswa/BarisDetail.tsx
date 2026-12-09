import { Box, Typography } from '@mui/material';
import { MODERN } from '../../theme/modernTokens';
import { useI18n } from '../../i18n/I18nProvider';

/**
 * Baris label–nilai pada kartu profil peserta.
 *
 * Beda dengan `ModernInfoRow`, nilai kosong ditulis "Belum tercatat"
 * (miring) dan bisa diberi keterangan tambahan — supaya pengguna tahu
 * field itu memang belum diisi, bukan angka yang gagal dimuat.
 */
export function BarisDetail({
  label,
  value,
  hint,
  labelWidth = 148,
}: {
  label: string;
  value: string | number | null | undefined;
  hint?: string | null;
  labelWidth?: number;
}) {
  const kosong = value === null || value === undefined || value === '';
  const { t } = useI18n();
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '112px 1fr', sm: `${labelWidth}px 1fr` },
        gap: '10px',
        alignItems: 'start',
        py: '7px',
        borderBottom: `1px solid ${MODERN.rowDivider}`,
      }}
    >
      <Typography component="dt" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted, lineHeight: 1.5 }}>
        {label}
      </Typography>
      <Box sx={{ minWidth: 0 }}>
        <Typography
          component="dd"
          sx={{
            m: 0,
            fontSize: '0.8125rem',
            color: kosong ? MODERN.textMuted : MODERN.text,
            fontStyle: kosong ? 'italic' : 'normal',
            fontWeight: kosong ? 400 : 600,
            wordBreak: 'break-word',
            lineHeight: 1.5,
          }}
        >
          {kosong ? t('umum.belumTercatat') : value}
        </Typography>
        {hint ? (
          <Typography sx={{ fontSize: '0.6875rem', color: MODERN.textMuted, mt: '2px', lineHeight: 1.45 }}>
            {hint}
          </Typography>
        ) : null}
      </Box>
    </Box>
  );
}
