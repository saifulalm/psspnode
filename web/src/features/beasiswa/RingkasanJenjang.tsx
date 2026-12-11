import type { ReactNode } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Box, Typography } from '@mui/material';
import { ModernJenjangChip } from '../../components/modern/ModernJenjangChip';
import { ModernStatusChip } from '../../components/modern/ModernStatusChip';
import { MODERN, MODERN_RADIUS } from '../../theme/modernTokens';
import { formatUang, opsiRincianPembayaran, tagihanTerbaca } from './RincianBiaya';
import {
  rentangTahun,
  tahunAkademik,
  transaksiPerluDicek,
  type KelompokJenjang,
  type TransaksiRiwayat,
} from './riwayatJenjang';

/** Props kepala kelompok riwayat (dipakai transaksi & dokumen). */
interface KepalaKelompokProps {
  /** Nilai jenjang apa adanya dari database. */
  jenjang: string | null;
  /** Nama gelar bahasa Inggris. */
  gelar: string | null;
  /** Universitas program. */
  universitas: string | null;
  /** Jurusan/program studi. */
  jurusan: string | null;
  /** Periode beasiswa, mis. "2020–2025". */
  periode: string | null;
  /** Status beasiswa, mis. "Wisuda". */
  status: string | null;
  /** Jumlah item di dalam kelompok. */
  jumlah: number;
  /** Satuan jumlah item ("semester" / "dokumen"). */
  satuan: string;
  /** Rentang tahun item, mis. "2020–2026". */
  rentang: string | null;
  /** Isi tambahan di bawah keterangan. */
  children?: ReactNode;
}

/**
 * Kepala satu kelompok riwayat per jenjang.
 *
 * Menjawab "jenjang mana, program apa, periode kapan, berapa banyak"
 * sebelum daftar item di bawahnya — supaya riwayat S1 dan S2 tidak
 * tercampur dalam satu daftar datar.
 */
export function KepalaKelompok({
  jenjang,
  gelar,
  universitas,
  jurusan,
  periode,
  status,
  jumlah,
  satuan,
  rentang,
  children,
}: KepalaKelompokProps) {
  const keteranganProgram = [universitas, jurusan].filter(Boolean).join(' · ');

  return (
    <Box
      component="header"
      data-testid="ringkasan-jenjang"
      sx={{
        border: `1px solid ${MODERN.border}`,
        borderRadius: `${MODERN_RADIUS.card}px`,
        background: MODERN.surfaceMuted,
        p: { xs: '12px', sm: '14px' },
        mb: '10px',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
          <ModernJenjangChip value={jenjang} degree={gelar} withDegree />
          <ModernStatusChip value={status} />
        </Box>
        <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted, fontWeight: 600 }}>
          {jumlah} {satuan}
        </Typography>
      </Box>

      <Typography
        component="h3"
        sx={{
          mt: '6px',
          fontSize: '0.9375rem',
          fontWeight: 700,
          color: MODERN.text,
          lineHeight: 1.35,
          wordBreak: 'break-word',
        }}
      >
        {keteranganProgram || `Jenjang ${jenjang ?? 'belum tercatat'}`}
      </Typography>

      <Typography sx={{ fontSize: '0.75rem', color: MODERN.textMuted, lineHeight: 1.5 }}>
        {periode ? `Periode beasiswa ${periode}` : 'Periode beasiswa belum tercatat'}
        {rentang ? ` · ${satuan === 'dokumen' ? 'dokumen' : 'transaksi'} ${rentang}` : ''}
      </Typography>

      {children}
    </Box>
  );
}

interface StatistikJenjang {
  /** Total tagihan yang bisa dibaca (kolom database atau teks invoice). */
  total: number | null;
  /** Jumlah transaksi yang nominalnya berhasil dibaca. */
  terbaca: number;
  /** Jumlah transaksi yang punya berkas invoice tersimpan di server. */
  invoiceAda: number;
  /** Jumlah transaksi yang punya berkas transkrip tersimpan di server. */
  transkripAda: number;
}

/**
 * Kepala kelompok jenjang untuk transaksi, lengkap dengan statistik
 * keterbacaan nominal dan berkas.
 */
