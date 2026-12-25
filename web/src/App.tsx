import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { canAccessDashboard } from '@pssp/shared';
import { useAuth } from './auth/AuthContext';
import { PenjagaFiturSiswa } from './auth/PenjagaFiturSiswa';
import { AppShell } from './layouts/AppShell';
import { LoginPage } from './features/auth/LoginPage';
import { LoginSiswaPage } from './features/auth/LoginSiswaPage';
import { LoginSaatMasuk } from './features/auth/LoginSaatMasuk';
import { PasswordResetRequestPage } from './features/auth/PasswordResetRequestPage';
import { PasswordResetUpdatePage } from './features/auth/PasswordResetUpdatePage';
import { GantiPasswordPage } from './features/auth/GantiPasswordPage';
import { SiswaListPage } from './features/siswa/SiswaListPage';
import { BeasiswaListPage } from './features/beasiswa/BeasiswaListPage';
import { BeasiswaDetailPageRoute } from './features/beasiswa/BeasiswaDetailPage';
import { PembayaranListPage } from './features/pembayaran/PembayaranListPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { AppLogsPage } from './features/logs/AppLogsPage';
import { DokumenListPage } from './features/dokumen/DokumenListPage';
import { DokumenUploadListPage } from './features/dokumen-upload/DokumenUploadListPage';
import { UserListPage } from './features/users/UserListPage';
import { AksesSiswaPage } from './features/akses-siswa/AksesSiswaPage';
import { PengaturanDokumenPage } from './features/pengaturan/PengaturanDokumenPage';
import { RolesPage } from './features/roles/RolesPage';
import { RolePermissionsPage } from './features/roles/RolePermissionsPage';
import { ForumPage } from './features/forum/ForumPage';
import { PortalPage } from './features/portal/PortalPage';
import { ProfilSiswaPage } from './features/portal/ProfilSiswaPage';
import { ProfilUniversitasPage } from './features/universitas/ProfilUniversitasPage';
import { KatalogJurusanPage } from './features/katalog-jurusan/KatalogJurusanPage';
import { JurusanPage } from './features/jurusan/JurusanPage';
import { SebaranPage } from './features/sebaran/SebaranPage';
import { AlumniListPage } from './features/alumni/AlumniListPage';
import { DataEntryPage } from './features/data-entry/DataEntryPage';
import { LembarProvinsiPage } from './features/analysis/LembarProvinsiPage';
import { DashboardAnalisisPage } from './features/analysis/demografi/DashboardAnalisisPage';
import { ReportCenterPage } from './features/reports/ReportCenterPage';
import { SnackbarProvider } from './components/SnackbarHost';

/**
 * Routing aplikasi.
 *
 * Guard rute: belum login → arahkan ke `/login`. Sudah login → dashboard.
 */

