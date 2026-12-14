'use strict';
/**
 * 箱唛识别 + 自动命名规则引擎
 *
 * 识别依据（来自真实箱唛 PDF 文本）：
 *   ... SKU货号HC-BOX-1598  50件  PC2611141741573  第1包（共1包） 顺丰TMS专属特惠 · 2611140152592
 * 其中「50件」就是箱唛右下角红框里的件数，每个箱唛（每页）一个，
 * 多页时用 + 连接，并只在整串数字末尾加一次单位「包」：50+40+30包 箱唛 顺丰.pdf
 *
 * 快递公司识别（2026-11-23 重写）：
 *   不再靠固定关键词名单去整篇文本里搜——名单永远补不完（壹米滴答、顺心捷达……都会被写成「未知快递」）。
 *   快递名在箱唛内文里有稳定结构： 「第X包（共X包） <快递产品名> · <运单号>」
 *   因此先按锚点截出「快递产品名」，再用三层归一化得到文件名里的简称：
 *     1) 可编辑别名词典（内置常用 + 用户在面板里自定义，存 config.json）
 *     2) 通用服务后缀剥离（快递/速递/物流/快运/特惠/专属/TMS/EMS/区域括号…）
 *        → 词典里没有的公司也能自动得出简称，例如「壹米滴答快运」→「壹米滴答」
 *     3) 全文本别名兜底（仅在锚点完全找不到时）
 *   识别不出时由调用方按 unknownCarrier 策略处理，默认跳过改名，绝不静默生成「未知快递」。
 */
const path = require('node:path');
const { extractPdfText } = require('./pdfextract');

const DEFAULT_CONFIG = {
  template: '{counts} 箱唛 {carrier}.pdf',
  sort: 'page',        // page 按页序 | asc 升序 | desc 降序
  unit: '包',          // '' 纯数字 | '件' | '包'；单位只加在整串数字末尾一次
  separator: '+',      // 多页件数连接符
  autoApply: true,     // 监测到新增箱唛时自动改名
  autoScope: 'new',    // new 只处理新出现的文件 | all 所有箱唛
  carrierAliases: {},  // 用户自定义：{ '原文里的写法': '文件名里的标准简称' }
  unknownCarrier: 'skip', // skip 未识别时不改名并提示 | placeholder 仍写「未知快递」（旧行为）
};

/** 内置别名：key 是快递产品名里可能出现的写法，value 是文件名里用的简称 */
const BUILTIN_CARRIER_ALIASES = {
  '顺丰速运': '顺丰', '顺丰快递': '顺丰', '顺丰': '顺丰', 'SF EXPRESS': '顺丰', 'SFEXPRESS': '顺丰',
  'CN邮政': '邮政', '中国邮政': '邮政', '邮政EMS': '邮政', 'EMS': '邮政', '邮政': '邮政',
  '极兔速递': '极兔', '极兔快递': '极兔', '极兔': '极兔', 'J&T': '极兔',
  '安能物流': '安能', '安能快运': '安能', '安能': '安能',
  '申通快递': '申通', '申通': '申通',
  '韵达快递': '韵达', '韵达速递': '韵达', '韵达': '韵达',
  '中通快运': '中通快运', '中通快递': '中通', '中通': '中通',
  '圆通速递': '圆通', '圆通快递': '圆通', '圆通': '圆通',
  '德邦物流': '德邦', '德邦快递': '德邦', '德邦快运': '德邦', '德邦': '德邦',
  '京东物流': '京东', '京东快递': '京东', '京东': '京东',
  '跨越速运': '跨越', '跨越': '跨越',
  '百世汇通': '百世', '百世快运': '百世', '百世快递': '百世', '百世': '百世',
  '菜鸟速递': '菜鸟', '菜鸟': '菜鸟', '丹鸟': '丹鸟',
  '壹米滴答': '壹米滴答', '顺心捷达': '顺心捷达', '德坤物流': '德坤', '德坤': '德坤',
  '宅急送': '宅急送', '天天快递': '天天', '速尔快递': '速尔', '优速快递': '优速',
  '丰网速运': '丰网', '丰网': '丰网', '众邮快递': '众邮', '众邮': '众邮',
  '速必达': '速必达', '安迅物流': '安迅', '中铁物流': '中铁物流', '中谷物流': '中谷',
  '天地华宇': '天地华宇', '佳吉快运': '佳吉', '盛辉物流': '盛辉', '新邦物流': '新邦',
};

