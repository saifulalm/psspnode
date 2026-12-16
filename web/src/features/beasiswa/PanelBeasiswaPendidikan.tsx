import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { MODERN, MODERN_SHADOW } from '../../theme/modernTokens';
import { ModernInfoRow } from '../../components/modern/ModernInfoRow';
import { BarisDetail } from './BarisDetail';
import { ModernJenjangChip } from '../../components/modern/ModernJenjangChip';
import { formatUang } from './RincianBiaya';
import type { BeasiswaBaris } from './BeasiswaDetailDrawer';
import type { RingkasanAkademik } from './profilLengkap';

/**
 * Panel tab "Beasiswa & Pendidikan" pada halaman profil peserta.
 *
 * Susunan mengikuti acuan desain:
 * - Baris 1 (2 kolom): kartu "Informasi Beasiswa & Pendidikan" +
 *   kartu "Monitoring Akademik" (KPI SKS + badge status + legenda warna).
 * - Baris 2 (lebar penuh): kartu "Riwayat Pendidikan" berisi tabel
 *   satu baris per jenjang.
 * - Baris 3 (3 kolom): kartu "Informasi Biaya", "Informasi Universitas",
 *   dan "Hasil Evaluasi & Rekomendasi".
 *
 * SEMUA nilai berasal dari baris `beasiswa` (kolom snapshot) dan profil
 * kampus yang ditempel server (`univ`). Kolom kosong ditampilkan sebagai
 * "—" / "Belum tercatat" — tidak ada nilai rekaan.
 */

/** Profil kampus yang ditempel server pada tiap baris beasiswa. */
export interface ProfilUniversitasBaris {
  nama: string | null;
  negara: string | null;
  negara_bagian: string | null;
  website: string | null;
  alamat: string | null;
  status: string | null;
}

/** Warna + label untuk tiap kategori status akademik. */
const PETA_STATUS_AKADEMIK: Record<string, { warna: string; latar: string }> = {
  'Sangat Baik': { warna: MODERN.success, latar: MODERN.successLight },
  Baik: { warna: MODERN.info, latar: MODERN.infoLight },
  Cukup: { warna: MODERN.warning, latar: MODERN.warningLight },
  Kurang: { warna: MODERN.danger, latar: MODERN.dangerLight },
};

/**
 * Catatan untuk KPI SKS yang kosong.
 *
 * Kolom SKS belum terisi di dataset impor — angka kredit bagi peserta
 * tersedia di kolom `hasil_evaluasi` (teks bebas). Jadi UI menjelaskan
 * ke mana pengguna harus melihat, bukan menampilkan angka rekaan.
 */
const HINT_SKS_KOSONG = 'Belum terisi di data impor — angka kredit tercantum pada Hasil Evaluasi';

/** Urutan kategori pada legenda (dari terbaik ke terendah). */
const LEGENDA_STATUS_AKADEMIK = ['Sangat Baik', 'Baik', 'Cukup', 'Kurang'] as const;

/**
 * Format tanggal menjadi teks lokal ringkas.
 *
 * @param nilai String ISO.
 */
