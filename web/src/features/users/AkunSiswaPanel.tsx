import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, Skeleton, TextField, Typography } from '@mui/material';
import { useSnackbar } from '../../components/SnackbarHost';
import { pesanGalat } from '../../lib/pesanGalat';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';
import { createStudentAccount, fetchStudentOptions, type StudentOption } from '../roles/api';

/**
 * Panel "Buat akun mahasiswa".
 *
 * Akun dibuat dengan role `siswa` dan langsung ditautkan ke baris `siswa`
 * — satu-satunya cara sah membuat akun mahasiswa, sehingga role-nya benar
 *-benar terkunci (server menolak pemindahannya dengan `ROLE_SISWA_LOCKED`).
 */

/** Panel pembuatan akun mahasiswa. */
export function AkunSiswaPanel() {
  const { show } = useSnackbar();
  const client = useQueryClient();

  const [cari, setCari] = useState('');
  const [cariAktif, setCariAktif] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setCariAktif(cari.trim()), 300);
    return () => clearTimeout(timer);
  }, [cari]);

  const studentOptions = useQuery({
    queryKey: ['users', 'students', cariAktif],
    queryFn: async () => (await fetchStudentOptions(cariAktif)).data ?? [],
    enabled: cariAktif.length >= 2,
  });

  const createMutation = useMutation({
    mutationFn: (siswaId: number) => createStudentAccount(siswaId),
    onSuccess: async (response) => {
      const created = response.data;
      show(
        created.created
          ? `Akun siswa dibuat untuk ${created.name}.`
          : `Akun ${created.name} sudah ada — ditautkan.`,
      );
      await client.invalidateQueries({ queryKey: ['users'] });
      await client.invalidateQueries({ queryKey: ['users', 'students'] });
    },
    onError: (error) => show(pesanGalat(error, 'Gagal membuat akun siswa'), 'error'),
  });

  return (
    <Box
      sx={{
        p: '16px',
        borderRadius: `${MODERN_RADIUS.card}px`,
        background: MODERN.surface,
        border: `1px solid ${MODERN.border}`,
        display: 'grid',
        gap: '12px',
      }}
    >
      <Box>
        <Typography sx={{ fontSize: '0.9375rem', fontWeight: 600, color: MODERN.text }}>
          Buat akun mahasiswa
        </Typography>
        <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
          Akun dibuat dengan role <code>siswa</code> dan langsung ditautkan ke baris peserta.
        </Typography>
      </Box>

      <TextField
        size="small"
        label="Cari mahasiswa"
        placeholder="Mis. Davidson atau siswa211@…"
        value={cari}
        onChange={(event) => setCari(event.target.value)}
        slotProps={{ htmlInput: { 'aria-describedby': 'cari-mahasiswa-hint', autoComplete: 'off' } }}
      />
      <Typography id="cari-mahasiswa-hint" sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
        Ketik minimal 2 karakter. Hasil dibatasi 10 mahasiswa.
      </Typography>

      {studentOptions.isFetching ? (
        <Skeleton variant="rounded" height={64} />
      ) : studentOptions.error ? (
        <Alert severity="error">{pesanGalat(studentOptions.error, 'Gagal mencari mahasiswa')}</Alert>
      ) : cariAktif.length < 2 ? (
        <Box sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
          Mulai mengetik untuk melihat kandidat.
        </Box>
      ) : studentOptions.data?.length === 0 ? (
        <Box sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
          Tidak ada mahasiswa yang cocok dengan “{cariAktif}”.
        </Box>
      ) : (
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: '8px' }}>
          {studentOptions.data?.map((option: StudentOption) => (
            <Box
              component="li"
              key={option.id}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                p: '10px 12px',
                border: `1px solid ${MODERN.border}`,
                borderRadius: `${MODERN_RADIUS.control}px`,
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: '0.875rem', fontWeight: 700 }} noWrap>
                  {option.nama}
                </Typography>
                <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted }} noWrap>
                  {option.email}
                  {option.hasAccount ? ' · sudah punya akun' : ''}
                </Typography>
              </Box>
              <Button
                size="small"
                variant={option.hasAccount ? 'text' : 'contained'}
                onClick={() => createMutation.mutate(option.id)}
                disabled={createMutation.isPending}
                sx={{ textTransform: 'none', minHeight: 40, whiteSpace: 'nowrap' }}
              >
                {option.hasAccount ? 'Tautkan' : 'Buat akun'}
              </Button>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}
