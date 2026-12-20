# AGY Beautify（精简版）宿主 DOM 基准与升级自检手册

> 本文档记录 **Antigravity v2.40.0** 正常生效时的真实页面 DOM 结构、关键选择器、计算样式基线与巡检脚本。  
> **用法**：以后 Antigravity 更新后，直接对 AGY 说：  
> 「读一下 `~/.gemini/config/plugins/agy-beautify/DOM_BASELINE.md`，按里面的基准巡检当前版本页面并修复失效项。」

---

## 1. 基准元数据与插件约束红线

- **基准宿主版本**：`Antigravity v2.40.0`（Windows 桌面端，Electron）
- **采样日期**：`2026-12-18`
- **桌面调试启动入口**：带调试参数的快捷方式（如桌面 `Antigravity-beautify.lnk`）
  - 启动参数：`--remote-debugging-port=0 --remote-debugging-address=127.0.0.1`
- **CDP 端口文件**：`%APPDATA%\Antigravity\DevToolsActivePort`（Windows）
- **本地页面 Origin 发现机制**：读取 `daemon/hub_<port>.json`（`v2.40.0+` 主页面走 `http://127.0.0.1:<httpPort>`，旧版兼容 `https://127.0.0.1:<httpsPort>`）
- **当前插件清单**（`version: "0.0.0"`，仅保留**外观美化**与**文件右键定位**两项能力）：
  - `plugin.json`
  - `DOM_BASELINE.md`（本文件）
  - `sidecars/beautify_hub/`（11 个文件）：
    - `injector.mjs`、`server.mjs`、`settings.mjs`、`sidecar.json`
    - `ui_html.mjs`、`ui_i18n.mjs`、`ui_script.mjs`、`logo.svg`
    - `loopback_fetch.mjs`、`path_utils.mjs`、`raw_fs.mjs`

### 修复红线（后续维护严禁破坏的已有定制）

1. **绝不修改 `app.asar`**：全部通过 CDP 注入样式与事件监听实现，保持 100% 无侵入、可逆。
2. **保持永久禁用的模块与产物**：自动更新、SQLite/telemetry、监控台、左下角配额/状态卡、自动压缩 `/compact`、外部子代理、飞书/企微远程桥接、免 TUN 代理、Office 预览、冲突检测、快捷方式修复 UI、右下角打开/复制 toast 提示、插件日志文件以及 `~/.gemini/antigravity/sidecar_data/agy-beautify` 目录生成。
3. **保持零常驻空转**：不引入 `MutationObserver`、`ResizeObserver` 或高频轮询定时器；CDP 注入采用「事件驱动（`Runtime.executionContextCreated` 毫秒级响应整页刷新，`ws.onclose` 即时触发 2.5s 快速重连）+ 已连上后 60 秒低频兜底」；已移除 600ms 自重载监听，修改 `beautify_hub/*.mjs` 后需在插件页关闭再开启一次 `AGY Beautify`（或重启 Antigravity）生效。
4. **保留已定制细节**：
   - `plugin.json` 版本号保持 `0.0.0`，描述保留精简版说明；
   - 文件右键菜单首项文案保持为 `打开所在文件夹`（不带 `(Open in Folder)`）；
   - 输入框外层 `.surface-composer` 无黑色外环阴影；
   - 启动时若右侧 `AGY Beautify` 面板自动展开，一次性自动收起，但保留手动点击展开的能力。

---

## 2. Antigravity v2.40.0 实测 DOM 锚点基准表

以下数据均通过本机 CDP 对运行中的 `Antigravity v2.40.0` 对话页实测采样获得，核心注入逻辑位于 `sidecars/beautify_hub/injector.mjs`。

### 2.1 根主题类与页面外壳

