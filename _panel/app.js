'use strict';
/* 贴标自提 · 文件管理面板 —— 前端逻辑（原生 JS，无依赖） */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));

const PATHS = {
  box: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
  layers: '<path d="M12 3 3 8l9 5 9-5-9-5z"/><path d="m3 13 9 5 9-5M3 17.5l9 5 9-5"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  file: '<path d="M6 2h8l4 4v16H6z"/><path d="M14 2v5h4"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6"/><path d="M20 4v7h-7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1 1-1.1 1.8M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 18v1a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-1"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  sort: '<path d="M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  edit: '<path d="M4 20h4l11-11a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m14 6 4 4"/>',
  eye: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
  move: '<path d="M5 9h9M11 5l4 4-4 4"/><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 9v5M12 17h.01"/>',
  restore: '<path d="M4 11a8 8 0 1 1 2.3 6"/><path d="M4 4v7h7"/>',
  db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  columns: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16"/>',
  folderopen: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v1"/><path d="M3 9h17l-2 9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  today: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M11 14l2 2 3-4"/>',
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[n] || PATHS.file}</svg>`;
function injectIcons() { $$('[data-icon]').forEach(el => { if (!el.children.length) el.innerHTML = icon(el.dataset.icon); }); }

const KINDS = [
  { k: 'all', label: '全部文件', color: '#8b95a7' },
  { k: '贴标文件', label: '商品贴标', color: '#2f6bff' },
  { k: '箱唛', label: '箱唛', color: '#d98a0b' },
  { k: '面单', label: '快递面单', color: '#7351c9' },
  { k: '其他', label: '其他文件', color: '#8a94a6' },
];
const TAGCLS = { '贴标文件': 'label', '箱唛': 'mark', '面单': 'waybill', '其他': 'other' };
const IMG_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'];
const TXT_EXT = ['txt', 'csv', 'json', 'log', 'md'];

/* ---------- 本地偏好：目录展开 / 列宽 / 列顺序 / 排序 / 搜索框宽度（刷新不重置） ---------- */
const LS_TREE = 'panel.tree.expanded';
const LS_COLS = 'panel.colWidths';
const LS_ORDER = 'panel.colOrder';
const LS_HIDDEN = 'panel.colHidden';
const LS_SORT = 'panel.sort';
const LS_SEARCHW = 'panel.searchWidth';
const LS_STATS = 'panel.statsOpen';
const COL_KEYS = ['check', 'name', 'dir', 'kind', 'size', 'time', 'ops'];
/** 表头点击排序：列 key → 排序 key（勾选列与操作列不参与） */
const COL_SORT = { name: 'name', dir: 'folder', kind: 'kind', size: 'size', time: 'mtime' };
const DEFAULT_COLS = { check: 3, name: 34, dir: 15, kind: 9, size: 8, time: 14, ops: 17 };
const DEFAULT_ORDER = COL_KEYS.slice();
function loadExpanded() {
  try { return new Set(JSON.parse(localStorage.getItem(LS_TREE) || "[]")); } catch { return new Set(); }
}
function saveExpanded() {
  try { localStorage.setItem(LS_TREE, JSON.stringify(Array.from(S.expanded))); } catch {}
}
function loadCols() {
  try {
    const saved = JSON.parse(localStorage.getItem(LS_COLS) || "{}");
    const out = Object.assign({}, DEFAULT_COLS);
    for (const k of COL_KEYS) if (Number(saved[k]) >= 3) out[k] = Number(saved[k]);
    return out;
  } catch { return Object.assign({}, DEFAULT_COLS); }
}
function saveCols() { try { localStorage.setItem(LS_COLS, JSON.stringify(S.colWidths)); } catch {} }
function normalizeOrder(saved) {
  const out = Array.isArray(saved) ? saved.filter(k => COL_KEYS.includes(k)) : [];
  for (const k of COL_KEYS) if (!out.includes(k)) out.push(k);
  // 勾选列固定最左，其余列（含「操作」）按保存顺序，允许自由换位
  return ['check', ...out.filter(k => k !== 'check')];
}
function loadOrder() { try { return normalizeOrder(JSON.parse(localStorage.getItem(LS_ORDER) || '[]')); } catch { return DEFAULT_ORDER.slice(); } }
function saveOrder() { try { localStorage.setItem(LS_ORDER, JSON.stringify(S.colOrder)); } catch {} }
function loadHidden() {
  try { return (JSON.parse(localStorage.getItem(LS_HIDDEN) || '[]')).filter(k => COL_KEYS.includes(k) && k !== 'check' && k !== 'name'); }
  catch { return []; }
}
function saveHidden() { try { localStorage.setItem(LS_HIDDEN, JSON.stringify(S.hiddenCols)); } catch {} }
/** 当前可见列（勾选列与文件名列固定显示） */
function visibleCols() { return S.colOrder.filter(k => !S.hiddenCols.includes(k)); }
function loadSort() {
  try {
    const s = JSON.parse(localStorage.getItem(LS_SORT) || '{}');
    // 默认按修改时间升序（与列表截图一致：最近同步的排在最前）
    return { sort: ['name','mtime','size','folder','kind'].includes(s.sort) ? s.sort : 'mtime', sortDir: s.sortDir === -1 ? -1 : 1 };
  } catch { return { sort: 'mtime', sortDir: 1 }; }
}
function saveSort() { try { localStorage.setItem(LS_SORT, JSON.stringify({ sort: S.sort, sortDir: S.sortDir })); } catch {} }
function loadSearchWidth() {
  const n = Number(localStorage.getItem(LS_SEARCHW));
  return Number.isFinite(n) && n >= 180 && n <= 900 ? n : 320;
}
function saveSearchWidth() { try { localStorage.setItem(LS_SEARCHW, String(S.searchWidth)); } catch {} }
function loadStatsOpen() { try { return localStorage.getItem(LS_STATS) === '1'; } catch { return false; } }
function saveStatsOpen() { try { localStorage.setItem(LS_STATS, S.statsOpen ? '1' : '0'); } catch {} }

const savedSort = loadSort();
const S = {
  items: [], root: '', folder: '', kind: 'all', keyword: '',
  sort: savedSort.sort, sortDir: savedSort.sortDir, view: 'list', selected: new Set(),
  previewPath: null, connected: false, lastSync: 0, selfActionUntil: 0,
  expanded: loadExpanded(), colWidths: loadCols(), colOrder: loadOrder(), hiddenCols: loadHidden(), searchWidth: loadSearchWidth(),
  statsOpen: loadStatsOpen(),
};

/** 只有「编码形态」的输入才启用 SKU / 货号 / 条码检索，避免搜索 sku 这类普通词误命中全部箱唛 */
function isCodeQuery(k) {
  const s = String(k || '').trim();
  if (!s) return false;
  return /^\d{6,}$/.test(s) || /^\d{6,}-\d{1,3}$/.test(s) || /^SKC\d{6,}$/i.test(s) || /^[A-Za-z]{2,6}(?:-[A-Za-z0-9]{1,6}){1,5}$/.test(s);
}
/** 编码匹配：支持 509802484871-1 这类「长数字-短后缀」，PDF 内文里通常只有 509802484871 */
function codeMatch(code, query) {
  const c = String(code || '').toLowerCase();
  const q = String(query || '').toLowerCase().trim();
  if (!q) return false;
  if (c.includes(q)) return true;
  const m = q.match(/^(\d{6,})-\d{1,3}$/);
  return m ? c.includes(m[1]) : false;
}

/* ---------------- 工具 ---------------- */
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtSize(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB'; }
function fmtTime(ms) { const d = new Date(ms), p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; }
function hhmmss(ms) { const d = new Date(ms), p = x => String(x).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; }
function base(p) { return p.split('/').pop(); }
function parentOf(p) { const a = p.split('/'); a.pop(); return a.join('/'); }
function encPath(p) { return p.split('/').map(encodeURIComponent).join('/'); }
function extOf(n) { return (n.split('.').pop() || '').toLowerCase(); }
function kindOf(n) {
  if (/箱唛|箱麦|唛头|外箱标|箱标|箱贴/.test(n)) return '箱唛';
  if (/面单|快递单|物流单|快递|运单|面单/.test(n)) return '面单';
  if (['pdf', ...IMG_EXT, ...TXT_EXT, 'doc', 'docx', 'xls', 'xlsx'].includes(extOf(n))) return '贴标文件';
  return '其他';
}
function badgeOf(n) {
  const e = extOf(n);
  if (e === 'pdf') return { text: 'PDF', cls: '' };
  if (IMG_EXT.includes(e)) return { text: e.toUpperCase().slice(0, 4), cls: 'img' };
  if (['doc', 'docx', 'xls', 'xlsx', 'txt', 'csv'].includes(e)) return { text: e.toUpperCase().slice(0, 4), cls: 'doc' };
  return { text: (e || 'FILE').toUpperCase().slice(0, 4), cls: 'other' };
}
function findItem(p) { return S.items.find(i => i.path === p); }
/** 点击「所在目录」：左侧目录树展开父级并定位高亮到该目录 */
function revealFolder(folder) {
  folder = folder || "";
  if (folder) {
    const parts = folder.split("/");
    for (let i = 1; i < parts.length; i++) S.expanded.add(parts.slice(0, i).join("/"));
  }
  saveExpanded();
  S.folder = folder;
  S.selected.clear();
  renderAll();
  requestAnimationFrame(() => {
    const el = $$("#folderTree [data-folder]").find(x => x.dataset.folder === folder);
    if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}
/**
 * 从编码数组里挑「主 SKU」（点 PDF 图标复制的就是它）：
 *   - 箱唛：含 SKC 号 → 取 SKC 后面的纯数字（如 SKC5767373935954 → 5767373935954）
 *   - 标签：无 SKC   → 取左下角那串长数字条码（≥10 位）
 *   - 兜底：字母货号 / 第一个编码
 */
function pickPrimarySku(codes) {
  const list = (codes || []).filter(Boolean).map(String);
  if (!list.length) return '';
  const skc = list.find(c => /^SKC\d{6,}$/i.test(c));
  if (skc) return skc.replace(/^SKC/i, '');
  const nums = list.filter(c => /^\d{10,}$/.test(c));
  if (nums.length) return nums[nums.length - 1]; // 取最靠近左下角 Made In China 的那串
  const sku = list.find(c => /^[A-Z]{2,6}(?:-[A-Z0-9]+){1,4}$/.test(c));
  if (sku) return sku;
  return list[0];
}
/** 点击 PDF 徽标：复制该 PDF 内文的主 SKU 到剪贴板并提示 */
function copyPdfSku(p) {
  const item = findItem(p);
  const code = item ? pickPrimarySku(item.codes) : '';
  if (!code) { toast('这个 PDF 里没有识别到 SKU / 货号', 'warn'); return; }
  const done = () => toast(`已复制 SKU：${code}`, 'ok');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).then(done).catch(() => fallbackCopy(code, done));
  } else fallbackCopy(code, done);
}
function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); done(); }
  catch { toast('复制失败，请手动选择', 'err'); }
  document.body.removeChild(ta);
}
function filesIn(folder) { return S.items.filter(i => i.type === 'file' && (!folder || i.parent === folder || i.parent.startsWith(folder + '/'))); }

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.innerHTML = `<span>${icon(type === 'ok' ? 'check' : type === 'err' ? 'alert' : 'info')}</span><span>${esc(msg)}</span>`;
  $('#toasts').append(el);
  setTimeout(() => { el.style.transition = '.3s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 320); }, 3800);
}
async function api(url, opts) {
  const r = await fetch(url, opts);
  let d;
  try { d = await r.json(); } catch { throw new Error('服务器返回异常'); }
  if (!r.ok || d.ok === false) throw new Error(d.error || '请求失败');
  return d;
}
const post = (url, body) => api(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
async function guard(fn) { try { return await fn(); } catch (e) { toast(e.message, 'err'); return null; } }

/* ---------------- 渲染 ---------------- */
function visibleFiles() {
  let a;
  if (S.keyword) {
    // 搜索时跨全部目录：文件名/目录名命中，或 PDF 内文提取的 SKU / 货号 / 条码命中
    const k = S.keyword.toLowerCase();
    const pool = S.items.filter(i => i.type === 'file');
    const nameHit = pool.filter(i => (i.name || "").toLowerCase().includes(k) || (i.parent || "").toLowerCase().includes(k));
    const codeHit = isCodeQuery(k) ? pool.filter(i => (i.codes || []).some(c => codeMatch(c, k))) : [];
    const map = new Map();
    for (const i of [...nameHit, ...codeHit]) map.set(i.path, i);
    a = Array.from(map.values());
  } else {
    a = filesIn(S.folder);
  }
  if (S.kind !== 'all') a = a.filter(i => kindOf(i.name) === S.kind);
  const dir = S.sortDir;
  a.sort((x, y) => {
    let c;
    if (S.sort === 'mtime') c = x.mtime - y.mtime;
    else if (S.sort === 'size') c = x.size - y.size;
    else if (S.sort === 'kind') c = kindOf(x.name).localeCompare(kindOf(y.name), 'zh-CN') || x.name.localeCompare(y.name, 'zh-CN');
    else if (S.sort === 'folder') c = x.parent.localeCompare(y.parent, 'zh-CN') || x.name.localeCompare(y.name, 'zh-CN');
    else c = x.name.localeCompare(y.name, 'zh-CN');
    return c * dir;
  });
  return a;
}

function renderStats() {
  const top = S.items.filter(i => i.type === 'dir' && !i.parent);
  const files = S.items.filter(i => i.type === 'file');
  const total = files.reduce((s, i) => s + i.size, 0);
  const last = files.reduce((s, i) => Math.max(s, i.mtime), 0);
  let missing = 0;
  for (const d of top) {
    const ks = new Set(filesIn(d.path).map(f => kindOf(f.name)));
    if (!ks.has('贴标文件') || !ks.has('箱唛')) missing++;
  }
  const cards = [
    { icon: 'folder', label: '产品目录', value: top.length, unit: '个', cls: '' },
    { icon: 'file', label: '文件总数', value: files.length, unit: '个', cls: 'green' },
    { icon: 'db', label: '占用空间', value: fmtSize(total), unit: '', cls: 'purple' },
    { icon: 'alert', label: '待补齐目录', value: missing, unit: '个', cls: 'orange' },
    { icon: 'clock', label: '最近更新', value: last ? fmtTime(last).slice(5) : '—', unit: '', cls: '' },
  ];
  $('#stats').innerHTML = cards.map(c => `<div class="stat-card"><div class="stat-icon ${c.cls}">${icon(c.icon)}</div><div class="stat-info"><div class="stat-label">${c.label}</div><div class="stat-value">${esc(c.value)}${c.unit ? `<small>${c.unit}</small>` : ''}</div></div></div>`).join('');
  applyStatsVisibility();
}
/** 顶部「实时监听中」旁的按钮统一控制：顶部统计卡片 + 底部状态栏同步显隐 */
function applyStatsVisibility() {
  const open = S.statsOpen;
  $('#stats').hidden = !open;
  const bar = $('#statusbar');
  if (bar) bar.hidden = !open;
  const btn = $('#btnStatsToggle');
  if (btn) {
    btn.classList.toggle('active', open);
    btn.setAttribute('aria-pressed', open ? 'true' : 'false');
    btn.title = open ? '隐藏统计与状态栏' : '显示统计与状态栏';
  }
}

function completenessDot(folder) {
  const ks = new Set(filesIn(folder).map(f => kindOf(f.name)));
  const missing = [];
  if (!ks.has('贴标文件')) missing.push('商品贴标');
  if (!ks.has('箱唛')) missing.push('箱唛');
  if (!ks.has('面单')) missing.push('快递面单');
  const hint = missing.length ? `缺少：${missing.join('、')}` : '已齐套（贴标 / 箱唛 / 面单）';
  const d = (ok, warn) => `<span class="dot ${ok ? 'g' : warn ? 'y' : ''}"></span>`;
  return `<span class="dots" title="${esc(hint)}">${d(ks.has('贴标文件'), true)}${d(ks.has('箱唛'), true)}${d(ks.has('面单'), false)}</span>`;
}

function renderTree() {
  const dirs = S.items.filter(i => i.type === 'dir');
  const all = S.items.filter(i => i.type === 'file').length;
  let html = `<div class="tree-item ${S.folder === '' ? 'active' : ''}" data-folder=""><span class="tree-root-icon">${icon('layers')}</span><span class="tree-name">全部文件</span><span class="tree-count">${all}</span></div>`;
  const tops = dirs.filter(d => !d.parent);
  for (const t of tops) {
    const kids = dirs.filter(d => d.parent === t.path);
    const open = S.expanded.has(t.path);
    const caret = kids.length ? `<span class="tree-caret ${open ? 'open' : ''}" data-caret="${esc(t.path)}" title="${open ? '收起' : '展开'}">${icon('right')}</span>` : `<span class="tree-caret leaf"></span>`;
    html += `<div class="tree-item ${S.folder === t.path ? 'active' : ''}" data-folder="${esc(t.path)}">${caret}${icon('folder')}<span class="tree-name" title="${esc(t.name)}">${esc(t.name)}</span>${completenessDot(t.path)}<span class="tree-count">${filesIn(t.path).length}</span><span class="tree-edit" data-edit-folder="${esc(t.path)}" title="重命名目录">${icon('edit')}</span></div>`;
    if (kids.length) {
      const children = kids.map(c => `<div class="tree-item tree-child ${S.folder === c.path ? 'active' : ''}" data-folder="${esc(c.path)}" style="padding-left:40px">${icon('folder')}<span class="tree-name" title="${esc(c.name)}">${esc(c.name)}</span><span class="tree-count">${filesIn(c.path).length}</span><span class="tree-edit" data-edit-folder="${esc(c.path)}" title="重命名目录">${icon('edit')}</span></div>`).join('');
      html += `<div class="tree-children no-anim ${open ? 'open' : ''}" data-children="${esc(t.path)}"><div class="tree-children-inner">${children}</div></div>`;
    }
  }
  $('#folderTree').innerHTML = html;
  // 首帧禁用动画，避免同步/刷新时整棵树重绘产生闪烁
  requestAnimationFrame(() => $$('.tree-children.no-anim').forEach(el => el.classList.remove('no-anim')));
}

function renderKinds() {
  const pool = filesIn(S.folder);
  $('#kindFilter').innerHTML = KINDS.map(k => {
    const n = k.k === 'all' ? pool.length : pool.filter(f => kindOf(f.name) === k.k).length;
    return `<div class="kind-item ${S.kind === k.k ? 'active' : ''}" data-kind="${k.k}"><span class="kind-swatch" style="background:${k.color}"></span><span>${k.label}</span><span class="kind-num">${n}</span></div>`;
  }).join('');
}

/** 列显示设置菜单：勾选列与文件名列固定显示 */
function renderColsMenu() {
  const names = { name: '文件名', dir: '所在目录', kind: '类型', size: '大小', time: '修改时间', ops: '操作' };
  const rows = S.colOrder.map(k => {
    if (k === 'check') return '';
    const fixed = k === 'name';
    const on = fixed || !S.hiddenCols.includes(k);
    return `<label class="cols-item ${fixed ? 'fixed' : ''}"><input type="checkbox" data-col-toggle="${k}" ${on ? 'checked' : ''} ${fixed ? 'disabled' : ''}><span>${names[k] || k}</span>${fixed ? '<small>固定</small>' : ''}</label>`;
  }).join('');
  $('#colsMenu').innerHTML = `<div class="cols-menu-head">显示的列</div>${rows}<div class="cols-menu-foot"><button id="btnColsReset" class="link-btn">恢复默认</button></div>`;
}

function opsHtml(p) {
  const today = todayFolderName();
  return `<div class="row-ops">
    <button class="icon-btn" data-op="preview" data-path="${esc(p)}" title="预览">${icon('eye')}</button>
    <button class="icon-btn op-reveal" data-op="reveal" data-path="${esc(p)}" title="打开所在文件夹">${icon('folderopen')}</button>
    <button class="icon-btn op-today" data-op="moveToday" data-path="${esc(p)}" title="把所在文件夹一起移到「${esc(today)}」">${icon('today')}</button>
    <button class="icon-btn" data-op="rename" data-path="${esc(p)}" title="重命名">${icon('edit')}</button>
    <button class="icon-btn" data-op="move" data-path="${esc(p)}" title="移动到…">${icon('move')}</button>
    <button class="icon-btn" data-op="download" data-path="${esc(p)}" title="下载">${icon('download')}</button>
    <button class="icon-btn danger" data-op="delete" data-path="${esc(p)}" title="删除（移入回收站）">${icon('trash')}</button>
  </div>`;
}
/** 今日文件夹名：按当天日期自动命名，如 12-9（可编辑） */
function todayFolderName() {
  const d = new Date();
  return `${d.getMonth() + 1}-${d.getDate()}`;
}
/** 直接动作：在资源管理器中定位该文件 */
function revealFile(path) {
  guard(async () => {
    await post('/api/reveal', { path });
    toast('已在资源管理器中打开', 'ok');
  });
}
/** 直接动作：把所选文件的上一级文件夹一起移到今日文件夹（当天日期命名，无弹窗） */
function moveToday(path) {
  const inSel = S.selected.has(path);
  const files = inSel && S.selected.size > 1
    ? Array.from(S.selected).filter(p => findItem(p) && findItem(p).type === 'file')
    : [path];
  // 取每个文件的上一级目录（产品文件夹），去重；根目录文件则直接移动文件自身
  const folder = todayFolderName();
  const paths = Array.from(new Set(files.map(p => {
    const parent = parentOf(p);
    return parent || p;
  })));
  // 已在今日文件夹内（或其子目录）的不再重复移动
  const todo = paths.filter(p => p !== folder && !p.startsWith(folder + '/'));
  if (!todo.length) { toast('这些文件夹已在「' + folder + '」里了', 'ok'); return; }
  guard(async () => {
    S.selfActionUntil = Date.now() + 2500;
    const d = await post('/api/move-batch', { paths: todo, folder });
    S.selected.clear();
    if (paths.some(p => p === S.previewPath || S.previewPath && S.previewPath.startsWith(p + '/'))) closePreview();
    await refresh(false);
    toast(`已移动 ${d.count} 个文件夹到「${d.folder}」`, 'ok');
  });
}

function renderList() {
  const list = visibleFiles();
  const scope = S.folder ? `「${esc(S.folder)}」` : '全部目录';
  const reset = `<span class="reset-cols" id="resetCols" title="恢复默认列顺序与列宽">恢复默认列</span>`;
  $('#listHead').innerHTML = (S.keyword ? `SKU / 关键词搜索（全部目录）` : `当前范围：${scope}`) + ` · 共 <strong>${list.length}</strong> 个文件 · 点击文件名即可预览` + reset;
  const area = $('#fileList');
  if (!list.length) {
    area.innerHTML = '';
    $('#emptyState').hidden = false;
    $('#emptyState').innerHTML = `<div class="empty-icon">${icon(S.keyword ? 'search' : 'folder')}</div><h3>${S.keyword ? '没有匹配的文件' : '这里还没有文件'}</h3><p>${S.keyword ? '换个关键词试试，或清空搜索条件' : '可以把文件拖进这个窗口上传，或点击右上角「上传文件」'}</p>`;
    return;
  }
  $('#emptyState').hidden = true;
  const codeQuery = isCodeQuery(S.keyword);
  // 文件名后的 SKU 徽标：搜索命中显示命中编码；否则对 PDF 常驻显示主 SKU
  const hitOf = i => {
    if (codeQuery) {
      const hit = (i.codes || []).find(c => codeMatch(c, S.keyword));
      if (hit) return { code: hit, hit: true };
    }
    if (extOf(i.name) === 'pdf' && (i.codes || []).length) return { code: pickPrimarySku(i.codes), hit: false };
    return null;
  };
  if (S.view === 'list') {
    area.className = 'file-list list-view';
    const cols = visibleCols();
    const rawSum = cols.reduce((s, k) => s + (S.colWidths[k] || 0), 0) || 1;
    const w = k => ((S.colWidths[k] || 0) / rawSum * 100).toFixed(3);
    const cg = cols.map(k => `<col data-col="${k}" style="width:${w(k)}%">`).join('');
    const hz = k => `<span class="col-resize" data-resize="${k}" title="拖动调整列宽"></span>`;
    const thName = { check: '', name: '文件名', dir: '所在目录', kind: '类型', size: '大小', time: '修改时间', ops: '操作' };
    const heads = cols.map(k => {
      const sortKey = COL_SORT[k];
      const movable = k !== 'check';
      const drag = movable ? ` draggable="true" data-dragcol="${k}"` : '';
      const sortAttr = sortKey ? ` data-sortcol="${k}" title="点击按此列排序"` : '';
      const active = sortKey && S.sort === sortKey;
      const arrow = active ? `<span class="sort-arrow">${S.sortDir === 1 ? '▲' : '▼'}</span>` : (sortKey ? `<span class="sort-arrow dim">↕</span>` : '');
      const label = k === 'check' ? '<input type="checkbox" data-check-all title="全选">' : (thName[k] + arrow + (movable ? hz(k) : ''));
      return `<th class="col-${k}${active ? ' sorted' : ''}"${drag}${sortAttr}>${label}</th>`;
    }).join('');
    area.innerHTML = `<table class="file-table"><colgroup>${cg}</colgroup><thead><tr>${heads}</tr></thead><tbody>${list.map(i => {
      const b = badgeOf(i.name), k = kindOf(i.name), hit = hitOf(i);
      const isPdf = extOf(i.name) === 'pdf';
      const badgeHtml = `<span class="file-badge ${b.cls}${isPdf ? ' copy-sku' : ''}" ${isPdf ? `data-copysku="${esc(i.path)}" title="点击复制内文 SKU / 货号"` : ''}>${b.text}</span>`;
      const cell = {
        check: `<input type="checkbox" data-check="${esc(i.path)}" ${S.selected.has(i.path) ? 'checked' : ''}>`,
        name: `<div class="name-cell">${badgeHtml}<span class="file-name" data-name="${esc(i.path)}" title="${esc(i.name)}">${esc(i.name)}</span>${hit ? `<span class="sku-hit${hit.hit ? ' is-hit' : ''}" data-copysku="${esc(i.path)}" title="点击复制 SKU：${esc(hit.code)}">${esc(hit.code)}</span>` : ''}</div>`,
        dir: `<span class="dir-path" data-gotofolder="${esc(i.parent || '')}" title="点击定位到左侧目录树">${icon('folder')}${esc(i.parent || '根目录')}</span>`,
        kind: `<span class="tag ${TAGCLS[k]}">${k}</span>`,
        size: fmtSize(i.size),
        time: fmtTime(i.mtime),
        ops: opsHtml(i.path),
      };
      return `<tr class="${S.selected.has(i.path) ? 'selected' : ''}" data-row="${esc(i.path)}">${cols.map(c => `<td class="col-${c}">${cell[c]}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table>`;
  } else {
    area.className = 'file-list grid-view';
    area.innerHTML = list.map(i => {
      const b = badgeOf(i.name), k = kindOf(i.name), hit = hitOf(i);
      const isPdf = extOf(i.name) === 'pdf';
      const badgeHtml = `<span class="file-badge ${b.cls}${isPdf ? ' copy-sku' : ''}" ${isPdf ? `data-copysku="${esc(i.path)}" title="点击复制内文 SKU / 货号"` : ''}>${b.text}</span>`;
      return `<div class="file-card ${S.selected.has(i.path) ? 'selected' : ''}" data-card="${esc(i.path)}">
        <div class="card-top">${badgeHtml}<input type="checkbox" data-check="${esc(i.path)}" ${S.selected.has(i.path) ? 'checked' : ''}></div>
        <div class="card-name" data-name="${esc(i.path)}" title="${esc(i.name)}">${esc(i.name)}</div>
        <div class="card-meta"><span class="tag ${TAGCLS[k]}">${k}</span><span>${fmtSize(i.size)}</span>${hit ? `<span class="sku-hit${hit.hit ? ' is-hit' : ''}" data-copysku="${esc(i.path)}" title="点击复制 SKU：${esc(hit.code)}">${esc(hit.code)}</span>` : ''}</div>
        <div class="card-ops">${opsHtml(i.path)}</div></div>`;
    }).join('');
  }
}

function renderStatus() {
  const n = S.items.filter(i => i.type === 'file').length;
  $('#statusLeft').textContent = `共 ${n} 个文件${S.selected.size ? ` · 已选 ${S.selected.size} 项` : ''} · 上次同步 ${S.lastSync ? hhmmss(S.lastSync) : '—'}`;
  $('#statusRight').textContent = S.connected ? '实时监听已开启 · 本地运行，数据不出本机' : '连接断开，正在自动重连… · 本地运行';
  $('#btnRenameFolder').hidden = !S.folder;
  $('#btnDeleteFolder').hidden = !S.folder;
  $('#selectionBar').hidden = S.selected.size === 0;
  $('#selectionCount').textContent = `已选 ${S.selected.size} 项`;
  $('#clearSearch').hidden = !S.keyword;
}
function renderAll() { renderStats(); renderTree(); renderKinds(); renderList(); renderStatus(); }

function applyItems(items) {
  S.items = items || [];
  S.lastSync = Date.now();
  const alive = new Set(S.items.filter(i => i.type === 'file').map(i => i.path));
  for (const p of Array.from(S.selected)) if (!alive.has(p)) S.selected.delete(p);
  const scroll = $('#fileArea').scrollTop;
  const sideScroll = $('.sidebar').scrollTop;
  renderAll();
  $('#fileArea').scrollTop = scroll;
  $('.sidebar').scrollTop = sideScroll;
  if (S.previewPath && !alive.has(S.previewPath)) closePreview();
}

/* ---------------- 数据同步 ---------------- */
async function refresh(showToast) {
  await guard(async () => {
    const d = await api('/api/state');
    S.root = d.root;
    $('#rootPath').textContent = '本地目录：' + d.root;
    applyItems(d.items);
    if (showToast) toast('已与本地目录同步', 'ok');
  });
}
function setConnected(v) {
  S.connected = v;
  $('#liveBadge').classList.toggle('off', !v);
  $('#liveText').textContent = v ? '实时监听中' : '连接断开 · 重连中';
  renderStatus();
}
function connectSSE() {
  const es = new EventSource('/api/events');
  es.addEventListener('ready', () => { setConnected(true); refresh(false); });
  es.addEventListener('change', ev => {
    let d; try { d = JSON.parse(ev.data); } catch { return; }
    applyItems(d.items);
    if (Date.now() < S.selfActionUntil) return;
    const added = (d.added || []).filter(p => { const it = findItem(p); return it && it.type === 'file'; });
    if (added.length) toast(`检测到 ${added.length} 个新增：${added.slice(0, 2).map(base).join('、')}${added.length > 2 ? ' 等' : ''}`, 'ok');
    else if ((d.removed || []).length) toast(`检测到 ${d.removed.length} 个文件被移出目录`, 'warn');
    else if ((d.changed || []).length) toast('检测到文件变化，已自动同步', 'ok');
  });
  es.onerror = () => setConnected(false);
}

/* ---------------- 对话框 ---------------- */
let dialogOnOk = null;
function dialog({ title, bodyHtml, okText = '确定', danger = false, onOk }) {
  $('#dialogTitle').textContent = title;
  $('#dialogBody').innerHTML = bodyHtml;
  $('#dialogOk').textContent = okText;
  $('#dialogOk').className = 'btn ' + (danger ? 'btn-danger-soft' : 'btn-primary');
  dialogOnOk = onOk;
  $('#dialogMask').hidden = false; $('#dialog').hidden = false;
  const inp = $('#dialogInput');
  if (inp) { inp.focus(); inp.select(); }
}
function closeDialog() { $('#dialog').hidden = true; $('#dialogMask').hidden = true; dialogOnOk = null; }
function confirmDialog(title, bodyHtml, onOk, danger = true) {
  dialog({ title, bodyHtml, okText: danger ? '确认删除' : '确定', danger, onOk });
}

/* ---------------- 文件操作 ---------------- */
function openPreview(p) {
  const it = findItem(p);
  if (!it) return;
  S.previewPath = p;
  const b = badgeOf(it.name);
  const url = '/raw/' + encPath(p);
  $('#previewName').textContent = it.name;
  $('#previewPath').textContent = (it.parent || '根目录') + ' / ' + it.name;
  $('#previewBadge').textContent = b.text;
  $('#previewBadge').className = 'file-badge ' + b.cls;
  const ext = extOf(it.name);
  let body;
  if (ext === 'pdf') body = `<iframe src="${url}#toolbar=1&navpanes=0" title="PDF 预览"></iframe>`;
  else if (IMG_EXT.includes(ext)) body = `<img src="${url}" alt="预览">`;
  else if (TXT_EXT.includes(ext)) {
    body = `<pre id="textPreview">正在读取…</pre>`;
    fetch(url).then(r => r.text()).then(t => { const el = $('#textPreview'); if (el) el.textContent = t; }).catch(() => {});
  } else body = `<div class="no-preview"><div class="empty-icon">${icon('file')}</div><p>此格式暂不支持在线预览，可下载后用本地程序打开</p><button class="btn btn-primary" id="btnNoPreviewDl">下载文件</button></div>`;
  $('#previewBody').innerHTML = body;
  const dl = $('#btnNoPreviewDl');
  if (dl) dl.onclick = () => window.open('/download/' + encPath(p), '_blank');
  $('#previewFoot').innerHTML = `<span>类型：${kindOf(it.name)} · ${ext.toUpperCase() || '未知'}</span><span>大小：${fmtSize(it.size)}</span><span>修改：${fmtTime(it.mtime)}</span><span>路径：${esc(it.parent || '根目录')}</span>`;
  $('#preview').hidden = false; $('#previewMask').hidden = false;
}
function closePreview() { $('#preview').hidden = true; $('#previewMask').hidden = true; $('#previewBody').innerHTML = ''; S.previewPath = null; }
function stepPreview(delta) {
  const list = visibleFiles();
  if (!list.length) return '';
  let idx = list.findIndex(i => i.path === S.previewPath);
  idx = (idx + delta + list.length) % list.length;
  openPreview(list[idx].path);
}

function renameDialog(p) {
  const it = findItem(p);
  if (!it) return;
  dialog({
    title: it.type === 'dir' ? '重命名文件夹' : '重命名文件',
    bodyHtml: `<label class="field-label" for="dialogInput">新名称</label><input id="dialogInput" value="${esc(it.name)}" spellcheck="false"><p class="hint">扩展名可一并修改；若同名已存在会自动加序号，不会覆盖原文件。</p>`,
    okText: '保存',
    onOk: async () => {
      const v = $('#dialogInput').value.trim();
      if (!v) { toast('名称不能为空', 'err'); return false; }
      if (v === it.name) return true;
      return (await guard(async () => {
        S.selfActionUntil = Date.now() + 2500;
        const d = await post('/api/rename', { path: p, name: v });
        const np = (parentOf(p) ? parentOf(p) + '/' : '') + d.name;
        if (it.type === 'dir') {
          if (S.folder === p) S.folder = np;
          else if (S.folder.startsWith(p + '/')) S.folder = np + S.folder.slice(p.length);
        }
        const wasPreview = S.previewPath === p;
        await refresh(false);
        if (wasPreview) openPreview(np);
        toast(`已重命名为「${d.name}」`, 'ok');
        return true;
      })) !== null;
    },
  });
}

function moveDialog(p) {
  const it = findItem(p);
  if (!it) return;
  const dirs = S.items.filter(i => i.type === 'dir' && i.path !== p && !i.path.startsWith(p + '/'));
  const opts = ['<option value="">根目录（工作区顶层）</option>', ...dirs.map(d => `<option value="${esc(d.path)}" ${d.path === it.parent ? 'selected' : ''}>${esc(d.path)}</option>`)].join('');
  dialog({
    title: '移动到其他目录',
    bodyHtml: `<label class="field-label" for="dialogSelect">将「${esc(it.name)}」移动到</label><select id="dialogSelect">${opts}</select><p class="hint">同名文件会自动加序号，不会覆盖。</p>`,
    okText: '移动',
    onOk: async () => (await guard(async () => {
      const target = $('#dialogSelect').value;
      if (target === (it.parent || '')) { toast('已经在这个目录里了', 'warn'); return false; }
      S.selfActionUntil = Date.now() + 2500;
      const d = await post('/api/move', { path: p, parent: target });
      const np = (target ? target + '/' : '') + d.name;
      const wasPreview = S.previewPath === p;
      await refresh(false);
      if (wasPreview) openPreview(np);
      toast(`已移动到「${target || '根目录'}」`, 'ok');
      return true;
    })) !== null,
  });
}

function newFolderDialog() {
  dialog({
    title: '新建文件夹',
    bodyHtml: `<label class="field-label" for="dialogInput">文件夹名称</label><input id="dialogInput" placeholder="例如：新品名称" spellcheck="false"><p class="hint">将创建在：${esc(S.folder || '根目录')}</p>`,
    okText: '创建',
    onOk: async () => (await guard(async () => {
      const v = $('#dialogInput').value.trim();
      if (!v) { toast('名称不能为空', 'err'); return false; }
      S.selfActionUntil = Date.now() + 2500;
      const d = await post('/api/folder', { parent: S.folder, name: v });
      await refresh(false);
      toast(`已创建文件夹「${d.name}」`, 'ok');
      return true;
    })) !== null,
  });
}

function deleteDialog(paths, label) {
  const names = paths.map(base);
  confirmDialog('确认删除', `<p>${label}将被<strong>移入回收站</strong>，可随时恢复，不会立即从磁盘抹除：</p><ul>${names.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`, async () => (await guard(async () => {
    S.selfActionUntil = Date.now() + 2500;
    const d = await post('/api/delete', { paths });
    S.selected.clear();
    if (paths.includes(S.previewPath)) closePreview();
    if (S.folder && paths.includes(S.folder)) S.folder = '';
    await refresh(false);
    toast(`已移入回收站（${d.count} 项）`, 'ok');
    return true;
  })) !== null);
}

async function uploadFiles(files) {
  const arr = Array.from(files || []);
  if (!arr.length) return;
  const parent = S.folder || '';
  let ok = 0;
  const renamed = [];
  for (const f of arr) {
    await guard(async () => {
      const url = `/api/upload?parent=${encodeURIComponent(parent)}&name=${encodeURIComponent(f.name)}`;
      const d = await api(url, { method: 'POST', body: f, headers: { 'Content-Type': 'application/octet-stream' } });
      ok++;
      if (d.renamed) renamed.push(d.name);
    });
  }
  S.selfActionUntil = Date.now() + 2500;
  await refresh(false);
  if (ok) toast(`已上传 ${ok} 个文件到「${parent || '根目录'}」`, 'ok');
  if (renamed.length) toast(`同名文件已自动改名：${renamed.slice(0, 2).join('、')}`, 'warn');
}

async function openRecycle() {
  $('#recyclePanel').hidden = false; $('#recycleMask').hidden = false;
  await renderRecycle();
}
function closeRecycle() { $('#recyclePanel').hidden = true; $('#recycleMask').hidden = true; }
async function renderRecycle() {
  await guard(async () => {
    const d = await api('/api/recycle');
    const list = d.batches || [];
    $('#recycleList').innerHTML = list.length ? list.map(b => `<div class="batch">
      <div class="batch-head"><strong>${b.paths.length} 项</strong><span>${esc(new Date(b.at).toLocaleString('zh-CN'))}</span></div>
      <div class="batch-paths">${b.paths.map(p => esc(p)).join('<br>')}</div>
      <div class="batch-ops">
        <button class="btn btn-xs btn-primary" data-restore="${esc(b.id)}">恢复</button>
        <button class="btn btn-xs btn-danger-soft" data-purge="${esc(b.id)}">彻底删除</button>
      </div></div>`).join('')
      : `<div class="empty-state" style="padding:50px 10px"><div class="empty-icon">${icon('trash')}</div><h3>回收站是空的</h3><p>删除的文件会先放在这里</p></div>`;
  });
}

/* ---------------- 事件绑定 ---------------- */
let suppressSortClick = false;
function bind() {
  // 恢复本地偏好到控件
  $('#searchBox').style.setProperty('--search-w', S.searchWidth + 'px');
  $('#sortSelect').value = S.sort;
  $('#btnSortDir').title = S.sortDir === 1 ? '当前升序，点击降序' : '当前降序，点击升序';
  renderColsMenu();
  injectIcons();
  $('#btnStatsToggle').onclick = () => {
    S.statsOpen = !S.statsOpen; saveStatsOpen(); applyStatsVisibility();
  };
  $('#btnSync').onclick = () => refresh(true);
  $('#btnUpload').onclick = () => $('#fileInput').click();
  $('#fileInput').onchange = e => { uploadFiles(e.target.files); e.target.value = ''; };
  $('#btnNewFolder').onclick = newFolderDialog;
  $('#btnRenameFolder').onclick = () => S.folder && renameDialog(S.folder);
  $('#btnDeleteFolder').onclick = () => S.folder && deleteDialog([S.folder], `文件夹「${esc(S.folder)}」及其中的全部文件`);
  $('#btnRecycle').onclick = openRecycle;
  $('#btnHelp').onclick = () => dialog({
    title: '使用说明', okText: '知道了',
    bodyHtml: `<div style="line-height:1.9">
      <p><strong>启动方式</strong>：双击工作区里的「启动管理面板.bat」，浏览器会自动打开本页。关闭黑色命令行窗口即停止服务。</p>
      <p><strong>增删改查</strong>：右上角上传文件、工具栏新建文件夹；文件行的图标依次为预览、重命名、移动、下载、删除；目录树悬停可重命名目录。</p>
      <p><strong>SKU 搜索</strong>：只有输入「编码形态」才会检索文件内文，例如 <code>561365446875</code>、<code>509802484871-1</code>（带 -1 后缀也能搜到内文里的 509802484871）、<code>HC-BOX-1693</code>；输入 <code>sku</code> 这类普通词只匹配文件名/目录，不会误命中全部箱唛。搜索时跨全部目录，文件名旁会显示命中的编码。</p>
      <p><strong>自提操作</strong>：操作列两个彩色图标——蓝色文件夹图标「打开所在文件夹」在资源管理器中定位；橙色日历图标「移到今日文件夹」按当天日期（如 12-9）自动建文件夹，并把所选文件所在的上一级文件夹整个移进去（如 3/藏青长绑带/ → 12-9/藏青长绑带/），多个不同目录会一并移动，点一下直接执行，无需弹窗。顶部「实时监听中」旁的图表按钮同时控制顶部统计卡片与底部状态栏的显示/隐藏，默认隐藏。</p>
      <p><strong>自动同步</strong>：服务持续监听本地目录，在资源管理器里新增 / 改名 / 删除文件，页面会在数秒内自动刷新并提示，无需手动操作。</p>
      <p><strong>预览</strong>：点击文件名打开预览，PDF 可直接在线查看；预览面板支持 ← → 切换文件、Esc 关闭。</p>
      <p><strong>复制 SKU</strong>：点击文件名前的红色 PDF 图标，即复制该 PDF 内文的主 SKU / 货号（优先 SKU货号，其次 SKC、条码），并弹出复制成功提示。</p>
      <p><strong>安全</strong>：删除一律先移入回收站（右侧按钮进入），可恢复；同名文件自动加序号，绝不覆盖；所有操作被限制在本工作区目录内。</p>
      <p><strong>快捷键</strong>：Ctrl+F 搜索 · Esc 关闭弹窗 · ← → 切换预览文件</p>
      <p class="hint">仅监听 127.0.0.1，其他设备无法访问，文件不会上传到任何服务器。</p>
    </div>`,
    onOk: () => true,
  });

  $('#searchInput').oninput = e => { S.keyword = e.target.value.trim(); renderList(); renderStatus(); };
  $('#clearSearch').onclick = () => { $('#searchInput').value = ''; S.keyword = ''; renderList(); renderStatus(); };
  const syncSortControls = () => {
    $('#sortSelect').value = S.sort;
    $('#btnSortDir').title = S.sortDir === 1 ? '当前升序，点击降序' : '当前降序，点击升序';
  };
  $('#sortSelect').onchange = e => { S.sort = e.target.value; saveSort(); renderList(); };
  $('#btnSortDir').onclick = () => {
    S.sortDir *= -1; saveSort(); syncSortControls();
    renderList(); toast(S.sortDir === 1 ? '已切换为升序' : '已切换为降序');
  };
  $('#btnListView').onclick = () => { S.view = 'list'; $('#btnListView').classList.add('active'); $('#btnGridView').classList.remove('active'); renderList(); };
  $('#btnGridView').onclick = () => { S.view = 'grid'; $('#btnGridView').classList.add('active'); $('#btnListView').classList.remove('active'); renderList(); };

  // 列显示设置：开关菜单 + 勾选
  $('#btnCols').onclick = e => { e.stopPropagation(); const m = $('#colsMenu'); m.hidden = !m.hidden; };
  document.addEventListener('click', e => {
    if (!e.target.closest('.cols-wrap')) $('#colsMenu').hidden = true;
  });
  $('#colsMenu').addEventListener('change', e => {
    const t = e.target.closest('[data-col-toggle]');
    if (!t) return;
    const k = t.dataset.colToggle;
    if (t.checked) S.hiddenCols = S.hiddenCols.filter(x => x !== k);
    else if (!S.hiddenCols.includes(k)) S.hiddenCols.push(k);
    saveHidden(); renderList();
  });
  $('#colsMenu').addEventListener('click', e => {
    if (e.target.closest('#btnColsReset')) {
      S.hiddenCols = []; S.colOrder = DEFAULT_ORDER.slice(); S.colWidths = Object.assign({}, DEFAULT_COLS);
      saveHidden(); saveOrder(); saveCols(); renderColsMenu(); renderList();
      toast('已恢复默认列设置', 'ok');
    }
  });

  $('#folderTree').onclick = e => {
    const edit = e.target.closest('[data-edit-folder]');
    if (edit) { e.stopPropagation(); renameDialog(edit.dataset.editFolder); return; }
    const caret = e.target.closest('[data-caret]');
    if (caret) {
      e.stopPropagation();
      const p = caret.dataset.caret;
      const opening = !S.expanded.has(p);
      if (opening) S.expanded.add(p); else S.expanded.delete(p);
      saveExpanded();
      // 只切换对应容器的 class，让 CSS 过渡生效；不再重建整棵树
      caret.classList.toggle('open', opening);
      caret.title = opening ? '收起' : '展开';
      const box = $$('.tree-children').find(el => el.dataset.children === p);
      if (box) box.classList.toggle('open', opening);
      return;
    }
    const item = e.target.closest('[data-folder]');
    if (item) { S.folder = item.dataset.folder; S.selected.clear(); renderAll(); }
  };
  $('#kindFilter').onclick = e => {
    const item = e.target.closest('[data-kind]');
    if (item) { S.kind = item.dataset.kind; renderKinds(); renderList(); }
  };

  $('#fileList').onclick = e => {
    // 点击表头排序（拖动列宽手柄时不触发）
    const th = e.target.closest('th[data-sortcol]');
    if (th && suppressSortClick) return;
    if (th && !e.target.closest('[data-resize]')) {
      const key = COL_SORT[th.dataset.sortcol];
      if (key) {
        if (S.sort === key) S.sortDir *= -1;
        else { S.sort = key; S.sortDir = 1; }
        saveSort(); syncSortControls(); renderList();
      }
      return;
    }
    const goFolder = e.target.closest('[data-gotofolder]');
    if (goFolder) { e.stopPropagation(); revealFolder(goFolder.dataset.gotofolder); return; }
    const op = e.target.closest('[data-op]');
    if (op) {
      const p = op.dataset.path;
      switch (op.dataset.op) {
        case 'preview': openPreview(p); break;
        case 'reveal': revealFile(p); break;
        case 'moveToday': moveToday(p); break;
        case 'rename': renameDialog(p); break;
        case 'move': moveDialog(p); break;
        case 'download': window.open('/download/' + encPath(p), '_blank'); break;
        case 'delete': deleteDialog([p], `文件「${esc(base(p))}」`); break;
      }
      return;
    }
    const copier = e.target.closest('[data-copysku]');
    if (copier) { e.stopPropagation(); copyPdfSku(copier.dataset.copysku); return; }
    const name = e.target.closest('[data-name]');
    if (name) openPreview(name.dataset.name);
  };
  // 表头列宽拖拽：改当前列与下一列的百分比，总和保持 100%
  document.addEventListener("mousedown", e => {
    const h = e.target.closest('[data-resize]');
    if (!h) return;
    const key = h.dataset.resize;
    const cols = visibleCols();
    const idx = cols.indexOf(key);
    const next = cols[idx + 1];
    if (!next) return;
    e.preventDefault();
    const table = h.closest("table");
    const rect = table.getBoundingClientRect();
    const startX = e.clientX, w0 = S.colWidths[key], w1 = S.colWidths[next];
    const apply = () => {
      const vc = visibleCols(), sum = vc.reduce((s, k) => s + (S.colWidths[k] || 0), 0) || 1;
      table.querySelectorAll("col[data-col]").forEach(col => { col.style.width = ((S.colWidths[col.dataset.col] || 0) / sum * 100) + "%"; });
    };
    const move = ev => {
      const d = (ev.clientX - startX) / rect.width * 100;
      let a2 = w0 + d, b2 = w1 - d;
      if (a2 < 5) { a2 = 5; b2 = w0 + w1 - a2; }
      if (b2 < 4) { b2 = 4; a2 = w0 + w1 - b2; }
      S.colWidths[key] = a2; S.colWidths[next] = b2; apply();
    };
    const up = () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.body.classList.remove("col-resizing");
      saveCols();
    };
    document.body.classList.add("col-resizing");
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  });

  // 搜索框左右拖拽：改变宽度，中间列宽随搜索框自适应，左右工具栏距离同步变化
  document.addEventListener('mousedown', e => {
    const h = e.target.closest('[data-search-resize]');
    if (!h) return;
    e.preventDefault(); e.stopPropagation();
    const box = $('#searchBox');
    const side = h.dataset.searchResize;
    const startX = e.clientX, w0 = box.getBoundingClientRect().width;
    box.classList.add('search-dragging');
    document.body.classList.add('search-resizing');
    const move = ev => {
      const d = ev.clientX - startX;
      let w = side === 'right' ? w0 + d : w0 - d;
      w = Math.max(180, Math.min(900, w));
      S.searchWidth = Math.round(w);
      box.style.setProperty('--search-w', S.searchWidth + 'px');
    };
    const up = () => {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
      box.classList.remove('search-dragging');
      document.body.classList.remove('search-resizing');
      saveSearchWidth();
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  });

  // 表头列顺序拖拽重排（check 固定最左、ops 固定最右）
  let dragCol = null;
  const clearDragMarks = () => {
    $$('.file-table th').forEach(x => x.classList.remove('drag-over-left', 'drag-over-right'));
    document.body.classList.remove('col-dragging');
  };
  $('#fileList').addEventListener('dragstart', e => {
    const th = e.target.closest('th[data-dragcol]');
    if (!th || e.target.closest('[data-resize]')) { e.preventDefault(); return; }
    dragCol = th.dataset.dragcol;
    suppressSortClick = true;
    setTimeout(() => { suppressSortClick = false; }, 0);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragCol);
    document.body.classList.add('col-dragging');
  });
  $('#fileList').addEventListener('dragover', e => {
    const th = e.target.closest('th[data-dragcol]');
    if (!th || !dragCol || th.dataset.dragcol === dragCol) return;
    e.preventDefault();
    $$('.file-table th').forEach(x => x.classList.remove('drag-over-left', 'drag-over-right'));
    const r = th.getBoundingClientRect();
    th.classList.add(e.clientX < r.left + r.width / 2 ? 'drag-over-left' : 'drag-over-right');
  });
  $('#fileList').addEventListener('drop', e => {
    const th = e.target.closest('th[data-dragcol]');
    if (!th || !dragCol) return;
    e.preventDefault();
    const target = th.dataset.dragcol;
    if (target !== dragCol) {
      const order = S.colOrder.filter(k => k !== dragCol);
      const r = th.getBoundingClientRect();
      const idx = order.indexOf(target) + (e.clientX < r.left + r.width / 2 ? 0 : 1);
      order.splice(idx, 0, dragCol);
      S.colOrder = normalizeOrder(order);
      saveOrder(); renderList();
      toast('列顺序已保存', 'ok');
    }
    dragCol = null; clearDragMarks();
  });
  $('#fileList').addEventListener('dragend', () => { dragCol = null; clearDragMarks(); });

  // 恢复默认列顺序与列宽
  $('#listHead').onclick = e => {
    if (!e.target.closest('#resetCols')) return;
    S.colOrder = DEFAULT_ORDER.slice();
    S.colWidths = Object.assign({}, DEFAULT_COLS);
    S.hiddenCols = [];
    saveOrder(); saveCols(); saveHidden(); renderColsMenu(); renderList();
    toast('已恢复默认列顺序、列宽与显示', 'ok');
  };

  $('#fileList').onchange = e => {
    if (e.target.matches('[data-check-all]')) {
      const on = e.target.checked;
      visibleFiles().forEach(i => on ? S.selected.add(i.path) : S.selected.delete(i.path));
      renderList(); renderStatus();
    } else if (e.target.matches('[data-check]')) {
      const p = e.target.dataset.check;
      e.target.checked ? S.selected.add(p) : S.selected.delete(p);
      renderList(); renderStatus();
    }
  };
  $('#btnBatchDelete').onclick = () => S.selected.size && deleteDialog(Array.from(S.selected), `选中的 ${S.selected.size} 个文件`);
  $('#btnClearSelection').onclick = () => { S.selected.clear(); renderList(); renderStatus(); };

  $('#previewMask').onclick = closePreview;
  $('#btnPreviewClose').onclick = closePreview;
  $('#btnPrevFile').onclick = () => stepPreview(-1);
  $('#btnNextFile').onclick = () => stepPreview(1);
  $('#btnPreviewRename').onclick = () => S.previewPath && renameDialog(S.previewPath);
  $('#btnPreviewDownload').onclick = () => S.previewPath && window.open('/download/' + encPath(S.previewPath), '_blank');
  $('#btnPreviewOpen').onclick = () => S.previewPath && window.open('/raw/' + encPath(S.previewPath), '_blank');
  $('#btnPreviewReveal').onclick = () => S.previewPath && guard(() => post('/api/reveal', { path: S.previewPath }));

  $('#recycleMask').onclick = closeRecycle;
  $('#btnRecycleClose').onclick = closeRecycle;
  $('#btnRecycleRefresh').onclick = renderRecycle;
  $('#recycleList').onclick = e => {
    const r = e.target.closest('[data-restore]'), p = e.target.closest('[data-purge]');
    if (r) confirmDialog('恢复文件', '<p>将把这批文件放回原来的目录。若目标位置已有同名文件，会自动加序号。</p>', async () => (await guard(async () => {
      S.selfActionUntil = Date.now() + 2500;
      const d = await post('/api/restore', { id: r.dataset.restore });
      await refresh(false); await renderRecycle();
      toast(`已恢复 ${d.count} 项`, 'ok'); return true;
    })) !== null, false);
    if (p) confirmDialog('彻底删除', '<p>此操作会<strong>永久删除</strong>这批文件，无法恢复。确定继续吗？</p>', async () => (await guard(async () => {
      await post('/api/purge', { id: p.dataset.purge });
      await renderRecycle(); toast('已永久删除', 'ok'); return true;
    })) !== null);
  };
  $('#btnPurgeAll').onclick = () => confirmDialog('清空回收站', '<p>将<strong>永久删除</strong>回收站里的全部文件，无法恢复。确定继续吗？</p>', async () => (await guard(async () => {
    await post('/api/purge', {}); await renderRecycle(); toast('回收站已清空', 'ok'); return true;
  })) !== null);

  $('#dialogX').onclick = closeDialog;
  $('#dialogCancel').onclick = closeDialog;
  $('#dialogMask').onclick = closeDialog;
  $('#dialogOk').onclick = async () => {
    if (!dialogOnOk) return closeDialog();
    const fn = dialogOnOk;
    const result = await fn();
    if (result !== false) closeDialog();
  };
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !$('#dialog').hidden && document.activeElement && document.activeElement.id === 'dialogInput') {
      e.preventDefault(); $('#dialogOk').click(); return;
    }
    if (e.key === 'Escape') {
      if (!$('#dialog').hidden) return closeDialog();
      if (!$('#preview').hidden) return closePreview();
      if (!$('#recyclePanel').hidden) return closeRecycle();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); $('#searchInput').focus(); $('#searchInput').select(); }
    if (!$('#preview').hidden && $('#dialog').hidden) {
      if (e.key === 'ArrowLeft') stepPreview(-1);
      if (e.key === 'ArrowRight') stepPreview(1);
    }
  });

  // 拖拽上传
  let depth = 0;
  const hasFiles = e => Array.from(e.dataTransfer?.types || []).includes('Files');
  document.addEventListener('dragenter', e => { if (hasFiles(e)) { e.preventDefault(); depth++; $('#dropTarget').textContent = S.folder || '根目录'; $('#dropOverlay').hidden = false; } });
  document.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  document.addEventListener('dragleave', e => { if (hasFiles(e)) { depth--; if (depth <= 0) { depth = 0; $('#dropOverlay').hidden = true; } } });
  document.addEventListener('drop', e => {
    if (e.dataTransfer?.files?.length) { e.preventDefault(); depth = 0; $('#dropOverlay').hidden = true; uploadFiles(e.dataTransfer.files); }
  });
}

/* ---------------- 启动 ---------------- */
injectIcons();
bind();
connectSSE();
refresh(false);
