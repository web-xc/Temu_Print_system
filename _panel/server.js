'use strict';
/**
 * 贴标自提 · 本地文件管理面板 —— 服务端
 * 零第三方依赖，仅使用 Node.js 内置模块。
 * 只监听 127.0.0.1，只操作本工作区根目录内的文件。
 */
const http = require('node:http');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { execFile } = require('node:child_process');
const { analyzePdf, buildName, describeRule, DEFAULT_CONFIG, normalizeConfig, BUILTIN_CARRIER_ALIASES } = require('./naming');
const { codesFromPdf } = require('./skuindex');

const ROOT = path.resolve(__dirname, '..');
const PANEL_DIR = __dirname;
const RECYCLE_DIR = path.join(ROOT, '.recycle');
// 规则配置与「单一」变更日志文件放在这里；改名不再复制原文件
const BACKUP_DIR = path.join(ROOT, '.rename-backup');
const CONFIG_FILE = path.join(BACKUP_DIR, 'config.json');
const LOG_FILE = path.join(BACKUP_DIR, '_log.json');
const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT || 8777);
const MAX_UPLOAD = 200 * 1024 * 1024;

// 这些顶层目录属于系统自身，不纳入管理面板，也不允许通过 API 操作
const EXCLUDED = new Set(['_panel', '.recycle', '.rename-backup', '.workbuddy', 'node_modules', '.git']);
// 系统自身的启动脚本，不纳入管理列表
const EXCLUDED_FILES = new Set(['启动管理面板.bat', '启动管理面板.cmd', 'server.js', 'package.json']);

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp', '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.html': 'text/html; charset=utf-8',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.zip': 'application/zip', '.mp4': 'video/mp4',
};

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function mimeOf(name) {
  return MIME[path.extname(name).toLowerCase()] || 'application/octet-stream';
}

/** 把前端传来的相对路径安全地解析为绝对路径，杜绝越界访问 */
function resolveRel(rel, allowRoot = true) {
  if (typeof rel !== 'string') throw new HttpError(400, '路径无效');
  if (rel.includes('\0')) throw new HttpError(400, '路径无效');
  const parts = rel.replace(/\\/g, '/').split('/').filter(p => p && p !== '.');
  if (parts.some(p => p === '..')) throw new HttpError(400, '路径不允许包含 ..');
  if (parts.length === 0) {
    if (!allowRoot) throw new HttpError(400, '必须指定具体文件');
    return { rel: '', abs: ROOT };
  }
  if (EXCLUDED.has(parts[0])) throw new HttpError(403, '系统内部目录不可通过面板操作');
  const abs = path.resolve(ROOT, ...parts);
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) {
    throw new HttpError(403, '已阻止访问工作区之外的路径');
  }
  return { rel: parts.join('/'), abs };
}

const BAD_NAME = /[<>:"|?*\x00-\x1f\\/]/;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;
function validateName(name) {
  if (typeof name !== 'string') throw new HttpError(400, '名称无效');
  const trimmed = name.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..' || BAD_NAME.test(trimmed) || RESERVED.test(trimmed)) {
    throw new HttpError(400, '名称不合法（不能包含 \\ / : * ? " < > | 等字符）');
  }
  if (/[. ]$/.test(trimmed)) throw new HttpError(400, '名称不能以空格或句点结尾');
  if (trimmed.length > 180) throw new HttpError(400, '名称过长');
  return trimmed;
}

