import { useState } from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import { useQuery } from '@tanstack/react-query';
import { Alert } from '@mui/material';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernCard } from '../../components/modern/ModernCard';
import { ModernStatusChip } from '../../components/modern/ModernStatusChip';
import { type LegacyColumn } from '../../components/DataTable';
import { ModernTable } from '../../components/modern/ModernTable';
import { ModernRowButton } from '../../components/modern/ModernRowButton';
import { apiGet } from '../../api/client';
import { pesanGalat } from '../../lib/pesanGalat';
import { formatWaktuLokal } from '../../lib/formatWaktu';

// Re-export — dipakai test & halaman lain.
export { formatWaktuLokal };
import { AppLogDetailModal } from './AppLogDetailModal';

/**
 * Halaman App Logs (R16) — READ-ONLY.
 *
 * Menampilkan riwayat aktivitas aplikasi dari tabel `app_logs`: aksi,
 * tabel yang disentuh, request, danjejak audit. Modul ini **read-only**
 * (paritas legacy `xpagelog`) — tak ada tombol tambah/edit/hapus.
 *
 * Dua keputusan tampilan penting:
 * 1. **Waktu lokal** — `timestamp` dari server adalah ISO UTC; ditampilkan
 *    dalam zona `Asia/Jakarta` (WIB) supaya cocok dengan pembaca.
 * 2. **Payload dipotong di tabel** — `request_data` berisi payload API
 *    mentah yang memuat data pribadi peserta (NIK, email, alamat).
 *    Kolom tabel hanya menampilkan ringkasan; payload penuh dibuka lewat
 *    modal rincian.
 */

/** Bentuk baris log dari `GET /api/app_logs`. */
export interface AppLogRow {
  /** Id baris log. */
  id: number;
  /** Waktu ISO (UTC). */
  timestamp: string | null;
  /** Aksi (INSERT / UPDATE / DELETE). */
  action: string | null;
  /** Nama tabel yang disentuh. */
  table_name: string | null;
  /** Id baris yang disentuh. */
  record_id: string | null;
  /** Query SQL mentah (bila ada). */
  sql_query: string | null;
  /** Id user pelaku. */
  user_id: string | null;
  /** IP server. */
  server_ip: string | null;
  /** URL request. */
  request_url: string | null;
  /** Payload request (JSON mentah). */
  request_data: string | null;
}

/**
 * Ringkas payload request untuk ditampilkan di kolom tabel.
 *
 * PENTING: kolom tabel **tidak boleh** memuat data pribadi. `request_data`
 * adalah payload API mentah — memotong 60 karakter pertama tak cukup,
 * karena field sensitif (`nik`, `email`, `alamat`, `noelp`) bisa berada di
 * awal payload (payload `POST /api/siswa` memang diawali `id` & `nama`).
 *
 * Jadi ringkasan yang ditampilkan hanya **metadata non-sensitif**:
 * jumlah field & kunci-kunci field-nya (tanpa nilainya). Payload penuh
 * hanya muncul di modal rincian — di situ pengguna sudah
 * memverifikasi middleware & aksi spesifik.
 *
 * @param json Payload JSON mentah.
 */
export function ringkasPayload(json: string | null): string {
  if (!json) return '—';

  try {
    const data = JSON.parse(json) as unknown;

    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const kunci = Object.keys(data as Record<string, unknown>);
      if (kunci.length === 0) return '—';

      return `${kunci.length} field: ${kunci.slice(0, 5).join(', ')}${kunci.length > 5 ? '…' : ''}`;
    }

    return Array.isArray(data) ? `Array (${data.length} item)` : 'Objek';
  } catch {
    // Bukan JSON valid — jangan tampilkan mentah (bisa memuat data
    // pribadi). Cukup jenis datanya.
    return `Data (${json.length} karakter)`;
  }
}

