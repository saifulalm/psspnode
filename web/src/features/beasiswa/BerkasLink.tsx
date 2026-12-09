import { Box, Link, Typography } from '@mui/material';
import { MODERN } from '../../theme/modernTokens';
import { namaBerkas, tautanBerkas } from '../../lib/tautanBerkas';

/**
 * Tautan satu berkas unggahan pada profil peserta.
 *
 * Nilai kosong tidak dibiarkan sebagai "—": ditulis apa adanya
 * ("Belum ada berkas") supaya pengguna tahu itu memang belum diunggah,
 * bukan tautan yang gagal dimuat.
 */
export function BerkasLink({
  nilai,
  kosong = 'Belum ada berkas',
  tersedia,
}: {
  nilai: string | null | undefined;
  kosong?: string;
  tersedia?: boolean;
}) {
  const nama = namaBerkas(nilai);
  if (!nilai || !nama) {
    return (
      <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted, fontStyle: 'italic' }}>
        {kosong}
      </Typography>
    );
  }

  // Data menunjuk berkas yang tidak ada di disk: tampilkan nama aslinya
  // tanpa dijadikan tautan supaya tidak berakhir di halaman 404. Tautan
  // eksternal (mis. bukti transfer di Drive) tetap bisa diklik.
  const eksternal = /^https?:\/\//i.test(String(nilai).trim());
  if (tersedia === false && !eksternal) {
    return (
      <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted, fontStyle: 'italic' }}>
        {nama} — berkas tidak ditemukan di server
      </Typography>
    );
  }

  const href = tautanBerkas(nilai);
  if (!href) {
    return <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.text }}>{nama}</Typography>;
  }

  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={String(nilai)}
      sx={{
        fontSize: '0.8125rem',
        fontWeight: 600,
        color: MODERN.primary,
        textDecoration: 'none',
        wordBreak: 'break-word',
        '&:hover': { textDecoration: 'underline' },
      }}
    >
      {nama}
    </Link>
  );
}

/** Baris label–berkas dengan gaya sama seperti `BarisDetail`. */
export function BarisBerkas({
  label,
  nilai,
  kosong,
  tersedia,
}: {
  label: string;
  nilai: string | null | undefined;
  kosong?: string;
  tersedia?: boolean;
}) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '112px 1fr', sm: '148px 1fr' },
        gap: '10px',
        alignItems: 'start',
        py: '7px',
        borderBottom: `1px solid ${MODERN.rowDivider}`,
      }}
    >
      <Typography sx={{ fontSize: '0.8125rem', color: MODERN.textMuted, lineHeight: 1.5 }}>{label}</Typography>
      <Box sx={{ minWidth: 0, lineHeight: 1.5 }}>
        <BerkasLink nilai={nilai} kosong={kosong} tersedia={tersedia} />
      </Box>
    </Box>
  );
}
