import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startBeautifyInjector } from './injector.mjs';
import { ensureLoopbackNoProxy } from './loopback_fetch.mjs';
import { openTargetWithDefaultApp, openTerminalInFolder, revealInFileManager } from './path_utils.mjs';
import { disableElectronAsar } from './raw_fs.mjs';

disableElectronAsar();

import {
  createSettingsStore,
  deleteCustomWallpaper,
  FONT_PRESETS,
  getConfigDir,
  getPresetPatch,
  importWallpaperFromLocalPath,
  listWallpapers,
  MODULE_PROFILES,
  MODULES_CATALOG,
  ONBOARDING_VERSION,
  PRESETS,
  resolveWallpaperDataUri,
  saveCustomWallpaper,
} from './settings.mjs';
import { createSidebarHtml } from './ui_html.mjs';
import { createSidebarScript } from './ui_script.mjs';

function installEpipeGuard(proc = process) {
  const isEpipe = err => err?.code === 'EPIPE';
  for (const stream of [proc.stdout, proc.stderr]) {
    stream?.on?.('error', err => { if (!isEpipe(err)) throw err; });
  }
  const fatal = err => {
    if (isEpipe(err)) return;
    proc.exit(1);
  };
  proc.on('uncaughtException', fatal);
  proc.on('unhandledRejection', fatal);
}

function getProductRoots(dataDir) {
  const defaults = ['antigravity', 'antigravity-ide', 'antigravity-cli'].map(p => join(homedir(), '.gemini', p));
  const out = [];
  const push = d => { if (d && !out.includes(d)) out.push(d); };
  if (dataDir) {
    const root = resolve(dataDir);
    for (let dir = root; dir !== dirname(dir); dir = dirname(dir)) {
      if (basename(dir) === 'sidecar_data') { push(dirname(dir)); break; }
    }
    push(root);
  }
  for (const d of defaults) push(d);
  return out;
}

function readInstalledVersion(pluginDir) {
  try {
    const manifest = JSON.parse(readFileSync(join(pluginDir, 'plugin.json'), 'utf8'));
    return String(manifest?.version || '0.0.0').trim().replace(/^v/i, '');
  } catch {
    return '0.0.0';
  }
}

const pluginRootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const settingsStore = createSettingsStore();
let lastStatus = { cdpState: 'unknown', pageCount: 0, attachedCount: 0 };
let injectorRef = null;
let ackClientRev = 0;
let sidecarRev = 0;

const getUpdateState = () => ({
  status: 'idle',
  currentVersion: readInstalledVersion(pluginRootDir),
  latestVersion: readInstalledVersion(pluginRootDir),
  hasUpdate: false,
  error: '',
});

function bumpAckRev(payload) {
  const r = Number(payload?.clientRev);
  if (Number.isInteger(r) && r > ackClientRev) ackClientRev = r;
}

function getWallpaperCatalogForPage() {
  return listWallpapers().map(({ id, name, tone, builtin, kind, dataUri }) => ({
    id,
    name,
    tone: tone || 'both',
    builtin: Boolean(builtin),
    kind,
    dataUri: kind === 'svg' ? dataUri : '',
  }));
}

const APPEARANCE_PRESET_KEYS = new Set([
  'themeMode',
  'themeSkin',
  'glassStyle',
  'glassStrength',
  'readingSurface',
  'wallpaperId',
  'wallpaperOpacity',
  'wallpaperScrim',
  'wallpaperBlur',
  'wallpaperPosition',
]);

function enterSafeMode() {
  const patch = {};
  for (const m of MODULES_CATALOG) patch[m.settingKey] = false;
  const next = settingsStore.update(patch);
  sidecarRev++;
  void injectorRef?.tick();
  return { ok: true, settings: next, conflicts: null };
}

