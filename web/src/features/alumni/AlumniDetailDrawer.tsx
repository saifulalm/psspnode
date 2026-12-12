import { Box, Drawer, IconButton, Typography } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import {
  AvatarInisial,
  BarisInfo,
  Kartu,
  Pil,
  formatTanggal,
} from '../arsip/arsipUi';
import type { AlumniBaris } from './types';
import {
  PETA,
  PETA_DISPLAY_FONT,
  PETA_NUMERIC,
  PETA_SPACE,
  PETA_TEXT_FONT,
  PETA_TYPE,
} from '../../theme/petaTenang';

/**
 * Drawer rincian satu baris alumni.
 *
 * Empat kelompok informasi, mengikuti urutan kolom legacy
 * `AlumniController::view`: identitas, beasiswa & akademik, pekerjaan, dan
 * media sosial.
 */

/** Nada pil untuk status pekerjaan. */
function nadaStatus(status: string | null): 'sukses' | 'peringatan' | 'netral' {
  if (status === 'Bekerja') return 'sukses';
  if (status === 'Belum Bekerja') return 'peringatan';
  return 'netral';
}

/**
 * Drawer rincian alumni.
 *
 * @param baris Baris alumni terpilih; `null` berarti drawer tertutup.
 * @param onClose Penutup drawer.
 */
export function AlumniDetailDrawer({
  baris,
  onClose,
}: {
  baris: AlumniBaris | null;
  onClose: () => void;
}) {
  if (!baris) return null;

  const sosial = [
    { label: 'LinkedIn', nilai: baris.linked_in_profile },
    { label: 'Facebook', nilai: baris.facebok_profile },
    { label: 'Instagram', nilai: baris.instagram },
    { label: 'Twitter', nilai: baris.twitter },
  ].filter((item) => Boolean(item.nilai));

  return (
    <Drawer
      anchor="right"
      open
      onClose={onClose}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-label': `Alumni ${baris.nama}`,
          sx: { width: { xs: '100%', sm: 560 }, bgcolor: PETA.bg },
        },
      }}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        {/* Kepala */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: PETA_SPACE.md,
            px: PETA_SPACE.lg,
            py: PETA_SPACE.md,
            borderBottom: `1px solid ${PETA.border}`,
            bgcolor: PETA.surface,
          }}
        >
          <AvatarInisial nama={baris.nama} ukuran={56} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              component="h2"
              sx={{
                fontFamily: PETA_DISPLAY_FONT,
                fontSize: PETA_TYPE.lead,
                fontWeight: 600,
                letterSpacing: '-0.01em',
                color: PETA.text,
                lineHeight: 1.2,
              }}
            >
              {baris.nama}
            </Typography>
            <Typography sx={{ color: PETA.muted, fontSize: PETA_TYPE.caption, mt: '2px' }}>
              {[baris.kab_kota, baris.asal_provinsi].filter(Boolean).join(', ') || 'Wilayah belum dicatat'}
            </Typography>
            <Box sx={{ mt: '8px' }}>
              <Pil nada={nadaStatus(baris.status_pekerjaan)}>
                {baris.status_pekerjaan ?? 'Status belum dicatat'}
              </Pil>
            </Box>
          </Box>
          <IconButton onClick={onClose} aria-label="Tutup rincian alumni" size="small">
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Box>

        {/* Isi */}
        <Box sx={{ flex: 1, overflowY: 'auto', px: PETA_SPACE.lg, py: PETA_SPACE.md }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: PETA_SPACE.md }}>
            <Kartu judul="Identitas" pad>
              <BarisInfo label="Nama" nilai={baris.nama} />
              <BarisInfo label="Jenis kelamin" nilai={baris.jenis_kelamin ?? '—'} />
              <BarisInfo label="Tanggal lahir" nilai={formatTanggal(baris.tanggal_lahir)} />
              <BarisInfo label="Email" nilai={baris.email} />
              <BarisInfo label="Telepon" nilai={baris.no_telp ?? '—'} />
              <BarisInfo label="Alamat domisili" nilai={baris.alamat_domisili ?? '—'} />
              <BarisInfo label="Provinsi asal" nilai={baris.asal_provinsi ?? '—'} />
              <BarisInfo label="Kabupaten/Kota" nilai={baris.kab_kota ?? '—'} />
              <BarisInfo label="Suku" nilai={baris.suku ?? '—'} />
            </Kartu>

            <Kartu judul="Beasiswa & akademik" pad>
              <BarisInfo label="Program beasiswa" nilai={baris.nama_program_beasiswa ?? '—'} />
              <BarisInfo
                label="Periode beasiswa"
                nilai={
                  [
                    baris.tahun_mulai_beasiswa ?? null,
                    baris.tahun_akhir_beasiswa ?? null,
                  ]
                    .filter(Boolean)
                    .join(' – ') || '—'
                }
              />
              <BarisInfo label="Universitas" nilai={baris.nama_universitas ?? '—'} />
              <BarisInfo label="Jurusan" nilai={baris.jurusan ?? '—'} />
              <BarisInfo label="Jenjang" nilai={baris.jenjang_kuliah ?? '—'} />
              <BarisInfo label="Tahun wisuda" nilai={baris.tahun_wisuda ?? '—'} />
              <BarisInfo label="Negara" nilai={baris.negara ?? '—'} />
              <BarisInfo label="Negara bagian" nilai={baris.negara_bagian ?? '—'} />
            </Kartu>

            <Kartu judul="Pekerjaan" pad>
              <BarisInfo label="Status pekerjaan" nilai={baris.status_pekerjaan ?? '—'} />
              <BarisInfo label="Perusahaan" nilai={baris.nama_perusahaan ?? '—'} />
              <BarisInfo label="Jabatan" nilai={baris.jabatan ?? '—'} />
              <BarisInfo label="Deskripsi" nilai={baris.job_desc ?? '—'} />
              <BarisInfo label="Alamat perusahaan" nilai={baris.alamat_perusahaan ?? '—'} />
              <BarisInfo label="Visi & target" nilai={baris.visi_target ?? '—'} />
            </Kartu>

            {sosial.length > 0 ? (
              <Kartu judul="Media sosial" pad>
                {sosial.map((item) => (
                  <BarisInfo key={item.label} label={item.label} nilai={item.nilai as string} />
                ))}
              </Kartu>
            ) : null}

            <Typography
              sx={{
                color: PETA.faint,
                fontSize: PETA_TYPE.caption,
                fontFamily: PETA_TEXT_FONT,
                ...PETA_NUMERIC,
              }}
            >
              Terakhir diperbarui {formatTanggal(baris.timestamp)}
            </Typography>
          </Box>
        </Box>
      </Box>
    </Drawer>
  );
}
