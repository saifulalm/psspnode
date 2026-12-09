import { useMemo, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import {
  Box,
  Pagination,
  TextField,
  MenuItem,
  InputAdornment,
  Typography,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { useI18n } from '../../i18n/I18nProvider';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import { apiGet } from '../../api/client';
import { pesanGalat } from '../../lib/pesanGalat';
import {
  ArsipHalaman,
  AvatarInisial,
  Kartu,
  Pil,
  StatTile,
  TabelKosong,
  formatTanggal,
  sxTombolGaris,
} from '../arsip/arsipUi';
import { ArsipDetailDrawer } from '../arsip/ArsipDetailDrawer';
import type { ArsipBaris, RingkasanArsip } from '../arsip/types';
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
 * Halaman "Arsip & Dokumen" — padanan legacy `DokumenController`.
 *
 * Satu baris per siswa berisi seluruh berkas arsipnya. Kelengkapan berkas
 * dihitung di server dengan memeriksa disk, sehingga staf langsung melihat
 * mana yang siap dibuka dan mana yang perlu ditindaklanjuti.
 */

const LIMIT = 20;

/** Hasil list arsip dari API. */
interface ArsipHasil {
  data: ArsipBaris[];
  meta: { total: number; page: number; limit: number; pages: number };
}

/** Pilihan urutan daftar arsip. */
const OPSI_URUT: { nilai: string; label: string }[] = [
  { nilai: 'created_at:desc', label: 'Terbaru didata' },
  { nilai: 'created_at:asc', label: 'Terlama didata' },
  { nilai: 'nama_siswa:asc', label: 'Nama A–Z' },
  { nilai: 'nama_siswa:desc', label: 'Nama Z–A' },
  { nilai: 'kelengkapan', label: 'Kelengkapan terendah (halaman ini)' },
];

/** Halaman Arsip & Dokumen. */
export function DokumenListPage() {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [tahun, setTahun] = useState('');
  const [jenjang, setJenjang] = useState('');
  const [provinsi, setProvinsi] = useState('');
  const [statusTranskrip, setStatusTranskrip] = useState('');
  const [statusInvoice, setStatusInvoice] = useState('');
  const [urut, setUrut] = useState<string>('created_at:desc');
  const [page, setPage] = useState(1);
  const [terpilih, setTerpilih] = useState<ArsipBaris | null>(null);

  const ringkasanQuery = useQuery({
    queryKey: ['dokumen-ringkasan'],
    queryFn: () => apiGet<RingkasanArsip>('/api/dokumen/ringkasan'),
  });
  const ringkasan = ringkasanQuery.data?.data ?? null;

  const [orderby, ordertype] = urut.split(':');

  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(LIMIT));
  params.set('orderby', orderby || 'created_at');
  params.set('ordertype', ordertype || 'desc');
  if (search.trim()) params.set('search', search.trim());
  if (tahun) params.set('tahun_akademik', tahun);
  if (jenjang) params.set('jenjang', jenjang);
  if (provinsi) params.set('provinsi', provinsi);
  if (statusTranskrip) params.set('status_transkrip', statusTranskrip);
  if (statusInvoice) params.set('status_invoice', statusInvoice);

  const arsipQuery = useQuery({
    queryKey: ['dokumen-list', params.toString()],
    queryFn: () => apiGet<ArsipBaris[]>(`/api/dokumen?${params.toString()}`),
    placeholderData: keepPreviousData,
  });

  const rows: ArsipBaris[] = arsipQuery.data?.data ?? [];
  const meta: ArsipHasil['meta'] | null = arsipQuery.data?.meta ?? null;
  const galat = arsipQuery.error ?? ringkasanQuery.error;

  const opsiTahun = useMemo(() => ringkasan?.tahun ?? [], [ringkasan]);
  const opsiJenjang = useMemo(() => ringkasan?.jenjang ?? [], [ringkasan]);
  const opsiProvinsi = useMemo(() => ringkasan?.provinsi ?? [], [ringkasan]);
  const opsiStatusTranskrip = useMemo(() => ringkasan?.statusTranskrip ?? [], [ringkasan]);
  const opsiStatusInvoice = useMemo(() => ringkasan?.statusInvoice ?? [], [ringkasan]);

  const adaFilter = Boolean(
    search.trim() || tahun || jenjang || provinsi || statusTranskrip || statusInvoice,
  );

  const resetFilter = () => {
    setSearch('');
    setTahun('');
    setJenjang('');
    setProvinsi('');
    setStatusTranskrip('');
    setStatusInvoice('');
    setPage(1);
  };

  const sedangSortKelengkapan = urut === 'kelengkapan';
  const rowsUrut = useMemo(() => {
    if (!sedangSortKelengkapan) return rows;
    return [...rows].sort((a, b) => a.kelengkapan.persen - b.kelengkapan.persen);
  }, [rows, sedangSortKelengkapan]);

  return (
    <ArsipHalaman
      eyebrow={t('rak.eyebrow')}
      judul={t('rak.judul')}
      deskripsi={t('rak.deskripsi')}
      aksi={
        <Box
          component="button"
          type="button"
          onClick={() => {
            arsipQuery.refetch();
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
          label="Total arsip"
          nilai={ringkasan ? ringkasan.total.toLocaleString('id-ID') : '—'}
          catatan={ringkasan ? `${ringkasan.siswa.toLocaleString('id-ID')} siswa` : 'memuat…'}
        />
        <StatTile
          label="Transkrip tercatat"
          nilai={ringkasan ? ringkasan.transkripSiap.toLocaleString('id-ID') : '—'}
          catatan={ringkasan ? `dari ${ringkasan.total.toLocaleString('id-ID')} arsip` : 'memuat…'}
          nada="aksen"
        />
        <StatTile
          label="Invoice tercatat"
          nilai={ringkasan ? ringkasan.invoiceSiap.toLocaleString('id-ID') : '—'}
          catatan={ringkasan ? `dari ${ringkasan.total.toLocaleString('id-ID')} arsip` : 'memuat…'}
          nada="aksen"
        />
        <StatTile
          label="Tahun terbaru"
          nilai={opsiTahun[0]?.nilai ?? '—'}
          catatan={opsiTahun[0] ? `${opsiTahun[0].total.toLocaleString('id-ID')} arsip` : undefined}
        />
      </Box>

      {/* Filter */}
      <Kartu
        judul="Filter arsip"
        catatan={adaFilter ? 'Filter aktif — hasil dibatasi' : 'Semua arsip dalam cakupan wilayah Anda'}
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
            label="Cari siswa / berkas"
            placeholder="Nama, NIK, email, nama berkas…"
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
            label="Tahun akademik"
            value={tahun}
            onChange={(event) => {
              setTahun(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 150 }}
          >
            <MenuItem value="">Semua tahun</MenuItem>
            {opsiTahun.map((item) => (
              <MenuItem key={item.nilai} value={item.nilai}>
                {item.nilai} ({item.total})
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
            sx={{ ...sxInput, minWidth: 170 }}
          >
            <MenuItem value="">Semua jenjang</MenuItem>
            {opsiJenjang.map((item) => (
              <MenuItem key={item.nilai} value={item.nilai}>
                {item.nilai} ({item.total})
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Provinsi"
            value={provinsi}
            onChange={(event) => {
              setProvinsi(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 190 }}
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
            label="Status transkrip"
            value={statusTranskrip}
            onChange={(event) => {
              setStatusTranskrip(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 170 }}
          >
            <MenuItem value="">Semua status</MenuItem>
            {opsiStatusTranskrip.map((item) => (
              <MenuItem key={item.nilai} value={item.nilai}>
                {item.nilai} ({item.total})
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Status invoice"
            value={statusInvoice}
            onChange={(event) => {
              setStatusInvoice(event.target.value);
              setPage(1);
            }}
            sx={{ ...sxInput, minWidth: 170 }}
          >
            <MenuItem value="">Semua status</MenuItem>
            {opsiStatusInvoice.map((item) => (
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

      {/* Daftar arsip */}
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
          {pesanGalat(galat, 'Gagal memuat arsip dokumen')}
        </Box>
      ) : null}

      {!arsipQuery.isLoading && rows.length === 0 && !galat ? (
        <Box sx={{ mt: PETA_SPACE.md }}>
          <TabelKosong
            judul={adaFilter ? 'Tidak ada arsip yang cocok' : 'Belum ada arsip dokumen'}
            pesan={
              adaFilter
                ? 'Coba longgarkan filter atau hapus kata kunci pencarian.'
                : 'Arsip akan muncul setelah data dokumen siswa didata.'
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
        <Box sx={{ mt: PETA_SPACE.md, display: 'flex', flexDirection: 'column', gap: PETA_SPACE.xs }}>
          {rowsUrut.map((row) => (
            <BarisArsip key={String(row.id)} row={row} onBuka={() => setTerpilih(row)} />
          ))}
        </Box>
      ) : null}

      {meta && meta.total > LIMIT ? (
        <Box
          sx={{
            mt: PETA_SPACE.md,
            display: 'flex',
            justifyContent: 'center',
            pt: PETA_SPACE.xs,
          }}
        >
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

      <ArsipDetailDrawer baris={terpilih} onClose={() => setTerpilih(null)} />
    </ArsipHalaman>
  );
}

/** Gaya input Peta Tenang. */const sxInput = {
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

/** Satu baris arsip: kartu ringkas yang bisa dibuka. */
function BarisArsip({ row, onBuka }: { row: ArsipBaris; onBuka: () => void }) {
  const nama = row.siswa?.nama ?? row.nama_siswa ?? 'Tanpa nama';
  const wilayah = [row.siswa?.kabkota ?? null, row.siswa?.provinsi ?? row.provinsi]
    .filter(Boolean)
    .join(', ');
  const kelengkapan = row.kelengkapan;
  const nadaKelengkapan =
    kelengkapan.hilang > 0 || kelengkapan.sebagian > 0
      ? 'bahaya'
      : kelengkapan.persen >= 70
        ? 'sukses'
        : kelengkapan.persen > 0
          ? 'peringatan'
          : 'netral';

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
      <AvatarInisial nama={nama} />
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
          {nama}
        </Typography>
        <Typography
          component="span"
          sx={{ display: 'block', fontSize: PETA_TYPE.caption, color: PETA.muted, mt: '2px' }}
        >
          {[
            wilayah || 'Wilayah tidak tercatat',
            labelJenjang(row.jenjang),
            row.tahun_akademik ? `TA ${row.tahun_akademik}` : null,
            row.nik || row.siswa?.nik ? `NIK ${row.nik ?? row.siswa?.nik}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Typography>
      </Box>

      <Box
        sx={{
          display: { xs: 'none', md: 'flex' },
          alignItems: 'center',
          gap: PETA_SPACE.xs,
          flexShrink: 0,
        }}
      >
        <Pil nada={nadaKelengkapan} judul={`Kelengkapan ${kelengkapan.persen}%`}>
          {kelengkapan.siap}/{kelengkapan.total} berkas · {kelengkapan.persen}%
        </Pil>
        {kelengkapan.hilang > 0 ? (
          <Pil nada="bahaya">{kelengkapan.hilang} hilang</Pil>
        ) : null}
        {kelengkapan.belum > 0 ? (
          <Pil nada="netral">{kelengkapan.belum} belum diunggah</Pil>
        ) : null}
      </Box>

      <Box sx={{ display: { xs: 'none', lg: 'flex' }, gap: PETA_SPACE.xxs, flexShrink: 0 }}>
        {row.status_transkrip ? (
          <Pil nada="aksen">Transkrip: {row.status_transkrip}</Pil>
        ) : null}
        {row.status_invoice ? <Pil nada="aksen">Invoice: {row.status_invoice}</Pil> : null}
      </Box>

      <Typography
        sx={{
          flexShrink: 0,
          fontSize: PETA_TYPE.caption,
          fontWeight: 600,
          color: PETA.accent,
        }}
      >
        Rincian →
      </Typography>
    </Box>
  );
}

/** Tetap diekspor untuk pemakai lama (halaman unggahan). */
export { formatTanggal };
