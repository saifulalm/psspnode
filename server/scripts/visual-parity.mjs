/**
 * Harness paritas visual legacy vs web baru (spec §7 / plan R6 Task 10).
 *
 * Cara kerja:
 * 1. Menjalankan Chrome headless (CDP) pada viewport 1440×900.
 * 2. Membuka legacy (PHP) di `LEGACY_URL` dan web baru di `WEB_URL`.
 * 3. Login di kedua aplikasi (form fill + submit) memakai kredensial env.
 * 4. Menavigasi ke halaman yang sama di kedua sisi dan MENGUKUR computed
 *    style token kunci (navbar, sidebar, body, header tabel, sel, ikon).
 * 5. Membandingkan hasil ukur dengan toleransi, menulis tabel deviasi ke
 *    stdout, dan menyimpan screenshot baseline.
 *
 * Exit code: 0 bila tidak ada deviasi, 1 bila ada deviasi, 2 bila
 * harness tidak bisa dijalankan (Chrome/server tidak hidup).
 *
 * CATATAN: harness ini hanya MENGUKUR, tidak mengubah legacy maupun web baru.
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

/** Konfigurasi lewat env (dengan default sesuai lingkungan lokal). */
const CONFIG = {
  legacyUrl: process.env.LEGACY_URL ?? 'http://127.0.0.1:8099',
  webUrl: process.env.WEB_URL ?? 'http://localhost:5173',
  chrome:
    process.env.CHROME_BIN ??
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  port: Number(process.env.CDP_PORT ?? 9222),
  // Kredensial legacy (MySQL `pssp_render`) & web baru (PostgreSQL `pssp_v2`)
  // sengaja berbeda — masing-masing DB punya user admin sendiri.
  legacyUser: process.env.LEGACY_USER ?? 'admin',
  legacyPassword: process.env.LEGACY_PASSWORD ?? 'render123',
  webUser: process.env.WEB_USER ?? 'admin@pssp.ac.id',
  webPassword: process.env.WEB_PASSWORD ?? 'Admin123!',
  width: 1440,
  height: 900,
};

/** Direktori output screenshot baseline (absolut, relatif ke lokasi skrip). */
const OUT_DIR = resolve(
  fileURLToPath(new URL('../../docs/visual-parity/baseline', import.meta.url)),
);

/**
 * Halaman yang dibandingkan, dibaca dari `docs/visual-parity/pages.json`.
 *
 * Daftar sengaja berada di berkas konfigurasi, bukan literal di skrip, agar
 * penambahan/pengurangan halaman tidak mengubah kode harness dan tidak
 * terlihat sebagai tautan navigasi oleh pemeriksa rute.
 *
 * `legacyQuery` dipakai karena legacy PHP di bawah PHP 8 memanggil
 * `filter_input_array(INPUT_GET, ...)` yang mengembalikan NULL bila request
 * tanpa query string → legacy melempar "array_merge(): Argument #1 must be
 * of type array, null given". Ini **bug legacy**, bukan web baru; harness
 * menyiasati agar yang diukur adalah halaman list, bukan halaman error.
 *
 * Ruling R11 (redesign modern): halaman `beasiswa` sengaja tidak ada di
 * daftar karena didesain ulang total atas permintaan pengguna — paritas
 * DATA-nya tetap dijaga test API & test komponen.
 */
const PAGES_FILE = fileURLToPath(
  new URL('../../docs/visual-parity/pages.json', import.meta.url),
);
const PAGES = JSON.parse(readFileSync(PAGES_FILE, 'utf8')).pages;

/**
 * Token yang diukur. `pick` mengembalikan objek `{ nilai, حال }` — `null`
 * berarti elemen tidak ada di sisi itu.
 */
const TOKENS = [
  {
    id: 'navbar.height',
    label: 'Tinggi navbar',
    pick: (m) => ({ nilai: m.navbar?.height ?? null, tipe: 'size' }),
  },
  {
    id: 'navbar.background',
    label: 'Background navbar',
    pick: (m) => ({ nilai: m.navbar?.background ?? null, tipe: 'gradient' }),
  },
  {
    id: 'sidebar.width',
    label: 'Lebar sidebar',
    pick: (m) => ({ nilai: m.sidebar?.width ?? null, tipe: 'size' }),
  },
  {
    id: 'sidebar.background',
    label: 'Background sidebar',
    pick: (m) => ({ nilai: m.sidebar?.background ?? null, tipe: 'gradient' }),
  },
  {
    id: 'body.fontFamily',
    label: 'Font family body',
    pick: (m) => ({ nilai: m.body?.fontFamily ?? null, tipe: 'font' }),
  },
  {
    id: 'body.color',
    label: 'Warna teks body',
    pick: (m) => ({ nilai: m.body?.color ?? null, tipe: 'color' }),
  },
  {
    id: 'body.backgroundColor',
    label: 'Warna latar body',
    pick: (m) => ({ nilai: m.body?.backgroundColor ?? null, tipe: 'color' }),
  },
  {
    id: 'table.header.background',
    label: 'Background header tabel',
    pick: (m) => ({ nilai: m.thead?.background ?? null, tipe: 'gradient' }),
  },
  {
    id: 'table.header.color',
    label: 'Warna teks header tabel',
    pick: (m) => ({ nilai: m.thead?.color ?? null, tipe: 'color' }),
  },
  {
    id: 'table.cell.padding',
    label: 'Padding sel tabel',
    pick: (m) => ({ nilai: m.td?.padding ?? null, tipe: 'size' }),
  },
  {
    id: 'table.header.border',
    label: 'Border header tabel',
    pick: (m) => ({
      nilai: m.thBorder ? `${m.thBorder.width} ${m.thBorder.style} ${m.thBorder.color}` : null,
      tipe: 'text',
    }),
  },
  {
    id: 'icon.fontFamily',
    label: 'Font ikon Material',
    pick: (m) => ({ nilai: m.icon?.fontFamily ?? null, tipe: 'contains' }),
  },
  {
    id: 'title.text',
    label: 'Judul halaman',
    pick: (m) => ({ nilai: m.title?.text ?? null, tipe: 'text' }),
  },
  {
    id: 'title.color',
    label: 'Warna judul halaman',
    pick: (m) => ({ nilai: m.title?.color ?? null, tipe: 'color' }),
  },
  {
    id: 'title.fontSize',
    label: 'Ukuran font judul',
    pick: (m) => ({ nilai: m.title?.fontSize ?? null, tipe: 'size' }),
  },
  {
    id: 'table.headers',
    label: 'Header kolom tabel',
    pick: (m) => ({
      nilai: (m.thead?.headers ?? []).join(' | '),
      tipe: 'text',
    }),
  },
  {
    id: 'table.rowCount',
    label: 'Jumlah baris tabel',
    pick: (m) => ({ nilai: m.rowCount ?? null, tipe: 'size' }),
  },
];

