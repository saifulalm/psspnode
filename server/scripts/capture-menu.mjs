/**
 * Menangkap tangkapan layar setiap menu web baru untuk lampiran proposal.
 *
 * Memakai Chrome headless lewat CDP, pola yang sama dengan
 * `scripts/visual-parity.mjs`: login sungguhan dengan kredensial admin,
 * lalu navigasi ke tiap rute dan simpan PNG ukuran penuh ke
 * `docs/proposal-assets/menu/`.
 *
 * Pemakaian:
 *   node scripts/capture-menu.mjs [--base http://localhost:5273] [--out dir]
 *
 * Env opsional: CHROME_BIN, CDP_PORT, MENU_USER, MENU_PASSWORD.
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const CONFIG = {
  base: argOf('base', process.env.MENU_BASE ?? 'http://localhost:5273'),
  out: resolve(
    fileURLToPath(new URL('../../docs/proposal-assets/menu', import.meta.url)),
    argOf('out', '.'),
  ),
  chrome:
    process.env.CHROME_BIN ??
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  port: Number(process.env.CDP_PORT ?? 9333),
  user: process.env.MENU_USER ?? 'admin@pssp.ac.id',
  password: process.env.MENU_PASSWORD ?? 'Admin123!',
  width: 1440,
  height: 900,
  settleMs: Number(process.env.SETTLE_MS ?? 2200),
};

import { RUTE, ruteBeasiswaDetail } from '../../web/src/lib/rute.ts';

/**
 * Menu yang didokumentasikan, urut seperti sidebar.
 *
 * Path dibaca dari `web/src/lib/rute.ts` — sumber yang sama dengan tabel
 * rute `App.tsx`, jadi skrip ini tidak bisa menunjuk halaman yang tidak ada.
 * `penanda` adalah selector yang wajib muncul, jadi tangkapan layar tidak
 * lolos saat rute memantul ke halaman lain atau render gagal.
 */
const MENUS = [
  { id: 'dashboard', path: RUTE.dashboard, label: 'Dashboard', penanda: 'main' },
  { id: 'siswa', path: RUTE.siswa, label: 'Data Siswa', penanda: 'main table, main [role="table"], main' },
  { id: 'data-entry', path: RUTE.siswaBaru, label: 'Data Entry', penanda: 'main form, main' },
  { id: 'analysis', path: RUTE.analysis, label: 'Analysis', penanda: 'main' },
  { id: 'beasiswa', path: RUTE.beasiswa, label: 'Profil Beasiswa', penanda: 'main' },
  {
    id: 'beasiswa-detail',
    path: ruteBeasiswaDetail(151),
    label: 'Profil Beasiswa (detail peserta)',
    penanda: 'main',
  },
  { id: 'pembayaran', path: RUTE.pembayaran, label: 'Invoice & Transkrip', penanda: 'main' },
  { id: 'dokumen', path: RUTE.dokumen, label: 'Link Arsip', penanda: 'main' },
  { id: 'dokumen-upload', path: RUTE.dokumenUpload, label: 'Upload Dokumen', penanda: 'main' },
  { id: 'universitas', path: RUTE.universitas, label: 'Profil Universitas', penanda: 'main' },
  { id: 'jurusan', path: RUTE.jurusan, label: 'Jurusan', penanda: 'main' },
  { id: 'sebaran', path: RUTE.sebaran, label: 'Sebaran Siswa', penanda: 'main' },
  { id: 'users', path: RUTE.users, label: 'Manajemen User', penanda: 'main' },
  { id: 'roles', path: RUTE.roles, label: 'Roles & Permissions', penanda: 'main' },
  { id: 'app-logs', path: RUTE.appLogs, label: 'App Logs', penanda: 'main' },
  { id: 'portal', path: RUTE.portal, label: 'Portal Saya', penanda: 'main' },
];

const PESAN_GAGAL = /terjadi kesalahan|something went wrong|tidak ditemukan|page not found/i;

