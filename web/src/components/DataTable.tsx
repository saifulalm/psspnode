import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { LEGACY, LEGACY_GRADIENT, LEGACY_SIZE } from '../theme/legacyTokens';
import { LegacyPagination } from './LegacyPagination';

/**
 * Tabel data gaya legacy.
 *
 * Replika markup `table.table.table-hover.table-striped.table-sm.text-left
 * .table-bordered` pada `app/views/partials/siswa/list.php` — bukan MUI
 * DataGrid. Perbedaan visual yang diperiksa:
 * - header tabel memakai gradien `.bg-primary` + teks putih,
 * - padding sel 4.8px, font 16px,
 * - baris ganjil `rgba(0,0,0,.05)`, hover `rgba(0,0,0,.075)`,
 * - pembungkus `.table-responsive`.
 */

/** Definisi kolom tabel legacy. */
export interface LegacyColumn<T> {
  /** Kunci kolom, juga nama field sorting yang dikirim ke server. */
  field: string;
  /** Label header kolom. */
  header: string;
  /** Kolom bisa diurutkan? */
  sortable?: boolean;
  /** Render isi sel. Default: nilai mentah `row[field]`. */
  render?: (row: T) => ReactNode;
  /** Lebar kolom (px). */
  width?: number;
}

/** Props DataTable. */
export interface DataTableProps<T extends { id: number | string }> {
  /** Baris data. */
  rows: T[];
  /** Definisi kolom. */
  columns: LegacyColumn<T>[];
  /** Jumlah baris total. */
  total: number;
  /** Halaman aktif (1-based). */
  page: number;
  /** Jumlah baris per halaman. */
  limit: number;
  /** Kolom yang sedang diurutkan (field). */
  sortField?: string | null;
  /** Arah sorting aktif. */
  sortDirection?: 'asc' | 'desc';
  /** Ubah halaman. */
  onPageChange: (page: number) => void;
  /** Ubah jumlah baris per halaman. */
  onLimitChange: (limit: number) => void;
  /** Ubah sorting — dipanggil dengan field & arah baru. */
  onSortChange: (field: string, direction: 'asc' | 'desc') => void;
  /** Kolom aksi — dirender sebagai kolom pertama (kelas `td-btn`). */
  actionColumn?: ReactNode | ((row: T) => ReactNode);
  /** Kolom checkbox bulk-select — dirender sebagai kolom kedua. */
  selectionColumn?: ReactNode | ((row: T) => ReactNode);
  /** Konten di atas tabel (mis. tombol "Tambah"). */
  toolbar?: ReactNode;
  /** Pesan saat data kosong. */
  emptyText?: string;
  /** Galat saat pemuatan data. */
  error?: string;
  /** Data sedang dimuat? */
  loading?: boolean;
}

/**
 * Render isi sel — konten boleh berupa node statis atau fungsi per baris.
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
 * Tabel data gaya legacy.
 *
 * @param props Props DataTable.
 */
