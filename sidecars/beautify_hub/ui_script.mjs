import {
  UI_EN_EXACT,
  UI_EN_PATTERNS,
  applyPluginDomLanguage,
  resolveUiLanguage,
  translatePluginUiText,
} from './ui_i18n.mjs';

export function createSidebarScript() {
  return `
const UI_EN_EXACT = ${JSON.stringify(UI_EN_EXACT)};
const UI_EN_PATTERNS = ${JSON.stringify(UI_EN_PATTERNS)};
const resolveUiLanguage = ${resolveUiLanguage.toString()};
const translatePluginUiText = ${translatePluginUiText.toString()};
const applyPluginDomLanguage = ${applyPluginDomLanguage.toString()};

const uiOrigText = new WeakMap();
const uiOrigAttr = new WeakMap();
const uiLastText = new WeakMap();
const uiLastAttr = new WeakMap();
let activeUiLang = 'zh-CN';
let latestData = null;
let wpFilter = 'all';
let lastWallpaperSig = '';

const uiTr = (zh, en) => (activeUiLang === 'en' ? en : zh);
const trStr = s => translatePluginUiText(s, activeUiLang, UI_EN_EXACT, UI_EN_PATTERNS);

function applyUiLang(settings) {
  const next = settings?.uiLanguage === 'en' ? 'en' : 'zh-CN';
  const changed = next !== activeUiLang;
  activeUiLang = next;
  document.documentElement.lang = next;
  const hdrBtn = document.getElementById('hdrLangBtn');
  if (hdrBtn) {
    hdrBtn.textContent = next === 'en' ? '中文' : 'EN';
    hdrBtn.title = next === 'en' ? '切换到简体中文' : 'Switch to English';
  }
  const mode = settings?.uiLanguage || 'auto';
  for (const b of document.querySelectorAll('#segUiLang button')) {
    b.classList.toggle('active', b.dataset.uilang === mode);
  }
  if (changed || next === 'en') {
    applyPluginDomLanguage(document.body, activeUiLang, UI_EN_EXACT, UI_EN_PATTERNS, uiOrigText, uiOrigAttr, translatePluginUiText, uiLastText, uiLastAttr);
  }
}

async function post(url, body = {}) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return r.json();
}

function applySidebarTheme(s) {
  let dark = true;
  if (s.themeMode === 'light') dark = false;
  else if (s.themeMode === 'dark') dark = true;
  else dark = window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? true;
  document.documentElement.setAttribute('data-ui-theme', dark ? 'dark' : 'light');
  const skin = s.themeSkin || 'default';
  if (skin !== 'default') document.documentElement.setAttribute('data-ui-skin', skin);
  else document.documentElement.removeAttribute('data-ui-skin');
}

function renderStatus(data) {
  const hdrVer = document.getElementById('hdrVer');
  if (hdrVer && data?.update?.currentVersion) hdrVer.textContent = 'v' + data.update.currentVersion;
  const badge = document.getElementById('cdpBadge');
  const banner = document.getElementById('cdpRepairBanner');
  if (!badge) return;
  if (data.cdpState === 'ok') {
    badge.textContent = uiTr('已生效 (' + data.attachedCount + ')', 'Active (' + data.attachedCount + ')');
    badge.className = 'badge ok';
    banner?.classList.remove('show');
  } else {
    badge.textContent = data.cdpState === 'missing' ? uiTr('未开启调试端口', 'No Debug Port') : uiTr('连接中...', 'Connecting...');
    badge.className = data.cdpState === 'missing' ? 'badge err' : 'badge warn';
    banner?.classList.toggle('show', data.cdpState === 'missing' || data.cdpState === 'unreachable');
  }
}

function renderModules(data) {
  const s = data?.settings || {};
  const mods = Array.isArray(data?.modules) ? data.modules : [];
  const banner = document.getElementById('appearanceOffBanner');
  if (banner) banner.classList.toggle('show', s.appearanceEnabled === false);
  const cnt = document.getElementById('modEnabledCount');
  const enabledCount = mods.filter(m => s[m.settingKey] !== false).length;
  if (cnt) cnt.textContent = enabledCount + ' / ' + mods.length;

  const box = document.getElementById('modToggleList');
  if (!box) return;
  box.innerHTML = '';
  for (const m of mods) {
    const row = document.createElement('label');
    row.className = 'mod-item';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = s[m.settingKey] !== false;
    chk.onchange = async () => {
      await post('/api/modules/apply', { patch: { [m.settingKey]: chk.checked } });
      await refresh();
    };
    const main = document.createElement('div');
    main.className = 'mod-item-main';
    const top = document.createElement('div');
    top.className = 'mod-item-top';
    top.innerHTML = '<span>' + (m.icon || '') + ' ' + trStr(m.name) + '</span><span class="mod-cat">' + trStr(m.category || '') + '</span>';
    const desc = document.createElement('div');
    desc.className = 'sub-txt';
    desc.style.marginTop = '2px';
    desc.textContent = trStr(m.desc || '');
    main.append(top, desc);
    row.append(chk, main);
    box.appendChild(row);
  }
}

function renderFonts(data) {
  const s = data?.settings || {};
  const list = Array.isArray(data?.fontPresets) ? data.fontPresets : [];
  const cur = s.themeFont || 'auto';
  const grid = document.getElementById('fontGrid');
  const badge = document.getElementById('fontActiveBadge');
  const desc = document.getElementById('fontDescText');
  const customRow = document.getElementById('customFontRow');
  const customInp = document.getElementById('customFontInput');
  if (!grid) return;
  const activeItem = list.find(f => f.id === cur) || list[0];
  if (badge && activeItem) badge.textContent = trStr(activeItem.name);
  if (desc && activeItem) desc.textContent = trStr(activeItem.desc || '');
  if (customRow) customRow.style.display = cur === 'custom' ? 'flex' : 'none';
  if (customInp && document.activeElement !== customInp) customInp.value = s.customFontFamily || '';

  grid.innerHTML = '';
  for (const f of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'font-pill' + (f.id === cur ? ' active' : '');
    b.textContent = (f.icon || '') + ' ' + trStr(f.name);
    b.onclick = async () => {
      await post('/api/settings', { themeFont: f.id });
      await refresh();
    };
    grid.appendChild(b);
  }
}

function renderWallpapers(data) {
  const s = data.settings || {};
  const wps = data.wallpapers || [];
  const sig = JSON.stringify([activeUiLang, wpFilter, s.wallpaperId, s.activePreset, wps.map(w => w.id)]);
  if (sig === lastWallpaperSig) return;
  lastWallpaperSig = sig;

  const pGrid = document.getElementById('presetGrid');
  if (pGrid) {
    pGrid.innerHTML = '';
    for (const p of data.presets || []) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-card' + (s.activePreset === p.id ? ' active' : '');
      btn.innerHTML = '<div class="preset-top"><span>' + p.icon + '</span><span>' + trStr(p.name) + '</span></div>'
        + '<div class="preset-desc">' + trStr(p.desc) + '</div>';
      btn.onclick = async () => {
        await post('/api/preset', { presetId: p.id });
        lastWallpaperSig = '';
        await refresh();
      };
      pGrid.appendChild(btn);
    }
  }

  const grid = document.getElementById('wpGrid');
  if (!grid) return;
  grid.innerHTML = '';
  const filtered = wps.filter(w => {
    if (wpFilter === 'all') return true;
    if (wpFilter === 'custom') return !w.builtin;
    return w.id === 'none' || w.tone === wpFilter || w.tone === 'both';
  });
  for (const w of filtered) {
    const card = document.createElement('div');
    card.className = 'wp-card' + (s.wallpaperId === w.id ? ' active' : '');
    const thumb = document.createElement('div');
    thumb.className = 'wp-thumb';
    if (w.id === 'none') {
      thumb.textContent = uiTr('无壁纸', 'None');
    } else {
      thumb.style.backgroundImage = 'url("/wallpaper?id=' + encodeURIComponent(w.id) + '")';
      if (w.tone === 'light' || w.tone === 'dark') {
        const tag = document.createElement('span');
        tag.className = 'wp-tone';
        tag.textContent = w.tone === 'light' ? uiTr('浅色', 'Light') : uiTr('深色', 'Dark');
        thumb.appendChild(tag);
      }
    }
    const bar = document.createElement('div');
    bar.className = 'wp-name';
    const nm = document.createElement('span');
    nm.textContent = trStr(w.name);
    bar.appendChild(nm);
    if (!w.builtin) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'wp-del';
      del.textContent = '✕';
      del.title = uiTr('删除壁纸', 'Delete Wallpaper');
      del.onclick = async ev => {
        ev.stopPropagation();
        await post('/api/wallpaper/delete', { id: w.id });
        lastWallpaperSig = '';
        await refresh();
      };
      bar.appendChild(del);
    }
    card.append(thumb, bar);
    card.onclick = async () => {
      const patch = { wallpaperId: w.id };
      if (w.tone === 'light') patch.themeMode = 'light';
      else if (w.tone === 'dark') patch.themeMode = 'dark';
      await post('/api/settings', patch);
      lastWallpaperSig = '';
      await refresh();
    };
    grid.appendChild(card);
  }
}

function syncSettingsUi(data) {
  const s = data.settings || {};
  applySidebarTheme(s);
  applyUiLang(s);
  renderStatus(data);
  renderModules(data);
  renderFonts(data);
  renderWallpapers(data);

  for (const el of document.querySelectorAll('input[type="checkbox"][data-setting]')) {
    el.checked = Boolean(s[el.dataset.setting]);
  }
  for (const b of document.querySelectorAll('#segTheme button')) {
    b.classList.toggle('active', b.dataset.theme === (s.themeMode || 'auto'));
  }
  const glass = s.glassStyle || (s.wallpaperGlass === false ? 'solid' : 'liquid');
  for (const b of document.querySelectorAll('#segGlass button')) {
    b.classList.toggle('active', b.dataset.glass === glass);
  }
  for (const b of document.querySelectorAll('#segPos button')) {
    b.classList.toggle('active', b.dataset.pos === (s.wallpaperPosition || 'center'));
  }

  const setRng = (id, valId, v, suffix) => {
    const r = document.getElementById(id);
    const l = document.getElementById(valId);
    if (r && document.activeElement !== r) r.value = String(v);
    if (l) l.textContent = v + suffix;
  };
  setRng('rngScrim', 'valScrim', Math.round((s.wallpaperScrim ?? 0.4) * 100), '%');
  setRng('rngGlass', 'valGlass', Math.round((s.glassStrength ?? 0.78) * 100), '%');
  setRng('rngBlur', 'valBlur', Math.round(s.wallpaperBlur ?? 0), ' px');
  setRng('rngBright', 'valBright', Math.round((s.wallpaperBrightness ?? 1) * 100), '%');
  setRng('rngSat', 'valSat', Math.round((s.wallpaperSaturation ?? 1.08) * 100), '%');
}

async function refresh() {
  try {
    const data = await post('/api/state', {});
    latestData = data;
    syncSettingsUi(data);
  } catch {}
}

// Tabs
for (const btn of document.querySelectorAll('.tab')) {
  btn.onclick = () => {
    for (const b of document.querySelectorAll('.tab')) b.classList.toggle('active', b === btn);
    for (const p of document.querySelectorAll('.panel')) p.classList.toggle('active', p.id === 'tab-' + btn.dataset.tab);
  };
}

// Language switch
document.getElementById('hdrLangBtn')?.addEventListener('click', async () => {
  const next = activeUiLang === 'en' ? 'zh-CN' : 'en';
  await post('/api/settings', { uiLanguage: next });
  lastWallpaperSig = '';
  await refresh();
});
for (const b of document.querySelectorAll('#segUiLang button')) {
  b.onclick = async () => {
    await post('/api/settings', { uiLanguage: b.dataset.uilang });
    lastWallpaperSig = '';
    await refresh();
  };
}

// Appearance & Reveal checkboxes
for (const el of document.querySelectorAll('input[type="checkbox"][data-setting]')) {
  el.onchange = async () => {
    await post('/api/settings', { [el.dataset.setting]: el.checked });
    await refresh();
  };
}

// Enable appearance banner button
document.getElementById('btnEnableAppearance')?.addEventListener('click', async () => {
  await post('/api/modules/apply', { patch: { appearanceEnabled: true } });
  await refresh();
});

// Segmented controls
for (const b of document.querySelectorAll('#segTheme button')) {
  b.onclick = async () => { await post('/api/settings', { themeMode: b.dataset.theme }); lastWallpaperSig = ''; await refresh(); };
}
for (const b of document.querySelectorAll('#segGlass button')) {
  b.onclick = async () => { await post('/api/settings', { glassStyle: b.dataset.glass, wallpaperGlass: b.dataset.glass !== 'solid' }); await refresh(); };
}
for (const b of document.querySelectorAll('#segPos button')) {
  b.onclick = async () => { await post('/api/settings', { wallpaperPosition: b.dataset.pos }); await refresh(); };
}
for (const b of document.querySelectorAll('#wpFilters button')) {
  b.onclick = () => {
    wpFilter = b.dataset.filter;
    for (const x of document.querySelectorAll('#wpFilters button')) x.classList.toggle('active', x === b);
    lastWallpaperSig = '';
    if (latestData) renderWallpapers(latestData);
  };
}

// Custom font
document.getElementById('btnApplyCustomFont')?.addEventListener('click', async () => {
  const val = document.getElementById('customFontInput')?.value?.trim() || '';
  await post('/api/settings', { themeFont: 'custom', customFontFamily: val });
  await refresh();
});

// Sliders (debounced)
const bindRange = (id, valId, key, scale, suffix) => {
  const el = document.getElementById(id);
  if (!el) return;
  let t = null;
  el.oninput = () => {
    const v = Number(el.value);
    const lbl = document.getElementById(valId);
    if (lbl) lbl.textContent = v + suffix;
    clearTimeout(t);
    t = setTimeout(() => { void post('/api/settings', { [key]: scale ? v / scale : v }); }, 90);
  };
};
bindRange('rngScrim', 'valScrim', 'wallpaperScrim', 100, '%');
bindRange('rngGlass', 'valGlass', 'glassStrength', 100, '%');
bindRange('rngBlur', 'valBlur', 'wallpaperBlur', 0, ' px');
bindRange('rngBright', 'valBright', 'wallpaperBrightness', 100, '%');
bindRange('rngSat', 'valSat', 'wallpaperSaturation', 100, '%');

// Wallpaper upload / drop / paste / path import
async function uploadFile(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const msg = document.getElementById('wpUploadMsg');
  const reader = new FileReader();
  reader.onload = async () => {
    const res = await post('/api/wallpaper/upload', { filename: file.name || 'wallpaper.png', dataUri: reader.result });
    if (msg) msg.textContent = res.ok ? uiTr('✓ 壁纸已导入', '✓ Wallpaper imported') : (res.error || 'Error');
    lastWallpaperSig = '';
    await refresh();
  };
  reader.readAsDataURL(file);
}

const upInput = document.getElementById('wpUploadInput');
if (upInput) upInput.onchange = () => { if (upInput.files?.[0]) void uploadFile(upInput.files[0]); upInput.value = ''; };

const dz = document.getElementById('wpDropzone');
if (dz) {
  dz.onclick = () => upInput?.click();
  dz.ondragover = ev => { ev.preventDefault(); dz.classList.add('dragover'); };
  dz.ondragleave = () => dz.classList.remove('dragover');
  dz.ondrop = ev => {
    ev.preventDefault();
    dz.classList.remove('dragover');
    const f = ev.dataTransfer?.files?.[0];
    if (f) void uploadFile(f);
  };
}
window.addEventListener('paste', ev => {
  const items = ev.clipboardData?.items || [];
  for (const it of items) {
    if (it.type?.startsWith('image/')) {
      const f = it.getAsFile();
      if (f) void uploadFile(f);
      break;
    }
  }
});
document.getElementById('btnImportPath')?.addEventListener('click', async () => {
  const inp = document.getElementById('wpPathInput');
  const msg = document.getElementById('wpUploadMsg');
  const p = inp?.value?.trim() || '';
  if (!p) return;
  const res = await post('/api/wallpaper/import-path', { path: p });
  if (msg) msg.textContent = res.ok ? uiTr('✓ 壁纸已导入', '✓ Wallpaper imported') : (res.error || 'Error');
  if (res.ok && inp) inp.value = '';
  lastWallpaperSig = '';
  await refresh();
});

// Zero-polling: load once on open + refresh on window focus
window.addEventListener('focus', () => { void refresh(); });
void refresh();
`;
}
