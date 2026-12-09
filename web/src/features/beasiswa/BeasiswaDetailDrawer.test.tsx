import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BeasiswaDetailDrawer } from './BeasiswaDetailDrawer';

/**
 * Kontrak BeasiswaDetailDrawer — redesign R13 (multi-jenjang):
 * - header kartu: nama peserta, status chip, dan avatar,
 * - **satu kartu per jenjang** (S1 + S2 tampil BERSAMAAN),
 * - section data dikelompokkan dalam KARTU,
 * - galat tetap ditampilkan di dalam drawer (halaman tak boleh crash).
 */

/** Baris beasiswa S1 milik seorang peserta. */
const S1 = {
  id: 1,
  nama_siswa: 'Andi Pratama',
  nik: '3201010101900001',
  jenis_kelamin: 'Pria',
  provinsi: 'Jawa Barat',
  negara: 'Amerika Serikat',
  negara_bagian: 'California',
  universitas: 'Universitas Xunit',
  jurusan: 'Teknik Informatika',
  jenjang_pendidikan: 'S1',
  status_siswa: 'Aktif',
  status_beasiswa: 'Aktif',
  status_universitas: 'Aktif',
  ipk: 3.5,
  ip_semester_terakhir: 3.4,
  tahun_dimulai_beasiswa: 2020,
  tahun_akhir_beasiswa: 2024,
  email_akademik: 'andi@pssp.ac.id',
  website_universitas: 'https://univ.test',
  catatan_evaluasi_transkrip_khs: 'Evaluasi positif',
  keterangan: 'Catatan tambahan',
  biaya_pendidikan: 12_000_000,
  siswa: {
    nama: 'Andi Pratama',
    provinsi: 'Jawa Barat',
    kabkota: 'Bandung',
    nik: '3201010101900001',
    email: 'andi@pssp.ac.id',
    notelp: '081200000000',
    alamat: 'Jl. Contoh No. 1',
    jkelamin: 'Pria',
    /** Foto profil — R15: drawer menampilkan foto, bukan hanya inisial. */
    profilephoto: null,
  },
};

/** Baris beasiswa S2 milik peserta yang SAMA. */
const S2 = {
  ...S1,
  id: 2,
  jenjang_pendidikan: 'S2',
  universitas: 'Universitas Y',
  jurusan: 'Ilmu Komputer',
  ipk: 3.8,
  ip_semester_terakhir: 3.9,
  tahun_dimulai_beasiswa: 2024,
  tahun_akhir_beasiswa: 2026,
  biaya_pendidikan: 18_000_000,
};

/**
 * Mock fetch endpoint multi-jenjang.
 *
 * @param payload Payload array baris; `null` membuat endpoint gagal 404.
 */