/** 快递产品名里的通用服务词，长词优先剥离 */
const SERVICE_WORDS = [
  /TMS专属服务隔日达/gi, /TMS专属特惠/gi, /TMS专属/gi, /TMS/gi,
  /专属服务隔日达/g, /专属特惠/g, /专属服务/g, /特惠专送/g,
  /供应链/g, /快运/g, /速运/g, /速递/g, /快递/g, /物流/g,
  /特快/g, /标快/g, /特惠/g, /专送/g, /经济型/g, /经济/g,
  /隔日达/g, /次日达/g, /当日达/g, /次晨达/g,
  /大件/g, /小件/g, /电商/g, /专属/g, /服务/g, /标准/g,
  /优惠/g, /直送/g, /特运/g, /普运/g, /特价/g, /省内/g, /省外/g,
  /航空/g, /陆运/g, /冷链/g, /同城/g, /国际/g, /国内/g,
  /包裹/g, /箱唛/g, /面单/g, /单号/g, /运单/g,
];

function normalizeConfig(raw) {
  const c = { ...DEFAULT_CONFIG, carrierAliases: {} };
  if (!raw || typeof raw !== 'object') return c;
  if (typeof raw.template === 'string' && raw.template.trim()) c.template = raw.template.trim().slice(0, 160);
  if (['page', 'asc', 'desc'].includes(raw.sort)) c.sort = raw.sort;
  if (['', '件', '包'].includes(raw.unit)) c.unit = raw.unit;
  if (typeof raw.separator === 'string' && raw.separator.length <= 3) c.separator = raw.separator;
  if (typeof raw.autoApply === 'boolean') c.autoApply = raw.autoApply;
  if (['new', 'all'].includes(raw.autoScope)) c.autoScope = raw.autoScope;
  if (['skip', 'placeholder'].includes(raw.unknownCarrier)) c.unknownCarrier = raw.unknownCarrier;
  if (raw.carrierAliases && typeof raw.carrierAliases === 'object' && !Array.isArray(raw.carrierAliases)) {
    const out = {};
    for (const [k, v] of Object.entries(raw.carrierAliases).slice(0, 200)) {
      const key = String(k).trim().slice(0, 40);
      const val = String(v).trim().slice(0, 20);
      if (key && val) out[key] = val;
    }
    c.carrierAliases = out;
  }
  return c;
}

function allAliases(config) {
  // 用户自定义优先，可以覆盖内置映射
  return { ...BUILTIN_CARRIER_ALIASES, ...(normalizeConfig(config).carrierAliases || {}) };
}

function matchAlias(text, config) {
  const t = String(text || '').toUpperCase();
  const keys = Object.keys(allAliases(config)).sort((a, b) => b.length - a.length);
  const table = allAliases(config);
  for (const k of keys) {
    if (k && t.includes(k.toUpperCase())) return { name: table[k], hit: k };
  }
  return null;
}

