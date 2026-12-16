import { Alert, Box, Chip, Drawer, IconButton, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '../../api/client';
import { ProfilFoto } from './ProfilFoto';
import { ModernInfoRow } from '../../components/modern/ModernInfoRow';
import { ModernStatCard } from '../../components/modern/ModernStatCard';
import { ModernStatusChip } from '../../components/modern/ModernStatusChip';
import { ModernEmptyState } from '../../components/modern/ModernEmptyState';
import {
  MODERN,
  MODERN_ANIM,
  MODERN_GRADIENT,
  MODERN_MOTION,
  MODERN_SHADOW,
} from '../../theme/modernTokens';
import { LEGACY_SIZE } from '../../theme/legacyTokens';

/**
 * Drawer profil Beasiswa — redesign R13 (multi-jenjang).
 *
 * INI jawaban atas permintaan "mahasiswa sudah ada jenjang S2, maka S1
 * juga harus terbaca detail".
 *
 * Data diambil dari `GET /api/siswa/:id/beasiswa` — endpoint yang
 * mengembalikan SEMUA baris `beasiswa` milik seorang peserta sekaligus.
 * (Endpoint lama `GET /api/beasiswa/:id` hanya mengambil satu baris, jadi
 * baris S1-nya tak pernah terlihat.)
 *
 * Tata letak:
 * - HEADER KARTU: foto profil (R15, fallback avatar inisial), nama,
 *   chip status, lokasi,
 * - section IDENTITAS: ditampilkan SEKALI (data peserta, bukan per jenjang),
 * - SATU KARTU PER JENJANG: tiap baris `beasiswa` (S1, S2, …) punya
 *   jenismya sendiri dengan section Pendidikan, Beasiswa, Keuangan, dan
 *   Administrasi.
 *
 * Bila endpoint gagal, pesan galat tampil DI DALAM drawer — halaman
 * utama tidak boleh ikut crash.
 */

/** Bentuk satu baris beasiswa (dipakai untuk tiap jenjang). */
export interface BeasiswaBaris {
  id: number;
  nama_siswa?: string | null;
  nik?: string | null;
  /** Snapshot provinsi (bisa stale — display pakai relasi `siswa` bila ada). */
  provinsi?: string | null;
  jenjang_pendidikan: string | null;
  status_siswa: string | null;
  status_beasiswa: string | null;
  status_universitas: string | null;
  ipk: number | null;
  ip_semester_terakhir: number | null;
  informasi_periode_ipk: string | null;
  rekomendasi: string | null;
  tahun_dimulai_beasiswa: number | null;
  tahun_akhir_beasiswa: number | null;
  estimasi_kelulusan: number | null;
  kelulusan_tepat_waktu: string | null;
  negara: string | null;
  negara_bagian: string | null;
  universitas: string | null;
  jurusan: string | null;
  mata_uang: string | null;
  biaya_hidup: number | null;
  realisasi_biayahidup: number | null;
  biaya_pendidikan: number | null;
  realisasi_biayapendidikan: number | null;
  tunggakan: number | null;
  norek_siswa: string | null;
  norek_universitas: string | null;
  website_universitas: string | null;
  tanggal_release_transkrip: string | null;
  catatan_evaluasi_transkrip_khs: string | null;
  keterangan: string | null;
  notes: string | null;
  email_akademik: string | null;
  dientry_oleh: string | null;
  /** Kolom dataset PSSP: jenjang versi Inggris + jurusan versi Indonesia. */
  degree_en?: string | null;
  jurusan_indo?: string | null;
  program_beasiswa?: string | null;
  catatan_status_siswa?: string | null;
  tanggal_lulus?: string | null;
  hasil_evaluasi?: string | null;
  invoice_terakhir?: string | null;
  invoice_terbaru?: string | null;
  total_sks_ditempuh?: number | null;
  total_sks_lulus?: number | null;
  status_akademik?: string | null;
  final_transcript?: string | null;
  ijazah_diploma?: string | null;
  panduan_kurikulum?: string | null;
  /** Relasi siswa — sumber NIK, kontak, alamat. */
  siswa?: {
    nama: string | null;
    provinsi: string | null;
    kabkota: string | null;
    nik: string | null;
    email: string | null;
    notelp: string | null;
    alamat: string | null;
    jkelamin: string | null;
    tanggallahir: string | null;
    profilephoto: string | null;
  } | null;
  /**
   * Profil kampus dari tabel `universitas` — ditempel server pada tiap
   * baris (alamat, website, status, lokasi). Null bila nama kampus tak
   * ditemukan di tabel tersebut.
   */
  univ?: {
    nama: string | null;
    negara: string | null;
    negara_bagian: string | null;
    website: string | null;
    alamat: string | null;
    status: string | null;
  } | null;
}

/**
 * Bentuk detail beasiswa dari API.
 *
 * Dipertahankan sebagai alias agar kode lama yang mengimpor tipe ini
 * tak rusak — isinya kini berupa array baris (multi-jenjang).
 */
export type BeasiswaDetail = BeasiswaBaris;

/** Props BeasiswaDetailDrawer. */
export interface BeasiswaDetailDrawerProps {
  /** Drawer terbuka? */
  open: boolean;
  /** Id peserta (siswa) yang dipilih (null = tak ada detail). */
  siswaId: number | null;
  /** Id baris beasiswa yang sedang aktif (untuk penanda). */
  activeBeasiswaId?: number | null;
  /** Dipanggil saat drawer ditutup. */
  onClose: () => void;
}

/**
 * Format IPK untuk tampilan.
 *
 * `ipk` bisa `null` (tak ada data) atau `undefined` (field tak terkirim) —
 * keduanya harus tampil "—", bukan "NaN".
 *
 * @param ipk Nilai IPK mentah.
 */
function formatIpk(ipk: number | null | undefined): string | null {
  if (ipk === null || ipk === undefined) {
    return null;
  }
  const angka = Number(ipk);
  return Number.isNaN(angka) ? null : angka.toFixed(2);
}

/**
 * Inisial untuk avatar (maksimal 2 huruf).
 *
 * Dipindah ke `./ProfilFoto` pada R15 supaya avatar inisial & foto profil
 * memakai satu implementasi — diekspor ulang di sini supaya import lama
 * tak rusak.
 *
 * @param nama Nama lengkap.
 */
export { inisial } from './ProfilFoto';

/**
 * Gabungan tahun jadi label periode ("2024 – 2028").
 *
 * @param awal Tahun mulai.
 * @param akhir Tahun akhir.
 */
function periode(awal: number | null, akhir: number | null): string {
  if (awal === null && akhir === null) return '—';
  if (awal === null) return `s.d. ${akhir}`;
  if (akhir === null) return `${awal} – s.d.`;
  return `${awal} – ${akhir}`;
}

/**
 * Format nominal (biaya) dengan pemisah ribuan.
 *
 * @param nilai Nominal mentah.
 */
function formatNominal(nilai: number | null | undefined): string {
  if (nilai === null || nilai === undefined) return '—';
  const angka = Number(nilai);
  if (Number.isNaN(angka)) return '—';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(angka);
}

/**
 * Satu section data di dalam kartu.
 *
 * @param props Props section.
 */
function Section({
  judul,
  ikon,
  children,
}: {
  judul: string;
  ikon: string;
  children: ReactNode;
}) {
  return (
    <Box
      data-testid="profil-section"
      sx={{
        background: MODERN.surface,
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN.radius.card}px`,
        boxShadow: MODERN_SHADOW.sm,
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          px: '14px',
          py: '10px',
          background: MODERN_GRADIENT.neutralSoft,
          borderBottom: `1px solid ${MODERN.border}`,
        }}
      >
        <span
          className="material-icons"
          aria-hidden="true"
          style={{ fontSize: 16, color: MODERN.primary }}
        >
          {ikon}
        </span>
        <Typography
          component="h3"
          sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text, letterSpacing: '0.01em' }}
        >
          {judul}
        </Typography>
      </Box>
      <Box sx={{ px: '14px', py: '4px' }}>{children}</Box>
    </Box>
  );
}

/**
 * Kartu satu jenjang (S1, S2, S3 …).
 *
 * @param props Props kartu.
 */
function KartuJenjang({ baris, aktif }: { baris: BeasiswaBaris; aktif: boolean }) {
  const jenjang = baris.jenjang_pendidikan ?? 'Tanpa Jenjang';

  return (
    <Box
      data-testid="profil-jenjang"
      data-jenjang={baris.jenjang_pendidikan ?? ''}
      sx={{
        display: 'grid',
        gap: '12px',
        border: `1px solid ${aktif ? MODERN.primary : MODERN.border}`,
        borderRadius: `${MODERN.radius.panel}px`,
        overflow: 'hidden',
        boxShadow: aktif ? MODERN_SHADOW.md : MODERN_SHADOW.sm,
        background: MODERN.surface,
      }}
    >
      {/* Header kartu jenjang */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '8px',
          px: '14px',
          py: '11px',
          background: aktif ? MODERN.primaryLight : MODERN_GRADIENT.neutralSoft,
          borderBottom: `1px solid ${MODERN.border}`,
        }}
      >
        <Box
          sx={{
            minWidth: 34,
            height: 26,
            padding: '0 8px',
            borderRadius: `${MODERN.radius.control}px`,
            background: MODERN.primary,
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '0.75rem',
            fontWeight: 700,
            letterSpacing: '0.02em',
          }}
        >
          {jenjang}
        </Box>

        <Typography
          component="h3"
          sx={{ fontSize: '0.875rem', fontWeight: 700, color: MODERN.text, minWidth: 0 }}
        >
          {baris.universitas ?? 'Universitas belum diisi'}
        </Typography>

        {baris.jurusan ? (
          <Typography component="span" sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
            {baris.jurusan}
          </Typography>
        ) : null}

        <Box sx={{ flexGrow: 1 }} />

        {aktif ? (
          <Chip
            label="Sedang tampil di tabel"
            size="small"
            sx={{
              borderRadius: `${MODERN.radius.chip}px`,
              background: MODERN.primary,
              color: '#fff',
              fontWeight: 600,
              fontSize: '0.6875rem',
            }}
          />
        ) : null}
      </Box>

      <Box sx={{ display: 'grid', gap: '12px', p: '12px' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
            gap: '10px',
          }}
        >
          <ModernStatCard
            label="IPK"
            value={formatIpk(baris.ipk) ?? '—'}
            icon="grade"
            caption={baris.informasi_periode_ipk ?? undefined}
            accent={MODERN.warning}
            background={MODERN_GRADIENT.warningSoft}
          />
          <ModernStatCard
            label="Periode"
            value={periode(baris.tahun_dimulai_beasiswa, baris.tahun_akhir_beasiswa)}
            icon="date_range"
            caption="Mulai – selesai"
            accent={MODERN.info}
            background={MODERN_GRADIENT.primarySoft}
          />
          <ModernStatCard
            label="Est. Lulus"
            value={baris.estimasi_kelulusan ? String(baris.estimasi_kelulusan) : '—'}
            icon="stars"
            caption={
              baris.kelulusan_tepat_waktu
                ? `Tepat waktu: ${baris.kelulusan_tepat_waktu}`
                : undefined
            }
            accent={MODERN.success}
            background={MODERN_GRADIENT.successSoft}
          />
        </Box>

        <Section judul="Pendidikan" ikon="school">
          <ModernInfoRow label="Jenjang" value={baris.jenjang_pendidikan} />
          <ModernInfoRow label="Universitas" value={baris.universitas} />
          <ModernInfoRow label="Jurusan" value={baris.jurusan} />
          <ModernInfoRow label="Negara" value={baris.negara} />
          <ModernInfoRow label="Negara Bagian" value={baris.negara_bagian} />
          <ModernInfoRow label="Status Universitas" value={baris.status_universitas} />
          <ModernInfoRow label="IPK Semester Terakhir" value={formatIpk(baris.ip_semester_terakhir)} />
          <ModernInfoRow label="Periode IPK" value={baris.informasi_periode_ipk} />
        </Section>

        <Section judul="Beasiswa" ikon="card_giftcard">
          <ModernInfoRow label="Status Beasiswa" value={baris.status_beasiswa} />
          <ModernInfoRow label="Status Siswa" value={baris.status_siswa} />
          <ModernInfoRow label="Rekomendasi" value={baris.rekomendasi} />
          <ModernInfoRow
            label="Tanggal Release Transkrip"
            value={baris.tanggal_release_transkrip}
          />
          <ModernInfoRow label="Evaluasi Transkrip KHS" value={baris.catatan_evaluasi_transkrip_khs} />
          <ModernInfoRow label="Email Akademik" value={baris.email_akademik} />
        </Section>

        <Section judul="Keuangan" ikon="account_balance_wallet">
          <ModernInfoRow label="Mata Uang" value={baris.mata_uang} />
          <ModernInfoRow label="Biaya Hidup" value={formatNominal(baris.biaya_hidup)} />
          <ModernInfoRow
            label="Realisasi Biaya Hidup"
            value={formatNominal(baris.realisasi_biayahidup)}
          />
          <ModernInfoRow label="Biaya Pendidikan" value={formatNominal(baris.biaya_pendidikan)} />
          <ModernInfoRow
            label="Realisasi Biaya Pendidikan"
            value={formatNominal(baris.realisasi_biayapendidikan)}
          />
          <ModernInfoRow label="Tunggakan" value={formatNominal(baris.tunggakan)} />
          <ModernInfoRow label="Rekening Siswa" value={baris.norek_siswa} />
          <ModernInfoRow label="Rekening Universitas" value={baris.norek_universitas} />
        </Section>

        <Section judul="Administrasi" ikon="label">
          <ModernInfoRow label="Website Universitas" value={baris.website_universitas} />
          <ModernInfoRow label="Keterangan" value={baris.keterangan} />
          <ModernInfoRow label="Notes" value={baris.notes} />
          <ModernInfoRow label="Dientry Oleh" value={baris.dientry_oleh} />
        </Section>
      </Box>
    </Box>
  );
}

/**
 * Drawer detail profil beasiswa (multi-jenjang).
 *
 * @param props Props drawer.
 */
export function BeasiswaDetailDrawer({
  open,
  siswaId,
  activeBeasiswaId,
  onClose,
}: BeasiswaDetailDrawerProps) {
  const detailQuery = useQuery({
    queryKey: ['siswa-beasiswa', siswaId],
    queryFn: async () => {
      const response = await apiGet<BeasiswaBaris[]>(`/api/siswa/${siswaId}/beasiswa`);
      // Endpoint mengembalikan ARRAY baris (satu per jenjang). Kalau
      // server mengirim objek tunggal (mis. proxy lama), bungkus jadi
      // array supaya renderer tak gagal.
      const data = response.data as unknown;
      if (Array.isArray(data)) return data as BeasiswaBaris[];
      return data ? [data as BeasiswaBaris] : [];
    },
    enabled: open && siswaId !== null,
  });

  const baris = detailQuery.data ?? [];
  const utama = baris[baris.length - 1] ?? baris[0];
  const siswa = utama?.siswa;
  const nama = utama?.nama_siswa ?? siswa?.nama ?? null;
  const lokasi = [utama?.provinsi ?? siswa?.provinsi, siswa?.kabkota].filter(Boolean).join(', ');

  const jenjangList = baris
    .map((item) => item.jenjang_pendidikan)
    .filter((item): item is string => Boolean(item));

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: {
            width: { xs: '100%', sm: 560 },
            maxWidth: '100%',
            background: MODERN.canvas,
            boxShadow: MODERN_SHADOW.lg,
            // Drawer WAJIB di atas navbar shell (z-index 1300). Kalau di
            // bawahnya, navbar menutupi header drawer — di layar sempit
            // user tak melihat foto & nama peserta yang dibuka.
            zIndex: 1300,
          },
        },
      }}
    >
      {/* ---------------------------------------------------------------
       * HEADER — kartu identitas peserta
       * ------------------------------------------------------------- */}
      <Box
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 2,
          background: MODERN_GRADIENT.primarySoft,
          borderBottom: `1px solid ${MODERN.border}`,
          px: { xs: '16px', sm: '20px' },
          // Isi header mulai DI BAWAH navbar fixed shell (59px) supaya
          // foto & nama peserta tak tertutup navbar.
          pt: `calc(${LEGACY_SIZE.navbarHeight}px + 14px)`,
          pb: '16px',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
          {/* R15: foto profil (bila ada) — sebelumnya hanya avatar inisial. */}
          <ProfilFoto nama={nama} foto={siswa?.profilephoto ?? null} ukuran={48} />

          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography
              component="h2"
              sx={{ fontSize: '1.0625rem', fontWeight: 700, color: MODERN.text, lineHeight: 1.3 }}
            >
              {nama ?? (siswaId !== null ? `Memuat data #${siswaId}…` : '—')}
            </Typography>
            <Typography component="p" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
              Profil Beasiswa
            </Typography>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '6px', mt: '8px' }}>
              <ModernStatusChip value={utama?.status_beasiswa} prefix="Beasiswa" />
              <ModernStatusChip value={utama?.status_siswa} prefix="Siswa" />
              {jenjangList.length > 1 ? (
                <Chip
                  label={`${jenjangList.length} jenjang: ${jenjangList.join(' · ')}`}
                  size="small"
                  sx={{
                    borderRadius: `${MODERN.radius.chip}px`,
                    background: MODERN.primary,
                    color: '#fff',
                    fontWeight: 600,
                    fontSize: '0.6875rem',
                  }}
                />
              ) : null}
            </Box>
          </Box>

          <IconButton
            aria-label="Tutup detail"
            onClick={onClose}
            size="small"
            sx={{
              color: MODERN.textMuted,
              background: MODERN.surface,
              borderRadius: '8px',
              flexShrink: 0,
              '&:hover': { background: MODERN.hover, color: MODERN.text },
            }}
          >
            <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
              close
            </span>
          </IconButton>
        </Box>

        {lokasi ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '4px', mt: '10px' }}>
            <span
              className="material-icons"
              aria-hidden="true"
              style={{ fontSize: 14, color: MODERN.textMuted }}
            >
              location_on
            </span>
            <Typography component="span" sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
              {lokasi}
            </Typography>
          </Box>
        ) : null}
      </Box>

      {/* ---------------------------------------------------------------
       * ISI — identitas + satu kartu per jenjang
       * ------------------------------------------------------------- */}
      <Box sx={{ px: { xs: '16px', sm: '20px' }, py: '16px', overflowY: 'auto' }}>
        {detailQuery.isError ? (
          <Alert severity="error" role="alert" sx={{ mb: '16px' }}>
            {detailQuery.error instanceof Error
              ? detailQuery.error.message
              : 'Gagal memuat detail beasiswa'}
          </Alert>
        ) : null}

        {detailQuery.isPending ? (
          <Typography component="p" sx={{ fontSize: '0.875rem', color: MODERN.textMuted }}>
            Memuat detail…
          </Typography>
        ) : null}

        {!detailQuery.isPending && !detailQuery.isError && baris.length === 0 ? (
          <ModernEmptyState
            title="Belum ada data beasiswa"
            description="Peserta ini belum punya catatan beasiswa. Gunakan tombol Tambah untuk membuat entri pertama."
            icon="school"
            variant="page"
          />
        ) : null}

        {baris.length > 0 ? (
          <Box
            sx={{
              display: 'grid',
              gap: '16px',
              animation: `${MODERN_ANIM.fadeUp} ${MODERN_MOTION.base} ${MODERN_MOTION.easeOut} both`,
            }}
          >
            {/* Identitas peserta — ditampilkan SEKALI (tak per jenjang). */}
            <Section judul="Identitas" ikon="label">
              <ModernInfoRow label="Nama Siswa" value={utama?.nama_siswa ?? siswa?.nama} />
              <ModernInfoRow label="NIK" value={siswa?.nik} />
              <ModernInfoRow label="Jenis Kelamin" value={siswa?.jkelamin} />
              <ModernInfoRow label="Provinsi" value={utama?.provinsi ?? siswa?.provinsi} />
              <ModernInfoRow label="Kab/Kota" value={siswa?.kabkota} />
              <ModernInfoRow label="Email" value={siswa?.email} />
              <ModernInfoRow label="No. Telp" value={siswa?.notelp} />
              <ModernInfoRow label="Alamat" value={siswa?.alamat} />
            </Section>

            {/* KARTU PER JENJANG — S1, S2, S3 … */}
            {baris.map((item) => (
              <KartuJenjang
                key={item.id}
                baris={item}
                aktif={activeBeasiswaId !== null && activeBeasiswaId === item.id}
              />
            ))}
          </Box>
        ) : null}
      </Box>
    </Drawer>
  );
}