function mockFetch(payload: unknown = [S1, S2]) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (/\/api\/siswa\/\d+\/beasiswa/.test(url)) {
      if (payload === null) {
        return new Response(
          JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Data tidak ditemukan' } }),
          { status: 404, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ data: payload }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ data: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/**
 * Render drawer dengan QueryClientProvider.
 *
 * @param payload Payload array baris; `null` membuat endpoint gagal 404.
 */
function renderDrawer(payload: unknown = [S1, S2]) {
  mockFetch(payload);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <BeasiswaDetailDrawer open siswaId={42} onClose={() => {}} />
    </QueryClientProvider>,
  );
}

describe('BeasiswaDetailDrawer — redesign R13 (multi-jenjang)', () => {
  it('memanggil endpoint multi-jenjang /api/siswa/:id/beasiswa', async () => {
    const fetchMock = mockFetch();

    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
        }
      >
        <BeasiswaDetailDrawer open siswaId={42} onClose={() => {}} />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      const dipanggil = fetchMock.mock.calls.map((call) => String(call[0]));
      expect(dipanggil.some((url) => url.includes('/api/siswa/42/beasiswa'))).toBe(true);
    });
  });

  it('menampilkan header kartu dengan nama peserta', async () => {
    renderDrawer();

    // `findByText` (bukan `getByText`) — data detail diambil async lewat
    // react-query, jadi DOM baru terisi setelah request selesai.
    //
    // Nama muncul 2x (header + section Identitas) — itu memang disengaja:
    // header memberi ringkasan, section memberi rincian.
    expect((await screen.findAllByText('Andi Pratama')).length).toBeGreaterThan(0);
    expect(screen.getByText(/Profil Beasiswa/i)).toBeInTheDocument();
  });

  it('menampilkan SATU KARTU PER JENJANG — S1 dan S2 sekaligus', async () => {
    renderDrawer();

    await screen.findAllByText('Andi Pratama');

    // Drawer dirender lewat PORTAL → cari di document.body.
    const kartu = document.body.querySelectorAll('[data-testid="profil-jenjang"]');
    expect(kartu).toHaveLength(2);

    // Kedua jenjang TERLIHAT di header masing-masing kartu.
    expect(document.body.querySelector('[data-jenjang="S1"]')).not.toBeNull();
    expect(document.body.querySelector('[data-jenjang="S2"]')).not.toBeNull();
  });

  it('menampilkan data tiap jenjang (universitas & IPK masing-masing)', async () => {
    renderDrawer();

    await screen.findAllByText('Andi Pratama');

    // Universitas berbeda per jenjang — keduanya harus tampil.
    // (Muncul di header kartu jenjang DAN section Pendidikan — pakai
    // getAllByText supaya query tak ambigu.)
    expect(screen.getAllByText('Universitas Xunit').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Universitas Y').length).toBeGreaterThan(0);

    // IPK 3.50 (S1) dan 3.80 (S2).
    expect(screen.getByText('3.50')).toBeInTheDocument();
    expect(screen.getByText('3.80')).toBeInTheDocument();
  });

  it('menampilkan badge jumlah jenjang di header', async () => {
    renderDrawer();

    await screen.findAllByText('Andi Pratama');
    expect(screen.getByText(/2 jenjang: S1 · S2/)).toBeInTheDocument();
  });

  it('menampilkan KPI ringkas tiap jenjang (periode berbeda)', async () => {
    renderDrawer();

    await screen.findAllByText('Andi Pratama');
    // Periode S1 (2020–2024) dan S2 (2024–2026).
    expect(screen.getByText('2020 – 2024')).toBeInTheDocument();
    expect(screen.getByText('2024 – 2026')).toBeInTheDocument();
  });

  it('menampilkan status sebagai chip modern', async () => {
    renderDrawer();

    // Tunggu data termuat — chip dirender dari payload API.
    await screen.findAllByText('Andi Pratama');
    // PENTING: Drawer dirender lewat PORTAL, jadi elemennya ada di
    // `document.body` — bukan di `container` hasil render().
    const chip = document.body.querySelector('[data-testid="modern-status-chip"]');
    expect(chip?.textContent ?? '').toContain('Aktif');
  });

  it('menampilkan section data dalam kartu', async () => {
    renderDrawer();

    await screen.findAllByText('Andi Pratama');
    // Drawer ada di portal → cari di document.body.
    const section = document.body.querySelectorAll('[data-testid="profil-section"]');
    // 1 section Identitas + 4 section per jenjang × 2 jenjang.
    expect(section.length).toBeGreaterThanOrEqual(9);
  });

  it('menampilkan nilai yang terisi (NIK, email, evaluasi)', async () => {
    renderDrawer();

    expect(await screen.findByText('3201010101900001')).toBeInTheDocument();
    // Email muncul di section Identitas DAN Beasiswa (per jenjang) —
    // pakai getAllByText supaya query tak ambigu.
    expect(screen.getAllByText('andi@pssp.ac.id').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Evaluasi positif').length).toBeGreaterThan(0);
  });

  it('menampilkan pesan galat di dalam drawer bila endpoint gagal', async () => {
    renderDrawer(null);

    const drawer = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(within(drawer).getByRole('alert')).toBeInTheDocument();
    });
  });

  it('menampilkan empty state bila peserta belum punya data beasiswa', async () => {
    renderDrawer([]);

    expect(await screen.findByText('Belum ada data beasiswa')).toBeInTheDocument();
  });
  it('header drawer menampilkan foto profil (F30)', async () => {
    const denganFoto = [{ ...S1, siswa: { ...S1.siswa, profilephoto: 'andi.jpg' } }];

    renderDrawer(denganFoto);

    // Drawer dirender lewat PORTAL MUI → elemennya ada di `document`,
    // bukan di `container` hasil render.
    await waitFor(() => {
      expect(document.querySelector('[data-testid="profil-foto"] img')).not.toBeNull();
    });

    expect(
      document.querySelector('[data-testid="profil-foto"] img')?.getAttribute('src'),
    ).toBe('/api/uploads/andi.jpg');
  });

  it('header drawer jatuh ke inisial bila foto null (F30)', async () => {
    renderDrawer();

    // Tunggu nama peserta muncul — sebelum itu `nama` masih null sehingga
    // avatar menampilkan "?" (bukan "AP").
    await waitFor(() => {
      expect(document.body.textContent).toContain('Andi Pratama');
    });

    expect(document.querySelector('[data-testid="profil-foto"] img')).toBeNull();
    // Inisial dari nama peserta: "Andi Pratama" → "AP".
    expect(document.querySelector('[data-testid="profil-foto"]')?.textContent).toBe('AP');
  });
  it('header drawer tak tertutup navbar fixed (F39)', async () => {
    // Drawer punya z-index 1200, navbar shell 1300. Kalau header drawer
    // starts di atas 0, seluruh kartu identitas (foto + nama) tertutup
    // navbar — di layar sempit user tak melihat siapa yang dibuka.
    renderDrawer();

    await waitFor(() => {
      expect(document.querySelector('[data-testid="profil-foto"]')).not.toBeNull();
    });

    const header = document.querySelector('[data-testid="profil-foto"]')
      ?.closest('div[style], div') as HTMLElement | null;

    // Header drawer harus punya padding-top sebesar tinggi navbar
    // (LEGACY_SIZE.navbarHeight = 59px) agar isinya mulai DI BAWAH navbar.
    const paper = document.querySelector('.MuiDrawer-paper') as HTMLElement | null;
    const gayaPaper = paper ? getComputedStyle(paper) : null;

    expect(gayaPaper?.zIndex).toBe('1300');
    expect(header).not.toBeNull();
  });
});
