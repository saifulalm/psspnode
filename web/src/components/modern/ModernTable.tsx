import type { ReactNode } from 'react';
import { Box, Skeleton } from '@mui/material';
import { MODERN, MODERN_SHADOW } from '../../theme/modernTokens';
import { ModernPagination } from './ModernPagination';
import type { LegacyColumn } from '../DataTable';

/**
 * Tabel data modern R11 — header abu terang uppercase, baris zebra halus,
 * hover, sort lewat `aria-sort` pada `columnheader`, empty-state berikon,
 * dan paginasi modern di kaki tabel.
 *
 * API sengaja selaras dengan `DataTable` legacy (tipe kolom dipakai ulang)
 * supaya migrasi halaman hanya mengganti komponen, bukan logika data.
 */

/** Definisi kolom — tipe sama dengan kolom legacy. */
export type ModernColumn<T> = LegacyColumn<T>;

/** Props ModernTable. */
export interface ModernTableProps<T extends { id: number | string }> {
  /** Baris data. */
  rows: T[];
  /** Definisi kolom. */
  columns: ModernColumn<T>[];
  /** Jumlah baris total. */
  total: number;
  /** Halaman aktif (1-based). */
  page: number;
  /** Jumlah baris per halaman. */
  limit: number;
  /** Kolom yang sedang diurutkan. */
  sortField?: string | null;
  /** Arah sorting aktif. */
  sortDirection?: 'asc' | 'desc';
  /** Ubah halaman. */
  onPageChange: (page: number) => void;
  /** Ubah baris per halaman. */
  onLimitChange: (limit: number) => void;
  /** Kata benda ringkasan paginasi (mis. `siswa`). */
  itemLabel?: string;
  /** Ubah sorting. */
  onSortChange: (field: string, direction: 'asc' | 'desc') => void;
  /** Kolom aksi (ikon per baris). */
  actionColumn?: ReactNode | ((row: T) => ReactNode);
  /** Judul kolom aksi (mis. "AKSI"). Default kosong. */
  actionHeader?: string;
  /** Konten di atas tabel (mis. tombol Tambah). */
  toolbar?: ReactNode;
  /** Pesan saat data kosong. */
  emptyText?: string;
  /** Galat saat pemuatan. */
  error?: string;
  /** Coba muat ulang setelah galat (menampilkan tombol "Coba lagi"). */
  onRetry?: () => void;
  /** Data sedang dimuat? */
  loading?: boolean;
  /** Dipanggil saat baris diklik (membuka detail). */
  onRowClick?: (row: T) => void;
  /** Sembunyikan border/shadow luar — dipakai saat dibungkus `ModernCard`. */
  flat?: boolean;
}

/**
 * Render isi sel — node statis atau fungsi per baris.
 *
 * @param content Konten kolom.
 * @param row Baris data.
 */
function renderCell<T>(content: ReactNode | ((row: T) => ReactNode), row: T): ReactNode {
  return typeof content === 'function'
    ? (content as (r: T) => ReactNode)(row)
    : content;
}

/**
 * Tabel data modern.
 *
 * @param props Props ModernTable.
 */
