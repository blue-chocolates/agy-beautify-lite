# AGY Beautify Lite（精简美化版）

基于开源项目 [hongyanmo/agy-beautify](https://github.com/hongyanmo/agy-beautify)（`v2.3.3`）深度精简与定制的 **Antigravity 轻量界面美化插件**（版本号 `0.0.0`，已在 **Antigravity v2.40.0** Windows 桌面端实测通过）。

只保留「**外观美化**」与「**文件右键定位**」两项核心能力，移除其余所有重型后台模块、数据库读写、自动更新与高频空转定时器，做到**低内存占用、零侵入 `app.asar`、100% 可逆**。

---

## 保留功能（仅 2 项）

1. **外观美化**
   - 深色 / 浅色 / 跟随系统配色切换
   - 液态玻璃 / 轻柔磨砂 / 纯净实体（零 `backdrop-filter` 零模糊开销）三种表面材质
   - 内置与自定义壁纸、构图与遮罩微调
   - 阅读护眼玻璃底板、氛围皮肤与主题字体
2. **文件右键定位**
   - 右键对话中的文件胶囊、路径或选区，支持：
     - `打开所在文件夹`
     - `用默认程序打开`
     - `复制完整路径` / `复制文件夹路径`
     - `在终端中打开此目录`

---

## 精简与修复内容

- **极致轻量、性能优先**
  - 永久移除：监控台、SQLite 遥测、左下角配额/状态卡、自动更新、自动压缩 `/compact`、星尘模型滑条、界面自动汉化、外部子代理、飞书/企微远程桥接、免 TUN 代理、Office 预览、冲突检测、快捷方式修复 UI、右下角操作提示 toast、插件日志及 `~/.gemini/antigravity/sidecar_data/agy-beautify` 目录生成。
  - **事件驱动 + 60 秒低频兜底**：监听 CDP `Runtime.executionContextCreated` 事件毫秒级响应整页刷新，断连即时 2.5s 快速重连，已连上稳态下仅保留 60 秒低频兜底（零 `MutationObserver`/`ResizeObserver`、已移除 600ms 自重载轮询）。
  - **词库大幅瘦身**：裁剪 `ui_i18n.mjs` 残留词条（体积减少 ~87.5%），仅保留当前 2 个模块的翻译。
- **全站视觉与交互细节修复（零模糊开销）**
  - **根变量统一美化**：通过 `:root` 与 Tailwind v4 `--color-*` 根变量桥接，以 O(1) 零额外选择器开销统一美化**设置界面、底栏全部弹出菜单（模型选择/权限/添加上下文）、上下文与用量弹窗、全站悬停气泡（`.compact-tooltip`）、右上角概览弹窗**以及**长列表浮动/原生滚动条**；纯净实体模式下全部强制 `backdrop-filter: none`，零 GPU 高斯模糊开销。
  - **修复阅读护眼玻璃底板**：完整覆盖全部 AI 回复（含中间思考回复与最终回复），零双层套框、不误伤折叠按钮。
  - **去除输入框外侧黑边**：彻底清除 Antigravity 原生 `.surface-composer` 上的 Onyx 4px 深黑外环阴影，适配常规与悬浮输入框。
  - **启动自动收起右侧面板**：启动 Antigravity 时若右侧 `AGY Beautify` 面板自动弹出，执行一次性自动收起（手动点击可随时展开，稳态 0 定时器）。
  - **右键菜单文案精简**：首项简化为 `打开所在文件夹`（移除多余英文括号）。
- **零修改客户端本体**
  - 不拆包、不改动 `app.asar`，禁用或删除插件即可完全恢复官方原生界面。

---

## 目录结构

```text
.
├── README.md                  # 项目说明（本文件）
├── LICENSE                    # MIT 开源协议（保留原项目署名）
├── .gitignore
├── plugin.json
├── DOM_BASELINE.md            # Antigravity v2.40.0 DOM 锚点基准与升级自检手册
└── sidecars/
    └── beautify_hub/          # 精简后的 11 个核心运行文件
        ├── injector.mjs
        ├── logo.svg
        ├── loopback_fetch.mjs
        ├── path_utils.mjs
        ├── raw_fs.mjs
        ├── server.mjs
        ├── settings.mjs
        ├── sidecar.json
        ├── ui_html.mjs
        ├── ui_i18n.mjs
        └── ui_script.mjs
```

---

## 安装与使用

1. **安装插件**  
   直接克隆本仓库到 Antigravity 插件目录（或下载压缩包解压至该目录）：
   - Windows（PowerShell）：
     ```powershell
     git clone https://github.com/blue-chocolates/agy-beautify-lite.git "$env:USERPROFILE\.gemini\config\plugins\agy-beautify"
     ```
   - macOS / Linux：
     ```bash
     git clone https://github.com/blue-chocolates/agy-beautify-lite.git ~/.gemini/config/plugins/agy-beautify
     ```

2. **创建带调试端口的启动快捷方式**  
   复制一份 Antigravity 桌面快捷方式，右键 **属性 → 目标**，在原程序路径末尾空一格追加：
   ```text
   --remote-debugging-port=0 --remote-debugging-address=127.0.0.1
   ```
   > 使用 `port=0` 会由系统自动分配空闲高端口，避免与 `chrome-devtools` MCP 等调试工具抢占固定端口（如 9222）。

3. **启动并启用**  
   彻底退出 Antigravity 后，通过上述快捷方式重新启动，在插件管理页确认 **AGY Beautify** 已启用即可。  
   > **提示**：由于已移除 600ms 热重载监听，若你自行修改了 `sidecars/beautify_hub/*.mjs` 代码，请在插件页将 `AGY Beautify` **关闭再重新开启一次**（或重启 Antigravity）使改动生效。

---

## Antigravity 更新后的兼容自检

仓库内置了 [DOM_BASELINE.md](DOM_BASELINE.md)，记录了当前宿主版本的真实 DOM 锚点、计算样式基线与一键纯只读 CDP 巡检脚本。

以后 Antigravity 客户端更新后，若发现样式错位、黑边复发或右键失效：
1. 先确认是否通过带调试参数的快捷方式启动（官方自动更新后重启的进程通常不带调试参数）；
2. 直接让 Antigravity 读取 `~/.gemini/config/plugins/agy-beautify/DOM_BASELINE.md`，即可按内置巡检脚本自动定位并修复因官方改版导致的 DOM/CSS 漂移。

---

## 致谢与开源协议

- 本项目基于 [hongyanmo/agy-beautify](https://github.com/hongyanmo/agy-beautify) 进行精简与定制，感谢原作者的出色工作。
- 遵循原项目 **MIT License**，完整协议见 [LICENSE](LICENSE)。
