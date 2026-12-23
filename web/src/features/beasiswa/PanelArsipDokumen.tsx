import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { ModernCard } from '../../components/modern/ModernCard';
import { MODERN } from '../../theme/modernTokens';
import { TombolLihatBerkas } from '../dokumen/TombolLihatBerkas';
import { useI18n } from '../../i18n/I18nProvider';
import { useAuth } from '../../auth/AuthContext';
import {
  ringkasArsip,
  saringArsip,
  susunArsip,
  type BarisArsip,
  type KategoriArsip,
  type SumberArsip,
} from './arsipDokumen';
import { UnggahDokumenModal } from './UnggahDokumenModal';

/** Label kategori dropdown filter. */
const LABEL_KATEGORI: Record<KategoriArsip | 'semua', string> = {
  semua: 'Semua Kategori',
  pribadi: 'Dokumen Pribadi',
  beasiswa: 'Dokumen Beasiswa',
  akademik: 'Dokumen Akademik',
};

/** Format tanggal ISO → "22 Des 2026" (null → "-"). */
function tanggalRingkas(nilai: string | null): string {
  if (!nilai) return '-';
  const tanggal = new Date(nilai);
  if (Number.isNaN(tanggal.getTime())) return nilai;
  return tanggal.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Props PanelArsipDokumen. */
export interface PanelArsipDokumenProps {
  siswaId: number;
  sumber: SumberArsip;
}

/**
 * Isi tab "Arsip & Dokumen" — satu kartu utama berisi toolbar
 * (cari + filter kategori + unggah) dan tabel per kategori dokumen.
 *
 * Data berasal dari empat tabel (lihat `arsipDokumen.ts`); panel ini tidak
 * menyimpan state data sendiri — setelah unggah, query induk di-invalidate.
 */
export function PanelArsipDokumen({ siswaId, sumber }: PanelArsipDokumenProps) {
  const { can } = useAuth();
  const { t } = useI18n();
  const [kata, setKata] = useState('');
  const [kategori, setKategori] = useState<KategoriArsip | 'semua'>('semua');
  const [unggahBuka, setUnggahBuka] = useState(false);

  const seksi = useMemo(() => susunArsip(sumber), [sumber]);
  const ringkasan = useMemo(() => ringkasArsip(seksi), [seksi]);
  const tampil = useMemo(() => saringArsip(seksi, kata, kategori), [seksi, kata, kategori]);
  const kosongTotal = ringkasan.berkas === 0;

  return (
    <ModernCard
      title="Arsip & Dokumen Siswa"
      subtitle={`Total ${ringkasan.jenis} Jenis Dokumen • ${ringkasan.berkas} File Terunggah`}
      fullHeight
    >
      {/* Toolbar: pencarian lokal, filter kategori, aksi unggah. */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '10px',
          alignItems: 'center',
          mb: '16px',
        }}
      >
        <TextField
          label="Cari dokumen"
          placeholder="Cari dokumen..."
          size="small"
          value={kata}
          onChange={(event) => setKata(event.target.value)}
          sx={{ minWidth: 220, flex: '1 1 220px' }}
        />
        <TextField
          select
          label="Kategori"
          size="small"
          value={kategori}
          onChange={(event) => setKategori(event.target.value as KategoriArsip | 'semua')}
          sx={{ minWidth: 190 }}
        >
          {(Object.keys(LABEL_KATEGORI) as (KategoriArsip | 'semua')[]).map((kunci) => (
            <MenuItem key={kunci} value={kunci}>
              {LABEL_KATEGORI[kunci]}
            </MenuItem>
          ))}
        </TextField>
        {can('dokumen_upload', 'add') ? (
          <Button
            type="button"
            variant="contained"
            disableElevation
            onClick={() => setUnggahBuka(true)}
            startIcon={
              <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
                add
              </span>
            }
            sx={{ background: MODERN.primary, '&:hover': { background: MODERN.primaryDark }, ml: 'auto' }}
          >
            Unggah Dokumen
          </Button>
        ) : null}
      </Box>

      {kosongTotal ? (
        <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textMuted, mb: '12px' }}>
          Belum ada berkas terunggah untuk peserta ini.
        </Typography>
      ) : null}

      {tampil.length === 0 ? (
        <Typography variant="body2" sx={{ color: MODERN.textMuted }}>
          {t('beasiswa.arsip.tidakCocok')}
        </Typography>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
          {tampil.map((bagian) => (
            <Box key={bagian.kategori} data-testid={`seksi-${bagian.kategori}`}>
              <Typography
                component="h3"
                sx={{
                  fontSize: '0.6875rem',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: MODERN.textMuted,
                  pb: '6px',
                  mb: '4px',
                  borderBottom: `1px solid ${MODERN.border}`,
                }}
              >
                {bagian.judul}
              </Typography>

              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small" aria-label={`Tabel ${bagian.judul}`} sx={{ minWidth: 640 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={selJudul(44)}>NO</TableCell>
                      <TableCell sx={selJudul(150)}>JENIS DOKUMEN</TableCell>
                      <TableCell sx={selJudul(220)}>DOKUMEN</TableCell>
                      {bagian.varian === 'tanggal' ? (
                        <>
                          <TableCell sx={selJudul(140)}>TANGGAL PENGELUARAN</TableCell>
                          <TableCell sx={selJudul(140)}>TANGGAL BERAKHIR</TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell sx={selJudul(130)}>SEMESTER</TableCell>
                          <TableCell sx={selJudul(120)}>TANGGAL</TableCell>
                          <TableCell sx={selJudul(130)}>KETERANGAN</TableCell>
                        </>
                      )}
                      <TableCell sx={selJudul(96)} align="right">
                        AKSI
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {bagian.baris.map((baris, indeks) => (
                      <BarisArsipTabel key={baris.kunci} baris={baris} nomor={indeks + 1} varian={bagian.varian} />
                    ))}
                  </TableBody>
                </Table>
              </Box>
            </Box>
          ))}
        </Box>
      )}

      <UnggahDokumenModal
        siswaId={siswaId}
        terbuka={unggahBuka}
        onClose={() => setUnggahBuka(false)}
      />
    </ModernCard>
  );
}

