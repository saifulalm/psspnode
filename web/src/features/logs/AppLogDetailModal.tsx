import { useEffect, useState, type ReactNode } from 'react';
import { Box, Button, Dialog, DialogContent, IconButton, Typography } from '@mui/material';
import { ModernInfoRow } from '../../components/modern/ModernInfoRow';
import { ModernStatusChip } from '../../components/modern/ModernStatusChip';
import { MODERN, MODERN_MOTION, MODERN_SHADOW } from '../../theme/modernTokens';
import { formatWaktuLokal, type AppLogRow } from './AppLogsPage';

/**
 * Modal rincian satu baris App Log (R17).
 *
 * `request_data` & `sql_query` ditampilkan UTUH di sini — di tabel kolom
 * hanya ringkasan (lihat `ringkasPayload`). Alasannya: `request_data`
 * berisi payload API mentah yang memuat data pribadi peserta (NIK, email,
 * alamat) — menampilkannya penuh di tabel memenuhi layar & menyergentakan
 * PII ke seluruh tabel.
 *
 * R17: tampilan disamakan dengan drawer detail Pembayaran/Beasiswa —
 * header berikon + chip aksi, section berkartu, dan tombol salin JSON
 * supaya payload bisa dipindah ke tiket/laporan tanpa menyeleksi teks.
 */

/** Props AppLogDetailModal. */
export interface AppLogDetailModalProps {
  /** Baris yang ditampilkan; `null` berarti modal tertutup. */
  baris: AppLogRow | null;
  /** Dipanggil saat modal ditutup. */
  onClose: () => void;
}

/**
 * Format payload JSON agar enak dibaca.
 *
 * @param json Teks JSON (atau apa pun).
 * @returns Teks JSON pretty-printed, atau object dengan penanda bila
 *   payload bukan JSON valid.
 */
function prettyJson(json: string | null): { teks: string; valid: boolean } {
  if (!json) return { teks: '—', valid: true };

  try {
    return { teks: JSON.stringify(JSON.parse(json), null, 2), valid: true };
  } catch {
    // Bukan JSON valid — TETAP ditampilkan mentah (isi payload bisa
    // penting), tapi diberi penanda supaya tak disalahartikan sebagai
    // JSON sah.
    return { teks: json, valid: false };
  }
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
  aksi,
}: {
  judul: string;
  ikon: string;
  children: ReactNode;
  aksi?: ReactNode;
}) {
  return (
    <Box
      data-testid="log-section"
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
          justifyContent: 'space-between',
          gap: '10px',
          px: '14px',
          py: '10px',
          borderBottom: `1px solid ${MODERN.border}`,
          background: MODERN.surfaceMuted,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <span
            className="material-icons"
            aria-hidden="true"
            style={{ fontSize: 16, color: MODERN.textMuted }}
          >
            {ikon}
          </span>
          <Typography component="h3" sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text }}>
            {judul}
          </Typography>
        </Box>
        {aksi ?? null}
      </Box>
      <Box sx={{ px: '14px', py: '4px' }}>{children}</Box>
    </Box>
  );
}

/**
 * Blok teks monospace (payload / SQL).
 *
 * @param props Props blok.
 */
