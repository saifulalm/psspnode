import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  IconButton,
  InputAdornment,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import { ApiError, apiGet, apiPatch, apiPost } from '../../api/client';
import { PETA, PETA_RADIUS } from '../../theme/petaTenang';

/**
 * Dialog katalog akademik.
 *
 * - Mengelompokkan isian menjadi bagian bernomor supaya staf tidak tersesat
 *   di 14 kolom universitas.
 * - Kolom nama kampus/jurusan adalah kunci pencocokan dengan
 *   `beasiswa.nama_universitas` / `beasiswa.jurusan` milik mahasiswa aktif,
 *   jadi form memperlihatkan berapa mahasiswa yang akan terhubung dan
 *   memperingatkan nama katalog yang mirip (pencegah duplikat karena typo).
 * - Pesan galat server (`ApiError.fields`) tetap ditempel ke kolom yang tepat,
 *   dan seluruh isian dipertahankan saat server menolak.
 */

export interface UniversitasAwal {
  id: number;
  nama_universitas: string;
  status_universitas: string | null;
  negara: string | null;
  negara_bagian: string | null;
  website_universitas: string | null;
  alamat_pos_universitas?: string | null;
  nomor_telepon?: string | null;
  pic_internasional_nama?: string | null;
  pic_internasional_email?: string | null;
  pic_keuangan_nama?: string | null;
  pic_keuangan_email?: string | null;
  norek_universitas?: string | null;
  admin_kemahasiswaan?: string | null;
  dokumen_mo_u_lo_i?: string | null;
}

export interface JurusanAwal {
  id: number;
  jurusan: string;
  panduan_kurikulum: string | null;
  universitas_id: number;
}

interface OpsiUniversitas {
  id: number;
  nama_universitas: string;
}

interface CocokKampus {
  dicari: string;
  ditemukan: boolean;
  jumlahMahasiswa: number;
  jurusan: { nama: string; total: number }[];
  mirip: { universitas: string; total: number }[];
  katalog: { id: number; nama_universitas: string; negara: string | null; jumlahJurusan: number }[];
}

interface CocokJurusan {
  dicari: string;
  kampus: string;
  ditemukan: boolean;
  jumlahMahasiswa: number;
  mirip: { nama: string; total: number }[];
  katalog: { id: number; jurusan: string }[];
}

interface HasilCocok {
  kampus: CocokKampus;
  jurusan: CocokJurusan | null;
}

const KOSONG: Record<string, string> = {
  nama_universitas: '',
  status_universitas: '',
  negara: 'Indonesia',
  negara_bagian: '',
  website_universitas: '',
  alamat_pos_universitas: '',
  nomor_telepon: '',
  pic_internasional_nama: '',
  pic_internasional_email: '',
  pic_keuangan_nama: '',
  pic_keuangan_email: '',
  norek_universitas: '',
  admin_kemahasiswaan: '',
  dokumen_mo_u_lo_i: '',
};

const POLA_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Gaya input yang sama untuk semua kolom. */
const gayaInput = {
  '& .MuiOutlinedInput-root': {
    borderRadius: `${PETA_RADIUS.control}px`,
    backgroundColor: PETA.surface,
    fontSize: 14,
    minHeight: 44,
    '& fieldset': { borderColor: PETA.border },
    '&:hover fieldset': { borderColor: PETA.borderStrong },
    '&.Mui-focused fieldset': { borderColor: PETA.accent, borderWidth: 2 },
  },
  '& .MuiInputLabel-root': { fontSize: 14, color: PETA.muted },
  '& .MuiInputLabel-root.Mui-focused': { color: PETA.accentDark },
  '& .MuiFormHelperText-root': { fontSize: 12, mt: '6px' },
} as const;

const gayaDialog = {
  '& .MuiDialog-paper': {
    borderRadius: '16px',
    backgroundColor: PETA.bg,
    backgroundImage: 'none',
    overflow: 'hidden',
  },
  '& .MuiDialog-container': { alignItems: 'flex-start' },
} as const;

function FieldLbl({ children }: { children: ReactNode }) {
  return (
    <Typography
      component="span"
      sx={{
        display: 'block',
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: PETA.faint,
        mb: '4px',
      }}
    >
      {children}
    </Typography>
  );
}

