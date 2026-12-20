import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { ensureLoopbackNoProxy, loopbackFetch } from './loopback_fetch.mjs';

const execFileAsync = promisify(execFile);
const INSTANCE_TS = Date.now();
const RETRY_MS = 2500;
const IDLE_INTERVAL_MS = 60_000;
const BINDING_NAME = '__agyBeautifyInvoke';

export function parseWindowsTasklistPids(stdout = '') {
  const pids = new Set();
  for (const line of String(stdout || '').split(/\r?\n/)) {
    const m = /^"[^"]+","(\d+)"/.exec(line.trim());
    if (m) pids.add(m[1]);
  }
  return pids;
}

export function parseWindowsListeningPortsForPids(netstatStdout = '', pids = new Set()) {
  const pidSet = pids instanceof Set ? pids : new Set((Array.isArray(pids) ? pids : []).map(String));
  const ports = [];
  const seen = new Set();
  for (const line of String(netstatStdout || '').split(/\r?\n/)) {
    const m = /^\s*TCP\s+(?:127\.0\.0\.1|\[::1\]):(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$/i.exec(line);
    if (!m) continue;
    const port = m[1];
    const pid = m[2];
    const n = Number.parseInt(port, 10);
    if (!pidSet.has(pid) || !Number.isInteger(n) || n < 1024 || n > 65535 || seen.has(port)) continue;
    seen.add(port);
    ports.push(port);
  }
  return ports;
}

export function parseLsofListeningPorts(lsofStdout = '') {
  const ports = [];
  const seen = new Set();
  for (const line of String(lsofStdout || '').split(/\r?\n/)) {
    const m = /(?:127\.0\.0\.1|\[::1\]|localhost|\*):(\d+)\s+\(LISTEN\)/i.exec(line);
    if (!m) continue;
    const port = m[1];
    const n = Number.parseInt(port, 10);
    if (!Number.isInteger(n) || n < 1024 || n > 65535 || seen.has(port)) continue;
    seen.add(port);
    ports.push(port);
  }
  return ports;
}

export async function discoverHostAntigravityCdpPorts({
  platform = process.platform,
  execFileImpl = execFileAsync,
  excludePids = new Set([String(process.pid)]),
} = {}) {
  try {
    if (platform === 'win32') {
      const [{ stdout: tlOut }, { stdout: nsOut }] = await Promise.all([
        execFileImpl('tasklist', ['/FI', 'IMAGENAME eq Antigravity.exe', '/FO', 'CSV', '/NH'], { timeout: 2500, windowsHide: true }),
        execFileImpl('netstat', ['-ano', '-p', 'tcp'], { timeout: 2500, windowsHide: true }),
      ]);
      const pids = parseWindowsTasklistPids(tlOut);
      for (const ex of excludePids) pids.delete(String(ex));
      return parseWindowsListeningPortsForPids(nsOut, pids);
    }
    if (platform === 'darwin') {
      const { stdout } = await execFileImpl('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-a', '-c', 'Antigravity'], { timeout: 2500 });
      return parseLsofListeningPorts(stdout);
    }
  } catch {}
  return [];
}

export function discoverLinuxProcCdpHints({ procDir = '/proc' } = {}) {
  const userDataDirs = [];
  const directPorts = [];
  const seenDirs = new Set();
  const seenPorts = new Set();
  const addDir = d => {
    const clean = String(d || '').trim().replace(/^["']|["']$/g, '');
    if (clean && !seenDirs.has(clean)) {
      seenDirs.add(clean);
      userDataDirs.push(clean);
    }
  };
  const addPort = p => {
    const n = Number.parseInt(String(p || '').trim(), 10);
    if (Number.isInteger(n) && n > 0 && n <= 65535 && !seenPorts.has(n)) {
      seenPorts.add(n);
      directPorts.push(String(n));
    }
  };
  let entries;
  try { entries = readdirSync(procDir); } catch { return { userDataDirs, directPorts }; }
  for (const name of entries) {
    if (!/^\d+$/.test(name)) continue;
    let raw;
    try { raw = readFileSync(join(procDir, name, 'cmdline'), 'utf8'); } catch { continue; }
    if (!raw || !/antigravity/i.test(raw)) continue;
    const args = raw.split('\0').filter(Boolean);
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a.startsWith('--user-data-dir=')) {
        addDir(a.slice('--user-data-dir='.length));
      } else if (a === '--user-data-dir' && args[i + 1]) {
        addDir(args[++i]);
      } else if (a.startsWith('--remote-debugging-port=')) {
        addPort(a.slice('--remote-debugging-port='.length));
      } else if (a === '--remote-debugging-port' && args[i + 1]) {
        addPort(args[++i]);
      }
    }
  }
  return { userDataDirs, directPorts };
}

