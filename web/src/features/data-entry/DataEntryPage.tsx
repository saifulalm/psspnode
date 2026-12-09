import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  CircularProgress,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import PersonAddAlt1OutlinedIcon from '@mui/icons-material/PersonAddAlt1Outlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ArrowBackOutlinedIcon from '@mui/icons-material/ArrowBackOutlined';
import { apiGet, apiPost, ApiError } from '../../api/client';
import { PETA, PETA_DISPLAY_FONT, PETA_RADIUS, PETA_SHADOW } from '../../theme/petaTenang';

/**
 * Halaman Data Entry — entri satu peserta sekaligus data beasiswanya.
 *
 * Satu formulir dua bagian: identitas peserta (wajib) dan data akademik
 * (opsional). Bila bagian akademik diisi, baris beasiswa dibuat setelah
 * siswa tersimpan, sehingga peserta langsung muncul di Sebaran per provinsi,
 * Profil Universitas, dan Katalog Jurusan.
 */

interface WilayahOptions {
  provinsi: string[];
  kabkota: string[];
}

interface KampusOpsi {
  id: number;
  nama_universitas: string;
  jurusan: { id: number; jurusan: string }[];
}

interface FormNilai {
  nama: string;
  email: string;
  nik: string;
  jkelamin: '' | 'Pria' | 'Wanita';
  tanggallahir: string;
  notelp: string;
  provinsi: string;
  kabkota: string;
  alamat: string;
  universitas: string;
  jurusan: string;
  jenjang: string;
  status_siswa: 'Aktif' | 'Wisuda' | 'Tidak Aktif';
  ipk: string;
  tahun_dimulai: string;
}

const NILAI_AWAL: FormNilai = {
  nama: '',
  email: '',
  nik: '',
  jkelamin: '',
  tanggallahir: '',
  notelp: '',
  provinsi: '',
  kabkota: '',
  alamat: '',
  universitas: '',
  jurusan: '',
  jenjang: 'S1',
  status_siswa: 'Aktif',
  ipk: '',
  tahun_dimulai: '',
};

const JENJANG = ['S1', 'S2', 'S3', 'D3', 'D4'];

type GalatBidang = Partial<Record<keyof FormNilai, string>>;

const GAYA_FIELD = {
  '& .MuiOutlinedInput-root': {
    borderRadius: `${PETA_RADIUS.control}px`,
    bgcolor: PETA.surface,
    fontSize: 14,
    '& fieldset': { borderColor: PETA.border },
    '&:hover fieldset': { borderColor: PETA.borderStrong },
    '&.Mui-focused fieldset': { borderColor: PETA.accent, borderWidth: 1.5 },
  },
  '& .MuiInputLabel-root': { fontSize: 14, color: PETA.muted },
  '& .MuiInputLabel-root.Mui-focused': { color: PETA.accentDark },
  '& .MuiFormHelperText-root': { fontSize: 12, ml: 0.5 },
} as const;

/** Validasi klien — pesan singkat, nilai yang sudah diketik tidak dihapus. */
function validasi(nilai: FormNilai): GalatBidang {
  const galat: GalatBidang = {};
  if (nilai.nama.trim().length < 3) galat.nama = 'Nama minimal 3 karakter.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nilai.email.trim())) {
    galat.email = 'Format email belum benar.';
  }
  if (!nilai.provinsi.trim()) galat.provinsi = 'Provinsi wajib dipilih.';
  if (nilai.nik && !/^\d{8,20}$/.test(nilai.nik.trim())) {
    galat.nik = 'NIK hanya angka (8–20 digit).';
  }
  if (nilai.ipk) {
    const ipk = Number(nilai.ipk);
    if (!Number.isFinite(ipk) || ipk < 0 || ipk > 4) galat.ipk = 'IPK harus 0–4.';
  }
  return galat;
}

interface HasilSimpan {
  siswaId: number;
  beasiswa: boolean;
}