function Kolom({
  label,
  value,
  onChange,
  error,
  helper,
  required,
  multiline,
  type,
  autoFocus,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (nilai: string) => void;
  error?: string;
  helper?: string;
  required?: boolean;
  multiline?: boolean;
  type?: string;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  return (
    <TextField
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      error={Boolean(error)}
      helperText={error ?? helper}
      required={required}
      multiline={multiline}
      minRows={multiline ? 3 : undefined}
      type={type}
      autoFocus={autoFocus}
      placeholder={placeholder}
      fullWidth
      size="small"
      sx={gayaInput}
    />
  );
}

/** Kepala dialog: label kecil, judul, keterangan, tombol tutup. */
function KepalaDialog({
  label,
  judul,
  keterangan,
  onTutup,
  nonaktif,
}: {
  label: string;
  judul: string;
  keterangan: string;
  onTutup: () => void;
  nonaktif: boolean;
}) {
  return (
    <Box
      sx={{
        px: { xs: 2.5, sm: 3.5 },
        py: { xs: 2.25, sm: 2.75 },
        bgcolor: PETA.surface,
        borderBottom: `1px solid ${PETA.border}`,
        position: 'relative',
      }}
    >
      <Typography
        component="p"
        sx={{
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: PETA.accent,
          mb: '6px',
        }}
      >
        {label}
      </Typography>
      <Typography
        component="h2"
        sx={{
          fontSize: { xs: 20, sm: 23 },
          fontWeight: 700,
          letterSpacing: '-0.02em',
          color: PETA.text,
          pr: 6,
          lineHeight: 1.25,
        }}
      >
        {judul}
      </Typography>
      <Typography sx={{ mt: '6px', fontSize: 13, color: PETA.muted, maxWidth: 620, lineHeight: 1.55 }}>
        {keterangan}
      </Typography>
      <IconButton
        aria-label="Tutup dialog"
        onClick={onTutup}
        disabled={nonaktif}
        sx={{
          position: 'absolute',
          top: { xs: 12, sm: 16 },
          right: { xs: 12, sm: 16 },
          width: 44,
          height: 44,
          color: PETA.muted,
          border: `1px solid ${PETA.border}`,
          borderRadius: `${PETA_RADIUS.control}px`,
          '&:hover': { bgcolor: PETA.hover, color: PETA.text },
        }}
      >
        <CloseRoundedIcon fontSize="small" />
      </IconButton>
    </Box>
  );
}

/** Satu bagian isian dengan nomor, judul, dan keterangan singkat. */
function Bagian({
  nomor,
  judul,
  keterangan,
  children,
}: {
  nomor: string;
  judul: string;
  keterangan?: string;
  children: ReactNode;
}) {
  return (
    <Box
      component="section"
      sx={{
        p: { xs: 2, sm: 2.25 },
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.card}px`,
        bgcolor: PETA.surface,
      }}
    >
      <Stack direction="row" spacing={1.25} alignItems="flex-start" sx={{ mb: 1.75 }}>
        <Box
          sx={{
            flex: '0 0 auto',
            width: 26,
            height: 26,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            bgcolor: PETA.accentSoft,
            color: PETA.accentDark,
            fontSize: 11,
            fontWeight: 700,
            mt: '1px',
          }}
        >
          {nomor}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 14, fontWeight: 700, color: PETA.text, lineHeight: 1.35 }}>
            {judul}
          </Typography>
          {keterangan ? (
            <Typography sx={{ fontSize: 12, color: PETA.muted, mt: '2px', lineHeight: 1.5 }}>
              {keterangan}
            </Typography>
          ) : null}
        </Box>
      </Stack>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
          gap: '14px 14px',
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

/** Kotak angka kunci di panel pencocokan. */
function AngkaCocok({ jumlah, satuan }: { jumlah: number; satuan: string }) {
  const ada = jumlah > 0;
  return (
    <Box
      sx={{
        borderRadius: `${PETA_RADIUS.control}px`,
        border: `1px solid ${ada ? PETA.accentLine : PETA.border}`,
        bgcolor: ada ? PETA.accentSoft : PETA.surfaceMuted,
        px: 1.75,
        py: 1.5,
      }}
    >
      <Typography
        sx={{
          fontSize: 34,
          fontWeight: 700,
          lineHeight: 1,
          letterSpacing: '-0.03em',
          color: ada ? PETA.accentDark : PETA.muted,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {jumlah}
      </Typography>
      <Typography sx={{ fontSize: 12, color: ada ? PETA.accentDark : PETA.muted, mt: '6px', lineHeight: 1.45 }}>
        {satuan}
      </Typography>
    </Box>
  );
}

/** Baris saran yang bisa diklik untuk mengisi nama. */
function BarisSaran({
  nama,
  meta,
  onClick,
}: {
  nama: string;
  meta: string;
  onClick: () => void;
}) {
  return (
    <Box
      component="button"
      type="button"
      onClick={onClick}
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1,
        width: '100%',
        minHeight: 44,
        px: 1.25,
        py: 0.75,
        textAlign: 'left',
        cursor: 'pointer',
        color: PETA.text,
        bgcolor: PETA.surface,
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.control}px`,
        font: 'inherit',
        transition: 'border-color 120ms ease-out, background-color 120ms ease-out',
        '&:hover': { borderColor: PETA.accentLine, bgcolor: PETA.accentSoft },
        '&:focus-visible': { outline: `2px solid ${PETA.accent}`, outlineOffset: 2 },
      }}
    >
      <Typography sx={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.35, minWidth: 0 }}>
        {nama}
      </Typography>
      <Typography
        component="span"
        sx={{ fontSize: 11.5, color: PETA.muted, flex: '0 0 auto', fontVariantNumeric: 'tabular-nums' }}
      >
        {meta}
      </Typography>
    </Box>
  );
}

function JudulPanel({ judul, ikon }: { judul: string; ikon: ReactNode }) {
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
      <Box
        sx={{
          width: 28,
          height: 28,
          borderRadius: `${PETA_RADIUS.control}px`,
          bgcolor: PETA.accentSoft,
          color: PETA.accentDark,
          display: 'grid',
          placeItems: 'center',
          flex: '0 0 auto',
        }}
      >
        {ikon}
      </Box>
      <Typography
        component="h3"
        sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: PETA.faint }}
      >
        {judul}
      </Typography>
    </Stack>
  );
}

