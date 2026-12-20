import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Box, CircularProgress } from '@mui/material';
import { useAuth } from './auth/AuthContext';
import { AppShell } from './layouts/AppShell';
import { LoginPage } from './features/auth/LoginPage';
import { LoginSiswaPage } from './features/auth/LoginSiswaPage';
import { LoginSaatMasuk } from './features/auth/LoginSaatMasuk';
import { PasswordResetRequestPage } from './features/auth/PasswordResetRequestPage';
import { PasswordResetUpdatePage } from './features/auth/PasswordResetUpdatePage';
import { SiswaListPage } from './features/siswa/SiswaListPage';
import { BeasiswaListPage } from './features/beasiswa/BeasiswaListPage';
import { BeasiswaDetailPageRoute } from './features/beasiswa/BeasiswaDetailPage';
import { PembayaranListPage } from './features/pembayaran/PembayaranListPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { AppLogsPage } from './features/logs/AppLogsPage';
import { DokumenListPage } from './features/dokumen/DokumenListPage';
import { DokumenUploadListPage } from './features/dokumen-upload/DokumenUploadListPage';
import { UserListPage } from './features/users/UserListPage';
import { RolesPage } from './features/roles/RolesPage';
import { ForumPage } from './features/forum/ForumPage';
import { PortalPage } from './features/portal/PortalPage';
import { ProfilSiswaPage } from './features/portal/ProfilSiswaPage';
import { ProfilUniversitasPage } from './features/universitas/ProfilUniversitasPage';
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
  /** Beranda sesuai role. Akun `siswa` mendarat di portal read-only. */
  const beranda = siswa ? <PortalPage /> : <DashboardPage />;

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
          {/* R25: `/analysis` DIGANTI TOTAL menjadi dashboard analisis &
              demografi (peta + demografi). Isi lama R21 (lembar per provinsi)
              pindah ke `/analysis/provinsi` — dipindah, tak dihapus. */}
          <Route path="/analysis" element={<DashboardAnalisisPage />} />
          <Route path="/analysis/provinsi" element={<LembarProvinsiPage />} />
          <Route path="/beasiswa" element={<BeasiswaListPage />} />
          {/* Halaman profil Beasiswa PENUH (R15) — menggantikan drawer
              560px. Route `beasiswa/:id` harus setelah `beasiswa`. */}
          <Route path="/beasiswa/:id" element={<BeasiswaDetailPageRoute />} />
          {/* Halaman "Invoice & Transkrip" — path `pembayaran` sudah dipakai
              legacy (menu sidebar menunjuk ke sini). */}
          <Route path="/pembayaran" element={<PembayaranListPage />} />
          {/* Halaman "App Logs" (R16) — read-only. Path `app-logs` sudah
              ada di `nav.ts`, jadi nav tak perlu diubah. */}
          <Route path="/app-logs" element={<AppLogsPage />} />
          {/* Halaman "Link Arsip" & "Upload Dokumen" (R17) — read-only.
              Path `dokumen` & `dokumen-upload` sudah ada di `nav.ts`. */}
          <Route path="/dokumen" element={<DokumenListPage />} />
          <Route path="/dokumen-upload" element={<DokumenUploadListPage />} />
          {/* Halaman "Manajemen User" (R16) — read-only. Path `users`
              sudah ada di `nav.ts`, jadi nav tak perlu diubah. */}
          <Route path="/users" element={<UserListPage />} />
          {/* Roles & Akses — hanya administrator yang punya aksi `users.edit`
              dan `users.accountedit`; menu baru muncul untuk role itu. */}
          <Route path="/roles" element={<RolesPage />} />
          <Route path="/role-permissions" element={<RolesPage />} />
          {/* Halaman "Profil Universitas" & "Jurusan" (Atrium Virtual) —
              path sama dengan `nav.ts`; sebelumnya keduanya jatuh ke
              dashboard karena belum punya route. */}
          <Route path="/profil-universitas" element={<ProfilUniversitasPage />} />
          <Route path="/universitas" element={<ProfilUniversitasPage />} />
          <Route path="/jurusan" element={<JurusanPage />} />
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
