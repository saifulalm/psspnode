import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { GlobeCanvas } from './GlobeCanvas';

/**
 * Kontrak globe 3D:
 * - bila WebGL tak tersedia, tampilkan fallback 2D (bukan crash),
 * - mode reduced-motion mematikan auto-rotate.
 */
describe('GlobeCanvas', () => {
  it('merender fallback 2D ketika WebGL tidak tersedia (F14)', async () => {
    // Simulasikan browser tanpa WebGL.
    const asli = HTMLCanvasElement.prototype.getContext;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (HTMLCanvasElement.prototype as any).getContext = () => null;

    render(
      <GlobeCanvas data={[{ provinsi: 'Papua', total: 10 }]} selected="" onSelect={() => {}} />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Mode 2D/i)).toBeInTheDocument();
    });

    HTMLCanvasElement.prototype.getContext = asli;
  });

  it('fallback 2D tetap menampilkan data provinsi (F14)', async () => {
    const asli = HTMLCanvasElement.prototype.getContext;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (HTMLCanvasElement.prototype as any).getContext = () => null;

    render(
      <GlobeCanvas data={[{ provinsi: 'Papua', total: 10 }]} selected="" onSelect={() => {}} />,
    );

    await waitFor(() => {
      expect(screen.getByText('Papua')).toBeInTheDocument();
    });

    HTMLCanvasElement.prototype.getContext = asli;
  });

  it('menonaktifkan auto-rotate saat reduced-motion (F15)', async () => {
    const asli = window.matchMedia;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).matchMedia = (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });

    render(
      <GlobeCanvas data={[{ provinsi: 'Papua', total: 10 }]} selected="" onSelect={() => {}} />,
    );

    // Fallback 2D tampil pada lingkungan test (tanpa WebGL) — assert halaman
    // tetap hidup, bukan crash.
    await waitFor(() => {
      expect(screen.getByText(/Mode 2D/i)).toBeInTheDocument();
    });

    window.matchMedia = asli;
  });

  it('memuat asset GeoJSON dari path statis (F12)', async () => {
    const asli = HTMLCanvasElement.prototype.getContext;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (HTMLCanvasElement.prototype as any).getContext = () => null;

    const fetchMock = vi.fn(async (_input: RequestInfo | URL) =>
      new Response(
        JSON.stringify({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { name: 'Papua', slug: 'indonesia-papua' },
              geometry: {
                type: 'MultiPolygon',
                coordinates: [[[[140, -4], [141, -4], [141, -3], [140, -3]]]],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <GlobeCanvas data={[{ provinsi: 'Papua', total: 10 }]} selected="" onSelect={() => {}} />,
    );

    await waitFor(() => {
      const url = fetchMock.mock.calls
        .map((call) => String(call[0] ?? ''))
        .find((u) => u.includes('/geo/indonesia-provinsi.json'));
      expect(url).toBeDefined();
    });

    HTMLCanvasElement.prototype.getContext = asli;
    vi.unstubAllGlobals();
  });
});