function handleInvoke(payload = {}) {
  const { action, raw, replyId } = payload;

  if (action === 'completeOnboarding') {
    bumpAckRev(payload);
    const modPatch = payload.patch && typeof payload.patch === 'object' ? { ...payload.patch } : {};
    const next = settingsStore.update({
      ...modPatch,
      onboardingCompleted: true,
      onboardingVersion: ONBOARDING_VERSION,
    });
    sidecarRev++;
    void injectorRef?.tick();
    return { replyId, silent: true, data: { ok: true, settings: next, conflicts: null }, isError: false };
  }
  if (action === 'applyModules') {
    bumpAckRev(payload);
    const modPatch = payload.patch && typeof payload.patch === 'object' ? { ...payload.patch } : {};
    const next = settingsStore.update(modPatch);
    sidecarRev++;
    void injectorRef?.tick();
    return { replyId, silent: true, data: { ok: true, settings: next, conflicts: null }, isError: false };
  }
  if (action === 'enterSafeMode') {
    return { replyId, silent: true, data: enterSafeMode(), isError: false };
  }
  if (action === 'refreshTelemetry' || action === 'refreshDashboard') {
    void injectorRef?.tick();
    return { ok: true, silent: true };
  }
  if (action === 'updateSettings') {
    bumpAckRev(payload);
    const patch = payload.patch && typeof payload.patch === 'object' ? { ...payload.patch } : {};
    if (!('activePreset' in patch) && Object.keys(patch).some(k => APPEARANCE_PRESET_KEYS.has(k))) patch.activePreset = 'custom';
    settingsStore.update(patch);
    void injectorRef?.tick();
    return { ok: true, silent: true };
  }
  if (action === 'applyPreset') {
    bumpAckRev(payload);
    const patch = getPresetPatch(payload.presetId);
    if (!patch) return { ok: false, silent: true, isError: true };
    settingsStore.update(patch);
    void injectorRef?.tick();
    return { ok: true, silent: true };
  }
  if (action === 'uploadWallpaper') {
    bumpAckRev(payload);
    try {
      const id = saveCustomWallpaper(payload.filename, payload.dataUri);
      settingsStore.update({ wallpaperId: id, activePreset: 'custom' });
      void injectorRef?.tick();
      return { ok: true, silent: true };
    } catch (err) {
      return { message: `导入壁纸失败：${err.message}`, isError: true };
    }
  }
  if (action === 'deleteWallpaper') {
    bumpAckRev(payload);
    const id = String(payload.id || '');
    deleteCustomWallpaper(id);
    if (settingsStore.read().wallpaperId === id) {
      settingsStore.update({ wallpaperId: 'none', activePreset: 'custom' });
    }
    void injectorRef?.tick();
    return { ok: true, silent: true };
  }

  // Right-Click Reveal File Actions (silent: no bottom-right toast popup)
  if (!raw) return { ok: false, silent: true, isError: true };
  if (action === 'reveal') {
    const res = revealInFileManager(raw);
    return { ok: Boolean(res.ok), silent: true, isError: !res.ok, result: res };
  }
  if (action === 'open') {
    const res = openTargetWithDefaultApp(raw);
    return { ok: Boolean(res.ok), silent: true, isError: !res.ok, result: res };
  }
  if (action === 'terminal') {
    const res = openTerminalInFolder(raw);
    return { ok: Boolean(res.ok), silent: true, isError: !res.ok, result: res };
  }
  return { ok: false, silent: true, isError: true };
}

