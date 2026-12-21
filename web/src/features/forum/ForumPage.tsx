import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Button, Stack, TextField, Typography } from '@mui/material';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernEmptyState } from '../../components/modern/ModernEmptyState';
import { MODERN, MODERN_RADIUS, MODERN_SHADOW } from '../../theme/modernTokens';
import {
  buatBalasanForum,
  buatTopikForum,
  fetchDaftarTopik,
  fetchDetailTopik,
  fetchKategoriForum,
  moderasiTopikForum,
  sembunyikanPosting,
  simpanPengaturanForum,
  ubahKategoriForum,
  type ForumKategori,
  type ForumPosting,
  type ForumTopik,
} from './api';

/**
 * Forum siswa — bentuk forum umum (XenForo): indeks kategori → daftar
 * topik → halaman topik.
 *
 * Tiga layar dalam satu komponen, dipilih lewat state (bukan rute baru)
 * supaya tautan menu `/portal/forum` tidak berubah dan ACL tetap sama.
 */

/** Format waktu ringkas ala forum: "Hari ini 14.05" / "20 Des 2026". */
function waktuRingkas(nilai: string | null | undefined): string {
  if (!nilai) return '—';
  const tanggal = new Date(nilai);
  if (Number.isNaN(tanggal.getTime())) return '—';
  const hariIni = new Date();
  const samaHari =
    tanggal.getDate() === hariIni.getDate() &&
    tanggal.getMonth() === hariIni.getMonth() &&
    tanggal.getFullYear() === hariIni.getFullYear();
  if (samaHari) {
    return `Hari ini ${tanggal.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
  }
  return tanggal.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Kartu dasar forum — permukaan putih dengan garis tipis. */
function KartuForum({ children, ...rest }: { children: React.ReactNode } & Record<string, unknown>) {
  return (
    <Box
      {...rest}
      sx={{
        background: MODERN.surface,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN_RADIUS.card}px`,
        boxShadow: MODERN_SHADOW.sm,
        overflow: 'hidden',
      }}
    >
      {children}
    </Box>
  );
}

/** Judul kolom pada kepala tabel daftar topik. */
function KepalaKolom({ children, lebar }: { children: React.ReactNode; lebar?: string }) {
  return (
    <Typography
      component="span"
      sx={{
        fontSize: '0.75rem',
        fontWeight: 700,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: MODERN.textMuted,
        width: lebar,
        flexShrink: 0,
      }}
    >
      {children}
    </Typography>
  );
}

/** Langkah breadcrumb forum — langkah tanpa `onClick` adalah posisi saat ini. */
function BreadcrumbForum({ langkah }: { langkah: { label: string; onClick?: () => void }[] }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', mb: '10px' }}>
      {langkah.map((s, i) => (
        <Box key={`${s.label}-${i}`} sx={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {i > 0 && (
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 15, color: MODERN.textMuted }}>
              chevron_right
            </span>
          )}
          {s.onClick ? (
            <Box
              component="button"
              type="button"
              onClick={s.onClick}
              sx={{
                background: 'none', border: 0, p: 0, cursor: 'pointer', font: 'inherit',
                fontSize: '0.8125rem', fontWeight: 600, color: MODERN.primary,
                '&:hover': { textDecoration: 'underline' },
              }}
            >
              {s.label}
            </Box>
          ) : (
            <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
              {s.label}
            </Typography>
          )}
        </Box>
      ))}
    </Box>
  );
}

/** Angka + label ringkas untuk statistik forum. */
function StatistikForum({ angka, label }: { angka: number; label: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
      <Typography component="span" sx={{ fontSize: '1.0625rem', fontWeight: 700, color: MODERN.text }}>
        {angka}
      </Typography>
      <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
        {label}
      </Typography>
    </Box>
  );
}

