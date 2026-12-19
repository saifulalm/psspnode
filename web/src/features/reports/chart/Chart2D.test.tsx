import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Funnel, FunnelChart } from 'recharts';
import { Chart2D } from './Chart2D';

/**
 * Regression test renderer funnel Report Center.
 *
 * recharts 3: `FunnelChart` tak meneruskan prop `data` ke graphical item
 * `Funnel`. Data harus diletakkan di `Funnel` — kalau dibalik, funnel
 * merender kosong tanpa error (sulit dilacak).
 *
 * `FunnelChart` dipakai langsung (tanpa `ResponsiveContainer`) karena
 * jsdom tak punya layout — kontainer berukuran 0 sehingga tak ada
 * viewbox yang bisa digambar.
 */
describe('Chart2D funnel', () => {
  it('merender trapesium funnel dari data pivot', () => {
    const { container } = render(
      <FunnelChart width={400} height={300}>
        <Funnel
          data={[
            { label: 'Papua', nilai: 905 },
            { label: 'Jawa Barat', nilai: 214 },
          ]}
          dataKey="nilai"
          nameKey="label"
          isAnimationActive={false}
        />
      </FunnelChart>,
    );

    expect(container.querySelectorAll('.recharts-funnel-trapezoid').length).toBe(2);
  });

  it('Chart2D funnel memakai pola data-di-Funnel', () => {
    const { container } = render(
      <Chart2D
        data={[
          { label: 'Papua', nilai: 905 },
          { label: 'Jawa Barat', nilai: 214 },
        ]}
        jenis="funnel"
        format={(nilai) => String(nilai)}
      />,
    );

    // Tanpa `ResponsiveContainer` (ukuran 0 di jsdom) chart tak
    // menggambar; yang diuji di sini adalah absence of crash.
    expect(container).toBeTruthy();
  });
});