class CdpClient {
  constructor(url) {
    this.ws = new WebSocket(url, { maxPayload: 256 * 1024 * 1024 });
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((res, rej) => {
      this.ws.once('open', res);
      this.ws.once('error', rej);
    });
    this.ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject: rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      }
    });
  }

  async send(method, params = {}, sessionId) {
    await this.ready;
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          rej(new Error(`CDP timeout: ${method}`));
        }
      }, 45000);
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      /* abaikan */
    }
  }
}

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForCdp(port, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return await res.json();
    } catch {
      /* belum siap */
    }
    await tidur(250);
  }
  throw new Error(`Chrome DevTools tidak siap di port ${port}`);
}

async function evaluate(cdp, sessionId, expression) {
  const { result } = await cdp.send(
    'Runtime.evaluate',
    { expression, returnByValue: true, awaitPromise: true },
    sessionId,
  );
  return result.value;
}

async function waitForSelector(cdp, sessionId, selector, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await evaluate(cdp, sessionId, `!!document.querySelector(${JSON.stringify(selector)})`)) {
      return true;
    }
    await tidur(150);
  }
  return false;
}

async function waitForLoad(cdp, sessionId) {
  for (let i = 0; i < 150; i += 1) {
    if ((await evaluate(cdp, sessionId, 'document.readyState')) === 'complete') return true;
    await tidur(100);
  }
  return false;
}

/** Login lewat event keyboard asli agar state React ikut terbarui. */
async function login(cdp, sessionId) {
  await cdp.send('Page.navigate', { url: `${CONFIG.base}/login` }, sessionId);
  await waitForLoad(cdp, sessionId);
  await waitForSelector(cdp, sessionId, 'input[type="password"]');

  const fokusUser = await evaluate(
    cdp,
    sessionId,
    `(() => {
      const inputs = Array.from(document.querySelectorAll('input'));
      const user = inputs.find((i) => (i.name || '').toLowerCase().includes('username'))
        || inputs.find((i) => i.type === 'text' || i.type === 'email');
      if (!user) return 'missing';
      user.focus();
      user.setSelectionRange(0, user.value.length);
      return 'ok';
    })()`,
  );
  if (fokusUser !== 'ok') throw new Error('Field username tidak ditemukan');
  await cdp.send('Input.insertText', { text: CONFIG.user }, sessionId);

  await evaluate(
    cdp,
    sessionId,
    `(() => {
      const pass = document.querySelector('input[type="password"]');
      if (!pass) return 'missing';
      pass.focus();
      pass.setSelectionRange(0, pass.value.length);
      return 'ok';
    })()`,
  );
  await cdp.send('Input.insertText', { text: CONFIG.password }, sessionId);

  const submit = await evaluate(
    cdp,
    sessionId,
    `(() => {
      const pass = document.querySelector('input[type="password"]');
      const form = pass?.form;
      if (!form) return 'noform';
      form.requestSubmit ? form.requestSubmit() : form.submit();
      return 'submitted';
    })()`,
  );
  if (submit !== 'submitted') throw new Error(`Submit login gagal: ${submit}`);

  const masuk = await waitForSelector(cdp, sessionId, 'nav, main, [role="navigation"]', 25000);
  if (!masuk) throw new Error('Login tidak membuka shell aplikasi');
  await tidur(CONFIG.settleMs);
}

/**
 * Memastikan rute benar-benar memuat halamannya sendiri: URL tidak memantul,
 * ada penanda, isi teks cukup, dan tidak ada pesan error.
 */
async function periksaHalaman(cdp, sessionId, menu) {
  const info = await evaluate(
    cdp,
    sessionId,
    `(() => {
      const main = document.querySelector('main') || document.querySelector('[role="main"]');
      const teks = (main?.innerText || document.body?.innerText || '').replace(/\\s+/g, ' ').trim();
      return {
        path: location.pathname,
        judul: document.title,
        panjang: teks.length,
        cuplikan: teks.slice(0, 160),
        login: !!document.querySelector('input[type="password"]'),
        penanda: ${JSON.stringify(menu.penanda)}.split(',').some((s) => !!document.querySelector(s.trim())),
      };
    })()`,
  );
  const masalah = [];
  if (info.path !== menu.path) masalah.push(`URL jadi ${info.path}, seharusnya ${menu.path}`);
  if (!info.penanda) masalah.push(`penanda "${menu.penanda}" tidak ada`);
  if (info.login) masalah.push('halaman login muncul (sesi hilang)');
  if (info.panjang < 40) masalah.push(`isi halaman terlalu pendek (${info.panjang} karakter)`);
  if (PESAN_GAGAL.test(info.cuplikan)) masalah.push(`pesan error di layar: "${info.cuplikan}"`);
  return { ...info, masalah };
}

