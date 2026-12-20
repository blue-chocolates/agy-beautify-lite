export function resolveUiLanguage(settings) {
  const raw = settings?.uiLanguage;
  if (raw === 'en') return 'en';
  if (raw === 'zh-CN') return 'zh-CN';
  return settings?.autoChinese === false ? 'en' : 'zh-CN';
}

export const UI_EN_EXACT = {
  // ---------------- Header, Status & Tabs ----------------
  '连接中...': 'Connecting...',
  '⚠️ 未检测到 Antigravity 调试端口': '⚠️ Antigravity debug port not detected',
  '请通过带有': 'Please launch Antigravity via a shortcut with',
  '参数的快捷方式启动 Antigravity。': 'flags.',
  '外观': 'Appearance',
  '模块': 'Modules',
  '设置': 'Settings',
  '文件': 'Files',

  // ---------------- Module 1: Appearance & Wallpapers ----------------
  '外观美化模块已禁用': 'Appearance module is disabled',
  '一键启用': 'Enable Now',
  '外观风格': 'Appearance Style',
  '跟随系统': 'System',
  '☀ 浅色': '☀ Light',
  '🌙 深色': '🌙 Dark',
  '浅色': 'Light',
  '深色': 'Dark',
  '💧 液态玻璃': '💧 Liquid Glass',
  '🧊 轻柔磨砂': '🧊 Soft Frosted',
  '■ 纯净实体': '■ Solid Clean',
  '阅读护眼玻璃底板': 'Reading Care Glass Surface',
  '为 AI 回复文字垫一层柔透底板，清晰护眼': 'Adds a soft translucent backdrop behind AI replies for clear reading',
  '一键氛围预设': 'Atmosphere Presets',
  '壁纸与细节': 'Wallpapers & Details',
  '+ 选择图片': '+ Choose Image',
  '全部': 'All',
  '🖼 自选': '🖼 Custom',
  '📥 拖放 / 本地路径导入': '📥 Drop / Local Path Import',
  '拖放图片到此处，或按': 'Drop an image here, or press',
  '粘贴截图设为壁纸': 'to paste a screenshot as wallpaper',
  '或粘贴本地图片路径，如 C:\\Pictures\\bg.jpg': 'Or paste a local image path, e.g. C:\\Pictures\\bg.jpg',
  '导入': 'Import',
  '🔤 主题字体': '🔤 Theme Font',
  '跟随主题': 'Follow Preset',
  '输入本机字体名，如 霞鹜文楷、Maple Mono、PingFang SC': 'Enter a local font name, e.g. Inter, Maple Mono, JetBrains Mono',
  '应用': 'Apply',
  '🎚️ 构图与画质微调': '🎚️ Framing & Quality Tuning',
  '构图焦点（人物壁纸推荐「偏上」）': 'Focal Position ("Top" recommended for portraits)',
  '偏上构图': 'Top',
  '居中构图': 'Center',
  '偏下构图': 'Bottom',
  '遮罩浓度（越低壁纸越清晰）': 'Overlay Opacity (lower = clearer wallpaper)',
  '液态玻璃强度': 'Glass Blur Strength',
  '壁纸背景模糊': 'Wallpaper Backdrop Blur',
  '壁纸亮度': 'Wallpaper Brightness',
  '色彩饱和度': 'Color Saturation',
  '无壁纸': 'No Wallpaper',
  '删除壁纸': 'Delete Wallpaper',

  // ---------------- Modules & Language ----------------
  '🧩 功能模块': '🧩 Feature Modules',
  '界面语言': 'UI Language',
  '插件自身界面语言': 'Plugin Own UI Language',
  '默认': 'Auto',
  '外观与主题美化': 'Appearance & Theme',
  '外观美化': 'Appearance',
  '视觉美化': 'Visuals',
  '深浅色切换、纯净实体/磨砂材质、壁纸与字体排版、阅读护眼底板': 'Light/Dark switch, Solid/Frosted/Glass materials, wallpapers, fonts & reading backdrop',
  '文件右键定位 (打开文件夹 / 终端)': 'File Right-Click Menu (Folder / Terminal)',
  '右键定位': 'Context Menu',
  '文档文件': 'Files',
  '右键对话中生成的文件链接、Artifact 或代码路径，直接打开所在文件夹、复制路径或在终端打开': 'Right-click file pills, Artifacts, or code paths to reveal in folder, copy path, or open in terminal',

  // ---------------- Module 2: Right-Click Reveal ----------------
  '文件右键定位': 'File Right-Click Menu',
  '启用文件右键定位（Open in Folder）': 'Enable File Context Menu (Open in Folder)',
  '覆盖文件胶囊、Markdown 表格、Artifact 与文件树': 'Covers file pills, Markdown tables, Artifacts & file tree',
  '右键菜单细项设置': 'Context Menu Options',
  '识别回复中的行内代码路径': 'Detect inline code paths in replies',
  '优先使用系统原生右键菜单': 'Prefer native OS context menu',
  '显示「用默认程序打开」': 'Show "Open with Default App"',
  '显示「复制完整路径 / 文件夹路径」': 'Show "Copy Full Path / Folder Path"',
  '显示「在终端中打开此目录」': 'Show "Open Folder in Terminal"',

  // ---------------- Fonts, Presets & Built-in Wallpapers ----------------
  '自动匹配当前氛围预设专属字体（赛博→Orbitron/黄油 · 森屿→Garamond/文楷）': 'Auto-matches fonts to active atmosphere preset',
  '原生默认': 'Native Default',
  '保留 Antigravity 原生 Google Sans Flex + Google Sans Code': 'Keeps Antigravity native Google Sans Flex + Google Sans Code',
  '赛博机甲': 'Cyber Mecha',
  'Orbitron / 站酷黄油标题 + Chakra Petch / 思源黑体正文 + Share Tech Mono 代码': 'Orbitron headings + Chakra Petch body + Share Tech Mono code',
  '森屿人文': 'Forest Serif',
  'Cormorant Garamond + 思源宋体标题 + Nunito / 霞鹜文楷正文': 'Cormorant Garamond headings + Nunito body',
  '霞鹜文楷': 'WenKai Screen',
  'Nunito + LXGW WenKai GB Screen 温润清朗屏幕楷体': 'Nunito + LXGW WenKai GB Screen clean rounded serif-kai',
  '书卷衬线': 'Editorial Serif',
  'Cormorant Garamond + 思源宋体 (Noto Serif SC) 纸感排版': 'Cormorant Garamond + Noto Serif editorial typography',
  '极客等宽': 'Geek Mono',
  'JetBrains Mono + 等宽代码终端排版风格': 'JetBrains Mono monospace developer aesthetic',
  '自定义字体': 'Custom Font',
  '手动指定本机已安装的任意中英文字体名称': 'Specify any locally installed font family name',
  '深海液态 · 暗夜': 'Deep Ocean · Dark',
  '深海流光 + 暗夜液态玻璃，沉静高级': 'Deep ocean glow with dark Liquid Glass',
  '液态琉璃 · 浅色': 'Liquid Prism · Light',
  '苹果风浅色液态棱镜，明亮通透': 'Bright translucent Apple-style Liquid Glass',
  'Gemini 星云 · 深空': 'Gemini Aurora · Deep Space',
  '蓝紫星云极光，与星尘滑条浑然一体': 'Blue-violet nebula with deep-space ambience',
  '赛博霓虹 · 夜城': 'Cyberpunk Neon · Night City',
  '霓虹品红与电光青描边、微扫描线与极客终端质感': 'Neon magenta & cyan borders with subtle scanlines',
  '森屿自然 · 浅色': 'Organic Grove · Light',
  '暖米亚麻、鼠尾草绿与柔润大圆角，宁静护眼呼吸感': 'Warm linen & sage green calming palette',
  '纯净原生': 'Clean Native',
  '关闭壁纸与玻璃，保留监控台/模型/汉化': 'No wallpaper or glass; clean native look',
  '纯净无壁纸': 'No Wallpaper',
  '深海流光 · 深色': 'Deep Ocean · Dark',
  '液态棱镜 · 浅色': 'Liquid Prism · Light',
  '晨曦云霞 · 浅色': 'Sunrise Mist · Light',
  'Gemini 星云 · 深色': 'Gemini Aurora · Dark',
  '午夜极客 · 深色': 'Midnight Grid · Dark',
  '赛博夜城 · 深色': 'Cyber Night · Dark',
  '森屿暖林 · 浅色': 'Organic Grove · Light',

  // ---------------- Wallpaper Import Errors ----------------
  '仅支持 jpg / png / webp / gif / svg 图片格式': 'Only jpg / png / webp / gif / svg images are supported',
  '壁纸图片无效或超过 18 MB 大小限制': 'Invalid wallpaper image or exceeds 18 MB limit',
  '找不到该图片文件，请检查路径': 'Image file not found; please check the path',
};