| 锚点 / 选择器 | v2.40.0 实测状态 | 用途与失效影响 | `injector.mjs` 对应区段 |
|---|---|---|---|
| `html` | `class="overlay-scrollbars dark dark-theme theme-dark"`，`style.colorScheme="dark"` | `isHostDark()` 读取原生深浅色；同步 `data-agy-beautify-theme` | 主题探测与 `syncBodyThemeClasses` |
| `body[data-agy-theme]` | 命中 `1`（`class="theme-standalone dark dark-theme theme-dark"`） | 宿主主题根标识，用于覆盖原生 `compiled_tailwind.css` | Section 1 / 2 / 4 |
| `#root` | 命中 `1` | 设为 `position: relative; z-index: 1; background: transparent` 以透出壁纸层 `#agy-beautify-wallpaper-layer` | Section 2 |
| `.agy-shell`、`.agy-inset-shell`、`.agy-sheet`、`.agy-sheet[data-sheet-inset]`、`[data-main-content-body]` | 均命中 `1` | 透底容器与内嵌边线柔化；任一改名会导致大块不透明底色盖住壁纸 | Section 2 |
| `[data-testid="window-controls-reserve"]` 与右上角 `bg-[var(--shell-canvas)]` 容器 | 均命中 `1`（顶栏右侧共 2 处） | 宿主在 `.agy-shell` / `.agy-inset-shell` 上重绑定 `--shell-canvas: var(--shell)`；有壁纸时必须在深色模式及壳层容器上将 `--shell` 与 `--shell-canvas` 覆写为 `transparent`，否则右上角会出现不透明黑底块 | Section 1 / 2 |
| `[data-testid="conversation-view"][data-cascade-id]` | 命中 `1` | 对话主区域透底及读取当前会话 ID | Section 2 / `readConversationId` |
| `.absolute.bottom-0.z-10.pointer-events-none` | 命中 `1` | 清除输入框上方原生黑白渐变遮罩条 | Section 2 |
| `.shrink-0.flex.bg-sidebar`、`[data-testid="title-menu-bar"]` | v2.40.0 独立桌面窗实测为 `0` | 历史/特定视图兼容选择器，为 `0` 属正常，不算异常 | Section 3 / `syncTitleBarOverlay` |

### 2.2 左侧边栏

| 锚点 / 选择器 | v2.40.0 实测状态 | 用途与失效影响 | `injector.mjs` 对应区段 |
|---|---|---|---|
| `[data-testid="sidebar-split"]` | 命中 `1` | 左侧栏分割容器根锚点 | Section 3 / 5 |
| `[data-testid="sidebar-split"] > div:first-child .bg-sidebar.h-full` | 命中 `1` | 左侧栏背景/材质着色；失效会导致左侧栏不跟随主题材质 | Section 3 / 5 |
| `[data-testid="conversation-list-sidebar"]` | 命中 `1` | 对话列表区域透底 | Section 2 |
| `[data-testid="conversation-row-sidebar"]` | 命中 `≥1`（选中态 `[data-selected="true"]` 命中 `1`） | 当前会话高亮背景 | Section 1 / 3 / 5 |

### 2.3 输入框（Composer）与「无外侧黑边」基准

- **DOM 节点层级**：
  `[data-testid="agent-input-box"]` → `.surface-composer` → `.surface-composer-card` → `.agy-composer-footer`
- **隐蔽回归高危点**：
  Antigravity 原生 `compiled_tailwind.css` 在以下选择器上加了 4px 深黑外环 + 5px 细外框阴影：
  - `body[data-agy-theme] .surface-composer`
  - `body[data-agy-theme].dark .surface-composer`
  - `body[data-agy-theme] .agy-floating-composer-pill.surface-composer`
  - `body[data-agy-theme] .agy-floating-composer-expanded .surface-composer`
  - 原生规则特征：`box-shadow: ... 0 0 0 4px var(--onyx-frame, #0D0D11), 0 0 0 5px rgb(255 255 255 / 0.065) ...`
- **期望计算样式基线**：
  - `.surface-composer`：`backgroundColor === "rgba(0, 0, 0, 0)"`、`border` 宽度 `0px`、`boxShadow === "none"`、`padding === "0px"`
  - `.surface-composer-card`（纯净实体暗色示例）：`backgroundColor === "rgb(22, 30, 49)"`、`borderRadius === "20px"`、自身单层细边与柔和阴影
