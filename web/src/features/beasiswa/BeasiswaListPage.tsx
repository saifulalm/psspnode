import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Box, Button, useMediaQuery } from '@mui/material';
import { STATUS_BEASISWA, STATUS_SISWA } from '@pssp/shared';
import { ModernPage } from '../../components/modern/ModernPage';
import { ModernPageHeader } from '../../components/modern/ModernPageHeader';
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
import { pecahJenjang } from './beasiswa.schema';
import { MODERN } from '../../theme/modernTokens';
import { useI18n } from '../../i18n/I18nProvider';

/**
 * Halaman Profil Beasiswa — redesign R13 (multi-jenjang).
 *
 * PERUBAHAN BESAR dari R12:
 *
 * 1. **Tabel dikelompokkan per PESERTA, bukan per baris `beasiswa`.**
 *   ofa Legacy (dan R11/R12) menampilkan satu baris per record
 *    `beasiswa`. Padahal tabel itu punya FK `siswa_id` TANPA UNIQUE —
 *    satu peserta bisa punya beberapa baris (S1, S2, S3). Akibatnya
 *    peserta dengan S1 + S2 tampil DUA kali, dan baris S1-nya terpisah
 *    dari S2-nya. Sekarang: SATU baris per peserta, dengan kolom
 *    "Jenjang" berisi seluruh jenjang-nya (mis. "S1 · S2").
 *
 * 2. **Drawer menampilkan SEMUA jenjang.** Drawer mengambil
 *    `GET /api/siswa/:id/beasiswa` (semua baris sekaligus), lalu
 *    menampilkan satu kartu per jenjang. Inilah jawaban atas "kalau
 *    sudah ada S2, S1 juga harus terbaca detail".
 *
 * 3. **Edit mencakup 37 field `beasiswa`** (bukan 14 seperti R11) —
 *    modal edit punya tab per kelompok field.
 *
 * 4. **Filter jenjang bersifat relasional** — memilih "S2" memunculkan
 *    peserta yang punya S2 (bukan hanya baris S2-nya).
 *
 * Data & perilaku lain tetap sama dengan R6 (parity legacy):
 * - default urut `nama_siswa ASC`, `limit` 100 (`MAX_RECORD_COUNT`),
 * - status siswa memakai badge, aksi Print/Lihat/Edit.
 */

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

