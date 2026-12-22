import { Box } from '@mui/material';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import AccountBalanceOutlinedIcon from '@mui/icons-material/AccountBalanceOutlined';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import LocationCityOutlinedIcon from '@mui/icons-material/LocationCityOutlined';
import TrendingUpOutlinedIcon from '@mui/icons-material/TrendingUpOutlined';
import TrendingDownOutlinedIcon from '@mui/icons-material/TrendingDownOutlined';
import { MODERN } from '../../../theme/modernTokens';
import { KartuKpi } from './komponenDemografi';
import type { DemografiKpi, FilterDemografi } from './demografiData';
import type { KunciTerjemah } from '../../../i18n/kamus';

/**
 * Baris 5 KPI ringkasan dashboard.
 *
 * Angka diambil dari payload satu request — tak ada permintaan terpisah per
 * kartu, jadi semua kartu pasti konsisten satu sama lain.
 *
 * @param kpi    Angka kunci dari server.
 * @param t      Fungsi terjemah.
 * @param format Pemformatters angka (locale-aware).
 */
export function KpiRingkasan({
  kpi,
  t,
  format,
  filter,
  onSaring,
}: {
  kpi: DemografiKpi;
  t: (kunci: KunciTerjemah, vars?: Record<string, string | number>) => string;
  format: (nilai: number) => string;
  filter?: FilterDemografi;
  onSaring?: (kunci: keyof FilterDemografi, nilai: string | number | undefined) => void;
}) {
  const pertumbuhan = kpi.pertumbuhanTahun;

  /**
   * Drill-down: gulir ke panel rincian yang relevan.
   *
   * Panel target memakai `data-testid` yang sudah ada; kita gulir ke elemen
   * itu lalu beri kilau singkat supaya mata tahu ke mana harus melihat.
   */
  const gulirKe = (testId: string) => {
    const el = document.querySelector(`[data-testid="${testId}"]`);
    if (!el) return;
    // jsdom (unit test) tak punya scrollIntoView — jangan sampai melempar.
    el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    el.animate?.(
      [
        { outline: '2px solid transparent', outlineOffset: '0px' },
        { outline: `2px solid ${MODERN.primary}`, outlineOffset: '4px' },
        { outline: '2px solid transparent', outlineOffset: '0px' },
      ],
      { duration: 1200, easing: 'ease-out' },
    );
  };

  // Pertumbuhan ditampilkan sebagai ANGKA ABSOLUT + delta, bukan persentase.
  // Persentase atas basis 1 peserta (−91 %) secara teknik benar tapi
  // menyesatkan — lihat spec §7.
  const catatanPertumbuhan = pertumbuhan
    ? t('demografi.kpi.pertumbuhanCatatan', {
        tahun: pertumbuhan.tahun,
        nilai: format(pertumbuhan.nilai),
        delta: `${pertumbuhan.delta > 0 ? '+' : ''}${format(pertumbuhan.delta)}`,
      })
    : t('demografi.kpi.pertumbuhanKosong');

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: 'repeat(2, minmax(0, 1fr))',
          md: 'repeat(3, minmax(0, 1fr))',
          lg: 'repeat(5, minmax(0, 1fr))',
        },
        gap: '16px',
      }}
    >
      <KartuKpi
        label={t('demografi.kpi.penerima')}
        nilai={format(kpi.penerimaBeasiswa)}
        catatan={t('demografi.kpi.penerimaCatatan', {
          baris: format(kpi.barisBeasiswa),
        })}
        aksen={MODERN.primary}
        ikon={<GroupsOutlinedIcon />}
        onClick={() => gulirKe('panel-jenjang')}
      />
      <KartuKpi
        label={t('demografi.kpi.negara')}
        nilai={format(kpi.negaraTujuan)}
        catatan={t('demografi.kpi.negaraCatatan')}
        aksen={MODERN.teal}
        ikon={<PublicOutlinedIcon />}
        onClick={() => gulirKe('peta-negara')}
      />
      <KartuKpi
        label={t('demografi.kpi.universitas')}
        nilai={format(kpi.universitas)}
        catatan={t('demografi.kpi.universitasCatatan')}
        aksen={MODERN.violet}
        ikon={<AccountBalanceOutlinedIcon />}
        onClick={() => gulirKe('panel-ipk')}
      />
      <KartuKpi
        label={t('demografi.kpi.provinsi')}
        nilai={format(kpi.provinsiAsal)}
        catatan={catatanPertumbuhan}
        aksen={MODERN.warning}
        ikon={<MapOutlinedIcon />}
        onClick={() => gulirKe('panel-provinsi')}
      />
      <KartuKpi
        label={t('demografi.kpi.daerah')}
        nilai={format(kpi.asalDaerah)}
        catatan={t('demografi.kpi.daerahCatatan')}
        aksen={
          pertumbuhan && pertumbuhan.delta < 0 ? MODERN.danger : MODERN.success
        }
        ikon={
          pertumbuhan && pertumbuhan.delta < 0 ? (
            <TrendingDownOutlinedIcon />
          ) : (
            <TrendingUpOutlinedIcon />
          )
        }
        onClick={() => gulirKe('peta-kabkota')}
      />
    </Box>
  );
}

/** Ikon wilayah — dipakai ulang di KPI daerah. */
export const IkonDaerah = LocationCityOutlinedIcon;
