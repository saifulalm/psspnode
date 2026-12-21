import { Box, Typography } from '@mui/material';
import { MODERN } from '../../theme/modernTokens';
import { BerkasLink } from './BerkasLink';
import { ModernJenjangChip } from '../../components/modern/ModernJenjangChip';
import { kumpulkanTranskrip, ringkasPerJenjang } from './transkripSiswa';
import type {
  BeasiswaTranskrip,
  DokumenTranskrip,
  PembayaranTranskrip,
  UnggahanTranskrip,
} from './transkripSiswa';

/**
 * Panel "Transkrip" pada halaman profil peserta.
 *
 * Semua sumber transkrip digabung jadi SATU tabel (lihat
 * `./transkripSiswa`): berkas terunggah, tautan pada data pembayaran, tautan
 * pada data dokumen, dan transkrip final per jenjang. Sebelumnya tiap sumber
 * tampil di tab berbeda sehingga pengguna harus mencari-cari dan sering
 * menyimpulkan "transkripnya tidak sesuai".
 *
 * Kolom IP/IPK/status diambil dari berkas terunggah — satu-satunya sumber
 * yang memuatnya. Bila kosong, tampil "—" (bukan angka rekaan).
 */

/** Props PanelTranskrip. */
export interface PanelTranskripProps {
  /** Berkas terunggah peserta. */
  unggahan: UnggahanTranskrip[];
  /** Transaksi pembayaran peserta. */
  pembayaran: PembayaranTranskrip[];
  /** Baris dokumen administrasi peserta (tautan transkrip per jenjang). */
  dokumen?: DokumenTranskrip[];
  /** Baris beasiswa peserta (transkrip final per jenjang). */
  beasiswa: BeasiswaTranskrip[];
}

/** Format angka desimal ringkas (IP/IPK). */
function formatNilai(nilai: number | null): string | null {
  if (nilai === null || !Number.isFinite(Number(nilai))) return null;
  return Number(nilai).toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Label asal data berkas transkrip. */
const LABEL_SUMBER: Record<string, string> = {
  'berkas terunggah': 'Berkas terunggah',
  'data pembayaran': 'Data pembayaran',
  'data dokumen': 'Data dokumen',
  'data beasiswa': 'Data beasiswa',
};

/**
 * Panel transkrip terpadu.
 *
 * @param props Props komponen.
 */
export function PanelTranskrip({ unggahan, pembayaran, dokumen = [], beasiswa }: PanelTranskripProps) {
  const berkas = kumpulkanTranskrip(unggahan, pembayaran, beasiswa, dokumen);
  const ringkasan = ringkasPerJenjang(berkas);

  if (berkas.length === 0) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
          Belum ada berkas transkrip untuk peserta ini.
        </Typography>
        <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted, lineHeight: 1.6 }}>
          Transkrip bisa berasal dari empat sumber: berkas yang diunggah lewat menu
          Upload Dokumen, tautan transkrip pada data pembayaran per semester, tautan
          transkrip pada data dokumen, dan transkrip final per jenjang pada data
          beasiswa. Yang tercatat di sini adalah gabungan keempatnya.
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '14px' }} data-testid="panel-transkrip">
      {/* Ringkasan per jenjang — berapa transkrip yang tercatat per jenjang. */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {ringkasan.map((item) => (
          <Box
            key={item.jenjang ?? 'tanpa-jenjang'}
            data-testid="ringkasan-transkrip-jenjang"
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              px: '10px',
              py: '6px',
              borderRadius: '8px',
              border: `1px solid ${MODERN.border}`,
              background: MODERN.surface,
            }}
          >
            <ModernJenjangChip value={item.jenjang} withDegree />
            <Typography sx={{ fontSize: '0.75rem', color: MODERN.text }}>
              <strong>{item.jumlah}</strong> berkas
            </Typography>
            {item.terverifikasi > 0 ? (
              <Typography sx={{ fontSize: '0.75rem', color: MODERN.success }}>
                {item.terverifikasi} terverifikasi
              </Typography>
            ) : null}
          </Box>
        ))}
      </Box>

      {/* Tabel transkrip — satu baris per berkas. */}
      <Box
        sx={{
          border: `1px solid ${MODERN.border}`,
          borderRadius: `${MODERN.radius.card}px`,
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: '150px 130px 1fr 96px' },
            gap: '10px',
            px: '14px',
            py: '9px',
            background: MODERN.surfaceMuted,
            borderBottom: `1px solid ${MODERN.border}`,
          }}
        >
          {['Jenjang', 'Periode', 'Berkas', 'IP / IPK'].map((judul) => (
            <Typography
              key={judul}
              sx={{
                fontSize: '0.75rem',
                fontWeight: 700,
                color: MODERN.textMuted,
                letterSpacing: '0.02em',
                textTransform: 'uppercase',
              }}
            >
              {judul}
            </Typography>
          ))}
        </Box>

        {berkas.map((item) => (
          <Box
            key={item.kunci}
            data-testid="baris-transkrip"
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: '150px 130px 1fr 96px' },
              gap: '10px',
              px: '14px',
              py: '11px',
              borderBottom: `1px solid ${MODERN.rowDivider}`,
              alignItems: 'start',
            }}
          >
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <ModernJenjangChip value={item.jenjang} withDegree />
              <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
                {LABEL_SUMBER[item.sumber] ?? item.sumber}
              </Typography>
              {item.final ? (
                <Typography
                  sx={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    color: MODERN.primary,
                  }}
                >
                  Transkrip Final
                </Typography>
              ) : null}
            </Box>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <Typography sx={{ fontSize: '0.8125rem', color: MODERN.text }}>
                {item.tahun !== null ? `${item.tahun}/${item.tahun + 1}` : '—'}
              </Typography>
              <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
                {item.semester ?? 'Semester belum tercatat'}
              </Typography>
              {item.status ? (
                <Typography sx={{ fontSize: '0.75rem', color: MODERN.success }}>
                  {item.status}
                </Typography>
              ) : null}
            </Box>

            <Box sx={{ minWidth: 0 }}>
              {item.nama ? (
                <BerkasLink
                  nilai={item.tautan}
                  kosong="Berkas belum diunggah"
                  tersedia={item.tersedia}
                />
              ) : (
                <Typography
                  sx={{ fontSize: '0.8125rem', color: MODERN.textMuted, fontStyle: 'italic' }}
                >
                  Semester tercatat, tetapi berkas transkrip belum diunggah
                </Typography>
              )}
            </Box>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <Typography sx={{ fontSize: '0.8125rem', color: MODERN.text }}>
                {formatNilai(item.ip) ?? '—'}
              </Typography>
              <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted }}>
                {formatNilai(item.ipk) ?? '—'}
              </Typography>
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