function BlokTeks({
  teks,
  tinggiMaks,
  testId,
}: {
  teks: string;
  tinggiMaks: number;
  testId?: string;
}) {
  return (
    <Box
      component="pre"
      data-testid={testId}
      sx={{
        m: '8px 0 12px',
        p: '12px',
        background: MODERN.canvas,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN.radius.control}px`,
        fontSize: '0.75rem',
        lineHeight: 1.55,
        color: MODERN.textTable,
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        maxHeight: `${tinggiMaks}px`,
        overflow: 'auto',
      }}
    >
      {teks}
    </Box>
  );
}

/**
 * Modal rincian log.
 *
 * @param props Props komponen.
 */
export function AppLogDetailModal({ baris, onClose }: AppLogDetailModalProps) {
  const payload = prettyJson(baris?.request_data ?? null);
  const [tersalin, setTersalin] = useState(false);

  // Reset penanda "Tersalin" setiap kali modal dibuka untuk baris lain.
  useEffect(() => {
    setTersalin(false);
  }, [baris?.id]);

  const salin = async () => {
    try {
      await navigator.clipboard.writeText(payload.teks);
      setTersalin(true);
    } catch {
      // Clipboard butuh konteks aman (HTTPS/localhost) — bila ditolak,
      // teks tetap bisa diseleksi manual; jangan sampai modal crash.
      setTersalin(false);
    }
  };

  return (
    <Dialog
      open={baris !== null}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      slotProps={{
        paper: {
          sx: {
            borderRadius: `${MODERN.radius.panel}px`,
            boxShadow: MODERN_SHADOW.lg,
            overflowX: 'hidden',
          },
        },
      }}
    >
      <Box
        component="header"
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '12px',
          px: { xs: '16px', sm: '20px' },
          py: '16px',
          borderBottom: `1px solid ${MODERN.border}`,
          background: MODERN.surface,
        }}
      >
        <Box
          aria-hidden="true"
          sx={{
            width: 36,
            height: 36,
            flexShrink: 0,
            display: 'grid',
            placeItems: 'center',
            borderRadius: `${MODERN.radius.control}px`,
            background: MODERN.primaryLight,
            color: MODERN.primary,
          }}
        >
          <span className="material-icons" style={{ fontSize: 20 }}>
            receipt_long
          </span>
        </Box>

        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography
            component="h2"
            sx={{ fontSize: '1rem', fontWeight: 700, color: MODERN.text, lineHeight: 1.35 }}
          >
            Rincian Log
          </Typography>
          <Typography
            sx={{
              fontSize: '0.8125rem',
              color: MODERN.textMuted,
              mt: '2px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {baris ? `#${baris.id} · ${baris.table_name ?? 'tanpa tabel'}` : ''}
          </Typography>
          {baris?.action ? (
            <Box sx={{ mt: '8px' }}>
              <ModernStatusChip value={baris.action} />
            </Box>
          ) : null}
        </Box>

        <IconButton
          onClick={onClose}
          aria-label="Tutup rincian log"
          sx={{
            mt: '-4px',
            mr: '-6px',
            color: MODERN.textMuted,
            transition: `background ${MODERN_MOTION.fast} ${MODERN_MOTION.ease}`,
            '&:hover': { background: MODERN.hover, color: MODERN.text },
            '&:focus-visible': { outline: `2px solid ${MODERN.primary}`, outlineOffset: 2 },
          }}
        >
          <span className="material-icons" style={{ fontSize: 20 }}>
            close
          </span>
        </IconButton>
      </Box>

      <DialogContent sx={{ p: 0, background: MODERN.canvas }}>
        {baris ? (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              px: { xs: '16px', sm: '20px' },
              py: { xs: '16px', sm: '18px' },
            }}
          >
            <Section judul="Peristiwa" ikon="bolt">
              <ModernInfoRow label="Waktu" value={formatWaktuLokal(baris.timestamp)} />
              <ModernInfoRow label="Aksi" value={baris.action} />
              <ModernInfoRow label="Tabel" value={baris.table_name} />
              <ModernInfoRow label="Record ID" value={baris.record_id} />
            </Section>

            <Section judul="Akses" ikon="badge">
              <ModernInfoRow label="User ID" value={baris.user_id} />
              <ModernInfoRow label="IP Server" value={baris.server_ip} />
              <ModernInfoRow label="URL" value={baris.request_url} labelWidth={104} />
            </Section>

            <Section
              judul="Request Data"
              ikon="data_object"
              aksi={
                <Button
                  size="small"
                  variant="text"
                  onClick={salin}
                  startIcon={
                    <span className="material-icons" aria-hidden="true" style={{ fontSize: 16 }}>
                      {tersalin ? 'check' : 'content_copy'}
                    </span>
                  }
                  sx={{
                    textTransform: 'none',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: tersalin ? MODERN.success : MODERN.primary,
                    minHeight: 28,
                    px: '8px',
                    '&:hover': { background: MODERN.primaryLight },
                    '&:focus-visible': { outline: `2px solid ${MODERN.primary}`, outlineOffset: 2 },
                  }}
                >
                  {tersalin ? 'Tersalin' : 'Salin'}
                </Button>
              }
            >
              {!payload.valid ? (
                <Box
                  data-testid="log-payload-bukan-json"
                  role="note"
                  sx={{
                    mt: '10px',
                    px: '10px',
                    py: '6px',
                    background: MODERN.warningLight,
                    color: '#92400E',
                    border: `1px solid ${MODERN.warning}33`,
                    borderRadius: `${MODERN.radius.control}px`,
                    fontSize: '0.75rem',
                    fontWeight: 500,
                  }}
                >
                  Payload bukan JSON valid — ditampilkan mentah.
                </Box>
              ) : null}

              <BlokTeks teks={payload.teks} tinggiMaks={280} testId="log-request-data" />
            </Section>

            {baris.sql_query ? (
              <Section judul="SQL Query" ikon="database">
                <BlokTeks teks={baris.sql_query} tinggiMaks={200} />
              </Section>
            ) : null}
          </Box>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
