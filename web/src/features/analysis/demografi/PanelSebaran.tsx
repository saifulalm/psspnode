import { Box } from '@mui/material';
import { MODERN } from '../../../theme/modernTokens';
import { Panel, BarisSebaran } from './komponenDemografi';
import type { SebaranItem } from './demografiData';

/**
 * Panel sebaran demografi — jenjang, gender, provinsi.
 *
 * Ketiganya memakai komponen yang sama (baris label + bar + angka) karena
 * strukturnya sama: label + total + porsi. Yang membedakan cuma warna
 * aksen dan satuan (lihat `catatan` tiap panel).
 *
 * @param judul    Judul panel.
 * @param catatan  Kalimat satuan/caveat.
 * @param daftar   Baris sebaran.
 * @param warna    Aksen bar.
 * @param kosong   Pesan saat data kosong.
 */
export function PanelSebaran({
  judul,
  catatan,
  daftar,
  warna = MODERN.primary,
  kosong,
  testId,
}: {
  judul: string;
  catatan?: string;
  daftar: SebaranItem[];
  warna?: string;
  kosong: string;
  testId?: string;
}) {
  return (
    <Panel judul={judul} catatan={catatan} testId={testId}>
      {daftar.length === 0 ? (
        <Box sx={{ fontSize: 12.5, color: MODERN.textMuted }}>{kosong}</Box>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {daftar.map((item) => (
            <BarisSebaran
              key={item.label}
              label={item.label}
              total={item.total}
              porsi={item.porsi}
              warna={warna}
            />
          ))}
        </Box>
      )}
    </Panel>
  );
}