/** 递归扫描工作区，生成完整快照 */
function scan(maxDepth = 8) {
  const items = [];
  function walk(dir, rel, depth) {
    if (depth > maxDepth) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch { return; }
    for (const ent of entries) {
      const name = ent.name;
      if (ent.isSymbolicLink()) continue;
      if (rel === '' && (EXCLUDED.has(name) || EXCLUDED_FILES.has(name) || name.startsWith('.'))) continue;
      const childRel = rel ? rel + '/' + name : name;
      const abs = path.join(dir, name);
      let st;
      try { st = fs.statSync(abs); } catch { continue; }
      const isDir = ent.isDirectory();
      const item = {
        path: childRel,
        name,
        parent: rel,
        type: isDir ? 'dir' : 'file',
        size: isDir ? 0 : st.size,
        mtime: Math.round(st.mtimeMs),
        ext: isDir ? '' : path.extname(name).toLowerCase(),
      };
      if (!isDir && item.ext === '.pdf') {
        try { item.codes = codesFromPdf(abs, st).codes; } catch { item.codes = []; }
      }
      items.push(item);
      if (isDir) walk(abs, childRel, depth + 1);
    }
  }
  walk(ROOT, '', 0);
  return items.sort((a, b) => a.type === b.type ? a.path.localeCompare(b.path, 'zh-CN') : (a.type === 'dir' ? -1 : 1));
}

function fingerprint(items) {
  return new Map(items.map(i => [i.path, `${i.type}|${i.size}|${i.mtime}`]));
}

function diffSnapshot(oldMap, newMap) {
  const added = [], removed = [], changed = [];
  for (const [p, v] of newMap) {
    if (!oldMap.has(p)) added.push(p);
    else if (oldMap.get(p) !== v) changed.push(p);
  }
  for (const p of oldMap.keys()) if (!newMap.has(p)) removed.push(p);
  return { added, removed, changed };
}

/* ------------------------- 箱唛自动命名 ------------------------- */
let namingConfig = loadNamingConfig();

/**
 * 写文本文件的稳妥实现：直接覆盖被拒时（文件被安全软件/文件代理短暂独占，
 * Windows 上表现为 EPERM），依次回退到「r+ 就地截断写」和「临时文件原子替换」。
 */
function safeWriteText(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try { fs.writeFileSync(file, text, 'utf8'); return; }
  catch (e) {
    if (!['EPERM', 'EACCES', 'EBUSY', 'ETXTBSY'].includes(e.code)) throw e;
  }
  try {
    const fd = fs.openSync(file, 'r+');
    try { fs.ftruncateSync(fd, 0); fs.writeSync(fd, text, 0, 'utf8'); }
    finally { fs.closeSync(fd); }
    return;
  } catch { /* 继续下一种回退 */ }
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, text, 'utf8');
  try { fs.renameSync(tmp, file); }
  catch { fs.copyFileSync(tmp, file); }
  finally { try { fs.unlinkSync(tmp); } catch { /* ignore */ } }
}

