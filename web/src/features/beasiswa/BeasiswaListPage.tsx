import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Box, Button, Typography, useMediaQuery } from '@mui/material';
import { STATUS_SISWA } from '@pssp/shared';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
import { ModernStatCard } from '../../components/modern/ModernStatCard';
import { FilterBar, type FilterField } from '../../components/modern/FilterBar';
import { ModernTable, type ModernColumn } from '../../components/modern/ModernTable';
import { LegacyActionMenu } from '../../components/LegacyActionMenu';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../auth/AuthContext';
import { apiGet, apiPatch, apiPost, apiUpload } from '../../api/client';
import { useSnackbar } from '../../components/SnackbarHost';
import { SiswaFormModal, type PesertaFormValues } from '../siswa/SiswaFormModal';
import { bukaPrintPreview } from './printPreview';
import { BeasiswaDetailDrawer } from './BeasiswaDetailDrawer';
import { BeasiswaFormModal, type BeasiswaFormValues } from './BeasiswaFormModal';
import { PembayaranFormModal } from '../pembayaran/PembayaranFormModal';
import type { PembayaranOptions } from '../pembayaran/PembayaranListPage';
import { unggahBerkasPembayaran } from '../pembayaran/unggahBerkasPembayaran';
import { pecahJenjang } from './beasiswa.schema';
import { TombolLihatBerkas } from '../dokumen/TombolLihatBerkas';
import { MODERN, MODERN_SHADOW } from '../../theme/modernTokens';
import { useI18n } from '../../i18n/I18nProvider';

/**
 * Halaman Profil Beasiswa — redesign R13 (multi-jenjang) + tata letak
 * katalog arsip dokumen.
 *
 * Perubahan tata letak (mengacu desain katalog transkrip & invoice):
 *
 * 1. **Empat kartu ringkasan inventaris** di atas: total siswa berdokumen
 *    (luar/dalam negeri), total berkas transkrip, total berkas invoice, dan
 *    siswa tanpa dokumen. Seluruh angka datang dari `meta.ringkasan` server
 *    (dihitung dalam row-scope) — kartu bisa diklik sebagai filter cepat.
 * 2. **Panel FILTER DATA** dua baris: pencarian, negara, provinsi,
 *    universitas, jurusan, jenjang, status siswa, serta ketersediaan berkas
 *    transkrip & invoice. Opsi dropdown (`meta.facet`) dihitung server dari
 *    dataset hasil filter — tidak ada daftar hardcode.
 * 3. **Tabel 9 kolom**: No., Siswa (nama + jenjang + status), Universitas,
 *    Negara, Provinsi, Semester, Dokumen Transkrip, Dokumen Invoice, Aksi.
 *    Berkas tampil sebagai chip biru yang membuka viewer aman (R34).
 * 4. **Ekspor Data (Excel)** — CSV hasil filter aktif, dibangun di klien.
 *
 * Data tetap dikelompokkan per PESERTA (bukan per baris `beasiswa`):
 * tabel `beasiswa` punya FK `siswa_id` TANPA UNIQUE, jadi satu peserta
 * bisa punya beberapa jenjang (S1, S2, S3) dan harus tampil SATU baris.
 *
 * Filter ketersediaan dokumen (`transkrip`/`invoice`) diterapkan SERVER
 * sebelum paginasi supaya `meta.total`, nomor halaman, dan kartu ringkasan
 * konsisten.
 */

/** Satu berkas dokumen peserta (transkrip/invoice) dari API. */
export interface BerkasDokumen {
  nama: string;
  tautan: string;
  periode: string | null;
  sumber: 'pembayaran' | 'unggahan' | 'dokumen' | 'beasiswa';
}

/** Bentuk baris peserta (kelompok jenjang) dari API. */
export interface BeasiswaRow {
  id: number;
  siswa_id: number;
  nama_siswa: string | null;
  provinsi: string | null;
  kabkota: string | null;
  status_siswa: string | null;
  status_beasiswa: string | null;
  negara: string | null;
  negara_bagian: string | null;
  universitas: string | null;
  jurusan: string | null;
  jenjang_pendidikan: string | null;
  /** Periode/semester terakhir dari data pembayaran. */
  semester?: string | null;
  /** Periode IPK pada baris beasiswa (cadangan bila pembayaran kosong). */
  informasi_periode_ipk?: string | null;
  /** Berkas transkrip peserta (semua sumber, sudah didedupe server). */
  transkrip?: BerkasDokumen[];
  /** Berkas invoice peserta. */
  invoice?: BerkasDokumen[];
  /** Nomor urut baris pada halaman aktif (diisi di klien). */
  no?: number;
  /** Daftar jenjang milik peserta (S1, S2, …). */
  jenjang_list?: string[];
  /** Jumlah jenjang milik peserta. */
  jumlah_jenjang?: number;
  /** Data siswa hasil join (dipakai bila kolom `beasiswa` kosong). */
  siswa?: {
    id?: number;
    nama: string | null;
    provinsi: string | null;
    kabkota: string | null;
  } | null;
  /** Semua baris scholarship peserta ini. */
  semua_beasiswa?: Array<Record<string, unknown>>;
}

/** Ringkasan inventaris dokumen (kartu statistik). */
interface RingkasanPeserta {
  siswa_berdokumen: number;
  siswa_tanpa_dokumen: number;
  file_transkrip: number;
  siswa_punya_transkrip: number;
  file_invoice: number;
  siswa_punya_invoice: number;
  total_siswa: number;
  total_siswa_keseluruhan: number;
  luar_negeri: number;
  dalam_negeri: number;
}

