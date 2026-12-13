/**
 * Probe cepat endpoint "lembar provinsi" (R21).
 *
 * Dipakai untuk verifikasi manual: login → panggil
 * /api/dashboard/analytics/provinsi untuk beberapa role, lalu cetak ringkas
 * KPI-nya. Tidak mengubah data.
 * Autentikasi memakai COOKIE session (`pssp.sid`) — bukan token bearer,
 * sama seperti `scripts/e2e-check.mjs`.
 */

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4010';

const AKUN = [
  { label: 'administrator', username: 'admin@pssp.ac.id', password: 'Admin123!' },
  { label: 'provinsi', username: 'provinsi@pssp.ac.id', password: 'Provinsi123!' },
  { label: 'kabkota', username: 'kabkota@pssp.ac.id', password: 'Kabkota123!' },
  { label: 'siswa', username: 'siswa@pssp.ac.id', password: 'Siswa123!' },
];

async function login(username, password) {
  const response = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const body = await response.json();
  if (response.status !== 200) {
    throw new Error(`login ${username} gagal: ${response.status} ${JSON.stringify(body).slice(0, 200)}`);
  }
  const setCookie = response.headers.getSetCookie?.() ?? [];
  return setCookie.map((item) => item.split(';')[0]).join('; ');
}

async function main() {
  for (const akun of AKUN) {
    try {
      const cookie = await login(akun.username, akun.password);
      const response = await fetch(`${BASE}/api/dashboard/analytics/provinsi?provinsi=Papua`, {
        headers: { Cookie: cookie },
      });
      const body = await response.json();
      const lembar = body.data ?? {};
      console.log(
        `[${akun.label}] status=${response.status} provinsi="${lembar.provinsi}" dalamScope=${lembar.dalamScope} ` +
          `peserta=${lembar.kpi?.peserta} baris=${lembar.kpi?.barisBeasiswa} ` +
          `daftarProvinsi=${(lembar.daftarProvinsi ?? []).map((p) => `${p.provinsi}:${p.total}`).join(', ')}`,
      );
    } catch (error) {
      console.log(`[${akun.label}] GAGAL: ${error.message}`);
    }
  }
}

main();
