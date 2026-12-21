import { apiGet, apiPatch, apiPost, apiPut, apiRequest } from '../../api/client';

/**
 * Klien API forum siswa.
 *
 * Bentuk data mengikuti forum umum: indeks kategori → daftar topik →
 * halaman topik berisi balasan.
 */

/** Ringkasan penulis + waktu pada satu baris topik. */
export interface ForumRingkas {
  id: string;
  judul: string | null;
  created_at: string;
  penulis: string;
}

/** Satu kategori pada indeks forum. */
export interface ForumKategori {
  id: string;
  slug: string;
  nama: string;
  deskripsi: string | null;
  /** Urutan tampil kategori di indeks forum. */
  urutan: number;
  jumlah_topik: number;
  jumlah_balasan: number;
  terbaru: ForumRingkas | null;
}

/** Satu posting (topik atau balasan) dari API. */
export interface ForumPosting {
  id: string;
  judul: string | null;
  isi: string;
  created_at: string;
  views: number;
  dipin: boolean;
  dikunci: boolean;
  penulis: string;
}

/** Baris daftar topik — posting + statistik diskusinya. */
export interface ForumTopik extends ForumPosting {
  jumlah_balasan: number;
  terakhir: { created_at: string; penulis: string } | null;
}

/** Halaman daftar topik. */
export interface ForumDaftarTopik {
  kategori: { id: string; slug: string; nama: string; deskripsi: string | null } | null;
  /** Kata kunci pencarian yang sedang aktif (null bila tidak mencari). */
  cari: string | null;
  halaman: number;
  perHalaman: number;
  total: number;
  totalHalaman: number;
  items: ForumTopik[];
}

/** Halaman detail topik + balasan. */
export interface ForumDetail {
  topik: ForumPosting & { kategori: { slug: string; nama: string } };
  halaman: number;
  perHalaman: number;
  total: number;
  totalHalaman: number;
  balasan: ForumPosting[];
}

/** Pengaturan forum (nama & deskripsi) — diatur administrator. */
export interface ForumPengaturan {
  nama: string;
  deskripsi: string | null;
}

/** Indeks forum: pengaturan + seluruh kategori beserta statistiknya. */
export function fetchKategoriForum() {
  return apiGet<{ pengaturan: ForumPengaturan; items: ForumKategori[] }>('/api/forum/kategori');
}

/** Simpan pengaturan forum (khusus administrator). */
export function simpanPengaturanForum(body: { nama: string; deskripsi?: string }) {
  return apiPut<ForumPengaturan>('/api/forum/pengaturan', body);
}

/** Ubah kategori (nama/deskripsi/urutan) — khusus administrator. */
export function ubahKategoriForum(
  id: string,
  body: { nama?: string; deskripsi?: string | null; urutan?: number },
) {
  return apiPatch<{ id: string; slug: string; nama: string; deskripsi: string | null; urutan: number }>(
    `/api/forum/kategori/${id}`,
    body,
  );
}

/** Moderasi topik: sematkan / kunci / ubah judul — khusus administrator. */
export function moderasiTopikForum(
  id: string,
  body: { dipin?: boolean; dikunci?: boolean; judul?: string },
) {
  return apiPatch<ForumPosting>(`/api/forum/topik/${id}`, body);
}

/** Daftar topik satu kategori pada halaman tertentu (dengan pencarian judul). */
export function fetchDaftarTopik(slug: string, halaman = 1, cari = '') {
  const kata = cari.trim();
  return apiGet<ForumDaftarTopik>(
    `/api/forum/topik?kategori=${encodeURIComponent(slug)}&halaman=${halaman}` +
      (kata ? `&cari=${encodeURIComponent(kata)}` : ''),
  );
}

/** Detail topik beserta balasan pada halaman tertentu. */
export function fetchDetailTopik(id: string, halaman = 1) {
  return apiGet<ForumDetail>(`/api/forum/topik/${id}?halaman=${halaman}`);
}

/** Buat topik baru di kategori tertentu. */
export function buatTopikForum(body: { judul: string; isi: string; kategoriId: string }) {
  return apiPost<ForumPosting>('/api/forum/topik', body);
}

/** Kirim balasan pada satu topik. */
export function buatBalasanForum(id: string, isi: string) {
  return apiPost<ForumPosting>(`/api/forum/topik/${id}/balasan`, { isi });
}

/** Sembunyikan topik atau balasan (khusus administrator). */
export function sembunyikanPosting(id: string) {
  return apiRequest<void>(`/api/forum/posting/${id}`, { method: 'DELETE' });
}