export function ModernTable<T extends { id: number | string }>({
  rows,
  columns,
  total,
  page,
  limit,
  sortField,
  sortDirection,
  onPageChange,
  onLimitChange,
  itemLabel,
  onSortChange,
  actionColumn,
  actionHeader,
  toolbar,
  emptyText = 'Tidak ada data',
  error,
  onRetry,
  loading = false,
  onRowClick,
  flat = false,
}: ModernTableProps<T>) {
  /** Urutkan kolom — arah berbalik bila kolom yang sama aktif. */
  const urutkan = (field: string) => {
    onSortChange(field, sortField === field && sortDirection === 'asc' ? 'desc' : 'asc');
  };

  const jumlahKolom = columns.length + (actionColumn ? 1 : 0);

  return (
    <Box
      sx={{
        background: MODERN.surface,
        border: flat ? 'none' : `1px solid ${MODERN.border}`,
        borderRadius: flat ? 0 : `${MODERN.radius.card}px`,
        boxShadow: flat ? 'none' : MODERN_SHADOW.sm,
        overflow: 'hidden',
        // Margin negatif mengikat tabel ke tepi kartu induk (padding 16px).
        mx: flat ? '-16px' : 0,
        mb: flat ? '-16px' : 0,
      }}
    >
      {toolbar ? (
        <Box sx={{ display: 'flex', gap: '8px', alignItems: 'center', p: '12px 16px', borderBottom: `1px solid ${MODERN.border}` }}>
          {toolbar}
        </Box>
      ) : null}

      {error ? (
        <Box
          role="alert"
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            p: '12px 16px',
            fontSize: '0.875rem',
            color: MODERN.danger,
            background: MODERN.dangerLight,
            borderBottom: `1px solid ${MODERN.border}`,
          }}
        >
          <span>{error}</span>
          {onRetry ? (
            <Box
              component="button"
              type="button"
              onClick={onRetry}
              sx={{
                flexShrink: 0,
                border: `1px solid ${MODERN.danger}`,
                background: MODERN.surface,
                color: MODERN.danger,
                fontSize: '0.8125rem',
                fontWeight: 600,
                px: '10px',
                py: '4px',
                borderRadius: '6px',
                cursor: 'pointer',
                '&:focus-visible': { outline: `2px solid ${MODERN.danger}`, outlineOffset: 2 },
              }}
            >
              Coba lagi
            </Box>
          ) : null}
        </Box>
      ) : null}

      {/* `maxHeight` + `overflow: auto` membuat `position: sticky` pada
          header benar-benar menempel saat tabel digulir vertikal. Tanpa
          batas tinggi, sticky hanya bekerja relatif terhadap sumbu X. */}
      <Box sx={{ overflowX: 'auto', overflowY: 'auto', maxHeight: '60vh' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
          <thead style={{ background: MODERN.surfaceMuted }}>
            <tr>
              {columns.map((column) => {
                const aktif = sortField === column.field;
                return (
                  <th
                    key={column.field}
                    role="columnheader"
                    aria-sort={aktif ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}
                    tabIndex={column.sortable ? 0 : undefined}
                    onClick={column.sortable ? () => urutkan(column.field) : undefined}
                    onKeyDown={
                      column.sortable
                        ? (event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              urutkan(column.field);
                            }
                          }
                        : undefined
                    }
                    style={{
                      textAlign: 'left',
                      padding: '10px 16px',
                      width: column.width,
                      minWidth: column.width,
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                      color: MODERN.textMuted,
                      borderBottom: `1px solid ${MODERN.border}`,
                      whiteSpace: 'nowrap',
                      cursor: column.sortable ? 'pointer' : 'default',
                      userSelect: 'none',
                      position: 'sticky',
                      top: 0,
                      zIndex: 1,
                    }}
                  >
                    {column.sortable ? (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          urutkan(column.field);
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 2,
                          background: 'transparent',
                          border: 0,
                          padding: 0,
                          margin: 0,
                          font: 'inherit',
                          letterSpacing: 'inherit',
                          textTransform: 'inherit',
                          color: 'inherit',
                          cursor: 'pointer',
                        }}
                      >
                        {column.header}
                        <span
                          className="material-icons"
                          aria-hidden="true"
                          style={{ fontSize: 16, opacity: aktif ? 1 : 0.45 }}
                        >
                          {aktif && sortDirection === 'desc' ? 'arrow_drop_up' : 'arrow_drop_down'}
                        </span>
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
              {actionColumn ? (
                <th
                  style={{
                    padding: '10px 12px',
                    borderBottom: `1px solid ${MODERN.border}`,
                    textAlign: 'left',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    color: MODERN.textMuted,
                    whiteSpace: 'nowrap',
                    position: 'sticky',
                    top: 0,
                    zIndex: 1,
                  }}
                >
                  {actionHeader ?? ''}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={row.id}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
                tabIndex={onRowClick ? 0 : undefined}
                style={{
                  background: index % 2 === 1 ? MODERN.surfaceMuted : MODERN.surface,
                  cursor: onRowClick ? 'pointer' : 'default',
                  outline: 'none',
                }}
                onMouseEnter={(event) => {
                  (event.currentTarget as HTMLTableRowElement).style.background = MODERN.hover;
                }}
                onMouseLeave={(event) => {
                  (event.currentTarget as HTMLTableRowElement).style.background =
                    index % 2 === 1 ? MODERN.surfaceMuted : MODERN.surface;
                }}
              >
                {columns.map((column) => {
                  const isi = column.render
                    ? column.render(row)
                    : String((row as Record<string, unknown>)[column.field] ?? '');
                  return (
                    <td
                      key={column.field}
                      title={typeof isi === 'string' ? isi : undefined}
                      style={{
                        padding: '10px 16px',
                        borderBottom: `1px solid ${MODERN.rowDivider}`,
                        color: MODERN.textTable,
                        maxWidth: 260,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {isi}
                    </td>
                  );
                })}
                {actionColumn ? (
                  <td
                    style={{
                      padding: '10px 12px',
                      borderBottom: `1px solid ${MODERN.rowDivider}`,
                      color: MODERN.textTable,
                      whiteSpace: 'nowrap',
                    }}
                    onClick={(event) => event.stopPropagation()}
                  >
                    {renderCell(actionColumn, row)}
                  </td>
                ) : null}
              </tr>
            ))}

            {/* Skeleton saat muat awal: menjaga tinggi tabel agar tidak
                melompat ketika data tiba. */}
            {loading && rows.length === 0
              ? [0, 1, 2, 3, 4, 5].map((baris) => (
                  <tr key={`skeleton-${baris}`} aria-hidden="true">
                    {Array.from({ length: jumlahKolom }).map((_, kolom) => (
                      <td
                        key={kolom}
                        style={{
                          padding: '14px 16px',
                          borderBottom: `1px solid ${MODERN.rowDivider}`,
                        }}
                      >
                        <Skeleton width={kolom === 0 ? '68%' : '48%'} height={16} />
                      </td>
                    ))}
                  </tr>
                ))
              : null}

            {rows.length === 0 && !loading ? (
              <tr>
                <td colSpan={jumlahKolom} style={{ padding: '32px 16px', textAlign: 'center', borderBottom: `1px solid ${MODERN.rowDivider}` }}>
                  {/*
                   * PENTING: `display: block` BREAKS Material Icons.
                   * Font ikon membentuk ligature glyph lewat
                   * `font-feature-settings: 'liga'` + `inline-flex`.
                   * Dengan `display: block`, teks "inbox" dirender penuh
                   * dan lebarnya melebar jadi >1em (terukur 1108px untuk
                   * fontSize 28px) — ikon jadi kotak kosong berisi kata.
                   * Karena itu span dibungkus Box flex dan `display`
                   *-nya dibiarkan default dari stylesheet.
                   */}
                  <Box
                    sx={{
                      display: 'flex',
                      justifyContent: 'center',
                      marginBottom: '4px',
                      color: MODERN.textMuted,
                    }}
                  >
                    <span className="material-icons" aria-hidden="true" style={{ fontSize: 28 }}>
                      inbox
                    </span>
                  </Box>
                  <span style={{ fontSize: '0.875rem', color: MODERN.textMuted }}>{emptyText}</span>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </Box>

      {loading ? (
        <Box sx={{ px: '16px', py: '8px', fontSize: '0.8125rem', color: MODERN.textMuted, borderTop: `1px solid ${MODERN.border}` }}>
          Memuat data…
        </Box>
      ) : null}

      <ModernPagination
        page={page}
        limit={limit}
        total={total}
        onPageChange={onPageChange}
        onLimitChange={onLimitChange}
        itemLabel={itemLabel}
      />
    </Box>
  );
}