/** Halaman list Beasiswa. */
export function BeasiswaListPage() {
  const { t } = useI18n();
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const { show: showPesan } = useSnackbar();

  const [search, setSearch] = useState('');
  const [statusSiswa, setStatusSiswa] = useState('');
  const [statusBeasiswa, setStatusBeasiswa] = useState('');
  const [jenjang, setJenjang] = useState('');
  const [page, setPage] = useState(1);
  // Legacy memakai `MAX_RECORD_COUNT` = 100 baris per halaman.
  const [limit, setLimit] = useState(100);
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

  const listQuery = useQuery({
    queryKey: [
      'beasiswa',
      { search, statusSiswa, statusBeasiswa, jenjang, page, limit, sortField, sortDirection },
    ],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', String(limit));
      params.set('orderby', sortField ?? 'nama_siswa');
      params.set('ordertype', sortDirection);

      if (search.trim()) params.set('search', search.trim());
      if (statusSiswa) params.set('status_siswa', statusSiswa);
      if (statusBeasiswa) params.set('status_beasiswa', statusBeasiswa);
      if (jenjang) params.set('jenjang_pendidikan', jenjang);

      // Endpoint `/peserta` mengembalikan satu baris per PESERTA (bukan
      // per record beasiswa) dengan seluruh jenjang-nya sekaligus.
      const response = await apiGet<BeasiswaRow[]>('/api/beasiswa/peserta?' + params.toString());
      return {
        rows: response.data ?? [],
        meta: response.meta ?? { total: 0, page, limit, pages: 1 },
      };
    },
  });

  const kolom = useMemo<ModernColumn<BeasiswaRow>[]>(
    () => [
      {
        field: 'nama_siswa',
        header: 'Nama Siswa',
        sortable: true,
        render: (row) => row.nama_siswa ?? row.siswa?.nama ?? '',
      },
      {
        field: 'provinsi',
        header: 'Provinsi',
        sortable: true,
        render: (row) => row.provinsi ?? row.siswa?.provinsi ?? '',
      },
      {
        field: 'kabkota',
        header: 'Kab/Kota',
        sortable: true,
        // Kolom `kabkota` tidak ada di tabel `beasiswa` — nilainya hanya
        // tersedia lewat relasi `siswa`.
        render: (row) => row.kabkota ?? row.siswa?.kabkota ?? '',
      },
      {
        // Kolom BARU (R13): seluruh jenjang milik peserta dalam satu sel.
        field: 'jenjang_pendidikan',
        header: 'Jenjang',
        sortable: true,
        render: (row) => {
          const daftar = row.jenjang_list ?? [];
          if (daftar.length === 0) {
            return row.jenjang_pendidikan ?? '—';
          }
          return (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
              {daftar.map((nilai) => (
                <Box
                  key={nilai}
                  component="span"
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '2px 8px',
                    borderRadius: '999px',
                    fontSize: '0.6875rem',
                    fontWeight: 700,
                    background: MODERN.primaryLight,
                    color: MODERN.primary,
                    border: `1px solid ${MODERN.primary}22`,
                  }}
                >
                  {nilai}
                </Box>
              ))}
            </Box>
          );
        },
      },
      {
        field: 'status_siswa',
        header: 'Status Siswa',
        sortable: true,
        render: (row) => <StatusBadge value={row.status_siswa} />,
      },
      { field: 'status_beasiswa', header: 'Status Beasiswa', sortable: true },
      { field: 'negara', header: 'Negara' },
      { field: 'negara_bagian', header: 'Negara Bagian' },
      { field: 'universitas', header: 'Universitas', sortable: true },
      { field: 'jurusan', header: 'Jurusan', sortable: true },
    ],
    [],
  );

  const baris = listQuery.data?.rows ?? [];
  const total = listQuery.data?.meta.total ?? 0;

  // Nilai filter untuk `FilterBar` (kunci sama dengan state di atas).
  const filterValue = useMemo(
    () => ({
      search,
      status_siswa: statusSiswa,
      status_beasiswa: statusBeasiswa,
      jenjang_pendidikan: jenjang,
    }),
    [search, statusSiswa, statusBeasiswa, jenjang],
  );

  const fields = useMemo<FilterField[]>(
    () => [
      { name: 'search', label: 'Search', placeholder: 'Cari nama, universitas, jurusan…', minWidth: 260 },
      { name: 'status_siswa', label: 'Status Siswa', options: [...STATUS_SISWA], minWidth: 170 },
      { name: 'status_beasiswa', label: 'Status Beasiswa', options: [...STATUS_BEASISWA], minWidth: 180 },
      {
        name: 'jenjang_pendidikan',
        label: 'Jenjang',
        options: ['S1', 'S2', 'S3'],
        minWidth: 150,
      },
    ],
    [],
  );

  return (
    <ModernPage>
      <ModernPageHeader
        title={t('beasiswa.judul')}
        subtitle={t('beasiswa.sub')}
        actions={
          can('beasiswa', 'add') ? (
            // Legacy: tombol "Tambah" di halaman Beasiswa mengarah ke
            // `siswa/add` — yaitu form tambah SISWA. Versi web lama memakai
            // link ke route yang tak pernah terdaftar (selalu redirect ke
            // dashboard), jadi tombolnya tak pernah bekerja. Sekarang form
            //-nya dibuka langsung lewat `SiswaFormModal`.
            <Button
              type="button"
              variant="contained"
              disableElevation
              onClick={() => setFormOpen(true)}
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
              Tambah
            </Button>
          ) : null
        }
      />

      <FilterBar
        fields={fields}
        value={filterValue}
        onChange={(name, nilai) => {
          if (name === 'search') setSearch(nilai);
          if (name === 'status_siswa') setStatusSiswa(nilai);
          if (name === 'status_beasiswa') setStatusBeasiswa(nilai);
          if (name === 'jenjang_pendidikan') setJenjang(nilai);
          setPage(1);
        }}
        onReset={() => {
          setSearch('');
          setStatusSiswa('');
          setStatusBeasiswa('');
          setJenjang('');
          setPage(1);
        }}
        summary={
          total > 0 ? `${total} data penerima beasiswa` : 'Belum ada data'
        }
      />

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
        emptyText="Tidak ada data beasiswa"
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
    </ModernPage>
  );
}
