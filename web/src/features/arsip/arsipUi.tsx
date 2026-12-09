import type { ReactNode } from 'react';
import type { SxProps, Theme } from '@mui/material';
import { Box, Typography } from '@mui/material';
import {
  PETA,
  PETA_DISPLAY_FONT,
  PETA_MOTION,
  PETA_NUMERIC,
  PETA_RADIUS,
  PETA_SHADOW,
  PETA_SPACE,
  PETA_TEXT_FONT,
  PETA_TYPE,
} from '../../theme/petaTenang';
import type { StatusBerkas } from './types';

/**
 * Primitif tampilan halaman arsip (Arsip & Dokumen + Upload Dokumen).
 *
 * Arah desain mengikuti "Peta Tenang": kanvas kertas hangat, satu aksen teal,
 * garis rambut, dan angka tabular. Komponen di sini sengaja kecil dan tanpa
 * state supaya kedua halaman arsip berbagi satu bahasa visual.
 */

/** Kanvas + kepala halaman untuk semua halaman arsip. */
export function ArsipHalaman({
  eyebrow,
  judul,
  deskripsi,
  aksi,
  children,
}: {
  eyebrow: string;
  judul: string;
  deskripsi: ReactNode;
  aksi?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Box
      sx={{
        bgcolor: PETA.bg,
        color: PETA.text,
        minHeight: '100%',
        fontFamily: PETA_TEXT_FONT,
        px: { xs: PETA_SPACE.md, sm: PETA_SPACE.lg, lg: PETA_SPACE.xl },
        py: { xs: PETA_SPACE.md, md: PETA_SPACE.xl },
      }}
    >
      <Box sx={{ maxWidth: 1360, mx: 'auto' }}>
        <Box
          component="header"
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: PETA_SPACE.lg,
            mb: { xs: PETA_SPACE.lg, md: PETA_SPACE.xl },
          }}
        >
          <Box sx={{ maxWidth: 760 }}>
            <Eyebrow>{eyebrow}</Eyebrow>
            <Typography
              component="h1"
              sx={{
                fontFamily: PETA_DISPLAY_FONT,
                fontSize: PETA_TYPE.display,
                lineHeight: 1.05,
                letterSpacing: '-0.03em',
                fontWeight: 600,
                mt: PETA_SPACE.xs,
                color: PETA.text,
              }}
            >
              {judul}
            </Typography>
            <Typography
              sx={{
                color: PETA.muted,
                fontSize: PETA_TYPE.lead,
                lineHeight: 1.6,
                mt: PETA_SPACE.sm,
              }}
            >
              {deskripsi}
            </Typography>
          </Box>
          {aksi ? (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: PETA_SPACE.xs }}>{aksi}</Box>
          ) : null}
        </Box>
        {children}
      </Box>
    </Box>
  );
}

