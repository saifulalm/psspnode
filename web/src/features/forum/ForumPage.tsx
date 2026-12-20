import { useState, type FormEvent } from 'react';
import { Alert, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiRequest } from '../../api/client';

interface Posting {
  id: string;
  judul: string | null;
  isi: string;
  penulis: string;
  created_at: string;
}
interface Halaman { items: Posting[]; nextCursor: string | null }
interface Detail { topik: Posting; balasan: Halaman }
const root = '/api/forum/topik';

export function ForumPage({ admin }: { admin: boolean }) {
  const client = useQueryClient();
  const [id, setId] = useState<string>();
  const [cursor, setCursor] = useState<string>();
  const [judul, setJudul] = useState('');
  const [isi, setIsi] = useState('');
  const path = `${root}${id ? `/${id}` : ''}${cursor ? `?cursor=${cursor}` : ''}`;
  const query = useQuery({ queryKey: ['forum', path], queryFn: () => apiGet<Halaman | Detail>(path) });
  const data = query.data?.data;
  const detail = data && 'topik' in data ? data : undefined;
  const halaman = detail?.balasan ?? (data && 'items' in data ? data : undefined);
  const mutation = useMutation({
    mutationFn: async (hapus?: string) => {
      if (hapus) await apiRequest(`/api/forum/posting/${hapus}`, { method: 'DELETE' });
      else await apiPost(id ? `${root}/${id}/balasan` : root, id ? { isi } : { judul, isi });
    },
    onSuccess: async (_, hapus) => {
      if (hapus === id && hapus) setId(undefined);
      if (!hapus) { setJudul(''); setIsi(''); }
      setCursor(undefined);
      await client.invalidateQueries({ queryKey: ['forum'] });
    },
  });
  const buka = (topik?: string) => { setId(topik); setCursor(undefined); setIsi(''); setJudul(''); mutation.reset(); };
  const kirim = (event: FormEvent) => { event.preventDefault(); if (!mutation.isPending) mutation.mutate(undefined); };
  const posting = (p: Posting, tautan = false) => (
    <Paper key={p.id} variant="outlined" sx={{ p: 2 }}>
      {tautan ? <Button onClick={() => buka(p.id)} disabled={mutation.isPending}>{p.judul}</Button>
        : p.judul && <Typography variant="h6">{p.judul}</Typography>}
      <Typography variant="caption">{p.penulis} · {new Date(p.created_at).toLocaleString('id-ID')}</Typography>
      <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{p.isi}</Typography>
      {admin && <Button color="error" disabled={mutation.isPending} onClick={() => {
        if (window.confirm(p.judul ? 'Sembunyikan topik dan semua balasannya?' : 'Sembunyikan balasan ini?')) mutation.mutate(p.id);
      }}>Sembunyikan {p.judul ? 'topik' : 'balasan'}</Button>}
    </Paper>
  );
  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h4">Forum Siswa</Typography>
      {id && <Button onClick={() => buka()} disabled={mutation.isPending}>Kembali ke topik</Button>}
      {query.isPending && <Typography role="status">Memuat forum…</Typography>}
      {query.error && <Alert severity="error">{query.error.message}</Alert>}
      {mutation.error && <Alert severity="error">{mutation.error.message}</Alert>}
      {detail && posting(detail.topik)}
      {halaman?.items.map((p) => posting(p, !id))}
      {halaman?.items.length === 0 && <Typography>{id ? 'Belum ada balasan.' : 'Belum ada topik.'}</Typography>}
      {halaman?.nextCursor && <Button onClick={() => setCursor(halaman.nextCursor ?? undefined)}>Halaman berikutnya</Button>}
      {cursor && <Button onClick={() => setCursor(undefined)}>Halaman pertama</Button>}
      {!admin && (!id || detail) && <Stack component="form" onSubmit={kirim} spacing={2}>
        {!id && <TextField label="Judul topik" value={judul} onChange={(e) => setJudul(e.target.value)} required slotProps={{ htmlInput: { maxLength: 160 } }} />}
        <TextField label={id ? 'Isi balasan' : 'Isi topik'} value={isi} onChange={(e) => setIsi(e.target.value)} required multiline minRows={3} slotProps={{ htmlInput: { maxLength: 4000 } }} />
        <Button type="submit" variant="contained" disabled={mutation.isPending || !isi.trim() || (!id && !judul.trim())}>{id ? 'Kirim balasan' : 'Buat topik'}</Button>
      </Stack>}
    </Stack>
  );
}
