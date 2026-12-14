'use strict';
/**
 * 零依赖 SKU / 货号索引：从 PDF 文本中抽取可用于搜索的编码。
 * 覆盖：
 *   - SKC 号（箱唛内文）：SKC561365446875
 *   - SKU货号（箱唛内文）：WQH-TER-2369（只存编号本身，不存「SKU货号」中文前缀，
 *     避免搜索普通词 sku 时误命中）
 *   - 贴标上的商品货号：HC-BOX-1693 / YST-ART-752 / JM-ART-1381（文字常被拆成逐字符，先紧凑化）
 *   - 贴标上的长数字条码（≥10 位）
 * 同一份文件里出现的多个编码都会保留，搜索任一编码即可命中该文件。
 */
const { extractPdfText } = require('./pdfextract');

/** 去掉所有空白，把「H C - B O X - 1 6 9 3」还原成「HC-BOX-1693」 */
function compact(text) {
  return String(text || '').replace(/\s+/g, '');
}

/**
 * 从一段文本里抽编码。
 * @returns {string[]} 去重后的编码数组（大写，便于匹配）
 */
function codesFromText(text) {
  const raw = String(text || '');
  const tight = compact(raw);
  const out = [];
  const add = v => {
    v = String(v || '').toUpperCase();
    if (v && !out.includes(v)) out.push(v);
  };

  // 1) SKC 号：SKC561365446875（保留带 SKC 前缀与纯数字两种写法）
  for (const m of tight.matchAll(/SKC(\d{6,})/g)) { add('SKC' + m[1]); add(m[1]); }
  // 2) SKU货号：SKU货号WQH-TER-2369 —— 用原文匹配，靠原文里的空格停在「19件」之前
  for (const m of raw.matchAll(/SKU货号\s*([A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+){1,4})/gi)) add(m[1]);
  // 3) 商品货号：XX-XXX-1234 形式（贴标逐字符时已紧凑化；末段数字限 2-5 位且后面不能再接数字）
  for (const m of tight.matchAll(/([A-Z]{2,5}-[A-Z]{2,6}-\d{2,5})(?!\d)/g)) add(m[1]);
  // 4) 长数字编码（条码/单号，≥10 位）——贴标左下角条码
  for (const m of tight.matchAll(/\d{10,20}/g)) add(m[0]);

  // 过滤掉明显不是商品编码的：连续 14 位以上的纯运单号可保留，但限制数量避免噪声
  return out.slice(0, 24);
}

/**
 * 从一个 PDF 文件抽编码（带轻量缓存，按 size+mtime 失效）。
 * @returns {{codes:string[], error?:string}}
 */
const cache = new Map();
function codesFromPdf(file, st) {
  const key = `${file}|${st.size}|${st.mtimeMs}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let result;
  try {
    const r = extractPdfText(file);
    const text = (r.pages || []).map(p => p.text || '').join('\n');
    result = { codes: codesFromText(text) };
  } catch (e) {
    result = { codes: [], error: e.message };
  }
  if (cache.size > 500) cache.clear();
  cache.set(key, result);
  return result;
}

module.exports = { codesFromText, codesFromPdf, compact };