/** Halaman App Logs. */
export function AppLogsPage() {
  const { t } = useI18n();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [sortField, setSortField] = useState<string | null>('timestamp');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [terpilih, setTerpilih] = useState<AppLogRow | null>(null);

  const logsQuery = useQuery({
    queryKey: ['app-logs', page, limit, sortField, sortDirection],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(limit));

      // `listAppLogs` di server HANYA bisa mengurutkan `timestamp`
      // (`logQuerySchema` tak punya `orderby`). Jadi `orderby` tak pernah
      // dikirim — kolom lain sengaja dibuat tak sortable, supaya user tak
      // mengira urutan berubah padahal server mengabaikan permintaannya.
      params.set('ordertype', sortDirection);

      // `apiGet<T>` sudah.unwrap `data` —Jadi generic-nya adalah bentuk
      // ARRAY, bukan objek `{ data, meta }`.
      const response = await apiGet<AppLogRow[]>(`/api/app_logs?${params.toString()}`);

      return {
        rows: response.data ?? [],
        // `meta.total` = jumlah baris di SELURUH hasil query (bukan cuma
        // halaman ini). Kalau server tak mengirim `meta`, jangan pakai
        // `rows.length` — itu cuma baris di halaman aktif, sehingga
        // subtitle "N baris tercatat" jadi menyesatkan.
        total: response.meta?.total ?? null,
      };
    },
  });

  const baris = logsQuery.data?.rows ?? [];
  const total = logsQuery.data?.total ?? null;

  const kolom: LegacyColumn<AppLogRow>[] = [
    {
      field: 'timestamp',
      header: 'Waktu',
      sortable: true,
      render: (row) => formatWaktuLokal(row.timestamp),
    },
    {
      field: 'action',
      header: 'Aksi',
      render: (row) => <ModernStatusChip value={row.action} />,
    },
    {
      field: 'table_name',
      header: 'Tabel',
      render: (row) => row.table_name ?? '—',
    },
    {
      field: 'record_id',
      header: 'Record',
      render: (row) => row.record_id ?? '—',
    },
    {
      field: 'user_id',
      header: 'User',
      render: (row) => row.user_id ?? '—',
    },
    {
      field: 'server_ip',
      header: 'IP',
      render: (row) => row.server_ip ?? '—',
    },
    {
      field: 'request_url',
      header: 'URL',
      render: (row) => row.request_url ?? '—',
    },
    {
      // Payload penuh hanya di modal — di tabel cukup ringkasan supaya
      // data pribadi (NIK, email, alamat) tak memenuhi layar.
      field: 'request_data',
      header: 'Rincian',
      render: (row) => ringkasPayload(row.request_data),
    },
  ];

  return (
    <ModernPage>
      <ModernPageHeader
        title={t('log.judul')}
        subtitle={t('log.sub')}
      />

      {logsQuery.error ? (
        <Alert severity="error" role="alert" sx={{ mb: '16px' }}>
          {pesanGalat(logsQuery.error, 'Gagal memuat log aplikasi')}
        </Alert>
      ) : null}

      <ModernCard
        title={t('log.riwayat')}
        subtitle={total === null ? undefined : t('log.riwayatSub', { total })}
        fullHeight
      >
        <ModernTable
          rows={baris}
          columns={kolom}
          total={total ?? baris.length}
          page={page}
          limit={limit}
          sortField={sortField}
          sortDirection={sortDirection}
          onPageChange={setPage}
          onLimitChange={(nilai) => {
            setLimit(nilai);
            setPage(1);
          }}
          onSortChange={(field, arah) => {
            setSortField(field);
            setSortDirection(arah);
            setPage(1);
          }}
          actionColumn={(row) => (
            <ModernRowButton
              icon="visibility"
              label="Lihat"
              ariaLabel={`Lihat rincian log ${row.id}`}
              onClick={() => setTerpilih(row)}
            />
          )}
          emptyText="Belum ada aktivitas"
          loading={logsQuery.isLoading}
        />
      </ModernCard>

      <AppLogDetailModal baris={terpilih} onClose={() => setTerpilih(null)} />
    </ModernPage>
  );
}