- **原生底栏浮层菜单、全局提示气泡与概览弹窗锚点**：
  - 根变量桥接：`:root, html, body` 统一覆写 `--background` / `--content` / `--sidebar` / `--sidebar-secondary` / `--sidebar-muted` / `--card` / `--card-border` / `--border` / `--secondary` / `--muted` / `--glass` / `--glass-border` / `--onyx-raised` 并桥接 Tailwind v4 的 `--color-background` / `--color-sidebar*` / `--color-card*` / `--color-border` / `--color-secondary` / `--color-muted`，使设置弹窗、插件/自动化页及全站浮层、气泡与卡片零额外选择器开销一次继承主题配色；
  - 触发按钮：`button[data-testid="add-context-button"]`、`button[data-testid="model-selector-trigger"]`、`button[data-testid="permissions-selector-trigger"]`、`button[data-testid="context-usage-indicator"]`、`button[data-testid="toggle-overview-panel"]`
  - 浮层锚点：`.agy-overlay.surface-glass`（底栏菜单与上下文/用量弹窗）、`.compact-tooltip`（全站悬停提示气泡）、`.animate-overview-panel.bg-card`（右上角概览弹窗）；均为 O(1) 类选择器、零 `:has()` 开销，纯净实体模式下强制 `backdrop-filter: none`。上下文面板内部锚点为 `[data-testid="context-usage-panel"]`、`[role="img"]` 与 `.bg-foreground/70` / `.bg-foreground/40`。
  - 滚动条锚点：长列表浮动滚动条滑块 `[data-testid="overlay-scrollbar-thumb"]`（悬停/拖拽态由父级 `[data-testid="overlay-scrollbar"][data-expanded/hovered/dragging="true"]` 触发）与原生滚动条 `[data-native-scrollbar]` / `.md-table-scroll` / 代码块 `pre`。

### 2.4 对话消息、阅读护眼玻璃底板与防溢出

- **用户消息气泡**：`[data-testid="user-message-bubble"]` / `.agy-user-bubble`
- **AI 中间回复**：`[data-testid="planner-response-text"]`
- **AI 最终回复实测 DOM 结构树（v2.40.0）**：
  ```text
  div[data-testid="agent-response"]
    ├─ h6.sr-only
    ├─ div
    │   ├─ div.relative > button[data-testid="worked-for-collapsible"]
    │   └─ div.px-2.py-1
    │       └─ div.contents
    │           └─ div.text-base.leading-relaxed.select-text...   (注意：不使用 .prose 或 .markdown-body)
    └─ div[data-testid="turn-cards-container"]
        └─ div[data-testid="changed-files-card"]
            └─ div[data-testid="changed-files-card-header"]
  ```
- **统一护眼底板选择器 `replyCardSel`（`injector.mjs`）**：
  ```css
  [data-testid="planner-response-text"],
  [data-testid="agent-response"] div.px-2.py-1:not([data-testid="planner-response-text"]):not(:has([data-testid="planner-response-text"])):has(> .contents > .select-text, > .select-text, > .prose, > .markdown-body),
  [data-testid="agent-response"] > div:has(> .prose, > .markdown-body)
  ```
  - **校验标准**：应同时框住中间回复与最终回复、`nested === 0`（不出现卡片套卡片）、不误伤 `worked-for-collapsible` / `tool-group-collapsible` 折叠按钮。
- **折叠链接与表格防溢出锚点**：
  - 折叠链接：`[data-testid="tool-group-collapsible"]`、`[data-testid="worked-for-collapsible"]`
  - 卡片与表格：`[data-testid="changed-files-card"]`、`[data-testid="changed-files-card-header"]`、`.artifact-card`、`[data-testid="step-plan"]`、`.md-table-host`、`.md-table-scroll`、`.agy-md-table`

### 2.5 右侧辅助栏与启动自动收起

| 锚点 / 选择器 | v2.40.0 实测状态 | 用途与说明 |
|---|---|---|
| `button[data-testid="toggle-aux-sidebar"]` | 命中 `1`（`aria-expanded="true" \| "false"`） | 启动自动收起时点击的开关按钮 |
| `[data-testid="side-panel-tab-strip-scroller"]` | 命中 `1` | 监听手动点击事件，用户手动操作后立即取消启动收起守护 |
| `.agy-inset-shell [data-side-panel-body]` | 命中 `1` | 右侧辅助栏背景与材质样式 |
| `.agy-inset-shell [data-side-panel-strip]` | 命中 `1` | 右侧辅助栏顶部标签条样式 |
| `iframe[data-testid="sidecar-iframe"][title="AGY Beautify"]` / `[src^="plugin://agy-beautify"]` | 折叠态可为 `0` 或 `0x0`；展开态宽/高 > `40px` | 仅当检测到 AGY Beautify 面板可见时才触发一次点击收起 |

