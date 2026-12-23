import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import { apiGet, apiUpload } from '../../api/client';
import { MODERN } from '../../theme/modernTokens';

/** Bentuk opsi dari `GET /api/dokumen-upload/options`. */
interface OpsiUnggah {
  tipe: { id: number; nama_tipe: string; kode_tipe: string }[];
  jenjang: string[];
  semester: string[];
}

/**
 * Kategori diturunkan dari nama/kode tipe dokumen — backend tidak menyimpan
 * kategori terpisah. Tipe yang tak cocok kata kunci masuk kategori akademik.
 */
type Kategori = 'pribadi' | 'beasiswa' | 'akademik';

const KATA_KATEGORI: { kategori: Kategori; kata: string[] }[] = [
  { kategori: 'pribadi', kata: ['ktp', 'paspor', 'passport', 'visa', 'identitas'] },
  { kategori: 'beasiswa', kata: ['ferpa', 'i-20', 'i20', 'sponsor', 'kurikulum', 'ijazah', 'diploma'] },
];

/** Tentukan kategori sebuah tipe dokumen dari namanya. */
export function kategoriTipe(nama: string, kode: string): Kategori {
  const teks = `${nama} ${kode}`.toLowerCase();
  for (const { kategori, kata } of KATA_KATEGORI) {
    if (kata.some((k) => teks.includes(k))) return kategori;
  }
  return 'akademik';
}

/** Props UnggahDokumenModal. */
export interface UnggahDokumenModalProps {
  siswaId: number;
  terbuka: boolean;
  onClose: () => void;
}

/**
 * Modal unggah satu berkas dokumen peserta.
 *
 * Field mengikuti spek tab arsip: kategori → jenis dokumen (difilter dari
 * master `dokumen_tipe`) → berkas → metadata (tanggal pengeluaran/berakhir
 * atau semester/keterangan). Satu berkas per simpan; untuk multi-berkas,
 * buka modal lagi (server hanya menerima satu file per request).
 */