function loadNamingConfig() {
  try { return normalizeConfig(JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'))); }
  catch { return { ...DEFAULT_CONFIG }; }
}
function saveNamingConfig(raw) {
  const next = normalizeConfig(raw);
  safeWriteText(CONFIG_FILE, JSON.stringify(next, null, 2));
  namingConfig = next;
  return next;
}
function readNamingLog() {
  try { const a = JSON.parse(fs.readFileSync(LOG_FILE, 'utf8')); return Array.isArray(a) ? a : []; }
  catch { return []; }
}
function writeNamingLog(list) {
  safeWriteText(LOG_FILE, JSON.stringify(list.slice(0, 500), null, 2));
}
function newId() { return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); }

/** 扫描全部 PDF，给出识别结果与建议文件名 */
let lastUnknownCarriers = [];
function namingScan() {
  const rows = [];
  const unknown = new Map();
  for (const it of scan()) {
    if (it.type !== 'file' || it.ext !== '.pdf') continue;
    let info;
    try { info = analyzePdf(resolveRel(it.path, false).abs, it.path, namingConfig); }
    catch (e) {
      info = { isMark: false, reason: e.message, pages: 0, counts: [], total: 0,
        carrier: '', carrierRaw: '', carrierKnown: false, carrierSource: '',
        sku: '', date: '', product: '' };
    }
    // 快递识别不出来时默认不生成「未知快递」文件名，保留原名并在面板里提示
    const carrierMissing = info.isMark && !info.carrier;
    const hold = carrierMissing && namingConfig.unknownCarrier === 'skip';
    const suggest = info.isMark && !hold ? buildName(info, namingConfig) : '';
    if (info.isMark && info.carrierRaw && (!info.carrierKnown || carrierMissing)) {
      if (!unknown.has(info.carrierRaw)) {
        unknown.set(info.carrierRaw, { raw: info.carrierRaw, guess: info.carrier || '', files: [] });
      }
      unknown.get(info.carrierRaw).files.push(it.path);
    }
    rows.push({
      path: it.path, name: it.name, dir: it.parent, size: it.size, mtime: it.mtime,
      isMark: info.isMark, reason: info.reason, pages: info.pages, counts: info.counts,
      total: info.total, carrier: info.carrier, carrierRaw: info.carrierRaw || '',
      carrierKnown: !!info.carrierKnown, carrierSource: info.carrierSource || '',
      sku: info.sku, date: info.date, product: info.product,
      suggest,
      status: !info.isMark ? 'skip' : hold ? 'unknown' : (suggest === it.name ? 'same' : 'ok'),
    });
  }
  lastUnknownCarriers = Array.from(unknown.values());
  return rows;
}

/** 单个文件改名：改名 -> 写入单一变更日志（不复制原文件） */
async function applyNamingOne(rel, suggested, auto) {
  const { abs } = resolveRel(rel, false);
  const info = analyzePdf(abs, rel, namingConfig);
  if (!info.isMark) return { path: rel, skipped: info.reason };
  if (!info.carrier && namingConfig.unknownCarrier === 'skip') {
    return { path: rel, skipped: '未能识别快递公司，已保留原名（避免生成「未知快递」）' };
  }
  const newName = validateName(suggested || buildName(info, namingConfig));
  const fromName = path.basename(abs);
  if (fromName === newName) return { path: rel, skipped: '名称已符合当前规则' };
  const dest = await uniquePath(path.join(path.dirname(abs), newName));
  const toName = path.basename(dest);
  const id = newId();
  await fsp.rename(abs, dest);
  const parent = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
  const entry = {
    id, at: new Date().toISOString(), from: rel, fromName,
    to: parent ? parent + '/' + toName : toName, toName, dir: parent,
    counts: info.counts, total: info.total, carrier: info.carrier, carrierRaw: info.carrierRaw || '',
    carrierSource: info.carrierSource || '', pages: info.pages,
    sku: info.sku, date: info.date, rule: describeRule(namingConfig),
    auto: !!auto, undone: false,
  };
  const log = readNamingLog();
  log.unshift(entry);
  writeNamingLog(log);
  return { path: rel, entry };
}

async function applyNaming(paths, auto) {
  const changes = [], skipped = [];
  for (const rel of (Array.isArray(paths) ? paths.slice(0, 100) : [])) {
    try {
      const r = await applyNamingOne(rel, null, auto);
      if (r.entry) changes.push(r.entry);
      else skipped.push({ path: rel, reason: r.skipped });
    } catch (e) { skipped.push({ path: rel, reason: e.message }); }
  }
  return { changes, skipped };
}

async function undoNaming(id) {
  const log = readNamingLog();
  const e = log.find(x => x.id === id);
  if (!e) throw new HttpError(404, '找不到这条改名记录');
  if (e.undone) throw new HttpError(400, '这条记录已经撤销过了');
  const cur = resolveRel(e.to, false).abs;
  try { await fsp.access(cur); } catch { throw new HttpError(404, '当前文件已不存在'); }
  const dest = await uniquePath(path.join(path.dirname(cur), e.fromName));
  await fsp.rename(cur, dest);
  e.undoPath = path.relative(ROOT, dest).replace(/\\/g, '/');
  autoSeen.set(e.undoPath, Number.MAX_SAFE_INTEGER);
  e.undone = true;
  e.undoneAt = new Date().toISOString();
  writeNamingLog(log);
  return { fromName: e.toName, toName: path.basename(dest), path: e.from };
}

/** 等待拖入/复制中的文件写入完成，避免读到半个 PDF */
function waitStable(abs) {
  return new Promise(resolve => {
    let last = -1, tries = 0;
    const tick = () => {
      let size;
      try { size = fs.statSync(abs).size; } catch { return resolve(false); }
      if (size > 0 && size === last) return resolve(true);
      last = size;
      if (++tries > 8) return resolve(false);
      setTimeout(tick, 350);
    };
    tick();
  });
}

let namingQueue = Promise.resolve();
const autoSeen = new Map();
async function autoNameOne(rel) {
  if (!/\.pdf$/i.test(rel) || !namingConfig.autoApply) return;
  // 用户手动撤销过的文件不再自动改名（写入日志，重启后依然生效）
  if (readNamingLog().some(e => e.undone && (e.from === rel || e.undoPath === rel))) return;
  let abs;
  try { abs = resolveRel(rel, false).abs; } catch { return; }
  if (!(await waitStable(abs))) return;
  let info;
  try { info = analyzePdf(abs, rel, namingConfig); } catch { return; }
  if (!info.isMark) return;
  if (!info.carrier && namingConfig.unknownCarrier === 'skip') {
    console.warn('[autoname] 快递未识别，已保留原名：' + rel + (info.carrierRaw ? '（原文：' + info.carrierRaw + '）' : ''));
    broadcast('naming', { at: Date.now(), auto: false, warning:
      '新箱唛「' + path.basename(rel) + '」未能识别快递公司，已保留原名；请在命名规则里查看快递原文并补充别名。' });
    return;
  }
  const suggested = buildName(info, namingConfig);
  let r;
  try { r = await applyNamingOne(rel, suggested, true); } catch (e) { console.error('[autoname]', e.message); return; }
  if (r.entry) {
    autoSeen.set(r.entry.to, Date.now() + 60000);
    console.log('[autoname] ' + r.entry.fromName + '  ->  ' + r.entry.toName);
    broadcast('naming', { at: Date.now(), auto: true, changes: [r.entry] });
  }
}
function queueAutoNaming(added) {
  for (const rel of added || []) {
    if (!/\.pdf$/i.test(rel)) continue;
    if ((autoSeen.get(rel) || 0) > Date.now()) continue;
    namingQueue = namingQueue.then(() => autoNameOne(rel)).catch(e => console.error('[autoname]', e.message));
  }
}

/* ------------------------- SSE 实时推送 ------------------------- */
const clients = new Set();
function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) {
    try { res.write(payload); } catch { clients.delete(res); }
  }
}
let snapshot = fingerprint(scan());
let changeTimer = null;
function onFsChange(reason) {
  clearTimeout(changeTimer);
  changeTimer = setTimeout(() => {
    let items;
    try { items = scan(); } catch (e) { console.error('[scan]', e.message); return; }
    const next = fingerprint(items);
    const d = diffSnapshot(snapshot, next);
    snapshot = next;
    if (d.added.length || d.removed.length || d.changed.length) {
      broadcast('change', {
        reason, at: Date.now(), items,
        added: d.added, removed: d.removed, changed: d.changed,
      });
      console.log(`[change] +${d.added.length} -${d.removed.length} ~${d.changed.length} (${reason})`);
      queueAutoNaming(d.added);
    }
  }, 250);
}
try {
  fs.watch(ROOT, { recursive: true }, () => onFsChange('watch'));
  console.log('[watch] 已启用递归文件监听');
} catch (e) {
  console.warn('[watch] 递归监听不可用，将使用轮询：', e.message);
}
setInterval(() => onFsChange('poll'), 2500).unref?.();
setInterval(() => { for (const res of clients) { try { res.write(': ping\n\n'); } catch {} } }, 20000).unref?.();

