import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { useAuth } from '../../auth/AuthContext';
import { ApiError } from '../../api/client';

export function LoginSiswaPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [sibuk, setSibuk] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sibuk) return;
    const data = new FormData(event.currentTarget);
    setError('');
    setSibuk(true);
    try {
      await login(String(data.get('email')).trim(), String(data.get('password')), { mode: 'siswa' });
      navigate('/portal', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Tidak dapat menghubungi server. Coba lagi.');
    } finally {
      setSibuk(false);
    }
  }

  return (
    <Box component="main" sx={{ maxWidth: 440, mx: 'auto', p: 2, mt: 6 }}>
      <Paper sx={{ p: 3 }}>
        <Stack component="form" spacing={2} onSubmit={submit}>
          <Typography component="h1" variant="h5">Login Siswa</Typography>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField name="email" label="Email" type="email" autoComplete="username" required />
          <TextField name="password" label="Kata Sandi" type="password" autoComplete="current-password" required />
          <Button type="submit" variant="contained" disabled={sibuk}>Masuk</Button>
          <Link to="/login">Login petugas</Link>
        </Stack>
      </Paper>
    </Box>
  );
}