/** Avatar inisial — huruf pertama nama penulis, dipakai di daftar & posting. */
function AvatarInisial({ nama, ukuran = 34 }: { nama: string; ukuran?: number }) {
  const inisial = nama.trim().slice(0, 1).toUpperCase() || '?';
  return (
    <Box
      aria-hidden="true"
      sx={{
        width: ukuran,
        height: ukuran,
        flexShrink: 0,
        borderRadius: '50%',
        background: MODERN.primaryLight,
        color: MODERN.primary,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: ukuran >= 38 ? 15 : 13,
      }}
    >
      {inisial}
    </Box>
  );
}

/** Lencana kecil — "Disematkan", "Terkunci". */
function Lencana({ children, warna }: { children: React.ReactNode; warna: string }) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        px: '8px',
        py: '2px',
        borderRadius: `${MODERN_RADIUS.chip}px`,
        background: `${warna}1A`,
        color: warna,
        fontSize: '0.75rem',
        fontWeight: 700,
        letterSpacing: '0.02em',
      }}
    >
      {children}
    </Box>
  );
}

/** Panel pengaturan forum — khusus administrator. */
function PanelPengaturanForum({
  namaAwal, deskripsiAwal, kategori, simpanPengaturan, ubahKategori,
}: {
  namaAwal: string;
  deskripsiAwal: string;
  kategori: ForumKategori[];
  simpanPengaturan: { isPending: boolean; mutate: (body: { nama: string; deskripsi?: string }) => void };
  ubahKategori: {
    isPending: boolean;
    mutate: (arg: { id: string; body: { nama?: string; deskripsi?: string | null; urutan?: number } }) => void;
  };
}) {
  const [nama, setNama] = useState(namaAwal);
  const [deskripsi, setDeskripsi] = useState(deskripsiAwal);
  // Nilai dari server bisa berubah setelah simpan; sinkronkan tanpa menimpa
  // ketikan pengguna ketika data belum bergerak.
  useEffect(() => setNama(namaAwal), [namaAwal]);
  useEffect(() => setDeskripsi(deskripsiAwal), [deskripsiAwal]);

  return (
    <KartuForum sx={{ mb: '16px' }} data-testid="forum-pengaturan">
      <Stack spacing={2} sx={{ p: '16px' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Box
            aria-hidden="true"
            sx={{
              width: 34, height: 34, flexShrink: 0, borderRadius: `${MODERN_RADIUS.control}px`,
              background: MODERN.primaryLight, color: MODERN.primary,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <span className="material-icons" style={{ fontSize: 19 }}>settings</span>
          </Box>
          <Box>
            <Typography component="p" sx={{ fontSize: '1rem', fontWeight: 700, color: MODERN.text }}>
              Pengaturan forum
            </Typography>
            <Typography component="p" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
              Nama, deskripsi, dan kategori yang tampil di halaman forum.
            </Typography>
          </Box>
        </Box>

        {/* Identitas forum — kiri; daftar kategori — kanan. */}
        <Box sx={{ display: 'grid', gap: '20px', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' } }}>
          <Stack spacing={2}>
            <Typography component="p" sx={{ fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: MODERN.textMuted }}>
              Identitas forum
            </Typography>
            <TextField
              label="Nama forum"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              required
              fullWidth
              slotProps={{ htmlInput: { maxLength: 120 } }}
              sx={{ '& .MuiInputLabel-root, & .MuiOutlinedInput-notchedOutline legend': { fontSize: '0.9375rem' } }}
            />
            <TextField
              label="Deskripsi forum"
              value={deskripsi}
              onChange={(e) => setDeskripsi(e.target.value)}
              fullWidth
              multiline
              minRows={3}
              slotProps={{ htmlInput: { maxLength: 2000 } }}
              sx={{ '& .MuiInputLabel-root, & .MuiOutlinedInput-notchedOutline legend': { fontSize: '0.9375rem' } }}
            />
            <Box>
              <Button
                variant="contained"
                disabled={simpanPengaturan.isPending || !nama.trim()}
                onClick={() => simpanPengaturan.mutate({ nama: nama.trim(), deskripsi: deskripsi.trim() })}
              >
                Simpan pengaturan
              </Button>
            </Box>
          </Stack>

          <Stack spacing={1.5}>
            <Typography component="p" sx={{ fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: MODERN.textMuted }}>
              Kategori ({kategori.length})
            </Typography>
            {kategori.map((k) => (
              <BarisKategori key={k.id} kategori={k} ubahKategori={ubahKategori} />
            ))}
          </Stack>
        </Box>
      </Stack>
    </KartuForum>
  );
}

/** Satu baris kategori yang dapat diubah administrator (nama + urutan). */
function BarisKategori({
  kategori, ubahKategori,
}: {
  kategori: ForumKategori;
  ubahKategori: {
    isPending: boolean;
    mutate: (arg: { id: string; body: { nama?: string; deskripsi?: string | null; urutan?: number } }) => void;
  };
}) {
  const [nama, setNama] = useState(kategori.nama);
  const [urutan, setUrutan] = useState(String(kategori.urutan ?? 0));
  useEffect(() => setNama(kategori.nama), [kategori.nama]);
  useEffect(() => setUrutan(String(kategori.urutan ?? 0)), [kategori.urutan]);

  const kotor = nama.trim() !== kategori.nama || Number(urutan) !== (kategori.urutan ?? 0);
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
      <TextField
        label={`Nama kategori (${kategori.slug})`}
        value={nama}
        onChange={(e) => setNama(e.target.value)}
        size="small"
        fullWidth
        slotProps={{ htmlInput: { maxLength: 120 } }}
        sx={{ '& .MuiInputLabel-root, & .MuiOutlinedInput-notchedOutline legend': { fontSize: '0.9375rem' } }}
      />
      <TextField
        label="Urutan"
        value={urutan}
        onChange={(e) => setUrutan(e.target.value.replace(/[^0-9]/g, ''))}
        size="small"
        sx={{ width: { xs: '100%', sm: 110 }, '& .MuiInputLabel-root, & .MuiOutlinedInput-notchedOutline legend': { fontSize: '0.9375rem' } }}
        slotProps={{ htmlInput: { inputMode: 'numeric' } }}
      />
      <Button
        size="small"
        variant="outlined"
        disabled={ubahKategori.isPending || !kotor || !nama.trim()}
        onClick={() =>
          ubahKategori.mutate({
            id: kategori.id,
            body: { nama: nama.trim(), urutan: Number(urutan || 0) },
          })
        }
      >
        Simpan
      </Button>
    </Stack>
  );
}

/**
 * Forum siswa.
 *
 * @param admin Apakah pengguna administrator (boleh moderasi, tidak menulis).
 */
export function ForumPage({ admin }: { admin: boolean }) {
  const client = useQueryClient();
  /** Kategori yang sedang dibuka; `undefined` = indeks kategori. */
  const [slug, setSlug] = useState<string>();
  /** Topik yang sedang dibuka; `undefined` = daftar topik. */
  const [topikId, setTopikId] = useState<string>();
  const [halaman, setHalaman] = useState(1);
  const [judul, setJudul] = useState('');
  const [isi, setIsi] = useState('');
  const [galat, setGalat] = useState<string>();
  /** Kata kunci pencarian judul topik. */
  const [cari, setCari] = useState('');

  const kategori = useQuery({
    queryKey: ['forum', 'kategori'],
    queryFn: fetchKategoriForum,
    enabled: !slug && !topikId,
  });
  const daftar = useQuery({
    queryKey: ['forum', 'topik', slug, halaman, cari],
    queryFn: () => fetchDaftarTopik(slug ?? '', halaman, cari),
    enabled: Boolean(slug) && !topikId,
  });
  const detail = useQuery({
    queryKey: ['forum', 'detail', topikId, halaman],
    queryFn: () => fetchDetailTopik(topikId ?? '', halaman),
    enabled: Boolean(topikId),
  });

  const segarkan = () => client.invalidateQueries({ queryKey: ['forum'] });

  const kirim = useMutation({
    mutationFn: () => {
      if (topikId) return buatBalasanForum(topikId, isi);
      // Kategori topik baru = kategori yang sedang dibuka (server memvalidasi ulang).
      const kategoriId = daftar.data?.data.kategori?.id;
      if (!kategoriId) throw new Error('Kategori tidak diketahui');
      return buatTopikForum({ judul, isi, kategoriId });
    },
    onSuccess: async () => {
      setJudul('');
      setIsi('');
      setGalat(undefined);
      await segarkan();
    },
    onError: (error: Error) => setGalat(error.message),
  });

  const moderasi = useMutation({
    mutationFn: (id: string) => sembunyikanPosting(id),
    onSuccess: async (_hasil, id) => {
      setGalat(undefined);
      // Topik yang disembunyikan tidak bisa dibuka lagi — kembali ke daftar.
      if (id === topikId) {
        setTopikId(undefined);
        setHalaman(1);
      }
      await segarkan();
    },
    onError: (error: Error) => setGalat(error.message),
  });

  /** Moderasi topik: sematkan / kunci / ubah judul (administrator). */
  const moderasiTopik = useMutation({
    mutationFn: ({ id, body }: { id: string; body: { dipin?: boolean; dikunci?: boolean; judul?: string } }) =>
      moderasiTopikForum(id, body),
    onSuccess: async () => {
      setGalat(undefined);
      await segarkan();
    },
    onError: (error: Error) => setGalat(error.message),
  });

  /** Simpan pengaturan forum (nama & deskripsi). */
  const simpanPengaturan = useMutation({
    mutationFn: (body: { nama: string; deskripsi?: string }) => simpanPengaturanForum(body),
    onSuccess: async () => {
      setGalat(undefined);
      await segarkan();
    },
    onError: (error: Error) => setGalat(error.message),
  });

  /** Ubah kategori forum (nama / deskripsi / urutan). */
  const ubahKategori = useMutation({
    mutationFn: ({ id, body }: { id: string; body: { nama?: string; deskripsi?: string | null; urutan?: number } }) =>
      ubahKategoriForum(id, body),
    onSuccess: async () => {
      setGalat(undefined);
      await segarkan();
    },
    onError: (error: Error) => setGalat(error.message),
  });

  const kembaliKeIndeks = () => {
    setSlug(undefined);
    setTopikId(undefined);
    setHalaman(1);
    setGalat(undefined);
  };
  const bukaKategori = (nilai: string) => {
    setSlug(nilai);
    setTopikId(undefined);
    setHalaman(1);
    setCari('');
    setGalat(undefined);
  };
  const bukaTopik = (id: string) => {
    setTopikId(id);
    setHalaman(1);
    setIsi('');
    setGalat(undefined);
  };

  const kirimForm = (event: FormEvent) => {
    event.preventDefault();
    if (kirim.isPending) return;
    kirim.mutate();
  };

  const tombolModerasi = (posting: ForumPosting, label: string) =>
    admin ? (
      <Button
        size="small"
        color="error"
        disabled={moderasi.isPending}
        onClick={() => {
          if (window.confirm(`Sembunyikan ${label} ini?`)) moderasi.mutate(posting.id);
        }}
      >
        Sembunyikan {label}
      </Button>
    ) : null;

  /** Indeks forum — daftar kategori. */
  const renderIndeks = () => {
    const items = kategori.data?.data.items ?? [];
    const pengaturan = kategori.data?.data.pengaturan;
    return (
      <>
        <ModernPageHeader
          title={pengaturan?.nama ?? 'Forum Siswa'}
          eyebrow="Komunitas"
          subtitle={pengaturan?.deskripsi ?? 'Diskusi lintas provinsi antar mahasiswa PSSP.'}
        />
        {/* Panel menunggu data server agar form tidak tampil kosong lalu terisi. */}
        {admin && kategori.data && <PanelPengaturanForum
          namaAwal={pengaturan?.nama ?? ''}
          deskripsiAwal={pengaturan?.deskripsi ?? ''}
          kategori={items}
          simpanPengaturan={simpanPengaturan}
          ubahKategori={ubahKategori}
        />}
        {kategori.isPending && <Typography role="status">Memuat forum…</Typography>}
        {kategori.error && <Alert severity="error">{kategori.error.message}</Alert>}
        {!kategori.isPending && items.length === 0 && (
          <KartuForum>
            <ModernEmptyState
              title="Belum ada kategori forum"
              description="Kategori forum dibuat oleh administrator. Coba lagi nanti."
              icon="forum"
            />
          </KartuForum>
        )}
        {items.length > 0 && (
          <Box data-testid="forum-indeks" sx={{ display: 'grid', gap: '16px', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', xl: '1fr 1fr 1fr' } }}>
            {items.map((k: ForumKategori) => (
              <KartuForum
                key={k.id}
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  transition: 'box-shadow 140ms ease, transform 140ms ease',
                  '&:hover': { boxShadow: MODERN_SHADOW.md, transform: 'translateY(-1px)' },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: '12px', p: '16px' }}>
                  <Box
                    aria-hidden="true"
                    sx={{
                      width: 42, height: 42, flexShrink: 0, borderRadius: `${MODERN_RADIUS.control}px`,
                      background: MODERN.primaryLight, color: MODERN.primary,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}
                  >
                    <span className="material-icons" style={{ fontSize: 22 }}>forum</span>
                  </Box>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography
                      component="button"
                      type="button"
                      onClick={() => bukaKategori(k.slug)}
                      sx={{
                        display: 'block', background: 'none', border: 0, p: 0, cursor: 'pointer',
                        font: 'inherit', fontSize: '1rem', fontWeight: 700,
                        color: MODERN.primary, textAlign: 'left',
                        '&:hover': { textDecoration: 'underline' },
                      }}
                    >
                      {k.nama}
                    </Typography>
                    {k.deskripsi && (
                      <Typography component="p" sx={{ mt: '3px', fontSize: '0.875rem', color: MODERN.textMuted }}>
                        {k.deskripsi}
                      </Typography>
                    )}
                  </Box>
                </Box>

                <Box
                  sx={{
                    mt: 'auto',
                    px: '16px',
                    py: '12px',
                    background: MODERN.surfaceMuted,
                    borderTop: `1px solid ${MODERN.rowDivider}`,
                  }}
                >
                  <Box sx={{ display: 'flex', gap: '16px', alignItems: 'center', mb: '8px' }}>
                    <StatistikForum angka={k.jumlah_topik} label="Topik" />
                    <StatistikForum angka={k.jumlah_balasan} label="Balasan" />
                  </Box>
                  <Typography component="p" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
                    {k.terbaru
                      ? <>Terbaru: <strong>{k.terbaru.judul ?? '(tanpa judul)'}</strong> · {k.terbaru.penulis} · {waktuRingkas(k.terbaru.created_at)}</>
                      : 'Belum ada topik'}
                  </Typography>
                </Box>
              </KartuForum>
            ))}
          </Box>
        )}
      </>
    );
  };

  /** Daftar topik dalam satu kategori. */
  const renderDaftar = () => {
    const data = daftar.data?.data;
    const items = data?.items ?? [];
    const total = data?.totalHalaman ?? 1;
    return (
      <>
        <BreadcrumbForum
          langkah={[
            { label: 'Forum', onClick: kembaliKeIndeks },
            { label: data?.kategori?.nama ?? 'Topik' },
          ]}
        />
        <ModernPageHeader
          title={data?.kategori?.nama ?? 'Topik'}
          eyebrow="Forum Siswa"
          subtitle={data?.kategori?.deskripsi ?? undefined}
          actions={<Button onClick={kembaliKeIndeks}>Kembali ke kategori</Button>}
        />
        {daftar.isPending && <Typography role="status">Memuat topik…</Typography>}
        {daftar.error && <Alert severity="error">{daftar.error.message}</Alert>}
        {/* Pencarian judul topik — server menyaring dengan `contains` insensitive. */}
        <KartuForum sx={{ mb: '16px' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px', p: '12px 16px', flexWrap: 'wrap' }}>
            <Box
              aria-hidden="true"
              sx={{
                width: 34, height: 34, flexShrink: 0, borderRadius: `${MODERN_RADIUS.control}px`,
                background: MODERN.primaryLight, color: MODERN.primary,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              <span className="material-icons" style={{ fontSize: 19 }}>search</span>
            </Box>
            <Box sx={{ flex: 1, minWidth: 220 }}>
              <TextField
                label="Cari topik"
                placeholder="Kata kunci judul topik"
                value={cari}
                onChange={(e) => {
                  setCari(e.target.value);
                  setHalaman(1);
                }}
                size="small"
                fullWidth
                inputProps={{ 'aria-label': 'Cari topik' }}
                sx={{ '& .MuiInputLabel-root, & .MuiOutlinedInput-notchedOutline legend': { fontSize: '0.9375rem' } }}
              />
            </Box>
            {data && (
              <Box sx={{ display: 'flex', gap: '20px', flexShrink: 0 }}>
                <StatistikForum angka={data.total} label="Topik" />
                <StatistikForum angka={data.totalHalaman} label="Halaman" />
              </Box>
            )}
          </Box>
        </KartuForum>
        {data && items.length === 0 && (
          <KartuForum>
            <ModernEmptyState
              title={cari.trim() ? 'Tidak ada topik yang cocok' : 'Belum ada topik di kategori ini'}
              description={cari.trim() ? `Tidak ada judul yang memuat "${cari.trim()}".` : admin ? undefined : 'Jadilah yang pertama membuka diskusi.'}
              icon="forum"
            />
          </KartuForum>
        )}
        {items.length > 0 && (
          <KartuForum data-testid="forum-daftar-topik">
            <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px', px: '16px', py: '10px', background: MODERN.surfaceMuted, borderBottom: `1px solid ${MODERN.border}` }}>
              <KepalaKolom>Topik</KepalaKolom>
              <Box sx={{ display: { xs: 'none', sm: 'flex' }, gap: '20px', ml: 'auto' }}>
                <KepalaKolom>Balasan</KepalaKolom>
                <KepalaKolom>Dilihat</KepalaKolom>
                <KepalaKolom>Aktivitas</KepalaKolom>
              </Box>
            </Box>
            {items.map((t: ForumTopik) => (
              <Box
                key={t.id}
                sx={{
                  display: 'flex', alignItems: 'flex-start', gap: '14px', px: '16px', py: '13px',
                  borderBottom: `1px solid ${MODERN.rowDivider}`,
                  '&:last-of-type': { borderBottom: 0 },
                  '&:hover': { background: MODERN.hover },
                }}
              >
                <AvatarInisial nama={t.penulis} />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {t.dipin && <Lencana warna={MODERN.primary}>Disematkan</Lencana>}
                    {t.dikunci && <Lencana warna={MODERN.warning}>Terkunci</Lencana>}
                    <Typography
                      component="button"
                      type="button"
                      onClick={() => bukaTopik(t.id)}
                      sx={{
                        background: 'none', border: 0, p: 0, cursor: 'pointer', font: 'inherit',
                        fontSize: '0.9375rem', fontWeight: 600, color: MODERN.text, textAlign: 'left',
                        '&:hover': { color: MODERN.primary },
                      }}
                    >
                      {t.judul ?? '(tanpa judul)'}
                    </Typography>
                  </Box>
                  <Typography component="p" sx={{ mt: '2px', fontSize: '0.8125rem', color: MODERN.textMuted }}>
                    oleh {t.penulis} · {waktuRingkas(t.created_at)}
                  </Typography>
                  {admin && (
                    <Stack direction="row" spacing={1} sx={{ mt: '6px', flexWrap: 'wrap' }}>
                      <Button
                        size="small"
                        disabled={moderasiTopik.isPending}
                        onClick={() => moderasiTopik.mutate({ id: t.id, body: { dipin: !t.dipin } })}
                      >
                        {t.dipin ? 'Lepas semat' : 'Sematkan'}
                      </Button>
                      <Button
                        size="small"
                        disabled={moderasiTopik.isPending}
                        onClick={() => moderasiTopik.mutate({ id: t.id, body: { dikunci: !t.dikunci } })}
                      >
                        {t.dikunci ? 'Buka kunci' : 'Kunci'}
                      </Button>
                    </Stack>
                  )}
                </Box>
                <Box sx={{ display: { xs: 'none', sm: 'flex' }, gap: '20px', flexShrink: 0, textAlign: 'right' }}>
                  <Box sx={{ minWidth: 48 }}>
                    <Typography component="p" sx={{ fontSize: '0.875rem', fontWeight: 600, color: MODERN.textTable }}>
                      {t.jumlah_balasan}
                    </Typography>
                  </Box>
                  <Box sx={{ minWidth: 44 }}>
                    <Typography component="p" sx={{ fontSize: '0.875rem', color: MODERN.textMuted }}>
                      {t.views}
                    </Typography>
                  </Box>
                  <Box sx={{ minWidth: 116 }}>
                    <Typography component="p" sx={{ fontSize: '0.8125rem', color: MODERN.textTable }}>
                      {waktuRingkas(t.terakhir?.created_at ?? t.created_at)}
                    </Typography>
                    <Typography component="p" sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
                      {t.terakhir?.penulis ?? t.penulis}
                    </Typography>
                  </Box>
                </Box>
              </Box>
            ))}
          </KartuForum>
        )}
        {data && total > 1 && (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', mt: '12px' }}>
            <Button disabled={halaman <= 1} onClick={() => setHalaman(halaman - 1)}>Sebelumnya</Button>
            <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
              Halaman {halaman} dari {total}
            </Typography>
            <Button disabled={halaman >= total} onClick={() => setHalaman(halaman + 1)}>Berikutnya</Button>
          </Box>
        )}
      </>
    );
  };

  /** Halaman topik — post pertama + balasan. */
  const renderTopik = () => {
    const data = detail.data?.data;
    const total = data?.totalHalaman ?? 1;
    const balasan = data?.balasan ?? [];
    return (
      <>
        <ModernPageHeader
          title={data?.topik.judul ?? 'Topik'}
          eyebrow={data?.topik.kategori.nama ?? 'Forum Siswa'}
          subtitle={data ? `${data.topik.penulis} · ${waktuRingkas(data.topik.created_at)} · ${data.topik.views} dilihat` : undefined}
          actions={<Button onClick={() => { setTopikId(undefined); setHalaman(1); }}>Kembali ke topik</Button>}
        />
        {detail.isPending && <Typography role="status">Memuat topik…</Typography>}
        {detail.error && <Alert severity="error">{detail.error.message}</Alert>}
        {data && (
          <Stack spacing={1.5}>
            {[data.topik, ...balasan].map((p, urutan) => (
              <KartuForum key={p.id} data-testid="forum-post">
                <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px', px: '16px', py: '10px', background: MODERN.surfaceMuted, borderBottom: `1px solid ${MODERN.border}` }}>
                  <AvatarInisial nama={p.penulis} ukuran={30} />
                  <Typography component="span" sx={{ fontSize: '0.875rem', fontWeight: 700, color: MODERN.text }}>
                    {p.penulis}
                  </Typography>
                  <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
                    {waktuRingkas(p.created_at)}
                  </Typography>
                  {urutan === 0 && <Lencana warna={MODERN.primary}>Pembuka topik</Lencana>}
                  <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Typography component="span" sx={{ fontSize: '0.75rem', color: MODERN.textMuted, mr: '6px' }}>
                      #{urutan + 1 + (data.halaman - 1) * data.perHalaman}
                    </Typography>
                    {tombolModerasi(p, urutan === 0 ? 'topik' : 'balasan')}
                  </Box>
                </Box>
                <Typography
                  component="p"
                  sx={{ px: '16px', py: '14px', fontSize: '0.9375rem', lineHeight: 1.6, color: MODERN.textTable, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                >
                  {p.isi}
                </Typography>
              </KartuForum>
            ))}

            {data.total === 0 && (
              <KartuForum>
                <ModernEmptyState title="Belum ada balasan" description="Jadilah yang pertama membalas topik ini." icon="chat_bubble_outline" />
              </KartuForum>
            )}

            {total > 1 && (
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
                <Button disabled={halaman <= 1} onClick={() => setHalaman(halaman - 1)}>Sebelumnya</Button>
                <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
                  Halaman {halaman} dari {total}
                </Typography>
                <Button disabled={halaman >= total} onClick={() => setHalaman(halaman + 1)}>Berikutnya</Button>
              </Box>
            )}

            {/* Kotak balas — siswa saja; topik terkunci menutup form. */}
            {!admin && !data.topik.dikunci && (
              <KartuForum>
                <Stack component="form" spacing={2} onSubmit={kirimForm} sx={{ p: '16px' }}>
                  <Typography component="p" sx={{ fontSize: '0.9375rem', fontWeight: 700, color: MODERN.text }}>
                    Balas topik
                  </Typography>
                  <TextField
                    label="Isi balasan"
                    value={isi}
                    onChange={(e) => setIsi(e.target.value)}
                    required
                    multiline
                    minRows={4}
                    slotProps={{ htmlInput: { maxLength: 4000 } }}
                  />
                  <Box>
                    <Button type="submit" variant="contained" disabled={kirim.isPending || !isi.trim()}>
                      Kirim balasan
                    </Button>
                  </Box>
                </Stack>
              </KartuForum>
            )}
            {data.topik.dikunci && (
              <Alert severity="info">Topik ini terkunci — balasan baru tidak dapat dikirim.</Alert>
            )}
          </Stack>
        )}
      </>
    );
  };

  return (
    <ModernPage>
      {galat && <Alert severity="error" sx={{ mb: '12px' }}>{galat}</Alert>}
      {slug && !topikId && !admin && (
        <KartuForum sx={{ mb: '16px' }}>
          <Stack component="form" spacing={2} onSubmit={kirimForm} sx={{ p: '16px' }}>
            <Typography component="p" sx={{ fontSize: '0.9375rem', fontWeight: 700, color: MODERN.text }}>
              Buat topik baru
            </Typography>
            <TextField
              label="Judul topik"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              required
              slotProps={{ htmlInput: { maxLength: 160 } }}
            />
            <TextField
              label="Isi topik"
              value={isi}
              onChange={(e) => setIsi(e.target.value)}
              required
              multiline
              minRows={4}
              slotProps={{ htmlInput: { maxLength: 4000 } }}
            />
            <Box>
              <Button
                type="submit"
                variant="contained"
                disabled={kirim.isPending || !isi.trim() || !judul.trim()}
              >
                Buat topik
              </Button>
            </Box>
          </Stack>
        </KartuForum>
      )}
      {topikId ? renderTopik() : slug ? renderDaftar() : renderIndeks()}
    </ModernPage>
  );
}