/**
 * Token halaman LOGIN (R7).
 *
 * Legacy dan web baru memakai selektor berbeda untuk elemen yang sama,
 * jadi setiap token memilih selektor per sisi.
 */
const TOKENS_LOGIN = [
  {
    id: 'login.navbar.height',
    label: 'Tinggi navbar login',
    pick: (m) => ({ nilai: m.login?.navbar?.height ?? null, tipe: 'size' }),
  },
  {
    id: 'login.navbar.background',
    label: 'Background navbar login',
    pick: (m) => ({ nilai: m.login?.navbar?.background ?? null, tipe: 'gradient' }),
  },
  {
    id: 'login.card.width',
    label: 'Lebar kartu login',
    pick: (m) => ({ nilai: m.login?.card?.width ?? null, tipe: 'size' }),
  },
  {
    id: 'login.card.background',
    label: 'Warna latar kartu login',
    pick: (m) => ({ nilai: m.login?.card?.background ?? null, tipe: 'color' }),
  },
  {
    id: 'login.card.radius',
    label: 'Radius kartu login',
    pick: (m) => ({ nilai: m.login?.card?.radius ?? null, tipe: 'text' }),
  },
  {
    id: 'login.card.shadow',
    label: 'Bayangan kartu login',
    pick: (m) => ({ nilai: m.login?.card?.shadow ?? null, tipe: 'text' }),
  },
  {
    id: 'login.card.marginTop',
    label: 'Margin atas kartu login',
    pick: (m) => ({ nilai: m.login?.card?.marginTop ?? null, tipe: 'size' }),
  },
  {
    id: 'login.card.padding',
    label: 'Padding kartu login',
    pick: (m) => ({ nilai: m.login?.card?.padding ?? null, tipe: 'text' }),
  },
  {
    id: 'login.leftColumn.width',
    label: 'Lebar kolom kiri login',
    pick: (m) => ({ nilai: m.login?.leftColumn?.width ?? null, tipe: 'size' }),
  },
  {
    id: 'login.graphic.src',
    label: 'Sumber grafis kolom kiri',
    pick: (m) => ({ nilai: m.login?.graphicSrc ?? null, tipe: 'contains' }),
  },
  {
    id: 'login.input.height',
    label: 'Tinggi input login',
    pick: (m) => ({ nilai: m.login?.input?.height ?? null, tipe: 'size' }),
  },
  {
    id: 'login.input.border',
    label: 'Border input login',
    pick: (m) => ({
      nilai: m.login?.input?.border ?? null,
      tipe: 'text',
    }),
  },
  {
    id: 'login.input.radius',
    label: 'Radius input login',
    pick: (m) => ({ nilai: m.login?.input?.radius ?? null, tipe: 'text' }),
  },
  {
    id: 'login.input.padding',
    label: 'Padding input login',
    pick: (m) => ({ nilai: m.login?.input?.padding ?? null, tipe: 'text' }),
  },
  {
    id: 'login.input.fontSize',
    label: 'Ukuran font input login',
    pick: (m) => ({ nilai: m.login?.input?.fontSize ?? null, tipe: 'size' }),
  },
  {
    id: 'login.inputIcon.background',
    label: 'Warna latar ikon input login',
    pick: (m) => ({ nilai: m.login?.inputIcon?.background ?? null, tipe: 'color' }),
  },
  {
    id: 'login.inputIcon.width',
    label: 'Lebar ikon input login',
    pick: (m) => ({ nilai: m.login?.inputIcon?.width ?? null, tipe: 'size' }),
  },
  {
    id: 'login.inputIcon.border',
    label: 'Border ikon input login',
    pick: (m) => ({
      nilai: m.login?.inputIcon?.border ?? null,
      tipe: 'text',
    }),
  },
  {
    id: 'login.button.height',
    label: 'Tinggi tombol login',
    pick: (m) => ({ nilai: m.login?.button?.height ?? null, tipe: 'size' }),
  },
  {
    id: 'login.button.fontSize',
    label: 'Ukuran font tombol login',
    pick: (m) => ({ nilai: m.login?.button?.fontSize ?? null, tipe: 'size' }),
  },
  {
    id: 'login.button.padding',
    label: 'Padding tombol login',
    pick: (m) => ({ nilai: m.login?.button?.padding ?? null, tipe: 'text' }),
  },
  {
    id: 'login.button.background',
    label: 'Background tombol login',
    pick: (m) => ({ nilai: m.login?.button?.background ?? null, tipe: 'gradient' }),
  },
  {
    id: 'login.buttonIcon.fontSize',
    label: 'Ukuran ikon tombol login',
    pick: (m) => ({ nilai: m.login?.buttonIcon?.fontSize ?? null, tipe: 'size' }),
  },
  {
    id: 'login.title.color',
    label: 'Warna judul login',
    pick: (m) => ({ nilai: m.login?.title?.color ?? null, tipe: 'color' }),
  },
  {
    id: 'login.title.fontSize',
    label: 'Ukuran font judul login',
    pick: (m) => ({ nilai: m.login?.title?.fontSize ?? null, tipe: 'size' }),
  },
  {
    id: 'login.resetLink.color',
    label: 'Warna tautan Reset Password',
    pick: (m) => ({ nilai: m.login?.resetLink?.color ?? null, tipe: 'color' }),
  },
  {
    id: 'login.resetLink.isAnchor',
    label: 'Reset Password berupa tautan <a>',
    pick: (m) => ({ nilai: m.login?.resetLink?.isAnchor ?? null, tipe: 'text' }),
  },
  {
    id: 'login.footer.fontSize',
    label: 'Ukuran font footer login',
    pick: (m) => ({ nilai: m.login?.footer?.fontSize ?? null, tipe: 'size' }),
  },
  {
    id: 'login.footer.color',
    label: 'Warna footer login',
    pick: (m) => ({ nilai: m.login?.footer?.color ?? null, tipe: 'color' }),
  },
  {
    id: 'login.formLogo.size',
    label: 'Ukuran logo form login',
    pick: (m) => ({ nilai: m.login?.formLogo?.size ?? null, tipe: 'size' }),
  },
  {
    id: 'login.content.padding',
    label: 'Padding konten form login',
    pick: (m) => ({ nilai: m.login?.content?.padding ?? null, tipe: 'text' }),
  },
];

