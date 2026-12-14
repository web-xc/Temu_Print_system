'use strict';
/**
 * 零依赖 PDF 文本提取器（仅用 Node.js 内置模块）
 *
 * 这些箱唛由电商打单系统生成，正文是 CID 编码的十六进制字符串，
 * 每个字体带一张 ToUnicode CMap。本模块完成：
 *   PDF 对象解析（含 ObjStm） -> FlateDecode 解压 -> 字体与 CMap 关联
 *   -> 内容流 Tj/TJ 字符串解码 -> 按页返回纯文本。
 * 不依赖 pdftotext / python / OCR，也不需要联网。
 */
const fs = require('node:fs');
const zlib = require('node:zlib');

function hexToStr(h) {
  let out = '';
  for (let i = 0; i + 3 < h.length; i += 4) {
    out += String.fromCharCode(parseInt(h.slice(i, i + 4), 16));
  }
  return out;
}

/** 解析 PDF 里的所有间接对象；stream 会被按需解压 */
function readObjects(buf) {
  const s = buf.toString('latin1');
  const objs = new Map();
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  let m;
  while ((m = re.exec(s))) {
    const start = re.lastIndex;
    // 用 /Length 精确定位 stream 边界：压缩字节流里可能恰好出现 "endobj"/"endstream"
    // 字面量，直接 indexOf 会提前截断，导致 FlateDecode 解压失败（字体 ToUnicode
    // CMap 丢失 → 中文被解成乱码 → 箱唛的「第X包/N件」读不出来）。
    let end = s.indexOf('endobj', start);
    if (end < 0) end = s.length;
    let body = s.slice(start, end);
    const si = body.indexOf('stream');
    let dict = body, stream = null;
    // /Length 只在 stream 之前的字典里找；间接引用（/Length N 0 R）不可直接用
    // 间接引用形如 /Length 12 0 R，用否定前瞻排除（数字后跟 「数字 R」）
    const lenMatch = si >= 0 ? /\/Length\s+(\d+)(?!\s+\d+\s+R\b)/.exec(body.slice(0, si)) : null;
    if (si >= 0) {
      dict = body.slice(0, si);
      let ds = si + 'stream'.length;
      if (body[ds] === '\r') ds++;
      if (body[ds] === '\n') ds++;
      let de, exact = false;
      if (lenMatch && Number(lenMatch[1]) > 0 && ds + Number(lenMatch[1]) <= body.length + 8) {
        // 按声明长度精确取流（压缩字节流里可能含 endobj/endstream 字面量，不能靠搜索定位）
        de = ds + Number(lenMatch[1]);
        exact = true;
      } else {
        de = body.indexOf('endstream', ds);
        if (de < 0) de = body.length;
      }
      let raw = buf.slice(start + ds, start + de);
      // 仅当用搜索定位时才去尾部 EOL：endstream 前的 \r\n 属于分隔符。
      // 用 /Length 精确定位时末尾字节可能就是有效压缩数据（0x0A/0x0D），不能删。
      if (!exact) while (raw.length && (raw[raw.length - 1] === 10 || raw[raw.length - 1] === 13)) raw = raw.subarray(0, raw.length - 1);
      if (/FlateDecode/.test(dict)) {
        try { raw = zlib.inflateSync(raw); } catch { /* 保留原始字节 */ }
      }
      stream = raw;
    }
    objs.set(Number(m[1]), { dict, stream });
  }

  // 展开对象流（ObjStm）：部分 PDF 把页面/字体字典压缩放在里面
  for (const o of Array.from(objs.values())) {
    if (!/\/Type\s*\/ObjStm/.test(o.dict) || !o.stream) continue;
    const n = Number((/\/N\s+(\d+)/.exec(o.dict) || [])[1] || 0);
    const first = Number((/\/First\s+(\d+)/.exec(o.dict) || [])[1] || 0);
    if (!n || !first) continue;
    const data = o.stream.toString('latin1');
    const head = data.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < n; i++) {
      const num = head[i * 2], off = head[i * 2 + 1];
      if (!Number.isFinite(num) || !Number.isFinite(off)) continue;
      const from = first + off;
      const to = i + 1 < n ? first + head[i * 2 + 3] : data.length;
      if (from < data.length) objs.set(num, { dict: data.slice(from, to), stream: null });
    }
  }
  return objs;
}