- **守护机制**：`startStartupAuxGuard()` 使用 `sessionStorage` 键 `__agyBeautifyStartupAuxCollapsed`，仅在页面启动 `45s` 内最多轮询 `15s`（`150ms` 间隔），触发收起、手动点击或超时后立即清理所有定时器与监听器（稳态 0 定时器）。

### 2.6 文件右键定位与宿主原生 API

- **文件胶囊节点（v2.40.0 实测）**：`<button class="... inline-pill ..." data-uri="file:///...">`（带有 `__reactFiber$`）；此外还兼容 `a[href^="file:"]`、`data-path`/`data-file`/`data-filepath`、`title`、行内 `code` 路径与选区路径。
- **宿主原生 API**：
  - `window.electronNative?.showContextMenu`：期望 `true`（不可用时自动降级到 Shadow DOM 自绘菜单 `showFallbackMenu`）
  - `window.electronNative?.setTitleBarOverlay`：期望 `true`（同步 Windows 标题栏窗口控制按钮透明底色与图标色）

---

## 3. Antigravity 更新后一键巡检与修复 SOP

### Step 1：先排查最常见的「调试端口丢失」

Antigravity 自动更新后重启的进程通常不带调试参数，表现为美化全部消失：
1. 彻底退出 Antigravity，重新双击带调试参数的快捷方式（如 `Antigravity-beautify.lnk`）启动；
2. 确认 `%APPDATA%\Antigravity\DevToolsActivePort` 文件存在且时间戳为最新；
3. 若仍未生效，执行下方 Step 2 巡检脚本检查 `runtimeInjected` 是否为 `true`。

### Step 2：一键纯只读 CDP 巡检脚本（PowerShell）

在 PowerShell 7（`pwsh`）中执行以下**纯只读**脚本（不修改任何文件、不联网），自动对比当前页面与本基准并输出 `PASS / WARN`：

```powershell
@'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const pluginRoot = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'agy-beautify');
const { loopbackFetch } = await import(
  pathToFileURL(path.join(pluginRoot, 'sidecars', 'beautify_hub', 'loopback_fetch.mjs')).href
);

const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const portFile = path.join(appData, 'Antigravity', 'DevToolsActivePort');
if (!fs.existsSync(portFile)) {
  console.log('FAIL: DevToolsActivePort 不存在，请先用 Antigravity-beautify.lnk 重启');
  process.exit(1);
}
const port = Number(fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0]);
const res = await loopbackFetch(`http://127.0.0.1:${port}/json/list`);
const targets = await res.json();
const page = targets.find(t => t.type === 'page' && /127\.0\.0\.1|localhost/.test(t.url || '') && !/sidecar/i.test(t.url || ''));
if (!page) {
  console.log('FAIL: 未找到 Antigravity 主页面 target');
  process.exit(1);
}

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