/* ------------------------- HTTP 工具 ------------------------- */
function sendJson(res, status, obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': body.length, 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req, limit = MAX_UPLOAD) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, '文件过大（上限 200MB）')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req) {
  const buf = await readBody(req, 2 * 1024 * 1024);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); }
  catch { throw new HttpError(400, '请求体不是合法 JSON'); }
}
function cdHeader(name, disposition) {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/** 唯一化目标文件名，避免覆盖已有文件 */
async function uniquePath(abs) {
  if (!fs.existsSync(abs)) return abs;
  const ext = path.extname(abs);
  const base = abs.slice(0, abs.length - ext.length);
  for (let i = 1; i < 999; i++) {
    const candidate = `${base} (${i})${ext}`;
    if (!fs.existsSync(candidate)) return candidate;
  }
  throw new HttpError(409, '同名文件过多，请手动重命名');
}

/* ------------------------- 静态文件 & 原始文件 ------------------------- */
async function serveStatic(res, urlPath) {
  const file = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  if (file.includes('..') || !/^[\w.-]+$/.test(file)) throw new HttpError(404, 'Not Found');
  const abs = path.join(PANEL_DIR, file);
  let data;
  try { data = await fsp.readFile(abs); }
  catch { throw new HttpError(404, 'Not Found'); }
  res.writeHead(200, { 'Content-Type': mimeOf(file), 'Cache-Control': 'no-cache' });
  res.end(data);
}

async function serveFile(req, res, rel, download) {
  const { abs, rel: safe } = resolveRel(rel, false);
  const st = await fsp.stat(abs);
  if (!st.isFile()) throw new HttpError(400, '不是文件');
  const name = path.basename(abs);
  const type = download ? 'application/octet-stream' : mimeOf(name);
  const base = {
    'Content-Type': type,
    'Content-Disposition': cdHeader(name, download ? 'attachment' : 'inline'),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache',
  };
  const range = req.headers.range;
  if (range && /^bytes=\d*-\d*$/.test(range)) {
    const [, s, e] = /bytes=(\d*)-(\d*)/.exec(range);
    let start = s ? Number(s) : 0;
    let end = e ? Number(e) : st.size - 1;
    if (Number.isNaN(start) || start >= st.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
      return res.end();
    }
    end = Math.min(end, st.size - 1);
    if (end < start) end = start;
    res.writeHead(206, { ...base, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
    fs.createReadStream(abs, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { ...base, 'Content-Length': st.size });
    fs.createReadStream(abs).pipe(res);
  }
}

/* ------------------------- 文件操作 ------------------------- */
async function listRecycle() {
  try { await fsp.mkdir(RECYCLE_DIR, { recursive: true }); } catch {}
  let dirs;
  try { dirs = await fsp.readdir(RECYCLE_DIR, { withFileTypes: true }); }
  catch { return []; }
  const out = [];
  for (const d of dirs) {
    if (!d.isDirectory()) continue;
    try {
      const m = JSON.parse(await fsp.readFile(path.join(RECYCLE_DIR, d.name, '_manifest.json'), 'utf8'));
      out.push({ id: d.name, at: m.at, paths: m.paths || [] });
    } catch { /* 忽略不完整批次 */ }
  }
  return out.sort((a, b) => b.id.localeCompare(a.id));
}

async function apiHandler(req, res, u) {
  const p = u.pathname;
  const method = req.method;

  /* ---- 箱唛自动命名 ---- */
  if (p === '/api/naming/config' && method === 'GET') {
    return sendJson(res, 200, { ok: true, config: namingConfig, rule: describeRule(namingConfig),
      builtinAliases: BUILTIN_CARRIER_ALIASES });
  }
  if (p === '/api/naming/config' && method === 'POST') {
    const b = await readJson(req);
    const c = saveNamingConfig(b.config || b);
    return sendJson(res, 200, { ok: true, config: c, rule: describeRule(c) });
  }
  if (p === '/api/naming/scan' && method === 'GET') {
    const rows = namingScan();
    const summary = { ok: 0, same: 0, skip: 0, unknown: 0 };
    rows.forEach(r => { if (summary[r.status] !== undefined) summary[r.status]++; });
    return sendJson(res, 200, { ok: true, items: rows, config: namingConfig, rule: describeRule(namingConfig),
      summary, unknownCarriers: lastUnknownCarriers });
  }
  if (p === '/api/naming/detail' && method === 'POST') {
    const b = await readJson(req);
    const { abs } = resolveRel(b.path, false);
    return sendJson(res, 200, { ok: true, info: analyzePdf(abs, b.path, namingConfig) });
  }
  if (p === '/api/naming/apply' && method === 'POST') {
    const b = await readJson(req);
    const r = await applyNaming(Array.isArray(b.paths) ? b.paths : [], false);
    if (r.changes.length) broadcast('naming', { at: Date.now(), auto: false, changes: r.changes });
    return sendJson(res, 200, { ok: true, ...r });
  }
  if (p === '/api/naming/log' && method === 'GET') {
    return sendJson(res, 200, { ok: true, entries: readNamingLog() });
  }
  if (p === '/api/naming/undo' && method === 'POST') {
    const b = await readJson(req);
    const r = await undoNaming(String(b.id || ''));
    broadcast('naming', { at: Date.now(), auto: false, undo: true });
    return sendJson(res, 200, { ok: true, ...r });
  }

  if (p === '/api/state' && method === 'GET') {
    return sendJson(res, 200, { ok: true, root: ROOT, items: scan(), at: Date.now(), watching: true });
  }

  if (p === '/api/events' && method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(`event: ready\ndata: ${JSON.stringify({ root: ROOT, at: Date.now() })}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (p === '/api/upload' && method === 'POST') {
    const parent = u.searchParams.get('parent') || '';
    // URLSearchParams 已完成一次解码，不能再次 decodeURIComponent（文件名含 % 时会出错）
    const name = validateName(u.searchParams.get('name') || '');
    const { abs: parentAbs } = resolveRel(parent);
    const st = await fsp.stat(parentAbs);
    if (!st.isDirectory()) throw new HttpError(400, '目标不是文件夹');
    const buf = await readBody(req);
    if (!buf.length) throw new HttpError(400, '文件内容为空');
    const dest = await uniquePath(path.join(parentAbs, name));
    await fsp.writeFile(dest, buf);
    return sendJson(res, 200, { ok: true, name: path.basename(dest), renamed: dest !== path.join(parentAbs, name) });
  }

  if (p === '/api/folder' && method === 'POST') {
    const b = await readJson(req);
    const name = validateName(b.name);
    const { abs: parentAbs } = resolveRel(b.parent || '');
    const st = await fsp.stat(parentAbs);
    if (!st.isDirectory()) throw new HttpError(400, '目标不是文件夹');
    const dest = await uniquePath(path.join(parentAbs, name));
    await fsp.mkdir(dest);
    return sendJson(res, 200, { ok: true, name: path.basename(dest) });
  }

  if (p === '/api/rename' && method === 'POST') {
    const b = await readJson(req);
    const name = validateName(b.name);
    const { abs, rel } = resolveRel(b.path, false);
    await fsp.access(abs);
    if (path.basename(abs) === name) return sendJson(res, 200, { ok: true, unchanged: true });
    const dest = await uniquePath(path.join(path.dirname(abs), name));
    await fsp.rename(abs, dest);
    return sendJson(res, 200, { ok: true, from: rel, name: path.basename(dest) });
  }

  if (p === '/api/move' && method === 'POST') {
    const b = await readJson(req);
    const src = resolveRel(b.path, false);
    const target = resolveRel(b.parent || '');
    const st = await fsp.stat(target.abs);
    const srcSt = await fsp.stat(src.abs);
    if (!st.isDirectory()) throw new HttpError(400, '目标不是文件夹');
    if (srcSt.isDirectory() && (target.abs === src.abs || target.abs.startsWith(src.abs + path.sep))) {
      throw new HttpError(400, '不能把文件夹移动到它自己内部');
    }
    const dest = await uniquePath(path.join(target.abs, path.basename(src.abs)));
    await fsp.rename(src.abs, dest);
    return sendJson(res, 200, { ok: true, name: path.basename(dest) });
  }

  // 批量移动到指定目录（目标不存在则自动创建，按当天日期命名），同名自动加序号
  if (p === '/api/move-batch' && method === 'POST') {
    const b = await readJson(req);
    const paths = Array.isArray(b.paths) ? b.paths.slice(0, 100) : [];
    if (!paths.length) throw new HttpError(400, '未选择文件');
    const folderName = validateName(String(b.folder || ''));
    const { abs: targetAbs } = resolveRel(folderName, false);
    await fsp.mkdir(targetAbs, { recursive: true });
    const moved = [];
    for (const rel of paths) {
      const src = resolveRel(rel, false);
      try { await fsp.access(src.abs); } catch { continue; }
      const dest = await uniquePath(path.join(targetAbs, path.basename(src.abs)));
      await fsp.rename(src.abs, dest);
      moved.push({ from: src.rel, name: path.basename(dest) });
    }
    if (!moved.length) throw new HttpError(404, '所选文件不存在');
    return sendJson(res, 200, { ok: true, folder: folderName, count: moved.length, moved });
  }

  if (p === '/api/delete' && method === 'POST') {
    const b = await readJson(req);
    const paths = Array.isArray(b.paths) ? b.paths.slice(0, 50) : [];
    if (!paths.length) throw new HttpError(400, '未选择文件');
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const batch = path.join(RECYCLE_DIR, id);
    await fsp.mkdir(batch, { recursive: true });
    const moved = [];
    for (const rel of paths) {
      const { abs, rel: safe } = resolveRel(rel, false);
      try { await fsp.access(abs); } catch { continue; }
      const dest = path.join(batch, safe.replace(/\//g, path.sep));
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      await fsp.rename(abs, dest);
      moved.push(safe);
    }
    if (!moved.length) { await fsp.rm(batch, { recursive: true, force: true }); throw new HttpError(404, '文件不存在'); }
    await fsp.writeFile(path.join(batch, '_manifest.json'), JSON.stringify({ id, at: new Date().toISOString(), paths: moved }, null, 2), 'utf8');
    return sendJson(res, 200, { ok: true, id, count: moved.length });
  }

  if (p === '/api/recycle' && method === 'GET') {
    return sendJson(res, 200, { ok: true, batches: await listRecycle() });
  }

  if (p === '/api/restore' && method === 'POST') {
    const b = await readJson(req);
    const id = validateName(String(b.id || ''));
    const batch = path.join(RECYCLE_DIR, id);
    const m = JSON.parse(await fsp.readFile(path.join(batch, '_manifest.json'), 'utf8'));
    const restored = [];
    for (const rel of m.paths || []) {
      const src = path.join(batch, rel.replace(/\//g, path.sep));
      const dest = path.resolve(ROOT, ...rel.split('/'));
      if (!dest.startsWith(ROOT + path.sep)) continue;
      try { await fsp.access(src); } catch { continue; }
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      const final = await uniquePath(dest);
      await fsp.rename(src, final);
      restored.push(path.relative(ROOT, final).replace(/\\/g, '/'));
    }
    await fsp.rm(batch, { recursive: true, force: true });
    return sendJson(res, 200, { ok: true, count: restored.length, paths: restored });
  }

  if (p === '/api/purge' && method === 'POST') {
    const b = await readJson(req);
    const targets = b.id ? [validateName(String(b.id))] : (await listRecycle()).map(x => x.id);
    for (const id of targets) await fsp.rm(path.join(RECYCLE_DIR, id), { recursive: true, force: true });
    return sendJson(res, 200, { ok: true, count: targets.length });
  }

  if (p === '/api/reveal' && method === 'POST') {
    const b = await readJson(req);
    const { abs } = resolveRel(b.path, false);
    if (process.platform === 'win32') execFile('explorer.exe', ['/select,', abs], () => {});
    else if (process.platform === 'darwin') execFile('open', ['-R', abs], () => {});
    else execFile('xdg-open', [path.dirname(abs)], () => {});
    return sendJson(res, 200, { ok: true });
  }

  throw new HttpError(404, '接口不存在');
}

/* ------------------------- 服务器 ------------------------- */
const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, `http://${HOST}:${PORT}`);
    const p = u.pathname;
    if (p.startsWith('/api/')) return await apiHandler(req, res, u);
    if (p === '/favicon.svg') {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#2f6bff"/><path d="M32 12 12 22v20l20 10 20-10V22z" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="m12 22 20 10 20-10M32 32v20" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></svg>';
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'max-age=86400' });
      return res.end(svg);
    }
    if (p === '/raw/' || p.startsWith('/raw/')) {
      return await serveFile(req, res, decodeURIComponent(p.slice('/raw/'.length)), false);
    }
    if (p.startsWith('/download/')) {
      return await serveFile(req, res, decodeURIComponent(p.slice('/download/'.length)), true);
    }
    if (req.method === 'GET' || req.method === 'HEAD') return await serveStatic(res, p);
    throw new HttpError(405, '方法不支持');
  } catch (e) {
    if (res.headersSent) { try { res.end(); } catch {} return; }
    const status = e instanceof HttpError ? e.status : (e.code === 'ENOENT' ? 404 : 500);
    const msg = e instanceof HttpError ? e.message : (e.code === 'ENOENT' ? '文件或目录不存在' : (e.message || '服务器内部错误'));
    if (status === 500) console.error('[error]', e);
    sendJson(res, status, { ok: false, error: msg });
  }
});
server.requestTimeout = 0;
server.headersTimeout = 0;
server.on('clientError', (err, socket) => { try { socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); } catch {} });

