import { Box, Drawer, IconButton, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import {
  AvatarInisial,
  BarisInfo,
  Kartu,
  PilBerkas,
  formatTanggal,
  inisial,
} from './arsipUi';
import type { ArsipBaris, BerkasTautan, TautanArsip } from './types';
import { tautanBerkas } from '../../lib/tautanBerkas';
import { TombolLihatBerkas } from '../dokumen/TombolLihatBerkas';
import { useI18n } from '../../i18n/I18nProvider';
import {
  PETA,
  PETA_DISPLAY_FONT,
  PETA_NUMERIC,
  PETA_RADIUS,
  PETA_SHADOW,
  PETA_SPACE,
  PETA_TEXT_FONT,
  PETA_TYPE,
} from '../../theme/petaTenang';

/** Keadaan tampilan satu tautan berkas. */
type KeadaanTautan = TautanArsip['status'];

/** Yang paling perlu ditindak ditempatkan paling atas. */
const URUT_KEADAAN: Record<KeadaanTautan, number> = {
  sebagian: 0,
  hilang: 1,
  kosong: 2,
  eksternal: 3,
  tersedia: 4,
};

/**
 * Drawer rincian satu baris arsip dokumen.
 *
 * Tampilan seperti map berkas: identitas siswa di kiri, daftar "Tautan
 * Berkas" di kanan — tiap baris membawa status nyata (tersedia di server,
 * tautan eksternal, hilang, sebagian, atau belum diunggah) dan bisa dibuka
 * langsung dari drawer.
 */
export function ArsipDetailDrawer({
  baris,
  onClose,
}: {
  baris: ArsipBaris | null;
  onClose: () => void;
}) {
  if (!baris) return null;

  const siswa = baris.siswa ?? null;
  const { t } = useI18n();
  const nama = siswa?.nama ?? baris.nama_siswa ?? t('arsip.tanpaNama');
  const tautanUrut = [...baris.berkas].sort(
    (a, b) => URUT_KEADAAN[a.status] - URUT_KEADAAN[b.status],
  );
  const jumlahSiap = baris.berkas.filter(
    (item) => item.status === 'tersedia' || item.status === 'eksternal',
  ).length;

  return (
    <Drawer
      anchor="right"
      open
      onClose={onClose}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-label': `${t('arsip.eyebrow')} ${nama}`,
          sx: { width: { xs: '100%', sm: 560 }, bgcolor: PETA.bg },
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
          <AvatarInisial nama={nama} ukuran={48} />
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
              {t('arsip.eyebrow')}
            </Typography>
            <Typography
              component="h2"
              sx={{
                fontFamily: PETA_DISPLAY_FONT,
                fontSize: PETA_TYPE.title,
                lineHeight: 1.2,
                fontWeight: 600,
                letterSpacing: '-0.01em',
                color: PETA.text,
                mt: '2px',
              }}
            >
              {nama}
            </Typography>
            <Typography sx={{ fontSize: PETA_TYPE.caption, color: PETA.muted, mt: '2px' }}>
              {t('arsip.siap', { siap: jumlahSiap, total: baris.berkas.length })}
              {' · '}
              {t('arsip.kelengkapan', { persen: baris.kelengkapan.persen })}
            </Typography>
          </Box>
          <IconButton
            onClick={onClose}
            aria-label={t('arsip.tutup')}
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
          <Kartu judul={t('arsip.identitas')} catatan={t('arsip.identitasCatatan')}>
            <BarisInfo label={t('arsip.nama')} nilai={nama} />
            <BarisInfo label={t('arsip.nik')} nilai={String(siswa?.nik ?? baris.nik ?? '—')} mono />
            <BarisInfo label={t('arsip.email')} nilai={siswa?.email ?? '—'} />
            <BarisInfo label={t('arsip.telepon')} nilai={siswa?.notelp ?? '—'} mono />
            <BarisInfo
              label={t('arsip.wilayah')}
              nilai={[siswa?.kabkota ?? null, siswa?.provinsi ?? baris.provinsi].filter(Boolean).join(', ') || '—'}
            />
            <BarisInfo
              label={t('arsip.tahunAkademik')}
              nilai={baris.tahun_akademik ?? '—'}
              mono
            />
            <BarisInfo label={t('arsip.statusTranskrip')} nilai={baris.status_transkrip ?? '—'} />
            <BarisInfo
              label={t('arsip.tanggalTranskrip')}
              nilai={formatTanggal(baris.tanggal_transkrip)}
              mono
            />
            <BarisInfo label={t('arsip.statusInvoice')} nilai={baris.status_invoice ?? '—'} />
            <BarisInfo
              label={t('arsip.tanggalInvoice')}
              nilai={formatTanggal(baris.tanggal_invoice)}
              mono
            />
            {baris.keterangan ? (
              <BarisInfo label={t('arsip.keterangan')} nilai={baris.keterangan} />
            ) : null}
          </Kartu>

          <Kartu
            judul={t('arsip.tautan')}
            catatan={t('arsip.tautanCatatan')}
            pad={false}
          >
            <Box sx={{ p: { xs: PETA_SPACE.md, md: PETA_SPACE.lg }, pt: 0 }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: PETA_SPACE.xs }}>
                {tautanUrut.map((tautan) => (
                  <BerkasRow key={tautan.field} tautan={tautan} />
                ))}
              </Box>
            </Box>
          </Kartu>

          <Typography sx={{ fontSize: PETA_TYPE.caption, color: PETA.faint }}>
            Diinput oleh {baris.dientry_oleh ?? '—'} · Terakhir diubah{' '}
            {formatTanggal(baris.created_at)}
          </Typography>
        </Box>
      </Box>
    </Drawer>
  );
}

