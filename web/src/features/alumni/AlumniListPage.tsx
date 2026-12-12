import { useMemo, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import {
  Box,
  MenuItem,
  Pagination,
  TextField,
  Typography,
  InputAdornment,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { apiGet } from '../../api/client';
import { pesanGalat } from '../../lib/pesanGalat';
import {
  ArsipHalaman,
  AvatarInisial,
  Kartu,
  Pil,
  StatTile,
  TabelKosong,
  sxTombolGaris,
} from '../arsip/arsipUi';
import { AlumniDetailDrawer } from './AlumniDetailDrawer';
import type { AlumniBaris, AlumniRingkasan } from './types';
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
 * Halaman "Alumni" — padanan legacy `AlumniController`.
 *
 * Legacy menampilkan kartu alumni (grid 3 kolom) dengan sidebar facet
 * `Status_Pekerjaan`, `AsalProvinsi`, dan `NamaProgramBeasiswa`. Modul ini
 * READ-ONLY: hanya list, rincian, pencarian, dan filter.
 *
 * Row-scope ditegakkan di server — halaman ini hanya menampilkan apa yang
 * sudah dibatasi server untuk role pengguna.
 */

const LIMIT = 20;

/** Pilihan urutan daftar alumni. */
const OPSI_URUT: { nilai: string; label: string }[] = [
  { nilai: 'id:desc', label: 'Terbaru didata' },
  { nilai: 'nama:asc', label: 'Nama A–Z' },
  { nilai: 'nama:desc', label: 'Nama Z–A' },
  { nilai: 'tahun_wisuda:desc', label: 'Wisuda terbaru' },
  { nilai: 'tahun_wisuda:asc', label: 'Wisuda terlama' },
];

/** Nada pil untuk status pekerjaan. */
function nadaStatus(status: string | null): 'sukses' | 'peringatan' | 'netral' {
  if (status === 'Bekerja') return 'sukses';
  if (status === 'Belum Bekerja') return 'peringatan';
  return 'netral';
}

/** Halaman Alumni. */
export function AlumniListPage() {
  const [search, setSearch] = useState('');
  const [statusPekerjaan, setStatusPekerjaan] = useState('');
  const [asalProvinsi, setAsalProvinsi] = useState('');
  const [programBeasiswa, setProgramBeasiswa] = useState('');
  const [urut, setUrut] = useState<string>('id:desc');
  const [page, setPage] = useState(1);
  const [terpilih, setTerpilih] = useState<AlumniBaris | null>(null);

  const ringkasanQuery = useQuery({
    queryKey: ['alumni-ringkasan'],
    queryFn: () => apiGet<AlumniRingkasan>('/api/alumni/ringkasan'),
  });
  const ringkasan = ringkasanQuery.data?.data ?? null;

  const [orderby, ordertype] = urut.split(':');

  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(LIMIT));
  params.set('orderby', orderby || 'id');
  params.set('ordertype', ordertype || 'desc');
  if (search.trim()) params.set('search', search.trim());
  if (statusPekerjaan) params.set('status_pekerjaan', statusPekerjaan);
  if (asalProvinsi) params.set('asal_provinsi', asalProvinsi);
  if (programBeasiswa) params.set('nama_program_beasiswa', programBeasiswa);

  const alumniQuery = useQuery({
    queryKey: ['alumni-list', params.toString()],
    queryFn: () => apiGet<AlumniBaris[]>(`/api/alumni?${params.toString()}`),
    placeholderData: keepPreviousData,
  });

  const rows: AlumniBaris[] = alumniQuery.data?.data ?? [];
  const meta = alumniQuery.data?.meta ?? null;
  const galat = alumniQuery.error ?? ringkasanQuery.error;

  const opsiStatus = useMemo(() => ringkasan?.statusPekerjaan ?? [], [ringkasan]);
  const opsiProvinsi = useMemo(() => ringkasan?.asalProvinsi ?? [], [ringkasan]);
  const opsiProgram = useMemo(() => ringkasan?.programBeasiswa ?? [], [ringkasan]);

  const adaFilter = Boolean(
    search.trim() || statusPekerjaan || asalProvinsi || programBeasiswa,
  );

  const resetFilter = () => {
    setSearch('');
    setStatusPekerjaan('');
    setAsalProvinsi('');
    setProgramBeasiswa('');
    setPage(1);
  };

  return (
    <ArsipHalaman
      eyebrow="Jejak Lulusan"
      judul="Alumni"
      deskripsi="Profil lulusan program beasiswa: riwayat studi, tahun kelulusan, dan karier setelah wisuda. Data ditampilkan sesuai cakupan wilayah akun Anda."
      aksi={
        <Box
          component="button"
          type="button"
          onClick={() => {
            alumniQuery.refetch();
            ringkasanQuery.refetch();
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
      {/* Angka kunci */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: PETA_SPACE.xs, mb: PETA_SPACE.md }}>
        <StatTile
          label="Total alumni"
          nilai={ringkasan ? ringkasan.total.toLocaleString('id-ID') : '—'}
          catatan="dalam cakupan wilayah Anda"
        />
        <StatTile
          label="Bekerja"
          nilai={ringkasan ? ringkasan.bekerja.toLocaleString('id-ID') : '—'}
          catatan="sudah forego bekerja"
          nada="sukses"
        />
        <StatTile
          label="Belum bekerja"
          nilai={ringkasan ? ringkasan.belumBekerja.toLocaleString('id-ID') : '—'}
          catatan="mencari kesempatan"
          nada="peringatan"
        />
        <StatTile
          label="Provinsi asal"
          nilai={ringkasan ? opsiProvinsi.length.toLocaleString('id-ID') : '—'}
          catatan="wilayah berbeda"
          nada="aksen"
        />
      </Box>

      {/* Filter facet — mengikuti sidebar legacy. */}
      <Kartu
        judul="Filter alumni"
        catatan={
          adaFilter
            ? 'Filter aktif — hasil dibatasi'
            : 'Semua alumni dalam cakupan wilayah Anda'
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
            label="Cari alumni"
            placeholder="Nama, email, kampus, perusahaan…"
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
            label="Status pekerjaan"
            value={statusPekerjaan}
            onChange={(event) => {
              setStatusPekerjaan(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 170 }}
          >
            <MenuItem value="">Semua status</MenuItem>
            {opsiStatus.map((item) => (
              <MenuItem key={item.nilai} value={item.nilai}>
                {item.nilai} ({item.total})
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Provinsi asal"
            value={asalProvinsi}
            onChange={(event) => {
              setAsalProvinsi(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 170 }}
          >
            <MenuItem value="">Semua provinsi</MenuItem>
            {opsiProvinsi.map((item) => (
              <MenuItem key={item.nilai} value={item.nilai}>
                {item.nilai} ({item.total})
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Program beasiswa"
            value={programBeasiswa}
            onChange={(event) => {
              setProgramBeasiswa(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 190 }}
          >
            <MenuItem value="">Semua program</MenuItem>
            {opsiProgram.map((item) => (
              <MenuItem key={item.nilai} value={item.nilai}>
                {item.nilai} ({item.total})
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
            sx={{ ...sxInput, minWidth: 180 }}
          >
            {OPSI_URUT.map((item) => (
              <MenuItem key={item.nilai} value={item.nilai}>
                {item.label}
              </MenuItem>
            ))}
          </TextField>
        </Box>
      </Kartu>

      {/* Galat */}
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
          {pesanGalat(galat, 'Gagal memuat data alumni')}
        </Box>
      ) : null}

      {/* Keadaan kosong */}
      {!alumniQuery.isLoading && rows.length === 0 && !galat ? (
        <Box sx={{ mt: PETA_SPACE.md }}>
          <TabelKosong
            judul={adaFilter ? 'Tidak ada alumni yang cocok' : 'Belum ada data alumni'}
            pesan={
              adaFilter
                ? 'Coba longgarkan filter atau hapus kata kunci pencarian.'
                : 'Data alumni akan muncul setelah peserta berstatus wisuda didata.'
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

      {/* Daftar alumni */}
      {rows.length > 0 ? (
        <Box sx={{ mt: PETA_SPACE.md, display: 'flex', flexDirection: 'column', gap: PETA_SPACE.xs }}>
          {rows.map((row) => (
            <BarisAlumni key={String(row.id)} row={row} onBuka={() => setTerpilih(row)} />
          ))}
        </Box>
      ) : null}

      {/* Pagination */}
      {meta && meta.total > LIMIT ? (
        <Box sx={{ mt: PETA_SPACE.md, display: 'flex', justifyContent: 'center', pt: PETA_SPACE.xs }}>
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
      ) : null}

      <AlumniDetailDrawer baris={terpilih} onClose={() => setTerpilih(null)} />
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

/** Satu baris alumni: kartu ringkas yang bisa dibuka. */
function BarisAlumni({ row, onBuka }: { row: AlumniBaris; onBuka: () => void }) {
  const wilayah = [row.kab_kota, row.asal_provinsi].filter(Boolean).join(', ');
  const kampus = [row.nama_universitas, row.jurusan].filter(Boolean).join(' — ');

  return (
    <Box
      component="button"
      type="button"
      onClick={onBuka}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: PETA_SPACE.md,
        width: '100%',
        textAlign: 'left',
        cursor: 'pointer',
        bgcolor: PETA.surface,
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.card}px`,
        boxShadow: PETA_SHADOW.sm,
        px: { xs: PETA_SPACE.md, md: PETA_SPACE.lg },
        py: PETA_SPACE.sm,
        fontFamily: PETA_TEXT_FONT,
        transition: `border-color ${PETA_MOTION.fast} ${PETA_MOTION.ease}, box-shadow ${PETA_MOTION.fast} ${PETA_MOTION.ease}`,
        '&:hover': { borderColor: PETA.accentLine, boxShadow: PETA_SHADOW.md },
        '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
        '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
      }}
    >
      <AvatarInisial nama={row.nama} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          component="span"
          sx={{
            display: 'block',
            fontFamily: PETA_DISPLAY_FONT,
            fontSize: PETA_TYPE.lead,
            fontWeight: 600,
            color: PETA.text,
            lineHeight: 1.25,
          }}
        >
          {row.nama}
        </Typography>
        <Typography
          component="span"
          sx={{ display: 'block', fontSize: PETA_TYPE.caption, color: PETA.muted, mt: '2px' }}
        >
          {[wilayah, kampus].filter(Boolean).join(' · ') || 'Data profil belum lengkap'}
        </Typography>
        <Typography
          component="span"
          sx={{ display: 'block', fontSize: PETA_TYPE.caption, color: PETA.faint, mt: '2px' }}
        >
          {[
            row.nama_program_beasiswa,
            row.tahun_wisuda ? `Wisuda ${row.tahun_wisuda}` : null,
            row.nama_perusahaan,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Typography>
      </Box>
      <Pil nada={nadaStatus(row.status_pekerjaan)}>{row.status_pekerjaan ?? 'Belum diisi'}</Pil>
    </Box>
  );
}