function refOf(dict, key) {
  const m = dict.match(new RegExp('/' + key + '\\s+(\\d+)\\s+\\d+\\s+R'));
  return m ? Number(m[1]) : null;
}

/** 解析 ToUnicode CMap，返回 CID(整数) -> 字符 */
function parseCMap(txt) {
  const map = new Map();
  const h = x => parseInt(x, 16);
  let m;
  const bc = /beginbfchar([\s\S]*?)endbfchar/g;
  const pairRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g;
  while ((m = bc.exec(txt))) {
    pairRe.lastIndex = 0;
    let p;
    while ((p = pairRe.exec(m[1]))) {
      if (p[1].length <= 4) map.set(h(p[1]), p[2].length <= 4 ? String.fromCharCode(h(p[2])) : hexToStr(p[2]));
    }
  }
  const br = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = br.exec(txt))) {
    const lineRe = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]*)\])/g;
    let l;
    while ((l = lineRe.exec(m[1]))) {
      const lo = h(l[1]), hi = h(l[2]);
      if (l[3]) {
        const base = h(l[3]);
        for (let i = lo; i <= hi && i - lo < 65536; i++) map.set(i, String.fromCharCode(base + i - lo));
      } else if (l[4]) {
        const arr = Array.from(l[4].matchAll(/<([0-9a-fA-F]+)>/g));
        arr.forEach((a, i) => map.set(lo + i, hexToStr(a[1])));
      }
    }
  }
  return map;
}

function decodeHexString(raw, map) {
  if (!raw) return '';
  if (!map || !map.size) {
    // 无 CMap 时按 UTF-16BE / 单字节尝试，尽量保留数字信息
    return hexToStr(raw);
  }
  let out = '';
  for (let i = 0; i + 3 < raw.length; i += 4) {
    const ch = map.get(parseInt(raw.slice(i, i + 4), 16));
    if (ch !== undefined) out += ch;
  }
  return out;
}

function decodeLiteral(raw, map) {
  // (text) Tj：简单字体通常是单字节；CID 字体仍按 2 字节处理
  let s = raw.replace(/\\([nrtbf()\\])/g, (_, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[c] ?? c));
  if (!map || !map.size) return s;
  let out = '';
  for (let i = 0; i < s.length; i += 2) {
    const code = (s.charCodeAt(i) << 8) | (s.charCodeAt(i + 1) || 0);
    const ch = map.get(code);
    if (ch !== undefined) out += ch;
  }
  return out;
}

/** 解析内容流，按当前字体把 Tj / TJ 的字符串还原成文字 */
function decodeContent(text, fonts, fallbackMap) {
  let cur = null;
  let out = '';
  for (const line of text.split(/\r?\n/)) {
    const tf = /\/([A-Za-z0-9_.+-]+)\s+[-\d.]+\s+Tf/.exec(line);
    if (tf) cur = fonts.get(tf[1]) || null;
    const map = cur || fallbackMap;

    let str = '';
    // <hex> Tj  /  (literal) Tj  /  [ <hex> -250 <hex> ] TJ
    for (const h of line.matchAll(/<([0-9a-fA-F\s]*)>\s*Tj/g)) str += decodeHexString(h[1].replace(/\s/g, ''), map);
    for (const l of line.matchAll(/\(((?:\\.|[^\\()])*)\)\s*Tj/g)) str += decodeLiteral(l[1], map);
    for (const arr of line.matchAll(/\[([^\]]*)\]\s*TJ/g)) {
      for (const h of arr[1].matchAll(/<([0-9a-fA-F\s]*)>/g)) str += decodeHexString(h[1].replace(/\s/g, ''), map);
      for (const l of arr[1].matchAll(/\(((?:\\.|[^\\()])*)\)/g)) str += decodeLiteral(l[1], map);
    }
    if (str) out += str;
    if (/\bT\*|\bTd\b|\bTD\b|\bET\b|\bTj\b|\bTJ\b/.test(line)) out += ' ';
  }
  return out.replace(/[ \t]+/g, ' ').trim();
}

