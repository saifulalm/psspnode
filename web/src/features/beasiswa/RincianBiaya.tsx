import { useQuery } from '@tanstack/react-query';
import { Box, Typography } from '@mui/material';
import { apiGet } from '../../api/client';
import { MODERN } from '../../theme/modernTokens';
import { useI18n } from '../../i18n/I18nProvider';
import { formatTanggalBahasa } from '../../i18n/kamus';
import { BerkasLink } from './BerkasLink';
import { BarisDetail } from './BarisDetail';

/** Bentuk respons `GET /api/pembayaran/:id/rincian`. */
export interface RincianPembayaran {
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

/** Format nominal dengan mata uang (default USD). */
export function formatUang(nilai: number | null | undefined, currency = 'USD'): string | null {
  if (nilai === null || nilai === undefined || Number.isNaN(nilai)) return null;
  try {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: 2,
    }).format(nilai);
  } catch {
    return new Intl.NumberFormat('id-ID').format(nilai);
  }
}

/**
 * Opsi query rincian nominal yang terbaca dari invoice PDF.
 *
 * Dipakai kartu semester untuk mengisi "Total Invoice" saat kolom
 * database kosong, dan oleh ringkasan jenjang (`useQueries`) supaya satu
 * kelompok cukup membaca tiap invoice sekali (cache React Query dibagi).
 *
 * @param id Id pembayaran.
 */
export function opsiRincianPembayaran(id: number) {
  return {
    queryKey: ['pembayaran-rincian', id],
    queryFn: async () => {
      const response = await apiGet<RincianPembayaran>(`/api/pembayaran/${id}/rincian`);
      return response.data;
    },
    staleTime: 5 * 60_000,
  };
}

/** Query rincian untuk satu pembayaran. */
export function useRincianPembayaran(id: number) {
  return useQuery(opsiRincianPembayaran(id));
}

/**
 * Nominal tagihan yang terbaca untuk satu pembayaran.
 *
 * `total_invoice` (total tagihan pada invoice) didahulukan; bila tidak
 * ada, dipakai `total` berjenis `charges`. Nilai `balance` bukan total
 * tagihan, jadi tidak dihitung.
 *
 * @param data Rincian dari API.
 */
export function tagihanTerbaca(data: RincianPembayaran | undefined): number | null {
  if (!data?.tersedia) return null;
  if (typeof data.total_invoice === 'number') return data.total_invoice;
  if (data.jenis === 'charges' && typeof data.total === 'number') return data.total;
  return null;
}

/**
 * Panel rincian biaya satu semester.
 *
 * Angka berasal dari teks invoice asli (bukan karangan). Invoice hasil
 * scan tidak punya teks, jadi panel menjelaskan bahwa rincian lengkap
 * hanya ada di berkas PDF — tautannya tetap disediakan.
 */
export function RincianBiaya({
  id,
  invoiceLink,
  mataUang,
}: {
  id: number;
  invoiceLink: string | null | undefined;
  mataUang?: string | null;
}) {
  const query = useRincianPembayaran(id);
  const data = query.data;
  const currency = mataUang || data?.currency || 'USD';
  const { t, bahasa } = useI18n();

  const baris = [
    [t('rincian.charges'), data?.charges],
    [t('rincian.credits'), data?.credits],
    [t('rincian.balance'), data?.balance],
  ].filter(([, nilai]) => nilai !== null && nilai !== undefined) as Array<[string, number]>;

  const meta: Array<[string, string]> = [
    [t('rincian.statementDate'), formatTanggalBahasa(data?.statement_date, bahasa)],
    [t('rincian.dueDate'), data?.due_date_text || formatTanggalBahasa(data?.due_date, bahasa)],
    [t('rincian.invoiceNumber'), data?.invoice_number || t('rincian.tidakTerbaca')],
    [t('rincian.semester'), data?.semester || t('rincian.tidakTerbaca')],
    [t('rincian.studentName'), data?.student_name || t('rincian.tidakTerbaca')],
  ];

  return (
    <Box
      sx={{
        mt: '12px',
        pt: '12px',
        borderTop: `1px dashed ${MODERN.border}`,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px', mb: '4px' }}>
        <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text }}>
          {t('rincian.judul')}
        </Typography>
        <Typography sx={{ fontSize: '0.6875rem', color: MODERN.textMuted }}>
          {data?.sumber ? t('rincian.dariSumber', { sumber: data.sumber }) : t('rincian.sumberInvoice')}
        </Typography>
      </Box>

      {query.isLoading ? (
        <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>{t('rincian.membaca')}</Typography>
      ) : null}

      {query.isError ? (
        <Typography sx={{ fontSize: '0.75rem', color: MODERN.danger }}>{t('rincian.galat')}</Typography>
      ) : null}

      {data && baris.length > 0
        ? baris.map(([label, nilai]) => (
            <BarisDetail key={label} label={label} value={formatUang(nilai, currency)} labelWidth={196} />
          ))
        : null}

      {data && baris.length === 0 ? (
        <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted, lineHeight: 1.5 }}>
          {t('rincian.kosong')}
        </Typography>
      ) : null}

      {data ? (
        <Box
          component="dl"
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
            columnGap: '16px',
            rowGap: '6px',
            m: 0,
            mt: '10px',
            pt: '10px',
            borderTop: `1px solid ${MODERN.border}`,
          }}
        >
          {meta.map(([label, nilai]) => (
            <Box key={label} sx={{ minWidth: 0 }}>
              <Typography component="dt" sx={{ fontSize: '0.6875rem', color: MODERN.textMuted, letterSpacing: '.01em' }}>
                {label}
              </Typography>
              <Typography
                component="dd"
                sx={{
                  m: 0,
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: nilai === t('rincian.tidakTerbaca') ? MODERN.textMuted : MODERN.text,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {nilai}
              </Typography>
            </Box>
          ))}
        </Box>
      ) : null}

      <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', mt: '8px', flexWrap: 'wrap' }}>
        <Typography sx={{ fontSize: '0.6875rem', color: MODERN.textMuted }}>{t('rincian.bukaInvoice')}</Typography>
        <BerkasLink nilai={invoiceLink} kosong={t('rincian.invoiceBelum')} />
      </Box>
    </Box>
  );
}