async function capture(cdp, sessionId, file) {  const metrics = await cdp.send('Page.getLayoutMetrics', {}, sessionId);
  const size = metrics.cssContentSize ?? metrics.contentSize;
  const height = Math.min(Math.ceil(size.height), 3400);
  const { data } = await cdp.send(
    'Page.captureScreenshot',
    {
      format: 'png',
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: Math.ceil(size.width), height, scale: 1 },
    },
    sessionId,
  );
  writeFileSync(file, Buffer.from(data, 'base64'));
  return { width: Math.ceil(size.width), height };
}

async function main() {
  if (!existsSync(CONFIG.chrome)) {
    console.error(`Chrome tidak ditemukan di ${CONFIG.chrome}. Set CHROME_BIN.`);
    process.exit(2);
  }
  mkdirSync(CONFIG.out, { recursive: true });
  const userDataDir = resolve(tmpdir(), 'pssp-capture-menu-profile');
  rmSync(userDataDir, { recursive: true, force: true });
  mkdirSync(userDataDir, { recursive: true });

  const chrome = spawn(
    CONFIG.chrome,
    [
      '--headless=new',
      `--remote-debugging-port=${CONFIG.port}`,
      `--user-data-dir=${userDataDir}`,
      `--window-size=${CONFIG.width},${CONFIG.height}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--hide-scrollbars',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  let cdp;
  const hasil = [];
  const gagal = [];
  try {
    const version = await waitForCdp(CONFIG.port);
    cdp = new CdpClient(version.webSocketDebuggerUrl);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);
    await cdp.send(
      'Emulation.setDeviceMetricsOverride',
      { width: CONFIG.width, height: CONFIG.height, deviceScaleFactor: 1, mobile: false },
      sessionId,
    );

    // Halaman login (sebelum masuk) lebih dulu.
    await cdp.send('Page.navigate', { url: `${CONFIG.base}/login` }, sessionId);
    await waitForLoad(cdp, sessionId);
    await waitForSelector(cdp, sessionId, 'input[type="password"]');
    await tidur(800);
    const loginShot = resolve(CONFIG.out, '00-login.png');
    hasil.push({ id: 'login', ...(await capture(cdp, sessionId, loginShot)) });

    await login(cdp, sessionId);

    for (const menu of MENUS) {
      await cdp.send('Page.navigate', { url: `${CONFIG.base}${menu.path}` }, sessionId);
      await waitForLoad(cdp, sessionId);
      await tidur(CONFIG.settleMs);
      const cek = await periksaHalaman(cdp, sessionId, menu);
      const file = resolve(CONFIG.out, `${menu.id}.png`);
      const dim = await capture(cdp, sessionId, file);
      const baris = { id: menu.id, label: menu.label, path: menu.path, ...dim, ...cek };
      hasil.push(baris);
      if (cek.masalah.length > 0) {
        gagal.push(menu);
        console.error(`GAGAL ${menu.id} (${menu.path}): ${cek.masalah.join('; ')}`);
      } else {
        console.log(`OK ${menu.id} ${dim.width}x${dim.height} ${cek.panjang} karakter`);
      }
    }

    await cdp.send('Target.closeTarget', { targetId });
  } finally {
    cdp?.close();
    chrome.kill();
  }

  writeFileSync(resolve(CONFIG.out, 'index.json'), JSON.stringify(hasil, null, 1));
  if (gagal.length > 0) {
    console.error(`\n${gagal.length} menu gagal: ${gagal.map((m) => m.path).join(', ')}`);
    process.exitCode = 1;
    return;
  }
  console.log(`\nSelesai: ${hasil.length} tangkapan layar di ${CONFIG.out}`);
}

await main();
