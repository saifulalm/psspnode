import { Box, Drawer, IconButton, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import { AvatarInisial, BarisInfo, Kartu, Pil, formatTanggal, formatUkuran } from './arsipUi';
import type { UnggahanBaris } from './types';
import { tautanBerkas } from '../../lib/tautanBerkas';
import {
  PETA,
  PETA_DISPLAY_FONT,
  PETA_RADIUS,
  PETA_SHADOW,
  PETA_SPACE,
  PETA_TYPE,
} from '../../theme/petaTenang';

/** Apakah tanggal kedaluwarsa sudah lewat. */
export function sudahKedaluwarsa(nilai: string | null | undefined): boolean {
  if (!nilai) return false;
  const tanggal = new Date(String(nilai).slice(0, 10));
  if (Number.isNaN(tanggal.getTime())) return false;
  const hariIni = new Date();
  hariIni.setHours(0, 0, 0, 0);
  return tanggal.getTime() < hariIni.getTime();
}

/** Ekstensi berkas dalam huruf besar (PDF, JPG). */
export function ekstensiBerkas(nama: string | null | undefined, tipe?: string | null): string {
  const dariTipe = (tipe ?? '').replace(/^\./, '').trim();
  if (dariTipe) return dariTipe.toUpperCase();
  const cocok = /\.([a-z0-9]{2,5})$/i.exec(nama ?? '');
  return cocok ? cocok[1].toUpperCase() : 'FILE';
}

/** Drawer rincian satu berkas unggahan. */
export function UnggahanDetailDrawer({
  baris,
  onClose,
}: {
  baris: UnggahanBaris | null;
  onClose: () => void;
}) {
  if (!baris) return null;

  const nama = baris.siswa?.nama ?? baris.nama_siswa ?? 'Siswa tidak tercatat';
  const href = baris.berkas_ada ? tautanBerkas(baris.file_path || baris.filename) : null;
  const kedaluwarsa = sudahKedaluwarsa(baris.expiry_date);
  const judulBerkas = baris.original_filename || baris.filename || 'Tanpa nama berkas';

  return (
    <Drawer
      anchor="right"
      open
      onClose={onClose}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-label': `Rincian unggahan ${judulBerkas}`,
          sx: { width: { xs: '100%', sm: 520 }, bgcolor: PETA.bg },
        },
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <Box
          sx={{
            px: { xs: PETA_SPACE.md, sm: PETA_SPACE.lg },
            py: PETA_SPACE.md,
            bgcolor: PETA.surface,
            borderBottom: `1px solid ${PETA.border}`,
            display: 'flex',
            alignItems: 'flex-start',
            gap: PETA_SPACE.md,
            boxShadow: PETA_SHADOW.sm,
          }}
        >
          <Box
            sx={{
              width: 48,
              height: 48,
              flexShrink: 0,
              borderRadius: `${PETA_RADIUS.card}px`,
              bgcolor: PETA.accentSoft,
              border: `1px solid ${PETA.accentLine}`,
              color: PETA.accentDark,
              display: 'grid',
              placeItems: 'center',
              fontSize: PETA_TYPE.caption,
              fontWeight: 700,
              letterSpacing: '0.04em',
            }}
          >
            {ekstensiBerkas(baris.filename, baris.file_type)}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              sx={{
                fontSize: PETA_TYPE.eyebrow,
                letterSpacing: '0.14em',
                fontWeight: 600,
                textTransform: 'uppercase',
                color: PETA.accent,
              }}
            >
              Rincian Dokumen Unggahan
            </Typography>
            <Typography
              component="h2"
              sx={{
                fontFamily: PETA_DISPLAY_FONT,
                fontSize: PETA_TYPE.title,
                lineHeight: 1.25,
                fontWeight: 600,
                color: PETA.text,
                mt: '2px',
                wordBreak: 'break-word',
              }}
            >
              {judulBerkas}
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: PETA_SPACE.xxs, mt: '6px' }}>
              {baris.berkas_ada ? (
                <Pil nada="sukses">Berkas tersedia</Pil>
              ) : (
                <Pil nada="bahaya">Berkas hilang di server</Pil>
              )}
              {kedaluwarsa ? <Pil nada="peringatan">Kedaluwarsa</Pil> : null}
              {baris.status ? <Pil nada="aksen">{baris.status}</Pil> : null}
            </Box>
          </Box>
          <IconButton
            onClick={onClose}
            aria-label="Tutup rincian unggahan"
            sx={{
              color: PETA.text,
              border: `1px solid ${PETA.border}`,
              borderRadius: `${PETA_RADIUS.control}px`,
              '&:hover': { bgcolor: PETA.hover },
            }}
          >
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Box>

        <Box
          sx={{
            flex: 1,
            overflowY: 'auto',
            px: { xs: PETA_SPACE.md, sm: PETA_SPACE.lg },
            py: PETA_SPACE.lg,
            display: 'flex',
            flexDirection: 'column',
            gap: PETA_SPACE.md,
          }}
        >
          <Box
            sx={{
              borderRadius: `${PETA_RADIUS.card}px`,
              border: `1px solid ${PETA.border}`,
              bgcolor: PETA.surface,
              px: PETA_SPACE.md,
              py: PETA_SPACE.sm,
              display: 'flex',
              alignItems: 'center',
              gap: PETA_SPACE.sm,
            }}
          >
            <InsertDriveFileOutlinedIcon sx={{ fontSize: 28, color: PETA.faint }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                sx={{
                  fontSize: PETA_TYPE.caption,
                  color: PETA.muted,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  fontWeight: 600,
                }}
              >
                Berkas di server
              </Typography>
              <Typography
                sx={{
                  fontSize: PETA_TYPE.body,
                  color: PETA.text,
                  wordBreak: 'break-all',
                  fontWeight: 500,
                }}
              >
                {baris.filename || '—'}
              </Typography>
              <Typography sx={{ fontSize: PETA_TYPE.caption, color: PETA.muted }}>
                {formatUkuran(Number(baris.file_size ?? 0))} · {ekstensiBerkas(baris.filename, baris.file_type)}
              </Typography>
            </Box>
            {href ? (
              <Box
                component="a"
                href={href}
                target="_blank"
                rel="noreferrer"
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  flexShrink: 0,
                  px: '12px',
                  py: '7px',
                  borderRadius: `${PETA_RADIUS.control}px`,
                  bgcolor: PETA.accent,
                  color: '#FFFFFF',
                  fontSize: PETA_TYPE.caption,
                  fontWeight: 600,
                  textDecoration: 'none',
                  '&:hover': { bgcolor: PETA.accentDark },
                  '&:focus-visible': { outline: `2px solid ${PETA.accentDark}`, outlineOffset: 2 },
                }}
              >
                Buka
                <OpenInNewRoundedIcon sx={{ fontSize: 14 }} />
              </Box>
            ) : (
              <Pil nada="bahaya">tidak bisa dibuka</Pil>
            )}
          </Box>

          <Kartu judul="Detail berkas" catatan="Nama asli dan metadata unggahan">
            <BarisInfo label="Nama asli" nilai={baris.original_filename ?? '—'} />
            <BarisInfo
              label="Tipe dokumen"
              nilai={baris.dokumenTipe?.nama_tipe ?? baris.document_type_id ?? '—'}
            />
            <BarisInfo label="Kode tipe" nilai={baris.dokumenTipe?.kode_tipe ?? '—'} mono />
            <BarisInfo label="Ukuran" nilai={formatUkuran(Number(baris.file_size ?? 0))} mono />
            <BarisInfo
              label="Tahun akademik"
              nilai={baris.tahun_akademik ?? '—'}
              mono
            />
            <BarisInfo label="Semester" nilai={baris.semester ?? '—'} />
          </Kartu>

          <Kartu judul="Masa berlaku">
            <BarisInfo label="Tanggal terbit" nilai={formatTanggal(baris.issue_date)} mono />
            <BarisInfo
              label="Tanggal kedaluwarsa"
              nilai={
                <Box component="span" sx={{ color: kedaluwarsa ? PETA.danger : PETA.text }}>
                  {formatTanggal(baris.expiry_date)}
                </Box>
              }
              mono
            />
            <BarisInfo label="Status" nilai={baris.status ?? '—'} />
            <BarisInfo label="Catatan" nilai={baris.notes ?? '—'} />
          </Kartu>

          <Kartu judul="Siswa pemilik berkas" pad={false}>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: PETA_SPACE.sm,
                px: PETA_SPACE.md,
                py: PETA_SPACE.sm,
                borderBottom: `1px solid ${PETA.border}`,
              }}
            >
              <AvatarInisial nama={nama} ukuran={38} />
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: PETA_TYPE.body, fontWeight: 600, color: PETA.text }}>
                  {nama}
                </Typography>
                <Typography sx={{ fontSize: PETA_TYPE.caption, color: PETA.muted }}>
                  {[baris.siswa?.kabkota, baris.siswa?.provinsi].filter(Boolean).join(', ') ||
                    'Wilayah tidak tercatat'}
                </Typography>
              </Box>
            </Box>
            <Box sx={{ px: PETA_SPACE.md, pt: 0, pb: PETA_SPACE.xs }}>
              <BarisInfo label="NIK" nilai={baris.siswa?.nik ?? '—'} mono />
              <BarisInfo label="Email" nilai={baris.siswa?.email ?? '—'} />
              <BarisInfo label="Telepon" nilai={baris.siswa?.notelp ?? '—'} mono />
            </Box>
          </Kartu>

          <Typography sx={{ fontSize: PETA_TYPE.caption, color: PETA.faint }}>
            Diinput oleh {baris.dientry_oleh ?? '—'} · {formatTanggal(baris.created_at)}
          </Typography>
        </Box>
      </Box>
    </Drawer>
  );
}
