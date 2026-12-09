/**
 * Probe satu kali: ukur computed style halaman `/passwordmanager` legacy.
 *
 * Alat bantu sekali pakai untuk R8 — hasilnya dipakai sebagai angka pasti
 * di spec/plan (bukan tebakan CSS). Tidak dipakai di gate mana pun.
 *
 * Cara pakai: node scripts/probe-passwordmanager.mjs
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { WebSocket } from 'ws';

const CONFIG = {
  legacyUrl: process.env.LEGACY_URL ?? 'http://127.0.0.1:8099',
  chrome:
    process.env.CHROME_BIN ??
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  port: Number(process.env.CDP_PORT ?? 9223),
  legacyUser: process.env.LEGACY_USER ?? 'admin',
  legacyPassword: process.env.LEGACY_PASSWORD ?? 'render123',
  width: 1440,
  height: 900,
};

/** Tunggu CDP siap. */
async function waitForCdp(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) return await response.json();
    } catch {
      /* belum siap */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('CDP tidak siap');
}

/** Klien CDP minimal. */
class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url, { maxPayload: 256 * 1024 * 1024 });
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.once('open', resolve);
      this.ws.once('error', reject);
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
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`timeout ${method}`));
        }
      }, 30000);
    });
  }
}

/** Script pengukuran di dalam halaman legacy. */
const SCRIPT = `(() => {
  const q = (sel) => document.querySelector(sel);
  const cs = (el) => (el ? getComputedStyle(el) : null);
  const rect = (el) => (el ? el.getBoundingClientRect() : null);
  const out = {};

  const navbar = q('nav.navbar');
  if (navbar) {
    const s = cs(navbar);
    out.navbar = {
      height: rect(navbar).height,
      paddingTop: s.paddingTop,
      paddingBottom: s.paddingBottom,
      background: s.backgroundImage !== 'none' ? s.backgroundImage : s.backgroundColor,
      position: s.position,
      top: s.top,
    };
  }
  const brand = q('nav.navbar .navbar-brand');
  if (brand) {
    const img = brand.querySelector('img');
    out.brand = {
      paddingTop: cs(brand).paddingTop,
      paddingBottom: cs(brand).paddingBottom,
      fontSize: cs(brand).fontSize,
      imgHeight: img ? rect(img).height : null,
      imgWidth: img ? rect(img).width : null,
    };
  }
  out.body = {
    paddingTop: cs(document.body).paddingTop,
    fontFamily: cs(document.body).fontFamily,
    fontSize: cs(document.body).fontSize,
    color: cs(document.body).color,
  };
  const main = q('#main-content');
  if (main) {
    out.main = {
      marginTop: cs(main).marginTop,
      padding: cs(main).padding,
      minHeight: cs(main).minHeight,
    };
  }
  const container = q('#page-content .container');
  if (container) {
    out.container = {
      width: rect(container).width,
      maxWidth: cs(container).maxWidth,
      padding: cs(container).padding,
      marginLeft: cs(container).marginLeft,
    };
  }
  const h3 = q('#page-content h3');
  if (h3) {
    const s = cs(h3);
    out.h3 = {
      text: h3.textContent.trim(),
      fontSize: s.fontSize,
      fontWeight: s.fontWeight,
      color: s.color,
      marginTop: s.marginTop,
      marginBottom: s.marginBottom,
    };
  }
  const small = q('#page-content small.text-muted');
  if (small) {
    const s = cs(small);
    out.small = {
      text: small.textContent.trim(),
      fontSize: s.fontSize,
      color: s.color,
    };
  }
  const hr = q('#page-content hr');
  if (hr) {
    const s = cs(hr);
    out.hr = {
      marginTop: s.marginTop,
      marginBottom: s.marginBottom,
      borderTopWidth: s.borderTopWidth,
      borderTopColor: s.borderTopColor,
    };
  }
  const col8 = q('#page-content .col-md-8');
  if (col8) out.colMd8 = { width: rect(col8).width };
  const input = q('#page-content input[name="email"]');
  if (input) {
    const s = cs(input);
    out.input = {
      height: rect(input).height,
      width: rect(input).width,
      border: s.borderTopWidth + ' ' + s.borderTopStyle + ' ' + s.borderTopColor,
      radius: s.borderRadius,
      padding: s.padding,
      fontSize: s.fontSize,
      color: s.color,
      background: s.backgroundColor,
    };
  }
  const btn = q('#page-content button.btn-success');
  if (btn) {
    const s = cs(btn);
    out.button = {
      text: btn.textContent.trim(),
      height: rect(btn).height,
      fontSize: s.fontSize,
      padding: s.padding,
      borderRadius: s.borderRadius,
      background: s.backgroundImage !== 'none' ? s.backgroundImage : s.backgroundColor,
      color: s.color,
      border: s.borderTopWidth + ' ' + s.borderTopStyle + ' ' + s.borderTopColor,
    };
    const icon = btn.querySelector('.material-icons');
    if (icon) out.buttonIcon = { fontSize: cs(icon).fontSize, fontFamily: cs(icon).fontFamily };
  }
  const info = q('#page-content .text-info');
  if (info) {
    const s = cs(info);
    out.info = { text: info.textContent.trim(), color: s.color, fontSize: s.fontSize };
  }
  const footer = q('footer.footer');
  if (footer) {
    const s = cs(footer);
    out.footer = {
      borderTop: s.borderTopWidth + ' ' + s.borderTopStyle + ' ' + s.borderTopColor,
      paddingTop: s.paddingTop,
      paddingBottom: s.paddingBottom,
      marginTop: s.marginTop,
    };
    const copyright = footer.querySelector('.copyright');
    if (copyright) {
      out.footerCopyright = {
        text: copyright.textContent.trim(),
        fontSize: cs(copyright).fontSize,
        color: cs(copyright).color,
      };
    }
  }
  const icon = q('#page-content .material-icons');
  if (icon) out.icon = { fontFamily: cs(icon).fontFamily };
  return out;
})()`;