const isMain = (() => {
  try {
    return Boolean(process.argv[1]) && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (isMain) {
  installEpipeGuard();
  ensureLoopbackNoProxy();

  const injector = startBeautifyInjector({
    productRoots: getProductRoots(process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR),
    portCacheFile: join(getConfigDir(), 'cdp-port-cache.json'),
    getSettings: () => settingsStore.read(),
    getSettingsMeta: () => ({ ackClientRev, sidecarRev }),
    getWallpaperDataUri: id => resolveWallpaperDataUri(id),
    getWallpaperCatalog: () => getWallpaperCatalogForPage(),
    isFreshInstall: () => !settingsStore.existedAtStart,
    onInvoke: handleInvoke,
    onStatus: s => { lastStatus = s; },
  });
  injectorRef = injector;

  if (process.env.ANTIGRAVITY_SIDECAR_WEB_PORT && process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN?.trim()) {
    const { SidecarApp, Response } = await import('sidecar_sdk');
    const app = new SidecarApp();
    const html = createSidebarHtml();
    const script = createSidebarScript();

    app.page('/', () => html);
    app.page('/ui.html', () => html);
    app.page('/app.js', () => script);

    app.api('/wallpaper', data => {
      const id = String(data?.id || '');
      const all = listWallpapers();
      const found = all.find(w => w.id === id);
      if (!found || found.kind === 'none') return new Response('', { status: 404 });
      if (found.kind === 'svg') {
        const b64 = found.dataUri.split(',')[1] || '';
        return new Response(Buffer.from(b64, 'base64'), { contentType: 'image/svg+xml' });
      }
      if (found.filePath && existsSync(found.filePath)) {
        return new Response(readFileSync(found.filePath), { contentType: found.mime || 'image/jpeg' });
      }
      return new Response('', { status: 404 });
    }, 'GET');

    app.api('/api/state', async () => {
      const curSettings = settingsStore.read();
      const wallpapers = listWallpapers().map(({ id, name, tone, builtin }) => ({ id, name, tone, builtin }));
      return {
        ...lastStatus,
        cdpState: injector.status(),
        cdpError: injector.lastError?.() || '',
        attachedCount: injector.attachedPages(),
        settings: curSettings,
        wallpapers,
        presets: PRESETS.map(({ id, name, desc, icon }) => ({ id, name, desc, icon })),
        fontPresets: FONT_PRESETS,
        modules: MODULES_CATALOG,
        moduleProfiles: MODULE_PROFILES,
        context: null,
        quotas: [],
        usage: null,
        update: getUpdateState(),
        proxy: null,
        conflicts: null,
        extSubagent: null,
        taskMonitor: null,
        imBridge: null,
      };
    }, 'POST');

    app.api('/api/modules/apply', data => {
      const patch = data?.patch && typeof data.patch === 'object' ? { ...data.patch } : {};
      if (data?.completeOnboarding) {
        patch.onboardingCompleted = true;
        patch.onboardingVersion = ONBOARDING_VERSION;
      }
      const next = settingsStore.update(patch);
      sidecarRev++;
      void injector.tick();
      return { ok: true, settings: next, conflicts: null };
    }, 'POST');

    app.api('/api/plugin/safe-mode', () => enterSafeMode(), 'POST');

    app.api('/api/settings', data => {
      const patch = data && typeof data === 'object' ? { ...data } : {};
      if (!('activePreset' in patch) && Object.keys(patch).some(k => APPEARANCE_PRESET_KEYS.has(k))) patch.activePreset = 'custom';
      if ('themeMode' in patch && !('wallpaperId' in patch)) {
        const curWp = settingsStore.read().wallpaperId;
        if (patch.themeMode === 'light' && ['deep-ocean-glass', 'gemini-aurora', 'midnight-grid', 'cyberpunk-neon-city'].includes(curWp)) {
          patch.wallpaperId = 'liquid-prism-light';
        } else if (patch.themeMode === 'dark' && ['liquid-prism-light', 'sakura-mist-light', 'organic-biophilic-grove'].includes(curWp)) {
          patch.wallpaperId = 'deep-ocean-glass';
        }
      }
      const next = settingsStore.update(patch);
      sidecarRev++;
      void injector.tick();
      return { ok: true, settings: next };
    }, 'POST');

    app.api('/api/preset', data => {
      const patch = getPresetPatch(data?.presetId);
      if (!patch) return { ok: false, error: '未找到预设方案' };
      const next = settingsStore.update(patch);
      sidecarRev++;
      void injector.tick();
      return { ok: true, settings: next };
    }, 'POST');

    app.api('/api/wallpaper/upload', data => {
      try {
        const id = saveCustomWallpaper(data?.filename, data?.dataUri);
        const next = settingsStore.update({ wallpaperId: id, activePreset: 'custom' });
        sidecarRev++;
        void injector.tick();
        return { ok: true, id, settings: next };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }, 'POST');

    app.api('/api/wallpaper/import-path', data => {
      try {
        const id = importWallpaperFromLocalPath(data?.path);
        const next = settingsStore.update({ wallpaperId: id, activePreset: 'custom' });
        sidecarRev++;
        void injector.tick();
        return { ok: true, id, settings: next };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }, 'POST');

    app.api('/api/wallpaper/delete', data => {
      const id = String(data?.id || '');
      deleteCustomWallpaper(id);
      const cur = settingsStore.read();
      if (cur.wallpaperId === id) settingsStore.update({ wallpaperId: 'none', activePreset: 'custom' });
      sidecarRev++;
      void injector.tick();
      return { ok: true, settings: settingsStore.read() };
    }, 'POST');

    await app.run();
  }

  let stopping = false;
  const shutdown = async () => {
    if (stopping) return;
    stopping = true;
    try { await injector.stop(); } finally { process.exit(0); }
  };

  for (const sig of ['SIGTERM', 'SIGINT']) process.once(sig, () => void shutdown());
}