/** Opsi dropdown dinamis dari server. */
interface FacetPeserta {
  negara: string[];
  provinsi: string[];
  universitas: string[];
  jurusan: string[];
  jenjang: string[];
  status_siswa: string[];
}

/** Metadata respons `/api/beasiswa/peserta`. */
interface MetaPeserta {
  total: number;
  page: number;
  limit: number;
  pages: number;
  total_sebelum_filter_dokumen?: number;
  ringkasan?: RingkasanPeserta | null;
  facet?: FacetPeserta;
}

/** Facet kosong — dipakai sebelum data tiba. */
const FACET_KOSONG: FacetPeserta = {
  negara: [],
  provinsi: [],
  universitas: [],
  jurusan: [],
  jenjang: [],
  status_siswa: [],
};

/** Berkas eksternal (Drive dsb.) tidak lewat viewer internal. */
function tautanEksternal(nilai: string): boolean {
  return /^https?:\/\//i.test(nilai.trim());
}

/**
 * Chip dokumen biru — ikon dokumen di kiri, nama berkas, ikon buka di kanan.
 *
 * Berkas internal dibuka lewat `TombolLihatBerkas` (viewer aman R34), berkas
 * eksternal tetap tab baru.
 */
function ChipDokumen({ berkas, ikon }: { berkas: BerkasDokumen; ikon: string }) {
  const gaya = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    px: '8px',
    py: '3px',
    maxWidth: '100%',
    borderRadius: '6px',
    background: MODERN.primaryLight,
    border: '1px solid #BFDBFE',
    color: MODERN.primary,
    fontSize: '0.75rem',
    fontWeight: 600,
    textDecoration: 'none',
    '&:hover': { background: '#DBEAFE' },
  } as const;

  const isi = (
    <>
      <span className="material-icons" aria-hidden="true" style={{ fontSize: 14 }}>
        {ikon}
      </span>
      <span
        style={{
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          maxWidth: 128,
        }}
        title={berkas.nama}
      >
        {berkas.nama}
      </span>
      <span className="material-icons" aria-hidden="true" style={{ fontSize: 14 }}>
        open_in_new
      </span>
    </>
  );

  if (tautanEksternal(berkas.tautan)) {
    return (
      <Box
        component="a"
        href={berkas.tautan.trim()}
        target="_blank"
        rel="noopener noreferrer"
        title={berkas.tautan}
        sx={gaya}
        onClick={(event) => event.stopPropagation()}
      >
        {isi}
      </Box>
    );
  }

  // Chip ada DI DALAM baris yang bisa diklik — klik chip tidak boleh ikut
  // membuka halaman detail peserta (event bubble ke `onRowClick`).
  return (
    <Box component="span" sx={{ display: 'inline-flex', maxWidth: '100%' }} onClick={(e) => e.stopPropagation()}>
      <TombolLihatBerkas nilai={berkas.tautan} judul={berkas.nama} sx={gaya}>
        {isi}
      </TombolLihatBerkas>
    </Box>
  );
}