export function resolveDevToolsPortCandidates({
  platform = process.platform,
  env = process.env,
  home = homedir(),
  existsImpl = existsSync,
  statImpl = statSync,
  procDir = '/proc',
} = {}) {
  const rawFiles = [];
  const pushFile = p => {
    if (p && !rawFiles.includes(p)) rawFiles.push(p);
  };
  let directPorts = [];

  if (platform === 'darwin') {
    for (const p of [
      join(home, 'Library', 'Application Support', 'Antigravity', 'DevToolsActivePort'),
      join(home, 'Library', 'Application Support', 'Antigravity - Insiders', 'DevToolsActivePort'),
      join(home, 'Library', 'Application Support', 'Antigravity IDE', 'DevToolsActivePort'),
      join(home, 'Library', 'Application Support', 'Google', 'Antigravity', 'DevToolsActivePort'),
    ]) pushFile(p);
  } else if (platform === 'win32') {
    const appData = env.APPDATA || join(home, 'AppData', 'Roaming');
    for (const p of [
      join(appData, 'Antigravity', 'DevToolsActivePort'),
      join(appData, 'Antigravity - Insiders', 'DevToolsActivePort'),
      join(appData, 'Antigravity IDE', 'DevToolsActivePort'),
    ]) pushFile(p);
  } else {
    const hints = discoverLinuxProcCdpHints({ procDir });
    for (const ud of hints.userDataDirs) pushFile(join(ud, 'DevToolsActivePort'));
    directPorts = hints.directPorts;
    const xdg = env.XDG_CONFIG_HOME || join(home, '.config');
    for (const p of [
      join(xdg, 'Antigravity', 'DevToolsActivePort'),
      join(xdg, 'antigravity', 'DevToolsActivePort'),
      join(xdg, 'Antigravity - Insiders', 'DevToolsActivePort'),
      join(xdg, 'Antigravity IDE', 'DevToolsActivePort'),
      join(xdg, 'Google', 'Antigravity', 'DevToolsActivePort'),
      join(xdg, 'google-antigravity', 'DevToolsActivePort'),
      join(home, '.config', 'Antigravity', 'DevToolsActivePort'),
      join(home, '.config', 'antigravity', 'DevToolsActivePort'),
      join(home, '.gemini', 'antigravity', 'DevToolsActivePort'),
      join(home, 'snap', 'antigravity', 'current', '.config', 'Antigravity', 'DevToolsActivePort'),
      join(home, 'snap', 'antigravity', 'common', '.config', 'Antigravity', 'DevToolsActivePort'),
      join(home, '.var', 'app', 'com.google.antigravity', 'config', 'Antigravity', 'DevToolsActivePort'),
      join(home, '.var', 'app', 'com.google.Antigravity', 'config', 'Antigravity', 'DevToolsActivePort'),
    ]) pushFile(p);
    if (env.ANTIGRAVITY_EXECUTABLE_DATA_DIR) {
      pushFile(join(env.ANTIGRAVITY_EXECUTABLE_DATA_DIR, 'DevToolsActivePort'));
    }
  }
  if (env.AGY_BROWSER_ACTIVE_PORT_FILE) {
    pushFile(env.AGY_BROWSER_ACTIVE_PORT_FILE);
  }

  const existing = rawFiles
    .filter(p => {
      try { return Boolean(existsImpl(p)); } catch { return false; }
    })
    .map(p => {
      let mtimeMs = 0;
      try { mtimeMs = Number(statImpl(p)?.mtimeMs) || 0; } catch {}
      return { path: p, mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .map(x => x.path);

  return { files: existing, fallbackFile: rawFiles[0] || '', directPorts };
}

export function resolveDevToolsPortFile(opts = {}) {
  const { files, fallbackFile } = resolveDevToolsPortCandidates(opts);
  return files[0] || fallbackFile;
}

export function createComposerOriginResolver(productRoots = [], env = process.env, now = Date.now) {
  let session = null;
  return async function composerOrigin() {
    const address = env.ANTIGRAVITY_LS_ADDRESS;
    const token = env.ANTIGRAVITY_CSRF_TOKEN;
    const match = /^(127\.0\.0\.1|localhost|\[::1\]):([1-9]\d{0,4})$/.exec(address || '');
    if (!match || +match[2] > 65535 || !token) {
      session = null;
      return null;
    }
    for (const root of productRoots) {
      let hub;
      try {
        hub = JSON.parse(readFileSync(join(root, 'daemon', 'hub_' + match[2] + '.json'), 'utf8'));
      } catch {
        continue;
      }
      if (hub?.httpPort !== +match[2]) continue;
      // Antigravity v2.40.0+ serves the main hub page over http://127.0.0.1:<httpPort>,
      // while v2.39.0 and earlier served it over https://127.0.0.1:<httpsPort>. Accept both!
      const origins = [new URL('http://127.0.0.1:' + hub.httpPort).origin];
      if (Number.isInteger(hub.httpsPort) && hub.httpsPort >= 1 && hub.httpsPort <= 65535) {
        origins.push(new URL('https://127.0.0.1:' + hub.httpsPort).origin);
      }
      const sig = origins.join('|');
      if (!session || session.address !== address || session.token !== token || session.sig !== sig || session.pid !== hub.pid) {
        session = { address, token, origins, sig, pid: hub.pid, verified: false, retryAt: 0, delay: 3000 };
      }
      if (session.verified) return session.origins;
      if (now() < session.retryAt) return null;
      try {
        const res = await loopbackFetch(`http://${match[1]}:${match[2]}/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-codeium-csrf-token': token },
          body: '{}',
          redirect: 'error',
          signal: AbortSignal.timeout(3000),
        });
        await res.body?.cancel();
        if (res.ok) {
          session.verified = true;
          return session.origins;
        }
      } catch {}
      session.retryAt = now() + session.delay;
      session.delay = Math.min(30_000, session.delay * 2);
      return null;
    }
    return null;
  };
}

function pageInstallBeautifyRuntime(owner, hash, bindingName, initialSettings) {
  if (globalThis.__agyBeautifyRuntime?.owner > owner) return 'superseded';
  if (globalThis.__agyBeautifyRuntime?.owner === owner && globalThis.__agyBeautifyRuntime?.hash === hash) return true;
  globalThis.__agyBeautifyRuntime?.dispose?.();

  let settings = { ...initialSettings };
  let localRev = 0;
  let lastSidecarRev = 0;
  let wallpaperDataUri = '';
  const wpUriCache = new Map();
  let disposed = false;
  const isFreshHold = () => Boolean(settings._freshInstallHold && !settings.onboardingCompleted);
  const uiTr = (zh, en) => (settings.uiLanguage === 'en' ? en : zh);

  const nativeBodyClasses = {
    dark: document.body.classList.contains('dark'),
    darkTheme: document.body.classList.contains('dark-theme'),
    themeDark: document.body.classList.contains('theme-dark'),
    themeLight: document.body.classList.contains('theme-light'),
  };
  const nativeHtmlClasses = {
    dark: document.documentElement.classList.contains('dark'),
    darkTheme: document.documentElement.classList.contains('dark-theme'),
    themeDark: document.documentElement.classList.contains('theme-dark'),
    themeLight: document.documentElement.classList.contains('theme-light'),
  };

  const isColorDark = raw => {
    const v = String(raw || '').trim();
    const hex = /^#([0-9a-f]{6})$/i.exec(v);
    if (hex) {
      const n = parseInt(hex[1], 16);
      return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) < 130;
    }
    const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(v);
    if (rgb) return (0.299 * +rgb[1] + 0.587 * +rgb[2] + 0.114 * +rgb[3]) < 130;
    return null;
  };

  // Detect Antigravity's real native host theme from inline <html style> (which our stylesheet never mutates)
  const isHostDark = () => {
    const inlineScheme = document.documentElement.style.colorScheme;
    if (inlineScheme === 'dark') return true;
    if (inlineScheme === 'light') return false;
    const inlineBg = document.documentElement.style.getPropertyValue('--background');
    const bgDark = isColorDark(inlineBg);
    if (bgDark !== null) return bgDark;
    if (nativeBodyClasses.themeDark || nativeBodyClasses.dark) return true;
    if (nativeBodyClasses.themeLight) return false;
    return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
  };

  const isDarkTheme = () => {
    if (settings.appearanceEnabled === false) return isHostDark();
    if (settings.themeMode === 'dark') return true;
    if (settings.themeMode === 'light') return false;
    return isHostDark();
  };

  let lastTboSig = '';
  let titleBarModified = false;
  const syncTitleBarOverlay = (force = false) => {
    if (settings.appearanceEnabled === false) return;
    const tbo = window.electronNative?.setTitleBarOverlay;
    if (typeof tbo !== 'function' || window.electronNative?.customWindowControls === true) return;
    const dark = isDarkTheme();
    const bar = document.querySelector('[data-testid="title-menu-bar"]');
    const barH = bar ? Math.round(bar.getBoundingClientRect().height) : 29;
    const height = Math.max(24, Math.min(48, barH || 29));
    // Transparent overlay (#00000000) lets Liquid Glass / Frosted / Solid titlebar & wallpaper flow seamlessly behind Win32 window controls
    const color = '#00000000';
    const skin = settings.themeSkin || 'default';
    const symbolColor = skin === 'cyberpunk'
      ? '#22d3ee'
      : skin === 'organic-biophilic'
        ? '#3e4a32'
        : skin === 'pixel-art'
          ? '#9bbc0f'
          : (dark ? '#e2e8f0' : '#1e293b');
    const sig = `${color}:${symbolColor}:${height}`;
    if (!force && sig === lastTboSig) return;
    lastTboSig = sig;
    try {
      tbo({ color, symbolColor, height });
      titleBarModified = true;
    } catch {}
  };

  const restoreNativeTitleBarOverlay = () => {
    if (!titleBarModified) return;
    titleBarModified = false;
    lastTboSig = '';
    const tbo = window.electronNative?.setTitleBarOverlay;
    if (typeof tbo !== 'function' || window.electronNative?.customWindowControls === true) return;
    const hostDark = isHostDark();
    const bar = document.querySelector('[data-testid="title-menu-bar"]');
    const height = Math.max(24, Math.min(48, Math.round(bar?.getBoundingClientRect()?.height || 29)));
    const inlineSide = document.documentElement.style.getPropertyValue('--sidebar').trim();
    const inlineFg = document.documentElement.style.getPropertyValue('--secondary-foreground').trim();
    const isHex = s => /^#[0-9a-f]{6}$/i.test(s);
    try {
      tbo({
        color: isHex(inlineSide) ? inlineSide : (hostDark ? '#131313' : '#FAFAFA'),
        symbolColor: isHex(inlineFg) ? inlineFg : (hostDark ? '#FAFAFA' : '#3F3F46'),
        height,
      });
    } catch {}
  };

  let bodyClassesModified = false;
  const restoreNativeThemeClasses = () => {
    document.documentElement.removeAttribute('data-agy-beautify-theme');
    document.documentElement.removeAttribute('data-agy-beautify-skin');
    if (!bodyClassesModified) return;
    bodyClassesModified = false;
    document.documentElement.classList.toggle('dark', nativeHtmlClasses.dark);
    document.documentElement.classList.toggle('dark-theme', nativeHtmlClasses.darkTheme);
    document.documentElement.classList.toggle('theme-dark', nativeHtmlClasses.themeDark);
    document.documentElement.classList.toggle('theme-light', nativeHtmlClasses.themeLight);
    document.body.classList.toggle('dark', nativeBodyClasses.dark);
    document.body.classList.toggle('dark-theme', nativeBodyClasses.darkTheme);
    document.body.classList.toggle('theme-dark', nativeBodyClasses.themeDark);
    document.body.classList.toggle('theme-light', nativeBodyClasses.themeLight);
  };

  const syncBodyThemeClasses = () => {
    if (settings.appearanceEnabled === false) {
      restoreNativeThemeClasses();
      return;
    }
    const mode = settings.themeMode || 'auto';
    const dark = mode === 'auto' ? isHostDark() : mode === 'dark';
    for (const el of [document.documentElement, document.body]) {
      el.classList.toggle('dark', dark);
      el.classList.toggle('dark-theme', dark);
      el.classList.toggle('theme-dark', dark);
      el.classList.toggle('theme-light', !dark);
    }
    bodyClassesModified = true;
    document.documentElement.setAttribute('data-agy-beautify-theme', dark ? 'dark' : 'light');
    const skin = settings.themeSkin || 'default';
    if (skin !== 'default') document.documentElement.setAttribute('data-agy-beautify-skin', skin);
    else document.documentElement.removeAttribute('data-agy-beautify-skin');
  };

  const onWindowResize = () => {
    if (!disposed) {
      syncTitleBarOverlay(false);
    }
  };
  window.addEventListener('resize', onWindowResize);

  const invokeSidecar = payload => {
    const fn = globalThis[bindingName];
    if (typeof fn === 'function') fn(JSON.stringify(payload));
  };

  // ---------------- Module 5: Humanized Theme + Liquid Glass + Wallpaper Engine ----------------
  let wpLayer = null;
  let wpStyle = null;
  let utilStyle = null;
  let loadedFontKey = '';

  const DEFAULT_UI_FONT = 'system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif';
  const NATIVE_SANS_FALLBACK = '"Google Sans Flex", "Google Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif';
  const NATIVE_MONO_FALLBACK = '"Google Sans Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Courier New", monospace';

  const THEME_FONT_PACKS = {
    cyberpunk: {
      key: 'cyberpunk',
      name: '⚡ 赛博机甲',
      urls: [
        'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@400;500;600;700&family=Orbitron:wght@500;600;700;800&family=Share+Tech+Mono&family=ZCOOL+QingKe+HuangYou&family=Noto+Sans+SC:wght@400;500;700&display=swap',
      ],
      body: '"Chakra Petch", "Noto Sans SC", "PingFang SC", "Microsoft YaHei UI", sans-serif',
      display: '"Orbitron", "ZCOOL QingKe HuangYou", "Chakra Petch", "Noto Sans SC", sans-serif',
      mono: '"Share Tech Mono", "JetBrains Mono", Consolas, ui-monospace, monospace',
      ui: '"Chakra Petch", "Noto Sans SC", "PingFang SC", "Microsoft YaHei UI", sans-serif',
      pixel: false,
      extraCss: `
        [data-testid="planner-response-text"] :is(h1, h2, h3),
        .home-greeting-title {
          letter-spacing: 0.03em !important;
        }
      `,
    },
    'organic-biophilic': {
      key: 'organic-biophilic',
      name: '🌿 森屿人文',
      urls: [
        'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Nunito:wght@400;500;600;700&family=Noto+Serif+SC:wght@400;500;600;700&display=swap',
        'https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/lxgwwenkaigbscreen.css',
      ],
      body: '"Nunito", "LXGW WenKai Screen", "Noto Serif SC", "PingFang SC", "Microsoft YaHei", sans-serif',
      display: '"Cormorant Garamond", "Noto Serif SC", "STZhongsong", "Songti SC", Georgia, serif',
      mono: NATIVE_MONO_FALLBACK,
      ui: '"Nunito", "LXGW WenKai Screen", "PingFang SC", "Microsoft YaHei", sans-serif',
      pixel: false,
      extraCss: `
        [data-testid="planner-response-text"] :is(h1, h2, h3),
        .home-greeting-title {
          font-weight: 600 !important;
          letter-spacing: 0.015em !important;
        }
      `,
    },
    wenkai: {
      key: 'wenkai',
      name: '✒️ 霞鹜文楷',
      urls: [
        'https://fonts.googleapis.com/css2?family=Nunito:wght@400;500;600;700&display=swap',
        'https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.7.0/lxgwwenkaigbscreen.css',
      ],
      body: '"Nunito", "LXGW WenKai Screen", "Kaiti SC", "KaiTi", "PingFang SC", "Microsoft YaHei", sans-serif',
      display: '"LXGW WenKai Screen", "Nunito", "Kaiti SC", "KaiTi", serif',
      mono: NATIVE_MONO_FALLBACK,
      ui: '"Nunito", "LXGW WenKai Screen", "PingFang SC", "Microsoft YaHei", sans-serif',
      pixel: false,
      extraCss: '',
    },
    editorial: {
      key: 'editorial',
      name: '📖 书卷衬线',
      urls: [
        'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Noto+Serif+SC:wght@400;500;600;700&display=swap',
      ],
      body: '"Cormorant Garamond", "Noto Serif SC", "STZhongsong", "Songti SC", "SimSun", Georgia, serif',
      display: '"Cormorant Garamond", "Noto Serif SC", "STZhongsong", "Songti SC", Georgia, serif',
      mono: NATIVE_MONO_FALLBACK,
      ui: '"Noto Serif SC", "STZhongsong", "Songti SC", Georgia, serif',
      pixel: false,
      extraCss: '',
    },
    mono: {
      key: 'mono',
      name: '💻 极客等宽',
      urls: [
        'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&display=swap',
      ],
      body: '"JetBrains Mono", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", ui-monospace, Consolas, monospace',
      display: '"JetBrains Mono", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", monospace',
      mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      ui: '"JetBrains Mono", "Microsoft YaHei", ui-monospace, monospace',
      pixel: false,
      extraCss: '',
    },
  };

  const resolveEffectiveFontKey = () => {
    const tf = settings.themeFont || 'auto';
    if (tf !== 'auto') return tf;
    const sk = settings.themeSkin || 'default';
    if (sk === 'cyberpunk') return 'cyberpunk';
    if (sk === 'organic-biophilic') return 'organic-biophilic';
    return 'native';
  };

  const sanitizeFontCssToken = raw => String(raw || '').replace(/[\r\n\t;{}<>\\/*`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

  const getActiveFontPack = () => {
    if (settings.appearanceEnabled === false) {
      return { key: 'native', active: false, urls: [], body: NATIVE_SANS_FALLBACK, display: NATIVE_SANS_FALLBACK, mono: NATIVE_MONO_FALLBACK, ui: DEFAULT_UI_FONT, pixel: false, extraCss: '' };
    }
    const key = resolveEffectiveFontKey();
    if (key === 'custom') {
      const clean = sanitizeFontCssToken(settings.customFontFamily);
      if (!clean) {
        return { key: 'native', active: false, urls: [], body: NATIVE_SANS_FALLBACK, display: NATIVE_SANS_FALLBACK, mono: NATIVE_MONO_FALLBACK, ui: DEFAULT_UI_FONT, pixel: false, extraCss: '' };
      }
      const wrapped = clean.includes(',') ? clean : `"${clean.replace(/"/g, '')}"`;
      const stack = `${wrapped}, ${NATIVE_SANS_FALLBACK}`;
      return { key: 'custom', active: true, urls: [], body: stack, display: stack, mono: NATIVE_MONO_FALLBACK, ui: `${wrapped}, ${DEFAULT_UI_FONT}`, pixel: false, extraCss: '' };
    }
    const pack = THEME_FONT_PACKS[key];
    if (!pack) {
      return { key: 'native', active: false, urls: [], body: NATIVE_SANS_FALLBACK, display: NATIVE_SANS_FALLBACK, mono: NATIVE_MONO_FALLBACK, ui: DEFAULT_UI_FONT, pixel: false, extraCss: '' };
    }
    return { ...pack, active: true };
  };

  const clearThemeFontLinks = () => {
    for (const el of document.querySelectorAll('link[data-agy-beautify-font="1"]')) {
      el.remove();
    }
    loadedFontKey = '';
    document.documentElement.removeAttribute('data-agy-beautify-font');
  };

  const syncThemeFontLinks = pack => {
    const urls = Array.isArray(pack?.urls) ? pack.urls : [];
    const targetKey = pack?.active ? `${pack.key}:${urls.join('|')}` : '';
    if (!targetKey) {
      clearThemeFontLinks();
      return;
    }
    document.documentElement.setAttribute('data-agy-beautify-font', pack.key);
    if (targetKey === loadedFontKey) {
      const existing = document.querySelectorAll('link[data-agy-beautify-font="1"]');
      if (existing.length === urls.length) return;
    }
    for (const el of document.querySelectorAll('link[data-agy-beautify-font="1"]')) {
      el.remove();
    }
    urls.forEach((href, idx) => {
      const lnk = document.createElement('link');
      lnk.id = `agy-beautify-theme-font-${idx}`;
      lnk.rel = 'stylesheet';
      lnk.href = href;
      lnk.setAttribute('data-agy-beautify-font', '1');
      document.head.appendChild(lnk);
    });
    loadedFontKey = targetKey;
  };

  const ensureUtilStyle = () => {
    if (!utilStyle || !utilStyle.isConnected) {
      const existing = [...document.querySelectorAll('#agy-beautify-util-style')];
      utilStyle = existing[0] || document.createElement('style');
      for (let i = 1; i < existing.length; i++) existing[i].remove();
      utilStyle.id = 'agy-beautify-util-style';
      utilStyle.textContent = `
        html[data-agy-monitor-open="1"] .agy-sheet { z-index: 60 !important; }
        html[data-agy-beautify-popover-open="1"] [role="tooltip"],
        html[data-agy-beautify-popover-open="1"] .react-tooltip { opacity: 0 !important; pointer-events: none !important; }
      `;
      if (!utilStyle.isConnected) document.head.appendChild(utilStyle);
    }
  };

  const applyWallpaperAndTheme = () => {
    ensureUtilStyle();
    if (settings.appearanceEnabled === false) {
      wpLayer?.remove();
      wpLayer = null;
      wpStyle?.remove();
      wpStyle = null;
      clearThemeFontLinks();
      restoreNativeThemeClasses();
      restoreNativeTitleBarOverlay();
      return;
    }
    const activeFont = getActiveFontPack();
    syncThemeFontLinks(activeFont);
    const hasWp = Boolean(settings.wallpaperId && settings.wallpaperId !== 'none' && wallpaperDataUri);
    const themeMode = settings.themeMode || 'auto';
    const themeSkin = settings.themeSkin || 'default';
    const glassStyle = settings.glassStyle || (settings.wallpaperGlass === false ? 'solid' : 'liquid');
    const dark = isDarkTheme();
    const hostDark = isHostDark();
    const needThemeOverride = (themeMode === 'dark' && !hostDark) || (themeMode === 'light' && hostDark);
    const needStyleTag = true;

    syncBodyThemeClasses();
    syncTitleBarOverlay(false);

    if (!hasWp) {
      wpLayer?.remove();
      wpLayer = null;
    } else {
      if (!wpLayer || !wpLayer.isConnected) {
        wpLayer = document.createElement('div');
        wpLayer.id = 'agy-beautify-wallpaper-layer';
        document.body.prepend(wpLayer);
      }
      const opacity = Number(settings.wallpaperOpacity ?? 0.94);
      const blur = Number(settings.wallpaperBlur ?? 0);
      const scrim = Number(settings.wallpaperScrim ?? 0.42);
      const fit = settings.wallpaperFit === 'contain' ? 'contain' : 'cover';
      const posMap = { top: 'center top', center: 'center center', bottom: 'center bottom' };
      const pos = posMap[settings.wallpaperPosition] || 'center top';
      const bright = Number(settings.wallpaperBrightness ?? 1.0);
      const sat = Number(settings.wallpaperSaturation ?? 1.08);
      const filterStr = `blur(${blur}px) brightness(${bright}) saturate(${sat})`;
      const baseColor = themeSkin === 'cyberpunk'
        ? '#05050b'
        : themeSkin === 'organic-biophilic'
          ? '#f5f1e8'
          : themeSkin === 'pixel-art'
            ? '#0f380f'
            : (dark ? '#090d16' : '#f4f7fc');
      const veil = themeSkin === 'cyberpunk'
        ? `linear-gradient(180deg, rgba(5,4,14,${(scrim * 0.92).toFixed(3)}) 0%, rgba(11,5,24,${scrim.toFixed(3)}) 55%, rgba(4,9,18,${Math.min(0.95, scrim + 0.1).toFixed(3)}) 100%)`
        : themeSkin === 'organic-biophilic'
          ? `linear-gradient(180deg, rgba(245,241,232,${(scrim * 0.85).toFixed(3)}) 0%, rgba(242,237,225,${scrim.toFixed(3)}) 55%, rgba(235,228,214,${Math.min(0.9, scrim + 0.08).toFixed(3)}) 100%)`
          : themeSkin === 'pixel-art'
            ? `linear-gradient(180deg, rgba(15,56,15,${(scrim * 0.9).toFixed(3)}) 0%, rgba(15,56,15,${scrim.toFixed(3)}) 55%, rgba(10,40,10,${Math.min(0.92, scrim + 0.1).toFixed(3)}) 100%)`
            : dark
              ? `linear-gradient(180deg, rgba(7,11,22,${(scrim * 0.94).toFixed(3)}) 0%, rgba(9,13,26,${scrim.toFixed(3)}) 55%, rgba(6,10,20,${Math.min(0.95, scrim + 0.1).toFixed(3)}) 100%)`
              : `linear-gradient(180deg, rgba(248,250,255,${(scrim * 0.88).toFixed(3)}) 0%, rgba(245,248,255,${scrim.toFixed(3)}) 55%, rgba(242,246,255,${Math.min(0.93, scrim + 0.08).toFixed(3)}) 100%)`;

      wpLayer.style.cssText = 'position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;';
      wpLayer.innerHTML = '';
      const baseBg = document.createElement('div');
      baseBg.style.cssText = `position:absolute;inset:0;background:${baseColor};`;
      const imgDiv = document.createElement('div');
      imgDiv.style.cssText = [
        'position:absolute',
        `inset:-${Math.max(0, blur * 2)}px`,
        `background-image:url("${wallpaperDataUri}")`,
        `background-size:${fit}`,
        `background-position:${pos}`,
        'background-repeat:no-repeat',
        `opacity:${opacity}`,
        `filter:${filterStr}`,
        themeSkin === 'pixel-art' ? 'image-rendering:pixelated' : '',
        'transition:opacity .25s ease, filter .25s ease, background-position .25s ease',
      ].filter(Boolean).join(';');
      const scrimDiv = document.createElement('div');
      scrimDiv.style.cssText = `position:absolute;inset:0;background:${veil};transition:background .25s ease;`;
      wpLayer.append(baseBg, imgDiv, scrimDiv);
      if (themeSkin === 'cyberpunk') {
        const scanDiv = document.createElement('div');
        scanDiv.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(0,245,255,0.032) 0px,rgba(0,245,255,0.032) 1px,transparent 1px,transparent 3px);';
        wpLayer.appendChild(scanDiv);
      } else if (themeSkin === 'pixel-art') {
        const dotDiv = document.createElement('div');
        dotDiv.style.cssText = 'position:absolute;inset:0;pointer-events:none;background-image:radial-gradient(rgba(7,28,7,0.28) 1px,transparent 1px);background-size:4px 4px;';
        wpLayer.appendChild(dotDiv);
      }
    }

    if (!needStyleTag) {
      wpStyle?.remove();
      wpStyle = null;
      return;
    }

    if (!wpStyle || !wpStyle.isConnected) {
      wpStyle = document.createElement('style');
      wpStyle.id = 'agy-beautify-wallpaper-style';
      document.head.appendChild(wpStyle);
    }

    const strength = Math.max(0.2, Math.min(1, Number(settings.glassStrength ?? 0.78)));
    const blurPx = glassStyle === 'liquid'
      ? Math.round(14 + strength * 14)
      : glassStyle === 'frosted'
        ? Math.round(8 + strength * 10)
        : 0;
    const satPct = glassStyle === 'liquid' ? Math.round(150 + strength * 55) : 130;
    const readingOn = settings.readingSurface !== false;
    const replyCardSel = '[data-testid="planner-response-text"], [data-testid="agent-response"] div.px-2.py-1:not([data-testid="planner-response-text"]):not(:has([data-testid="planner-response-text"])):has(> .contents > .select-text, > .select-text, > .prose, > .markdown-body), [data-testid="agent-response"] > div:has(> .prose, > .markdown-body)';

    const cssParts = [];

    // 1. Complete Light / Dark theme token override (zero app.asar modification, 100% reversible)
    if (themeMode === 'dark') {
      cssParts.push(`
        :root, html, body {
          color-scheme: dark !important;
          --background: #0c101b !important;
          --foreground: #f1f5f9 !important;
          --primary: #60a5fa !important;
          --primary-foreground: #090d16 !important;
          --link: #93c5fd !important;
          --error: #f87171 !important;
          --warning: #fbbf24 !important;
          --success: #4ade80 !important;
          --secondary: rgba(255, 255, 255, 0.085) !important;
          --secondary-foreground: #cbd5e1 !important;
          --muted: rgba(255, 255, 255, 0.05) !important;
          --muted-foreground: #a8b7cc !important;
          --placeholder: #94a3b8 !important;
          --sidebar: #0e1320 !important;
          --sidebar-secondary: rgba(255, 255, 255, 0.095) !important;
          --sidebar-muted: rgba(255, 255, 255, 0.055) !important;
          --content: #0c101b !important;
          --card: ${glassStyle === 'solid' ? '#161e31' : 'rgba(18, 24, 38, 0.88)'} !important;
          --card-border: ${glassStyle === 'solid' ? 'rgba(148, 163, 184, 0.20)' : 'rgba(255, 255, 255, 0.13)'} !important;
          --card-edge: rgba(255, 255, 255, 0.12) !important;
          --border: ${glassStyle === 'solid' ? 'rgba(148, 163, 184, 0.18)' : 'rgba(255, 255, 255, 0.1)'} !important;
          --shell: ${hasWp ? 'transparent' : '#090d17'} !important;
          --shell-canvas: ${hasWp ? 'transparent' : '#090d17'} !important;
          --scrim: rgba(2, 6, 18, 0.56) !important;
          --glass: ${glassStyle === 'solid' ? '#161e31' : 'rgba(18, 24, 38, 0.82)'} !important;
          --glass-border: ${glassStyle === 'solid' ? 'rgba(148, 163, 184, 0.22)' : 'rgba(255, 255, 255, 0.14)'} !important;
          --glass-highlight: rgba(255, 255, 255, 0.16) !important;
          --onyx-frame: rgba(255, 255, 255, 0.09) !important;
          --onyx-well: rgba(255, 255, 255, 0.07) !important;
          --onyx-raised: ${glassStyle === 'solid' ? '#161e31' : 'rgba(24, 31, 48, 0.9)'} !important;
          --onyx-selected: rgba(96, 165, 250, 0.2) !important;
          --onyx-key: rgba(30, 38, 58, 0.92) !important;
          --home-glow: rgba(96, 165, 250, 0.12) !important;
          --editor-selection-background: rgba(96, 165, 250, 0.3) !important;
          --editor-comment-selection-background: rgba(96, 165, 250, 0.2) !important;
          --editor-diff-inserted-line-background: rgba(34, 197, 94, 0.15) !important;
          --editor-diff-removed-line-background: rgba(248, 113, 113, 0.18) !important;
          --editor-diff-inserted-text-background: rgba(34, 197, 94, 0.28) !important;
          --editor-diff-removed-text-background: rgba(248, 113, 113, 0.3) !important;
          --chart-1: #60a5fa !important;
          --chart-2: #fbbf24 !important;
          --chart-3: #34d399 !important;
          --chart-4: #c084fc !important;
          --chart-5: #fb7185 !important;
          --chart-6: #38bdf8 !important;
          --code-foreground: #e2e8f0 !important;
          --syntax-comment: #7f8ea3 !important;
          --syntax-punctuation: #94a3b8 !important;
          --syntax-property: #f472b6 !important;
          --syntax-string: #86efac !important;
          --syntax-keyword: #7dd3fc !important;
          --syntax-function: #c4b5fd !important;
          --syntax-variable: #fcd34d !important;
          --syntax-default-fg: #e2e8f0 !important;
        }
        [data-testid="conversation-row-sidebar"][data-selected="true"],
        [data-testid="conversation-row-sidebar"][aria-current="page"],
        [data-testid="conversation-row-sidebar"].bg-sidebar-secondary {
          background: rgba(96, 165, 250, 0.18) !important;
        }
      `);
    } else if (themeMode === 'light') {
      cssParts.push(`
        :root, html, body {
          color-scheme: light !important;
          --background: #ffffff !important;
          --foreground: #0f172a !important;
          --primary: #2563eb !important;
          --primary-foreground: #ffffff !important;
          --link: #1d4ed8 !important;
          --error: #dc2626 !important;
          --warning: #b45309 !important;
          --success: #15803d !important;
          --secondary: rgba(15, 23, 42, 0.065) !important;
          --secondary-foreground: #334155 !important;
          --muted: rgba(15, 23, 42, 0.048) !important;
          --muted-foreground: #475569 !important;
          --placeholder: #64748b !important;
          --sidebar: #f8fafc !important;
          --sidebar-secondary: rgba(15, 23, 42, 0.08) !important;
          --sidebar-muted: rgba(15, 23, 42, 0.05) !important;
          --content: ${hasWp ? 'transparent' : '#ffffff'} !important;
          --card: ${hasWp ? 'rgba(255, 255, 255, 0.84)' : '#ffffff'} !important;
          --card-border: rgba(15, 23, 42, 0.11) !important;
          --card-edge: rgba(15, 23, 42, 0.12) !important;
          --border: rgba(15, 23, 42, 0.1) !important;
          --shell: ${hasWp ? 'transparent' : '#f8fafc'} !important;
          --shell-canvas: ${hasWp ? 'transparent' : '#f8fafc'} !important;
          --scrim: rgba(15, 23, 42, 0.24) !important;
          --glass: rgba(255, 255, 255, 0.84) !important;
          --glass-border: rgba(15, 23, 42, 0.1) !important;
          --glass-highlight: rgba(255, 255, 255, 0.96) !important;
          --onyx-frame: rgba(241, 245, 249, 0.88) !important;
          --onyx-well: rgba(15, 23, 42, 0.06) !important;
          --onyx-raised: rgba(255, 255, 255, 0.94) !important;
          --onyx-selected: rgba(37, 99, 235, 0.13) !important;
          --onyx-key: rgba(255, 255, 255, 0.96) !important;
          --home-glow: rgba(37, 99, 235, 0.08) !important;
          --editor-selection-background: rgba(47, 117, 195, 0.3) !important;
          --editor-comment-selection-background: rgba(47, 117, 195, 0.2) !important;
          --editor-diff-inserted-line-background: rgba(34, 197, 94, 0.16) !important;
          --editor-diff-removed-line-background: rgba(239, 68, 68, 0.16) !important;
          --editor-diff-inserted-text-background: rgba(34, 197, 94, 0.28) !important;
          --editor-diff-removed-text-background: rgba(239, 68, 68, 0.28) !important;
          --chart-1: #1d4ed8 !important;
          --chart-2: #b45309 !important;
          --chart-3: #15803d !important;
          --chart-4: #7e22ce !important;
          --chart-5: #be123c !important;
          --chart-6: #0369a1 !important;
          --code-foreground: #0f172a !important;
          --syntax-comment: #64748b !important;
          --syntax-punctuation: #475569 !important;
          --syntax-property: #be185d !important;
          --syntax-string: #15803d !important;
          --syntax-keyword: #0369a1 !important;
          --syntax-function: #6d28d9 !important;
          --syntax-variable: #b45309 !important;
          --syntax-default-fg: #0f172a !important;
        }
        /* Light mode dialogs, popovers, command palette & settings stay crisp and legible even if host OS is dark */
        [role="dialog"],
        [role="menu"],
        .agy-fastpick,
        .quick-input-widget,
        body[data-agy-theme] .surface-opaque,
        body[data-agy-theme] .surface-glass {
          color: #0f172a !important;
        }
        [role="dialog"]:not(.agy-office-preview-host),
        [role="menu"],
        .agy-fastpick.surface-glass,
        .quick-input-widget.surface-glass {
          background-color: rgba(255, 255, 255, 0.94) !important;
          border-color: rgba(15, 23, 42, 0.12) !important;
        }
        [data-testid="conversation-row-sidebar"][data-selected="true"],
        [data-testid="conversation-row-sidebar"][aria-current="page"],
        [data-testid="conversation-row-sidebar"].bg-sidebar-secondary {
          background: rgba(37, 99, 235, 0.13) !important;
          color: #0f172a !important;
        }
      `);
    } else {
      const autoCard = glassStyle === 'solid'
        ? (dark ? '#161e31' : '#ffffff')
        : glassStyle === 'frosted'
          ? (dark ? 'rgba(18, 24, 39, 0.90)' : 'rgba(255, 255, 255, 0.90)')
          : (dark ? 'rgba(18, 24, 38, 0.86)' : 'rgba(255, 255, 255, 0.88)');
      const autoGlass = glassStyle === 'solid'
        ? (dark ? '#161e31' : '#ffffff')
        : glassStyle === 'frosted'
          ? (dark ? 'rgba(18, 24, 39, 0.88)' : 'rgba(255, 255, 255, 0.88)')
          : (dark ? 'rgba(18, 24, 38, 0.82)' : 'rgba(255, 255, 255, 0.84)');
      cssParts.push(`
        :root, html, body {
          ${hasWp ? '--shell-canvas: transparent !important; --shell: transparent !important;' : ''}
          --background: ${dark ? '#0c101b' : '#ffffff'} !important;
          --content: ${dark ? '#0c101b' : '#ffffff'} !important;
          --sidebar: ${dark ? '#0f1422' : '#f8fafc'} !important;
          --sidebar-secondary: ${dark ? 'rgba(96, 165, 250, 0.16)' : 'rgba(37, 99, 235, 0.11)'} !important;
          --sidebar-muted: ${dark ? 'rgba(148, 163, 184, 0.10)' : 'rgba(15, 23, 42, 0.055)'} !important;
          --card: ${autoCard} !important;
          --card-border: ${dark ? 'rgba(148, 163, 184, 0.20)' : 'rgba(15, 23, 42, 0.11)'} !important;
          --border: ${dark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(15, 23, 42, 0.10)'} !important;
          --secondary: ${dark ? 'rgba(96, 165, 250, 0.13)' : 'rgba(37, 99, 235, 0.09)'} !important;
          --muted: ${dark ? 'rgba(148, 163, 184, 0.10)' : 'rgba(15, 23, 42, 0.055)'} !important;
          --glass: ${autoGlass} !important;
          --glass-border: ${dark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.11)'} !important;
          --glass-highlight: ${dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.92)'} !important;
          --onyx-raised: ${autoCard} !important;
        }
      `);
    }
    // Bridge Tailwind v4 --color-* surface tokens so every native tooltip, overview panel, settings dialog & card inherits our root palette in O(1)
    cssParts.push(`
      :root, html, body {
        --color-background: var(--background) !important;
        --color-sidebar: var(--sidebar) !important;
        --color-sidebar-secondary: var(--sidebar-secondary) !important;
        --color-sidebar-muted: var(--sidebar-muted) !important;
        --color-card: var(--card) !important;
        --color-card-border: var(--card-border) !important;
        --color-border: var(--border) !important;
        --color-secondary: var(--secondary) !important;
        --color-muted: var(--muted) !important;
      }
    `);

    // 2. Full Edge-to-Edge Immersion (fixes macOS inset-sheet opaque slabs, light mode white boxes, & bottom scroll fade band)
    if (hasWp) {
      const auxGlassBg = glassStyle === 'solid'
        ? (dark ? '#111827' : '#ffffff')
        : glassStyle === 'frosted'
          ? (dark ? 'rgba(15, 21, 35, 0.86)' : 'rgba(255, 255, 255, 0.86)')
          : (dark ? 'linear-gradient(165deg, rgba(14,20,35,0.74), rgba(10,15,28,0.64))' : 'linear-gradient(165deg, rgba(255,255,255,0.74), rgba(246,249,255,0.62))');
      cssParts.push(`
        html, body { background-color: transparent !important; }
        #root,
        .agy-shell,
        body[data-agy-theme] .agy-shell,
        .agy-inset-shell,
        body[data-agy-theme] .agy-inset-shell,
        .agy-sheet,
        .agy-sheet[data-sheet-inset],
        .agy-sheet[data-sheet-inset] [data-main-content-body],
        [data-main-content-body],
        [data-testid="conversation-view"],
        .browser-hole-opaque > .flex-1.min-h-0.flex.flex-col {
          background: transparent !important;
          background-color: transparent !important;
        }
        /* Keep --shell-canvas transparent on shell containers so top-right aux toggle & window-controls-reserve blend seamlessly with wallpaper */
        .agy-shell,
        .dark .agy-shell,
        body[data-agy-theme] .agy-shell,
        .agy-inset-shell,
        .dark .agy-inset-shell,
        body[data-agy-theme] .agy-inset-shell {
          --shell: transparent !important;
          --shell-canvas: transparent !important;
        }
        /* Soften macOS/Windows inset sheet hairline frame so wallpaper flows seamlessly edge-to-edge */
        .agy-sheet[data-sheet-inset] [data-main-content-body]::after {
          box-shadow: inset 0 0 0 0.5px ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)'} !important;
        }
        /* Right-hand Aux Pane / File Viewer / Terminal uses matching translucent glass instead of opaque slab */
        .agy-inset-shell [data-side-panel-body] {
          background: ${auxGlassBg} !important;
          ${glassStyle !== 'solid' ? `backdrop-filter: blur(${Math.max(12, blurPx - 4)}px) saturate(${satPct}%) !important;` : ''}
          border-color: ${dark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)'} !important;
        }
        .agy-inset-shell [data-side-panel-strip] {
          background: transparent !important;
          border-bottom-color: ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)'} !important;
        }
        #root { position: relative !important; z-index: 1 !important; }
        [data-testid="conversation-list-sidebar"],
        [data-testid="conversation-list-sidebar"] .bg-sidebar {
          background: transparent !important;
        }
        /* Remove harsh horizontal white/black scroll fade band above the floating composer */
        .absolute.bottom-0.z-10.pointer-events-none.left-4,
        .absolute.bottom-0.z-10.pointer-events-none {
          background: transparent !important;
          background-image: none !important;
        }
      `);
    }

    // 3. True Liquid Glass vs Frosted vs Solid surface styling
    if (glassStyle === 'liquid') {
      const titleBg = dark
        ? 'linear-gradient(180deg, rgba(14,19,34,0.72), rgba(12,17,30,0.58))'
        : 'linear-gradient(180deg, rgba(255,255,255,0.68), rgba(246,249,255,0.52))';
      const sidebarBg = dark
        ? 'linear-gradient(180deg, rgba(16,22,38,0.66) 0%, rgba(11,16,30,0.56) 100%)'
        : 'linear-gradient(180deg, rgba(255,255,255,0.64) 0%, rgba(246,249,255,0.48) 100%)';
      const composerBg = dark
        ? 'linear-gradient(145deg, rgba(28,35,58,0.72) 0%, rgba(16,22,38,0.58) 54%, rgba(24,31,52,0.68) 100%)'
        : 'linear-gradient(145deg, rgba(255,255,255,0.76) 0%, rgba(246,249,255,0.56) 54%, rgba(240,245,255,0.66) 100%)';
      const bubbleBg = dark
        ? 'linear-gradient(135deg, rgba(40,52,86,0.74) 0%, rgba(26,34,58,0.62) 100%)'
        : 'linear-gradient(135deg, rgba(255,255,255,0.82) 0%, rgba(242,247,255,0.66) 100%)';
      const cardBg = dark
        ? 'linear-gradient(145deg, rgba(22,29,48,0.68) 0%, rgba(14,19,34,0.56) 100%)'
        : 'linear-gradient(145deg, rgba(255,255,255,0.74) 0%, rgba(246,249,255,0.58) 100%)';
      const readingBg = dark
        ? 'linear-gradient(160deg, rgba(14,19,33,0.62) 0%, rgba(11,15,27,0.52) 100%)'
        : 'linear-gradient(160deg, rgba(255,255,255,0.66) 0%, rgba(248,250,255,0.54) 100%)';
      const rim = dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.82)';
      const innerTop = dark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.95)';
      const innerBot = dark ? 'rgba(129,140,248,0.18)' : 'rgba(99,102,241,0.13)';
      const shadow = dark
        ? '0 16px 42px rgba(0,0,0,0.44), 0 2px 10px rgba(0,0,0,0.24)'
        : '0 14px 36px rgba(15,23,42,0.12), 0 2px 8px rgba(15,23,42,0.05)';
      const softShadow = dark
        ? '0 10px 26px rgba(0,0,0,0.34)'
        : '0 8px 24px rgba(15,23,42,0.08)';

      cssParts.push(`
        /* Top Menu Bar - Single-Layer Liquid Glass Ribbon (z-index: 90 keeps menu dropdowns above sidebar & monitor!) */
        .shrink-0.flex.bg-sidebar {
          position: relative !important;
          z-index: 90 !important;
          background: ${titleBg} !important;
          backdrop-filter: blur(${Math.max(12, blurPx - 4)}px) saturate(${satPct}%) !important;
          border-bottom: 1px solid ${dark ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.62)'} !important;
          box-shadow: inset 0 -1px 0 ${dark ? 'rgba(0,0,0,0.25)' : 'rgba(15,23,42,0.04)'} !important;
        }
        [data-testid="title-menu-bar"] {
          background: transparent !important;
          backdrop-filter: none !important;
          border: 0 !important;
          box-shadow: none !important;
        }
        /* Left Sidebar - Unified Liquid Glass Column */
        [data-testid="sidebar-split"] > div:first-child .bg-sidebar.h-full {
          background: ${sidebarBg} !important;
          backdrop-filter: blur(${blurPx}px) saturate(${satPct}%) !important;
          border-right: 1px solid ${dark ? 'rgba(255,255,255,0.11)' : 'rgba(255,255,255,0.7)'} !important;
          box-shadow: inset -1px 0 0 ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.85)'} !important;
        }
        /* Sidebar New Conversation & Active Row - Liquid Glass Pills */
        [data-testid="sidebar-split"] > div:first-child .bg-background,
        [data-testid="sidebar-split"] > div:first-child .bg-card {
          background: ${dark ? 'rgba(255,255,255,0.085)' : 'rgba(255,255,255,0.68)'} !important;
          border: 1px solid ${dark ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.84)'} !important;
          box-shadow: ${dark ? 'inset 0 1px 0 rgba(255,255,255,0.14)' : '0 2px 8px rgba(15,23,42,0.05), inset 0 1px 0 rgba(255,255,255,0.92)'} !important;
          backdrop-filter: blur(12px) saturate(160%) !important;
        }
        [data-testid="conversation-row-sidebar"][data-selected="true"],
        [data-testid="conversation-row-sidebar"][data-active="true"],
        [data-testid="conversation-row-sidebar"][aria-current="page"],
        [data-testid="conversation-row-sidebar"].bg-onyx-selected {
          background: ${dark ? 'rgba(99,102,241,0.22)' : 'rgba(255,255,255,0.72)'} !important;
          box-shadow: inset 0 1px 0 ${dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.9)'} !important;
        }
        /* Floating Liquid Glass Composer Dock */
        [data-testid="agent-input-box"] {
          background: transparent !important;
          backdrop-filter: none !important;
        }
        .surface-composer {
          background: transparent !important;
          border: 0 !important;
          box-shadow: none !important;
          padding: 0 !important;
          border-radius: 22px !important;
        }
        .surface-composer-card {
          background: ${composerBg} !important;
          backdrop-filter: blur(${blurPx}px) saturate(${satPct}%) brightness(${dark ? 1.04 : 1.05}) !important;
          border: 1px solid ${rim} !important;
          border-radius: 21px !important;
          box-shadow: ${shadow}, inset 0 1.5px 1px ${innerTop}, inset 0 -1px 2px ${innerBot} !important;
          transition: box-shadow .2s ease, border-color .2s ease !important;
        }
        .surface-composer-card:focus-within {
          border-color: ${dark ? 'rgba(129,140,248,0.52)' : 'rgba(99,102,241,0.45)'} !important;
          box-shadow: ${shadow}, 0 0 0 1px ${dark ? 'rgba(129,140,248,0.25)' : 'rgba(99,102,241,0.18)'}, inset 0 1.5px 1px ${innerTop} !important;
        }
        /* User Message Bubble - Liquid Glass Droplet */
        [data-testid="user-message-bubble"],
        .agy-user-bubble {
          background: ${bubbleBg} !important;
          backdrop-filter: blur(${Math.max(12, blurPx - 4)}px) saturate(${satPct}%) !important;
          border: 1px solid ${rim} !important;
          box-shadow: ${softShadow}, inset 0 1px 0 ${innerTop}, inset 0 -1px 1px ${innerBot} !important;
        }
        /* Cards: Artifacts, Changed Files, Live Task Checklists */
        .artifact-card,
        [data-testid="step-plan"],
        [data-testid="changed-files-card"] > div,
        [data-testid="changed-files-card-header"] {
          background: ${cardBg} !important;
          backdrop-filter: blur(${Math.max(12, blurPx - 6)}px) saturate(${satPct}%) !important;
          border-color: ${rim} !important;
          box-shadow: ${softShadow}, inset 0 1px 0 ${innerTop} !important;
        }
        /* Native Overlays: Model, Permissions, Add Context & Context/Usage Popovers */
        .agy-overlay.surface-glass {
          background: ${dark ? 'linear-gradient(155deg, rgba(20,27,46,0.88) 0%, rgba(12,17,32,0.82) 100%)' : 'linear-gradient(155deg, rgba(255,255,255,0.92) 0%, rgba(244,248,255,0.84) 100%)'} !important;
          backdrop-filter: blur(${blurPx}px) saturate(${satPct}%) !important;
          border: 1px solid ${rim} !important;
          --nux-radius-md: 16px;
          border-radius: 16px !important;
          box-shadow: ${shadow}, inset 0 1px 0 ${innerTop} !important;
        }
        .compact-tooltip {
          background: ${dark ? 'rgba(20, 27, 46, 0.92)' : 'rgba(255, 255, 255, 0.94)'} !important;
          backdrop-filter: blur(${Math.max(10, blurPx - 6)}px) saturate(${satPct}%) !important;
          border: 1px solid ${rim} !important;
          box-shadow: ${softShadow}, inset 0 1px 0 ${innerTop} !important;
        }
        .animate-overview-panel.bg-card {
          background: ${dark ? 'linear-gradient(155deg, rgba(20,27,46,0.88) 0%, rgba(12,17,32,0.82) 100%)' : 'linear-gradient(155deg, rgba(255,255,255,0.92) 0%, rgba(244,248,255,0.84) 100%)'} !important;
          backdrop-filter: blur(${blurPx}px) saturate(${satPct}%) !important;
          border-color: ${rim} !important;
          box-shadow: ${shadow}, inset 0 1px 0 ${innerTop} !important;
        }
        ${readingOn && hasWp ? `
        /* Soft Reading Glass Backdrop for AI Replies */
        ${replyCardSel} {
          background: ${readingBg} !important;
          backdrop-filter: blur(${Math.max(10, blurPx - 8)}px) saturate(145%) !important;
          border: 1px solid ${dark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.68)'} !important;
          border-radius: 16px !important;
          padding: 12px 16px !important;
          box-shadow: ${dark ? '0 8px 24px rgba(0,0,0,0.22)' : '0 6px 20px rgba(15,23,42,0.06)'}, inset 0 1px 0 ${dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.85)'} !important;
        }
        ` : ''}
        /* Crisp Code Blocks in Glass Mode */
        [data-testid="planner-response-text"] pre {
          background: ${dark ? 'rgba(9,13,24,0.78)' : 'rgba(248,250,255,0.82)'} !important;
          border: 1px solid ${dark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.08)'} !important;
          border-radius: 12px !important;
        }
      `);
    } else if (glassStyle === 'frosted') {
      // Matte satin frosted glass: noticeably calmer, flatter, higher opacity & softer blur than Liquid Glass
      const fBg = dark ? 'rgba(18, 24, 39, 0.84)' : 'rgba(255, 255, 255, 0.84)';
      const fSide = dark ? 'rgba(14, 19, 32, 0.88)' : 'rgba(248, 250, 252, 0.88)';
      const fBorder = dark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.11)';
      const fBlur = Math.max(8, Math.round(8 + strength * 6));
      cssParts.push(`
        .shrink-0.flex.bg-sidebar {
          position: relative !important;
          z-index: 90 !important;
          background: ${fSide} !important;
          backdrop-filter: blur(${fBlur}px) saturate(118%) !important;
          border-color: ${fBorder} !important;
          box-shadow: none !important;
        }
        [data-testid="title-menu-bar"] {
          background: transparent !important;
          backdrop-filter: none !important;
          border: 0 !important;
          box-shadow: none !important;
        }
        [data-testid="sidebar-split"] > div:first-child .bg-sidebar.h-full {
          background: ${fSide} !important;
          backdrop-filter: blur(${fBlur}px) saturate(118%) !important;
          border-color: ${fBorder} !important;
          box-shadow: none !important;
        }
        [data-testid="sidebar-split"] > div:first-child .bg-background,
        [data-testid="sidebar-split"] > div:first-child .bg-card {
          background: ${dark ? 'rgba(30, 38, 56, 0.84)' : 'rgba(255, 255, 255, 0.86)'} !important;
          border: 1px solid ${fBorder} !important;
          box-shadow: none !important;
          backdrop-filter: blur(8px) !important;
        }
        [data-testid="agent-input-box"] { background: transparent !important; backdrop-filter: none !important; }
        .surface-composer { background: transparent !important; border: 0 !important; box-shadow: none !important; padding: 0 !important; border-radius: 16px !important; }
        .surface-composer-card, [data-testid="user-message-bubble"], .agy-user-bubble,
        .artifact-card, [data-testid="step-plan"], [data-testid="changed-files-card"] > div, [data-testid="changed-files-card-header"] {
          background: ${fBg} !important;
          backdrop-filter: blur(${fBlur}px) saturate(118%) !important;
          border: 1px solid ${fBorder} !important;
          box-shadow: 0 4px 14px rgba(0, 0, 0, ${dark ? '0.26' : '0.06'}) !important;
        }
        .agy-overlay.surface-glass {
          background: ${dark ? 'rgba(18, 24, 39, 0.92)' : 'rgba(255, 255, 255, 0.92)'} !important;
          backdrop-filter: blur(${fBlur}px) saturate(125%) !important;
          border: 1px solid ${fBorder} !important;
          --nux-radius-md: 14px;
          border-radius: 14px !important;
          box-shadow: 0 12px 30px rgba(0, 0, 0, ${dark ? '0.42' : '0.12'}) !important;
        }
        .compact-tooltip {
          background: ${dark ? 'rgba(18, 24, 39, 0.94)' : 'rgba(255, 255, 255, 0.94)'} !important;
          backdrop-filter: blur(${fBlur}px) !important;
          border: 1px solid ${fBorder} !important;
          box-shadow: 0 6px 18px rgba(0, 0, 0, ${dark ? '0.32' : '0.10'}) !important;
        }
        .animate-overview-panel.bg-card {
          background: ${dark ? 'rgba(18, 24, 39, 0.92)' : 'rgba(255, 255, 255, 0.92)'} !important;
          backdrop-filter: blur(${fBlur}px) saturate(125%) !important;
          border-color: ${fBorder} !important;
          box-shadow: 0 12px 30px rgba(0, 0, 0, ${dark ? '0.42' : '0.12'}) !important;
        }
        ${readingOn && hasWp ? `
        ${replyCardSel} {
          background: ${dark ? 'rgba(16, 22, 36, 0.82)' : 'rgba(255, 255, 255, 0.84)'} !important;
          backdrop-filter: blur(${fBlur}px) !important;
          border: 1px solid ${fBorder} !important;
          border-radius: 14px !important;
          padding: 12px 15px !important;
          box-shadow: none !important;
        }
        ` : ''}
      `);
    } else if (glassStyle === 'solid') {
      // Pure solid opaque chrome: zero backdrop-filter, crisp opaque panels & cards
      const sSide = dark ? '#0f1422' : '#f8fafc';
      const sCard = dark ? '#161e31' : '#ffffff';
      const sBubble = dark ? '#1e2942' : '#f1f5f9';
      const sBorder = dark ? 'rgba(148, 163, 184, 0.2)' : 'rgba(15, 23, 42, 0.12)';
      cssParts.push(`
        .shrink-0.flex.bg-sidebar {
          position: relative !important;
          z-index: 90 !important;
          background: ${sSide} !important;
          backdrop-filter: none !important;
          border-color: ${sBorder} !important;
          box-shadow: none !important;
        }
        [data-testid="title-menu-bar"] {
          background: transparent !important;
          backdrop-filter: none !important;
          border: 0 !important;
          box-shadow: none !important;
        }
        [data-testid="sidebar-split"] > div:first-child .bg-sidebar.h-full {
          background: ${sSide} !important;
          backdrop-filter: none !important;
          border-color: ${sBorder} !important;
          box-shadow: none !important;
        }
        [data-testid="sidebar-split"] > div:first-child .bg-background,
        [data-testid="sidebar-split"] > div:first-child .bg-card {
          background: ${sCard} !important;
          border: 1px solid ${sBorder} !important;
          backdrop-filter: none !important;
          box-shadow: none !important;
        }
        [data-testid="agent-input-box"] { background: transparent !important; backdrop-filter: none !important; }
        .surface-composer { background: transparent !important; border: 0 !important; box-shadow: none !important; padding: 0 !important; border-radius: 16px !important; }
        .surface-composer-card, .artifact-card, [data-testid="step-plan"],
        [data-testid="changed-files-card"] > div, [data-testid="changed-files-card-header"] {
          background: ${sCard} !important;
          backdrop-filter: none !important;
          border: 1px solid ${sBorder} !important;
          box-shadow: 0 2px 10px rgba(0, 0, 0, ${dark ? '0.28' : '0.05'}) !important;
        }
        [data-testid="user-message-bubble"], .agy-user-bubble {
          background: ${sBubble} !important;
          backdrop-filter: none !important;
          border: 1px solid ${sBorder} !important;
          box-shadow: none !important;
        }
        .agy-overlay.surface-glass {
          background: ${sCard} !important;
          backdrop-filter: none !important;
          border: 1px solid ${sBorder} !important;
          --nux-radius-md: 14px;
          border-radius: 14px !important;
          box-shadow: 0 10px 24px rgba(0, 0, 0, ${dark ? '0.38' : '0.10'}) !important;
        }
        .compact-tooltip {
          background: ${sCard} !important;
          backdrop-filter: none !important;
          border: 1px solid ${sBorder} !important;
          box-shadow: 0 6px 16px rgba(0, 0, 0, ${dark ? '0.34' : '0.10'}) !important;
        }
        .animate-overview-panel.bg-card {
          background: ${sCard} !important;
          backdrop-filter: none !important;
          border-color: ${sBorder} !important;
          box-shadow: 0 10px 24px rgba(0, 0, 0, ${dark ? '0.38' : '0.10'}) !important;
        }
        ${readingOn && hasWp ? `
        ${replyCardSel} {
          background: ${sCard} !important;
          backdrop-filter: none !important;
          border: 1px solid ${sBorder} !important;
          border-radius: 14px !important;
          padding: 12px 16px !important;
          box-shadow: none !important;
        }
        ` : ''}
      `);
    }

    // 4. Card Overflow Containment (fixes wide Markdown tables & code blocks bleeding past Reading Glass / macOS sheet cards!),
    //    crisp step action highlights, topbar menu dropdowns, Monitor z-index layering, & popover tooltip suppression
    cssParts.push(`
      /* Remove Antigravity Onyx outer black frame/ring on composer wrapper */
      body[data-agy-theme] .surface-composer,
      body[data-agy-theme].dark .surface-composer,
      body[data-agy-theme] .agy-floating-composer-pill.surface-composer,
      body[data-agy-theme] .agy-floating-composer-expanded .surface-composer {
        background: transparent !important;
        border: 0 !important;
        box-shadow: none !important;
      }
      /* Strictly contain .md-table-host inside AI reply cards (prevents Antigravity's 100cqw table bleed from breaking out of cards) */
      ${replyCardSel} {
        max-width: 100% !important;
        min-width: 0 !important;
        box-sizing: border-box !important;
        overflow-x: clip !important;
      }
      .md-table-bleed :is([data-testid="planner-response-text"], [data-testid="agent-response"]) .md-table-host,
      .md-table-bleed :is([data-testid="planner-response-text"], [data-testid="agent-response"]) .md-table-host[data-width-mode],
      :is([data-testid="planner-response-text"], [data-testid="agent-response"]) .md-table-host {
        width: 100% !important;
        min-width: 0 !important;
        max-width: 100% !important;
        margin-inline: 0 !important;
        margin-inline-start: 0 !important;
        transform: none !important;
      }
      :is([data-testid="planner-response-text"], [data-testid="agent-response"]) .md-table-scroll {
        width: 100% !important;
        max-width: 100% !important;
        overflow-x: auto !important;
        box-sizing: border-box !important;
      }
      :is([data-testid="planner-response-text"], [data-testid="agent-response"]) .agy-md-table {
        background: ${dark ? 'rgba(15, 23, 42, 0.52)' : 'rgba(255, 255, 255, 0.88)'} !important;
        border-color: ${dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.13)'} !important;
      }
      :is([data-testid="planner-response-text"], [data-testid="agent-response"]) table.md-table-el thead th {
        background: ${dark ? 'rgba(30, 41, 59, 0.72)' : 'rgba(241, 245, 249, 0.92)'} !important;
        color: ${dark ? '#f1f5f9' : '#0f172a'} !important;
      }
      :is([data-testid="planner-response-text"], [data-testid="agent-response"]) :is(pre, img, svg, .katex-display, .md-math-display, blockquote) {
        max-width: 100% !important;
        box-sizing: border-box !important;
      }
      :is([data-testid="planner-response-text"], [data-testid="agent-response"]) pre {
        overflow-x: auto !important;
      }
      /* Crisp cyan/teal step & tool-group summary links (stands out clearly on both dark & light wallpapers) */
      [data-testid="tool-group-collapsible"],
      [data-testid="worked-for-collapsible"] {
        color: ${dark ? '#67e8f9' : '#0369a1'} !important;
        font-weight: 500 !important;
      }
      [data-testid="tool-group-collapsible"]:hover,
      [data-testid="worked-for-collapsible"]:hover {
        background: ${dark ? 'rgba(56, 189, 248, 0.13)' : 'rgba(2, 132, 199, 0.1)'} !important;
      }
      [data-testid="title-menu-bar"] .border-menu-border {
        background: ${dark ? 'rgba(18, 24, 38, 0.94)' : 'rgba(255, 255, 255, 0.96)'} !important;
        backdrop-filter: blur(18px) saturate(160%) !important;
        border-color: ${dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.12)'} !important;
        box-shadow: ${dark ? '0 14px 36px rgba(0, 0, 0, 0.5)' : '0 10px 28px rgba(15, 23, 42, 0.14)'} !important;
      }
      /* Unified lightweight tokens for native overlays (hover, pills, separators) — O(1) CSS, zero :has() */
      .agy-overlay.surface-glass {
        --secondary: ${dark ? 'rgba(96, 165, 250, 0.14)' : 'rgba(37, 99, 235, 0.09)'} !important;
        --color-secondary: ${dark ? 'rgba(96, 165, 250, 0.14)' : 'rgba(37, 99, 235, 0.09)'} !important;
        --muted: ${dark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.06)'} !important;
        --color-muted: ${dark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.06)'} !important;
        --border: ${dark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(15, 23, 42, 0.10)'} !important;
        --color-border: ${dark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(15, 23, 42, 0.10)'} !important;
      }
      /* Polish native Context Window & Usage popover internals (divider, progress bar, legend dots) */
      [data-testid="context-usage-panel"] {
        padding: 14px 16px !important;
        gap: 10px !important;
      }
      [data-testid="context-usage-panel"] + .border-t {
        border-color: ${dark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.10)'} !important;
        padding: 10px 6px !important;
      }
      [data-testid="context-usage-panel"] [role="img"] {
        height: 7px !important;
        background: ${dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)'} !important;
      }
      [data-testid="context-usage-panel"] [class*="bg-foreground/70"] {
        background: ${dark ? '#38bdf8' : '#0284c7'} !important;
      }
      [data-testid="context-usage-panel"] [class*="bg-foreground/40"] {
        background: ${dark ? '#818cf8' : '#6366f1'} !important;
      }
      [data-testid="context-usage-panel"] dl .bg-muted {
        background: ${dark ? 'rgba(148, 163, 184, 0.18)' : 'rgba(15, 23, 42, 0.10)'} !important;
        border-color: ${dark ? 'rgba(148, 163, 184, 0.38)' : 'rgba(15, 23, 42, 0.24)'} !important;
      }
      /* Theme-adapted scrollbars (zero JS, O(1) CSS, covers both floating overlay thumbs & native scrollbars) */
      [data-testid="overlay-scrollbar-thumb"] {
        background-color: ${dark ? 'rgba(148, 163, 184, 0.34)' : 'rgba(15, 23, 42, 0.22)'} !important;
      }
      [data-testid="overlay-scrollbar"][data-expanded="true"] [data-testid="overlay-scrollbar-thumb"],
      [data-testid="overlay-scrollbar"][data-hovered="true"] [data-testid="overlay-scrollbar-thumb"],
      [data-testid="overlay-scrollbar"][data-dragging="true"] [data-testid="overlay-scrollbar-thumb"] {
        background-color: ${dark ? 'rgba(96, 165, 250, 0.56)' : 'rgba(37, 99, 235, 0.44)'} !important;
      }
      [data-native-scrollbar],
      .md-table-scroll,
      :is([data-testid="planner-response-text"], [data-testid="agent-response"]) pre {
        scrollbar-color: ${dark ? 'rgba(148, 163, 184, 0.34) transparent' : 'rgba(15, 23, 42, 0.22) transparent'} !important;
      }
      [data-native-scrollbar]::-webkit-scrollbar-thumb,
      .md-table-scroll::-webkit-scrollbar-thumb,
      :is([data-testid="planner-response-text"], [data-testid="agent-response"]) pre::-webkit-scrollbar-thumb {
        background-color: ${dark ? 'rgba(148, 163, 184, 0.34)' : 'rgba(15, 23, 42, 0.22)'} !important;
      }
      [data-native-scrollbar]::-webkit-scrollbar-thumb:hover,
      .md-table-scroll::-webkit-scrollbar-thumb:hover,
      :is([data-testid="planner-response-text"], [data-testid="agent-response"]) pre::-webkit-scrollbar-thumb:hover {
        background-color: ${dark ? 'rgba(96, 165, 250, 0.56)' : 'rgba(37, 99, 235, 0.44)'} !important;
      }
      html[data-agy-monitor-open="1"] .agy-sheet {
        z-index: 60 !important;
      }
      html[data-agy-beautify-popover-open="1"] [role="tooltip"],
      html[data-agy-beautify-popover-open="1"] .react-tooltip {
        opacity: 0 !important;
        pointer-events: none !important;
      }
    `);

    // 5. Signature Atmosphere Skins (Style #41 Cyberpunk, Style #42 Organic Biophilic, Style #52 Pixel Art)
    if (themeSkin === 'cyberpunk') {
      cssParts.push(`
        :root, html, body {
          color-scheme: dark !important;
          --background: #06070d !important;
          --foreground: #eef6ff !important;
          --primary: #00f5ff !important;
          --primary-foreground: #05060c !important;
          --link: #38f9ff !important;
          --error: #ff3366 !important;
          --warning: #facc15 !important;
          --success: #4ade80 !important;
          --secondary: rgba(0, 245, 255, 0.09) !important;
          --secondary-foreground: #e0d4ff !important;
          --muted: rgba(217, 70, 239, 0.08) !important;
          --muted-foreground: #95add0 !important;
          --placeholder: #7a8fb4 !important;
          --sidebar: #080915 !important;
          --sidebar-secondary: rgba(0, 245, 255, 0.14) !important;
          --sidebar-muted: rgba(217, 70, 239, 0.08) !important;
          --content: ${hasWp ? 'transparent' : '#06070d'} !important;
          --card: rgba(10, 12, 24, 0.88) !important;
          --card-border: rgba(0, 245, 255, 0.28) !important;
          --card-edge: rgba(232, 121, 249, 0.24) !important;
          --border: rgba(0, 245, 255, 0.22) !important;
          --shell: ${hasWp ? 'transparent' : '#05060c'} !important;
          --shell-canvas: ${hasWp ? 'transparent' : '#05060c'} !important;
          --glass: rgba(9, 11, 23, 0.84) !important;
          --glass-border: rgba(0, 245, 255, 0.30) !important;
          --glass-highlight: rgba(232, 121, 249, 0.35) !important;
          --onyx-selected: rgba(217, 70, 239, 0.24) !important;
          --home-glow: rgba(217, 70, 239, 0.18) !important;
          --code-foreground: #dffef5 !important;
          --syntax-comment: #6e86a8 !important;
          --syntax-property: #f472b6 !important;
          --syntax-string: #4ade80 !important;
          --syntax-keyword: #00f5ff !important;
          --syntax-function: #e879f9 !important;
          --syntax-variable: #facc15 !important;
        }
        .shrink-0.flex.bg-sidebar {
          background: linear-gradient(180deg, rgba(8, 8, 18, 0.86), rgba(6, 9, 20, 0.78)) !important;
          border-bottom: 1px solid rgba(0, 245, 255, 0.34) !important;
          box-shadow: 0 1px 18px rgba(0, 245, 255, 0.12), inset 0 -1px 0 rgba(217, 70, 239, 0.24) !important;
        }
        [data-testid="sidebar-split"] > div:first-child .bg-sidebar.h-full {
          background: linear-gradient(180deg, rgba(9, 10, 22, 0.82) 0%, rgba(6, 8, 18, 0.76) 100%) !important;
          border-right: 1px solid rgba(0, 245, 255, 0.26) !important;
          box-shadow: inset -1px 0 0 rgba(232, 121, 249, 0.14) !important;
        }
        [data-testid="sidebar-split"] > div:first-child .bg-background,
        [data-testid="sidebar-split"] > div:first-child .bg-card {
          background: rgba(12, 16, 32, 0.78) !important;
          border: 1px solid rgba(0, 245, 255, 0.34) !important;
          border-radius: 6px !important;
          box-shadow: 0 0 12px rgba(0, 245, 255, 0.12), inset 0 1px 0 rgba(0, 245, 255, 0.25) !important;
        }
        [data-testid="conversation-row-sidebar"][data-selected="true"],
        [data-testid="conversation-row-sidebar"][data-active="true"],
        [data-testid="conversation-row-sidebar"][aria-current="page"],
        [data-testid="conversation-row-sidebar"].bg-onyx-selected,
        [data-testid="conversation-row-sidebar"].bg-sidebar-secondary {
          background: linear-gradient(90deg, rgba(217, 70, 239, 0.28), rgba(0, 245, 255, 0.16)) !important;
          border-left: 2.5px solid #e879f9 !important;
          border-radius: 4px !important;
          box-shadow: inset 0 0 0 1px rgba(0, 245, 255, 0.24) !important;
        }
        .surface-composer { border-radius: 8px !important; }
        .surface-composer-card {
          background: linear-gradient(145deg, rgba(12, 13, 28, 0.86) 0%, rgba(7, 10, 22, 0.80) 100%) !important;
          border: 1px solid rgba(0, 245, 255, 0.44) !important;
          border-radius: 8px !important;
          box-shadow: 0 14px 36px rgba(0, 0, 0, 0.56), 0 0 18px rgba(0, 245, 255, 0.14), inset 0 1.5px 0 rgba(232, 121, 249, 0.42) !important;
        }
        .surface-composer-card:focus-within {
          border-color: rgba(232, 121, 249, 0.78) !important;
          box-shadow: 0 14px 40px rgba(0, 0, 0, 0.62), 0 0 22px rgba(217, 70, 239, 0.28), 0 0 10px rgba(0, 245, 255, 0.24) !important;
        }
        [data-testid="user-message-bubble"],
        .agy-user-bubble {
          background: linear-gradient(135deg, rgba(66, 14, 82, 0.76) 0%, rgba(16, 20, 44, 0.84) 100%) !important;
          border: 1px solid rgba(232, 121, 249, 0.48) !important;
          border-radius: 8px !important;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.42), 0 0 14px rgba(217, 70, 239, 0.16), inset 0 1px 0 rgba(244, 114, 182, 0.34) !important;
        }
        .artifact-card,
        [data-testid="step-plan"],
        [data-testid="changed-files-card"] > div,
        [data-testid="changed-files-card-header"] {
          background: linear-gradient(155deg, rgba(12, 16, 30, 0.84), rgba(7, 10, 22, 0.78)) !important;
          border: 1px solid rgba(0, 245, 255, 0.32) !important;
          border-radius: 7px !important;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(0, 245, 255, 0.22) !important;
        }
        ${readingOn ? `
        ${replyCardSel} {
          background: linear-gradient(160deg, rgba(10, 12, 24, 0.78) 0%, rgba(7, 9, 20, 0.72) 100%) !important;
          border: 1px solid rgba(0, 245, 255, 0.24) !important;
          border-radius: 8px !important;
          padding: 12px 16px !important;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.38), inset 0 1px 0 rgba(0, 245, 255, 0.18) !important;
        }
        ` : ''}
        [data-testid="planner-response-text"] pre {
          background: rgba(5, 9, 16, 0.92) !important;
          border: 1px solid rgba(34, 197, 94, 0.38) !important;
          border-radius: 6px !important;
          box-shadow: inset 0 1px 0 rgba(74, 222, 128, 0.16) !important;
        }
        [data-testid="planner-response-text"] .agy-md-table {
          background: rgba(8, 12, 24, 0.82) !important;
          border-color: rgba(0, 245, 255, 0.26) !important;
        }
        [data-testid="planner-response-text"] table.md-table-el thead th {
          background: rgba(20, 14, 42, 0.90) !important;
          color: #67e8f9 !important;
        }
        [data-testid="tool-group-collapsible"],
        [data-testid="worked-for-collapsible"] {
          color: #00f5ff !important;
          text-shadow: 0 0 8px rgba(0, 245, 255, 0.28) !important;
        }
        [data-testid="title-menu-bar"] .border-menu-border,
        [role="menu"],
        [role="dialog"]:not(.agy-office-preview-host),
        .agy-overlay.surface-glass,
        .compact-tooltip,
        .animate-overview-panel.bg-card {
          background: rgba(9, 11, 22, 0.96) !important;
          border-color: rgba(0, 245, 255, 0.36) !important;
          border-radius: 8px !important;
          box-shadow: 0 14px 38px rgba(0, 0, 0, 0.65), 0 0 16px rgba(0, 245, 255, 0.15) !important;
        }
        [data-testid="overlay-scrollbar-thumb"],
        [data-native-scrollbar]::-webkit-scrollbar-thumb {
          background-color: rgba(0, 245, 255, 0.34) !important;
        }
        [data-testid="overlay-scrollbar"][data-expanded="true"] [data-testid="overlay-scrollbar-thumb"],
        [data-testid="overlay-scrollbar"][data-hovered="true"] [data-testid="overlay-scrollbar-thumb"],
        [data-testid="overlay-scrollbar"][data-dragging="true"] [data-testid="overlay-scrollbar-thumb"],
        [data-native-scrollbar]::-webkit-scrollbar-thumb:hover {
          background-color: rgba(232, 121, 249, 0.62) !important;
        }
      `);
    } else if (themeSkin === 'organic-biophilic') {
      cssParts.push(`
        :root, html, body {
          color-scheme: light !important;
          --background: #f5f1e8 !important;
          --foreground: #2c3623 !important;
          --primary: #5d6b4d !important;
          --primary-foreground: #faf8f2 !important;
          --link: #3e5a2e !important;
          --error: #b54534 !important;
          --warning: #a66c1f !important;
          --success: #3e6b3a !important;
          --secondary: rgba(93, 107, 77, 0.10) !important;
          --secondary-foreground: #465339 !important;
          --muted: rgba(200, 184, 158, 0.24) !important;
          --muted-foreground: #5d6b4d !important;
          --placeholder: #8a9a7b !important;
          --sidebar: #efe8da !important;
          --sidebar-secondary: rgba(93, 107, 77, 0.14) !important;
          --sidebar-muted: rgba(200, 184, 158, 0.24) !important;
          --content: ${hasWp ? 'transparent' : '#f5f1e8'} !important;
          --card: rgba(252, 249, 242, 0.90) !important;
          --card-border: #d8ceba !important;
          --card-edge: #e0d8c8 !important;
          --border: #ded5c3 !important;
          --shell: ${hasWp ? 'transparent' : '#f5f1e8'} !important;
          --shell-canvas: ${hasWp ? 'transparent' : '#f5f1e8'} !important;
          --glass: rgba(252, 249, 242, 0.86) !important;
          --glass-border: rgba(93, 107, 77, 0.16) !important;
          --glass-highlight: rgba(255, 255, 255, 0.92) !important;
          --onyx-frame: rgba(232, 224, 208, 0.88) !important;
          --onyx-well: rgba(93, 107, 77, 0.08) !important;
          --onyx-raised: rgba(253, 251, 246, 0.94) !important;
          --onyx-selected: rgba(212, 228, 193, 0.85) !important;
          --home-glow: rgba(143, 188, 143, 0.18) !important;
          --code-foreground: #2c3623 !important;
          --syntax-comment: #7c8a6d !important;
          --syntax-punctuation: #5d6b4d !important;
          --syntax-property: #9a4f2d !important;
          --syntax-string: #2f6c3b !important;
          --syntax-keyword: #3e5a2e !important;
          --syntax-function: #5d4b7a !important;
          --syntax-variable: #9c6621 !important;
        }
        .shrink-0.flex.bg-sidebar {
          background: rgba(245, 241, 232, 0.84) !important;
          border-bottom: 1px solid #dfd6c4 !important;
          box-shadow: none !important;
        }
        [data-testid="sidebar-split"] > div:first-child .bg-sidebar.h-full {
          background: linear-gradient(180deg, rgba(243, 238, 227, 0.84) 0%, rgba(237, 230, 216, 0.78) 100%) !important;
          border-right: 1px solid #ddd3bf !important;
        }
        [data-testid="sidebar-split"] > div:first-child .bg-background,
        [data-testid="sidebar-split"] > div:first-child .bg-card {
          background: rgba(253, 251, 246, 0.84) !important;
          border: 1px solid #dad0bc !important;
          border-radius: 16px !important;
          box-shadow: 0 3px 10px rgba(62, 74, 50, 0.06) !important;
        }
        [data-testid="conversation-row-sidebar"][data-selected="true"],
        [data-testid="conversation-row-sidebar"][data-active="true"],
        [data-testid="conversation-row-sidebar"][aria-current="page"],
        [data-testid="conversation-row-sidebar"].bg-onyx-selected,
        [data-testid="conversation-row-sidebar"].bg-sidebar-secondary {
          background: rgba(212, 228, 193, 0.86) !important;
          color: #2c3623 !important;
          border-radius: 14px !important;
          box-shadow: inset 0 0 0 1px rgba(93, 107, 77, 0.24) !important;
        }
        .surface-composer { border-radius: 26px !important; }
        .surface-composer-card {
          background: rgba(253, 251, 246, 0.90) !important;
          border: 1.5px solid rgba(143, 188, 143, 0.50) !important;
          border-radius: 26px !important;
          box-shadow: 0 12px 32px rgba(62, 74, 50, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.9) !important;
        }
        .surface-composer-card:focus-within {
          border-color: #5d6b4d !important;
          box-shadow: 0 12px 34px rgba(62, 74, 50, 0.14), 0 0 0 2px rgba(143, 188, 143, 0.34) !important;
        }
        [data-testid="user-message-bubble"],
        .agy-user-bubble {
          background: linear-gradient(135deg, rgba(212, 228, 193, 0.80) 0%, rgba(232, 224, 208, 0.76) 100%) !important;
          border: 1px solid rgba(93, 107, 77, 0.26) !important;
          border-radius: 22px !important;
          color: #2c3623 !important;
          box-shadow: 0 6px 18px rgba(62, 74, 50, 0.08) !important;
        }
        .artifact-card,
        [data-testid="step-plan"],
        [data-testid="changed-files-card"] > div,
        [data-testid="changed-files-card-header"] {
          background: rgba(252, 249, 242, 0.88) !important;
          border: 1px solid #d8ceba !important;
          border-radius: 20px !important;
          box-shadow: 0 6px 18px rgba(62, 74, 50, 0.07) !important;
        }
        ${readingOn ? `
        ${replyCardSel} {
          background: rgba(253, 251, 246, 0.86) !important;
          border: 1px solid rgba(200, 184, 158, 0.56) !important;
          border-radius: 22px !important;
          padding: 14px 18px !important;
          box-shadow: 0 8px 22px rgba(62, 74, 50, 0.07) !important;
        }
        ` : ''}
        [data-testid="planner-response-text"] :is(h1, h2) {
          color: #3e4a32 !important;
        }
        [data-testid="planner-response-text"] pre {
          background: #efe9dc !important;
          border: 1px solid #d7cbb7 !important;
          border-radius: 16px !important;
        }
        [data-testid="planner-response-text"] .agy-md-table {
          background: rgba(252, 249, 242, 0.92) !important;
          border-color: #d8ceba !important;
        }
        [data-testid="planner-response-text"] table.md-table-el thead th {
          background: #ebe3d2 !important;
          color: #3e4a32 !important;
        }
        [data-testid="tool-group-collapsible"],
        [data-testid="worked-for-collapsible"] {
          color: #466036 !important;
        }
        [data-testid="title-menu-bar"] .border-menu-border,
        [role="menu"],
        [role="dialog"]:not(.agy-office-preview-host),
        .agy-overlay.surface-glass,
        .compact-tooltip,
        .animate-overview-panel.bg-card {
          background: rgba(252, 249, 242, 0.97) !important;
          border-color: #d8ceba !important;
          border-radius: 18px !important;
          color: #2c3623 !important;
        }
        [data-testid="overlay-scrollbar-thumb"],
        [data-native-scrollbar]::-webkit-scrollbar-thumb {
          background-color: rgba(93, 107, 77, 0.34) !important;
        }
        [data-testid="overlay-scrollbar"][data-expanded="true"] [data-testid="overlay-scrollbar-thumb"],
        [data-testid="overlay-scrollbar"][data-hovered="true"] [data-testid="overlay-scrollbar-thumb"],
        [data-testid="overlay-scrollbar"][data-dragging="true"] [data-testid="overlay-scrollbar-thumb"],
        [data-native-scrollbar]::-webkit-scrollbar-thumb:hover {
          background-color: rgba(93, 107, 77, 0.58) !important;
        }
      `);
    } else if (themeSkin === 'pixel-art') {
      cssParts.push(`
        :root, html, body {
          color-scheme: dark !important;
          --background: #0f380f !important;
          --foreground: #bfe245 !important;
          --primary: #9bbc0f !important;
          --primary-foreground: #0f380f !important;
          --link: #d9fa61 !important;
          --error: #f87171 !important;
          --warning: #e9e457 !important;
          --success: #9bbc0f !important;
          --secondary: rgba(139, 172, 15, 0.18) !important;
          --secondary-foreground: #a8ce26 !important;
          --muted: rgba(48, 98, 48, 0.56) !important;
          --muted-foreground: #8bac0f !important;
          --placeholder: #709418 !important;
          --sidebar: #184418 !important;
          --sidebar-secondary: #8bac0f !important;
          --sidebar-muted: rgba(48, 98, 48, 0.5) !important;
          --content: ${hasWp ? 'transparent' : '#0f380f'} !important;
          --card: rgba(26, 70, 26, 0.94) !important;
          --card-border: #8bac0f !important;
          --card-edge: #8bac0f !important;
          --border: #638a24 !important;
          --shell: ${hasWp ? 'transparent' : '#0f380f'} !important;
          --shell-canvas: ${hasWp ? 'transparent' : '#0f380f'} !important;
          --glass: rgba(24, 66, 24, 0.94) !important;
          --glass-border: #8bac0f !important;
          --glass-highlight: #9bbc0f !important;
          --onyx-frame: #204f20 !important;
          --onyx-well: #123b12 !important;
          --onyx-raised: #245724 !important;
          --onyx-selected: #8bac0f !important;
          --home-glow: rgba(155, 188, 15, 0.16) !important;
          --code-foreground: #d3f25c !important;
          --syntax-comment: #6f9628 !important;
          --syntax-punctuation: #8bac0f !important;
          --syntax-property: #e9ee6c !important;
          --syntax-string: #a7e85d !important;
          --syntax-keyword: #d8fb62 !important;
          --syntax-function: #9bbc0f !important;
          --syntax-variable: #f2f487 !important;
        }
        .shrink-0.flex.bg-sidebar {
          background: #235423 !important;
          backdrop-filter: none !important;
          border-bottom: 3px solid #081e08 !important;
          box-shadow: inset 0 -2px 0 #8bac0f !important;
        }
        [data-testid="sidebar-split"] > div:first-child .bg-sidebar.h-full {
          background: rgba(22, 62, 22, 0.93) !important;
          backdrop-filter: none !important;
          border-right: 3px solid #8bac0f !important;
        }
        [data-testid="sidebar-split"] > div:first-child .bg-background,
        [data-testid="sidebar-split"] > div:first-child .bg-card {
          background: #143d14 !important;
          border: 2px solid #8bac0f !important;
          border-radius: 0px !important;
          box-shadow: 3px 3px 0 #071d07 !important;
        }
        [data-testid="conversation-row-sidebar"],
        [data-testid="conversation-row-sidebar"] * {
          border-radius: 0px !important;
        }
        [data-testid="conversation-row-sidebar"][data-selected="true"],
        [data-testid="conversation-row-sidebar"][data-active="true"],
        [data-testid="conversation-row-sidebar"][aria-current="page"],
        [data-testid="conversation-row-sidebar"].bg-onyx-selected,
        [data-testid="conversation-row-sidebar"].bg-sidebar-secondary {
          background: #8bac0f !important;
          color: #0f380f !important;
          font-weight: 700 !important;
          box-shadow: 3px 3px 0 #071d07 !important;
        }
        [data-testid="conversation-row-sidebar"][data-selected="true"] *,
        [data-testid="conversation-row-sidebar"][data-active="true"] *,
        [data-testid="conversation-row-sidebar"][aria-current="page"] * {
          color: #0f380f !important;
        }
        .surface-composer { border-radius: 0px !important; }
        .surface-composer-card {
          background: #164016 !important;
          backdrop-filter: none !important;
          border: 3px solid #9bbc0f !important;
          border-radius: 0px !important;
          box-shadow: 5px 5px 0 #071d07 !important;
        }
        .surface-composer-card:focus-within {
          border-color: #d6f75e !important;
          box-shadow: 5px 5px 0 #071d07, 0 0 0 2px #306230 !important;
        }
        [data-testid="user-message-bubble"],
        .agy-user-bubble {
          background: #306230 !important;
          backdrop-filter: none !important;
          border: 2px solid #9bbc0f !important;
          border-radius: 0px !important;
          color: #d8f864 !important;
          box-shadow: 4px 4px 0 #071d07 !important;
        }
        .artifact-card,
        [data-testid="step-plan"],
        [data-testid="changed-files-card"] > div,
        [data-testid="changed-files-card-header"] {
          background: #1e4d1e !important;
          backdrop-filter: none !important;
          border: 2px solid #8bac0f !important;
          border-radius: 0px !important;
          box-shadow: 4px 4px 0 #071d07 !important;
        }
        ${readingOn ? `
        ${replyCardSel} {
          background: rgba(17, 56, 17, 0.92) !important;
          backdrop-filter: none !important;
          border: 2px solid #8bac0f !important;
          border-radius: 0px !important;
          padding: 12px 16px !important;
          box-shadow: 4px 4px 0 #071d07 !important;
        }
        ` : ''}
        [data-testid="planner-response-text"] :is(h1, h2, h3) {
          color: #d6f75e !important;
          letter-spacing: 0.03em !important;
        }
        [data-testid="planner-response-text"] pre {
          background: #0b2b0b !important;
          border: 2px solid #638a24 !important;
          border-radius: 0px !important;
          box-shadow: inset 2px 2px 0 #061806 !important;
        }
        [data-testid="planner-response-text"] .agy-md-table {
          background: #143d14 !important;
          border-color: #8bac0f !important;
          border-radius: 0px !important;
        }
        [data-testid="planner-response-text"] table.md-table-el thead th {
          background: #306230 !important;
          color: #d8f864 !important;
        }
        [data-testid="tool-group-collapsible"],
        [data-testid="worked-for-collapsible"] {
          color: #d4f758 !important;
        }
        [data-testid="title-menu-bar"] .border-menu-border,
        [role="menu"],
        [role="dialog"]:not(.agy-office-preview-host),
        .agy-overlay.surface-glass,
        .compact-tooltip,
        .animate-overview-panel.bg-card {
          background: #184418 !important;
          backdrop-filter: none !important;
          border: 2px solid #9bbc0f !important;
          border-radius: 0px !important;
          box-shadow: 5px 5px 0 #071d07 !important;
        }
        [data-testid="overlay-scrollbar-thumb"],
        [data-native-scrollbar]::-webkit-scrollbar-thumb {
          background-color: #8bac0f !important;
          border-radius: 0px !important;
        }
        [data-testid="overlay-scrollbar"][data-expanded="true"] [data-testid="overlay-scrollbar-thumb"],
        [data-testid="overlay-scrollbar"][data-hovered="true"] [data-testid="overlay-scrollbar-thumb"],
        [data-testid="overlay-scrollbar"][data-dragging="true"] [data-testid="overlay-scrollbar-thumb"],
        [data-native-scrollbar]::-webkit-scrollbar-thumb:hover {
          background-color: #d6f75e !important;
        }
      `);
    }

    // 6. Theme-Matched Typography (Zero app.asar patch, KaTeX & icon-font safe)
    if (activeFont.active) {
      cssParts.push(`
        :root, html, body {
          --font-sans: ${activeFont.body} !important;
          --default-font-family: ${activeFont.body} !important;
          --sdk-font-family: ${activeFont.body} !important;
          --font-mono: ${activeFont.mono} !important;
          --default-mono-font-family: ${activeFont.mono} !important;
          --sdk-font-family-mono: ${activeFont.mono} !important;
          font-family: ${activeFont.body} !important;
        }
        body, button, input, textarea, select, [contenteditable="true"],
        [data-testid="conversation-view"], [data-testid="planner-response-text"],
        [data-testid="user-message-bubble"], .agy-user-bubble,
        [data-testid="sidebar-split"], [data-testid="title-menu-bar"],
        [role="menu"], [role="dialog"]:not(.agy-office-preview-host) {
          font-family: ${activeFont.body} !important;
        }
        [data-testid="planner-response-text"] :is(h1, h2, h3),
        .home-greeting-title,
        [data-testid="planner-response-text"] table.md-table-el thead th {
          font-family: ${activeFont.display} !important;
        }
        code, pre, pre code, kbd, samp, .font-mono,
        [data-testid="planner-response-text"] code,
        [data-testid="planner-response-text"] pre {
          font-family: ${activeFont.mono} !important;
        }
        /* Keep KaTeX math & icon fonts intact */
        .katex, .katex * { font-family: KaTeX_Main, "Times New Roman", serif; }
        .codicon { font-family: codicon !important; }
        .material-symbols-outlined { font-family: "Material Symbols Outlined" !important; }
        ${activeFont.extraCss || ''}
      `);
    }

    wpStyle.textContent = cssParts.join('\n');
  };

  // ---------------- Module 4: Capture-Phase Right-Click Reveal File ----------------
  const isLocalRef = val => {
    if (typeof val !== 'string') return false;
    const v = val.trim();
    if (!v || /^(?:https?|mailto|javascript|data|blob|sidecar|customization|plugin|conversation):/i.test(v)) return false;
    return /^file:\//i.test(v)
      || /^[A-Za-z]:[\\/]/.test(v)
      || /^\\\\[^\\/]+\\[^\\/]+/.test(v)
      || /^~[\\/]\S/.test(v)
      || /^\/(?:Users|home|tmp|var|opt|etc|mnt|media|srv|run|data|workspace|nix|snap|root|usr|Applications)\/\S/.test(v);
  };

  const normalizePreviewPath = raw => {
    let v = String(raw || '').trim();
    if (/^file:\//i.test(v)) {
      v = v.replace(/[#?].*$/, '').replace(/^file:\/\/(?:localhost)?/i, '').replace(/^file:/i, '');
      try { v = decodeURIComponent(v); } catch {}
      if (/^\/[A-Za-z]:/.test(v)) v = v.slice(1);
      if (/^[A-Za-z]:/.test(v)) v = v.replace(/\//g, '\\').replace(/^[a-z]:/, c => c.toUpperCase());
    }
    return v;
  };

  const displayParts = raw => {
    const clean = normalizePreviewPath(raw).replace(/#L?\d+(?:-L?\d+)?$/i, '').replace(/:(\d+)(?::(\d+))?$/, (m, _l, _c, offset, str) => {
      return offset <= 2 && /^[A-Za-z]:/.test(str) ? m : '';
    });
    const parts = clean.split(/[\\/]+/).filter(Boolean);
    const name = parts[parts.length - 1] || clean;
    const isWin = /^[A-Za-z]:/.test(clean) || /^\\\\/.test(clean);
    const sep = isWin ? '\\' : '/';
    const idx = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\'));
    const dir = idx > 0 ? clean.slice(0, idx) : clean;
    return { clean, name, dir: dir || sep };
  };

  const findPathInFiber = startEl => {
    const fk = Object.keys(startEl).find(k => k.startsWith('__reactFiber$'));
    if (!fk) return '';
    const propKeys = ['fileUri', 'uri', 'filePath', 'path', 'absolutePath', 'targetUri', 'artifactUri', 'href'];
    const stopIds = new Set([
      'conversation-view', 'planner-response-text', 'agent-response', 'turn-cards-container',
      'tool-group-collapsible', 'worked-for-collapsible', 'user-message', 'agent-input-box', 'aux-pane-split', 'overview-panel',
    ]);
    for (let fiber = startEl[fk], depth = 0; fiber && depth < 16; fiber = fiber.return, depth++) {
      const p = fiber.memoizedProps;
      if (!p || typeof p !== 'object') continue;
      if (stopIds.has(p['data-testid'])) break;
      for (const k of propKeys) if (isLocalRef(p[k])) return p[k].trim();
      for (const nk of ['entry', 'item', 'file', 'node']) {
        const nested = p[nk];
        if (nested && typeof nested === 'object') {
          for (const k of propKeys) if (isLocalRef(nested[k])) return nested[k].trim();
        }
      }
      if (startEl.closest?.('[data-testid="tool-group-collapsible"], [data-testid="worked-for-collapsible"]')) {
        const argsJson = p.step?.metadata?.toolCall?.argumentsJson;
        if (typeof argsJson === 'string' && argsJson.length < 4000) {
          try {
            const parsed = JSON.parse(argsJson);
            for (const ak of ['TargetFile', 'AbsolutePath', 'Path', 'FilePath', 'DirectoryPath', 'SearchPath']) {
              if (isLocalRef(parsed?.[ak])) return parsed[ak].trim();
            }
          } catch {}
        }
      }
    }
    return '';
  };

  const resolveFileFromTarget = rawTarget => {
    const target = rawTarget instanceof Element ? rawTarget : rawTarget?.parentElement;
    if (!(target instanceof Element)) return '';
    if (target.closest('#agy-beautify-menu-host, #agy-beautify-model-host, #agy-beautify-studio-host, #agy-beautify-dsh-host, #agy-beautify-dsh-drawer-host, #agy-beautify-monitor-overlay, #agy-beautify-monitor-nav, #agy-beautify-sidebar-dock, .agy-thought-stream-host')) return '';
    const inInputBox = target.closest('[data-testid="agent-input-box"]');
    if (inInputBox && !target.closest('[data-uri]')) return '';

    let el = target;
    for (let depth = 0; el && depth < 14; el = el.parentElement, depth++) {
      const tid = el.getAttribute?.('data-testid');
      if (tid === 'planner-response-text' || tid === 'conversation-view' || tid === 'user-message-content') break;
      const dataUri = el.getAttribute?.('data-uri');
      if (isLocalRef(dataUri)) return dataUri.trim();
      if (el.tagName === 'A') {
        const href = el.getAttribute('href');
        if (isLocalRef(href)) return href.trim();
      }
      for (const attr of ['data-path', 'data-file', 'data-filepath']) {
        const av = el.getAttribute?.(attr);
        if (isLocalRef(av)) return av.trim();
      }
      const title = el.getAttribute?.('title');
      if (isLocalRef(title)) return title.trim();
      const fiberRef = findPathInFiber(el);
      if (fiberRef) return fiberRef;
    }

    if (settings.revealDetectCodePaths !== false) {
      const codeEl = target.closest('code');
      if (codeEl && !codeEl.closest('pre')) {
        const sel = window.getSelection?.()?.toString?.()?.trim() || '';
        const text = codeEl.textContent?.trim() || '';
        if ((!sel || sel === text) && text.length <= 500 && !/[\r\n]/.test(text) && isLocalRef(text)) return text;
      }
      const sel = window.getSelection?.()?.toString?.()?.trim() || '';
      if (sel && sel.length <= 500 && !/[\r\n]/.test(sel) && isLocalRef(sel)) return sel;
    }
    return '';
  };

  const copyText = async text => {
    try { await navigator.clipboard.writeText(text); return true; } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch { return false; }
    }
  };

  let menuHost = null;
  const closeRevealMenu = () => {
    if (menuHost) { menuHost.remove(); menuHost = null; }
    document.removeEventListener('mousedown', onRevealDocDown, true);
    document.removeEventListener('keydown', onRevealDocKey, true);
    window.removeEventListener('blur', closeRevealMenu);
    window.removeEventListener('resize', closeRevealMenu);
  };
  const onRevealDocDown = ev => {
    if (menuHost && (ev.target === menuHost || menuHost.contains(ev.target))) return;
    closeRevealMenu();
  };
  const onRevealDocKey = ev => { if (ev.key === 'Escape') closeRevealMenu(); };

  const executeRevealAction = async (id, raw, selectedText = '') => {
    const info = displayParts(raw);
    if (id === 'copy-selection' && selectedText) {
      await copyText(selectedText);
      return;
    }
    if (id === 'copy-path') {
      await copyText(info.clean);
      return;
    }
    if (id === 'copy-dir') {
      await copyText(info.dir);
      return;
    }
    if (id === 'reveal' || id === 'open' || id === 'terminal') invokeSidecar({ action: id, raw });
  };

  const showFallbackMenu = (x, y, items, raw, selectedText = '') => {
    closeRevealMenu();
    menuHost = document.createElement('div');
    menuHost.id = 'agy-beautify-menu-host';
    menuHost.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;';
    const shadow = menuHost.attachShadow({ mode: 'open' });
    const dark = isDarkTheme();
    const menu = document.createElement('div');
    menu.style.cssText = [
      'position:fixed', `left:${Math.max(8, x)}px`, `top:${Math.max(8, y)}px`,
      'min-width:215px', 'max-width:320px', 'padding:5px', 'border-radius:13px',
      'pointer-events:auto', 'font-family:system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif',
      'font-size:12.5px', 'user-select:none',
      'box-shadow:' + (dark ? '0 16px 40px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.18)' : '0 14px 36px rgba(15,23,42,0.18), inset 0 1px 0 rgba(255,255,255,0.92)'),
      'border:1px solid ' + (dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.82)'),
      'background:' + (dark ? 'rgba(22,27,44,0.88)' : 'rgba(255,255,255,0.88)'),
      'color:' + (dark ? '#f8fafc' : '#0f172a'), 'backdrop-filter:blur(22px) saturate(185%)',
    ].join(';');
    for (const item of items) {
      if (item.type === 'separator') {
        const sep = document.createElement('div');
        sep.style.cssText = 'height:1px;margin:4px 6px;background:' + (dark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.08)');
        menu.appendChild(sep);
        continue;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = item.label;
      btn.disabled = !!item.disabled;
      btn.style.cssText = [
        'display:block', 'width:100%', 'text-align:left', 'border:0', 'background:transparent',
        'border-radius:7px', 'padding:6px 10px', 'font-size:12.5px', 'line-height:1.35',
        'white-space:nowrap', 'overflow:hidden', 'text-overflow:ellipsis',
        item.disabled ? ('color:' + (dark ? '#94a3b8' : '#64748b') + ';font-size:11.5px;cursor:default;') : 'color:inherit;cursor:pointer;',
      ].join(';');
      if (!item.disabled) {
        btn.onmouseenter = () => { btn.style.background = dark ? 'rgba(99,102,241,0.22)' : 'rgba(79,70,229,0.11)'; };
        btn.onmouseleave = () => { btn.style.background = 'transparent'; };
        btn.onclick = ev => { ev.stopPropagation(); closeRevealMenu(); void executeRevealAction(item.id, raw, selectedText); };
      }
      menu.appendChild(btn);
    }
    shadow.appendChild(menu);
    document.documentElement.appendChild(menuHost);
    const rect = menu.getBoundingClientRect();
    menu.style.left = `${Math.min(x, Math.max(8, window.innerWidth - rect.width - 8))}px`;
    menu.style.top = `${Math.min(y, Math.max(8, window.innerHeight - rect.height - 8))}px`;
    document.addEventListener('mousedown', onRevealDocDown, true);
    document.addEventListener('keydown', onRevealDocKey, true);
    window.addEventListener('blur', closeRevealMenu);
    window.addEventListener('resize', closeRevealMenu);
  };

  const onContextMenu = ev => {
    if (disposed || isFreshHold() || settings.revealEnabled === false || ev.defaultPrevented) return;
    const raw = resolveFileFromTarget(ev.target);
    if (!raw) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    ev.stopPropagation();

    const selectedText = window.getSelection?.()?.toString?.() || '';
    const info = displayParts(raw);
    const items = [
      { id: 'header', label: info.name, type: 'normal', disabled: true },
      { id: 'sep-1', type: 'separator' },
      { id: 'reveal', label: uiTr('打开所在文件夹', 'Reveal in Folder'), type: 'normal', disabled: false },
    ];
    if (settings.revealShowOpenFile !== false) items.push({ id: 'open', label: uiTr('用默认程序打开', 'Open with Default App'), type: 'normal', disabled: false });
    if (settings.revealShowCopyActions !== false || selectedText.trim()) items.push({ id: 'sep-2', type: 'separator' });
    if (selectedText.trim()) items.push({ id: 'copy-selection', label: uiTr('复制', 'Copy'), type: 'normal', disabled: false });
    if (settings.revealShowCopyActions !== false) {
      items.push({ id: 'copy-path', label: uiTr('复制完整路径', 'Copy Full Path'), type: 'normal', disabled: false });
      items.push({ id: 'copy-dir', label: uiTr('复制文件夹路径', 'Copy Folder Path'), type: 'normal', disabled: false });
    }
    if (settings.revealShowTerminal !== false) {
      items.push({ id: 'sep-3', type: 'separator' });
      items.push({ id: 'terminal', label: uiTr('在终端中打开此目录', 'Open Folder in Terminal'), type: 'normal', disabled: false });
    }

    if (settings.revealUseNativeMenu !== false && typeof window.electronNative?.showContextMenu === 'function') {
      window.electronNative.showContextMenu(items)
        .then(id => { if (id) void executeRevealAction(id, raw, selectedText); })
        .catch(() => showFallbackMenu(ev.clientX, ev.clientY, items, raw, selectedText));
    } else {
      showFallbackMenu(ev.clientX, ev.clientY, items, raw, selectedText);
    }
  };
  window.addEventListener('contextmenu', onContextMenu, true);


  const mediaDark = window.matchMedia?.('(prefers-color-scheme: dark)');
  const onSystemThemeChange = () => {
    if (!disposed && settings.themeMode === 'auto') applyWallpaperAndTheme();
  };
  mediaDark?.addEventListener?.('change', onSystemThemeChange);

  const STARTUP_AUX_KEY = '__agyBeautifyStartupAuxCollapsed';
  let startupAuxTimer = null;
  let startupAuxDeadline = null;
  const readStartupAuxFlag = () => {
    try { return sessionStorage.getItem(STARTUP_AUX_KEY) === '1'; } catch { return false; }
  };
  const markStartupAuxDone = () => {
    try { sessionStorage.setItem(STARTUP_AUX_KEY, '1'); } catch {}
  };
  const stopStartupAuxGuard = () => {
    if (startupAuxTimer) { clearInterval(startupAuxTimer); startupAuxTimer = null; }
    if (startupAuxDeadline) { clearTimeout(startupAuxDeadline); startupAuxDeadline = null; }
    window.removeEventListener('pointerdown', onStartupAuxUserClick, true);
  };
  const onStartupAuxUserClick = ev => {
    const t = ev.target instanceof Element ? ev.target : ev.target?.parentElement;
    if (t?.closest?.('button[data-testid="toggle-aux-sidebar"], [data-testid="side-panel-tab-strip-scroller"]')) {
      markStartupAuxDone();
      stopStartupAuxGuard();
    }
  };
  const tryCollapseStartupAux = () => {
    if (disposed || readStartupAuxFlag()) { stopStartupAuxGuard(); return false; }
    const btn = document.querySelector('button[data-testid="toggle-aux-sidebar"]');
    if (!btn || btn.getAttribute('aria-expanded') !== 'true') return false;
    const frame = document.querySelector(
      'iframe[data-testid="sidecar-iframe"][title="AGY Beautify"], iframe[data-testid="sidecar-iframe"][src^="plugin://agy-beautify"]'
    );
    const rect = frame?.getBoundingClientRect?.();
    if (!rect || rect.width <= 40 || rect.height <= 40) return false;
    markStartupAuxDone();
    stopStartupAuxGuard();
    btn.click();
    return true;
  };
  const startStartupAuxGuard = () => {
    if (readStartupAuxFlag() || (typeof performance?.now === 'function' && performance.now() >= 45000)) return;
    if (tryCollapseStartupAux()) return;
    window.addEventListener('pointerdown', onStartupAuxUserClick, true);
    startupAuxTimer = setInterval(tryCollapseStartupAux, 150);
    startupAuxDeadline = setTimeout(() => {
      markStartupAuxDone();
      stopStartupAuxGuard();
    }, 15000);
  };

  if (!isFreshHold()) {
    applyWallpaperAndTheme();
    startStartupAuxGuard();
  }

  const api = {
    owner,
    hash,
    resolveFileFromTarget,
    readConversationId() {
      const view = document.querySelector('[data-testid="conversation-view"][data-cascade-id]');
      const id = view?.getAttribute('data-cascade-id') || location.pathname.match(/\/c\/([0-9a-f-]{36})/i)?.[1] || '';
      return /^[0-9a-f-]{36}$/i.test(id) ? id : '';
    },
    updateSettings(next, meta) {
      if (!next || typeof next !== 'object') return false;
      const fromSidecar = meta && typeof meta.sidecarRev === 'number' && meta.sidecarRev > lastSidecarRev;
      if (fromSidecar) {
        lastSidecarRev = meta.sidecarRev;
      } else if (meta && typeof meta.ackClientRev === 'number' && meta.ackClientRev < localRev) {
        return false;
      }
      settings = { ...settings, ...next };
      if ('wallpaperId' in next) {
        if (!next.wallpaperId || next.wallpaperId === 'none') {
          wallpaperDataUri = '';
        } else if (wpUriCache.has(next.wallpaperId)) {
          wallpaperDataUri = wpUriCache.get(next.wallpaperId);
        }
      }
      applyWallpaperAndTheme();
      return true;
    },
    setCatalogs(wps) {
      if (Array.isArray(wps)) {
        for (const w of wps) {
          if (w?.id && w?.dataUri) wpUriCache.set(w.id, w.dataUri);
        }
      }
      return true;
    },
    setWallpaperDataUri(dataUri, wpId) {
      const uri = typeof dataUri === 'string' ? dataUri : '';
      const targetId = wpId || settings.wallpaperId;
      if (targetId && uri) wpUriCache.set(targetId, uri);
      if (wpId && wpId !== settings.wallpaperId) return false;
      wallpaperDataUri = uri;
      if (!isFreshHold()) applyWallpaperAndTheme();
      return true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopStartupAuxGuard();
      closeRevealMenu();
      wpLayer?.remove();
      wpStyle?.remove();
      clearThemeFontLinks();
      utilStyle?.remove();
      utilStyle = null;
      restoreNativeThemeClasses();
      restoreNativeTitleBarOverlay();
      mediaDark?.removeEventListener?.('change', onSystemThemeChange);
      window.removeEventListener('resize', onWindowResize);
      window.removeEventListener('contextmenu', onContextMenu, true);
      if (globalThis.__agyBeautifyRuntime === api) delete globalThis.__agyBeautifyRuntime;
    },
  };

  globalThis.__agyBeautifyRuntime = api;
  return true;
}

function buildRuntimeBundle(owner, initialSettings) {
  const fnSrc = pageInstallBeautifyRuntime.toString();
  const hash = createHash('sha256').update(fnSrc).digest('hex').slice(0, 16);
  const code = `(${fnSrc})(${Number(owner)},${JSON.stringify(hash)},${JSON.stringify(BINDING_NAME)},${JSON.stringify(initialSettings)})`;
  return { code, hash };
}

export function startBeautifyInjector({
  productRoots = [],
  portCacheFile = join(homedir(), '.gemini', 'config', 'agy-beautify', 'cdp-port-cache.json'),
  discoverHostPorts = discoverHostAntigravityCdpPorts,
  getSettings,
  getSettingsMeta,
  getWallpaperDataUri,
  getWallpaperCatalog,
  getPresets,
  getModulesMeta,
  isFreshInstall,
  getTelemetry,
  onInvoke,
  onStatus,
} = {}) {
  const owner = INSTANCE_TS;
  ensureLoopbackNoProxy();
  const sockets = new Map();
  const composerOrigin = createComposerOriginResolver(productRoots);
  let cachedPages = [];
  let lastListAt = 0;
  let lastErr = '';
  let cdpState = 'unknown';
  let stopped = false;
  let busy = false;
  let tickQueued = false;
  let lastWorkingPort = '';
  let lastWrittenCachedPort = '';
  let lastProcessScanAt = 0;
  let processScanPorts = [];

  const readPersistedPort = () => {
    if (!portCacheFile) return '';
    try {
      const obj = JSON.parse(readFileSync(portCacheFile, 'utf8'));
      const p = String(obj?.port || '').trim();
      return /^\d{1,5}$/.test(p) ? p : '';
    } catch {
      return '';
    }
  };

  const writePersistedPort = port => {
    const p = String(port || '').trim();
    if (!portCacheFile || !p || p === lastWrittenCachedPort) return;
    try {
      mkdirSync(dirname(portCacheFile), { recursive: true });
      writeFileSync(portCacheFile, JSON.stringify({ port: p, updatedAt: Date.now() }), 'utf8');
      lastWrittenCachedPort = p;
    } catch {}
  };

  const logOnce = msg => {
    if (lastErr !== msg) { lastErr = msg; }
  };

  let timer = null;
  const scheduleNextTick = () => {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    const delay = sockets.size > 0 && cdpState === 'ok' ? IDLE_INTERVAL_MS : RETRY_MS;
    timer = setTimeout(() => { timer = null; void tick(); }, delay);
  };

  const retire = (entry, id) => {
    if (entry.closed) return;
    entry.closed = true;
    for (const cb of entry.pending.values()) cb(undefined);
    entry.pending.clear();
    try { entry.ws.close(); } catch {}
    if (sockets.get(id) === entry) sockets.delete(id);
  };

  const command = (entry, method, params, timeoutMs = 6000) => new Promise(resolve => {
    if (entry.ws.readyState !== 1) return resolve(undefined);
    const id = entry.nextId++;
    const timer = setTimeout(() => { entry.pending.delete(id); resolve(undefined); }, timeoutMs);
    entry.pending.set(id, msg => { clearTimeout(timer); resolve(msg?.result); });
    try { entry.ws.send(JSON.stringify({ id, method, params })); }
    catch { clearTimeout(timer); entry.pending.delete(id); resolve(undefined); }
  });

  const evaluate = async (entry, context, expression, timeoutMs = 6000, { awaitPromise = false } = {}) => {
    if (!context || context !== entry.context) return undefined;
    const res = await command(entry, 'Runtime.evaluate', {
      uniqueContextId: context,
      expression,
      returnByValue: true,
      ...(awaitPromise ? { awaitPromise: true } : {}),
    }, timeoutMs);
    return res?.result?.value;
  };

  const connect = async target => {
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    const entry = {
      ws, pending: new Map(), nextId: 1, context: null, frameId: null, ready: false,
      lastSettingsJson: '', lastWallpaperKey: '', lastCatalogJson: '', lastTelemetryJson: '',
      convId: '', pageTitle: String(target.title || ''), lastActiveAt: Date.now(),
      origin: new URL(target.url).origin, closed: false,
    };
    await new Promise((resolve, reject) => {
      const fail = m => { clearTimeout(timer); retire(entry, target.id); reject(new Error(m)); };
      const timer = setTimeout(() => fail('ws timeout'), 3000);
      ws.onopen = () => { clearTimeout(timer); resolve(); };
      ws.onerror = () => fail('ws error');
    });
    if (stopped) { retire(entry, target.id); throw new Error('stopped'); }
    ws.onmessage = event => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.method === 'Runtime.executionContextCreated') {
          const ctx = msg.params.context;
          if (ctx.auxData?.isDefault && ctx.auxData.frameId === entry.frameId) {
            entry.context = ctx.origin === entry.origin ? ctx.uniqueId : null;
            entry.lastSettingsJson = '';
            entry.lastWallpaperKey = '';
            entry.lastCatalogJson = '';
            entry.lastTelemetryJson = '';
            if (entry.ready && entry.context && !stopped) void tick();
          }
        } else if (
          msg.method === 'Runtime.executionContextsCleared'
          || (msg.method === 'Runtime.executionContextDestroyed' && msg.params.executionContextUniqueId === entry.context)
        ) {
          entry.context = null;
        } else if (msg.method === 'Runtime.bindingCalled' && msg.params?.name === BINDING_NAME) {
          Promise.resolve()
            .then(() => onInvoke?.(JSON.parse(msg.params.payload)))
            .then(fb => {
              if (fb?.replyId && entry.context) {
                void evaluate(
                  entry,
                  entry.context,
                  `globalThis.__agyBeautifyRuntime?.resolveInvoke(${JSON.stringify(fb.replyId)},${JSON.stringify(fb.data ?? null)})`,
                  12000,
                );
              }
              if (fb?.message && !fb?.silent && entry.context) {
                void evaluate(entry, entry.context, `globalThis.__agyBeautifyRuntime?.notify(${JSON.stringify(fb.message)},${Boolean(fb.isError)})`);
              }
            })
            .catch(() => {});
        }
        const cb = entry.pending.get(msg.id);
        if (cb) { entry.pending.delete(msg.id); cb(msg); }
      } catch {}
    };
    ws.onerror = ws.onclose = () => {
      const wasOpen = !entry.closed;
      retire(entry, target.id);
      if (wasOpen && !stopped) {
        lastListAt = 0;
        scheduleNextTick();
      }
    };
    sockets.set(target.id, entry);
    const tree = await command(entry, 'Page.getFrameTree', {});
    entry.frameId = tree?.frameTree?.frame?.id;
    if (!entry.frameId || !(await command(entry, 'Runtime.enable', {}))) {
      retire(entry, target.id);
      throw new Error('could not attach Runtime');
    }
    await command(entry, 'Runtime.addBinding', { name: BINDING_NAME });
    entry.ready = true;
    return entry;
  };

  const isSameLoopbackOrigin = (targetUrl, expectedOrigins) => {
    const list = Array.isArray(expectedOrigins) ? expectedOrigins : (expectedOrigins ? [expectedOrigins] : []);
    if (!list.length) return false;
    try {
      const tu = new URL(targetUrl);
      const loopHosts = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
      if (!loopHosts.has(tu.hostname.toLowerCase())) return false;
      for (const exp of list) {
        try {
          const eu = new URL(exp);
          if (tu.protocol === eu.protocol && tu.port === eu.port && loopHosts.has(eu.hostname.toLowerCase())) {
            return true;
          }
        } catch {}
      }
      return false;
    } catch {
      return false;
    }
  };

  const listPages = async () => {
    const now = Date.now();
    if (lastListAt && now - lastListAt < 4000) return cachedPages;
    const { files, directPorts } = resolveDevToolsPortCandidates();
    const portCandidates = [];
    const seenPorts = new Set();
    const addPort = p => {
      const s = String(p || '').trim();
      if (/^\d{1,5}$/.test(s) && Number(s) >= 1 && Number(s) <= 65535 && !seenPorts.has(s)) {
        seenPorts.add(s);
        portCandidates.push(s);
      }
    };
    for (const file of files) {
      try {
        addPort(readFileSync(file, 'utf8').split(/\r?\n/)[0].trim());
      } catch {}
    }
    for (const dp of directPorts) addPort(dp);
    // Recover from Antigravity deleting DevToolsActivePort when a second instance launches without --remote-debugging-port:
    // keep probing live connected WebSocket ports, cached target ports, and persisted fallback port.
    for (const entry of sockets.values()) {
      try {
        if (!entry.closed && entry.ws?.url) addPort(new URL(entry.ws.url).port);
      } catch {}
    }
    for (const t of cachedPages) {
      try {
        if (t?.webSocketDebuggerUrl) addPort(new URL(t.webSocketDebuggerUrl).port);
      } catch {}
    }
    if (lastWorkingPort) addPort(lastWorkingPort);
    const persistedPort = readPersistedPort();
    if (persistedPort) addPort(persistedPort);

    let hadRealCdpEndpoint = false;
    const probePort = async port => {
      const res = await loopbackFetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2000), redirect: 'error' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const targets = await res.json();
      if (!Array.isArray(targets)) throw new Error('invalid /json/list');
      hadRealCdpEndpoint = true;
      const origin = await composerOrigin();
      const loopHosts = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
      const matched = targets.filter(t => {
        if (!origin || t?.type !== 'page' || typeof t.id !== 'string' || !t.id || !URL.canParse(t.url) || !isSameLoopbackOrigin(t.url, origin) || !URL.canParse(t.webSocketDebuggerUrl)) return false;
        const ws = new URL(t.webSocketDebuggerUrl);
        return ws.protocol === 'ws:'
          && Number(ws.port) === Number(port)
          && loopHosts.has(ws.hostname.toLowerCase())
          && ws.pathname === '/devtools/page/' + t.id
          && !ws.username
          && !ws.password;
      });
      if (origin && matched.length === 0 && targets.some(t => t?.type === 'page')) {
        // Not the active Antigravity renderer window (e.g. a different process or non-target port)
        return null;
      }
      cachedPages = matched;
      lastListAt = now;
      cdpState = origin ? 'ok' : 'unverified';
      if (matched.length > 0) {
        lastWorkingPort = String(port);
        writePersistedPort(port);
      }
      const ids = new Set(cachedPages.map(t => t.id));
      for (const [id, entry] of sockets) if (!ids.has(id) || !isSameLoopbackOrigin(entry.origin, origin)) retire(entry, id);
      return cachedPages;
    };

    let lastFetchErr = null;
    for (const port of portCandidates) {
      try {
        const res = await probePort(port);
        if (res !== null) return res;
      } catch (err) {
        lastFetchErr = err;
        if (String(port) === lastWorkingPort) lastWorkingPort = '';
      }
    }

    // Throttled host process fallback when DevToolsActivePort was deleted before sidecar started
    if (now - lastProcessScanAt >= 15_000) {
      lastProcessScanAt = now;
      processScanPorts = await discoverHostPorts();
    }
    let probedExtra = false;
    for (const port of processScanPorts) {
      if (seenPorts.has(String(port))) continue;
      addPort(port);
      probedExtra = true;
      try {
        const res = await probePort(port);
        if (res !== null) return res;
      } catch (err) {
        lastFetchErr = err;
      }
    }

    const hasExplicitCdpSource = files.length > 0 || directPorts.length > 0 || hadRealCdpEndpoint;
    if (!hasExplicitCdpSource || (portCandidates.length === 0 && !probedExtra)) {
      cdpState = 'missing';
      logOnce('DevToolsActivePort not found');
      return [];
    }
    cdpState = 'unreachable';
    logOnce('CDP list failed: ' + (lastFetchErr?.message || 'unreachable'));
    return [];
  };

  const tick = async () => {
    if (stopped) return;
    if (busy) { tickQueued = true; return; }
    busy = true;
    try {
      const pages = await listPages();
      const rawSettings = getSettings ? getSettings() : {};
      const { recentReveals: _omit, ...basePageSettings } = rawSettings;
      const freshHold = Boolean(isFreshInstall && isFreshInstall() && !basePageSettings.onboardingCompleted);
      const pageSettings = freshHold ? { ...basePageSettings, _freshInstallHold: true } : basePageSettings;
      const revMeta = getSettingsMeta ? getSettingsMeta() : { ackClientRev: 0, sidecarRev: 0 };
      const settingsJson = JSON.stringify(pageSettings);
      const settingsSyncKey = settingsJson + ':' + revMeta.ackClientRev + ':' + revMeta.sidecarRev;
      const bundle = buildRuntimeBundle(owner, pageSettings);
      const wpId = pageSettings.wallpaperId || 'none';
      const wpDataUri = getWallpaperDataUri ? getWallpaperDataUri(wpId) : '';
      const wpKey = wpId + ':' + wpDataUri.length;
      const wpCatalog = getWallpaperCatalog ? getWallpaperCatalog() : [];
      const catalogJson = JSON.stringify(wpCatalog);
      let okPages = 0;

      for (const target of pages) {
        if (stopped) break;
        try {
          const entry = sockets.get(target.id) || (await connect(target));
          const ctx = entry.context;
          if (!ctx) continue;
          const status = await evaluate(entry, ctx, `globalThis.__agyBeautifyRuntime ? { owner: globalThis.__agyBeautifyRuntime.owner, hash: globalThis.__agyBeautifyRuntime.hash, convId: globalThis.__agyBeautifyRuntime.readConversationId() } : null`);
          if (status === undefined || stopped) continue;
          if (status?.owner > owner) { await stop(); return; }

          let convId = status?.convId || '';
          if (!status || status.owner !== owner || status.hash !== bundle.hash) {
            const installed = await evaluate(entry, ctx, bundle.code);
            if (installed === 'superseded') { await stop(); return; }
            if (!installed) continue;
            entry.lastSettingsJson = settingsSyncKey;
            entry.lastWallpaperKey = '';
            entry.lastCatalogJson = '';
            convId = (await evaluate(entry, ctx, `globalThis.__agyBeautifyRuntime?.readConversationId() || ''`)) || '';
          } else if (entry.lastSettingsJson !== settingsSyncKey) {
            await evaluate(entry, ctx, `globalThis.__agyBeautifyRuntime?.updateSettings(${settingsJson},${JSON.stringify(revMeta)})`);
            entry.lastSettingsJson = settingsSyncKey;
          }

          if (entry.lastCatalogJson !== catalogJson) {
            await evaluate(entry, ctx, `globalThis.__agyBeautifyRuntime?.setCatalogs(${JSON.stringify(wpCatalog)})`);
            entry.lastCatalogJson = catalogJson;
          }

          if (entry.lastWallpaperKey !== wpKey) {
            await evaluate(entry, ctx, `globalThis.__agyBeautifyRuntime?.setWallpaperDataUri(${JSON.stringify(wpDataUri)},${JSON.stringify(wpId)})`);
            entry.lastWallpaperKey = wpKey;
          }
          if (convId && convId !== entry.convId) entry.lastActiveAt = Date.now();
          entry.convId = convId || '';
          if (target.title) entry.pageTitle = String(target.title);
          okPages++;
          lastErr = '';
        } catch (err) {
          const entry = sockets.get(target.id);
          if (entry) retire(entry, target.id);
          logOnce('page ' + target.id + ': ' + err.message);
        }
      }
      onStatus?.({ cdpState, pageCount: pages.length, attachedCount: okPages });
    } finally {
      busy = false;
      if (tickQueued && !stopped) {
        tickQueued = false;
        void tick();
      } else {
        scheduleNextTick();
      }
    }
  };

  const stop = async () => {
    if (stopped) return;
    stopped = true;
    if (timer) { clearTimeout(timer); timer = null; }
    await Promise.all([...sockets].map(async ([id, entry]) => {
      try { await evaluate(entry, entry.context, `globalThis.__agyBeautifyRuntime?.owner===${owner}&&globalThis.__agyBeautifyRuntime.dispose()`); }
      finally { retire(entry, id); }
    }));
  };

  void tick();
  return {
    stop, tick,
    status: () => cdpState, lastError: () => lastErr, attachedPages: () => sockets.size,
  };
}