/**
 * Token halaman PASSWORD MANAGER (R8).
 *
 * Halaman ini memakai layout `info_layout.php` di kedua sisi — tanpa
 * sidebar, tanpa tabel — jadi tokennya terpisah dari `TOKENS` (umum) dan
 * `TOKENS_LOGIN`.
 */
const TOKENS_PASSWORD = [
  {
    id: 'pm.navbar.height',
    label: 'Tinggi navbar password manager',
    pick: (m) => ({ nilai: m.pm?.navbar?.height ?? null, tipe: 'size' }),
  },
  {
    id: 'pm.navbar.background',
    label: 'Background navbar password manager',
    pick: (m) => ({ nilai: m.pm?.navbar?.background ?? null, tipe: 'gradient' }),
  },
  {
    id: 'pm.container.width',
    label: 'Lebar container password manager',
    pick: (m) => ({ nilai: m.pm?.container?.width ?? null, tipe: 'size' }),
  },
  {
    id: 'pm.container.padding',
    label: 'Padding container password manager',
    pick: (m) => ({ nilai: m.pm?.container?.padding ?? null, tipe: 'text' }),
  },
  {
    id: 'pm.title.text',
    label: 'Judul password manager',
    pick: (m) => ({ nilai: m.pm?.title?.text ?? null, tipe: 'text' }),
  },
  {
    id: 'pm.title.color',
    label: 'Warna judul password manager',
    pick: (m) => ({ nilai: m.pm?.title?.color ?? null, tipe: 'color' }),
  },
  {
    id: 'pm.title.fontSize',
    label: 'Ukuran font judul password manager',
    pick: (m) => ({ nilai: m.pm?.title?.fontSize ?? null, tipe: 'size' }),
  },
  {
    id: 'pm.subtitle.color',
    label: 'Warna sub-judul password manager',
    pick: (m) => ({ nilai: m.pm?.subtitle?.color ?? null, tipe: 'color' }),
  },
  {
    id: 'pm.subtitle.fontSize',
    label: 'Ukuran font sub-judul password manager',
    pick: (m) => ({ nilai: m.pm?.subtitle?.fontSize ?? null, tipe: 'size' }),
  },
  {
    id: 'pm.input.height',
    label: 'Tinggi input email password manager',
    pick: (m) => ({ nilai: m.pm?.input?.height ?? null, tipe: 'size' }),
  },
  {
    id: 'pm.input.border',
    label: 'Border input email password manager',
    pick: (m) => ({ nilai: m.pm?.input?.border ?? null, tipe: 'text' }),
  },
  {
    id: 'pm.input.radius',
    label: 'Radius input email password manager',
    pick: (m) => ({ nilai: m.pm?.input?.radius ?? null, tipe: 'text' }),
  },
  {
    id: 'pm.input.padding',
    label: 'Padding input email password manager',
    pick: (m) => ({ nilai: m.pm?.input?.padding ?? null, tipe: 'text' }),
  },
  {
    id: 'pm.input.fontSize',
    label: 'Ukuran font input email password manager',
    pick: (m) => ({ nilai: m.pm?.input?.fontSize ?? null, tipe: 'size' }),
  },
  {
    id: 'pm.button.height',
    label: 'Tinggi tombol Send password manager',
    pick: (m) => ({ nilai: m.pm?.button?.height ?? null, tipe: 'size' }),
  },
  {
    id: 'pm.button.fontSize',
    label: 'Ukuran font tombol Send password manager',
    pick: (m) => ({ nilai: m.pm?.button?.fontSize ?? null, tipe: 'size' }),
  },
  {
    id: 'pm.button.padding',
    label: 'Padding tombol Send password manager',
    pick: (m) => ({ nilai: m.pm?.button?.padding ?? null, tipe: 'text' }),
  },
  {
    id: 'pm.button.radius',
    label: 'Radius tombol Send password manager',
    pick: (m) => ({ nilai: m.pm?.button?.radius ?? null, tipe: 'text' }),
  },
  {
    id: 'pm.button.background',
    label: 'Background tombol Send password manager',
    pick: (m) => ({ nilai: m.pm?.button?.background ?? null, tipe: 'gradient' }),
  },
  {
    id: 'pm.button.color',
    label: 'Warna teks tombol Send password manager',
    pick: (m) => ({ nilai: m.pm?.button?.color ?? null, tipe: 'color' }),
  },
  {
    id: 'pm.button.border',
    label: 'Border tombol Send password manager',
    pick: (m) => ({ nilai: m.pm?.button?.border ?? null, tipe: 'text' }),
  },
  {
    id: 'pm.buttonIcon.fontSize',
    label: 'Ukuran ikon tombol Send password manager',
    pick: (m) => ({ nilai: m.pm?.buttonIcon?.fontSize ?? null, tipe: 'size' }),
  },
  {
    id: 'pm.info.color',
    label: 'Warna info bawah password manager',
    pick: (m) => ({ nilai: m.pm?.info?.color ?? null, tipe: 'color' }),
  },
  {
    id: 'pm.info.fontSize',
    label: 'Ukuran font info bawah password manager',
    pick: (m) => ({ nilai: m.pm?.info?.fontSize ?? null, tipe: 'size' }),
  },
  {
    id: 'pm.footer.borderTop',
    label: 'Border atas footer password manager',
    pick: (m) => ({ nilai: m.pm?.footer?.borderTop ?? null, tipe: 'text' }),
  },
  {
    id: 'pm.footer.paddingTop',
    label: 'Padding atas footer password manager',
    pick: (m) => ({ nilai: m.pm?.footer?.paddingTop ?? null, tipe: 'size' }),
  },
  {
    id: 'pm.footer.paddingBottom',
    label: 'Padding bawah footer password manager',
    pick: (m) => ({ nilai: m.pm?.footer?.paddingBottom ?? null, tipe: 'size' }),
  },
  {
    id: 'pm.footer.marginTop',
    label: 'Margin atas footer password manager',
    pick: (m) => ({ nilai: m.pm?.footer?.marginTop ?? null, tipe: 'size' }),
  },
];