server.listen(PORT, HOST, () => {
  const url = `http://${HOST}:${PORT}/`;
  console.log('');
  console.log('  ============================================================');
  console.log('   贴标自提 · 文件管理面板 已启动');
  console.log(`   管理目录: ${ROOT}`);
  console.log(`   访问地址: ${url}`);
  console.log('   实时监听: 已开启（新增/修改/删除会自动同步到页面）');
  console.log('   箱唛自动命名: ' + (namingConfig.autoApply ? '已开启（新增箱唛自动提取件数并改名）' : '已关闭'));
  console.log('   命名规则: ' + describeRule(namingConfig));
  console.log('   关闭服务: 在本窗口按 Ctrl + C');
  console.log('  ============================================================');
  console.log('');
  if (!process.env.NO_OPEN) {
    if (process.platform === 'win32') execFile('cmd.exe', ['/c', 'start', '', url], () => {});
    else if (process.platform === 'darwin') execFile('open', [url], () => {});
    else execFile('xdg-open', [url], () => {});
  }
});

// 仅在用户明确选择「作用于全部箱唛」时，启动后做一次历史文件规范化
if (namingConfig.autoScope === 'all' && namingConfig.autoApply) {
  setTimeout(() => {
    namingQueue = namingQueue.then(async () => {
      const rows = namingScan().filter(r => r.status === 'ok');
      if (!rows.length) return;
      const r = await applyNaming(rows.map(x => x.path), false);
      if (r.changes.length) {
        console.log('[autoname] 启动时规范化 ' + r.changes.length + ' 个箱唛');
        broadcast('naming', { at: Date.now(), auto: false, changes: r.changes });
      }
    }).catch(e => console.error('[autoname]', e.message));
  }, 6000);
}