export function DataEntryPage() {
  const queryClient = useQueryClient();
  const [nilai, setNilai] = useState<FormNilai>(NILAI_AWAL);
  const [galat, setGalat] = useState<GalatBidang>({});
  const [galatServer, setGalatServer] = useState<string | null>(null);
  const [hasil, setHasil] = useState<HasilSimpan | null>(null);
  const [siswaTersimpan, setSiswaTersimpan] = useState<number | null>(null);

  const wilayahQuery = useQuery({
    queryKey: ['siswa-options'],
    queryFn: async () => (await apiGet<WilayahOptions>('/api/siswa/options')).data,
  });

  const kampusQuery = useQuery({
    queryKey: ['data-entry-kampus'],
    queryFn: async () =>
      (
        await apiGet<KampusOpsi[]>(
          '/api/universitas?limit=200&orderby=nama_universitas&ordertype=asc',
        )
      ).data,
  });

  const provinsiOpsi = wilayahQuery.data?.provinsi ?? [];
  const kabkotaOpsi = useMemo(() => {
    const semua = wilayahQuery.data?.kabkota ?? [];
    if (!nilai.provinsi) return semua;
    const cocok = semua.filter((kota) =>
      kota.toLowerCase().includes(nilai.provinsi.split(' ').slice(-1)[0].toLowerCase()),
    );
    return cocok.length > 0 ? cocok : semua;
  }, [wilayahQuery.data, nilai.provinsi]);

  const kampusOpsi = kampusQuery.data ?? [];
  const jurusanOpsi = useMemo(() => {
    const kampus = kampusOpsi.find((item) => item.nama_universitas === nilai.universitas);
    if (kampus) return kampus.jurusan.map((item) => item.jurusan);
    return [...new Set(kampusOpsi.flatMap((item) => item.jurusan.map((j) => j.jurusan)))];
  }, [kampusOpsi, nilai.universitas]);

  const akademikDiisi = Boolean(
    nilai.universitas || nilai.jurusan || nilai.ipk || nilai.tahun_dimulai,
  );

  const ubah = (bidang: keyof FormNilai, isi: string) => {
    setNilai((lama) => ({ ...lama, [bidang]: isi }));
    setGalat((lama) => ({ ...lama, [bidang]: undefined }));
    setGalatServer(null);
  };

  const simpan = useMutation({
    mutationFn: async (): Promise<HasilSimpan> => {
      const payload = {
        nama: nilai.nama.trim(),
        email: nilai.email.trim(),
        nik: nilai.nik.trim() || undefined,
        jkelamin: nilai.jkelamin || undefined,
        tanggallahir: nilai.tanggallahir || undefined,
        notelp: nilai.notelp.trim() || undefined,
        provinsi: nilai.provinsi.trim(),
        kabkota: nilai.kabkota.trim() || undefined,
        alamat: nilai.alamat.trim() || undefined,
      };

      const dibuat = await apiPost<{ id: number }>('/api/siswa', payload);
      const siswaId = dibuat.data.id;
      setSiswaTersimpan(siswaId);

      if (!akademikDiisi) return { siswaId, beasiswa: false };

      await apiPost('/api/beasiswa', {
        siswa_id: siswaId,
        nama_siswa: payload.nama,
        nik: payload.nik,
        jenis_kelamin: payload.jkelamin,
        provinsi: payload.provinsi,
        universitas: nilai.universitas || undefined,
        jurusan: nilai.jurusan || undefined,
        jenjang_pendidikan: nilai.jenjang,
        status_siswa: nilai.status_siswa,
        status_beasiswa: 'Aktif',
        ipk: nilai.ipk ? Number(nilai.ipk) : undefined,
        tahun_dimulai_beasiswa: nilai.tahun_dimulai || undefined,
      });

      return { siswaId, beasiswa: true };
    },
    onSuccess: async (data) => {
      setHasil(data);
      setSiswaTersimpan(null);
      setNilai(NILAI_AWAL);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['siswa'] }),
        queryClient.invalidateQueries({ queryKey: ['akademik-sebaran'] }),
        queryClient.invalidateQueries({ queryKey: ['beasiswa'] }),
      ]);
    },
    onError: (error) => {
      setGalatServer(
        error instanceof ApiError || error instanceof Error
          ? error.message
          : 'Data gagal disimpan. Coba lagi.',
      );
    },
  });

  // Musimkan pesan sukses setelah beberapa detik agar formulir siap dipakai lagi.
  useEffect(() => {
    if (!hasil) return;
    const timer = window.setTimeout(() => setHasil(null), 12000);
    return () => window.clearTimeout(timer);
  }, [hasil]);

  const kirim = (event: FormEvent) => {
    event.preventDefault();
    const temuan = validasi(nilai);
    setGalat(temuan);
    if (Object.keys(temuan).length > 0) {
      const pertama = Object.keys(temuan)[0];
      document.getElementById(`field-${pertama}`)?.focus();
      return;
    }
    simpan.mutate();
  };

  const reset = () => {
    setNilai(NILAI_AWAL);
    setGalat({});
    setGalatServer(null);
  };

  return (
    <Box sx={{ maxWidth: 1040, mx: 'auto', px: { xs: 2, md: 3 }, py: { xs: 3, md: 4 } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <Button
          component={Link}
          to="/siswa"
          startIcon={<ArrowBackOutlinedIcon sx={{ fontSize: 18 }} />}
          sx={{
            textTransform: 'none',
            fontSize: 13,
            fontWeight: 600,
            color: PETA.muted,
            minHeight: 44,
            px: 1,
            '&:hover': { color: PETA.accentDark, bgcolor: PETA.accentSoft },
          }}
        >
          Data siswa
        </Button>
      </Box>

      <Typography
        sx={{
          fontSize: 11,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: PETA.accent,
          fontWeight: 700,
        }}
      >
        Data entry
      </Typography>
      <Typography
        component="h1"
        sx={{
          fontFamily: PETA_DISPLAY_FONT,
          fontSize: { xs: 26, md: 34 },
          fontWeight: 600,
          letterSpacing: '-0.025em',
          color: PETA.text,
          lineHeight: 1.15,
          mt: 0.5,
        }}
      >
        Catat satu peserta, langsung terlihat di peta sebaran.
      </Typography>
      <Typography sx={{ fontSize: 14, color: PETA.muted, mt: 1, maxWidth: '62ch', lineHeight: 1.6 }}>
        Isi identitas peserta, lalu lengkapi kampus dan jurusan bila sudah ada. Bagian akademik
        bersifat opsional — datanya dapat dilengkapi kemudian lewat Profil Beasiswa.
      </Typography>

      {hasil ? (
        <Box
          role="status"
          sx={{
            mt: 3,
            p: 2.5,
            display: 'flex',
            gap: 1.5,
            alignItems: 'flex-start',
            bgcolor: PETA.accentSoft,
            border: `1px solid ${PETA.accent}`,
            borderRadius: `${PETA_RADIUS.card}px`,
          }}
        >
          <CheckCircleOutlineIcon sx={{ color: PETA.accentDark, mt: 0.2 }} />
          <Box>
            <Typography sx={{ fontSize: 15, fontWeight: 600, color: PETA.text }}>
              Peserta #{hasil.siswaId} tersimpan
              {hasil.beasiswa ? ' beserta data beasiswanya.' : '. Data akademik belum diisi.'}
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
              <Button
                component={Link}
                to="/sebaran"
                size="small"
                sx={{ textTransform: 'none', fontSize: 13, fontWeight: 600, minHeight: 44 }}
              >
                Lihat di peta sebaran
              </Button>
              <Button
                component={Link}
                to="/siswa"
                size="small"
                sx={{ textTransform: 'none', fontSize: 13, fontWeight: 600, minHeight: 44 }}
              >
                Buka daftar siswa
              </Button>
            </Box>
          </Box>
        </Box>
      ) : null}

      <Box
        component="form"
        noValidate
        onSubmit={kirim}
        sx={{
          mt: 3,
          display: 'grid',
          gap: 3,
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 320px' },
          alignItems: 'start',
        }}
      >
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Bagian judul="Identitas peserta" nomor="01" catatan="Wajib diisi.">
            <Box
              sx={{
                display: 'grid',
                gap: 2,
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
              }}
            >
              <TextField
                id="field-nama"
                label="Nama lengkap"
                value={nilai.nama}
                onChange={(e) => ubah('nama', e.target.value)}
                error={Boolean(galat.nama)}
                helperText={galat.nama ?? 'Sesuai dokumen resmi peserta.'}
                required
                sx={{ ...GAYA_FIELD, gridColumn: { sm: 'span 2' } }}
              />
              <TextField
                id="field-email"
                label="Email"
                type="email"
                value={nilai.email}
                onChange={(e) => ubah('email', e.target.value)}
                error={Boolean(galat.email)}
                helperText={galat.email ?? 'Dipakai untuk masuk akun peserta.'}
                required
                sx={GAYA_FIELD}
              />
              <TextField
                id="field-notelp"
                label="No. telepon"
                value={nilai.notelp}
                onChange={(e) => ubah('notelp', e.target.value)}
                helperText="Opsional"
                sx={GAYA_FIELD}
              />
              <TextField
                id="field-nik"
                label="NIK"
                value={nilai.nik}
                onChange={(e) => ubah('nik', e.target.value)}
                error={Boolean(galat.nik)}
                helperText={galat.nik ?? 'Opsional, 8–20 digit.'}
                slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                sx={GAYA_FIELD}
              />
              <TextField
                id="field-tanggallahir"
                label="Tanggal lahir"
                type="date"
                value={nilai.tanggallahir}
                onChange={(e) => ubah('tanggallahir', e.target.value)}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={GAYA_FIELD}
              />
              <TextField
                id="field-jkelamin"
                select
                label="Jenis kelamin"
                value={nilai.jkelamin}
                onChange={(e) => ubah('jkelamin', e.target.value)}
                sx={GAYA_FIELD}
              >
                <MenuItem value="">Belum diisi</MenuItem>
                <MenuItem value="Pria">Pria</MenuItem>
                <MenuItem value="Wanita">Wanita</MenuItem>
              </TextField>
              <Autocomplete
                freeSolo
                options={provinsiOpsi}
                value={nilai.provinsi}
                onChange={(_, baru) => ubah('provinsi', baru ?? '')}
                onInputChange={(_, baru) => ubah('provinsi', baru)}
                loading={wilayahQuery.isLoading}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    id="field-provinsi"
                    label="Provinsi asal"
                    required
                    error={Boolean(galat.provinsi)}
                    helperText={galat.provinsi ?? 'Menentukan warna provinsi di peta.'}
                    sx={GAYA_FIELD}
                  />
                )}
              />
              <Autocomplete
                freeSolo
                options={kabkotaOpsi}
                value={nilai.kabkota}
                onChange={(_, baru) => ubah('kabkota', baru ?? '')}
                onInputChange={(_, baru) => ubah('kabkota', baru)}
                renderInput={(params) => (
                  <TextField {...params} id="field-kabkota" label="Kabupaten / kota" sx={GAYA_FIELD} />
                )}
              />
              <TextField
                id="field-alamat"
                label="Alamat"
                multiline
                minRows={2}
                value={nilai.alamat}
                onChange={(e) => ubah('alamat', e.target.value)}
                sx={{ ...GAYA_FIELD, gridColumn: { sm: 'span 2' } }}
              />
            </Box>
          </Bagian>

          <Bagian
            judul="Data akademik"
            nomor="02"
            catatan="Opsional — isi bila peserta sudah punya kampus tujuan."
          >
            <Box
              sx={{
                display: 'grid',
                gap: 2,
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
              }}
            >
              <Autocomplete
                options={kampusOpsi.map((item) => item.nama_universitas)}
                value={nilai.universitas}
                onChange={(_, baru) => {
                  ubah('universitas', baru ?? '');
                  ubah('jurusan', '');
                }}
                onInputChange={(_, baru) => ubah('universitas', baru)}
                loading={kampusQuery.isLoading}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    id="field-universitas"
                    label="Universitas"
                    helperText="Pilih dari katalog atau ketik nama baru."
                    sx={{ ...GAYA_FIELD, gridColumn: { sm: 'span 2' } }}
                  />
                )}
              />
              <Autocomplete
                freeSolo
                options={jurusanOpsi}
                value={nilai.jurusan}
                onChange={(_, baru) => ubah('jurusan', baru ?? '')}
                onInputChange={(_, baru) => ubah('jurusan', baru)}
                renderInput={(params) => (
                  <TextField {...params} id="field-jurusan" label="Jurusan" sx={GAYA_FIELD} />
                )}
              />
              <TextField
                id="field-jenjang"
                select
                label="Jenjang"
                value={nilai.jenjang}
                onChange={(e) => ubah('jenjang', e.target.value)}
                sx={GAYA_FIELD}
              >
                {JENJANG.map((item) => (
                  <MenuItem key={item} value={item}>
                    {item}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                id="field-status_siswa"
                select
                label="Status siswa"
                value={nilai.status_siswa}
                onChange={(e) => ubah('status_siswa', e.target.value)}
                helperText="Hanya status Aktif yang dihitung di peta sebaran."
                sx={GAYA_FIELD}
              >
                {['Aktif', 'Wisuda', 'Tidak Aktif'].map((item) => (
                  <MenuItem key={item} value={item}>
                    {item}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                id="field-ipk"
                label="IPK"
                value={nilai.ipk}
                onChange={(e) => ubah('ipk', e.target.value)}
                error={Boolean(galat.ipk)}
                helperText={galat.ipk ?? 'Skala 0–4, opsional.'}
                slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                sx={GAYA_FIELD}
              />
              <TextField
                id="field-tahun_dimulai"
                label="Tahun mulai beasiswa"
                value={nilai.tahun_dimulai}
                onChange={(e) => ubah('tahun_dimulai', e.target.value)}
                helperText="Contoh: 2024"
                slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                sx={GAYA_FIELD}
              />
            </Box>
          </Bagian>
        </Box>

        <Box
          sx={{
            position: { lg: 'sticky' },
            top: { lg: 88 },
            p: 2.5,
            bgcolor: PETA.surface,
            border: `1px solid ${PETA.border}`,
            borderRadius: `${PETA_RADIUS.card}px`,
            boxShadow: PETA_SHADOW.sm,
          }}
        >
          <Typography sx={{ fontSize: 13, fontWeight: 600, color: PETA.text }}>
            Ringkasan sebelum simpan
          </Typography>
          <Box component="dl" sx={{ m: 0, mt: 1.5, display: 'grid', gap: 1 }}>
            <Ringkas label="Nama" nilai={nilai.nama || '—'} />
            <Ringkas label="Email" nilai={nilai.email || '—'} />
            <Ringkas label="Provinsi" nilai={nilai.provinsi || '—'} />
            <Ringkas label="Kampus" nilai={nilai.universitas || 'Belum diisi'} />
            <Ringkas label="Jurusan" nilai={nilai.jurusan || 'Belum diisi'} />
            <Ringkas
              label="Beasiswa"
              nilai={akademikDiisi ? `Dibuat · ${nilai.status_siswa}` : 'Tidak dibuat'}
            />
          </Box>

          {galatServer ? (
            <Alert
              severity="error"
              onClose={() => setGalatServer(null)}
              sx={{ mt: 2, fontSize: 13, borderRadius: `${PETA_RADIUS.control}px` }}
            >
              {galatServer}
              {siswaTersimpan ? ` Peserta #${siswaTersimpan} sudah tersimpan; perbaiki data akademik lalu simpan ulang.` : ''}
            </Alert>
          ) : null}

          <Button
            type="submit"
            fullWidth
            variant="contained"
            disabled={simpan.isPending}
            startIcon={
              simpan.isPending ? (
                <CircularProgress size={16} sx={{ color: 'inherit' }} />
              ) : (
                <PersonAddAlt1OutlinedIcon sx={{ fontSize: 18 }} />
              )
            }
            sx={{
              mt: 2,
              minHeight: 46,
              textTransform: 'none',
              fontSize: 14,
              fontWeight: 600,
              bgcolor: PETA.accent,
              borderRadius: `${PETA_RADIUS.control}px`,
              '&:hover': { bgcolor: PETA.accentDark },
            }}
          >
            {simpan.isPending ? 'Menyimpan…' : 'Simpan peserta'}
          </Button>
          <Button
            fullWidth
            onClick={reset}
            disabled={simpan.isPending}
            sx={{
              mt: 1,
              minHeight: 44,
              textTransform: 'none',
              fontSize: 13,
              fontWeight: 600,
              color: PETA.muted,
              borderRadius: `${PETA_RADIUS.control}px`,
              '&:hover': { bgcolor: PETA.surfaceMuted, color: PETA.text },
            }}
          >
            Kosongkan formulir
          </Button>
          <Typography sx={{ fontSize: 12, color: PETA.faint, mt: 1.5, lineHeight: 1.5 }}>
            Peta sebaran hanya menghitung siswa berstatus Aktif yang punya baris beasiswa.
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}

function Bagian({
  nomor,
  judul,
  catatan,
  children,
}: {
  nomor: string;
  judul: string;
  catatan: string;
  children: ReactNode;
}) {
  return (
    <Box
      component="section"
      sx={{
        p: { xs: 2, md: 2.5 },
        bgcolor: PETA.surface,
        border: `1px solid ${PETA.border}`,
        borderRadius: `${PETA_RADIUS.card}px`,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mb: 2 }}>
        <Typography
          sx={{
            fontFamily: PETA_DISPLAY_FONT,
            fontSize: 12,
            fontWeight: 700,
            color: PETA.accent,
            letterSpacing: '0.08em',
          }}
        >
          {nomor}
        </Typography>
        <Box>
          <Typography component="h2" sx={{ fontSize: 16, fontWeight: 600, color: PETA.text }}>
            {judul}
          </Typography>
          <Typography sx={{ fontSize: 12.5, color: PETA.muted }}>{catatan}</Typography>
        </Box>
      </Box>
      {children}
    </Box>
  );
}

function Ringkas({ label, nilai }: { label: string; nilai: string }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
      <Typography component="dt" sx={{ fontSize: 12.5, color: PETA.muted }}>
        {label}
      </Typography>
      <Typography
        component="dd"
        sx={{
          m: 0,
          fontSize: 12.5,
          fontWeight: 600,
          color: PETA.text,
          textAlign: 'right',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          maxWidth: 190,
        }}
      >
        {nilai}
      </Typography>
    </Box>
  );
}

export default DataEntryPage;