function formatTanggal(nilai: string | null | undefined): string | null {
  if (!nilai) return null;

  const tanggal = new Date(nilai);
  if (Number.isNaN(tanggal.getTime())) return nilai;

  return tanggal.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Kotak KPI kecil: label uppercase di atas, nilai besar di bawah.
 *
 * Dipakai untuk "Jurusan (Indonesia)", "Tanggal Kelulusan", dan KPI SKS.
 *
 * @param props Props kotak.
 */
function KotakKpi({
  label,
  nilai,
  hint,
  testId,
}: {
  label: string;
  nilai: string | null;
  /** Catatan kecil di bawah nilai (mis. sumber data atau alasan kosong). */
  hint?: string | null;
  testId?: string;
}) {
  return (
    <Box
      data-testid={testId}
      sx={{
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN.radius.card}px`,
        background: MODERN.surfaceMuted,
        px: '12px',
        py: '10px',
        minWidth: 0,
      }}
    >
      <Typography
        sx={{
          fontSize: '0.625rem',
          fontWeight: 700,
          letterSpacing: '0.04em',
          color: MODERN.textMuted,
          textTransform: 'uppercase',
        }}
      >
        {label}
      </Typography>
      <Typography
        sx={{
          mt: '4px',
          fontSize: '0.9375rem',
          fontWeight: 700,
          color: nilai ? MODERN.text : MODERN.textMuted,
          wordBreak: 'break-word',
          lineHeight: 1.4,
        }}
      >
        {nilai ?? '—'}
      </Typography>
      {hint ? (
        <Typography sx={{ mt: '2px', fontSize: '0.625rem', color: MODERN.textMuted, lineHeight: 1.4 }}>
          {hint}
        </Typography>
      ) : null}
    </Box>
  );
}

/**
 * Badge status akademik berwarna sesuai kategori.
 *
 * @param status Nilai status (mis. "Baik").
 */
function BadgeStatusAkademik({ status }: { status: string | null | undefined }) {
  if (!status) {
    return (
      <Typography sx={{ fontSize: '0.875rem', fontWeight: 700, color: MODERN.textMuted }}>
        Belum tercatat
      </Typography>
    );
  }

  const warna = PETA_STATUS_AKADEMIK[status] ?? {
    warna: MODERN.textMuted,
    latar: MODERN.surfaceMuted,
  };

  return (
    <Box
      component="span"
      data-testid="badge-status-akademik"
      sx={{
        display: 'inline-block',
        px: '10px',
        py: '4px',
        borderRadius: `${MODERN.radius.chip}px`,
        background: warna.latar,
        color: warna.warna,
        border: `1px solid ${warna.warna}33`,
        fontSize: '0.8125rem',
        fontWeight: 700,
      }}
    >
      {status}
    </Box>
  );
}

/**
 * Legenda warna kategori status akademik.
 */
function LegendaStatusAkademik() {
  return (
    <Box
      data-testid="legenda-status-akademik"
      sx={{
        mt: '12px',
        pt: '10px',
        borderTop: `1px dashed ${MODERN.border}`,
      }}
    >
      <Typography sx={{ fontSize: '0.625rem', fontWeight: 700, letterSpacing: '0.04em', color: MODERN.textMuted, textTransform: 'uppercase' }}>
        Keterangan Status Akademik
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '10px', mt: '6px' }}>
        {LEGENDA_STATUS_AKADEMIK.map((kategori) => (
          <Box key={kategori} sx={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Box
              aria-hidden="true"
              sx={{
                width: 10,
                height: 10,
                borderRadius: '2px',
                background: PETA_STATUS_AKADEMIK[kategori].warna,
              }}
            />
            <Typography sx={{ fontSize: '0.6875rem', color: MODERN.textMuted }}>{kategori}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/**
 * Tabel riwayat pendidikan — satu baris per jenjang.
 *
 * @param baris Daftar baris beasiswa peserta.
 */
function TabelRiwayatPendidikan({ baris }: { baris: BeasiswaBaris[] }) {
  const kolom = [
    'NO.',
    'JENJANG PENDIDIKAN',
    'UNIVERSITAS',
    'NEGARA',
    'NEGARA BAGIAN',
    'JURUSAN',
    'JURUSAN (INDONESIA)',
    'TANGGAL KELULUSAN',
    'IPK',
  ];

  const isi = (baris: BeasiswaBaris, namaKolom: string): string => {
    switch (namaKolom) {
      case 'UNIVERSITAS':
        return baris.universitas ?? '—';
      case 'NEGARA':
        return baris.negara ?? '—';
      case 'NEGARA BAGIAN':
        return baris.negara_bagian ?? '—';
      case 'JURUSAN':
        return baris.jurusan ?? '—';
      case 'JURUSAN (INDONESIA)':
        return baris.jurusan_indo ?? '—';
      case 'TANGGAL KELULUSAN':
        return formatTanggal(baris.tanggal_lulus) ?? '—';
      case 'IPK':
        return baris.ipk === null || baris.ipk === undefined ? '—' : baris.ipk.toFixed(2);
      default:
        return '—';
    }
  };

  return (
    <TableContainer>
      <Table size="small" sx={{ minWidth: 900 }}>
        <TableHead>
          <TableRow>
            {kolom.map((nama) => (
              <TableCell
                key={nama}
                sx={{
                  background: MODERN.text,
                  color: '#FFFFFF',
                  fontSize: '0.6875rem',
                  fontWeight: 700,
                  letterSpacing: '0.03em',
                  whiteSpace: 'nowrap',
                  py: '8px',
                }}
              >
                {nama}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {baris.map((item, index) => (
            <TableRow key={item.id} hover>
              <TableCell sx={{ fontSize: '0.75rem', color: MODERN.textTable }}>{index + 1}</TableCell>
              <TableCell sx={{ fontSize: '0.75rem', color: MODERN.textTable }}>
                <ModernJenjangChip value={item.jenjang_pendidikan} withDegree />
              </TableCell>
              {kolom.slice(2).map((nama) => (
                <TableCell key={nama} sx={{ fontSize: '0.75rem', color: MODERN.textTable }}>
                  {isi(item, nama)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/**
 * Panel "Beasiswa & Pendidikan".
 *
 * @param props Props panel.
 */
export function PanelBeasiswaPendidikan({
  baris,
  akademik,
}: {
  baris: BeasiswaBaris[];
  /** Ringkasan akademik lintas sumber (IPK cadangan dari berkas transkrip). */
  akademik: RingkasanAkademik;
}) {
  const utama = baris[baris.length - 1] ?? baris[0];
  const profil = (utama?.univ ?? null) as ProfilUniversitasBaris | null;

  if (!utama) {
    return (
      <Typography variant="body2" sx={{ color: MODERN.textMuted }}>
        Belum ada data beasiswa
      </Typography>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* ---------------- Baris 1 — 2 kolom ---------------- */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
          gap: '16px',
          alignItems: 'stretch',
        }}
      >
        {/* Kartu Informasi Beasiswa & Pendidikan */}
        <Box
          data-testid="kartu-informasi-beasiswa"
          sx={{
            border: `1px solid ${MODERN.border}`,
            borderRadius: `${MODERN.radius.card}px`,
            background: MODERN.surface,
            boxShadow: MODERN_SHADOW.sm,
            overflow: 'hidden',
          }}
        >
          <Box sx={{ px: '16px', pt: '14px', pb: '10px', borderBottom: `1px solid ${MODERN.rowDivider}` }}>
            <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '0.04em', color: MODERN.text, textTransform: 'uppercase' }}>
              Informasi Beasiswa &amp; Pendidikan
            </Typography>
          </Box>
          <Box sx={{ px: '16px', py: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <ModernInfoRow label="Universitas" value={utama.universitas} />
            <ModernInfoRow label="Jurusan" value={utama.jurusan} />

            <KotakKpi
              label="Jurusan (Indonesia)"
              nilai={utama.jurusan_indo ?? null}
              testId="kotak-jurusan-indonesia"
            />

            <ModernInfoRow label="Program Beasiswa" value={utama.program_beasiswa} />
            <ModernInfoRow label="Negara" value={utama.negara} />
            <ModernInfoRow label="Negara Bagian" value={utama.negara_bagian} />
            <ModernInfoRow
              label="Periode Beasiswa"
              value={
                utama.tahun_dimulai_beasiswa && utama.tahun_akhir_beasiswa
                  ? `${utama.tahun_dimulai_beasiswa} – ${utama.tahun_akhir_beasiswa}`
                  : null
              }
            />
            <ModernInfoRow label="Estimasi Kelulusan" value={utama.estimasi_kelulusan} />

            <KotakKpi
              label="Tanggal Kelulusan"
              nilai={formatTanggal(utama.tanggal_lulus)}
              testId="kotak-tanggal-kelulusan"
            />

            <ModernInfoRow label="Status Siswa" value={utama.status_siswa} />
            <ModernInfoRow label="Status Beasiswa" value={utama.status_beasiswa} />
            <ModernInfoRow label="Kelulusan Tepat Waktu" value={utama.kelulusan_tepat_waktu} />
          </Box>
        </Box>

        {/* Kartu Monitoring Akademik */}
        <Box
          data-testid="kartu-monitoring-akademik"
          sx={{
            border: `1px solid ${MODERN.border}`,
            borderRadius: `${MODERN.radius.card}px`,
            background: MODERN.surface,
            boxShadow: MODERN_SHADOW.sm,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <Box sx={{ px: '16px', pt: '14px', pb: '10px', borderBottom: `1px solid ${MODERN.rowDivider}` }}>
            <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '0.04em', color: MODERN.text, textTransform: 'uppercase' }}>
              Monitoring Akademik
            </Typography>
          </Box>
          <Box sx={{ px: '16px', py: '12px', flexGrow: 1 }}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 200px' },
                gap: '14px',
                alignItems: 'start',
              }}
            >
              <Box
                data-testid="ringkasan-akademik"
                sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}
              >
                <ModernInfoRow
                  label="IPK"
                  value={akademik.ipk.nilai}
                  hint={akademik.ipk.sumber ? `dari ${akademik.ipk.sumber}` : null}
                />
                <ModernInfoRow label="IP Semester Terakhir" value={utama.ip_semester_terakhir} />
                <ModernInfoRow label="Periode IPK" value={akademik.periode.nilai} />
                <ModernInfoRow label="Tanggal Rilis Transkrip" value={formatTanggal(utama.tanggal_release_transkrip)} />
                <ModernInfoRow label="Catatan Evaluasi KHS" value={utama.catatan_evaluasi_transkrip_khs} />
              </Box>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <KotakKpi
                  label="Total SKS Ditempuh"
                  nilai={akademik.sksDitempuh.nilai}
                  hint={akademik.sksDitempuh.nilai ? null : HINT_SKS_KOSONG}
                  testId="kpi-sks-ditempuh"
                />
                <KotakKpi
                  label="Total SKS Lulus"
                  nilai={akademik.sksLulus.nilai}
                  hint={akademik.sksLulus.nilai ? null : HINT_SKS_KOSONG}
                  testId="kpi-sks-lulus"
                />
                <Box
                  data-testid="kpi-status-akademik"
                  sx={{
                    border: `1px solid ${MODERN.border}`,
                    borderRadius: `${MODERN.radius.card}px`,
                    background: MODERN.surfaceMuted,
                    px: '12px',
                    py: '10px',
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: '0.625rem',
                      fontWeight: 700,
                      letterSpacing: '0.04em',
                      color: MODERN.textMuted,
                      textTransform: 'uppercase',
                    }}
                  >
                    Status Akademik
                  </Typography>
                  <Box sx={{ mt: '6px' }}>
                    <BadgeStatusAkademik status={akademik.statusAkademik.nilai} />
                  </Box>
                </Box>
              </Box>
            </Box>

            <LegendaStatusAkademik />
          </Box>
        </Box>
      </Box>

      {/* ---------------- Baris 2 — Riwayat Pendidikan (lebar penuh) ---------------- */}
      <Box
        data-testid="kartu-riwayat-pendidikan"
        sx={{
          border: `1px solid ${MODERN.border}`,
          borderRadius: `${MODERN.radius.card}px`,
          background: MODERN.surface,
          boxShadow: MODERN_SHADOW.sm,
          overflow: 'hidden',
        }}
      >
        <Box sx={{ px: '16px', pt: '14px', pb: '10px', borderBottom: `1px solid ${MODERN.rowDivider}` }}>
          <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '0.04em', color: MODERN.text, textTransform: 'uppercase' }}>
            Riwayat Pendidikan
          </Typography>
        </Box>
        <TabelRiwayatPendidikan baris={baris} />
      </Box>

      {/* ---------------- Baris 3 — 3 kolom ---------------- */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'repeat(3, 1fr)' },
          gap: '16px',
          alignItems: 'stretch',
        }}
      >
        {/* Kartu Informasi Biaya */}
        <Box
          data-testid="kartu-informasi-biaya"
          sx={{
            border: `1px solid ${MODERN.border}`,
            borderRadius: `${MODERN.radius.card}px`,
            background: MODERN.surface,
            boxShadow: MODERN_SHADOW.sm,
            overflow: 'hidden',
          }}
        >
          <Box sx={{ px: '16px', pt: '14px', pb: '10px', borderBottom: `1px solid ${MODERN.rowDivider}` }}>
            <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '0.04em', color: MODERN.text, textTransform: 'uppercase' }}>
              Informasi Biaya
            </Typography>
          </Box>
          <Box sx={{ px: '16px', py: '12px' }}>
            <BarisDetail label="Mata uang" value={utama.mata_uang} />
            <BarisDetail label="Biaya hidup" value={formatUang(utama.biaya_hidup, utama.mata_uang ?? undefined)} />
            <BarisDetail label="Realisasi biaya hidup" value={formatUang(utama.realisasi_biayahidup, utama.mata_uang ?? undefined)} />
            <BarisDetail label="Biaya pendidikan" value={formatUang(utama.biaya_pendidikan, utama.mata_uang ?? undefined)} />
            <BarisDetail label="Realisasi pendidikan" value={formatUang(utama.realisasi_biayapendidikan, utama.mata_uang ?? undefined)} />
            <BarisDetail label="Tunggakan" value={formatUang(utama.tunggakan, utama.mata_uang ?? undefined)} />

            <Box
              data-testid="kotak-invoice-terbaru"
              sx={{
                mt: '10px',
                border: `1px solid ${MODERN.primary}33`,
                background: MODERN.primaryLight,
                borderRadius: `${MODERN.radius.card}px`,
                px: '12px',
                py: '10px',
              }}
            >
              <Typography
                sx={{
                  fontSize: '0.625rem',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  color: MODERN.textMuted,
                  textTransform: 'uppercase',
                }}
              >
                Invoice Terbaru
              </Typography>
              <Typography sx={{ mt: '4px', fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text, wordBreak: 'break-word' }}>
                {utama.invoice_terbaru ?? utama.invoice_terakhir ?? 'Belum tercatat'}
              </Typography>
            </Box>
          </Box>
        </Box>

        {/* Kartu Informasi Universitas */}
        <Box
          data-testid="kartu-informasi-universitas"
          sx={{
            border: `1px solid ${MODERN.border}`,
            borderRadius: `${MODERN.radius.card}px`,
            background: MODERN.surface,
            boxShadow: MODERN_SHADOW.sm,
            overflow: 'hidden',
          }}
        >
          <Box sx={{ px: '16px', pt: '14px', pb: '10px', borderBottom: `1px solid ${MODERN.rowDivider}` }}>
            <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '0.04em', color: MODERN.text, textTransform: 'uppercase' }}>
              Informasi Universitas
            </Typography>
          </Box>
          <Box sx={{ px: '16px', py: '12px' }}>
            <ModernInfoRow label="Nama" value={profil?.nama ?? utama.universitas ?? null} />
            <ModernInfoRow label="Status" value={profil?.status ?? utama.status_universitas} />
            <ModernInfoRow label="Negara" value={profil?.negara ?? utama.negara} />
            <ModernInfoRow label="Negara Bagian" value={profil?.negara_bagian ?? utama.negara_bagian} />
            <ModernInfoRow label="Alamat" value={profil?.alamat ?? null} />
            <ModernInfoRow label="Website" value={profil?.website ?? utama.website_universitas} />
            <ModernInfoRow label="No. Rekening" value={utama.norek_universitas} />
          </Box>
        </Box>

        {/* Kartu Hasil Evaluasi & Rekomendasi */}
        <Box
          data-testid="kartu-hasil-evaluasi"
          sx={{
            border: `1px solid ${MODERN.border}`,
            borderRadius: `${MODERN.radius.card}px`,
            background: MODERN.surface,
            boxShadow: MODERN_SHADOW.sm,
            overflow: 'hidden',
          }}
        >
          <Box sx={{ px: '16px', pt: '14px', pb: '10px', borderBottom: `1px solid ${MODERN.rowDivider}` }}>
            <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, letterSpacing: '0.04em', color: MODERN.text, textTransform: 'uppercase' }}>
              Hasil Evaluasi &amp; Rekomendasi
            </Typography>
          </Box>
          <Box sx={{ px: '16px', py: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <Box
              data-testid="kotak-hasil-evaluasi"
              sx={{
                border: `1px solid ${MODERN.border}`,
                borderRadius: `${MODERN.radius.card}px`,
                background: MODERN.surfaceMuted,
                px: '12px',
                py: '10px',
              }}
            >
              <Typography
                sx={{
                  fontSize: '0.625rem',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  color: MODERN.textMuted,
                  textTransform: 'uppercase',
                }}
              >
                Hasil Evaluasi
              </Typography>
              <Typography sx={{ mt: '4px', fontSize: '0.8125rem', color: MODERN.text, lineHeight: 1.5 }}>
                {utama.hasil_evaluasi ?? 'Belum tercatat'}
              </Typography>
            </Box>

            <Box
              data-testid="kotak-rekomendasi"
              sx={{
                border: `1px solid ${MODERN.success}33`,
                borderRadius: `${MODERN.radius.card}px`,
                background: MODERN.successLight,
                px: '12px',
                py: '10px',
              }}
            >
              <Typography
                sx={{
                  fontSize: '0.625rem',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  color: MODERN.success,
                  textTransform: 'uppercase',
                }}
              >
                Rekomendasi
              </Typography>
              <Typography sx={{ mt: '4px', fontSize: '0.8125rem', color: MODERN.text, lineHeight: 1.5 }}>
                {utama.rekomendasi ?? 'Belum tercatat'}
              </Typography>
            </Box>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
