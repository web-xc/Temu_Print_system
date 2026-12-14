'use strict';
/* 箱唛自动命名面板 —— 依赖 app.js 提供的 toast / api / post / esc / icon / guard / refresh / dialog 等 */
(function () {
  const q = s => document.querySelector(s);
  const qa = s => Array.from(document.querySelectorAll(s));

  const NS = {
    config: null, rows: [], log: [], showSkip: false,
    selected: new Set(), tab: 'scan', busy: false, rule: '',
    unknownCarriers: [], builtinAliases: {},
  };

  const DEMO = {
    counts: [50, 40, 30], total: 120, pages: 3, carrier: '顺丰',
    product: '女士斜挎包', sku: 'HC-BOX-1598', date: '2026-11-14',
  };

  function open() {
    q('#namingMask').hidden = false;
    q('#namingPanel').hidden = false;
    loadAll();
  }
  function close() {
    q('#namingPanel').hidden = true;
    q('#namingMask').hidden = true;
  }
  async function loadAll() {
    await Promise.all([guard(loadConfig), guard(scan), guard(loadLog)]);
  }

  /* ---------------- 规则 ---------------- */
  async function loadConfig() {
    const d = await api('/api/naming/config');
    NS.config = d.config;
    NS.rule = d.rule;
    q('#ruleTemplate').value = d.config.template;
    q('#ruleSort').value = d.config.sort;
    q('#ruleUnit').value = d.config.unit;
    q('#ruleSep').value = d.config.separator;
    q('#ruleScope').value = d.config.autoScope;
    q('#ruleAuto').checked = d.config.autoApply;
    q('#ruleCarrierAliases').value = aliasesToText(d.config.carrierAliases || {});
    q('#ruleUnknown').value = d.config.unknownCarrier || 'skip';
    NS.builtinAliases = d.builtinAliases || {};
    previewRule();
    const badge = q('#autoNameBadge');
    if (badge) badge.textContent = d.config.autoApply ? '自动命名已开启' : '自动命名已关闭';
    if (badge) badge.classList.toggle('off', !d.config.autoApply);
  }

  /** 词典：对象 <-> 文本框（每行 内文写法=标准简称） */
  function aliasesToText(obj) {
    return Object.entries(obj || {}).map(([k, v]) => k === v ? k : k + '=' + v).join('\n');
  }
  function textToAliases(text) {
    const out = {};
    String(text || '').split('\n').slice(0, 200).forEach(line => {
      const t = line.trim();
      if (!t || t.startsWith('#')) return;
      const i = t.indexOf('=');
      const k = (i < 0 ? t : t.slice(0, i)).trim().slice(0, 40);
      const v = (i < 0 ? t : t.slice(i + 1)).trim().slice(0, 20);
      if (k && v) out[k] = v;
    });
    return out;
  }

  function readForm() {
    return {
      template: q('#ruleTemplate').value,
      sort: q('#ruleSort').value,
      unit: q('#ruleUnit').value,
      separator: q('#ruleSep').value || '+',
      autoScope: q('#ruleScope').value,
      autoApply: q('#ruleAuto').checked,
      carrierAliases: textToAliases(q('#ruleCarrierAliases').value),
      unknownCarrier: q('#ruleUnknown').value,
    };
  }

  // 与服务端 naming.js 的 buildName 保持一致，仅用于界面即时预览
  function localBuildName(cfg, info) {
    let counts = info.counts.slice();
    if (cfg.sort === 'asc') counts.sort((a, b) => a - b);
    else if (cfg.sort === 'desc') counts.sort((a, b) => b - a);
    const vars = {
      countsRaw: counts.join(cfg.separator || '+'),
      counts: counts.join(cfg.separator || '+') + (cfg.unit || ''),
      unit: cfg.unit || '',
      total: info.total, pages: info.pages, carrier: info.carrier,
      product: info.product, sku: info.sku, date: info.date,
      carrierRaw: info.carrierRaw || '顺丰TMS专属特惠',
    };
    let name = (cfg.template || '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
    if (!/\.pdf$/i.test(name.trim())) name = name.trim() + '.pdf';
    return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim();
  }
  function previewRule() {
    const cfg = readForm();
    const name = localBuildName(cfg, DEMO);
    q('#rulePreview').innerHTML = `<div class="rp-label">效果预览（以 3 页、50/40/30 件、顺丰为例）</div>
      <div class="rp-file">${icon('file')}<span>${esc(name)}</span></div>
      <div class="rp-note">${esc(describeLocal(cfg))}</div>`;
  }
  function describeLocal(cfg) {
    const t = { page: '按页序', asc: '数字升序', desc: '数字降序' }[cfg.sort] || '按页序';
    const u = cfg.unit ? ` → 末尾加「${cfg.unit}」` : '';
    return `每页提取「N件」→ ${t} → 用「${cfg.separator}」连接${u} → 套用模板`;
  }

  async function saveRule() {
    const cfg = readForm();
    if (!cfg.template.trim()) { toast('模板不能为空', 'err'); return; }
    await guard(async () => {
      const d = await post('/api/naming/config', { config: cfg });
      NS.config = d.config;
      NS.rule = d.rule;
      toast('命名规则已保存，已按新规则重新扫描', 'ok');
      await Promise.all([scan(), loadLog()]);
    });
  }

  /* ---------------- 扫描结果 ---------------- */
  async function scan() {
    q('#btnNamingRescan').disabled = true;
    try {
      const d = await api('/api/naming/scan');
      NS.rows = d.items || [];
      NS.rule = d.rule;
      NS.config = d.config;
      NS.unknownCarriers = d.unknownCarriers || [];
      NS.selected.clear();
      renderSummary(d.summary);
      renderDiscovered();
      renderTable();
      renderFoot();
    } finally { q('#btnNamingRescan').disabled = false; }
  }

  function renderSummary(s) {
    s = s || { ok: 0, same: 0, skip: 0 };
    q('#namingSummary').innerHTML = `
      <div class="ns-card ns-warn"><strong>${s.ok || 0}</strong><span>待规范命名</span></div>
      <div class="ns-card ns-ok"><strong>${s.same || 0}</strong><span>已符合规则</span></div>
      <div class="ns-card ns-muted"><strong>${s.skip || 0}</strong><span>非箱唛（自动跳过）</span></div>
      <div class="ns-card ns-unknown"><strong>${s.unknown || 0}</strong><span>快递未识别（保留原名）</span></div>
      <div class="ns-rule"><span class="ns-rule-tag">当前规则</span>${esc(NS.rule || '')}</div>`;
  }

  function rowsToShow() {
    return NS.showSkip ? NS.rows : NS.rows.filter(r => r.isMark);
  }

  /** 扫描中发现的、词典里没有的快递名：可一键加入词典固定写法 */
  function renderDiscovered() {
    const box = q('#carrierDiscovered');
    if (!box) return;
    const list = NS.unknownCarriers || [];
    if (!list.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<div class="rc-title">扫描发现 ' + list.length + ' 个词典里没有的快递名（系统已自动识别，加入词典可固定写法）</div>'
      + list.map((x, i) => '<div class="rc-item">'
        + '<code>' + esc(x.raw) + '</code><span class="rc-arrow">→</span>'
        + '<input type="text" class="rc-guess" data-rcguess="' + i + '" value="' + esc(x.guess || '') + '" placeholder="填简称">'
        + '<button class="btn btn-xs btn-ghost" data-rcadd="' + i + '">加入词典</button>'
        + '<span class="rc-files">' + (x.files || []).length + ' 个文件</span></div>').join('');
  }

  function addAlias(i) {
    const item = (NS.unknownCarriers || [])[i];
    if (!item) return;
    const input = q('[data-rcguess="' + i + '"]');
    const guess = ((input && input.value) || '').trim();
    if (!guess) { toast('请先填写这个快递的简称', 'err'); return; }
    const cur = textToAliases(q('#ruleCarrierAliases').value);
    cur[item.raw] = guess;
    q('#ruleCarrierAliases').value = aliasesToText(cur);
    toast('已把「' + item.raw + '」→「' + guess + '」写入词典，点「保存规则并重新扫描」生效', 'ok');
  }

  function showBuiltin() {
    const rows = Object.entries(NS.builtinAliases || {});
    dialog({
      title: '内置快递别名词典（' + rows.length + ' 条）', okText: '关闭',
      bodyHtml: '<div style="line-height:1.8;max-height:46vh;overflow:auto">'
        + '<p>内置词典自动生效，无需填写。你在上面的自定义词典里写同名条目，可以覆盖内置映射。</p>'
        + rows.map(([k, v]) => '<div><code>' + esc(k) + '</code> → <b>' + esc(v) + '</b></div>').join('')
        + '</div>',
      onOk: () => true,
    });
  }

  function renderTable() {
    const rows = rowsToShow();
    let html = `<thead><tr>
      <th class="nt-check"><input type="checkbox" id="ntCheckAll" title="全选待改名"></th>
      <th>所在目录</th><th>当前文件名</th><th>从 PDF 内文识别</th><th>建议新文件名</th><th>状态</th><th></th>
    </tr></thead><tbody>`;
    if (!rows.length) {
      html += `<tr><td colspan="7" class="nt-empty">没有找到箱唛 PDF。放入新的箱唛文件后点「重新扫描」。</td></tr>`;
    }
    for (const r of rows) {
      const canCheck = r.status === 'ok';
      const rawTip = r.carrierRaw ? ' title="' + esc('PDF 内文：' + r.carrierRaw) + '"' : '';
      const info = r.isMark
        ? `<span class="nt-counts">${esc((r.counts || []).join(' + '))} 件</span>
           <span class="nt-meta"${rawTip}>${r.carrier
             ? esc(r.carrier) + (r.carrierKnown ? '' : ' <span class="nt-new" title="词典里没有这个快递，已按内文自动归一化；可加入词典固定写法">新公司</span>')
             : '<span class="nt-unknown">快递未识别</span>'} · ${r.pages} 页 · 共 ${r.total} 件</span>`
        : `<span class="nt-meta">${esc(r.reason || '非箱唛')}</span>`;
      const status = r.status === 'ok' ? '<span class="nt-status todo">待改名</span>'
        : r.status === 'same' ? '<span class="nt-status done">已规范</span>'
        : r.status === 'unknown' ? '<span class="nt-status unknown" title="识别不出快递公司，已保留原名；可在命名规则里补充别名">快递未识别</span>'
        : '<span class="nt-status skip">非箱唛</span>';
      html += `<tr class="${NS.selected.has(r.path) ? 'picked' : ''}">
        <td><input type="checkbox" data-ntcheck="${esc(r.path)}" ${canCheck ? '' : 'disabled'} ${NS.selected.has(r.path) ? 'checked' : ''}></td>
        <td class="nt-dir" title="${esc(r.dir)}">${esc(r.dir || '根目录')}</td>
        <td class="nt-name" title="${esc(r.name)}"><span class="nt-link" data-ntopen="${esc(r.path)}" title="点击预览该文件">${esc(r.name)}</span></td>
        <td>${info}</td>
        <td class="nt-suggest">${r.suggest ? `<span class="nt-link" data-ntopen="${esc(r.path)}" title="点击预览该文件">${esc(r.suggest)}</span>` : '—'}</td>
        <td>${status}</td>
        <td><button class="btn btn-xs btn-ghost" data-ntdetail="${esc(r.path)}">原文</button></td>
      </tr>`;
    }
    html += '</tbody>';
    q('#namingTable').innerHTML = html;
    const all = q('#ntCheckAll');
    if (all) all.checked = rows.filter(r => r.status === 'ok').length > 0 && rows.filter(r => r.status === 'ok').every(r => NS.selected.has(r.path));
  }

  function renderFoot() {
    const n = NS.selected.size;
    q('#namingFootHint').innerHTML = n
      ? `已选 <strong>${n}</strong> 个文件 · 只写入变更记录、不复制原文件，可在「变更记录」里撤销`
      : '选择要规范命名的箱唛；新放入目录的箱唛会自动处理，无需手动操作';
    q('#btnNamingApply').disabled = n === 0;
  }

  function selectAll() {
    for (const r of NS.rows) if (r.status === 'ok') NS.selected.add(r.path);
    renderTable(); renderFoot();
  }

  function applySelected() {
    const paths = Array.from(NS.selected);
    if (!paths.length) return;
    const list = paths.slice(0, 12).map(p => {
      const r = NS.rows.find(x => x.path === p);
      return `<li>${esc(r ? r.name : p)} <b>→</b> ${esc(r ? r.suggest : '')}</li>`;
    }).join('');
    dialog({
      title: `确认批量改名（${paths.length} 个）`,
      okText: '确认改名',
      bodyHtml: `<div style="line-height:1.75">
        <p>将按当前规则重命名下列箱唛。<strong>只写入变更记录，不复制原文件</strong>，改名可随时撤销恢复原名。</p>
        <ul>${list}${paths.length > 12 ? `<li>…等共 ${paths.length} 个</li>` : ''}</ul>
        <p class="hint">规则：${esc(NS.rule || '')}</p>
      </div>`,
      onOk: async () => (await guard(async () => {
        S.selfActionUntil = Date.now() + 2500;
        const d = await post('/api/naming/apply', { paths });
        toast(`已改名 ${d.changes.length} 个文件${d.skipped.length ? `，跳过 ${d.skipped.length} 个` : ''}`, 'ok');
        NS.selected.clear();
        await refresh(false);
        await Promise.all([scan(), loadLog()]);
        return true;
      })) !== null,
    });
  }

  async function showDetail(p) {
    await guard(async () => {
      const d = await post('/api/naming/detail', { path: p });
      const i = d.info;
      const pages = (i.pageDetails || []).map(x => `<li><b>第 ${x.page} 页</b>：识别件数 <strong>${x.count == null ? '未识别' : x.count + ' 件'}</strong><br><span>${esc(x.text)}</span></li>`).join('');
      dialog({
        title: '箱唛内文识别详情', okText: '关闭',
        bodyHtml: `<div style="line-height:1.7">
          <p><strong>${esc(base(p))}</strong></p>
          <p>是否箱唛：<strong>${i.isMark ? '是' : '否'}</strong> · 快递简称：<strong>${esc(i.carrier || '未识别')}</strong> · 内文原文：<strong>${esc(i.carrierRaw || '—')}</strong> · 识别方式：<strong>${esc(i.carrierSource === 'alias' ? '别名词典' : i.carrierSource === 'stripped' ? '通用归一化自动得出' : '未识别')}</strong></p>
          <p>货号：${esc(i.sku || '—')} · 日期：${esc(i.date || '—')}</p>
          ${i.isMark ? `<ul>${pages}</ul>` : `<p class="hint">${esc(i.reason)}</p>`}
          <p class="hint">件数取「SKU货号… N件 PC单号」这一段，对应标签右下角红框数字。</p>
        </div>`,
        onOk: () => true,
      });
    });
  }

  /* ---------------- 变更记录 ---------------- */
  async function loadLog() {
    const d = await api('/api/naming/log');
    NS.log = d.entries || [];
    const n = NS.log.filter(x => !x.undone).length;
    q('#logCount').textContent = NS.log.length;
    renderLog();
    return n;
  }

  function renderLog() {
    if (!NS.log.length) {
      q('#namingLog').innerHTML = '<div class="nl-empty">还没有改名记录。新放入箱唛或手动应用后，每一次改动（原名、新名、识别到的件数与快递）都会记录在同一个文件里。</div>';
      return;
    }
    q('#namingLog').innerHTML = NS.log.map(e => `
      <div class="nl-item ${e.undone ? 'undone' : ''}">
        <div class="nl-head">
          <span class="nl-kind ${e.auto ? 'auto' : 'manual'}">${e.auto ? '自动' : '手动'}</span>
          <span class="nl-time">${esc(new Date(e.at).toLocaleString('zh-CN'))}</span>
          ${e.undone ? '<span class="nl-undone">已撤销</span>' : `<button class="btn btn-xs btn-ghost" data-ntundo="${esc(e.id)}">撤销恢复原名</button>`}
        </div>
        <div class="nl-path">${esc(e.dir || '根目录')}</div>
        <div class="nl-change"><span>${esc(e.fromName)}</span><b>→</b><strong class="nl-link" data-nlopen="${esc(e.undone ? (e.undoPath || e.from) : e.to)}" title="点击预览当前文件">${esc(e.toName)}</strong></div>
        <div class="nl-meta">${esc((e.counts || []).join(' + '))} 件 · ${esc(e.carrier || '')}${e.carrierRaw ? ' · 内文：' + esc(e.carrierRaw) : ''} · ${e.pages} 页 · 仅记录原名，未复制文件</div>
        ${e.rule ? `<div class="nl-meta">规则：${esc(e.rule)}</div>` : ''}
      </div>`).join('');
  }

  function undo(id) {
    dialog({
      title: '撤销这次改名', okText: '恢复原名', danger: true,
      bodyHtml: '<p>会把文件改回改名前的名字。若原名已被占用，会自动加序号，不会覆盖。</p>',
      onOk: async () => (await guard(async () => {
        S.selfActionUntil = Date.now() + 2500;
        const d = await post('/api/naming/undo', { id });
        toast(`已恢复原名：${d.toName}`, 'ok');
        await refresh(false);
        await Promise.all([scan(), loadLog()]);
        return true;
      })) !== null,
    });
  }

  /* ---------------- 事件 ---------------- */
  function switchTab(name) {
    NS.tab = name;
    qa('.ntab').forEach(b => b.classList.toggle('active', b.dataset.ntab === name));
    qa('.ntab-pane').forEach(p => { p.hidden = p.id !== 'ntab' + name.charAt(0).toUpperCase() + name.slice(1); });
    q('#namingFoot').hidden = name !== 'scan';
  }

  /* 点击文件名 → 关闭命名面板，跳到主面板预览 */
  function jumpToFile(p) {
    if (!p) return;
    close();
    if (typeof findItem === 'function' && !findItem(p)) {
      toast('文件已不在列表中，可能已被改名或删除', 'err');
      return;
    }
    openPreview(p);
  }

  function bind() {
    const btn = q('#btnNaming');
    if (btn) btn.onclick = open;
    q('#namingMask').onclick = close;
    q('#btnNamingClose').onclick = close;
    qa('.ntab').forEach(b => { b.onclick = () => switchTab(b.dataset.ntab); });

    q('#namingShowSkip').onchange = e => { NS.showSkip = e.target.checked; renderTable(); };
    q('#btnNamingRescan').onclick = () => guard(scan);
    q('#btnNamingSelectAll').onclick = selectAll;
    q('#btnNamingApply').onclick = applySelected;
    q('#btnRuleSave').onclick = saveRule;

    ['ruleTemplate', 'ruleSort', 'ruleUnit', 'ruleSep', 'ruleUnknown'].forEach(id => {
      q('#' + id).addEventListener('input', previewRule);
      q('#' + id).addEventListener('change', previewRule);
    });

    q('#btnCarrierBuiltin').onclick = showBuiltin;
    q('#carrierDiscovered').onclick = e => {
      const b = e.target.closest('[data-rcadd]');
      if (b) addAlias(Number(b.dataset.rcadd));
    };

    q('#namingTable').onchange = e => {
      if (e.target.id === 'ntCheckAll') {
        const on = e.target.checked;
        NS.rows.filter(r => r.status === 'ok').forEach(r => on ? NS.selected.add(r.path) : NS.selected.delete(r.path));
        renderTable(); renderFoot();
      } else if (e.target.matches('[data-ntcheck]')) {
        const p = e.target.dataset.ntcheck;
        e.target.checked ? NS.selected.add(p) : NS.selected.delete(p);
        renderTable(); renderFoot();
      }
    };
    q('#namingTable').onclick = e => {
      const b = e.target.closest('[data-ntdetail]');
      if (b) return showDetail(b.dataset.ntdetail);
      const link = e.target.closest('[data-ntopen]');
      if (link) jumpToFile(link.dataset.ntopen);
    };
    q('#namingLog').onclick = e => {
      const b = e.target.closest('[data-ntundo]');
      if (b) return undo(b.dataset.ntundo);
      const link = e.target.closest('[data-nlopen]');
      if (link) jumpToFile(link.dataset.nlopen);
    };
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !q('#namingPanel').hidden && q('#dialog').hidden) close();
    });

    // 自动改名推送：只听 naming 事件，不干扰主面板的 change 通道
    const es = new EventSource('/api/events');
    es.addEventListener('naming', ev => {
      let d; try { d = JSON.parse(ev.data); } catch { return; }
      if (d.auto && d.changes && d.changes.length) {
        const c = d.changes[0];
        toast(`新箱唛已自动改名：${c.fromName} → ${c.toName}（已写入变更记录）`, 'ok');
      }
      if (d.warning) toast(d.warning, 'err');
      refresh(false);
      if (!q('#namingPanel').hidden) { guard(scan); guard(loadLog); }
    });
  }

  bind();
  // 支持 http://127.0.0.1:8777/?naming=1 直接打开命名面板
  if (/[?&]naming=1(?:&|$)/.test(location.search)) open();
})();