/** Satu baris dokumen di daftar "Tautan Berkas". */
function BerkasRow({ tautan }: { tautan: TautanArsip }) {
  const catatanSebagian =
    tautan.status === 'sebagian'
      ? 'Sebagian berkas tidak ditemukan di server — perlu tindak lanjut migrasi.'
      : tautan.status === 'hilang'
        ? 'Berkas tercatat di database tetapi tidak ada di server berkas.'
        : null;

  return (
    <Box
      sx={{
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.card}px`,
        bgcolor: PETA.surface,
        px: PETA_SPACE.md,
        py: PETA_SPACE.sm,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: PETA_SPACE.xs,
          mb: tautan.berkas.length ? PETA_SPACE.xxs : 0,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: PETA_SPACE.xs, minWidth: 0 }}>
          <DescriptionOutlinedIcon sx={{ fontSize: 18, color: PETA.faint }} />
          <Typography sx={{ fontSize: PETA_TYPE.body, fontWeight: 600, color: PETA.text }}>
            {tautan.label}
          </Typography>
        </Box>
        <PilBerkas status={tautan.status} />
      </Box>

      {tautan.berkas.length === 0 ? (
        <Typography sx={{ fontSize: PETA_TYPE.caption, color: PETA.muted }}>
          Belum ada berkas yang tercatat untuk dokumen ini.
        </Typography>
      ) : (
        tautan.berkas.map((berkas, index) => (
          <BerkasSatuan key={`${tautan.field}-${index}`} berkas={berkas} />
        ))
      )}

      {catatanSebagian ? (
        <Typography
          sx={{
            fontSize: PETA_TYPE.caption,
            color: tautan.status === 'hilang' ? PETA.danger : PETA.warning,
            mt: PETA_SPACE.xxs,
          }}
        >
          {catatanSebagian}
        </Typography>
      ) : null}
    </Box>
  );
}

/** Satu berkas (atau tautan eksternal) di dalam baris dokumen. */
function BerkasSatuan({ berkas }: { berkas: BerkasTautan }) {
  const href = tautanBerkas(berkas.nilai);
  const tampilNama = berkas.nama || berkas.nilai;
  const eksternal = berkas.status === 'eksternal';

  if (!href) {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: PETA_SPACE.xxs,
          fontSize: PETA_TYPE.caption,
          color: PETA.muted,
          py: '2px',
        }}
      >
        <InsertDriveFileOutlinedIcon sx={{ fontSize: 15 }} />
        <Typography sx={{ fontSize: PETA_TYPE.caption, wordBreak: 'break-all', color: PETA.muted }}>
          {tampilNama}
        </Typography>
        <Typography sx={{ ml: 'auto', fontSize: PETA_TYPE.caption, fontWeight: 600, color: PETA.danger, flexShrink: 0 }}>
          tidak bisa dibuka
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: PETA_SPACE.xxs,
        py: '3px',
        borderBottom: `1px solid ${PETA.surfaceMuted}`,
        '&:last-of-type': { borderBottom: 'none' },
      }}
    >
      {eksternal ? (
        <LanguageOutlinedIcon sx={{ fontSize: 15, color: PETA.accent }} />
      ) : (
        <InsertDriveFileOutlinedIcon sx={{ fontSize: 15, color: PETA.faint }} />
      )}
      {eksternal ? (
        <Box
          component="a"
          href={href}
          target="_blank"
          rel="noreferrer"
          sx={{
            fontFamily: PETA_TEXT_FONT,
            color: PETA.accent,
            fontSize: PETA_TYPE.caption,
            fontWeight: 500,
            textDecoration: 'none',
            wordBreak: 'break-all',
            '&:hover': { textDecoration: 'underline' },
            '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
          }}
        >
          {tampilNama}
        </Box>
      ) : (
        <TombolLihatBerkas
          nilai={berkas.nilai}
          judul={tampilNama}
          sx={{
            fontFamily: PETA_TEXT_FONT,
            color: PETA.text,
            fontSize: PETA_TYPE.caption,
            fontWeight: 500,
            wordBreak: 'break-all',
            '&:hover': { textDecoration: 'underline' },
            '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
          }}
        >
          {tampilNama}
        </TombolLihatBerkas>
      )}
      <Typography
        sx={{
          ml: 'auto',
          flexShrink: 0,
          fontSize: PETA_TYPE.caption,
          color: eksternal ? PETA.accent : PETA.success,
          ...PETA_NUMERIC,
        }}
      >
        {eksternal ? 'buka ↗' : 'buka'}
      </Typography>
    </Box>
  );
}