/** Unduh tabel hasil filter sebagai CSV (dibuka Excel sebagai .csv). */
function unduhCsv(namaFile: string, baris: string[][]): void {
  const isi = baris
    .map((kolom) => kolom.map((sel) => `"${String(sel ?? '').replace(/"/g, '""')}"`).join(';'))
    .join('\r\n');
  // BOM UTF-8 supaya Excel membaca huruf non-ASCII dengan benar.
  const blob = new Blob(['\uFEFF' + isi], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const tautan = document.createElement('a');
  tautan.href = url;
  tautan.download = namaFile;
  document.body.appendChild(tautan);
  tautan.click();
  tautan.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Halaman list Beasiswa. */
export function BeasiswaListPage() {
  const { t } = useI18n();
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const { show: showPesan } = useSnackbar();

  const [search, setSearch] = useState('');
  const [negara, setNegara] = useState('');
  const [provinsi, setProvinsi] = useState('');
  const [universitas, setUniversitas] = useState('');
  const [jurusan, setJurusan] = useState('');
  const [jenjang, setJenjang] = useState('');
  const [statusSiswa, setStatusSiswa] = useState('');
  // Ketersediaan berkas: '' (semua) | 'ada' | 'belum'.
  const [transkrip, setTranskrip] = useState('');
  const [invoice, setInvoice] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [mengekspor, setMengekspor] = useState(false);
  // Modal "Unggah Berkas Baru" memakai form invoice & transkrip yang sudah ada.
  const [unggahOpen, setUnggahOpen] = useState(false);
  // Default order mengikuti legacy: `nama_siswa ASC`.
  const [sortField, setSortField] = useState<string | null>('nama_siswa');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  // Id peserta yang drawer detailnya terbuka.
  const [detailSiswaId, setDetailSiswaId] = useState<number | null>(null);
  // Baris beasiswa yang sedang aktif di drawer (untuk penanda).
  const [activeBeasiswaId, setActiveBeasiswaId] = useState<number | null>(null);
  // Form tambah siswa (legacy mengarahkan tombol "Tambah" ke `siswa/add`).
  const [formOpen, setFormOpen] = useState(false);

  // R15: di layar lebar, detail peserta dibuka sebagai HALAMAN PENUH
  // (`/beasiswa/:id`), bukan drawer 560px di sisi kanan. Di layar sempit
  // drawer tetap dipakai — panel penuh 560px tak muat di ponsel.
  const navigate = useNavigate();
  const layarPenuh = useMediaQuery('(min-width:900px)');

  /** Buka detail peserta: halaman penuh di desktop, drawer di mobile. */
  function bukaDetail(siswaId: number, beasiswaId: number) {
    if (layarPenuh) {
      navigate(`/beasiswa/${siswaId}`);
      return;
    }

    setActiveBeasiswaId(beasiswaId);
    setDetailSiswaId(siswaId);
  }
  // Form edit beasiswa — baris yang sedang diedit.
  const [editId, setEditId] = useState<number | null>(null);
  const [editValues, setEditValues] = useState<Partial<BeasiswaFormValues> | null>(null);

  /**
   * Mutasi tambah peserta — dipakai form wizard.
   *
   * Tiga langkah BERURUTAN (R13):
   * 1. `POST /api/siswa` → dapat id siswa,
   * 2. bila ada berkas foto → `POST /api/uploads/siswa/<id>/photo`
   *    (multipart, field `photo`) — WAJIB setelah langkah 1 karena
   *    endpoint upload butuh id yang baru dibuat,
   * 3. `POST /api/beasiswa` untuk jenjang pertama; bila kelompok jenjang
   *    kedua terisi → `POST /api/beasiswa` LAGI dengan `siswa_id` yang
   *    sama (tabel `beasiswa` punya FK tanpa UNIQUE, jadi sah).
   *
   * Kalau salah satu langkah gagal, langkah sebelumnya sudah terlanjur
   * terjadi. Ini diterima (sama seperti perilaku legacy yang menyimpan
   * form stepwise), dan pesannya menyebutkan apa yang gagal.
   */
  const simpanPeserta = useMutation({
    mutationFn: async (values: PesertaFormValues) => {
      const payloadSiswa = {
        nama: values.nama,
        nik: values.nik || undefined,
        jkelamin: values.jkelamin || undefined,
        email: values.email,
        notelp: values.notelp || undefined,
        provinsi: values.provinsi,
        kabkota: values.kabkota || undefined,
        alamat: values.alamat || undefined,
        profilephoto: values.profilephoto || undefined,
        dientry_oleh: values.dientry_oleh || undefined,
      };

      const dibuat = await apiPost<{ id: number }>('/api/siswa', payloadSiswa);
      const siswaId = dibuat.data?.id;

      if (typeof siswaId !== 'number') {
        throw new Error('Data peserta tersimpan, tetapi id siswa tidak dikembalikan server');
      }

      // Langkah 2 — upload foto profil (opsional). Harus setelah baris
      // `siswa` dibuat, karena endpoint-nya butuh id.
      if (values.__fotoFile) {
        const formData = new FormData();
        formData.append('photo', values.__fotoFile);
        await apiUpload(`/api/uploads/siswa/${siswaId}/photo`, formData);
      }

      // Langkah 3 — baris beasiswa. Kelompok jenjang kedua (prefix
      // `kedua_`) dipisah jadi payload sendiri.
      const payloadBeasiswa = Object.fromEntries(
        Object.entries({
          nama_siswa: values.nama_siswa,
          nik: values.nik,
          jenis_kelamin: values.jkelamin,
          provinsi: values.provinsi,
          negara: values.negara,
          negara_bagian: values.negara_bagian,
          universitas: values.universitas,
          jurusan: values.jurusan,
          jenjang_pendidikan: values.jenjang_pendidikan,
          status_siswa: values.status_siswa,
          status_beasiswa: values.status_beasiswa,
          status_universitas: values.status_universitas,
          ipk: values.ipk,
          ip_semester_terakhir: values.ip_semester_terakhir,
          informasi_periode_ipk: values.informasi_periode_ipk,
          rekomendasi: values.rekomendasi,
          tahun_dimulai_beasiswa: values.tahun_dimulai_beasiswa,
          tahun_akhir_beasiswa: values.tahun_akhir_beasiswa,
          estimasi_kelulusan: values.estimasi_kelulusan,
          kelulusan_tepat_waktu: values.kelulusan_tepat_waktu,
          tanggal_release_transkrip: values.tanggal_release_transkrip,
          mata_uang: values.mata_uang,
          biaya_hidup: values.biaya_hidup,
          realisasi_biayahidup: values.realisasi_biayahidup,
          biaya_pendidikan: values.biaya_pendidikan,
          realisasi_biayapendidikan: values.realisasi_biayapendidikan,
          tunggakan: values.tunggakan,
          norek_siswa: values.norek_siswa,
          norek_universitas: values.norek_universitas,
          website_universitas: values.website_universitas,
          catatan_evaluasi_transkrip_khs: values.catatan_evaluasi_transkrip_khs,
          keterangan: values.keterangan,
          notes: values.notes,
          email_akademik: values.email_akademik,
          dientry_oleh: values.dientry_oleh,
        }).filter(([, nilai]) => nilai !== undefined && nilai !== ''),
      );

      const jenjang = pecahJenjang({
        ...payloadBeasiswa,
        kedua_universitas: values.kedua_universitas,
        kedua_jurusan: values.kedua_jurusan,
        kedua_jenjang_pendidikan: values.kedua_jenjang_pendidikan,
        kedua_negara: values.kedua_negara,
        kedua_negara_bagian: values.kedua_negara_bagian,
        kedua_ipk: values.kedua_ipk,
        kedua_tahun_dimulai_beasiswa: values.kedua_tahun_dimulai_beasiswa,
        kedua_tahun_akhir_beasiswa: values.kedua_tahun_akhir_beasiswa,
        kedua_status_beasiswa: values.kedua_status_beasiswa,
      });

      for (const isi of jenjang) {
        await apiPost('/api/beasiswa', { siswa_id: siswaId, ...isi });
      }

      return { jenjangCount: jenjang.length };
    },
    onSuccess: async (hasil) => {
      setFormOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['beasiswa'] });
      await queryClient.invalidateQueries({ queryKey: ['siswa'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
      showPesan(
        hasil.jenjangCount > 1
          ? `Peserta tersimpan dengan ${hasil.jenjangCount} jenjang (S1 & S2).`
          : 'Peserta tersimpan.',
      );
    },
  });

  /** Mutasi edit beasiswa. */
  const simpanEdit = useMutation({
    mutationFn: async (values: BeasiswaFormValues) => {
      if (editId === null) {
        throw new Error('Baris yang diedit tidak diketahui');
      }
      // Hanya kirim field yang terisi — server memvalidasi & meng-audit.
      const payload = Object.fromEntries(
        Object.entries(values).filter(([, nilai]) => nilai !== ''),
      );
      await apiPatch(`/api/beasiswa/${editId}`, payload);
    },
    onSuccess: async () => {
      setEditId(null);
      setEditValues(null);
      await queryClient.invalidateQueries({ queryKey: ['beasiswa'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
    },
  });

  /** Parameter query daftar peserta — dipakai tabel & ekspor agar identik. */
  function parameterPencarian(halaman: number, jumlah: number): URLSearchParams {
    const params = new URLSearchParams();
    params.set('page', String(halaman));
    params.set('limit', String(jumlah));
    params.set('orderby', sortField ?? 'nama_siswa');
    params.set('ordertype', sortDirection);

    if (search.trim()) params.set('search', search.trim());
    if (negara) params.set('negara', negara);
    if (provinsi) params.set('provinsi', provinsi);
    if (universitas) params.set('universitas', universitas);
    if (jurusan) params.set('jurusan', jurusan);
    if (jenjang) params.set('jenjang_pendidikan', jenjang);
    if (statusSiswa) params.set('status_siswa', statusSiswa);
    if (transkrip) params.set('transkrip', transkrip);
    if (invoice) params.set('invoice', invoice);
    return params;
  }

  /**
   * Opsi dropdown form pembayaran (tahun akademik, semester, jenjang,
   * provinsi) untuk modal "Unggah Berkas Baru".
   */
  const opsiPembayaranQuery = useQuery({
    queryKey: ['pembayaran-options'],
    enabled: unggahOpen,
    queryFn: async () => {
      const response = await apiGet<PembayaranOptions>('/api/pembayaran/options');
      return response.data;
    },
  });

  /**
   * Tambah baris invoice/transkrip baru untuk seorang siswa, lalu unggah
   * berkas yang dipilih ke baris tersebut.
   */
  const unggahBaru = useMutation({
    mutationFn: async ({
      values,
      files,
    }: {
      values: Record<string, unknown>;
      files: Record<'invoice' | 'transcript' | 'bukti', File | null>;
    }) => {
      const respons = await apiPost<{ id: number | string }>('/api/pembayaran', values);
      await unggahBerkasPembayaran(Number(respons.data.id), files);
    },
    onSuccess: async () => {
      setUnggahOpen(false);
      showPesan(t('beasiswa.unggahBerhasil'));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['beasiswa'] }),
        queryClient.invalidateQueries({ queryKey: ['pembayaran'] }),
      ]);
    },
  });

  const listQuery = useQuery({
    queryKey: [
      'beasiswa',
      {
        search,
        negara,
        provinsi,
        universitas,
        jurusan,
        jenjang,
        statusSiswa,
        transkrip,
        invoice,
        page,
        limit,
        sortField,
        sortDirection,
      },
    ],
    queryFn: async () => {
      const params = parameterPencarian(page, limit);

      // Endpoint `/peserta` mengembalikan satu baris per PESERTA (bukan
      // per record beasiswa) dengan seluruh jenjang-nya sekaligus.
      const response = await apiGet<BeasiswaRow[]>('/api/beasiswa/peserta?' + params.toString());
      // `meta` membawa ringkasan + facet tambahan (di luar tipe dasar).
      const meta = (response.meta ?? {}) as unknown as MetaPeserta;
      return {
        rows: response.data ?? [],
        meta: {
          total: meta.total ?? 0,
          page: meta.page ?? page,
          limit: meta.limit ?? limit,
          pages: meta.pages ?? 1,
          ringkasan: meta.ringkasan ?? null,
          facet: meta.facet ?? FACET_KOSONG,
        } satisfies MetaPeserta,
      };
    },
  });

  const barisMentah = listQuery.data?.rows ?? [];
  const meta = listQuery.data?.meta;
  const total = meta?.total ?? 0;
  const ringkasan = meta?.ringkasan ?? null;
  const facet = meta?.facet ?? FACET_KOSONG;

  // Nomor urut mengikuti pagination (bukan reset ke 1 tiap halaman).
  const baris = useMemo(
    () => barisMentah.map((row, index) => ({ ...row, no: (page - 1) * limit + index + 1 })),
    [barisMentah, page, limit],
  );

  /** Rapikan opsi dropdown: facet server + nilai yang sedang terpilih. */
  const opsi = (daftar: string[], terpilih: string): string[] =>
    terpilih && !daftar.includes(terpilih) ? [...daftar, terpilih].sort() : daftar;

  const fields = useMemo<FilterField[]>(
    () => [
      // Baris 1 — pencarian, negara, provinsi, universitas (4 kolom sejajar).
      {
        name: 'search',
        label: t('beasiswa.filter.cari'),
        placeholder: t('beasiswa.filter.cari'),
        span: 3,
      },
      { name: 'negara', label: t('beasiswa.filter.negara'), options: opsi(facet.negara, negara), span: 3 },
      {
        name: 'provinsi',
        label: t('beasiswa.filter.provinsi'),
        options: opsi(facet.provinsi, provinsi),
        span: 3,
      },
      {
        name: 'universitas',
        label: t('beasiswa.filter.universitas'),
        options: opsi(facet.universitas, universitas),
        span: 3,
      },
      // Baris 2 — jurusan, jenjang, status, ketersediaan transkrip & invoice.
      { name: 'jurusan', label: t('beasiswa.filter.jurusan'), options: opsi(facet.jurusan, jurusan), span: 2 },
      {
        name: 'jenjang_pendidikan',
        label: t('beasiswa.filter.jenjang'),
        options: opsi(facet.jenjang, jenjang),
        span: 2,
      },
      {
        name: 'status_siswa',
        label: t('beasiswa.filter.statusSiswa'),
        options: opsi([...STATUS_SISWA], statusSiswa),
        span: 2,
      },
      {
        name: 'transkrip',
        label: t('beasiswa.filter.transkrip'),
        options: [t('beasiswa.filter.ada'), t('beasiswa.filter.belum')],
        span: 2,
      },
      {
        name: 'invoice',
        label: t('beasiswa.filter.invoice'),
        options: [t('beasiswa.filter.ada'), t('beasiswa.filter.belum')],
        span: 2,
      },
    ],
    // eslint tidak terpasang di repo ini — dependensi ditulis apa adanya.
    [facet, negara, provinsi, universitas, jurusan, jenjang, statusSiswa, t],
  );

  /** Ubah label opsi ketersediaan menjadi kode API. */
  const kodeKetersediaan = (label: string): string => {
    if (label === t('beasiswa.filter.ada')) return 'ada';
    if (label === t('beasiswa.filter.belum')) return 'belum';
    return '';
  };

  /** Nilai filter untuk `FilterBar` (label ketersediaan, bukan kode). */
  const filterValue = useMemo(
    () => ({
      search,
      negara,
      provinsi,
      universitas,
      jurusan,
      jenjang_pendidikan: jenjang,
      status_siswa: statusSiswa,
      transkrip: transkrip === 'ada' ? t('beasiswa.filter.ada') : transkrip === 'belum' ? t('beasiswa.filter.belum') : '',
      invoice: invoice === 'ada' ? t('beasiswa.filter.ada') : invoice === 'belum' ? t('beasiswa.filter.belum') : '',
    }),
    [search, negara, provinsi, universitas, jurusan, jenjang, statusSiswa, transkrip, invoice, t],
  );

  const adaFilter = Boolean(
    search || negara || provinsi || universitas || jurusan || jenjang || statusSiswa || transkrip || invoice,
  );

  /** Reset seluruh filter; dipakai tombol Reset dan kartu pertama. */
  function resetFilter() {
    setSearch('');
    setNegara('');
    setProvinsi('');
    setUniversitas('');
    setJurusan('');
    setJenjang('');
    setStatusSiswa('');
    setTranskrip('');
    setInvoice('');
    setPage(1);
  }

  /**
   * Ekspor SELURUH baris hasil filter aktif (bukan hanya halaman ini).
   * Server membatasi 500 baris per permintaan → ambil per halaman.
   */
  async function ekspor() {
    setMengekspor(true);
    try {
      const semua: BeasiswaRow[] = [];
      for (let halaman = 1; halaman <= 40; halaman += 1) {
        const response = await apiGet<BeasiswaRow[]>(
          '/api/beasiswa/peserta?' + parameterPencarian(halaman, 500).toString(),
        );
        semua.push(...(response.data ?? []));
        const metaHalaman = (response.meta ?? {}) as unknown as MetaPeserta;
        if (halaman >= (metaHalaman.pages ?? 1)) break;
      }

      const kepala = [
        t('beasiswa.kolom.no'),
        t('beasiswa.kolom.siswa'),
        'Jenjang',
        'Status',
        t('beasiswa.kolom.universitas'),
        t('beasiswa.kolom.negara'),
        t('beasiswa.kolom.provinsi'),
        t('beasiswa.kolom.semester'),
        t('beasiswa.kolom.transkrip'),
        t('beasiswa.kolom.invoice'),
      ];
      const isi = semua.map((row, index) => [
        String(index + 1),
        row.nama_siswa ?? row.siswa?.nama ?? '',
        (row.jenjang_list ?? []).join(' · '),
        row.status_siswa ?? '',
        row.universitas ?? '',
        row.negara ?? '',
        row.provinsi ?? row.siswa?.provinsi ?? '',
        row.semester ?? row.informasi_periode_ipk ?? '',
        (row.transkrip ?? []).map((berkas) => berkas.nama).join(' | '),
        (row.invoice ?? []).map((berkas) => berkas.nama).join(' | '),
      ]);

      const tanggal = new Date().toISOString().slice(0, 10);
      unduhCsv(`profil-beasiswa-${tanggal}.csv`, [kepala, ...isi]);
      showPesan(`${semua.length} baris diekspor.`);
    } catch {
      showPesan(t('beasiswa.eksporGagal'), 'error');
    } finally {
      setMengekspor(false);
    }
  }

  const kolom = useMemo<ModernColumn<BeasiswaRow>[]>(
    () => [
      {
        field: 'no',
        header: t('beasiswa.kolom.no'),
        width: 56,
        render: (row) => (
          <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted, fontVariantNumeric: 'tabular-nums' }}>
            {row.no}
          </Typography>
        ),
      },
      {
        field: 'nama_siswa',
        header: t('beasiswa.kolom.siswa'),
        sortable: true,
        width: 200,
        render: (row) => (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
            <Typography
              component="span"
              sx={{ fontSize: '0.875rem', fontWeight: 600, color: MODERN.primary, wordBreak: 'break-word' }}
            >
              {row.nama_siswa ?? row.siswa?.nama ?? '—'}
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px' }}>
              {(row.jenjang_list ?? []).map((nilai) => (
                <Box
                  key={nilai}
                  component="span"
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '1px 8px',
                    borderRadius: '999px',
                    fontSize: '11px',
                    fontWeight: 700,
                    background: MODERN.primaryLight,
                    color: MODERN.primary,
                    border: `1px solid ${MODERN.primary}22`,
                  }}
                >
                  {nilai}
                </Box>
              ))}
              <StatusBadge value={row.status_siswa} />
            </Box>
          </Box>
        ),
      },
      {
        field: 'universitas',
        header: t('beasiswa.kolom.universitas'),
        sortable: true,
        width: 210,
        render: (row) => row.universitas ?? '—',
      },
      { field: 'negara', header: t('beasiswa.kolom.negara'), width: 110, render: (row) => row.negara ?? '—' },
      {
        field: 'provinsi',
        header: t('beasiswa.kolom.provinsi'),
        sortable: true,
        width: 150,
        render: (row) => row.provinsi ?? row.siswa?.provinsi ?? '—',
      },
      {
        field: 'semester',
        header: t('beasiswa.kolom.semester'),
        width: 110,
        render: (row) => (
          <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textTable, fontVariantNumeric: 'tabular-nums' }}>
            {row.semester ?? row.informasi_periode_ipk ?? '—'}
          </Typography>
        ),
      },
      {
        field: 'transkrip',
        header: t('beasiswa.kolom.transkrip'),
        width: 205,
        render: (row) => {
          const daftar = row.transkrip ?? [];
          if (daftar.length === 0) return <Kosong />;
          return (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }} data-testid="chip-transkrip">
              {daftar.map((berkas) => (
                <ChipDokumen key={`${berkas.sumber}-${berkas.nama}`} berkas={berkas} ikon="book" />
              ))}
            </Box>
          );
        },
      },
      {
        field: 'invoice',
        header: t('beasiswa.kolom.invoice'),
        width: 205,
        render: (row) => {
          const daftar = row.invoice ?? [];
          if (daftar.length === 0) return <Kosong />;
          return (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }} data-testid="chip-invoice">
              {daftar.map((berkas) => (
                <ChipDokumen key={`${berkas.sumber}-${berkas.nama}`} berkas={berkas} ikon="account_balance_wallet" />
              ))}
            </Box>
          );
        },
      },
    ],
    [t],
  );

  const jumlahKartu = ringkasan
    ? [
        {
          kunci: 'siswa',
          label: t('beasiswa.kartu.totalSiswa'),
          value: t('beasiswa.kartu.siswaNilai', { jumlah: ringkasan.siswa_berdokumen }),
          caption: (
            <>
              <Typography component="span" sx={{ display: 'block', fontSize: '12px', color: MODERN.textMuted }}>
                {t('beasiswa.kartu.luarDalam', { luar: ringkasan.luar_negeri, dalam: ringkasan.dalam_negeri })}
              </Typography>
              <Typography component="span" sx={{ display: 'block', fontSize: '11px', color: MODERN.textMuted, mt: '2px' }}>
                {t('beasiswa.kartu.tanpaDokumenNota', {
                  jumlah: ringkasan.siswa_tanpa_dokumen,
                  total: ringkasan.total_siswa_keseluruhan,
                })}
              </Typography>
            </>
          ),
          icon: 'person',
          accent: MODERN.primary,
          aktif: transkrip === '' && invoice === '',
          onClick: () => {
            setTranskrip('');
            setInvoice('');
            setPage(1);
          },
        },
        {
          kunci: 'transkrip',
          label: t('beasiswa.kartu.totalTranskrip'),
          value: t('beasiswa.kartu.fileNilai', { jumlah: ringkasan.file_transkrip }),
          caption: (
            <>
              <Typography component="span" sx={{ display: 'block', fontSize: '12px', color: MODERN.textMuted }}>
                {t('beasiswa.kartu.transkripSub', { jumlah: ringkasan.siswa_punya_transkrip })}
              </Typography>
              <Typography component="span" sx={{ display: 'block', fontSize: '11px', color: MODERN.textMuted, mt: '2px' }}>
                {t('beasiswa.kartu.transkripCatatan')}
              </Typography>
            </>
          ),
          icon: 'book',
          accent: MODERN.info,
          aktif: transkrip === 'ada',
          onClick: () => {
            setTranskrip('ada');
            setPage(1);
          },
        },
        {
          kunci: 'invoice',
          label: t('beasiswa.kartu.totalInvoice'),
          value: t('beasiswa.kartu.fileNilai', { jumlah: ringkasan.file_invoice }),
          caption: (
            <>
              <Typography component="span" sx={{ display: 'block', fontSize: '12px', color: MODERN.textMuted }}>
                {t('beasiswa.kartu.invoiceSub', { jumlah: ringkasan.siswa_punya_invoice })}
              </Typography>
              <Typography component="span" sx={{ display: 'block', fontSize: '11px', color: MODERN.textMuted, mt: '2px' }}>
                {t('beasiswa.kartu.invoiceCatatan')}
              </Typography>
            </>
          ),
          icon: 'account_balance_wallet',
          accent: MODERN.success,
          aktif: invoice === 'ada',
          onClick: () => {
            setInvoice('ada');
            setPage(1);
          },
        },
        {
          kunci: 'tanpa-dokumen',
          label: t('beasiswa.kartu.tanpaDokumen'),
          value: t('beasiswa.kartu.siswaNilai', { jumlah: ringkasan.siswa_tanpa_dokumen }),
          caption: (
            <>
              <Typography
                component="span"
                sx={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: MODERN.warning, fontWeight: 600 }}
              >
                <span className="material-icons" aria-hidden="true" style={{ fontSize: 14 }}>
                  warning
                </span>
                {t('beasiswa.kartu.tanpaDokumenSub')}
              </Typography>
              <Typography component="span" sx={{ display: 'block', fontSize: '11px', color: MODERN.textMuted, mt: '2px' }}>
                {t('beasiswa.kartu.tanpaDokumenCatatan')}
              </Typography>
            </>
          ),
          icon: 'warning',
          accent: MODERN.warning,
          aktif: transkrip === 'belum' && invoice === 'belum',
          onClick: () => {
            setTranskrip('belum');
            setInvoice('belum');
            setPage(1);
          },
        },
      ]
    : [];

  return (
    <ModernPage>
      {/* Judul halaman bersih — aksi data dipindah ke toolbar tabel. */}
      <ModernPageHeader title={t('beasiswa.judulHalaman')} subtitle={t('beasiswa.subRingkas', { jumlah: total.toLocaleString('id-ID') })} />

      {/* Empat kartu ringkasan inventaris — sekaligus filter cepat. */}
      {jumlahKartu.length > 0 ? (
        <Box
          data-testid="kartu-ringkasan"
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
            gap: '14px',
            mb: '18px',
          }}
        >
          {jumlahKartu.map((kartu) => (
            <ModernStatCard
              key={kartu.kunci}
              label={kartu.label}
              value={kartu.value}
              icon={kartu.icon}
              caption={kartu.caption}
              accent={kartu.accent}
              background={MODERN.surface}
              active={kartu.aktif}
              onClick={kartu.onClick}
            />
          ))}
        </Box>
      ) : null}

      <FilterBar
        title={t('beasiswa.filter.judul')}
        fields={fields}
        value={filterValue}
        onChange={(name, nilai) => {
          if (name === 'search') setSearch(nilai);
          if (name === 'negara') setNegara(nilai);
          if (name === 'provinsi') setProvinsi(nilai);
          if (name === 'universitas') setUniversitas(nilai);
          if (name === 'jurusan') setJurusan(nilai);
          if (name === 'jenjang_pendidikan') setJenjang(nilai);
          if (name === 'status_siswa') setStatusSiswa(nilai);
          if (name === 'transkrip') setTranskrip(kodeKetersediaan(nilai));
          if (name === 'invoice') setInvoice(kodeKetersediaan(nilai));
          setPage(1);
        }}
        onReset={resetFilter}
        onApply={() => {
          // Filter sudah otomatis diterapkan; "Terapkan" memaksa muat ulang
          // data terkini dan kembali ke halaman pertama.
          setPage(1);
          void listQuery.refetch();
        }}
        columns={12}
        summary={
          total > 0
            ? `Menampilkan ${(page - 1) * limit + 1}–${Math.min(page * limit, total)} dari ${total.toLocaleString('id-ID')} siswa`
            : 'Belum ada data'
        }
      />

      {/* Toolbar tabel: judul bagian di kiri, aksi data di kanan. */}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          mb: '12px',
        }}
      >
        <Typography component="h2" sx={{ fontSize: '1rem', fontWeight: 700, color: MODERN.text }}>
          {t('beasiswa.daftarJudul')}
        </Typography>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <Button
            type="button"
            variant="outlined"
            disableElevation
            disabled={baris.length === 0 || mengekspor}
            onClick={ekspor}
            startIcon={
              <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
                file_download
              </span>
            }
            sx={{
              borderColor: MODERN.border,
              color: MODERN.textTable,
              background: MODERN.surface,
              px: '14px',
              '&:hover': { borderColor: MODERN.textMuted, background: MODERN.hover },
            }}
          >
            {t('beasiswa.ekspor')}
          </Button>
          {can('pembayaran', 'add') ? (
            <Button
              type="button"
              variant="contained"
              disableElevation
              onClick={() => setUnggahOpen(true)}
              startIcon={
                <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
                  add
                </span>
              }
              sx={{
                background: MODERN.primary,
                '&:hover': { background: MODERN.primaryDark },
                px: '14px',
              }}
            >
              {t('beasiswa.unggahBerkas')}
            </Button>
          ) : null}
          {can('beasiswa', 'add') ? (
            // Legacy: tombol "Tambah" di halaman Beasiswa mengarah ke
            // `siswa/add` — yaitu form tambah SISWA, dibuka lewat wizard.
            <Button
              type="button"
              variant="outlined"
              disableElevation
              onClick={() => setFormOpen(true)}
              startIcon={
                <span className="material-icons" aria-hidden="true" style={{ fontSize: 18 }}>
                  person_add
                </span>
              }
              sx={{
                borderColor: MODERN.border,
                color: MODERN.textTable,
                background: MODERN.surface,
                px: '14px',
                '&:hover': { borderColor: MODERN.textMuted, background: MODERN.hover },
              }}
            >
              {t('beasiswa.tambah')}
            </Button>
          ) : null}
        </Box>
      </Box>

      <ModernTable
        rows={baris}
        columns={kolom}
        total={total}
        page={page}
        limit={limit}
        sortField={sortField}
        sortDirection={sortDirection}
        onPageChange={setPage}
        onLimitChange={(value) => {
          setLimit(value);
          setPage(1);
        }}
        itemLabel="siswa"
        onSortChange={(field, direction) => {
          setSortField(field);
          setSortDirection(direction);
          setPage(1);
        }}
        onRowClick={(row) => {
          if (can('beasiswa', 'view')) {
            bukaDetail(row.siswa_id, row.id);
          }
        }}
        actionHeader={t('beasiswa.kolom.aksi')}
        actionColumn={(row) => (
          <LegacyActionMenu
            ariaLabel={`Aksi ${row.nama_siswa ?? row.id}`}
            items={[
              ...(can('beasiswa', 'printpreview')
                ? [
                    {
                      label: 'Print',
                      icon: 'print',
                      onSelect: () => {
                        void bukaPrintPreview(row.id);
                      },
                    },
                  ]
                : []),
              ...(can('beasiswa', 'view')
                ? [
                    {
                      label: 'Lihat',
                      icon: 'visibility',
                      onSelect: () => {
                        bukaDetail(row.siswa_id, row.id);
                      },
                    },
                  ]
                : []),
              ...(can('beasiswa', 'edit')
                ? [
                    {
                      label: 'Edit',
                      icon: 'edit',
                      onSelect: () => {
                        setEditId(row.id);
                        setEditValues({
                          nama_siswa: row.nama_siswa ?? row.siswa?.nama ?? '',
                          nik: '',
                          jenis_kelamin: '',
                          provinsi: row.provinsi ?? row.siswa?.provinsi ?? '',
                          kabkota: row.kabkota ?? row.siswa?.kabkota ?? '',
                          negara: row.negara ?? '',
                          negara_bagian: row.negara_bagian ?? '',
                          universitas: row.universitas ?? '',
                          jurusan: row.jurusan ?? '',
                          jenjang_pendidikan: row.jenjang_pendidikan ?? '',
                          status_siswa: row.status_siswa ?? '',
                          status_beasiswa: row.status_beasiswa ?? '',
                          ipk: '',
                        });
                      },
                    },
                  ]
                : []),
            ]}
          />
        )}
        loading={listQuery.isFetching}
        error={listQuery.error instanceof Error ? listQuery.error.message : undefined}
        emptyText={adaFilter ? t('beasiswa.kosong.filter') : t('beasiswa.kosong.data')}
      />

      <BeasiswaFormModal
        open={editId !== null}
        initialValues={editValues}
        title={t('beasiswa.edit')}
        busy={simpanEdit.isPending}
        error={simpanEdit.error instanceof Error ? simpanEdit.error.message : undefined}
        onClose={() => {
          setEditId(null);
          setEditValues(null);
        }}
        onSubmit={(values) => {
          simpanEdit.mutate(values);
        }}
      />

      <SiswaFormModal
        open={formOpen}
        initialValues={null}
        busy={simpanPeserta.isPending}
        error={simpanPeserta.error instanceof Error ? simpanPeserta.error.message : undefined}
        onClose={() => setFormOpen(false)}
        onSubmit={(values) => {
          simpanPeserta.mutate(values);
        }}
      />

      <BeasiswaDetailDrawer
        open={detailSiswaId !== null}
        siswaId={detailSiswaId}
        activeBeasiswaId={activeBeasiswaId}
        onClose={() => {
          setDetailSiswaId(null);
          setActiveBeasiswaId(null);
        }}
      />

      {/* Unggah berkas baru = tambah baris invoice/transkrip untuk seorang siswa. */}
      <PembayaranFormModal
        open={unggahOpen}
        initialValues={null}
        title={t('beasiswa.unggahBerkas')}
        options={opsiPembayaranQuery.data ?? null}
        busy={unggahBaru.isPending}
        error={unggahBaru.error instanceof Error ? unggahBaru.error.message : undefined}
        onClose={() => setUnggahOpen(false)}
        onSubmit={(values, files) => {
          unggahBaru.mutate({ values, files });
        }}
      />
    </ModernPage>
  );
}

/** Tanda kosong untuk sel dokumen — bukan chip palsu. */
function Kosong() {
  return (
    <Typography component="span" sx={{ fontSize: '0.8125rem', color: MODERN.textMuted }}>
      —
    </Typography>
  );
}
