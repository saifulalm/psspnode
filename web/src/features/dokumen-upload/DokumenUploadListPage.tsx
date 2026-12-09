import { useMemo, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import {
  Box,
  InputAdornment,
  MenuItem,
  Pagination,
  TextField,
  Typography,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import InsertDriveFileOutlinedIcon from '@mui/icons-material/InsertDriveFileOutlined';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import { apiGet } from '../../api/client';
import { useI18n } from '../../i18n/I18nProvider';
import { pesanGalat } from '../../lib/pesanGalat';
import { tautanBerkas } from '../../lib/tautanBerkas';
import {
  ArsipHalaman,
  AvatarInisial,
  Kartu,
  Pil,
  StatTile,
  TabelKosong,
  formatTanggal,
  formatUkuran,
  sxTombolGaris,
} from '../arsip/arsipUi';
import { UnggahanDetailDrawer, ekstensiBerkas, sudahKedaluwarsa } from '../arsip/UnggahanDetailDrawer';
import type { OpsiUnggahan, RingkasanUnggahan, UnggahanBaris } from '../arsip/types';
import { labelJenjang } from '../../lib/jenjang';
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

/**
 * Halaman "Upload Dokumen" — rak berkas unggahan peserta.
 *
 * Tiap kartu memperlihatkan satu berkas: judul asli, pemilik, tipe dokumen,
 * masa berlaku, dan status keberadaan berkas di server. Filter memakai
 * pilihan nyata dari database (tipe, tahun, semester, status).
 */

const LIMIT_AWAL = 24;

const OPSI_URUT: { nilai: string; label: string }[] = [
  { nilai: 'created_at:desc', label: 'Terbaru diunggah' },
  { nilai: 'created_at:asc', label: 'Terlama diunggah' },
  { nilai: 'expiry_date:asc', label: 'Segera kedaluwarsa' },
  { nilai: 'filename:asc', label: 'Nama berkas A–Z' },
];

const OPSI_LIMIT = [12, 24, 48, 96];

/** Halaman rak berkas unggahan. */
export function DokumenUploadListPage() {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [tipe, setTipe] = useState('');
  const [tahun, setTahun] = useState('');
  const [semester, setSemester] = useState('');
  const [jenjang, setJenjang] = useState('');
  const [status, setStatus] = useState('');
  const [urut, setUrut] = useState('created_at:desc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(LIMIT_AWAL);
  const [terpilih, setTerpilih] = useState<UnggahanBaris | null>(null);

  const opsiQuery = useQuery({
    queryKey: ['dokumen-upload-options'],
    queryFn: () => apiGet<OpsiUnggahan>('/api/dokumen-upload/options'),
  });
  const ringkasanQuery = useQuery({
    queryKey: ['dokumen-upload-ringkasan'],
    queryFn: () => apiGet<RingkasanUnggahan>('/api/dokumen-upload/ringkasan'),
  });

  const opsi = opsiQuery.data?.data ?? null;
  const ringkasan = ringkasanQuery.data?.data ?? null;

  const [orderby, ordertype] = urut.split(':');

  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  params.set('orderby', orderby || 'created_at');
  params.set('ordertype', ordertype || 'desc');
  if (search.trim()) params.set('search', search.trim());
  if (tipe) params.set('document_type_id', tipe);
  if (tahun) params.set('tahun_akademik', tahun);
  if (semester) params.set('semester', semester);
  if (jenjang) params.set('jenjang', jenjang);
  if (status) params.set('status', status);

  const unggahanQuery = useQuery({
    queryKey: ['dokumen-upload-list', params.toString()],
    queryFn: () => apiGet<UnggahanBaris[]>(`/api/dokumen-upload?${params.toString()}`),
    placeholderData: keepPreviousData,
  });

  const rows: UnggahanBaris[] = unggahanQuery.data?.data ?? [];
  const meta = unggahanQuery.data?.meta ?? null;
  const galat = unggahanQuery.error ?? opsiQuery.error;
  const adaFilter = Boolean(search.trim() || tipe || tahun || semester || jenjang || status);

  const tipeTeratas = useMemo(() => (ringkasan?.tipe ?? []).slice(0, 4), [ringkasan]);

  const resetFilter = () => {
    setSearch('');
    setTipe('');
    setTahun('');
    setSemester('');
    setJenjang('');
    setStatus('');
    setPage(1);
  };

  return (
    <ArsipHalaman
      eyebrow={t('unggah.eyebrow')}
      judul={t('unggah.judul')}
      deskripsi={t('unggah.deskripsi')}
      aksi={
        <Box
          component="button"
          type="button"
          onClick={() => {
            unggahanQuery.refetch();
            ringkasanQuery.refetch();
            opsiQuery.refetch();
          }}
          sx={sxTombolGaris}
        >
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <RefreshRoundedIcon fontSize="small" />
            Muat ulang
          </Box>
        </Box>
      }
    >
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: PETA_SPACE.xs, mb: PETA_SPACE.md }}>
        <StatTile
          label="Total berkas"
          nilai={ringkasan ? ringkasan.total.toLocaleString('id-ID') : '—'}
          catatan={ringkasan ? `${ringkasan.siswa.toLocaleString('id-ID')} siswa` : 'memuat…'}
        />
        <StatTile
          label="Ukuran arsip"
          nilai={ringkasan ? formatUkuran(ringkasan.ukuran) : '—'}
          catatan="terhitung dari berkas di server"
        />
        <StatTile
          label="Berkas tidak ditemukan"
          nilai={ringkasan ? ringkasan.hilang.toLocaleString('id-ID') : '—'}
          catatan={ringkasan && ringkasan.hilang > 0 ? 'perlu tindak lanjut migrasi' : 'semua berkas utuh'}
          nada={ringkasan && ringkasan.hilang > 0 ? 'bahaya' : 'sukses'}
        />
        <StatTile
          label="Unggahan terakhir"
          nilai={ringkasan?.terbaru ? formatTanggal(ringkasan.terbaru) : '—'}
          catatan={tipeTeratas[0] ? `tipe terbanyak: ${tipeTeratas[0].nama}` : undefined}
        />
      </Box>

      <Kartu
        judul="Filter berkas"
        catatan={
          meta
            ? `${meta.total.toLocaleString('id-ID')} berkas dalam cakupan wilayah Anda`
            : 'Memuat jumlah berkas…'
        }
        aksi={
          adaFilter ? (
            <Box component="button" type="button" onClick={resetFilter} sx={sxTombolGaris}>
              Hapus filter
            </Box>
          ) : null
        }
      >
        <Box
          component="form"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
          }}
          sx={{ display: 'flex', flexWrap: 'wrap', gap: PETA_SPACE.xs, alignItems: 'center' }}
        >
          <TextField
            size="small"
            label="Cari nama berkas / siswa"
            placeholder="Nama berkas, status, semester…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            sx={{ ...sxInput, minWidth: 260, flex: '1 1 260px' }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon fontSize="small" sx={{ color: PETA.faint }} />
                </InputAdornment>
              ),
            }}
          />
          <TextField
            select
            size="small"
            label="Tipe dokumen"
            value={tipe}
            onChange={(event) => {
              setTipe(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 190 }}
          >
            <MenuItem value="">Semua tipe</MenuItem>
            {(opsi?.tipe ?? []).map((item) => (
              <MenuItem key={item.id} value={String(item.id)}>
                {item.nama_tipe}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Tahun akademik"
            value={tahun}
            onChange={(event) => {
              setTahun(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 150 }}
          >
            <MenuItem value="">Semua tahun</MenuItem>
            {(opsi?.tahun_akademik ?? []).map((item) => (
              <MenuItem key={item} value={String(item)}>
                {item}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Semester"
            value={semester}
            onChange={(event) => {
              setSemester(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 140 }}
          >
            <MenuItem value="">Semua semester</MenuItem>
            {(opsi?.semester ?? []).map((item) => (
              <MenuItem key={item} value={item}>
                {item}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Jenjang"
            value={jenjang}
            onChange={(event) => {
              setJenjang(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 160 }}
          >
            <MenuItem value="">Semua jenjang</MenuItem>
            {(opsi?.jenjang ?? []).map((item) => (
              <MenuItem key={item} value={item}>
                {item}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 150 }}
          >
            <MenuItem value="">Semua status</MenuItem>
            {(opsi?.status ?? []).map((item) => (
              <MenuItem key={item} value={item}>
                {item}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Urutkan"
            value={urut}
            onChange={(event) => {
              setUrut(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 190 }}
          >
            {OPSI_URUT.map((item) => (
              <MenuItem key={item.nilai} value={item.nilai}>
                {item.label}
              </MenuItem>
            ))}
          </TextField>
        </Box>
      </Kartu>

      {galat ? (
        <Box
          role="alert"
          sx={{
            mt: PETA_SPACE.md,
            border: `1px solid ${PETA.danger}`,
            bgcolor: PETA.dangerSoft,
            color: PETA.danger,
            borderRadius: `${PETA_RADIUS.card}px`,
            px: PETA_SPACE.md,
            py: PETA_SPACE.sm,
            fontSize: PETA_TYPE.body,
          }}
        >
          {pesanGalat(galat, 'Gagal memuat dokumen unggahan')}
        </Box>
      ) : null}

      {!unggahanQuery.isLoading && rows.length === 0 && !galat ? (
        <Box sx={{ mt: PETA_SPACE.md }}>
          <TabelKosong
            judul={adaFilter ? 'Tidak ada berkas yang cocok' : 'Belum ada berkas unggahan'}
            pesan={
              adaFilter
                ? 'Longgarkan filter tipe, tahun, atau semester untuk melihat berkas lain.'
                : 'Berkas yang diunggah lewat menu data entry akan tampil di rak ini.'
            }
            aksi={
              adaFilter ? (
                <Box component="button" type="button" onClick={resetFilter} sx={sxTombolGaris}>
                  Hapus filter
                </Box>
              ) : null
            }
          />
        </Box>
      ) : null}

      {rows.length > 0 ? (
        <Box
          sx={{
            mt: PETA_SPACE.md,
            display: 'grid',
            gap: PETA_SPACE.xs,
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(2, minmax(0, 1fr))',
              lg: 'repeat(3, minmax(0, 1fr))',
            },
          }}
        >
          {rows.map((row) => (
            <KartuBerkas key={String(row.id)} row={row} onBuka={() => setTerpilih(row)} />
          ))}
        </Box>
      ) : null}

      {meta && meta.total > limit ? (
        <Box
          sx={{
            mt: PETA_SPACE.md,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: PETA_SPACE.sm,
          }}
        >
          <Typography sx={{ fontSize: PETA_TYPE.caption, color: PETA.muted }}>
            Menampilkan {(meta.page - 1) * meta.limit + 1}–
            {Math.min(meta.page * meta.limit, meta.total)} dari{' '}
            {meta.total.toLocaleString('id-ID')} berkas
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: PETA_SPACE.xs }}>
            <TextField
              select
              size="small"
              label="Per halaman"
              value={String(limit)}
              onChange={(event) => {
                setLimit(Number(event.target.value));
                setPage(1);
              }}
              sx={{ ...sxInput, minWidth: 120 }}
            >
              {OPSI_LIMIT.map((item) => (
                <MenuItem key={item} value={String(item)}>
                  {item}
                </MenuItem>
              ))}
            </TextField>
            <Pagination
              count={meta.pages}
              page={meta.page}
              onChange={(_event, nilai) => setPage(nilai)}
              color="primary"
              shape="rounded"
              sx={{
                '& .MuiPaginationItem-root': {
                  fontFamily: PETA_TEXT_FONT,
                  fontSize: PETA_TYPE.body,
                  ...PETA_NUMERIC,
                },
              }}
            />
          </Box>
        </Box>
      ) : null}

      <UnggahanDetailDrawer baris={terpilih} onClose={() => setTerpilih(null)} />
    </ArsipHalaman>
  );
}

/** Gaya input Peta Tenang. */
const sxInput = {
  '& .MuiOutlinedInput-root': {
    borderRadius: `${PETA_RADIUS.control}px`,
    bgcolor: PETA.surface,
    fontFamily: PETA_TEXT_FONT,
    fontSize: PETA_TYPE.body,
    '& fieldset': { borderColor: PETA.border },
    '&:hover fieldset': { borderColor: PETA.borderStrong },
    '&.Mui-focused fieldset': { borderColor: PETA.accent },
  },
  '& .MuiInputLabel-root': { fontFamily: PETA_TEXT_FONT, fontSize: PETA_TYPE.body },
} as const;

/** Satu kartu berkas unggahan. */
function KartuBerkas({ row, onBuka }: { row: UnggahanBaris; onBuka: () => void }) {
  const nama = row.siswa?.nama ?? row.nama_siswa ?? null;
  const judul = row.original_filename || row.filename || 'Tanpa nama berkas';
  const kedaluwarsa = sudahKedaluwarsa(row.expiry_date);
  const href = row.berkas_ada ? tautanBerkas(row.file_path || row.filename) : null;
  const ukuran = formatUkuran(Number(row.file_size ?? 0));

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: PETA_SPACE.xs,
        bgcolor: PETA.surface,
        border: `1px solid ${row.berkas_ada ? PETA.border : PETA.dangerSoft}`,
        borderRadius: `${PETA_RADIUS.card}px`,
        boxShadow: PETA_SHADOW.sm,
        p: PETA_SPACE.md,
        transition: `border-color ${PETA_MOTION.fast} ${PETA_MOTION.ease}, box-shadow ${PETA_MOTION.fast} ${PETA_MOTION.ease}`,
        '&:hover': { borderColor: PETA.accentLine, boxShadow: PETA_SHADOW.md },
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: PETA_SPACE.xs }}>
        <Box
          sx={{
            width: 34,
            height: 34,
            flexShrink: 0,
            borderRadius: `${PETA_RADIUS.control}px`,
            bgcolor: PETA.surfaceMuted,
            border: `1px solid ${PETA.border}`,
            color: PETA.muted,
            display: 'grid',
            placeItems: 'center',
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: '0.04em',
          }}
        >
          {ekstensiBerkas(row.filename, row.file_type)}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            sx={{
              fontFamily: PETA_DISPLAY_FONT,
              fontSize: PETA_TYPE.body,
              fontWeight: 600,
              color: PETA.text,
              lineHeight: 1.35,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              wordBreak: 'break-word',
            }}
            title={judul}
          >
            {judul}
          </Typography>
          <Typography sx={{ fontSize: PETA_TYPE.caption, color: PETA.muted }}>
            {row.dokumenTipe?.nama_tipe ?? 'Tipe tidak tercatat'}
            {row.jenjang ? ` · ${labelJenjang(row.jenjang)}` : ''}
            {row.semester ? ` · ${row.semester}` : ''}
            {row.tahun_akademik ? ` ${row.tahun_akademik}` : ''}
          </Typography>
        </Box>
      </Box>

      {nama ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: PETA_SPACE.xs, minWidth: 0 }}>
          <AvatarInisial nama={nama} ukuran={28} />
          <Box sx={{ minWidth: 0 }}>
            <Typography
              sx={{
                fontSize: PETA_TYPE.caption,
                fontWeight: 600,
                color: PETA.text,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {nama}
            </Typography>
            <Typography
              sx={{
                fontSize: PETA_TYPE.caption,
                color: PETA.muted,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {[row.siswa?.kabkota, row.siswa?.provinsi].filter(Boolean).join(', ') || '—'}
            </Typography>
          </Box>
        </Box>
      ) : null}

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {row.berkas_ada ? (
          <Pil nada="sukses">Tersedia</Pil>
        ) : (
          <Pil nada="bahaya">Berkas hilang</Pil>
        )}
        {row.status ? <Pil nada="aksen">{row.status}</Pil> : null}
        {kedaluwarsa ? <Pil nada="peringatan">Kedaluwarsa</Pil> : null}
      </Box>

      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: PETA_SPACE.xs,
          borderTop: `1px solid ${PETA.surfaceMuted}`,
          pt: PETA_SPACE.xs,
          mt: '2px',
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: PETA_TYPE.caption, color: PETA.muted, ...PETA_NUMERIC }}>
            {ukuran}
            {row.expiry_date ? ` · s.d. ${formatTanggal(row.expiry_date)}` : ''}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
          {href ? (
            <Box
              component="a"
              href={href}
              target="_blank"
              rel="noreferrer"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                fontSize: PETA_TYPE.caption,
                fontWeight: 600,
                color: PETA.accent,
                textDecoration: 'none',
                px: '6px',
                py: '3px',
                borderRadius: `${PETA_RADIUS.control}px`,
                '&:hover': { bgcolor: PETA.accentSoft },
                '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
              }}
            >
              <InsertDriveFileOutlinedIcon sx={{ fontSize: 14 }} />
              Buka
            </Box>
          ) : null}
          <Box
            component="button"
            type="button"
            onClick={onBuka}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              cursor: 'pointer',
              border: 'none',
              bgcolor: 'transparent',
              fontSize: PETA_TYPE.caption,
              fontWeight: 600,
              color: PETA.text,
              px: '6px',
              py: '3px',
              borderRadius: `${PETA_RADIUS.control}px`,
              fontFamily: PETA_TEXT_FONT,
              '&:hover': { bgcolor: PETA.hover },
              '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
            }}
          >
            Rincian
            <OpenInNewRoundedIcon sx={{ fontSize: 13 }} />
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