/** Gaya sel header tabel arsip (huruf kecil, abu, tanpa garis vertikal). */
function selJudul(lebar: number) {
  return {
    width: lebar,
    minWidth: lebar,
    fontSize: '0.6875rem',
    fontWeight: 700,
    letterSpacing: '0.04em',
    color: MODERN.textMuted,
    borderBottom: `1px solid ${MODERN.border}`,
    py: '6px',
    px: '8px',
  } as const;
}

/** Gaya sel isi tabel arsip. */
const SEL_ISI = {
  fontSize: '0.8125rem',
  color: MODERN.text,
  borderBottom: `1px solid ${MODERN.border}33`,
  py: '8px',
  px: '8px',
  verticalAlign: 'top',
} as const;

/** Satu baris tabel arsip (satu jenis dokumen). */
function BarisArsipTabel({
  baris,
  nomor,
  varian,
}: {
  baris: BarisArsip;
  nomor: number;
  varian: 'tanggal' | 'akademik';
}) {
  return (
    <TableRow hover data-testid={`arsip-${baris.kunci}`}>
      <TableCell sx={{ ...SEL_ISI, fontVariantNumeric: 'tabular-nums', color: MODERN.textMuted }}>
        {nomor}
      </TableCell>
      <TableCell sx={{ ...SEL_ISI, fontWeight: 600 }}>{baris.jenis}</TableCell>
      <TableCell sx={SEL_ISI}>
        {baris.berkas.length === 0 ? (
          <Box component="span" sx={{ color: MODERN.textMuted }}>
            -
          </Box>
        ) : (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {baris.berkas.map((berkas) => (
              <TombolLihatBerkas
                key={berkas.nilai}
                nilai={berkas.nilai}
                judul={berkas.label}
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  px: '8px',
                  py: '3px',
                  borderRadius: '6px',
                  background: '#EFF6FF',
                  border: '1px solid #BFDBFE',
                  color: '#1D4ED8',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  maxWidth: 210,
                  '&:hover': { background: '#DBEAFE' },
                }}
              >
                <span className="material-icons" aria-hidden="true" style={{ fontSize: 15 }}>
                  description
                </span>
                <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {berkas.label}
                </Box>
                <span className="material-icons" aria-hidden="true" style={{ fontSize: 14 }}>
                  open_in_new
                </span>
              </TombolLihatBerkas>
            ))}
          </Box>
        )}
      </TableCell>
      {varian === 'tanggal' ? (
        <>
          <TableCell sx={{ ...SEL_ISI, fontVariantNumeric: 'tabular-nums' }}>
            {tanggalRingkas(baris.tanggalPengeluaran)}
          </TableCell>
          <TableCell sx={{ ...SEL_ISI, fontVariantNumeric: 'tabular-nums' }}>
            {tanggalRingkas(baris.tanggalBerakhir)}
          </TableCell>
        </>
      ) : (
        <>
          <TableCell sx={SEL_ISI}>{baris.semester ?? '-'}</TableCell>
          <TableCell sx={{ ...SEL_ISI, fontVariantNumeric: 'tabular-nums' }}>
            {tanggalRingkas(baris.tanggal)}
          </TableCell>
          <TableCell sx={SEL_ISI}>{baris.keterangan ?? '-'}</TableCell>
        </>
      )}
      <TableCell sx={{ ...SEL_ISI, textAlign: 'right' }}>
        {baris.berkas.length === 0 ? (
          <Button
            type="button"
            size="small"
            variant="outlined"
            disabled
            startIcon={
              <span className="material-icons" aria-hidden="true" style={{ fontSize: 16 }}>
                file_download
              </span>
            }
            sx={{ textTransform: 'none', fontSize: '0.75rem', borderColor: MODERN.border }}
          >
            Unduh
          </Button>
        ) : (
          <TombolLihatBerkas
            nilai={baris.berkas[0].nilai}
            judul={baris.jenis}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              px: '10px',
              py: '4px',
              borderRadius: '8px',
              border: `1px solid ${MODERN.border}`,
              background: MODERN.surface,
              color: MODERN.textTable,
              fontSize: '0.75rem',
              fontWeight: 600,
              '&:hover': { background: MODERN.hover },
            }}
          >
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 16 }}>
              file_download
            </span>
            Unduh
          </TombolLihatBerkas>
        )}
      </TableCell>
    </TableRow>
  );
}