export function RingkasanJenjang<T extends TransaksiRiwayat>({
  kelompok,
  mataUang,
}: {
  kelompok: KelompokJenjang<T>;
  mataUang?: string | null;
}) {
  const rincian = useQueries({
    queries: kelompok.transaksi.map((t) => opsiRincianPembayaran(t.id)),
  });

  const currency = mataUang ?? rincian.find((q) => q.data?.currency)?.data?.currency ?? 'USD';

  const statistik: StatistikJenjang = kelompok.transaksi.reduce<StatistikJenjang>(
    (akumulasi, t, i) => {
      const nominalDb =
        t.total_invoice === null || t.total_invoice === undefined || t.total_invoice === ''
          ? null
          : Number(t.total_invoice);
      const nominal = tagihanTerbaca(rincian[i]?.data) ?? (Number.isFinite(nominalDb) ? nominalDb : null);

      akumulasi.total = nominal === null ? akumulasi.total : (akumulasi.total ?? 0) + nominal;
      akumulasi.terbaca += nominal === null ? 0 : 1;
      akumulasi.invoiceAda += t.invoice_link && rincian[i]?.data?.tersedia !== false ? 1 : 0;
      akumulasi.transkripAda += t.transcript_link ? 1 : 0;
      return akumulasi;
    },
    { total: null, terbaca: 0, invoiceAda: 0, transkripAda: 0 },
  );

  const perluDicek = transaksiPerluDicek(kelompok.transaksi);
  const adaTransaksi = kelompok.transaksi.length > 0;

  return (
    <KepalaKelompok
      jenjang={kelompok.jenjang}
      gelar={kelompok.gelar}
      universitas={kelompok.universitas}
      jurusan={kelompok.jurusan}
      periode={kelompok.periode}
      status={kelompok.status}
      jumlah={kelompok.transaksi.length}
      satuan="semester"
      rentang={rentangTahun(kelompok.transaksi.map((t) => tahunAkademik(t.tahun_akademik)))}
    >
      {adaTransaksi ? (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
            gap: '6px 16px',
            mt: '8px',
            pt: '8px',
            borderTop: `1px solid ${MODERN.rowDivider}`,
          }}
        >
          <Keterangan
            label="Tagihan terbaca"
            nilai={formatUang(statistik.total, currency) ?? 'Belum terbaca'}
            catatan={
              statistik.total === null
                ? 'Tidak ada teks nominal pada invoice'
                : `${statistik.terbaca} dari ${kelompok.transaksi.length} semester`
            }
          />
          <Keterangan
            label="Invoice di server"
            nilai={`${statistik.invoiceAda}/${kelompok.transaksi.length}`}
            catatan="Sisanya tidak ikut migrasi"
          />
          <Keterangan
            label="Transkrip di server"
            nilai={`${statistik.transkripAda}/${kelompok.transaksi.length}`}
            catatan="Sisanya tidak ikut migrasi"
          />
        </Box>
      ) : (
        <Typography sx={{ mt: '8px', fontSize: '0.75rem', color: MODERN.textMuted, fontStyle: 'italic' }}>
          Belum ada transaksi untuk jenjang ini.
        </Typography>
      )}

      {perluDicek.length > 0 ? (
        <Box
          role="note"
          sx={{
            mt: '8px',
            px: '10px',
            py: '7px',
            borderRadius: `${MODERN_RADIUS.control}px`,
            border: `1px solid ${MODERN.warning}33`,
            background: MODERN.warningLight,
          }}
        >
          <Typography sx={{ fontSize: '0.75rem', color: '#92400E', lineHeight: 1.5 }}>
            {perluDicek.length} transaksi menyebut jenjang lain pada nama berkasnya (
            {Array.from(new Set(perluDicek.map((p) => `${p.petunjuk.istilah} → ${p.petunjuk.kode}`))).join(', ')}).
            Jenjang <strong>{kelompok.jenjang ?? 'yang tercatat'}</strong> pada transaksi itu perlu dicek di menu
            Pembayaran.
          </Typography>
        </Box>
      ) : null}
    </KepalaKelompok>
  );
}

function Keterangan({ label, nilai, catatan }: { label: string; nilai: string; catatan: string }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography sx={{ fontSize: '0.6875rem', color: MODERN.textMuted, letterSpacing: '.01em' }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: '0.8125rem', fontWeight: 700, color: MODERN.text, lineHeight: 1.35 }}>
        {nilai}
      </Typography>
      <Typography sx={{ fontSize: '0.6875rem', color: MODERN.textMuted, lineHeight: 1.4 }}>
        {catatan}
      </Typography>
    </Box>
  );
}
