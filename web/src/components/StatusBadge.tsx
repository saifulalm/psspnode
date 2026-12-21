import { LEGACY } from '../theme/legacyTokens';

/**
 * Badge status legacy.
 *
 * Replika markup `<span class="badge badge-danger">` / `badge-primary` /
 * `badge-success` pada `app/views/partials/beasiswa/list.php`.
 *
 * Nilai di luar daftar tidak dirender — legacy hanya memuat badge untuk
 * "Tidak Aktif", "Aktif", dan "Wisuda".
 */

/** Props StatusBadge. */
export interface StatusBadgeProps {
  /** Nilai status, mis. "Aktif" / "Wisuda" / "Tidak Aktif". */
  value: string | null;
}

/** Peta status → kelas badge + warna latar. */
const PETA: Record<string, { kelas: string; warna: string }> = {
  Aktif: { kelas: 'badge-primary', warna: LEGACY.primary },
  Wisuda: { kelas: 'badge-success', warna: LEGACY.success },
  'Tidak Aktif': { kelas: 'badge-danger', warna: LEGACY.danger },
};

/**
 * Badge status.
 *
 * @param props Props StatusBadge.
 */
export function StatusBadge({ value }: StatusBadgeProps) {
  if (!value) return null;

  const entry = PETA[value];
  if (!entry) return null;

  return (
    <span
      className={`badge ${entry.kelas}`}
      style={{
        display: 'inline-block',
        padding: '0.25em 0.4em',
        // 75% relatif menyusut ke 10.5px pada parent 14px — pakai 12px absolut.
        fontSize: '12px',
        fontWeight: 700,
        lineHeight: 1,
        textAlign: 'center',
        whiteSpace: 'nowrap',
        verticalAlign: 'baseline',
        borderRadius: '0.25rem',
        background: entry.warna,
        color: '#fff',
      }}
    >
      {value}
    </span>
  );
}