export const UI_EN_PATTERNS = [
  ['^已生效\\s*\\((\\d+)\\)$', '', 'Active ($1)'],
  ['^未开启调试端口$', '', 'No Debug Port'],
];

export function translatePluginUiText(raw, lang = 'en', exactMap = UI_EN_EXACT, patterns = UI_EN_PATTERNS) {
  if (lang !== 'en') return raw;
  const s = String(raw ?? '');
  if (!s || !/[\u3400-\u9fff]/.test(s)) return s;

  const leadMatch = /^(\s*)/.exec(s);
  const trailMatch = /(\s*)$/.exec(s);
  const lead = leadMatch ? leadMatch[1] : '';
  const trail = trailMatch ? trailMatch[1] : '';
  const core = s.slice(lead.length, s.length - trail.length);
  if (!core) return s;

  if (Object.prototype.hasOwnProperty.call(exactMap, core)) {
    return `${lead}${exactMap[core]}${trail}`;
  }

  for (let i = 0; i < patterns.length; i++) {
    const item = patterns[i];
    const re = item._re || (item._re = new RegExp(item[0], item[1] || ''));
    if (re.test(core)) {
      const rep = core.replace(re, item[2]);
      return `${lead}${rep}${trail}`;
    }
  }

  const symMatch = /^([✓✔✕✖⚠⚡🔄🎨🧩📂🚀📌🌐✨📋🔧🔑🎯💡📦📄📁🔍↗↻•·\-–—]+\s*)(.+)$/u.exec(core);
  if (symMatch) {
    const rest = translatePluginUiText(symMatch[2], lang, exactMap, patterns);
    if (rest !== symMatch[2] && !/[\u3400-\u9fff]/.test(rest)) {
      return `${lead}${symMatch[1]}${rest}${trail}`;
    }
  }

  if (core.includes(' · ')) {
    const parts = core.split(' · ').map(p => translatePluginUiText(p, lang, exactMap, patterns));
    return `${lead}${parts.join(' · ')}${trail}`;
  }

  return s;
}