/** 从一页文本里，按「第X包（共X包） <快递名> · <单号>」锚点截出快递产品名 */
function extractCarrierRaw(pageText) {
  const t = String(pageText || '').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  let m = /第\s*\d+\s*包\s*[（(]\s*共\s*\d+\s*包\s*[)）]\s*([^·•]{1,60}?)\s*[·•]/.exec(t);
  if (!m) m = /第\s*\d+\s*包\s*[（(]\s*共\s*\d+\s*包\s*[)）]\s*([^·•]{1,60})$/.exec(t);
  if (!m) m = /PC\d{6,}[^·•]{0,40}?\s*([^·•]{2,60}?)\s*[·•]/.exec(t);
  if (!m) return '';
  return String(m[1] || '')
    .replace(/[·•|].*$/, '')
    .replace(/\b[A-Za-z]{0,4}\d{6,}\b/g, ' ')
    .replace(/\b\d{6,}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

/** 通用剥离：把快递产品名里的服务词、区域、英文代号去掉，剩下的就是公司简称 */
function stripCarrier(raw) {
  let s = String(raw || '');
  s = s.replace(/[（(][^）)]*[）)]/g, ' ');           // 「（浙江）」等区域
  s = s.replace(/[·•|]/g, ' ');
  s = s.replace(/\b[A-Za-z]{0,4}\d{6,}\b/g, ' ');    // JT0026992172287 之类
  s = s.replace(/\b\d{6,}\b/g, ' ');
  for (const re of SERVICE_WORDS) s = s.replace(re, ' ');
  s = s.replace(/[A-Za-z0-9_\-]/g, '');               // TMS / EMS / CN / SF 等代号
  s = s.replace(/[\s·•\-—_、,，.。/\\]/g, '');
  s = s.trim();
  if (!s || s.length < 2 || s.length > 12) return '';
  if (!/[\u4e00-\u9fa5]/.test(s)) return '';
  return s;
}

/**
 * 分析快递公司。
 * @returns {{carrier:string, carrierRaw:string, carrierKnown:boolean, carrierSource:string}}
 *   carrierSource: alias 命中词典 | stripped 通用剥离自动得出 | '' 完全没识别出来
 */
function analyzeCarrier(text, config) {
  const cfg = normalizeConfig(config || {});
  const lines = String(text || '').split('\n');
  const raws = [];
  for (const line of lines) {
    const r = extractCarrierRaw(line);
    if (r && !raws.includes(r)) raws.push(r);
  }
  if (raws.length) {
    // 多页时取出现次数最多的快递名
    const freq = new Map();
    for (const line of lines) {
      const r = extractCarrierRaw(line);
      if (r) freq.set(r, (freq.get(r) || 0) + 1);
    }
    const raw = [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const hit = matchAlias(raw, cfg);
    if (hit) return { carrier: hit.name, carrierRaw: raw, carrierKnown: true, carrierSource: 'alias' };
    const stripped = stripCarrier(raw);
    if (stripped) return { carrier: stripped, carrierRaw: raw, carrierKnown: false, carrierSource: 'stripped' };
    return { carrier: '', carrierRaw: raw, carrierKnown: false, carrierSource: '' };
  }
  // 锚点完全找不到时才退回全文本词典匹配（避免在商品描述里误命中）
  const hit = matchAlias(String(text || ''), cfg);
  if (hit) return { carrier: hit.name, carrierRaw: hit.hit, carrierKnown: true, carrierSource: 'alias' };
  return { carrier: '', carrierRaw: '', carrierKnown: false, carrierSource: '' };
}

/** 兼容旧调用：只返回简称字符串 */
function detectCarrier(text, config) {
  return analyzeCarrier(text, config).carrier;
}

/** 一页里的「N件」：优先取紧挨 PC 单号前面的那个（避开商品描述里的数字） */
function extractCount(text) {
  const t = String(text || '').replace(/\s+/g, ' ');
  let m = /(\d{1,4})\s*件\s*PC\d{6,}/.exec(t);
  if (m) return Number(m[1]);
  m = /(?:SKU货号|货号)\s*\S*\s*(\d{1,4})\s*件/.exec(t);
  if (m) return Number(m[1]);
  const all = Array.from(t.matchAll(/(\d{1,4})\s*件/g)).map(x => Number(x[1]));
  return all.length ? all[all.length - 1] : null;
}

function extractSku(text) {
  const m = /SKU货号\s*([A-Za-z0-9_-]+)/.exec(String(text || ''));
  return m ? m[1] : '';
}
function extractDate(text) {
  const m = /(\d{4}-\d{2}-\d{2})/.exec(String(text || ''));
  return m ? m[1] : '';
}

/**
 * 分析一个 PDF 是否为箱唛，并抽取命名字段。
 * @returns {{isMark:boolean, reason:string, pages:number, counts:number[], total:number,
 *            carrier:string, carrierRaw:string, carrierKnown:boolean, carrierSource:string,
 *            sku:string, date:string, product:string, text:string, pageDetails:Array}}
 */
function analyzePdf(file, relPath, config) {
  const out = {
    isMark: false, reason: '', pages: 0, counts: [], total: 0,
    carrier: '', carrierRaw: '', carrierKnown: false, carrierSource: '',
    sku: '', date: '', product: '', text: '', pageDetails: [],
  };
  out.product = relPath ? relPath.split('/').slice(-2, -1)[0] || '' : path.basename(path.dirname(file));
  let result;
  try { result = extractPdfText(file); }
  catch (e) { out.reason = '无法解析 PDF：' + e.message; return out; }

  const pages = result.pages.filter(p => p.text);
  out.pages = pages.length;
  out.text = pages.map(p => p.text).join('\n');
  out.pageDetails = pages.map((p, i) => ({ page: i + 1, count: extractCount(p.text), text: p.text.slice(0, 500) }));
  out.counts = out.pageDetails.map(p => p.count);
  out.total = out.counts.reduce((a, b) => a + (b || 0), 0);
  const ci = analyzeCarrier(out.text, config);
  out.carrier = ci.carrier;
  out.carrierRaw = ci.carrierRaw;
  out.carrierKnown = ci.carrierKnown;
  out.carrierSource = ci.carrierSource;
  out.sku = extractSku(out.text);
  out.date = extractDate(out.text);

  if (!pages.length) { out.reason = 'PDF 内未找到可提取的文字（可能是图片型标签）'; return out; }
  if (!/PC\d{6,}/.test(out.text)) { out.reason = '没有箱唛的 PC 包裹单号，判定为贴标或面单'; return out; }
  if (!/第\s*\d+\s*包\s*[（(]\s*共\s*\d+\s*包/.test(out.text)) { out.reason = '没有「第X包（共X包）」信息'; return out; }
  if (!out.counts.length || out.counts.some(c => c == null)) { out.reason = '未能读出每页件数'; return out; }
  out.isMark = true;
  return out;
}

function sanitizeName(name) {
  return String(name)
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*\.pdf\s*$/i, '.pdf')
    .trim()
    .replace(/[. ]+$/, '')
    + (/\.pdf$/i.test(name.trim()) ? '' : '');
}

/** 按模板与配置生成建议文件名 */
function buildName(info, config) {
  const c = normalizeConfig(config);
  let counts = info.counts.filter(x => x != null).map(Number);
  if (c.sort === 'asc') counts = counts.slice().sort((a, b) => a - b);
  else if (c.sort === 'desc') counts = counts.slice().sort((a, b) => b - a);
  // 单位只加在整串数字末尾一次：50包 / 50+30包 / 50+40+30包
  const countsRaw = counts.join(c.separator);
  const vars = {
    counts: countsRaw + c.unit,
    countsRaw,
    unit: c.unit,
    total: String(info.total || 0),
    pages: String(info.pages || counts.length),
    carrier: info.carrier || '未知快递',
    carrierRaw: info.carrierRaw || '',
    product: info.product || '',
    sku: info.sku || '',
    date: info.date || '',
  };
  let name = c.template.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  if (!/\.pdf$/i.test(name.trim())) name = name.trim() + '.pdf';
  return sanitizeName(name);
}

/** 给界面展示的规则说明 */
function describeRule(config) {
  const c = normalizeConfig(config);
  const sortText = { page: '按页序', asc: '数字升序', desc: '数字降序' }[c.sort];
  const unitText = c.unit ? ` → 整串数字末尾加「${c.unit}」` : '';
  const custom = Object.keys(c.carrierAliases || {}).length;
  return `每页提取「N件」→ ${sortText} → 用「${c.separator}」连接${unitText} → 套用模板「${c.template}」`
    + `；快递按「第X包…<快递名> · 单号」定位并归一化${custom ? `（含 ${custom} 条自定义别名）` : ''}`;
}

module.exports = {
  DEFAULT_CONFIG, BUILTIN_CARRIER_ALIASES, normalizeConfig, analyzePdf, buildName, describeRule,
  detectCarrier, analyzeCarrier, extractCarrierRaw, stripCarrier, matchAlias, extractCount,
};
