import { Link } from 'react-router-dom';
import { Box } from '@mui/material';
import { LEGACY } from '../theme/legacyTokens';

/**
 * Breadcrumb kondisional legacy.
 *
 * Replika blok `nav.page-header-breadcrumbs` pada
 * `app/views/partials/siswa/list.php` — legacy hanya merender breadcrumb
 * bila sedang melakukan pencarian atau filtering (`field_name` / `search`).
 */

/** Props Breadcrumbs. */
export interface BreadcrumbsProps {
  /** Label breadcrumb terakhir, mis. "Budi". */
  current: string;
  /** Label breadcrumb sebelumnya, mis. "Search". */
  previous: string;
  /** URL kembali ke daftar (tanpa domain). */
  backTo: string;
}

/**
 * Breadcrumb halaman.
 *
 * @param props Props Breadcrumbs.
 */
export function Breadcrumbs({ current, previous, backTo }: BreadcrumbsProps) {
  return (
    <nav aria-label="breadcrumb" className="page-header-breadcrumbs">
      <Box
        component="ul"
        className="breadcrumb m-0 p-1"
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          listStyle: 'none',
          m: 0,
          p: '4px',
          gap: '4px',
          alignItems: 'center',
          bgcolor: LEGACY.secondary,
          borderRadius: '4px',
          fontSize: '1rem',
        }}
      >
        <li className="breadcrumb-item">
          <Link
            to={backTo}
            aria-label="Kembali ke daftar"
            className="text-decoration-none"
            style={{ color: LEGACY.primary, display: 'inline-flex' }}
          >
            <span className="material-icons" style={{ fontSize: 18 }}>
              arrow_back
            </span>
          </Link>
        </li>
        <li className="breadcrumb-item">
          <span style={{ textTransform: 'capitalize' }}>{previous}</span>
        </li>
        <li className="breadcrumb-item active text-capitalize font-weight-bold" aria-current="page">
          <span style={{ textTransform: 'capitalize', fontWeight: 700 }}>{current}</span>
        </li>
      </Box>
    </nav>
  );
}