const expr = `(() => {
  const q = s => document.querySelectorAll(s);
  const replyCardSel = '[data-testid="planner-response-text"], [data-testid="agent-response"] div.px-2.py-1:not([data-testid="planner-response-text"]):not(:has([data-testid="planner-response-text"])):has(> .contents > .select-text, > .select-text, > .prose, > .markdown-body), [data-testid="agent-response"] > div:has(> .prose, > .markdown-body)';
  const cards = [...q(replyCardSel)];
  const nested = cards.filter(el => cards.some(other => other !== el && other.contains(el))).length;
  const falseCollapsible = cards.filter(el => el.matches('[data-testid="worked-for-collapsible"], [data-testid="tool-group-collapsible"]') || el.querySelector(':scope > [data-testid="worked-for-collapsible"]')).length;
  const composer = document.querySelector('.surface-composer');
  const composerCs = composer ? getComputedStyle(composer) : null;
  const checks = {
    runtimeInjected: !!globalThis.__agyBeautifyRuntime,
    wallpaperStyleMounted: !!document.getElementById('agy-beautify-wallpaper-style'),
    shellAnchorsOk: q('body[data-agy-theme]').length > 0 && q('.agy-shell').length > 0 && q('[data-main-content-body]').length > 0,
    sidebarAnchorsOk: q('[data-testid="sidebar-split"] > div:first-child .bg-sidebar.h-full').length > 0,
    composerPresent: !!composer && q('.surface-composer-card').length > 0,
    composerNoOuterShadow: composerCs ? (composerCs.boxShadow === 'none' && composerCs.backgroundColor === 'rgba(0, 0, 0, 0)') : false,
    replyCardsMatched: cards.length,
    replyCardsNestedZero: nested === 0,
    replyCardsNoFalseCollapsible: falseCollapsible === 0,
    agentResponseCount: q('[data-testid="agent-response"]').length,
    plannerResponseCount: q('[data-testid="planner-response-text"]').length,
    auxTogglePresent: q('button[data-testid="toggle-aux-sidebar"]').length > 0,
    filePillCount: q('[data-uri], a[href^="file:"]').length,
    electronNativeMenu: typeof window.electronNative?.showContextMenu === 'function',
    electronTitleBarApi: typeof window.electronNative?.setTitleBarOverlay === 'function',
  };
  return {
    checks,
    composerDetail: composerCs ? { bg: composerCs.backgroundColor, border: composerCs.border, shadow: composerCs.boxShadow } : null,
  };
})()`;

ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }));
const msg = await new Promise((resolve) => {
  ws.addEventListener('message', (e) => {
    const d = JSON.parse(String(e.data));
    if (d.id === 1) resolve(d);
  });
});
ws.close();

const val = msg.result?.result?.value;
console.log(JSON.stringify(val, null, 2));
'@ | node --input-type=module
```

### Step 3：异常现象与修复定位对照表

| 异常现象 | 巡检对应字段 | 排查与修复位置（`sidecars/beautify_hub/injector.mjs`） |
|---|---|---|
| 整个界面无任何美化 | `runtimeInjected: false` | 先确认是否用 `Antigravity-beautify.lnk` 启动；若端口正常但未注入，检查 `createComposerOriginResolver()` 中 `hub_<port>.json` 与页面 URL 协议是否变化 |
| 壁纸被大片纯色挡住 | `shellAnchorsOk: false` | 查新版 `#root` → 主内容区容器类名，更新 Section 2 透底选择器列表 |
| 左侧边栏未套用材质 | `sidebarAnchorsOk: false` | 查新版左侧栏容器类名，更新 Section 3/5 中 `[data-testid="sidebar-split"]` 相关选择器 |
| 输入框再次出现外侧黑边 | `composerNoOuterShadow: false` | 遍历 `document.styleSheets` 查 `.surface-composer` 或其新父节点上的 `box-shadow` / `border`，更新 Section 3 & Section 4 覆盖规则 |
| AI 最终回复没有护眼底板或出现双层套框 | `replyCardsMatched < agentResponseCount` 或 `replyCardsNestedZero: false` | 采样新版 `[data-testid="agent-response"]` 子树，更新 `replyCardSel`（约 L690） |
| Markdown 宽表格撑破卡片 | 目测溢出 | 检查新版表格容器类名（原 `.md-table-host` / `.md-table-scroll`），更新 Section 4 表格防溢出规则 |
| 右键文件链接无菜单 | `filePillCount === 0` 或 `resolveFileFromTarget` 返回空 | 采样新版文件链接元素属性与 React Fiber 字段，更新 `resolveFileFromTarget()` 与 `findPathInFiber()` |
| 启动时右侧插件面板又自动弹出 | `auxTogglePresent: false` 或 iframe 选择器失配 | 检查新版右侧栏开关按钮 `data-testid`、`aria-expanded` 与 `iframe[data-testid="sidecar-iframe"]` 属性，更新 `tryCollapseStartupAux()` |

### Step 4：修复后收尾流程

1. 运行语法检查：`node --check "$HOME\.gemini\config\plugins\agy-beautify\sidecars\beautify_hub\injector.mjs"`（必须退出码 `0`）。
2. 在 Antigravity 插件页将 `AGY Beautify` **关闭再重新开启一次**（或重启 Antigravity），再跑一遍 Step 2 巡检脚本确认全部 `PASS`。
3. 若新版 Antigravity 改变了 DOM 锚点或版本号，同步更新本 `DOM_BASELINE.md` 中的基准版本号与选择器表，以便下次升级继续使用。