export function DataTable<T extends { id: number | string }>({
  rows,
  columns,
  total,
  page,
  limit,
  sortField,
  sortDirection,
  onPageChange,
  onLimitChange,
  onSortChange,
  actionColumn,
  selectionColumn,
  toolbar,
  emptyText = 'No record found',
  error,
  loading = false,
}: DataTableProps<T>) {
  return (
    <Box>
      {toolbar}

      {error ? (
        <Box role="alert" sx={{ p: 2, color: LEGACY.danger }}>
          {error}
        </Box>
      ) : null}

      <Box
        className="table-responsive"
        sx={{
          overflowX: 'auto',
          // Striping & hover gaya `.table-striped.table-hover` BS4.
          '& tbody tr:nth-child(odd)': { background: 'rgba(0,0,0,.05)' },
          '& tbody tr:hover': { background: 'rgba(0,0,0,.075)' },
        }}
      >
        <table
          className="table table-hover table-striped table-sm text-left table-bordered"
          style={{ width: '100%', borderCollapse: 'collapse', fontSize: '1rem' }}
        >
          <thead
            className="table-header bg-primary text-white"
            style={{ background: LEGACY_GRADIENT.primary, color: '#fff' }}
          >
            <tr>
              {actionColumn ? (
                <th
                  className="td-btn"
                  style={{ width: 50, border: `1px solid ${LEGACY.border}` }}
                />
              ) : null}
              {selectionColumn ? (
                <th
                  className="td-check"
                  style={{ width: 40, border: `1px solid ${LEGACY.border}` }}
                />
              ) : null}
              {columns.map((column) => (
                <th
                  key={column.field}
                  className={sortField === column.field ? 'sortedby' : undefined}
                  style={{
                    color: '#fff',
                    padding: LEGACY_SIZE.tableCellPadding,
                    width: column.width,
                    // `.table-bordered` legacy memberi border pada `th` juga —
                    // tanpa ini header tabel kehilangan pemisah vertikal.
                    border: `1px solid ${LEGACY.border}`,
                  }}
                >
                  {column.sortable ? (
                    <button
                      type="button"
                      className="th-sort-link"
                      onClick={() =>
                        onSortChange(
                          column.field,
                          sortField === column.field && sortDirection === 'asc' ? 'desc' : 'asc',
                        )
                      }
                      style={{
                        background: 'none',
                        border: 0,
                        padding: 0,
                        cursor: 'pointer',
                        color: '#fff',
                        font: 'inherit',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                      }}
                    >
                      {column.header}
                      <span className="sort-icon material-icons" style={{ fontSize: 18 }}>
                        {sortField === column.field && sortDirection === 'desc'
                          ? 'arrow_drop_up'
                          : 'arrow_drop_down'}
                      </span>
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody
            style={{
              // Striping & hover gaya `.table-striped.table-hover` BS4.
              background: 'transparent',
            }}
            className="page-data"
          >
            {rows.map((row) => (
              <tr key={row.id} style={{ background: 'transparent' }}>
                {actionColumn ? (
                  <td
                    className="page-list-action td-btn"
                    style={{
                      padding: LEGACY_SIZE.tableCellPadding,
                      border: `1px solid ${LEGACY.border}`,
                    }}
                  >
                    {renderCell(actionColumn, row)}
                  </td>
                ) : null}
                {selectionColumn ? (
                  <td
                    className="td-check"
                    style={{
                      padding: LEGACY_SIZE.tableCellPadding,
                      border: `1px solid ${LEGACY.border}`,
                    }}
                  >
                    {renderCell(selectionColumn, row)}
                  </td>
                ) : null}
                {columns.map((column) => (
                  <td
                    key={column.field}
                    style={{
                      padding: LEGACY_SIZE.tableCellPadding,
                      border: `1px solid ${LEGACY.border}`,
                    }}
                  >
                    {column.render
                      ? column.render(row)
                      : String((row as Record<string, unknown>)[column.field] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        {rows.length === 0 ? (
          <h4
            className="bg-light text-center border-top text-muted animated bounce p-3"
            style={{
              margin: 0,
              fontWeight: 400,
              background: LEGACY.light,
              color: LEGACY.bodyTextMuted,
              padding: '16px',
              textAlign: 'center',
            }}
          >
            <span className="material-icons" style={{ fontSize: 18, verticalAlign: 'middle' }}>
              block
            </span>{' '}
            {emptyText}
          </h4>
        ) : null}
      </Box>

      {loading ? (
        <Box sx={{ textAlign: 'center', py: 2, color: LEGACY.bodyTextMuted }}>Loading...</Box>
      ) : null}

      <LegacyPagination
        page={page}
        limit={limit}
        total={total}
        onPageChange={onPageChange}
        onLimitChange={onLimitChange}
      />
    </Box>
  );
}