/**
 * Token yang DILEWATI bila legacy halaman meng-inject Bootstrap 5 CDN.
 *
 * CSS BS5 dimuat setelah tema Cerulean sehingga menimpa font-family,
 * warna teks body, latar body, warna judul h1..h6 (menjadi biru
 * BS5 #0d6efd bukan Cerulean #2FA4E7), dan border tabel. Ini **bug
 * legacy** yang sengaja TIDAK ditiru web baru (spec D1 + §2.6 butir 1) —
 * jadi selisihnya adalah deviasi yang DISEPAKATI, bukan kegagalan paritas.
 */
const TOKENS_TERTAKDIK_BS5 = new Set([
  'body.fontFamily',
  'body.color',
  'body.backgroundColor',
  'title.color',
  'table.header.border',
]);

/** Toleransi perbandingan. */
const TOLERANSI = {
  size: 1, // px
  color: 2, // per channel RGB
};

/* ------------------------------------------------------------------ */
/* Klien CDP                                                           */
/* ------------------------------------------------------------------ */

/** Klien CDP minimal berbasis `ws`. */
class CdpClient {
  /** @param {string} url websocket browser target. */
  constructor(url) {
    this.ws = new WebSocket(url, { maxPayload: 256 * 1024 * 1024 });
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.once('open', resolve);
      this.ws.once('error', reject);
    });
    this.ws.on('message', (data) => {
      const message = JSON.parse(data.toString());
      if (message.id && this.pending.has(message.id)) {
        const { resolve: res, reject: rej } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) rej(new Error(message.error.message));
        else res(message.result);
      }
    });
  }

  /** Kirim perintah CDP. */
  async send(method, params = {}, sessionId) {
    await this.ready;
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 45000);
    });
  }

  /** Tutup koneksi. */
  close() {
    try {
      this.ws.close();
    } catch {
      // Socket sudah tertutup — abaikan.
    }
  }
}