/**
 * 提取 PDF 每一页的文字。
 * @returns {{ pages: Array<{num:number,text:string}>, fonts:number, objectCount:number }}
 */
function extractPdfText(file) {
  const buf = fs.readFileSync(file);
  const objs = readObjects(buf);

  // 字体对象 -> ToUnicode 映射
  const fontMaps = new Map();
  for (const [num, o] of objs) {
    const tu = refOf(o.dict, 'ToUnicode');
    if (tu == null) continue;
    const cmapObj = objs.get(tu);
    if (!cmapObj || !cmapObj.stream) continue;
    fontMaps.set(num, parseCMap(cmapObj.stream.toString('latin1')));
  }
  let fallbackMap = null;
  for (const m of fontMaps.values()) if (m.size) { fallbackMap = m; break; }

  const pageEntries = [];
  for (const [num, o] of objs) {
    if (!/\/Type\s*\/Page\b/.test(o.dict)) continue;
    let resDict = o.dict;
    const rr = refOf(o.dict, 'Resources');
    if (rr != null && objs.has(rr)) resDict = objs.get(rr).dict + ' ' + o.dict;

    // 字体资源名 -> CMap
    const fonts = new Map();
    let fontDict = (/\/Font\s*<<([^>]*)>>/.exec(resDict) || [])[1] || '';
    const fr = refOf(resDict, 'Font');
    if (!fontDict && fr != null && objs.has(fr)) fontDict = objs.get(fr).dict;
    for (const x of fontDict.matchAll(/\/([A-Za-z0-9_.+-]+)\s+(\d+)\s+\d+\s+R/g)) {
      const map = fontMaps.get(Number(x[2]));
      if (map) fonts.set(x[1], map);
    }

    // 内容流（单个或数组）
    const contentNums = [];
    const cRef = /\/Contents\s+(\d+)\s+\d+\s+R/.exec(o.dict);
    const cArr = /\/Contents\s*\[([^\]]*)\]/.exec(o.dict);
    if (cRef) contentNums.push(Number(cRef[1]));
    else if (cArr) for (const x of cArr[1].matchAll(/(\d+)\s+\d+\s+R/g)) contentNums.push(Number(x[1]));

    let text = '';
    for (const cn of contentNums) {
      const co = objs.get(cn);
      if (co && co.stream) text += decodeContent(co.stream.toString('latin1'), fonts, fallbackMap) + '\n';
    }
    pageEntries.push({ num, text: text.trim() });
  }

  // 尽量按 /Pages 的 Kids 顺序还原真实页序
  for (const o of objs.values()) {
    const kids = /\/Kids\s*\[([^\]]*)\]/.exec(o.dict);
    if (!kids || !/\/Type\s*\/Pages/.test(o.dict)) continue;
    const order = Array.from(kids[1].matchAll(/(\d+)\s+\d+\s+R/g)).map(x => Number(x[1]));
    if (order.length !== pageEntries.length) continue;
    const byNum = new Map(pageEntries.map(p => [p.num, p]));
    const sorted = order.map(n => byNum.get(n)).filter(Boolean);
    if (sorted.length === pageEntries.length) return { pages: sorted, fonts: fontMaps.size, objectCount: objs.size };
  }
  return { pages: pageEntries, fonts: fontMaps.size, objectCount: objs.size };
}

module.exports = { extractPdfText };