async function main() {
  if (!existsSync(CONFIG.chrome)) {
    console.error('Chrome tidak ditemukan');
    process.exit(2);
  }
  const userDataDir = resolve(process.env.TMPDIR ?? '.', 'pssp-probe-pm-profile');
  const chrome = spawn(
    CONFIG.chrome,
    [
      '--headless=new',
      `--remote-debugging-port=${CONFIG.port}`,
      `--user-data-dir=${userDataDir}`,
      `--window-size=${CONFIG.width},${CONFIG.height}`,
      '--no-first-run',
      '--disable-gpu',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  let cdp;
  try {
    const version = await waitForCdp(CONFIG.port);
    cdp = new Cdp(version.webSocketDebuggerUrl);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);

    // 1. Buka root legacy & login.
    await cdp.send('Page.navigate', { url: `${CONFIG.legacyUrl}/?_=1` }, sessionId);
    await new Promise((r) => setTimeout(r, 1500));
    await cdp.send(
      'Runtime.evaluate',
      {
        expression: `(() => {
          const u = document.querySelector('input[name="username"], input[name="email"]');
          if (!u) return 'missing';
          u.focus(); return 'ok';
        })()`,
        returnByValue: true,
      },
      sessionId,
    );
    await cdp.send('Input.insertText', { text: CONFIG.legacyUser }, sessionId);
    await cdp.send(
      'Runtime.evaluate',
      {
        expression: `(() => {
          const p = document.querySelector('input[type="password"]');
          if (!p) return 'missing';
          p.focus(); return 'ok';
        })()`,
        returnByValue: true,
      },
      sessionId,
    );
    await cdp.send('Input.insertText', { text: CONFIG.legacyPassword }, sessionId);
    await cdp.send(
      'Runtime.evaluate',
      {
        expression: `(() => {
          const p = document.querySelector('input[type="password"]');
          const f = p?.form;
          if (!f) return 'noform';
          f.requestSubmit ? f.requestSubmit() : f.submit();
          return 'submitted';
        })()`,
        returnByValue: true,
      },
      sessionId,
    );
    await new Promise((r) => setTimeout(r, 2500));

    // 2. Buka halaman passwordmanager.
    await cdp.send('Page.navigate', { url: `${CONFIG.legacyUrl}/passwordmanager?_=1` }, sessionId);
    await new Promise((r) => setTimeout(r, 1800));

    const { result } = await cdp.send(
      'Runtime.evaluate',
      { expression: SCRIPT, returnByValue: true },
      sessionId,
    );
    console.log(JSON.stringify(result.value, null, 2));

    await cdp.send('Target.closeTarget', { targetId });
  } finally {
    chrome.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