/** Tunggu debugger siap. */
async function waitForCdp(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) return await response.json();
    } catch {
      // Chrome belum siap — coba lagi.
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Chrome DevTools tidak siap di port ${port}`);
}

/* ------------------------------------------------------------------ */
/* Pengumpulan token                                                   */
/* ------------------------------------------------------------------ */

/** Path halaman reset password, dibaca dari konfigurasi paritas. */
const RESET_PATH = PAGES.find((page) => page.id === 'passwordmanager')?.path ?? '';

/**
 * Skrip yang dijalankan di dalam halaman. Mengembalikan objek token terukur.
 * Sengaja ditulis sebagai string agar tidak perlu serialisasi fungsi; nilai
 * dari Node (seperti path reset password) disuntikkan lewat interpolasi.
 */
const COLLECT_SCRIPT = `(() => {
  const q = (sel) => document.querySelector(sel);
  const cs = (el) => (el ? getComputedStyle(el) : null);
  const out = {};

  // Navbar — legacy memakai #topbar, web baru memakai data-testid.
  const navbar = q('#topbar') || q('[data-testid="legacy-navbar"]');
  if (navbar) {
    const s = cs(navbar);
    out.navbar = {
      height: navbar.getBoundingClientRect().height,
      background: s.backgroundImage !== 'none' ? s.backgroundImage : s.backgroundColor,
    };
  }

  // Sidebar — legacy #sidebar, web baru [data-testid="legacy-sidebar"].
  const sidebar = q('#sidebar') || q('[data-testid="legacy-sidebar"]');
  if (sidebar) {
    const s = cs(sidebar);
    out.sidebar = {
      width: sidebar.getBoundingClientRect().width,
      background: s.backgroundImage !== 'none' ? s.backgroundImage : s.backgroundColor,
    };
  }

  const bodyStyle = cs(document.body);
  out.body = {
    fontFamily: bodyStyle.fontFamily,
    color: bodyStyle.color,
    backgroundColor: bodyStyle.backgroundColor,
  };

  const thead = q('thead.table-header') || q('thead');
  if (thead) {
    const s = cs(thead);
    out.thead = {
      background: s.backgroundImage !== 'none' ? s.backgroundImage : s.backgroundColor,
      color: s.color,
    };
    // Daftar header kolom — dipakai untuk membandingkan STRUKTUR tabel.
    // Teks ikon ligature (arrow_drop_down) dibuang: yang dibandingkan
    // adalah NAMA kolom, bukan isi ikon.
    out.thead.headers = Array.from(thead.querySelectorAll('th'))
      .map((th) => {
        const clone = th.cloneNode(true);
        clone.querySelectorAll('.material-icons, .sort-icon').forEach((el) => el.remove());
        return (clone.textContent || '').replace(/\s+/g, ' ').trim();
      })
      .filter((t) => t.length > 0);
  }

  // Jumlah baris data — dicatat sebagai metrik informasi (BUKAN token
  // paritas): isi legacy pssp_render (6 baris fixture) memang berbeda
  // dari isi seed pssp_v2 (10 baris). Yang penting: kedua sisi
  // benar-benar merender tabel, bukan halaman kosong/error.
  const rows = document.querySelectorAll('tbody tr');
  out.rowCount = rows.length;

  // Deteksi injeksi Bootstrap 5 CDN di legacy (bug legacy, lihat spec §2.6
  // butir 1). CSS BS5 dimuat SETELAH tema Cerulean sehingga menimpa
  // font-family, warna teks, latar body, dan warna judul → token-teks
  // tsb. TIDAK boleh ditiru web baru (keputusan D1).
  out.bs5Injected = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
    .some((link) => /bootstrap@5/i.test(link.getAttribute('href') || ''));

  const td = q('tbody td');
  if (td) {
    const s = cs(td);
    out.td = { padding: s.padding };
  }

  // Border tabel — .table-bordered legacy memberi border pada th dan td.
  // Token ini menangkap regresi "header tabel kehilangan pemisah vertikal"
  // yang TIDAK terlihat dari perbandingan warna/ukuran.
  // Yang diukur adalah th BERJUDUL (bukan kolom aksi kosong) supaya
  // hasilnya tidak bergantung pada kolom tambahan.
  const th = Array.from(document.querySelectorAll('thead th')).find((el) =>
    (el.textContent || '').trim().length > 0,
  );
  if (th) {
    const s = cs(th);
    out.thBorder = {
      width: s.borderTopWidth,
      style: s.borderTopStyle,
      color: s.borderTopColor,
    };
  }

  const icon = q('.material-icons');
  if (icon) {
    out.icon = { fontFamily: cs(icon).fontFamily };
  }

  const title = q('h4.record-title');
  if (title) {
    const s = cs(title);
    out.title = {
      text: (title.textContent || '').trim(),
      color: s.color,
      fontSize: s.fontSize,
    };
  }

  /* ---------------- Token halaman LOGIN (R7) ---------------- */
  // Legacy memakai: #topbar, .login-card-holder, .col-sm-8.svg,
  // input.form-control, .input-group-text, button.btn-primary,
  // h4 (judul), a.text-danger, h4.small (footer).
  // Web baru memakai: [data-testid=login-navbar], [data-testid=login-card],
  // [data-testid=login-graphic], input[placeholder],
  // [data-testid=login-input-icon], tombol submit,
  // [data-testid=login-footer].
  const login = {};

  const loginNavbar = q('#topbar') || q('[data-testid="login-navbar"]');
  if (loginNavbar) {
    const s = cs(loginNavbar);
    login.navbar = {
      height: loginNavbar.getBoundingClientRect().height,
      background: s.backgroundImage !== 'none' ? s.backgroundImage : s.backgroundColor,
    };
  }

  const loginCard = q('.login-card-holder') || q('[data-testid="login-card"]');
  if (loginCard) {
    const s = cs(loginCard);
    login.card = {
      width: loginCard.getBoundingClientRect().width,
      background: s.backgroundColor,
      radius: s.borderRadius,
      shadow: s.boxShadow,
      marginTop: s.marginTop,
      padding: s.padding,
    };
  }

  const leftColumn = q('.col-sm-8') || q('[data-testid="login-graphic"]');
  if (leftColumn) {
    login.leftColumn = { width: leftColumn.getBoundingClientRect().width };
    // Grafis legacy memakai background-image; web baru memakai <img>.
    const s = cs(leftColumn);
    const img = leftColumn.querySelector('img');
    login.graphicSrc =
      s.backgroundImage && s.backgroundImage !== 'none'
        ? s.backgroundImage
        : img
          ? img.getAttribute('src')
          : null;
  }

  const loginInput = q('input.form-control') || q('input[placeholder="Username Or Email"]');
  if (loginInput) {
    const s = cs(loginInput);
    login.input = {
      height: loginInput.getBoundingClientRect().height,
      border: s.borderTopWidth + ' ' + s.borderTopStyle + ' ' + s.borderTopColor,
      radius: s.borderRadius,
      padding: s.padding,
      fontSize: s.fontSize,
    };
  }

  const loginIcon = q('.input-group-text') || q('[data-testid="login-input-icon"]');
  if (loginIcon) {
    const s = cs(loginIcon);
    login.inputIcon = {
      background: s.backgroundColor,
      width: loginIcon.getBoundingClientRect().width,
      border: s.borderTopWidth + ' ' + s.borderTopStyle + ' ' + s.borderTopColor,
    };
  }

  const loginButton = q('button.btn-primary') || q('button[type="submit"]');
  if (loginButton) {
    const s = cs(loginButton);
    login.button = {
      height: loginButton.getBoundingClientRect().height,
      fontSize: s.fontSize,
      padding: s.padding,
      background: s.backgroundImage !== 'none' ? s.backgroundImage : s.backgroundColor,
    };
    const icon = loginButton.querySelector('.material-icons');
    if (icon) login.buttonIcon = { fontSize: cs(icon).fontSize };
  }

  // Judul "User Login" — legacy h4 pertama, web baru h4 yang memuat
  // teks "User Login".
  const loginTitle = Array.from(document.querySelectorAll('h4')).find((el) =>
    (el.textContent || '').includes('User Login'),
  );
  if (loginTitle) {
    const s = cs(loginTitle);
    login.title = { color: s.color, fontSize: s.fontSize };
  }

  const resetPath = ${JSON.stringify(RESET_PATH)};
  const resetLink =
    q('a.text-danger') || (resetPath ? q('a[href="' + resetPath + '"]') : null);
  if (resetLink) {
    const s = cs(resetLink);
    login.resetLink = {
      color: s.color,
      isAnchor: resetLink.tagName === 'A' ? 'a' : resetLink.tagName.toLowerCase(),
    };
  }

  const loginFooter = q('h4.small') || q('[data-testid="login-footer"]');
  if (loginFooter) {
    const s = cs(loginFooter);
    login.footer = { fontSize: s.fontSize, color: s.color };
  }

  // Logo form 80×80 — legacy .row.justify-content-center img (yang bukan
  // logo navbar), web baru img[src="/images/sa.png"].
  const saLogo = q('img[src*="sa.png"]');
  const formLogo = saLogo || q('.row.justify-content-center img');
  if (formLogo) {
    const r = formLogo.getBoundingClientRect();
    login.formLogo = { size: r.width };
  }

  const loginContent = q('.page-content');
  if (loginContent) {
    login.content = { padding: cs(loginContent).padding };
  }

  out.login = login;

  /* -------------- Token halaman PASSWORD MANAGER (R8) ------------- */
  // Legacy memakai: nav.navbar, .container h3, small.text-muted,
  // input[name="email"], button.btn-success, .text-info, footer.footer.
  // Web baru memakai: [data-testid=info-navbar], [data-testid=pm-title],
  // [data-testid=pm-subtitle], [data-testid=pm-email-input],
  // [data-testid=pm-send-button], [data-testid=pm-info],
  // [data-testid=info-footer].
  const pm = {};

  const pmNavbar = q('nav.navbar') || q('[data-testid="info-navbar"]');
  if (pmNavbar) {
    const s = cs(pmNavbar);
    pm.navbar = {
      height: pmNavbar.getBoundingClientRect().height,
      background: s.backgroundImage !== 'none' ? s.backgroundImage : s.backgroundColor,
    };
  }

  const pmContainer = q('#page-content .container');
  if (pmContainer) {
    pm.container = {
      width: pmContainer.getBoundingClientRect().width,
      padding: cs(pmContainer).padding,
    };
  }

  const pmTitle =
    q('#page-content .container h3') || q('[data-testid="pm-title"]');
  if (pmTitle) {
    const s = cs(pmTitle);
    pm.title = {
      text: (pmTitle.textContent || '').trim(),
      color: s.color,
      fontSize: s.fontSize,
    };
  }

  const pmSubtitle =
    q('#page-content small.text-muted') || q('[data-testid="pm-subtitle"]');
  if (pmSubtitle) {
    const s = cs(pmSubtitle);
    pm.subtitle = { color: s.color, fontSize: s.fontSize };
  }

  const pmInput =
    q('#page-content input[name="email"]') || q('[data-testid="pm-email-input"]');
  if (pmInput) {
    const s = cs(pmInput);
    pm.input = {
      height: pmInput.getBoundingClientRect().height,
      border: s.borderTopWidth + ' ' + s.borderTopStyle + ' ' + s.borderTopColor,
      radius: s.borderRadius,
      padding: s.padding,
      fontSize: s.fontSize,
    };
  }

  const pmButton =
    q('#page-content button.btn-success') || q('[data-testid="pm-send-button"]');
  if (pmButton) {
    const s = cs(pmButton);
    pm.button = {
      height: pmButton.getBoundingClientRect().height,
      fontSize: s.fontSize,
      padding: s.padding,
      radius: s.borderRadius,
      background: s.backgroundImage !== 'none' ? s.backgroundImage : s.backgroundColor,
      color: s.color,
      border: s.borderTopWidth + ' ' + s.borderTopStyle + ' ' + s.borderTopColor,
    };
    const pmIcon = pmButton.querySelector('.material-icons');
    if (pmIcon) pm.buttonIcon = { fontSize: cs(pmIcon).fontSize };
  }

  const pmInfo = q('#page-content .text-info') || q('[data-testid="pm-info"]');
  if (pmInfo) {
    const s = cs(pmInfo);
    pm.info = { color: s.color, fontSize: s.fontSize };
  }

  const pmFooter = q('footer.footer') || q('[data-testid="info-footer"]');
  if (pmFooter) {
    const s = cs(pmFooter);
    pm.footer = {
      borderTop: s.borderTopWidth + ' ' + s.borderTopStyle + ' ' + s.borderTopColor,
      paddingTop: s.paddingTop,
      paddingBottom: s.paddingBottom,
      marginTop: s.marginTop,
    };
  }

  out.pm = pm;

  return out;
})()`;

/* ------------------------------------------------------------------ */
/* Perbandingan                                                        */
/* ------------------------------------------------------------------ */

/**
 * Parse `rgb(...)`/`rgba(...)`/hex menjadi array channel.
 *
 * Hex penting karena CSS legacy (mis. `celurean` `.bg-dark`) menulis warna
 * gradient sebagai `#04519b` — tanpa dukungan hex, setiap warna gradient
 * legacy dibuang dan perbandingan jadi tak bermakna.
 *
 * @param {string} value Nilai warna apa adanya.
 * @returns {number[]|null} Array [r, g, b], atau null bila tak bisa diurai.
 */
function parseColor(value) {
  if (!value) return null;
  const match = value.match(/rgba?\(([^)]+)\)/);
  if (match) {
    const parts = match[1].split(',').map((p) => Number(p.trim()));
    if (parts.length < 3 || parts.some((n) => Number.isNaN(n))) return null;
    return [parts[0], parts[1], parts[2]];
  }

  // Hex `#rgb` / `#rrggbb` (alpha `#rrggbbaa` diabaikan).
  const hex = value.trim().match(/^#([0-9a-f]{3,8})$/i);
  if (hex) {
    letdigits = hex[1];
    if (digits.length === 3) {
      digits = digits
        .split('')
        .map((c) => c + c)
        .join('');
    }
    if (digits.length >= 6) {
      return [
        parseInt(digits.slice(0, 2), 16),
        parseInt(digits.slice(2, 4), 16),
        parseInt(digits.slice(4, 6), 16),
      ];
    }
  }

  return null;
}

/**
 * Parse `linear-gradient(...)` menjadi DAFTAR warna.
 *
 * Selalu mengembalikan array-of-array (satu warna = satu entri). Nilai yang
 * BUKAN gradient dikembalikan sebagai daftar satu warna — bukan array channel
 * polos. Tanpa itu, pemanggil `compareValues` ('gradient') memanggil `.map`
 * pada angka dan harness gagal dengan "a[i].map is not a function".
 *
 * @param {string} value Nilai background apa adanya.
 * @returns {number[][]|null} Daftar warna, atau null bila tak bisa diurai.
 */
function parseGradient(value) {
  if (!value) return null;
  if (!value.includes('gradient')) {
    const satu = parseColor(value);
    return satu ? [satu] : null;
  }
  const inner = value.slice(value.indexOf('(') + 1, value.lastIndexOf(')'));
  const colors = [];
  let depth = 0;
  let buffer = '';
  for (const char of inner) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (char === ',' && depth === 0) {
      colors.push(buffer);
      buffer = '';
      continue;
    }
    buffer += char;
  }
  if (buffer.trim()) colors.push(buffer);
  const parsed = colors
    .map((part) => part.trim().split(/\s+/)[0])
    .map(parseColor)
    .filter(Boolean);
  return parsed.length ? parsed : null;
}

