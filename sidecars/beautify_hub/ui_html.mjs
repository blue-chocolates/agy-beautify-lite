export function createSidebarHtml() {
  return `<!doctype html>
<html lang="zh-CN" data-ui-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <title>AGY Beautify</title>
  <script src="/preload.js"></script>
  <style>
    :root,
    html[data-ui-theme="dark"] {
      --agy-bg: #0b101d;
      --agy-card: #141c2f;
      --agy-card-alt: rgba(255, 255, 255, 0.06);
      --agy-border: rgba(148, 163, 184, 0.24);
      --agy-text: #f8fafc;
      --agy-text-sub: #cbd5e1;
      --agy-text-muted: #9fb0c7;
      --agy-accent: #6366f1;
      --agy-input-bg: rgba(15, 23, 42, 0.65);
      --agy-ok: #4ade80;
      --agy-warn: #fbbf24;
      --agy-err: #f87171;
    }
    html[data-ui-theme="light"] {
      --agy-bg: #f3f6fc;
      --agy-card: #ffffff;
      --agy-card-alt: #eef2f9;
      --agy-border: rgba(15, 23, 42, 0.13);
      --agy-text: #0f172a;
      --agy-text-sub: #334155;
      --agy-text-muted: #475569;
      --agy-accent: #4f46e5;
      --agy-input-bg: #ffffff;
      --agy-ok: #16a34a;
      --agy-warn: #d97706;
      --agy-err: #dc2626;
    }
    html[data-ui-skin="cyberpunk"] {
      --agy-bg: #05060c;
      --agy-card: #0c0e1c;
      --agy-card-alt: rgba(0, 245, 255, 0.08);
      --agy-border: rgba(0, 245, 255, 0.28);
      --agy-text: #eef6ff;
      --agy-text-sub: #d7c7ff;
      --agy-text-muted: #8ea6c8;
      --agy-accent: #d946ef;
      --agy-input-bg: #070914;
      --agy-ok: #4ade80;
      --agy-warn: #facc15;
      --agy-err: #ff3366;
    }
    html[data-ui-skin="cyberpunk"] .card,
    html[data-ui-skin="cyberpunk"] .preset-card,
    html[data-ui-skin="cyberpunk"] .btn { border-radius: 6px; }
    html[data-ui-skin="organic-biophilic"] {
      --agy-bg: #f5f1e8;
      --agy-card: #fcf9f2;
      --agy-card-alt: #ebe3d2;
      --agy-border: #d8ceba;
      --agy-text: #2c3623;
      --agy-text-sub: #465339;
      --agy-text-muted: #5d6b4d;
      --agy-accent: #5d6b4d;
      --agy-input-bg: #ffffff;
      --agy-ok: #3e6b3a;
      --agy-warn: #a66c1f;
      --agy-err: #b54534;
    }
    html[data-ui-skin="organic-biophilic"] .card { border-radius: 18px; }
    html[data-ui-skin="organic-biophilic"] .preset-card { border-radius: 14px; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      min-height: 100%;
      background: var(--agy-bg) !important;
      color: var(--agy-text) !important;
      scrollbar-width: thin;
      scrollbar-color: var(--agy-border) transparent;
    }
    ::-webkit-scrollbar { width: 6px; height: 6px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: var(--agy-border); border-radius: 999px; }
    ::-webkit-scrollbar-thumb:hover { background: var(--agy-accent); }
    .app {
      min-height: 100vh;
      padding: 11px;
      font-family: var(--agy-font-body, system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif);
      background: var(--agy-bg);
      color: var(--agy-text);
      font-size: 12.5px;
      line-height: 1.45;
    }
    .app button, .app input { font-family: inherit; }
    .brand-title, .card h3 {
      font-family: var(--agy-font-display, var(--agy-font-body, system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif));
    }
    .header {
      display: flex; align-items: center; justify-content: space-between;
      gap: 8px; margin-bottom: 10px;
    }
    .brand { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .brand-icon {
      width: 26px; height: 26px; border-radius: 8px;
      background: linear-gradient(135deg, #2563eb, #7c3aed, #06b6d4);
      display: grid; place-items: center; color: #fff; font-weight: 700; font-size: 13px;
      box-shadow: 0 2px 10px rgba(79,70,229,0.28); flex-shrink: 0;
    }
    .brand-title { font-weight: 700; font-size: 13.5px; color: var(--agy-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .badge {
      font-size: 10.5px; font-weight: 600; padding: 2.5px 8px; border-radius: 999px;
      border: 1px solid var(--agy-border); background: var(--agy-card-alt);
      color: var(--agy-text-sub); white-space: nowrap;
    }
    .badge.ok { color: var(--agy-ok); border-color: rgba(74,222,128,0.45); }
    .badge.warn { color: var(--agy-warn); border-color: rgba(251,191,36,0.45); }
    .badge.err { color: var(--agy-err); border-color: rgba(248,113,113,0.45); }
    .hdr-btn {
      font-size: 10.5px; font-weight: 600; padding: 3px 7px; border-radius: 7px;
      border: 1px solid var(--agy-border); background: var(--agy-card);
      color: var(--agy-text-sub); white-space: nowrap; cursor: pointer; transition: all .14s ease;
    }
    .hdr-btn:hover { border-color: var(--agy-accent); color: var(--agy-text); background: var(--agy-card-alt); }
    .tabs {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 2px;
      margin-bottom: 12px; padding: 3px; border-radius: 12px;
      background: var(--agy-card); border: 1px solid var(--agy-border);
    }
    .tab {
      border: 0; background: transparent; color: var(--agy-text-sub);
      padding: 6px 2px; border-radius: 9px; cursor: pointer;
      font-size: 11px; font-weight: 600; transition: all .14s ease;
      display: inline-flex; align-items: center; justify-content: center; white-space: nowrap;
    }
    .tab:hover { color: var(--agy-text); background: var(--agy-card-alt); }
    .tab.active {
      background: linear-gradient(135deg, #2563eb, #7c3aed);
      color: #ffffff; box-shadow: 0 2px 10px rgba(79,70,229,0.28);
    }
    .panel { display: none; }
    .panel.active { display: block; }
    .card {
      background: var(--agy-card); border: 1px solid var(--agy-border);
      border-radius: 12px; padding: 11px 12px; margin-bottom: 9px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.06);
    }
    .card h3 {
      margin: 0 0 8px; font-size: 12.5px; font-weight: 700; color: var(--agy-text);
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
    }
    .seg {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;
      padding: 3px; border-radius: 11px; background: var(--agy-card-alt); border: 1px solid var(--agy-border);
    }
    .seg button {
      border: 0; background: transparent; color: var(--agy-text-sub);
      padding: 7px 6px; border-radius: 8px; cursor: pointer;
      font-size: 12px; font-weight: 500; transition: all .14s ease;
    }
    .seg button:hover { color: var(--agy-text); background: rgba(99,102,241,0.12); }
    .seg button.active {
      background: linear-gradient(135deg, #2563eb, #7c3aed);
      color: #ffffff; font-weight: 600; box-shadow: 0 2px 10px rgba(79,70,229,0.3);
    }
    .preset-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
    .preset-card {
      border: 1.5px solid var(--agy-border); background: var(--agy-card-alt); color: var(--agy-text);
      border-radius: 11px; padding: 9px 10px; text-align: left; cursor: pointer; transition: all .15s ease;
    }
    .preset-card:hover { border-color: rgba(99,102,241,0.6); transform: translateY(-1px); }
    .preset-card.active {
      border-color: var(--agy-accent);
      background: linear-gradient(135deg, rgba(37,99,235,0.2), rgba(124,58,237,0.22));
    }
    .preset-top { display: flex; align-items: center; gap: 5px; font-weight: 600; font-size: 12px; color: var(--agy-text); }
    .preset-desc { font-size: 11px; color: var(--agy-text-muted); margin-top: 3px; line-height: 1.38; }
    .filter-pills { display: flex; gap: 5px; margin-bottom: 9px; flex-wrap: wrap; }
    .f-pill {
      border: 1px solid var(--agy-border); background: var(--agy-card-alt); color: var(--agy-text-sub);
      border-radius: 999px; padding: 4px 10px; font-size: 11.5px; font-weight: 500; cursor: pointer;
    }
    .f-pill:hover { color: var(--agy-text); border-color: rgba(99,102,241,0.5); }
    .f-pill.active {
      border-color: var(--agy-accent); color: #ffffff; font-weight: 600;
      background: linear-gradient(135deg, #2563eb, #7c3aed);
    }
    .font-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
    .font-pill {
      border: 1.5px solid var(--agy-border); background: var(--agy-card-alt); color: var(--agy-text);
      border-radius: 10px; padding: 7px 6px; text-align: center; cursor: pointer;
      font-size: 11.5px; font-weight: 600; transition: all .14s ease;
      display: flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;
    }
    .font-pill:hover { border-color: rgba(99,102,241,0.58); transform: translateY(-1px); }
    .font-pill.active {
      border-color: var(--agy-accent);
      background: linear-gradient(135deg, rgba(37,99,235,0.22), rgba(124,58,237,0.24));
    }
    .dropzone {
      border: 1.5px dashed var(--agy-border); border-radius: 11px; padding: 11px;
      text-align: center; color: var(--agy-text-sub); font-size: 12px;
      margin-bottom: 9px; transition: all .15s ease; background: var(--agy-card-alt); cursor: pointer;
    }
    .dropzone b { color: var(--agy-text); }
    .dropzone:hover, .dropzone.dragover {
      border-color: var(--agy-accent); background: rgba(99,102,241,0.14); color: var(--agy-text);
    }
    .wp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .wp-card {
      position: relative; border-radius: 11px; overflow: hidden;
      border: 2px solid var(--agy-border); cursor: pointer; background: var(--agy-card-alt);
      transition: border-color .15s ease, transform .15s ease;
    }
    .wp-card:hover { transform: translateY(-1px); border-color: rgba(99,102,241,0.55); }
    .wp-card.active { border-color: #38bdf8; box-shadow: 0 0 0 1px #38bdf8; }
    .wp-thumb {
      height: 76px; width: 100%; background-size: cover; background-position: center;
      display: grid; place-items: center; color: var(--agy-text-sub); font-size: 11.5px; position: relative;
    }
    .wp-tone {
      position: absolute; top: 5px; left: 5px;
      padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 600;
      background: rgba(15,23,42,0.72); color: #f8fafc;
    }
    .wp-name {
      padding: 6px 8px; font-size: 11.5px; font-weight: 600; color: var(--agy-text);
      display: flex; align-items: center; justify-content: space-between; gap: 4px;
    }
    .wp-name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .wp-del {
      border: 0; background: transparent; color: var(--agy-text-muted);
      cursor: pointer; padding: 0 3px; font-size: 12px;
    }
    .wp-del:hover { color: var(--agy-err); }
    details.advanced { border-top: 1px solid var(--agy-border); margin-top: 9px; padding-top: 8px; }
    details.advanced summary {
      cursor: pointer; font-size: 11.5px; font-weight: 600; color: var(--agy-text-sub);
      list-style: none; display: flex; align-items: center; justify-content: space-between; gap: 6px;
    }
    details.advanced summary::-webkit-details-marker { display: none; }
    details.advanced summary:hover { color: var(--agy-text); }
    details.advanced summary::after { content: '▸'; font-size: 11px; color: var(--agy-text-muted); flex-shrink: 0; }
    details.advanced[open] summary::after { content: '▾'; color: var(--agy-text-muted); }
    .slider-row { margin: 9px 0; }
    .slider-head { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 3px; color: var(--agy-text-sub); }
    input[type="range"] { width: 100%; accent-color: var(--agy-accent); cursor: pointer; }
    .toggle-row {
      display: flex; align-items: center; justify-content: space-between;
      gap: 10px; padding: 8px 0;
    }
    .toggle-row + .toggle-row { border-top: 1px solid var(--agy-border); }
    .toggle-title { font-weight: 600; color: var(--agy-text); font-size: 12.5px; }
    .toggle-sub { font-size: 11px; color: var(--agy-text-muted); margin-top: 1px; }
    input[type="checkbox"] { width: 16px; height: 16px; accent-color: var(--agy-accent); cursor: pointer; flex-shrink: 0; }
    .row-actions { display: flex; gap: 6px; margin-top: 7px; }
    input[type="text"] {
      flex: 1; min-width: 0; padding: 7px 10px; border-radius: 8px;
      border: 1px solid var(--agy-border); background: var(--agy-input-bg);
      color: var(--agy-text); font-size: 12px; outline: none;
    }
    input[type="text"]:focus { border-color: var(--agy-accent); }
    input[type="text"]::placeholder { color: var(--agy-text-muted); }
    .btn {
      display: inline-flex; align-items: center; justify-content: center;
      border: 1px solid var(--agy-border); background: var(--agy-card-alt); color: var(--agy-text);
      border-radius: 8px; padding: 6px 11px; font-size: 11.5px; font-weight: 600;
      cursor: pointer; white-space: nowrap; text-decoration: none;
    }
    .btn:hover { border-color: rgba(99,102,241,0.55); }
    .btn.primary {
      background: linear-gradient(135deg, #2563eb, #7c3aed);
      border-color: transparent; color: #ffffff; box-shadow: 0 2px 10px rgba(79,70,229,0.28);
    }
    .mod-item {
      display: flex; align-items: flex-start; gap: 8px;
      padding: 7px 9px; border-radius: 9px;
      border: 1px solid var(--agy-border); background: var(--agy-card-alt);
      cursor: pointer; margin-bottom: 5px;
    }
    .mod-item-main { flex: 1; min-width: 0; }
    .mod-item-top { display: flex; align-items: center; gap: 5px; font-weight: 600; font-size: 12px; color: var(--agy-text); flex-wrap: wrap; }
    .mod-cat {
      font-size: 9.5px; padding: 1px 6px; border-radius: 999px;
      background: var(--agy-card); border: 1px solid var(--agy-border); color: var(--agy-text-muted);
    }
    .mod-off-banner {
      display: none; align-items: center; justify-content: space-between; gap: 8px;
      padding: 9px 11px; border-radius: 11px; margin-bottom: 10px;
      background: rgba(245,158,11,0.12); border: 1px solid rgba(251,191,36,0.42);
      font-size: 11.5px; color: var(--agy-text);
    }
    .mod-off-banner.show { display: flex; }
    .sub-txt { font-size: 11.5px; color: var(--agy-text-muted); }
    .muted { color: var(--agy-text-muted); font-weight: 500; }
  </style>
</head>
<body>
  <div class="app">
    <div class="header">
      <div class="brand">
        <div class="brand-icon">✦</div>
        <div class="brand-title">AGY Beautify <span id="hdrVer" class="muted" style="font-size:11px;font-weight:600;"></span></div>
      </div>
      <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
        <button id="hdrLangBtn" type="button" class="hdr-btn" data-i18n-skip="1" title="Switch UI Language (中文 / English)">EN</button>
        <div id="cdpBadge" class="badge">连接中...</div>
      </div>
    </div>

    <div id="cdpRepairBanner" class="mod-off-banner" style="flex-direction:column;align-items:stretch;gap:6px;border-color:rgba(248,113,113,0.48);background:rgba(239,68,68,0.10);">
      <div style="font-weight:700;color:var(--agy-text);">⚠️ 未检测到 Antigravity 调试端口</div>
      <div class="sub-txt" style="line-height:1.5;">请通过带有 <code>--remote-debugging-port=0 --remote-debugging-address=127.0.0.1</code> 参数的快捷方式启动 Antigravity。</div>
    </div>

    <div class="tabs">
      <button type="button" class="tab active" data-tab="wallpaper">外观</button>
      <button type="button" class="tab" data-tab="modules">模块</button>
      <button type="button" class="tab" data-tab="ui">设置</button>
      <button type="button" class="tab" data-tab="reveal">文件</button>
    </div>

    <section id="tab-wallpaper" class="panel active">
      <div id="appearanceOffBanner" class="mod-off-banner">
        <span>🎨 <b>外观美化模块已禁用</b></span>
        <button type="button" class="btn primary" id="btnEnableAppearance">一键启用</button>
      </div>
      <div class="card">
        <h3>外观风格</h3>
        <div id="segTheme" class="seg">
          <button type="button" data-theme="auto">跟随系统</button>
          <button type="button" data-theme="light">☀ 浅色</button>
          <button type="button" data-theme="dark">🌙 深色</button>
        </div>
        <div id="segGlass" class="seg" style="margin-top:7px;">
          <button type="button" data-glass="liquid">💧 液态玻璃</button>
          <button type="button" data-glass="frosted">🧊 轻柔磨砂</button>
          <button type="button" data-glass="solid">■ 纯净实体</button>
        </div>
        <div class="toggle-row" style="margin-top:6px;">
          <div>
            <div class="toggle-title">阅读护眼玻璃底板</div>
            <div class="toggle-sub">为 AI 回复文字垫一层柔透底板，清晰护眼</div>
          </div>
          <input type="checkbox" data-setting="readingSurface" />
        </div>
      </div>

      <div class="card">
        <h3>一键氛围预设</h3>
        <div id="presetGrid" class="preset-grid"></div>
      </div>

      <div class="card">
        <h3>
          <span>壁纸与细节</span>
          <label class="btn primary" style="cursor:pointer;">
            + 选择图片
            <input id="wpUploadInput" type="file" accept="image/*" style="display:none;" />
          </label>
        </h3>
        <div class="filter-pills" id="wpFilters">
          <button type="button" class="f-pill active" data-filter="all">全部</button>
          <button type="button" class="f-pill" data-filter="light">☀ 浅色</button>
          <button type="button" class="f-pill" data-filter="dark">🌙 深色</button>
          <button type="button" class="f-pill" data-filter="custom">🖼 自选</button>
        </div>
        <div id="wpGrid" class="wp-grid"></div>
        <div id="wpUploadMsg" class="sub-txt" style="margin-top:5px;"></div>

        <details class="advanced">
          <summary><span>📥 拖放 / 本地路径导入</span></summary>
          <div id="wpDropzone" class="dropzone" style="margin-top:8px;">
            拖放图片到此处，或按 <b>Ctrl+V / ⌘V</b> 粘贴截图设为壁纸
          </div>
          <div class="row-actions" style="margin-top:6px;">
            <input id="wpPathInput" type="text" placeholder="或粘贴本地图片路径，如 C:\\Pictures\\bg.jpg" />
            <button id="btnImportPath" type="button" class="btn">导入</button>
          </div>
        </details>

        <details class="advanced">
          <summary><span>🔤 主题字体</span><span id="fontActiveBadge" class="muted" style="font-size:11px;margin-left:auto;">跟随主题</span></summary>
          <div id="fontGrid" class="font-grid" style="margin-top:8px;"></div>
          <div id="fontDescText" class="sub-txt" style="margin-top:6px;line-height:1.45;"></div>
          <div id="customFontRow" class="row-actions" style="display:none;margin-top:7px;">
            <input id="customFontInput" type="text" placeholder="输入本机字体名，如 霞鹜文楷、Maple Mono、PingFang SC" />
            <button id="btnApplyCustomFont" type="button" class="btn primary">应用</button>
          </div>
        </details>

        <details class="advanced">
          <summary><span>🎚️ 构图与画质微调</span></summary>
          <div class="sub-txt" style="margin:8px 0 5px;">构图焦点（人物壁纸推荐「偏上」）</div>
          <div id="segPos" class="seg">
            <button type="button" data-pos="top">偏上构图</button>
            <button type="button" data-pos="center">居中构图</button>
            <button type="button" data-pos="bottom">偏下构图</button>
          </div>
          <div class="slider-row">
            <div class="slider-head"><span>遮罩浓度（越低壁纸越清晰）</span><span id="valScrim">42%</span></div>
            <input id="rngScrim" type="range" min="0" max="90" step="2" value="42" />
          </div>
          <div class="slider-row">
            <div class="slider-head"><span>液态玻璃强度</span><span id="valGlass">78%</span></div>
            <input id="rngGlass" type="range" min="20" max="100" step="2" value="78" />
          </div>
          <div class="slider-row">
            <div class="slider-head"><span>壁纸背景模糊</span><span id="valBlur">0 px</span></div>
            <input id="rngBlur" type="range" min="0" max="20" step="1" value="0" />
          </div>
          <div class="slider-row">
            <div class="slider-head"><span>壁纸亮度</span><span id="valBright">100%</span></div>
            <input id="rngBright" type="range" min="50" max="130" step="2" value="100" />
          </div>
          <div class="slider-row">
            <div class="slider-head"><span>色彩饱和度</span><span id="valSat">108%</span></div>
            <input id="rngSat" type="range" min="60" max="150" step="2" value="108" />
          </div>
        </details>
      </div>
    </section>

    <section id="tab-modules" class="panel">
      <div class="card">
        <h3>
          <span>🧩 功能模块</span>
          <span id="modEnabledCount" class="muted" style="font-size:11px;">2 / 2</span>
        </h3>
        <div id="modToggleList"></div>
      </div>
    </section>

    <section id="tab-ui" class="panel">
      <div class="card">
        <h3>界面语言</h3>
        <div style="margin:2px 0 4px;">
          <div class="sub-txt" style="margin-bottom:5px;">插件自身界面语言</div>
          <div class="seg" id="segUiLang">
            <button type="button" data-uilang="auto">默认</button>
            <button type="button" data-uilang="zh-CN" data-i18n-skip="1">简体中文</button>
            <button type="button" data-uilang="en" data-i18n-skip="1">English</button>
          </div>
        </div>
      </div>
    </section>

    <section id="tab-reveal" class="panel">
      <div class="card">
        <h3>文件右键定位</h3>
        <div class="toggle-row">
          <div>
            <div class="toggle-title">启用文件右键定位（Open in Folder）</div>
            <div class="toggle-sub">覆盖文件胶囊、Markdown 表格、Artifact 与文件树</div>
          </div>
          <input type="checkbox" data-setting="revealEnabled" />
        </div>
        <details class="advanced">
          <summary><span>右键菜单细项设置</span></summary>
          <div class="toggle-row" style="margin-top:6px;">
            <div><div class="toggle-title">识别回复中的行内代码路径</div></div>
            <input type="checkbox" data-setting="revealDetectCodePaths" />
          </div>
          <div class="toggle-row">
            <div><div class="toggle-title">优先使用系统原生右键菜单</div></div>
            <input type="checkbox" data-setting="revealUseNativeMenu" />
          </div>
          <div class="toggle-row">
            <div><div class="toggle-title">显示「用默认程序打开」</div></div>
            <input type="checkbox" data-setting="revealShowOpenFile" />
          </div>
          <div class="toggle-row">
            <div><div class="toggle-title">显示「复制完整路径 / 文件夹路径」</div></div>
            <input type="checkbox" data-setting="revealShowCopyActions" />
          </div>
          <div class="toggle-row">
            <div><div class="toggle-title">显示「在终端中打开此目录」</div></div>
            <input type="checkbox" data-setting="revealShowTerminal" />
          </div>
        </details>
      </div>
    </section>
  </div>
  <script src="/app.js"></script>
</body>
</html>`;
}