/** Label kecil berhuruf kapital di atas judul. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <Box
      component="p"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: PETA_SPACE.xs,
        m: 0,
        color: PETA.accent,
        fontSize: PETA_TYPE.eyebrow,
        fontWeight: 600,
        letterSpacing: '0.16em',
        textTransform: 'uppercase',
      }}
    >
      <Box
        component="span"
        aria-hidden
        sx={{ width: 18, height: 2, bgcolor: PETA.accent, borderRadius: 1 }}
      />
      {children}
    </Box>
  );
}

/** Panel putih di atas kanvas kertas. */
export function Kartu({
  judul,
  catatan,
  aksi,
  pad = true,
  children,
  sx,
}: {
  judul?: ReactNode;
  catatan?: ReactNode;
  aksi?: ReactNode;
  pad?: boolean;
  children: ReactNode;
  sx?: SxProps<Theme>;
}) {
  return (
    <Box
      sx={[
        {
          bgcolor: PETA.surface,
          border: `1px solid ${PETA.border}`,
          borderRadius: `${PETA_RADIUS.card}px`,
          boxShadow: PETA_SHADOW.sm,
          overflow: 'hidden',
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {judul || aksi ? (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: PETA_SPACE.sm,
            px: { xs: PETA_SPACE.md, md: PETA_SPACE.lg },
            py: PETA_SPACE.md,
            borderBottom: `1px solid ${PETA.border}`,
            bgcolor: PETA.surface,
          }}
        >
          <Box>
            <Typography
              component="h2"
              sx={{
                fontFamily: PETA_DISPLAY_FONT,
                fontSize: PETA_TYPE.lead,
                fontWeight: 600,
                letterSpacing: '-0.01em',
                color: PETA.text,
              }}
            >
              {judul}
            </Typography>
            {catatan ? (
              <Typography
                sx={{ color: PETA.muted, fontSize: PETA_TYPE.caption, mt: '2px' }}
              >
                {catatan}
              </Typography>
            ) : null}
          </Box>
          {aksi ? <Box sx={{ display: 'flex', gap: PETA_SPACE.xs }}>{aksi}</Box> : null}
        </Box>
      ) : null}
      <Box sx={{ p: pad ? { xs: PETA_SPACE.md, md: PETA_SPACE.lg } : 0 }}>{children}</Box>
    </Box>
  );
}

/** Nada warna untuk pil/chip. */
export type Nada = 'netral' | 'aksen' | 'sukses' | 'peringatan' | 'bahaya';

const NADA_WARNA: Record<Nada, { bg: string; fg: string; border: string }> = {
  netral: { bg: PETA.surfaceMuted, fg: PETA.muted, border: PETA.border },
  aksen: { bg: PETA.accentSoft, fg: PETA.accentDark, border: PETA.accentLine },
  sukses: { bg: PETA.successSoft, fg: PETA.success, border: '#BFDCC6' },
  peringatan: { bg: PETA.warningSoft, fg: PETA.warning, border: '#EBD5B4' },
  bahaya: { bg: PETA.dangerSoft, fg: PETA.danger, border: '#F0CDC7' },
};

/** Pil label kecil (status, kategori). */
export function Pil({
  children,
  nada = 'netral',
  judul,
}: {
  children: ReactNode;
  nada?: Nada;
  judul?: string;
}) {
  const warna = NADA_WARNA[nada];
  return (
    <Box
      component="span"
      title={judul}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        px: '9px',
        py: '3px',
        borderRadius: `${PETA_RADIUS.pill}px`,
        bgcolor: warna.bg,
        color: warna.fg,
        border: `1px solid ${warna.border}`,
        fontSize: PETA_TYPE.caption,
        fontWeight: 600,
        lineHeight: 1.5,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </Box>
  );
}

/** Label + nada untuk satu status berkas. */
export const STATUS_BERKAS: Record<StatusBerkas, { label: string; nada: Nada }> = {
  tersedia: { label: 'Tersedia', nada: 'sukses' },
  eksternal: { label: 'Tautan eksternal', nada: 'aksen' },
  sebagian: { label: 'Sebagian', nada: 'peringatan' },
  hilang: { label: 'Berkas hilang', nada: 'bahaya' },
  kosong: { label: 'Belum diunggah', nada: 'netral' },
};

/** Pil status berkas arsip. */
export function PilBerkas({ status }: { status: StatusBerkas }) {
  const info = STATUS_BERKAS[status];
  return <Pil nada={info.nada}>{info.label}</Pil>;
}

/** Angka kunci di kepala halaman. */
export function StatTile({
  label,
  nilai,
  catatan,
  nada = 'netral',
}: {
  label: string;
  nilai: ReactNode;
  catatan?: ReactNode;
  nada?: Nada;
}) {
  const warna = NADA_WARNA[nada];
  return (
    <Box
      sx={{
        minWidth: { xs: 'calc(50% - 6px)', sm: 168 },
        flex: { xs: '1 1 calc(50% - 6px)', md: '0 1 auto' },
        bgcolor: PETA.surface,
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.card}px`,
        boxShadow: PETA_SHADOW.sm,
        px: PETA_SPACE.md,
        py: PETA_SPACE.sm,
      }}
    >
      <Typography
        sx={{
          fontSize: PETA_TYPE.eyebrow,
          letterSpacing: '0.12em',
          textTransform: 'uppercase',
          fontWeight: 600,
          color: PETA.faint,
        }}
      >
        {label}
      </Typography>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'baseline',
          gap: PETA_SPACE.xs,
          mt: '2px',
        }}
      >
        <Typography
          component="p"
          sx={{
            fontFamily: PETA_DISPLAY_FONT,
            fontSize: PETA_TYPE.stat,
            fontWeight: 600,
            lineHeight: 1.1,
            letterSpacing: '-0.02em',
            color: nada === 'netral' ? PETA.text : warna.fg,
            ...PETA_NUMERIC,
          }}
        >
          {nilai}
        </Typography>
      </Box>
      {catatan ? (
        <Typography sx={{ color: PETA.muted, fontSize: PETA_TYPE.caption, mt: '2px' }}>
          {catatan}
        </Typography>
      ) : null}
    </Box>
  );
}

/** Baris angka ringkas (label kiri, nilai kanan). */
export function BarisInfo({
  label,
  nilai,
  mono = false,
}: {
  label: string;
  nilai: ReactNode;
  mono?: boolean;
}) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: PETA_SPACE.md,
        py: '9px',
        borderBottom: `1px solid ${PETA.surfaceMuted}`,
        '&:last-of-type': { borderBottom: 'none' },
      }}
    >
      <Typography sx={{ color: PETA.muted, fontSize: PETA_TYPE.body, flexShrink: 0 }}>
        {label}
      </Typography>
      <Box
        sx={{
          textAlign: 'right',
          fontSize: PETA_TYPE.body,
          fontWeight: 500,
          color: PETA.text,
          wordBreak: 'break-word',
          ...(mono ? PETA_NUMERIC : {}),
        }}
      >
        {nilai}
      </Box>
    </Box>
  );
}

/** Inisial nama untuk avatar (maksimal dua huruf). */
export function inisial(nama: string | null | undefined): string {
  const bersih = (nama ?? '').trim();
  if (!bersih) return '—';
  return bersih
    .split(/\s+/)
    .slice(0, 2)
    .map((bagian) => bagian.charAt(0).toUpperCase())
    .join('');
}

/** Avatar bulat berisi inisial. */
export function AvatarInisial({
  nama,
  ukuran = 44,
}: {
  nama: string | null | undefined;
  ukuran?: number;
}) {
  return (
    <Box
      aria-hidden
      sx={{
        width: ukuran,
        height: ukuran,
        flexShrink: 0,
        borderRadius: `${PETA_RADIUS.card}px`,
        bgcolor: PETA.accentSoft,
        color: PETA.accentDark,
        border: `1px solid ${PETA.accentLine}`,
        display: 'grid',
        placeItems: 'center',
        fontFamily: PETA_DISPLAY_FONT,
        fontSize: ukuran * 0.34,
        fontWeight: 600,
        letterSpacing: '0.02em',
      }}
    >
      {inisial(nama)}
    </Box>
  );
}

/** Keadaan kosong dengan satu langkah berikutnya. */
export function TabelKosong({
  judul,
  pesan,
  aksi,
}: {
  judul: string;
  pesan: string;
  aksi?: ReactNode;
}) {
  return (
    <Box
      sx={{
        border: `1px dashed ${PETA.borderStrong}`,
        borderRadius: `${PETA_RADIUS.card}px`,
        bgcolor: PETA.surfaceMuted,
        px: PETA_SPACE.lg,
        py: PETA_SPACE.xl,
        textAlign: 'center',
      }}
    >
      <Typography
        sx={{
          fontFamily: PETA_DISPLAY_FONT,
          fontSize: PETA_TYPE.lead,
          fontWeight: 600,
          color: PETA.text,
        }}
      >
        {judul}
      </Typography>
      <Typography sx={{ color: PETA.muted, fontSize: PETA_TYPE.body, mt: '6px', mx: 'auto', maxWidth: 460 }}>
        {pesan}
      </Typography>
      {aksi ? <Box sx={{ mt: PETA_SPACE.md }}>{aksi}</Box> : null}
    </Box>
  );
}

/** Ukuran berkas dalam format Indonesia (1,2 MB). */
export function formatUkuran(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) {
    return '—';
  }
  const satuan = ['B', 'KB', 'MB', 'GB', 'TB'];
  let nilai = bytes;
  let index = 0;
  while (nilai >= 1024 && index < satuan.length - 1) {
    nilai /= 1024;
    index += 1;
  }
  const angka = index === 0 ? String(Math.round(nilai)) : nilai.toFixed(nilai >= 10 ? 0 : 1);
  return `${angka.replace('.', ',')} ${satuan[index]}`;
}

const NAMA_BULAN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

/** Tanggal ringkas "30 Okt 2025" dari ISO/`YYYY-MM-DD`. */
export function formatTanggal(nilai: string | null | undefined): string {
  if (!nilai) return '—';
  const teks = String(nilai).trim();
  const cocok = /^(\d{4})-(\d{2})-(\d{2})/.exec(teks);
  if (cocok) {
    const bulan = NAMA_BULAN[Number(cocok[2]) - 1] ?? cocok[2];
    return `${Number(cocok[3])} ${bulan} ${cocok[1]}`;
  }
  return teks;
}

/** Gaya tombol utama (teal) untuk halaman arsip. */
export const sxTombolAksen: SxProps<Theme> = {
  textTransform: 'none',
  fontWeight: 600,
  fontSize: PETA_TYPE.body,
  borderRadius: `${PETA_RADIUS.control}px`,
  bgcolor: PETA.accent,
  color: '#FFFFFF',
  px: '16px',
  py: '8px',
  boxShadow: 'none',
  transition: `background-color ${PETA_MOTION.fast} ${PETA_MOTION.ease}`,
  '&:hover': { bgcolor: PETA.accentDark, boxShadow: 'none' },
  '&:focus-visible': { outline: `2px solid ${PETA.accentDark}`, outlineOffset: 2 },
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
};

/** Gaya tombol garis (sekunder) untuk halaman arsip. */
export const sxTombolGaris: SxProps<Theme> = {
  textTransform: 'none',
  fontWeight: 600,
  fontSize: PETA_TYPE.body,
  borderRadius: `${PETA_RADIUS.control}px`,
  bgcolor: PETA.surface,
  color: PETA.text,
  border: `1px solid ${PETA.borderStrong}`,
  px: '14px',
  py: '8px',
  boxShadow: 'none',
  transition: `background-color ${PETA_MOTION.fast} ${PETA_MOTION.ease}`,
  '&:hover': { bgcolor: PETA.hover, borderColor: PETA.accentLine, boxShadow: 'none' },
  '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
};