/** Bandingkan dua nilai sesuai tipenya. */
function compareValues(type, left, right) {
  if (left === null || right === null) {
    return { sama: left === right, alasan: left === right ? '' : 'elemen tidak ada di salah satu sisi' };
  }

  if (type === 'text') {
    return {
      sama: left.trim() === right.trim(),
      alasan: left.trim() === right.trim() ? '' : `"${left}" vs "${right}"`,
    };
  }

  if (type === 'contains') {
    const a = String(left).toLowerCase();
    const b = String(right).toLowerCase();
    const sama = a.includes(b) || b.includes(a);
    return { sama, alasan: sama ? '' : `"${left}" vs "${right}"` };
  }

  if (type === 'font') {
    // Bandingkan font family dengan normalisasi spasi & kutip.
    const norm = (v) => String(v).replace(/["']/g, '').replace(/\s+/g, ' ').trim();
    const sama = norm(left) === norm(right);
    return { sama, alasan: sama ? '' : `"${left}" vs "${right}"` };
  }

  if (type === 'size') {
    const a = parseFloat(left);
    const b = parseFloat(right);
    if (Number.isNaN(a) || Number.isNaN(b)) {
      return { sama: String(left) === String(right), alasan: `"${left}" vs "${right}"` };
    }
    const sama = Math.abs(a - b) <= TOLERANSI.size;
    return { sama, alasan: sama ? '' : `${a}px vs ${b}px` };
  }

  if (type === 'color') {
    const a = parseColor(left);
    const b = parseColor(right);
    if (!a || !b) return { sama: String(left) === String(right), alasan: `"${left}" vs "${right}"` };
    const selisih = a.map((v, i) => Math.abs(v - b[i]));
    const sama = selisih.every((d) => d <= TOLERANSI.color);
    return {
      sama,
      alasan: sama ? '' : `selisih rgb ${selisih.join('/')}`,
    };
  }

  if (type === 'gradient') {
    const a = parseGradient(left);
    const b = parseGradient(right);
    if (!a || !b) return { sama: String(left) === String(right), alasan: `"${left}" vs "${right}"` };
    if (a.length !== b.length) {
      return { sama: false, alasan: `jumlah warna ${a.length} vs ${b.length}` };
    }
    for (let i = 0; i < a.length; i += 1) {
      // Bentuk tiap entri harus sama-sama array channel — kalau satu sisi
      // fallback ke warna polos, bandingkan sebagai warna tunggal.
      const warnaA = Array.isArray(a[i]) ? a[i] : [a[i]];
      const warnaB = Array.isArray(b[i]) ? b[i] : [b[i]];
      const selisih = warnaA.map((v, j) => Math.abs(v - warnaB[j]));
      if (selisih.some((d) => d > TOLERANSI.color)) {
        return { sama: false, alasan: `warna ke-${i + 1} selisih rgb ${selisih.join('/')}` };
      }
    }
    return { sama: true, alasan: '' };
  }

  return { sama: String(left) === String(right), alasan: `"${left}" vs "${right}"` };
}

/* ------------------------------------------------------------------ */
/* Alur pengukuran                                                    */
/* ------------------------------------------------------------------ */

/** Tunggu hingga selector muncul (maks `timeoutMs`). */
async function waitForSelector(cdp, sessionId, selector, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { result } = await cdp.send(
      'Runtime.evaluate',
      {
        expression: `!!document.querySelector(${JSON.stringify(selector)})`,
        returnByValue: true,
      },
      sessionId,
    );
    if (result.value) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
}

/**
 * Isi field login dengan event keyboard sungguhan.
 *
 * React memakai `onChange` yang membaca `event.target.value` — menyetel
 * `value` secara langsung lewat DOM tidak memicu pembaruan state React,
 * sedangkan form PHP legacy tetap menerimanya. Karena itu isi field dibuat
 * lewat `Input.insertText` CDP: event-nya asli sehingga kedua sisi kena.
 */
async function performLogin(cdp, sessionId, base, user, password) {
  // 1. Cari & fokuskan field username.
  const found = await cdp.send(
    'Runtime.evaluate',
    {
      expression: `(() => {
        const inputs = Array.from(document.querySelectorAll('input'));
        const username = inputs.find((i) => (i.name || '').toLowerCase().includes('username') || (i.placeholder || '').toLowerCase().includes('username') || (i.type === 'text'));
        const pass = inputs.find((i) => i.type === 'password');
        if (!username || !pass) return 'missing';
        username.focus();
        username.setSelectionRange(0, username.value.length);
        return 'ok';
      })()`,
      returnByValue: true,
    },
    sessionId,
  );
  if (found.result.value !== 'ok') return found.result.value;

  await cdp.send('Input.insertText', { text: user }, sessionId);

  // 2. Fokuskan field password & isi.
  await cdp.send(
    'Runtime.evaluate',
    {
      expression: `(() => {
        const pass = document.querySelector('input[type="password"]');
        if (!pass) return 'missing';
        pass.focus();
        pass.setSelectionRange(0, pass.value.length);
        return 'ok';
      })()`,
      returnByValue: true,
    },
    sessionId,
  );
  await cdp.send('Input.insertText', { text: password }, sessionId);

  // 3. Submit form.
  const submitted = await cdp.send(
    'Runtime.evaluate',
    {
      expression: `(() => {
        const pass = document.querySelector('input[type="password"]');
        const form = pass?.form;
        if (!form) return 'noform';
        form.requestSubmit ? form.requestSubmit() : form.submit();
        return 'submitted';
      })()`,
      returnByValue: true,
    },
    sessionId,
  );
  return submitted.result.value;
}

/** Tunggu halaman selesai memuat setelah navigasi. */
async function waitForLoad(cdp, sessionId) {
  for (let i = 0; i < 100; i += 1) {
    const { result } = await cdp.send(
      'Runtime.evaluate',
      { expression: 'document.readyState', returnByValue: true },
      sessionId,
    );
    if (result.value === 'complete') return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

/** Ambil token terukur dari halaman saat ini. */
async function collectTokens(cdp, sessionId) {
  const { result } = await cdp.send(
    'Runtime.evaluate',
    { expression: COLLECT_SCRIPT, returnByValue: true },
    sessionId,
  );
  return result.value ?? {};
}

/** Ambil screenshot viewport. */
async function capture(cdp, sessionId, file) {
  const { data } = await cdp.send(
    'Page.captureScreenshot',
    { format: 'png', captureBeyondViewport: false },
    sessionId,
  );
  writeFileSync(file, Buffer.from(data, 'base64'));
}

/**
 * Ukur satu aplikasi: login lalu navigasi ke tiap halaman dan kumpulkan token.
 *
 * @param {CdpClient} cdp
 * @param {string} baseUrl
 * @param {'legacy'|'web'} label
 * @param {string} loginPath path halaman login (legacy di root, web baru di /login)
 * @param {string} user username untuk login
 * @param {string} password password untuk login
 */
async function measureApp(cdp, baseUrl, label, loginPath, user, password) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);

  const hasil = {};

  /** Navigasi ke halaman dan kumpulkan token terukur. */
  async function ukur(page) {
    const path = label === 'legacy' ? (page.legacyPath ?? page.path) : page.path;
    const query = label === 'legacy' ? (page.legacyQuery ?? '') : '';
    await cdp.send('Page.navigate', { url: `${baseUrl}${path}${query}` }, sessionId);
    await waitForLoad(cdp, sessionId);
    await new Promise((r) => setTimeout(r, 1200));
    hasil[page.id] = await collectTokens(cdp, sessionId);
    await capture(
      cdp,
      sessionId,
      resolve(OUT_DIR, `${label}_${page.id}.png`),
    );
  }

  // 1. Halaman yang harus diukur SEBELUM login (halaman login legacy & baru).
  for (const page of PAGES.filter((p) => p.preLogin)) {
    await ukur(page);
  }

  // 2. Login.
  await cdp.send('Page.navigate', { url: `${baseUrl}${loginPath}` }, sessionId);
  await waitForLoad(cdp, sessionId);
  const adaLogin = await waitForSelector(cdp, sessionId, 'input[type="password"]');
  if (adaLogin) {
    const status = await performLogin(cdp, sessionId, baseUrl, user, password);
    if (status !== 'submitted') {
      throw new Error(`Login ${label} gagal: ${status}`);
    }
    await new Promise((r) => setTimeout(r, 2500));
    await waitForLoad(cdp, sessionId);
  }

  // 3. Ukur tiap halaman yang butuh session.
  for (const page of PAGES.filter((p) => !p.preLogin)) {
    await ukur(page);
  }

  await cdp.send('Target.closeTarget', { targetId });
  return hasil;
}

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

async function main() {
  if (!existsSync(CONFIG.chrome)) {
    console.error(`Chrome tidak ditemukan di ${CONFIG.chrome}. Set CHROME_BIN.`);
    process.exit(2);
  }

  mkdirSync(OUT_DIR, { recursive: true });

  // Profil Chrome harus di direktori TEMPORARY sistem, BUKAN di dalam repo —
  // kalau TMPDIR tidak diset, jatuh ke os.tmpdir() (Windows: %TEMP%).
  const userDataDir = resolve(
    process.env.TMPDIR ?? tmpdir(),
    'pssp-visual-parity-profile',
  );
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
  try {
    const version = await waitForCdp(CONFIG.port);
    cdp = new CdpClient(version.webSocketDebuggerUrl);

    const legacy = await measureApp(
      cdp,
      CONFIG.legacyUrl,
      'legacy',
      '/',
      CONFIG.legacyUser,
      CONFIG.legacyPassword,
    );
    const halamanLogin = PAGES.find((page) => page.preLogin);
    if (!halamanLogin) {
      throw new Error('Halaman login (preLogin) tidak ada di docs/visual-parity/pages.json');
    }
    const web = await measureApp(
      cdp,
      CONFIG.webUrl,
      'web',
      halamanLogin.path,
      CONFIG.webUser,
      CONFIG.webPassword,
    );

    const deviasi = [];
    const deviasiDisepakati = [];
    const baris = [];

    for (const page of PAGES) {
      // Legacy yang meng-inject Bootstrap 5 CDN menimpa token-teks tema —
      // token tsb tidak boleh dibandingkan (lihat TOKENS_TERTAKDIK_BS5).
      const legacyBs5 = Boolean(legacy[page.id]?.bs5Injected);

      // Halaman login punya set token sendiri (TOKENS_LOGIN); halaman list
      // memakai TOKENS umum; halaman password manager punya TOKENS_PASSWORD.
      const tokens =
        page.id === 'login'
          ? TOKENS_LOGIN
          : page.id === 'passwordmanager'
            ? TOKENS_PASSWORD
            : TOKENS;

      for (const token of tokens) {
        if (legacyBs5 && TOKENS_TERTAKDIK_BS5.has(token.id)) {
          baris.push({
            page: page.id,
            token: token.id,
            label: token.label,
            sama: true,
            alasan: 'diabaikan — legacy meng-inject Bootstrap 5 CDN (deviasi legacy disengaja)',
            legacy: null,
            web: null,
          });
          continue;
        }

        const a = token.pick(legacy[page.id] ?? {});
        const b = token.pick(web[page.id] ?? {});
        const hasil = compareValues(a.tipe, a.nilai, b.nilai);
        const row = {
          page: page.id,
          token: token.id,
          label: token.label,
          ...hasil,
          legacy: a.nilai,
          web: b.nilai,
        };
        baris.push(row);
        if (!hasil.sama) {
          // `table.rowCount` berbeda karena kedua DB punya isi berbeda —
          // itu soal DATA, bukan visual → deviasi yang disepakati.
          if (token.id === 'table.rowCount') deviasiDisepakati.push(row);
          else deviasi.push(row);
        }
      }
    }

    console.log('\n## Hasil Pengukuran Visual Parity\n');
    console.log('| Halaman | Token | Legacy | Web Baru | Status |');
    console.log('|---|---|---|---|---|');
    for (const row of baris) {
      const nilai = (v) => (v === null ? '—' : String(v).slice(0, 48));
      console.log(
        `| ${row.page} | ${row.label} | ${nilai(row.legacy)} | ${nilai(row.web)} | ${row.sama ? '✅' : '❌'} |`,
      );
    }

    if (deviasi.length) {
      console.log(`\n### Deviasi (${deviasi.length})\n`);
      for (const d of deviasi) {
        console.log(`- **${d.page} / ${d.token}** — ${d.alasan}`);
      }
      console.log('');
    } else {
      console.log('\nTidak ada deviasi visual.\n');
    }

    if (deviasiDisepakati.length) {
      console.log(`### Deviasi yang disepakati (${deviasiDisepakati.length})\n`);
      for (const d of deviasiDisepakati) {
        console.log(`- **${d.page} / ${d.token}** — ${d.alasan}`);
      }
      console.log('');
    }

    // Ringkasan jumlah baris tabel — metrik data, bukan visual.
    console.log('### Jumlah baris tabel\n');
    for (const page of PAGES) {
      console.log(
        `- ${page.id}: legacy ${legacy[page.id]?.rowCount ?? '—'} baris, web baru ${web[page.id]?.rowCount ?? '—'} baris`,
      );
    }
    console.log('');

    console.log(`Screenshot baseline: ${OUT_DIR}`);
    process.exit(deviasi.length ? 1 : 0);
  } catch (error) {
    console.error('Harness gagal:', error.message);
    process.exit(2);
  } finally {
    if (cdp) cdp.close();
    chrome.kill();
  }
}

main();