export function applyPluginDomLanguage(
  root,
  lang,
  exactMap,
  patterns,
  origTextMap,
  origAttrMap,
  translateFn,
  lastTextMap = null,
  lastAttrMap = null,
) {
  if (!root || typeof document === 'undefined') return;
  const isEn = lang === 'en';
  const attrs = ['title', 'placeholder', 'aria-label', 'data-tooltip'];
  const skipTags = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA']);

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent) continue;
    if (skipTags.has(parent.tagName)) continue;
    if (parent.closest('[data-i18n-skip]')) continue;
    const cur = node.nodeValue || '';
    if (!origTextMap.has(node) || (lastTextMap && lastTextMap.has(node) && cur !== lastTextMap.get(node))) {
      origTextMap.set(node, cur);
    }
    const orig = origTextMap.get(node);
    const nextVal = isEn ? translateFn(orig, 'en', exactMap, patterns) : orig;
    if (nextVal !== undefined && nextVal !== cur) {
      node.nodeValue = nextVal;
    }
    if (lastTextMap) lastTextMap.set(node, node.nodeValue || '');
  }

  const els = root.querySelectorAll ? root.querySelectorAll('[title],[placeholder],[aria-label],[data-tooltip]') : [];
  for (const el of els) {
    if (el.closest('[data-i18n-skip]')) continue;
    let rec = origAttrMap.get(el);
    if (!rec) {
      rec = {};
      origAttrMap.set(el, rec);
    }
    let lastRec = lastAttrMap ? lastAttrMap.get(el) : null;
    if (lastAttrMap && !lastRec) {
      lastRec = {};
      lastAttrMap.set(el, lastRec);
    }
    for (const attr of attrs) {
      if (!el.hasAttribute(attr)) continue;
      const cur = el.getAttribute(attr) || '';
      if (!(attr in rec) || (lastRec && attr in lastRec && cur !== lastRec[attr])) {
        rec[attr] = cur;
      }
      const orig = rec[attr];
      const nextVal = isEn ? translateFn(orig, 'en', exactMap, patterns) : orig;
      if (nextVal !== undefined && nextVal !== cur) {
        el.setAttribute(attr, nextVal);
      }
      if (lastRec) lastRec[attr] = el.getAttribute(attr) || '';
    }
  }
}