export function UnggahDokumenModal({ siswaId, terbuka, onClose }: UnggahDokumenModalProps) {
  const queryClient = useQueryClient();
  const [kategori, setKategori] = useState<Kategori>('pribadi');
  const [tipeId, setTipeId] = useState('');
  const [semester, setSemester] = useState('');
  const [tanggalTerbit, setTanggalTerbit] = useState('');
  const [tanggalKadaluarsa, setTanggalKadaluarsa] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [berkas, setBerkas] = useState<File | null>(null);
  const [galat, setGalat] = useState<string | null>(null);

  // Key sengaja beda dari `['dokumen-upload-options']` milik halaman
  // Dokumen Upload: queryFn di sana mengembalikan respons utuh, di sini
  // hanya isi `data` — key sama akan saling menimpa bentuk cache.
  const opsiQuery = useQuery({
    queryKey: ['siswa-unggah-dokumen-opsi'],
    queryFn: async () => {
      const respons = await apiGet<OpsiUnggah>('/api/dokumen-upload/options');
      return respons.data;
    },
    enabled: terbuka,
  });

  const semuaTipe = opsiQuery.data?.tipe ?? [];
  const tipeKategori = useMemo(
    () => semuaTipe.filter((item) => kategoriTipe(item.nama_tipe, item.kode_tipe) === kategori),
    [semuaTipe, kategori],
  );

  const simpan = useMutation({
    mutationFn: async () => {
      if (!tipeId) throw new Error('Jenis dokumen wajib dipilih.');
      if (!berkas) throw new Error('Berkas wajib dipilih.');

      const form = new FormData();
      form.append('file', berkas);
      form.append('tipe_id', tipeId);
      if (semester.trim()) form.append('semester', semester.trim());
      if (tanggalTerbit) form.append('tanggal_terbit', tanggalTerbit);
      if (tanggalKadaluarsa) form.append('tanggal_kadaluarsa', tanggalKadaluarsa);
      if (keterangan.trim()) form.append('catatan', keterangan.trim());
      return apiUpload(`/api/uploads/siswa/${siswaId}/dokumen`, form);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['siswa-unggahan', siswaId] });
      setTipeId('');
      setSemester('');
      setTanggalTerbit('');
      setTanggalKadaluarsa('');
      setKeterangan('');
      setBerkas(null);
      setGalat(null);
      onClose();
    },
    onError: (error) => {
      setGalat(error instanceof Error ? error.message : 'Berkas gagal diunggah.');
    },
  });

  return (
    <Dialog open={terbuka} onClose={simpan.isPending ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontSize: '1rem', fontWeight: 700, color: MODERN.text }}>
        Unggah Dokumen
      </DialogTitle>
      <DialogContent>
        {galat ? (
          <Alert severity="error" role="alert" sx={{ mb: '12px' }}>
            {galat}
          </Alert>
        ) : null}

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px', pt: '4px' }}>
          <TextField
            select
            label="Kategori"
            size="small"
            value={kategori}
            onChange={(event) => {
              setKategori(event.target.value as Kategori);
              setTipeId('');
            }}
          >
            <MenuItem value="pribadi">Dokumen Pribadi</MenuItem>
            <MenuItem value="beasiswa">Dokumen Beasiswa</MenuItem>
            <MenuItem value="akademik">Dokumen Akademik</MenuItem>
          </TextField>

          <TextField
            select
            label="Jenis Dokumen"
            size="small"
            value={tipeId}
            onChange={(event) => setTipeId(event.target.value)}
            helperText={
              opsiQuery.isLoading
                ? 'Memuat jenis dokumen…'
                : tipeKategori.length === 0
                  ? 'Belum ada jenis dokumen untuk kategori ini.'
                  : undefined
            }
          >
            {tipeKategori.map((item) => (
              <MenuItem key={item.id} value={String(item.id)}>
                {item.nama_tipe}
              </MenuItem>
            ))}
          </TextField>

          <Button
            component="label"
            variant="outlined"
            startIcon={
              <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
                upload_file
              </span>
            }
            sx={{ textTransform: 'none', borderColor: MODERN.border, color: MODERN.textTable }}
          >
            {berkas ? berkas.name : 'Pilih berkas…'}
            <input
              hidden
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={(event) => setBerkas(event.target.files?.[0] ?? null)}
            />
          </Button>

          {kategori === 'akademik' ? (
            <TextField
              label="Semester"
              size="small"
              placeholder="mis. 2025 Spring"
              value={semester}
              onChange={(event) => setSemester(event.target.value)}
            />
          ) : (
            <Box sx={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <TextField
                label="Tanggal Pengeluaran"
                type="date"
                size="small"
                slotProps={{ inputLabel: { shrink: true } }}
                value={tanggalTerbit}
                onChange={(event) => setTanggalTerbit(event.target.value)}
                sx={{ flex: '1 1 180px' }}
              />
              <TextField
                label="Tanggal Berakhir"
                type="date"
                size="small"
                slotProps={{ inputLabel: { shrink: true } }}
                value={tanggalKadaluarsa}
                onChange={(event) => setTanggalKadaluarsa(event.target.value)}
                sx={{ flex: '1 1 180px' }}
              />
            </Box>
          )}

          <TextField
            label="Keterangan"
            size="small"
            multiline
            minRows={2}
            value={keterangan}
            onChange={(event) => setKeterangan(event.target.value)}
          />

          <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
            Berkas yang diunggah akan tercatat pada tab Arsip & Dokumen peserta.
          </Typography>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: '24px', pb: '16px' }}>
        <Button
          type="button"
          onClick={onClose}
          disabled={simpan.isPending}
          sx={{ textTransform: 'none', color: MODERN.textMuted }}
        >
          Batal
        </Button>
        <Button
          type="button"
          variant="contained"
          disableElevation
          disabled={simpan.isPending}
          onClick={() => {
            setGalat(null);
            simpan.mutate();
          }}
          sx={{ textTransform: 'none', background: MODERN.primary, '&:hover': { background: MODERN.primaryDark } }}
        >
          {simpan.isPending ? 'Mengunggah…' : 'Unggah'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