/**
 * Panel pencocokan: memperlihatkan dampak nama yang diketik terhadap data
 * mahasiswa aktif dan katalog yang sudah ada.
 */
function PanelCocok({
  jenis,
  hasil,
  memuat,
  galat,
  sudahDiketik,
  onPilihKampus,
  onPilihJurusan,
  onCoba,
}: {
  jenis: 'kampus' | 'jurusan';
  hasil: HasilCocok | null;
  memuat: boolean;
  galat: string | null;
  sudahDiketik: boolean;
  onPilihKampus?: (nama: string) => void;
  onPilihJurusan?: (nama: string) => void;
  onCoba: () => void;
}) {
  const kampus = hasil?.kampus;
  const jurusan = hasil?.jurusan;

  return (
    <Box
      aria-live="polite"
      sx={{
        p: { xs: 2, md: 2.25 },
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.card}px`,
        bgcolor: PETA.surface,
      }}
    >
      <JudulPanel judul="Pencocokan data" ikon={<GroupsRoundedIcon sx={{ fontSize: 17 }} />} />

      {!sudahDiketik ? (
        <Stack spacing={1} sx={{ color: PETA.muted }}>
          <Typography sx={{ fontSize: 12.5, lineHeight: 1.55 }}>
            {jenis === 'kampus'
              ? 'Ketik nama kampus minimal 2 karakter. Panel ini menghitung mahasiswa aktif yang tercatat dengan nama tersebut.'
              : 'Pilih universitas lalu tulis nama jurusan. Panel ini menghitung mahasiswa aktif pada pasangan kampus dan jurusan itu.'}
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: PETA.faint }}>
            <InfoOutlinedIcon sx={{ fontSize: 15 }} />
            <Typography sx={{ fontSize: 11.5 }}>
              Nama menjadi kunci pencocokan, jadi ejaan harus sama dengan data mahasiswa.
            </Typography>
          </Box>
        </Stack>
      ) : galat ? (
        <Stack spacing={1.25}>
          <Alert
            severity="error"
            sx={{ fontSize: 12.5, borderRadius: `${PETA_RADIUS.control}px`, py: 0.25 }}
          >
            {galat}
          </Alert>
          <Button
            onClick={onCoba}
            size="small"
            sx={{ alignSelf: 'flex-start', textTransform: 'none', fontWeight: 600, minHeight: 44 }}
          >
            Coba lagi
          </Button>
        </Stack>
      ) : memuat && !hasil ? (
        <Stack spacing={1}>
          <Skeleton variant="rounded" height={82} sx={{ borderRadius: `${PETA_RADIUS.control}px` }} />
          <Skeleton variant="rounded" height={36} />
          <Skeleton variant="rounded" height={36} />
        </Stack>
      ) : !hasil ? null : jenis === 'kampus' ? (
        <Stack spacing={1.75}>
          <AngkaCocok
            jumlah={kampus?.jumlahMahasiswa ?? 0}
            satuan={
              kampus?.jumlahMahasiswa
                ? 'mahasiswa aktif tercatat dengan nama kampus ini (persis).'
                : 'mahasiswa aktif dengan nama persis ini. Cek ejaan di bawah bila seharusnya ada.'
            }
          />

          {kampus?.jurusan.length ? (
            <Box>
              <FieldLbl>Jurusan mahasiswa tersebut</FieldLbl>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {kampus.jurusan.slice(0, 5).map((item) => (
                  <Chip
                    key={item.nama}
                    size="small"
                    label={`${item.nama} · ${item.total}`}
                    sx={{
                      bgcolor: PETA.surfaceMuted,
                      color: PETA.text,
                      fontSize: 11.5,
                      borderRadius: `${PETA_RADIUS.pill}px`,
                      border: `1px solid ${PETA.border}`,
                    }}
                  />
                ))}
              </Box>
            </Box>
          ) : null}

          {kampus?.mirip.length ? (
            <Box>
              <FieldLbl>Ejaan yang mirip di data mahasiswa</FieldLbl>
              <Stack spacing="6px">
                {kampus.mirip.map((item) => (
                  <BarisSaran
                    key={item.universitas}
                    nama={item.universitas}
                    meta={`${item.total} mhs`}
                    onClick={() => onPilihKampus?.(item.universitas)}
                  />
                ))}
              </Stack>
            </Box>
          ) : null}

          {kampus?.katalog.length ? (
            <Box
              sx={{
                p: 1.25,
                borderRadius: `${PETA_RADIUS.control}px`,
                border: `1px solid ${PETA.warning}`,
                bgcolor: PETA.warningSoft,
              }}
            >
              <Stack direction="row" spacing={0.75} alignItems="flex-start">
                <WarningAmberRoundedIcon sx={{ fontSize: 16, color: PETA.warning, mt: '1px' }} />
                <Box>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, color: PETA.warning }}>
                    Nama ini sudah ada di katalog
                  </Typography>
                  <Typography sx={{ fontSize: 11.5, color: PETA.text, mt: '3px', lineHeight: 1.5 }}>
                    {kampus.katalog.map((row) => row.nama_universitas).join(' · ')} — simpan sebagai
                    data baru hanya bila memang kampus berbeda.
                  </Typography>
                </Box>
              </Stack>
            </Box>
          ) : kampus?.jumlahMahasiswa ? (
            <Stack direction="row" spacing={0.75} alignItems="center">
              <CheckCircleRoundedIcon sx={{ fontSize: 15, color: PETA.success }} />
              <Typography sx={{ fontSize: 11.5, color: PETA.muted }}>
                Nama ini terhubung ke data mahasiswa aktif.
              </Typography>
            </Stack>
          ) : null}
        </Stack>
      ) : (
        <Stack spacing={1.75}>
          <AngkaCocok
            jumlah={jurusan?.jumlahMahasiswa ?? 0}
            satuan={
              jurusan?.kampus
                ? `mahasiswa aktif di ${jurusan.kampus} untuk jurusan ini.`
                : 'mahasiswa aktif untuk jurusan ini.'
            }
          />

          {jurusan?.mirip.length ? (
            <Box>
              <FieldLbl>Jurusan yang mirip di kampus ini</FieldLbl>
              <Stack spacing="6px">
                {jurusan.mirip.map((item) => (
                  <BarisSaran
                    key={item.nama}
                    nama={item.nama}
                    meta={`${item.total} mhs`}
                    onClick={() => onPilihJurusan?.(item.nama)}
                  />
                ))}
              </Stack>
            </Box>
          ) : null}

          {jurusan?.katalog.length ? (
            <Box
              sx={{
                p: 1.25,
                borderRadius: `${PETA_RADIUS.control}px`,
                border: `1px solid ${PETA.warning}`,
                bgcolor: PETA.warningSoft,
              }}
            >
              <Stack direction="row" spacing={0.75} alignItems="flex-start">
                <WarningAmberRoundedIcon sx={{ fontSize: 16, color: PETA.warning, mt: '1px' }} />
                <Box>
                  <Typography sx={{ fontSize: 12, fontWeight: 700, color: PETA.warning }}>
                    Jurusan ini sudah terdaftar
                  </Typography>
                  <Typography sx={{ fontSize: 11.5, color: PETA.text, mt: '3px', lineHeight: 1.5 }}>
                    {jurusan.katalog.map((row) => row.jurusan).join(' · ')} sudah ada di kampus ini.
                  </Typography>
                </Box>
              </Stack>
            </Box>
          ) : jurusan?.jumlahMahasiswa ? (
            <Stack direction="row" spacing={0.75} alignItems="center">
              <CheckCircleRoundedIcon sx={{ fontSize: 15, color: PETA.success }} />
              <Typography sx={{ fontSize: 11.5, color: PETA.muted }}>
                Pasangan kampus dan jurusan ini cocok dengan data mahasiswa aktif.
              </Typography>
            </Stack>
          ) : null}
        </Stack>
      )}

      {memuat && hasil ? (
        <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 1.5, color: PETA.faint }}>
          <CircularProgress size={11} sx={{ color: PETA.faint }} />
          <Typography sx={{ fontSize: 11 }}>Memperbarui…</Typography>
        </Stack>
      ) : null}
    </Box>
  );
}

/** Debounce panggilan pencocokan agar tidak menembak server tiap ketikan. */
function useCocokAkademik(
  aktif: boolean,
  kueri: {
    nama?: string;
    universitasId?: string;
    jurusan?: string;
    kecualikanUniversitas?: number;
    kecualikanJurusan?: number;
  },
) {
  const [hasil, setHasil] = useState<HasilCocok | null>(null);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [ulang, setUlang] = useState(0);

  const nama = kueri.nama ?? '';
  const universitasId = kueri.universitasId ?? '';
  const jurusan = kueri.jurusan ?? '';
  const kecualikanUniversitas = kueri.kecualikanUniversitas;
  const kecualikanJurusan = kueri.kecualikanJurusan;
  const cukup =
    aktif && (nama.trim().length >= 2 || (universitasId !== '' && jurusan.trim().length >= 2));

  useEffect(() => {
    if (!cukup) {
      setHasil(null);
      setGalat(null);
      setMemuat(false);
      return;
    }
    let dibatalkan = false;
    const jadwal = setTimeout(async () => {
      setMemuat(true);
      setGalat(null);
      try {
        const params = new URLSearchParams();
        if (nama.trim()) params.set('nama', nama.trim());
        if (universitasId) params.set('universitas_id', universitasId);
        if (jurusan.trim()) params.set('jurusan', jurusan.trim());
        if (kecualikanUniversitas) params.set('kecualikan_universitas_id', String(kecualikanUniversitas));
        if (kecualikanJurusan) params.set('kecualikan_jurusan_id', String(kecualikanJurusan));
        const respons = await apiGet<HasilCocok>(`/api/akademik/cocok?${params.toString()}`);
        if (!dibatalkan) setHasil(respons.data ?? null);
      } catch (kesalahan: unknown) {
        if (!dibatalkan) {
          setGalat(kesalahan instanceof Error ? kesalahan.message : 'Gagal mencocokkan nama');
        }
      } finally {
        if (!dibatalkan) setMemuat(false);
      }
    }, 400);

    return () => {
      dibatalkan = true;
      clearTimeout(jadwal);
    };
  }, [cukup, nama, universitasId, jurusan, kecualikanUniversitas, kecualikanJurusan, ulang]);

  return { hasil, memuat, galat, coba: () => setUlang((nilai) => nilai + 1) };
}

/** Validasi sisi klien; mengembalikan peta kolom → pesan. */
function validasiUniversitas(nilai: Record<string, string>): Record<string, string> {
  const galat: Record<string, string> = {};
  if (nilai.nama_universitas.trim().length < 2) {
    galat.nama_universitas = 'Nama universitas minimal 2 karakter';
  }
  if (nilai.pic_internasional_email && !POLA_EMAIL.test(nilai.pic_internasional_email)) {
    galat.pic_internasional_email = 'Format email tidak valid';
  }
  if (nilai.pic_keuangan_email && !POLA_EMAIL.test(nilai.pic_keuangan_email)) {
    galat.pic_keuangan_email = 'Format email tidak valid';
  }
  return galat;
}

/** Ubah ApiError menjadi peta galat kolom. */
function galatDariServer(galat: unknown): Record<string, string> {
  if (galat instanceof ApiError && galat.fields) {
    return galat.fields;
  }
  return {};
}

function pesanGalat(galat: unknown): string {
  if (galat instanceof ApiError) return galat.message;
  if (galat instanceof Error) return galat.message;
  return 'Terjadi kesalahan saat menyimpan data';
}

function KakiDialog({
  mengirim,
  onTutup,
  keterangan,
  label,
  labelKirim,
}: {
  mengirim: boolean;
  onTutup: () => void;
  keterangan: string;
  label: string;
  labelKirim: string;
}) {
  return (
    <DialogActions
      sx={{
        px: { xs: 2.5, sm: 3.5 },
        py: 1.75,
        gap: 1,
        bgcolor: PETA.surface,
        borderTop: `1px solid ${PETA.border}`,
        flexWrap: 'wrap',
      }}
    >
      <Typography sx={{ mr: 'auto', fontSize: 11.5, color: PETA.faint, display: { xs: 'none', sm: 'block' } }}>
        {keterangan}
      </Typography>
      <Button
        onClick={onTutup}
        disabled={mengirim}
        sx={{ textTransform: 'none', fontWeight: 600, color: PETA.text, minHeight: 44 }}
      >
        Batal
      </Button>
      <Button
        type="submit"
        form={`${label}-form`}
        variant="contained"
        disabled={mengirim}
        startIcon={mengirim ? <CircularProgress size={14} sx={{ color: '#FFFFFF' }} /> : undefined}
        sx={{
          textTransform: 'none',
          fontWeight: 700,
          minHeight: 44,
          px: 2.5,
          borderRadius: `${PETA_RADIUS.control}px`,
          bgcolor: PETA.accent,
          boxShadow: 'none',
          '&:hover': { bgcolor: PETA.accentDark, boxShadow: 'none' },
          '&.Mui-disabled': { bgcolor: PETA.borderStrong, color: '#FFFFFF' },
        }}
      >
        {mengirim ? 'Menyimpan…' : labelKirim}
      </Button>
    </DialogActions>
  );
}

/** Dialog tambah/ubah universitas. */
export function UniversitasFormDialog({
  open,
  awal,
  onTutup,
  onSukses,
}: {
  open: boolean;
  awal?: UniversitasAwal | null;
  onTutup: () => void;
  onSukses: (id: number) => void;
}) {
  const [nilai, setNilai] = useState<Record<string, string>>(KOSONG);
  const [galatKolom, setGalatKolom] = useState<Record<string, string>>({});
  const [galatServer, setGalatServer] = useState<string | null>(null);
  const [mengirim, setMengirim] = useState(false);

  useEffect(() => {
    if (!open) return;
    setGalatKolom({});
    setGalatServer(null);
    setMengirim(false);
    setNilai(
      awal
        ? {
            ...KOSONG,
            ...Object.fromEntries(
              Object.entries(awal)
                .filter(([kunci]) => kunci !== 'id')
                .map(([kunci, isi]) => [kunci, isi == null ? '' : String(isi)]),
            ),
          }
        : KOSONG,
    );
  }, [open, awal]);

  const atur = (kolom: string) => (isi: string) => {
    setNilai((sebelum) => ({ ...sebelum, [kolom]: isi }));
    setGalatKolom((sebelum) => {
      if (!sebelum[kolom]) return sebelum;
      const berikut = { ...sebelum };
      delete berikut[kolom];
      return berikut;
    });
  };

  const cocok = useCocokAkademik(open, {
    nama: nilai.nama_universitas,
    kecualikanUniversitas: awal?.id,
  });

  const kirim = async () => {
    const galatLokal = validasiUniversitas(nilai);
    if (Object.keys(galatLokal).length > 0) {
      setGalatKolom(galatLokal);
      return;
    }

    setMengirim(true);
    setGalatServer(null);
    try {
      const body = Object.fromEntries(
        Object.entries(nilai).map(([kunci, isi]) => [kunci, isi.trim() === '' ? null : isi.trim()]),
      );
      const hasil = awal
        ? await apiPatch<{ id: number }>(`/api/universitas/${awal.id}`, body)
        : await apiPost<{ id: number }>('/api/universitas', body);
      onSukses(hasil.data.id);
      onTutup();
    } catch (galat: unknown) {
      setGalatKolom(galatDariServer(galat));
      setGalatServer(pesanGalat(galat));
    } finally {
      setMengirim(false);
    }
  };

  const sudahDiketik = nilai.nama_universitas.trim().length >= 2;

  return (
    <Dialog
      open={open}
      onClose={mengirim ? undefined : onTutup}
      fullWidth
      maxWidth="md"
      sx={{ ...gayaDialog, '& .MuiDialog-paper': { ...gayaDialog['& .MuiDialog-paper'], maxWidth: 940 } }}
    >
      <KepalaDialog
        label="Katalog kampus mitra"
        judul={awal ? 'Ubah universitas' : 'Tambah universitas'}
        keterangan="Nama kampus menjadi kunci pencocokan dengan data mahasiswa aktif. Isi nama persis seperti yang tercatat pada data beasiswa agar jurusan dan sebaran langsung terhubung."
        onTutup={onTutup}
        nonaktif={mengirim}
      />
      <DialogContent sx={{ p: 0, bgcolor: PETA.bg }}>
        <Box
          sx={{
            display: { xs: 'block', md: 'grid' },
            gridTemplateColumns: { md: 'minmax(0, 1fr) 320px' },
            alignItems: 'start',
          }}
        >
          <Box
            component="form"
            id="universitas-form"
            onSubmit={(event) => {
              event.preventDefault();
              void kirim();
            }}
            sx={{ p: { xs: 2, sm: 2.5 }, display: 'flex', flexDirection: 'column', gap: 2 }}
          >
            {galatServer ? (
              <Alert severity="error" sx={{ borderRadius: `${PETA_RADIUS.control}px`, fontSize: 13 }}>
                {galatServer}
              </Alert>
            ) : null}

            <Bagian
              nomor="01"
              judul="Identitas kampus"
              keterangan="Nama dan status kampus di katalog PSSP."
            >
              <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
                <TextField
                  label="Nama universitas"
                  value={nilai.nama_universitas}
                  onChange={(event) => atur('nama_universitas')(event.target.value)}
                  error={Boolean(galatKolom.nama_universitas)}
                  helperText={
                    galatKolom.nama_universitas ??
                    'Contoh: University of Wyoming — ejaan harus sama dengan data mahasiswa.'
                  }
                  required
                  autoFocus
                  fullWidth
                  size="small"
                  sx={gayaInput}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <GroupsRoundedIcon sx={{ fontSize: 17, color: PETA.faint }} />
                      </InputAdornment>
                    ),
                  }}
                />
              </Box>
              <Kolom
                label="Status"
                value={nilai.status_universitas}
                onChange={atur('status_universitas')}
                helper="Contoh: Aktif, Nonaktif, atau status kerja sama lainnya."
              />
              <Kolom label="Negara" value={nilai.negara} onChange={atur('negara')} />
              <Kolom
                label="Provinsi / negara bagian"
                value={nilai.negara_bagian}
                onChange={atur('negara_bagian')}
              />
              <Kolom label="Website" value={nilai.website_universitas} onChange={atur('website_universitas')} placeholder="https://" />
            </Bagian>

            <Bagian
              nomor="02"
              judul="Kontak & PIC"
              keterangan="Alamat korespondensi dan dua penanggung jawab yang dihubungi program."
            >
              <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
                <Kolom
                  label="Alamat"
                  value={nilai.alamat_pos_universitas}
                  onChange={atur('alamat_pos_universitas')}
                  multiline
                />
              </Box>
              <Kolom label="Telepon" value={nilai.nomor_telepon} onChange={atur('nomor_telepon')} />
              <Box sx={{ display: { xs: 'none', sm: 'block' } }} />
              <Kolom
                label="PIC internasional"
                value={nilai.pic_internasional_nama}
                onChange={atur('pic_internasional_nama')}
              />
              <Kolom
                label="Email PIC internasional"
                value={nilai.pic_internasional_email}
                onChange={atur('pic_internasional_email')}
                error={galatKolom.pic_internasional_email}
                type="email"
              />
              <Kolom label="PIC keuangan" value={nilai.pic_keuangan_nama} onChange={atur('pic_keuangan_nama')} />
              <Kolom
                label="Email PIC keuangan"
                value={nilai.pic_keuangan_email}
                onChange={atur('pic_keuangan_email')}
                error={galatKolom.pic_keuangan_email}
                type="email"
              />
            </Bagian>

            <Bagian
              nomor="03"
              judul="Administrasi & dokumen"
              keterangan="Data pembayaran dan kelengkapan kemahasiswaan."
            >
              <Kolom
                label="Nomor rekening"
                value={nilai.norek_universitas}
                onChange={atur('norek_universitas')}
              />
              <Kolom
                label="Admin kemahasiswaan"
                value={nilai.admin_kemahasiswaan}
                onChange={atur('admin_kemahasiswaan')}
              />
              <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
                <Kolom
                  label="Dokumen MoU / LoI"
                  value={nilai.dokumen_mo_u_lo_i}
                  onChange={atur('dokumen_mo_u_lo_i')}
                  helper="Tautan atau nama berkas kesepakatan kerja sama."
                />
              </Box>
            </Bagian>
          </Box>

          <Box
            sx={{
              p: { xs: 2, sm: 2.5 },
              pt: { xs: 0, md: 2.5 },
              bgcolor: { md: PETA.surfaceMuted },
              borderLeft: { md: `1px solid ${PETA.border}` },
              alignSelf: { md: 'stretch' },
            }}
          >
            <PanelCocok
              jenis="kampus"
              hasil={cocok.hasil}
              memuat={cocok.memuat}
              galat={cocok.galat}
              sudahDiketik={sudahDiketik}
              onPilihKampus={(nama) => atur('nama_universitas')(nama)}
              onCoba={cocok.coba}
            />
          </Box>
        </Box>
      </DialogContent>
      <KakiDialog
        mengirim={mengirim}
        onTutup={onTutup}
        keterangan="Perubahan berlaku langsung ke pencocokan sebaran dan jurusan."
        label="universitas"
        labelKirim={awal ? 'Simpan perubahan' : 'Simpan universitas'}
      />
    </Dialog>
  );
}

/** Dialog tambah/ubah jurusan. */
export function JurusanFormDialog({
  open,
  awal,
  universitas,
  onTutup,
  onSukses,
}: {
  open: boolean;
  awal?: JurusanAwal | null;
  universitas: OpsiUniversitas[];
  onTutup: () => void;
  onSukses: (id: number) => void;
}) {
  const [universitasId, setUniversitasId] = useState('');
  const [jurusan, setJurusan] = useState('');
  const [panduan, setPanduan] = useState('');
  const [galatKolom, setGalatKolom] = useState<Record<string, string>>({});
  const [galatServer, setGalatServer] = useState<string | null>(null);
  const [mengirim, setMengirim] = useState(false);
  const [cari, setCari] = useState('');

  useEffect(() => {
    if (!open) return;
    setGalatKolom({});
    setGalatServer(null);
    setMengirim(false);
    setCari('');
    setUniversitasId(awal ? String(awal.universitas_id) : '');
    setJurusan(awal?.jurusan ?? '');
    setPanduan(awal?.panduan_kurikulum ?? '');
  }, [open, awal]);

  const opsi = useMemo(
    () => [...universitas].sort((a, b) => a.nama_universitas.localeCompare(b.nama_universitas, 'id')),
    [universitas],
  );

  const opsiTersaring = useMemo(() => {
    const kunci = cari.trim().toLowerCase();
    if (!kunci) return opsi;
    return opsi.filter((item) => item.nama_universitas.toLowerCase().includes(kunci));
  }, [opsi, cari]);

  const kampusTerpilih = opsi.find((item) => String(item.id) === universitasId);

  const cocok = useCocokAkademik(open, {
    nama: kampusTerpilih?.nama_universitas ?? '',
    universitasId,
    jurusan,
    kecualikanJurusan: awal?.id,
  });

  const kirim = async () => {
    const galatLokal: Record<string, string> = {};
    if (!universitasId) galatLokal.universitas_id = 'Pilih universitas terlebih dahulu';
    if (jurusan.trim().length < 2) galatLokal.jurusan = 'Nama jurusan minimal 2 karakter';
    if (Object.keys(galatLokal).length > 0) {
      setGalatKolom(galatLokal);
      return;
    }

    setMengirim(true);
    setGalatServer(null);
    try {
      const body = {
        universitas_id: universitasId,
        jurusan: jurusan.trim(),
        panduan_kurikulum: panduan.trim() === '' ? null : panduan.trim(),
      };
      const hasil = awal
        ? await apiPatch<{ id: number }>(`/api/jurusan/${awal.id}`, body)
        : await apiPost<{ id: number }>('/api/jurusan', body);
      onSukses(hasil.data.id);
      onTutup();
    } catch (galat: unknown) {
      setGalatKolom(galatDariServer(galat));
      setGalatServer(pesanGalat(galat));
    } finally {
      setMengirim(false);
    }
  };

  const sudahDiketik = universitasId !== '' && jurusan.trim().length >= 2;

  return (
    <Dialog
      open={open}
      onClose={mengirim ? undefined : onTutup}
      fullWidth
      maxWidth="md"
      sx={{ ...gayaDialog, '& .MuiDialog-paper': { ...gayaDialog['& .MuiDialog-paper'], maxWidth: 880 } }}
    >
      <KepalaDialog
        label="Jurusan kampus"
        judul={awal ? 'Ubah jurusan' : 'Tambah jurusan'}
        keterangan="Jurusan dihubungkan ke universitas induk dan dicocokkan dengan jurusan mahasiswa aktif, sehingga angka sebaran per jurusan ikut terisi."
        onTutup={onTutup}
        nonaktif={mengirim}
      />
      <DialogContent sx={{ p: 0, bgcolor: PETA.bg }}>
        <Box
          sx={{
            display: { xs: 'block', md: 'grid' },
            gridTemplateColumns: { md: 'minmax(0, 1fr) 320px' },
            alignItems: 'start',
          }}
        >
          <Box
            component="form"
            id="jurusan-form"
            onSubmit={(event) => {
              event.preventDefault();
              void kirim();
            }}
            sx={{ p: { xs: 2, sm: 2.5 }, display: 'flex', flexDirection: 'column', gap: 2 }}
          >
            {galatServer ? (
              <Alert severity="error" sx={{ borderRadius: `${PETA_RADIUS.control}px`, fontSize: 13 }}>
                {galatServer}
              </Alert>
            ) : null}

            <Bagian
              nomor="01"
              judul="Kampus induk"
              keterangan="Cari lalu pilih universitas tempat jurusan ini berada."
            >
              <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
                <TextField
                  label="Cari kampus"
                  value={cari}
                  onChange={(event) => setCari(event.target.value)}
                  fullWidth
                  size="small"
                  sx={gayaInput}
                  placeholder="Ketik sebagian nama kampus…"
                  helperText={`${opsiTersaring.length} dari ${opsi.length} kampus`}
                />
              </Box>
              <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
                <TextField
                  select
                  label="Universitas"
                  value={universitasId}
                  onChange={(event) => {
                    setUniversitasId(event.target.value);
                    setGalatKolom((sebelum) => {
                      if (!sebelum.universitas_id) return sebelum;
                      const berikut = { ...sebelum };
                      delete berikut.universitas_id;
                      return berikut;
                    });
                  }}
                  error={Boolean(galatKolom.universitas_id)}
                  helperText={
                    galatKolom.universitas_id ??
                    (kampusTerpilih ? 'Kampus induk terpilih.' : 'Wajib dipilih sebelum menyimpan.')
                  }
                  required
                  fullWidth
                  size="small"
                  sx={gayaInput}
                >
                  {opsiTersaring.length === 0 ? (
                    <MenuItem value="" disabled>
                      Tidak ada kampus yang cocok
                    </MenuItem>
                  ) : null}
                  {opsiTersaring.map((item) => (
                    <MenuItem key={item.id} value={String(item.id)}>
                      {item.nama_universitas}
                    </MenuItem>
                  ))}
                </TextField>
              </Box>
            </Bagian>

            <Bagian
              nomor="02"
              judul="Identitas jurusan"
              keterangan="Nama jurusan harus sama dengan yang tercatat pada data mahasiswa."
            >
              <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
                <TextField
                  label="Nama jurusan"
                  value={jurusan}
                  onChange={(event) => {
                    setJurusan(event.target.value);
                    setGalatKolom((sebelum) => {
                      if (!sebelum.jurusan) return sebelum;
                      const berikut = { ...sebelum };
                      delete berikut.jurusan;
                      return berikut;
                    });
                  }}
                  error={Boolean(galatKolom.jurusan)}
                  helperText={galatKolom.jurusan ?? 'Contoh: Teknik Informatika'}
                  required
                  fullWidth
                  size="small"
                  sx={gayaInput}
                />
              </Box>
              <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
                <TextField
                  label="Panduan kurikulum"
                  value={panduan}
                  onChange={(event) => setPanduan(event.target.value)}
                  multiline
                  minRows={3}
                  fullWidth
                  size="small"
                  sx={gayaInput}
                  helperText="Tautan atau catatan kurikulum (opsional)."
                />
              </Box>
            </Bagian>
          </Box>

          <Box
            sx={{
              p: { xs: 2, sm: 2.5 },
              pt: { xs: 0, md: 2.5 },
              bgcolor: { md: PETA.surfaceMuted },
              borderLeft: { md: `1px solid ${PETA.border}` },
              alignSelf: { md: 'stretch' },
            }}
          >
            <PanelCocok
              jenis="jurusan"
              hasil={cocok.hasil}
              memuat={cocok.memuat}
              galat={cocok.galat}
              sudahDiketik={sudahDiketik}
              onPilihJurusan={setJurusan}
              onCoba={cocok.coba}
            />
          </Box>
        </Box>
      </DialogContent>
      <KakiDialog
        mengirim={mengirim}
        onTutup={onTutup}
        keterangan="Jurusan baru langsung muncul di katalog dan pilihan beasiswa."
        label="jurusan"
        labelKirim={awal ? 'Simpan perubahan' : 'Simpan jurusan'}
      />
    </Dialog>
  );
}

export function KonfirmasiHapusDialog({
  open,
  judul,
  pesan,
  onTutup,
  onKonfirmasi,
  memproses,
}: {
  open: boolean;
  judul: string;
  pesan: string;
  onTutup: () => void;
  onKonfirmasi: () => void;
  memproses: boolean;
}) {
  return (
    <Dialog
      open={open}
      onClose={memproses ? undefined : onTutup}
      fullWidth
      maxWidth="xs"
      sx={gayaDialog}
    >
      <Box sx={{ px: 3, pt: 3, pb: 1 }}>
        <Typography
          component="p"
          sx={{
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: PETA.danger,
            mb: '6px',
          }}
        >
          Konfirmasi
        </Typography>
        <Typography component="h2" sx={{ fontSize: 19, fontWeight: 700, color: PETA.text }}>
          {judul}
        </Typography>
        <Typography sx={{ mt: 1, fontSize: 13, color: PETA.muted, lineHeight: 1.6 }}>{pesan}</Typography>
      </Box>
      <DialogActions sx={{ px: 3, py: 2.5, gap: 1 }}>
        <Button
          onClick={onTutup}
          disabled={memproses}
          sx={{ textTransform: 'none', fontWeight: 600, color: PETA.text, minHeight: 44 }}
        >
          Batal
        </Button>
        <Button
          onClick={onKonfirmasi}
          variant="contained"
          disabled={memproses}
          sx={{
            textTransform: 'none',
            fontWeight: 600,
            bgcolor: PETA.danger,
            color: '#FFFFFF',
            minHeight: 44,
            borderRadius: `${PETA_RADIUS.control}px`,
            boxShadow: 'none',
            '&:hover': { bgcolor: '#8F1D14', boxShadow: 'none' },
          }}
        >
          {memproses ? 'Menghapus…' : 'Hapus'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