export function App() {
  const { user, loading } = useAuth();
  const lokasi = useLocation();

  if (loading) {
    return (
      <Box sx={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        {/* Login siswa — jalur terpisah: hanya email + akun role `siswa`.
            Formulir petugas tetap di `/login` tanpa perubahan. */}
        <Route path="/login/siswa" element={<LoginSiswaPage />} />
        {/* Modul password manager — dapat diakses tanpa login (user lupa
            password). Legacy memakai layout `info_layout`, bukan shell
            dengan sidebar. */}
        <Route path="/passwordmanager" element={<PasswordResetRequestPage />} />
        <Route
          path="/passwordmanager/updatepassword"
          element={<PasswordResetUpdatePage />}
        />
        <Route path="*" element={<LoginPage />} />
      </Routes>
    );
  }

  const siswa = user.roles?.trim().toLowerCase() === 'siswa';
  /**
   * Administrator — satu-satunya role yang boleh mengelola akses & role.
   *
   * Bila `user.roles` belum terisi (mis. sesi yang belum memuat profil
   * lengkap), biarkan halaman dirender: endpoint server yang menjadi
   * sumber kebenaran dan menolak dengan 403.
   */
  const admin = user.roles ? user.roles.trim().toLowerCase() === 'administrator' : true;
  /**
   * Beranda sesuai role.
   *
   * Akun `siswa` mendarat di portal read-only. Role yang tak boleh melihat
   * isi dashboard (`gubernur`, `kemenlu`) tetap mendarat di `DashboardPage`
   * — di sana ada empty state yang jujur ("ringkasan tidak tersedia untuk
   * peran Anda"), paritas legacy `app/views/partials/home/index.php`.
   * Tanpa cabang ini mereka akan menerima alert galat dari endpoint
   * agregat global yang memang menolak mereka (403).
   */
  const beranda = siswa
    ? <PortalPage />
    : canAccessDashboard(user.roles)
      ? <DashboardAnalisisPage />
      : <DashboardPage />;

  // Akun dengan kata sandi awal WAJIB menggantinya sebelum boleh memakai
  // aplikasi. Server menegakkan (403 pada endpoint lain); di sisi klien
  // ini cuma redirect supaya pengguna tak melihat error secara membingungkan.
  if (user.wajib_ganti_password) {
    return (
      <SnackbarProvider>
        <Routes>
          <Route path="/ganti-password" element={<GantiPasswordPage />} />
          <Route path="*" element={<Navigate to="/ganti-password" replace />} />
        </Routes>
      </SnackbarProvider>
    );
  }

  // Password manager tetap tampil tanpa kerangka sidebar.
  if (lokasi.pathname.startsWith('/passwordmanager')) {
    return (
      <SnackbarProvider>
        <Routes>
          <Route path="/passwordmanager" element={<PasswordResetRequestPage />} />
          <Route
            path="/passwordmanager/updatepassword"
            element={<PasswordResetUpdatePage />}
          />
        </Routes>
      </SnackbarProvider>
    );
  }

  return (
    <SnackbarProvider>
      <AppShell>
        <Routes>
          <Route path="/login" element={<LoginSaatMasuk />} />
          <Route index element={beranda} />
          {/* R32: TUKAR ISI. Menu "Dashboard" (`/dashboard`) kini menampilkan
              Dashboard Analisis & Demografi; menu "Analysis" (`/analysis`)
              menampilkan dashboard lama (globe + KPI + drill-down).
              Isi lama R25 dipindah, bukan dihapus. */}
          <Route path="/dashboard" element={beranda} />
          {/* Portal mahasiswa — akun role `siswa` langsung mendarat di sini.
              Read-only: tidak ada aksi tambah/ubah/hapus di halaman ini. */}
          <Route path="/portal" element={<PortalPage />} />
          <Route path="/portal/profil" element={<ProfilSiswaPage />} />
          <Route path="/portal/forum" element={siswa || user.roles === 'administrator'
            ? <ForumPage admin={!siswa} /> : <Navigate to="/" replace />} />
          <Route path="/siswa" element={<SiswaListPage />} />
          {/* "Data Entry" di nav menunjuk ke `siswa/create`; tanpa route ini
              menu jatuh ke dashboard. Formulir membuat siswa + beasiswa. */}
          <Route path="/siswa/create" element={<DataEntryPage />} />
          {/* R32: `/analysis` kini dashboard lama (globe/KPI/drill-down).
              Dashboard analisis & demografi pindah ke `/dashboard`. */}
          <Route path="/analysis" element={<DashboardPage />} />
          <Route path="/analysis/provinsi" element={<LembarProvinsiPage />} />
          <Route path="/beasiswa" element={<PenjagaFiturSiswa page="beasiswa"><BeasiswaListPage /></PenjagaFiturSiswa>} />
          {/* Halaman profil Beasiswa PENUH (R15) — menggantikan drawer
              560px. Route `beasiswa/:id` harus setelah `beasiswa`. */}
          <Route path="/beasiswa/:id" element={<BeasiswaDetailPageRoute />} />
          {/* Halaman "Invoice & Transkrip" — path `pembayaran` sudah dipakai
              legacy (menu sidebar menunjuk ke sini). */}
          <Route path="/pembayaran" element={<PenjagaFiturSiswa page="pembayaran"><PembayaranListPage /></PenjagaFiturSiswa>} />
          {/* Halaman "App Logs" (R16) — read-only. Path `app-logs` sudah
              ada di `nav.ts`, jadi nav tak perlu diubah. */}
          <Route path="/app-logs" element={<AppLogsPage />} />
          {/* Halaman "Link Arsip" & "Upload Dokumen" (R17) — read-only.
              Path `dokumen` & `dokumen-upload` sudah ada di `nav.ts`. */}
          <Route path="/dokumen" element={<PenjagaFiturSiswa page="dokumen"><DokumenListPage /></PenjagaFiturSiswa>} />
          <Route path="/dokumen-upload" element={<PenjagaFiturSiswa page="dokumen_upload"><DokumenUploadListPage /></PenjagaFiturSiswa>} />
          {/* Halaman "Manajemen User" (R16) — hanya administrator.
              Path `users` sudah ada di `nav.ts`, jadi nav tak perlu diubah. */}
          <Route path="/users" element={admin ? <UserListPage /> : <Navigate to="/" replace />} />
          {/* Akses Siswa — administrator menentukan fitur per siswa. */}
          <Route path="/akses-siswa" element={admin ? <AksesSiswaPage /> : <Navigate to="/" replace />} />
          {/* Pengaturan Akses Dokumen — administrator menentukan kebijakan
              unduh berkas peserta. Server menolak role lain dengan 403. */}
          <Route path="/pengaturan-dokumen" element={admin ? <PengaturanDokumenPage /> : <Navigate to="/" replace />} />
          {/* Roles & Role Permissions — hanya administrator. Server menolak
              role lain dengan 403 (`requireRole('administrator')`); guard
              frontend cuma supaya tak ada jalan buntu. */}
          <Route path="/roles" element={admin ? <RolesPage /> : <Navigate to="/" replace />} />
          <Route path="/role-permissions" element={admin ? <RolePermissionsPage /> : <Navigate to="/" replace />} />
          {/* Halaman "Profil Universitas" & "Jurusan" (Atrium Virtual) —
              path sama dengan `nav.ts`; sebelumnya keduanya jatuh ke
              dashboard karena belum punya route. */}
          <Route path="/profil-universitas" element={<ProfilUniversitasPage />} />
          <Route path="/universitas" element={<PenjagaFiturSiswa page="universitas"><ProfilUniversitasPage /></PenjagaFiturSiswa>} />
          <Route path="/jurusan" element={<PenjagaFiturSiswa page="jurusan"><JurusanPage /></PenjagaFiturSiswa>} />
          {/* Halaman "Katalog Jurusan" — arsitektur Master-Detail: 1 jurusan dapat banyak universitas, tanpa pindah halaman. */}
          <Route path="/katalog-jurusan" element={<PenjagaFiturSiswa page="jurusan"><KatalogJurusanPage /></PenjagaFiturSiswa>} />
          {/* Halaman "Sebaran Siswa" — peta kepadatan per provinsi sekaligus
              pintu masuk ke profil kampus & jurusan tiap wilayah. */}
          <Route path="/sebaran" element={<SebaranPage />} />
          {/* R26: Report Center — pivot generik atas 6 dataset. Page key
              tetap `home` supaya ACL matrix tak berubah. */}
          <Route path="/reports" element={<ReportCenterPage />} />
          {/* Halaman "Alumni" (R20) — menu legacy di navbar kanan
              (`Menu::$navbartopright`). READ-ONLY: list, rincian, filter. */}
          <Route path="/alumni" element={<AlumniListPage />} />
          {/* Path lain → beranda sesuai role, bukan halaman kosong. */}
          <Route path="*" element={<Navigate to={siswa ? '/portal' : '/'} replace />} />
        </Routes>
      </AppShell>
    </SnackbarProvider>
  );
}
