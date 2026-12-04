/* StockFlow – UI layer (vanilla JavaScript). Business rules live in js/store.js */
(() => {
  'use strict';

  const S = StockFlowStore.createStore();
  const { STATUSES, TRANSITIONS } = StockFlowStore;

  /* ============ helpers ============ */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ESC[c]);
  const fmtMoney = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
  const fmtCompact = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(n);
  const fmtNum = (n) => new Intl.NumberFormat('en-US').format(n);
  const fmtDate = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const ago = (ts) => {
    const s = Math.max(0, (Date.now() - new Date(ts)) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    return `${Math.floor(s / 86400)} d ago`;
  };
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  const ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
    package: '<line x1="16.5" y1="9.4" x2="7.5" y2="4.21"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>',
    layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>',
    activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    dollar: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
  };
  const icon = (n, size = 18) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  const STATUS_COLORS = { Pending: '#f59e0b', Processing: '#3b82f6', Shipped: '#8b5cf6', Completed: '#10b981', Cancelled: '#94a3b8' };
  const stockBadge = (p) => {
    const s = S.productStatus(p);
    return `<span class="badge ${s}">${{ ok: 'In stock', low: 'Low stock', out: 'Out of stock' }[s]}</span>`;
  };
  const orderBadge = (st) => `<span class="badge st-${st.toLowerCase()}">${st}</span>`;
  const opts = (list, current) => list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(current) ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const iconBtn = (action, id, ic, label, cls = '', extra = '') =>
    `<button type="button" class="icon-btn ${cls}" data-action="${action}" data-id="${esc(id)}" ${extra} aria-label="${esc(label)}" title="${esc(label)}">${icon(ic, 16)}</button>`;
  const emptyState = (ic, title, text, actions = '', mini = false) =>
    `<div class="empty ${mini ? 'mini' : ''}"><div class="empty-ic">${icon(ic, 28)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${actions ? `<div class="empty-actions">${actions}</div>` : ''}</div>`;

  /* ============ UI state ============ */
  const ui = {
    products: { q: '', category: 'all', sort: 'newest' },
    inventory: { q: '', status: 'all' },
    orders: { q: '', status: 'all' },
    activity: { q: '', group: 'all' },
  };

  /* ============ toasts / modal / confirm ============ */
  function toast(msg, type = 'success') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.innerHTML = `${icon(type === 'success' ? 'check' : 'alert', 20)}<span>${esc(msg)}</span>`;
    $('#toasts').appendChild(el);
    const kill = () => { el.classList.add('out'); setTimeout(() => el.remove(), 260); };
    setTimeout(kill, type === 'error' ? 6000 : 3800);
    el.addEventListener('click', kill);
    while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
  }

  let lastFocus = null;
  function closeModal() {
    $('#modal-root').innerHTML = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    lastFocus = null;
  }

  function showErrors(form, res) {
    $$('.field-error', form).forEach((e) => { e.textContent = ''; });
    $$('.field.invalid', form).forEach((e) => e.classList.remove('invalid'));
    Object.entries(res.fields || {}).forEach(([k, msg]) => {
      const el = $(`.field-error[data-for="${k}"]`, form);
      if (el) { el.textContent = msg; el.closest('.field').classList.add('invalid'); }
    });
    const box = $('.form-error', form);
    if (box) {
      const generalOnly = res.error && res.error !== 'Please fix the highlighted fields.';
      box.hidden = !generalOnly;
      box.textContent = generalOnly ? res.error : '';
    }
    const firstBad = $('.field.invalid input, .field.invalid select', form);
    if (firstBad) firstBad.focus();
  }

  function openModal({ title, body, submitLabel = 'Save', danger = false, wide = false, hideFooter = false, onSubmit, onOpen, attrs = '' }) {
    if (!$('#modal-root').children.length) lastFocus = document.activeElement;
    const root = $('#modal-root');
    root.innerHTML = `
      <div class="overlay"><div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title" ${attrs}>
        <div class="modal-head"><h2 id="modal-title">${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
        <form class="modal-body" novalidate>
          ${body}
          <div class="form-error" role="alert" hidden></div>
          ${hideFooter ? '' : `<div class="modal-foot"><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" type="submit">${esc(submitLabel)}</button></div>`}
        </form>
      </div></div>`;
    const overlay = root.firstElementChild;
    const form = $('form', root);
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) closeModal(); });
    $$('[data-close]', root).forEach((b) => b.addEventListener('click', closeModal));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!onSubmit) return;
      const data = Object.fromEntries(new FormData(form).entries());
      const res = await onSubmit(data, form);
      if (res && res.ok === false) showErrors(form, res);
      else closeModal();
    });
    if (onOpen) onOpen(form);
    const first = $('input:not([type=hidden]), select', form);
    if (first) first.focus();
    else $('.icon-btn', root).focus();
    return form;
  }

  function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false }) {
    return new Promise((resolve) => {
      const root = $('#confirm-root');
      const prev = document.activeElement;
      root.innerHTML = `
        <div class="overlay top"><div class="modal small" role="alertdialog" aria-modal="true" aria-labelledby="cd-t" aria-describedby="cd-m">
          <div class="confirm-ic ${danger ? 'danger' : ''}">${icon(danger ? 'alert' : 'check', 26)}</div>
          <h2 id="cd-t">${esc(title)}</h2><p id="cd-m">${esc(message)}</p>
          <div class="modal-foot center"><button type="button" class="btn ghost" data-r="0">Cancel</button><button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${esc(confirmLabel)}</button></div>
        </div></div>`;
      const overlay = root.firstElementChild;
      const done = (v) => {
        root.innerHTML = '';
        document.removeEventListener('keydown', onKey, true);
        if (prev && prev.focus) prev.focus();
        resolve(v);
      };
      const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
      document.addEventListener('keydown', onKey, true);
      overlay.addEventListener('click', (e) => {
        const b = e.target.closest('[data-r]');
        if (b) done(b.dataset.r === '1');
        else if (e.target === overlay) done(false);
      });
      $('[data-r="0"]', root).focus();
    });
  }

  function download(name, text) {
    const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  /* ============ small view builders ============ */
  const kpiCard = (k) => `
    <section class="card kpi">
      <div class="kpi-top"><span class="kpi-label">${k.label}</span><span class="kpi-ic tone-${k.tone}">${icon(k.icon, 20)}</span></div>
      <div class="kpi-value" data-count="${k.value}" ${k.money ? 'data-fmt="money"' : ''}>${k.money ? fmtMoney(k.value) : fmtNum(k.value)}</div>
      <div class="kpi-sub">${k.sub}</div>
    </section>`;

  function revenueChart(days) {
    const max = Math.max(...days.map((d) => d.value), 1);
    return `<div class="bars" role="img" aria-label="Revenue for each of the last 7 days">${days.map((d, i) => `
      <div class="bar-col" title="${esc(d.label)}: ${fmtMoney(d.value)}">
        <span class="bar-val">${d.value ? fmtCompact(d.value) : ''}</span>
        <div class="bar-wrap"><div class="bar" style="--h:${(d.value / max * 100).toFixed(1)}%;--i:${i}"></div></div>
        <span class="bar-lbl">${esc(d.label)}</span>
      </div>`).join('')}</div>`;
  }

  function donut(counts) {
    const total = STATUSES.reduce((s, k) => s + counts[k], 0);
    if (!total) return emptyState('cart', 'No orders yet', 'Create an order to see the status split.', '', true);
    let acc = 0;
    const stops = STATUSES.filter((s) => counts[s]).map((s) => {
      const from = (acc / total) * 100;
      acc += counts[s];
      return `${STATUS_COLORS[s]} ${from}% ${(acc / total) * 100}%`;
    });
    return `<div class="donut-wrap">
      <div class="donut" style="background:conic-gradient(${stops.join(',')})" role="img" aria-label="${total} orders by status"><div class="donut-hole"><strong>${total}</strong><span>orders</span></div></div>
      <ul class="legend">${STATUSES.map((s) => `<li><i style="background:${STATUS_COLORS[s]}"></i>${s}<b>${counts[s]}</b></li>`).join('')}</ul>
    </div>`;
  }

  function ordersTable(list, compact = false) {
    return `<div class="table-wrap"><table class="tbl"><thead><tr>
      <th>Order</th><th>Customer</th>${compact ? '' : '<th class="num">Items</th>'}<th class="num">Total</th><th>Status</th><th>Date</th>${compact ? '' : '<th class="actions-h">Actions</th>'}
    </tr></thead><tbody>${list.map((o) => `
      <tr class="clickable" data-action="order-view" data-id="${esc(o.id)}">
        <td data-label="Order"><strong>${esc(o.id)}</strong></td>
        <td data-label="Customer"><div class="cell-main"><span>${esc(o.customer)}</span>${o.email ? `<small>${esc(o.email)}</small>` : ''}</div></td>
        ${compact ? '' : `<td data-label="Items" class="num">${o.items.reduce((s, i) => s + i.qty, 0)}</td>`}
        <td data-label="Total" class="num"><strong>${fmtMoney(o.total)}</strong></td>
        <td data-label="Status">${orderBadge(o.status)}</td>
        <td data-label="Date">${fmtDate(o.createdAt)}</td>
        ${compact ? '' : `<td class="actions" data-label="Actions">
          ${iconBtn('order-view', o.id, 'eye', `View ${o.id}`)}
          ${TRANSITIONS[o.status].includes('Cancelled') ? iconBtn('order-status', o.id, 'x', `Cancel ${o.id}`, 'danger', 'data-status="Cancelled"') : ''}
        </td>`}
      </tr>`).join('')}</tbody></table></div>`;
  }

  /* ============ views ============ */
  function greeting() {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  }

  function dashboardView() {
    const st = S.stats();
    if (!S.products().length && !S.orders().length) {
      return `<section class="card">${emptyState('package', 'Welcome to StockFlow',
        'There is no data yet. Load sample data to explore every feature, or start by adding your first product.',
        `<button class="btn primary" data-action="demo" type="button">${icon('database')} Load sample data</button>
         <button class="btn" data-action="product-add" type="button">${icon('plus')} Add product</button>`)}</section>`;
    }
    const kpis = [
      { label: 'Total products', value: st.totalProducts, icon: 'package', tone: 'indigo', sub: `${fmtNum(st.totalUnits)} units on hand` },
      { label: 'Total orders', value: st.totalOrders, icon: 'cart', tone: 'cyan', sub: `${st.pendingOrders} pending · ${st.todayOrders} today` },
      { label: 'Total revenue', value: st.revenue, money: true, icon: 'dollar', tone: 'emerald', sub: `${fmtMoney(st.completedRevenue)} completed · excl. cancelled` },
      { label: 'Low-stock products', value: st.lowStockCount, icon: 'alert', tone: 'amber', sub: `${st.outOfStockCount} out of stock` },
    ];
    const low = st.lowStock.slice(0, 6);
    const maxQty = Math.max(...st.topSelling.map((t) => t.qty), 1);
    return `
      <section class="hero">
        <div><h2>${greeting()}, Admin 👋</h2><p>Here is the live picture of your inventory and orders. Everything below is calculated from your data.</p></div>
        <div class="hero-stats">
          <div class="hero-stat"><span>Inventory value</span><strong>${fmtMoney(st.inventoryValue)}</strong></div>
          <div class="hero-stat"><span>Orders today</span><strong>${st.todayOrders}</strong></div>
        </div>
      </section>
      ${st.lowStockCount ? `<div class="alert-banner" role="status"><span class="pulse"></span><span class="txt">${st.lowStockCount} product${st.lowStockCount > 1 ? 's need' : ' needs'} restocking${st.outOfStockCount ? ` (${st.outOfStockCount} out of stock)` : ''}.</span><button class="btn sm" type="button" data-action="goto" data-route="inventory">Review stock</button></div>` : ''}
      <div class="kpi-grid">${kpis.map(kpiCard).join('')}</div>
      <div class="grid-2col">
        <section class="card"><div class="card-head"><h3>Revenue · last 7 days</h3></div>${revenueChart(st.revenueByDay)}</section>
        <section class="card"><div class="card-head"><h3>Orders by status</h3></div>${donut(st.statusCounts)}</section>
      </div>
      <div class="grid-2col">
        <section class="card"><div class="card-head"><h3>Low-stock products</h3><a data-action="goto" data-route="inventory" role="link" tabindex="0">Manage</a></div>
          ${low.length ? `<div class="rows">${low.map((p) => `
            <div class="row"><div class="grow"><strong>${esc(p.name)}</strong><small>${esc(p.sku)} · alert at ≤ ${p.threshold}</small></div>
              <div style="text-align:right"><strong>${p.stock}</strong>${stockBadge(p)}</div></div>`).join('')}</div>`
            : emptyState('check', 'All stocked up', 'No product is below its threshold.', '', true)}
        </section>
        <section class="card"><div class="card-head"><h3>Top-selling products</h3></div>
          ${st.topSelling.length ? `<div class="rows">${st.topSelling.map((t, i) => `
            <div class="row"><span class="rank">${i + 1}</span><div class="grow"><strong>${esc(t.name)}</strong><small>${fmtMoney(t.revenue)} revenue</small>
              <div class="meter"><i style="--w:${(t.qty / maxQty * 100).toFixed(0)}%"></i></div></div><strong>${t.qty} sold</strong></div>`).join('')}</div>`
            : emptyState('cart', 'No sales yet', 'Top sellers appear after the first order.', '', true)}
        </section>
      </div>
      <section class="card"><div class="card-head"><h3>Recent orders</h3><a data-action="goto" data-route="orders" role="link" tabindex="0">View all</a></div>
        ${st.recentOrders.length ? ordersTable(st.recentOrders, true) : emptyState('cart', 'No orders yet', 'Create the first order from the Orders page.', `<button class="btn primary" type="button" data-action="order-new">${icon('plus')} New order</button>`, true)}
      </section>`;
  }

  /* ----- products ----- */
  function productsActions() {
    return `<button class="btn" type="button" data-action="product-import">${icon('upload', 16)} Import CSV</button>
      <button class="btn" type="button" data-action="export" data-kind="products">${icon('download', 16)} Export CSV</button>
      <button class="btn primary" type="button" data-action="product-add">${icon('plus', 16)} Add product</button>`;
  }
  function productsView() {
    const cats = S.categories();
    if (ui.products.category !== 'all' && !cats.includes(ui.products.category)) ui.products.category = 'all';
    return `
      <div class="toolbar">
        <label class="search">${icon('search', 18)}<input type="search" placeholder="Search by name, SKU or category" value="${esc(ui.products.q)}" data-filter="products.q" aria-label="Search products"></label>
        <select data-filter="products.category" aria-label="Filter by category"><option value="all">All categories</option>${opts(cats.map((c) => [c, c]), ui.products.category)}</select>
        <select data-filter="products.sort" aria-label="Sort products">${opts([['newest', 'Newest first'], ['name-asc', 'Name A–Z'], ['price-asc', 'Price: low to high'], ['price-desc', 'Price: high to low'], ['stock-asc', 'Stock: low to high'], ['stock-desc', 'Stock: high to low']], ui.products.sort)}</select>
      </div>
      <div id="results">${productsResults()}</div>`;
  }
  function productsResults() {
    const all = S.products();
    if (!all.length) {
      return `<div class="card">${emptyState('package', 'No products yet', 'Add your first product, import a CSV file, or load sample data.',
        `<button class="btn primary" type="button" data-action="product-add">${icon('plus', 16)} Add product</button><button class="btn" type="button" data-action="demo">${icon('database', 16)} Load sample data</button>`)}</div>`;
    }
    const list = S.listProducts(ui.products);
    if (!list.length) return `<div class="card">${emptyState('search', 'No matching products', 'Try a different search word or clear the filters.')}</div>`;
    return `<p class="result-count">Showing ${list.length} of ${all.length} products</p>
      <div class="table-wrap"><table class="tbl"><thead><tr>
        <th>Product</th><th>SKU</th><th>Category</th><th class="num">Price</th><th class="num">Stock</th><th>Status</th><th class="actions-h">Actions</th>
      </tr></thead><tbody>${list.map((p) => `<tr>
        <td data-label="Product"><div class="cell-main"><strong>${esc(p.name)}</strong><small>${esc(p.id)}</small></div></td>
        <td data-label="SKU"><code>${esc(p.sku)}</code></td>
        <td data-label="Category">${esc(p.category)}</td>
        <td data-label="Price" class="num">${fmtMoney(p.price)}</td>
        <td data-label="Stock" class="num"><span><strong>${fmtNum(p.stock)}</strong> <small class="muted">alert ≤ ${p.threshold}</small></span></td>
        <td data-label="Status">${stockBadge(p)}</td>
        <td class="actions" data-label="Actions">${iconBtn('product-edit', p.id, 'edit', `Edit ${p.name}`)}${iconBtn('product-delete', p.id, 'trash', `Delete ${p.name}`, 'danger')}</td>
      </tr>`).join('')}</tbody></table></div>`;
  }

  /* ----- inventory ----- */
  function inventoryActions() {
    return `<button class="btn" type="button" data-action="export" data-kind="history">${icon('download', 16)} Export history</button>
      <button class="btn" type="button" data-action="export" data-kind="products">${icon('download', 16)} Export stock</button>`;
  }
  function inventoryView() {
    return `
      <div class="toolbar">
        <label class="search">${icon('search', 18)}<input type="search" placeholder="Search products or SKU" value="${esc(ui.inventory.q)}" data-filter="inventory.q" aria-label="Search inventory"></label>
      </div>
      <div id="results">${inventoryResults()}</div>
      <h2 class="section-title">Stock adjustment history</h2>
      <div id="history">${historyTable()}</div>`;
  }
  function inventoryResults() {
    const all = S.products();
    if (!all.length) return `<div class="card">${emptyState('layers', 'Nothing to track yet', 'Add products first, then manage their stock here.', `<button class="btn primary" type="button" data-action="product-add">${icon('plus', 16)} Add product</button>`)}</div>`;
    const count = { all: all.length, ok: 0, low: 0, out: 0 };
    all.forEach((p) => { count[S.productStatus(p)]++; });
    const needle = ui.inventory.q.trim().toLowerCase();
    const list = all.filter((p) => (ui.inventory.status === 'all' || S.productStatus(p) === ui.inventory.status) &&
      (!needle || p.name.toLowerCase().includes(needle) || p.sku.toLowerCase().includes(needle)));
    const chip = (key, label) => `<button type="button" class="chip ${ui.inventory.status === key ? 'active' : ''}" data-action="inv-filter" data-status="${key}">${label}<b>${count[key]}</b></button>`;
    return `<div class="chips">${chip('all', 'All')}${chip('ok', 'In stock')}${chip('low', 'Low stock')}${chip('out', 'Out of stock')}</div>` +
      (!list.length ? `<div class="card">${emptyState('search', 'No matching products', 'Change the status chip or the search word.')}</div>` :
      `<div class="table-wrap"><table class="tbl"><thead><tr>
        <th>Product</th><th class="num">In stock</th><th>Level</th><th class="num">Threshold</th><th>Status</th><th class="actions-h">Adjust</th>
      </tr></thead><tbody>${list.map((p) => {
        const s = S.productStatus(p);
        const pct = Math.min(100, Math.round((p.stock / Math.max(p.threshold * 3, 1)) * 100));
        return `<tr>
          <td data-label="Product"><div class="cell-main"><strong>${esc(p.name)}</strong><small>${esc(p.sku)}</small></div></td>
          <td data-label="In stock" class="num"><strong>${fmtNum(p.stock)}</strong></td>
          <td data-label="Level" style="min-width:130px"><div class="meter ${s}"><i style="--w:${pct}%"></i></div></td>
          <td data-label="Threshold" class="num"><button type="button" class="btn sm" data-action="threshold" data-id="${esc(p.id)}" title="Change low-stock threshold">≤ ${p.threshold} ${icon('sliders', 14)}</button></td>
          <td data-label="Status">${stockBadge(p)}</td>
          <td class="actions" data-label="Adjust">${iconBtn('stock', p.id, 'plus', `Increase stock of ${p.name}`, 'ok', 'data-type="increase"')}${iconBtn('stock', p.id, 'minus', `Decrease stock of ${p.name}`, 'danger', `data-type="decrease"${p.stock <= 0 ? ' disabled' : ''}`)}</td>
        </tr>`;
      }).join('')}</tbody></table></div>`);
  }
  function historyTable() {
    const list = S.adjustments().slice(0, 60);
    if (!list.length) return `<div class="card">${emptyState('clock', 'No stock movements yet', 'Every increase, decrease, order and cancellation will be listed here.', '', true)}</div>`;
    const label = { initial: 'Initial stock', increase: 'Increase', decrease: 'Decrease', order: 'Order', restore: 'Order cancelled', edit: 'Edited' };
    return `<div class="table-wrap"><table class="tbl"><thead><tr><th>Time</th><th>Product</th><th>Type</th><th class="num">Change</th><th class="num">Before → After</th><th>Reason</th></tr></thead><tbody>
      ${list.map((a) => `<tr>
        <td data-label="Time">${fmtDate(a.ts)}</td>
        <td data-label="Product"><div class="cell-main"><strong>${esc(a.productName)}</strong><small>${esc(a.sku)}</small></div></td>
        <td data-label="Type">${label[a.type] || esc(a.type)}</td>
        <td data-label="Change" class="num"><span class="${a.delta >= 0 ? 'delta-pos' : 'delta-neg'}">${a.delta > 0 ? '+' : ''}${a.delta}</span></td>
        <td data-label="Before → After" class="num">${a.before} → ${a.after}</td>
        <td data-label="Reason">${esc(a.reason)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  /* ----- orders ----- */
  function ordersActions() {
    return `<button class="btn" type="button" data-action="export" data-kind="orders">${icon('download', 16)} Export CSV</button>
      <button class="btn primary" type="button" data-action="order-new">${icon('plus', 16)} New order</button>`;
  }
  function ordersView() {
    return `
      <div class="toolbar">
        <label class="search">${icon('search', 18)}<input type="search" placeholder="Search order ID, customer or product" value="${esc(ui.orders.q)}" data-filter="orders.q" aria-label="Search orders"></label>
        <select data-filter="orders.status" aria-label="Filter by status"><option value="all">All statuses</option>${opts(STATUSES.map((s) => [s, s]), ui.orders.status)}</select>
      </div>
      <div id="results">${ordersResults()}</div>`;
  }
  function ordersResults() {
    const all = S.orders();
    if (!all.length) return `<div class="card">${emptyState('cart', 'No orders yet', 'Create your first customer order. Stock is reduced automatically.', `<button class="btn primary" type="button" data-action="order-new">${icon('plus', 16)} New order</button>`)}</div>`;
    const list = S.listOrders(ui.orders);
    if (!list.length) return `<div class="card">${emptyState('search', 'No matching orders', 'Try another search word or status.')}</div>`;
    return `<p class="result-count">Showing ${list.length} of ${all.length} orders</p>${ordersTable(list)}`;
  }

  /* ----- activity ----- */
  const groupOf = (t) => (t.startsWith('product') ? 'product' : t === 'stock_adjusted' || t === 'threshold_updated' ? 'inventory' : t.startsWith('order') ? 'order' : 'system');
  function activityView() {
    return `
      <div class="toolbar">
        <label class="search">${icon('search', 18)}<input type="search" placeholder="Search the activity log" value="${esc(ui.activity.q)}" data-filter="activity.q" aria-label="Search activity"></label>
        <select data-filter="activity.group" aria-label="Filter activity">${opts([['all', 'All activity'], ['product', 'Products'], ['inventory', 'Inventory'], ['order', 'Orders'], ['system', 'System']], ui.activity.group)}</select>
      </div>
      <div id="results">${activityResults()}</div>`;
  }
  function activityResults() {
    const all = S.activity();
    if (!all.length) return `<div class="card">${emptyState('activity', 'No activity yet', 'Product changes, stock adjustments and orders are recorded here with a timestamp.')}</div>`;
    const needle = ui.activity.q.trim().toLowerCase();
    const list = all.filter((a) => (ui.activity.group === 'all' || groupOf(a.type) === ui.activity.group) && (!needle || a.description.toLowerCase().includes(needle)));
    if (!list.length) return `<div class="card">${emptyState('search', 'No matching activity', 'Try another search word or filter.')}</div>`;
    const ic = { product_created: 'plus', product_updated: 'edit', product_deleted: 'trash', products_imported: 'upload', stock_adjusted: 'layers', threshold_updated: 'sliders', order_created: 'cart', order_status: 'refresh', order_cancelled: 'x', system: 'database' };
    return `<p class="result-count">Showing ${list.length} of ${all.length} activities</p><section class="card"><div class="timeline">${list.slice(0, 150).map((a) => {
      const g = a.type === 'order_cancelled' ? 'cancel' : groupOf(a.type);
      return `<div class="tl-item"><span class="tl-ic ${g}">${icon(ic[a.type] || 'activity', 18)}</span>
        <div class="tl-body"><p>${esc(a.description)}</p><small title="${esc(new Date(a.ts).toLocaleString())}">${fmtDate(a.ts)} · ${ago(a.ts)}</small></div></div>`;
    }).join('')}</div></section>`;
  }

  const views = {
    dashboard: { title: 'Dashboard', sub: 'Live overview of your inventory and sales.', render: dashboardView, actions: () => `<button class="btn" type="button" data-action="product-add">${icon('plus', 16)} Add product</button><button class="btn primary" type="button" data-action="order-new">${icon('plus', 16)} New order</button>` },
    products: { title: 'Products', sub: 'Add, edit, search and organise your catalogue.', render: productsView, results: productsResults, actions: productsActions },
    inventory: { title: 'Inventory', sub: 'Track stock levels, thresholds and every stock movement.', render: inventoryView, results: inventoryResults, actions: inventoryActions },
    orders: { title: 'Orders', sub: 'Create orders, follow their status and cancel safely.', render: ordersView, results: ordersResults, actions: ordersActions },
    activity: { title: 'Activity log', sub: 'A timestamped record of important actions.', render: activityView, results: activityResults },
  };
  const NAV = [
    { id: 'dashboard', label: 'Dashboard', icon: 'grid' },
    { id: 'products', label: 'Products', icon: 'package' },
    { id: 'inventory', label: 'Inventory', icon: 'layers' },
    { id: 'orders', label: 'Orders', icon: 'cart' },
    { id: 'activity', label: 'Activity', icon: 'activity' },
  ];

  /* ============ router / painting ============ */
  const currentRoute = () => { const h = location.hash.replace(/^#\/?/, ''); return views[h] ? h : 'dashboard'; };

  function renderNav() {
    const st = S.stats();
    const badge = { inventory: st.lowStockCount ? `<span class="nav-badge" title="Low or out of stock">${st.lowStockCount}</span>` : '', orders: st.pendingOrders ? `<span class="nav-badge soft" title="Pending orders">${st.pendingOrders}</span>` : '' };
    const cur = currentRoute();
    $('#nav').innerHTML = NAV.map((n) => `<a href="#/${n.id}" class="${n.id === cur ? 'active' : ''}" ${n.id === cur ? 'aria-current="page"' : ''}>${icon(n.icon, 20)}<span class="nav-text">${n.label}</span>${badge[n.id] || ''}</a>`).join('');
  }

  const skeleton = () => `<div class="page"><div class="sk sk-title"></div><div class="sk-grid">${'<div class="sk sk-card"></div>'.repeat(4)}</div><div class="sk sk-block"></div></div>`;

  function animateCounts(root) {
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    $$('[data-count]', root).forEach((el) => {
      const to = Number(el.dataset.count);
      const money = el.dataset.fmt === 'money';
      const out = (v) => (money ? fmtMoney(v) : fmtNum(Math.round(v)));
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / 800);
        el.textContent = out(to * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  function paint(animate) {
    const id = currentRoute();
    const v = views[id];
    const view = $('#view');
    try {
      view.innerHTML = `<div class="page ${animate ? 'enter' : ''}">
        <div class="page-head"><div><h1>${v.title}</h1><p>${v.sub}</p></div><div class="page-actions">${v.actions ? v.actions() : ''}</div></div>
        ${v.render()}</div>`;
    } catch (err) {
      console.error(err);
      view.innerHTML = `<section class="card">${emptyState('alert', 'Something went wrong', 'The page could not be displayed. Your saved data was not changed.', `<button class="btn primary" type="button" data-action="reload">${icon('refresh', 16)} Reload</button>`)}</section>`;
    }
    view.removeAttribute('aria-busy');
    renderNav();
    if (animate) animateCounts(view);
  }
  const refresh = () => paint(false);

  let routeToken = 0;
  function go() {
    const id = currentRoute();
    const token = ++routeToken;
    document.title = `${views[id].title} · StockFlow`;
    renderNav();
    const view = $('#view');
    view.setAttribute('aria-busy', 'true');
    view.innerHTML = skeleton(); // loading state
    setTimeout(() => { if (token === routeToken) { paint(true); window.scrollTo({ top: 0 }); } }, 350);
  }

  /* ============ forms ============ */
  const field = (name, label, value, o = {}) => `
    <label class="field ${o.span ? 'span-2' : ''}"><span class="lbl">${label}${o.req ? ' <i>*</i>' : ''}</span>
      <input name="${name}" type="${o.type || 'text'}" value="${esc(value)}" ${o.attrs || ''} autocomplete="off">
      <small class="field-error" data-for="${name}"></small></label>`;

  function productModal(id) {
    const p = id ? S.getProduct(id) : null;
    if (id && !p) { toast('Product not found.', 'error'); return; }
    const v = p || { name: '', sku: '', category: '', price: '', stock: 0, threshold: 5 };
    openModal({
      title: p ? 'Edit product' : 'Add product', submitLabel: p ? 'Save changes' : 'Add product', wide: true,
      body: `<div class="grid-2">
        ${field('name', 'Product name', v.name, { req: true, span: true, attrs: 'maxlength="80" placeholder="e.g. Nova Wireless Mouse"' })}
        ${field('sku', 'SKU', v.sku, { req: true, attrs: 'maxlength="40" placeholder="e.g. NOVA-MS-01" style="text-transform:uppercase"' })}
        <label class="field"><span class="lbl">Category <i>*</i></span><input name="category" list="cat-list" value="${esc(v.category)}" maxlength="40" placeholder="e.g. Accessories" autocomplete="off"><datalist id="cat-list">${S.categories().map((c) => `<option value="${esc(c)}">`).join('')}</datalist><small class="field-error" data-for="category"></small></label>
        ${field('price', 'Price (USD)', v.price, { req: true, type: 'number', attrs: 'min="0" step="0.01" inputmode="decimal" placeholder="0.00"' })}
        ${field('stock', 'Stock quantity', v.stock, { req: true, type: 'number', attrs: 'min="0" step="1" inputmode="numeric"' })}
        ${field('threshold', 'Low-stock threshold', v.threshold, { req: true, type: 'number', attrs: 'min="0" step="1" inputmode="numeric"' })}
      </div><p class="hint">You get a low-stock warning when stock is equal to or below the threshold.${p ? '' : ' The product ID is created automatically.'}</p>`,
      onSubmit: (data) => {
        const res = p ? S.updateProduct(p.id, data) : S.addProduct(data);
        if (res.ok) { toast(p ? 'Product updated.' : 'Product added.'); afterChange(); }
        return res;
      },
    });
  }

  async function deleteProduct(id) {
    const p = S.getProduct(id);
    if (!p) return;
    const yes = await confirmDialog({ title: 'Delete this product?', message: `"${p.name}" will be removed from the catalogue. This cannot be undone.`, confirmLabel: 'Delete product', danger: true });
    if (!yes) return;
    const res = S.deleteProduct(id);
    if (!res.ok) { toast(res.error, 'error'); return; }
    toast(`Deleted ${p.name}.`);
    afterChange();
  }

  function stockModal(id, type) {
    const p = S.getProduct(id);
    if (!p) return;
    const inc = type === 'increase';
    openModal({
      title: `${inc ? 'Increase' : 'Decrease'} stock`, submitLabel: inc ? 'Add stock' : 'Remove stock', danger: !inc,
      body: `<div class="info-box"><span><strong>${esc(p.name)}</strong> · ${esc(p.sku)}</span><span>Current stock: <strong>${p.stock}</strong></span></div>
        <div class="grid-2">
          ${field('qty', 'Quantity', 1, { req: true, type: 'number', attrs: `min="1" step="1" inputmode="numeric"${inc ? '' : ` max="${p.stock}"`}` })}
          <label class="field"><span class="lbl">Reason</span><input name="reason" list="reason-list" placeholder="${inc ? 'e.g. Restock' : 'e.g. Damaged'}" maxlength="80" autocomplete="off"><datalist id="reason-list">${(inc ? ['Restock', 'Returned by customer', 'Stocktake correction'] : ['Damaged', 'Lost', 'Stocktake correction']).map((r) => `<option value="${r}">`).join('')}</datalist></label>
        </div><div class="info-box"><span>New stock after this change</span><strong id="stock-preview">${p.stock + (inc ? 1 : -1)}</strong></div>`,
      onOpen: (form) => {
        const upd = () => {
          const n = Number($('[name=qty]', form).value);
          const val = p.stock + (inc ? n : -n);
          $('#stock-preview').textContent = Number.isInteger(n) && n >= 1 ? String(val) : '—';
        };
        $('[name=qty]', form).addEventListener('input', upd);
      },
      onSubmit: (data) => {
        const before = statusSnapshot();
        const res = S.adjustStock(id, { type, qty: data.qty, reason: data.reason });
        if (res.ok) { toast(`Stock ${inc ? 'increased' : 'decreased'}: ${p.name} now has ${res.data.stock}.`); warnNewLow(before); afterChange(); }
        return res;
      },
    });
  }

  function thresholdModal(id) {
    const p = S.getProduct(id);
    if (!p) return;
    openModal({
      title: 'Low-stock threshold', submitLabel: 'Save threshold',
      body: `<div class="info-box"><span><strong>${esc(p.name)}</strong> · ${esc(p.sku)}</span><span>Stock: <strong>${p.stock}</strong></span></div>
        ${field('threshold', 'Warn me when stock is at or below', p.threshold, { req: true, type: 'number', attrs: 'min="0" step="1" inputmode="numeric"' })}`,
      onSubmit: (data) => {
        const res = S.setThreshold(id, data.threshold);
        if (res.ok) { toast('Threshold saved.'); afterChange(); }
        return res;
      },
    });
  }

  /* orders form */
  const productOptions = () => `<option value="">Select a product…</option>` + S.products().map((p) =>
    `<option value="${esc(p.id)}" ${p.stock <= 0 ? 'disabled' : ''}>${esc(p.name)} · ${esc(p.sku)} — ${p.stock > 0 ? `${p.stock} in stock` : 'out of stock'}</option>`).join('');
  const itemRow = () => `<div class="item-row">
      <select name="productId" aria-label="Product">${productOptions()}</select>
      <input name="qty" type="number" min="1" step="1" value="1" inputmode="numeric" aria-label="Quantity">
      <span class="line-total">${fmtMoney(0)}</span>
      <button type="button" class="icon-btn" data-action="item-remove" aria-label="Remove this item">${icon('x', 16)}</button>
      <small class="row-hint"></small></div>`;

  function updateOrderPreview(form) {
    let total = 0;
    $$('.item-row', form).forEach((row) => {
      const p = S.getProduct($('[name=productId]', row).value);
      const qty = Number($('[name=qty]', row).value);
      const line = p && Number.isInteger(qty) && qty > 0 ? p.price * qty : 0;
      total += line;
      $('.line-total', row).textContent = fmtMoney(line);
      $('.row-hint', row).textContent = p && qty > p.stock ? `Only ${p.stock} available.` : '';
    });
    $('#order-total', form).textContent = fmtMoney(total);
  }

  function orderModal() {
    if (!S.products().some((p) => p.stock > 0)) {
      openModal({ title: 'New order', hideFooter: true, body: emptyState('package', 'Nothing to sell yet', 'There are no products in stock. Add a product or restock first.', `<button type="button" class="btn primary" data-action="goto" data-route="products" data-close>${icon('package', 16)} Go to products</button>`, true) });
      return;
    }
    openModal({
      title: 'Create order', submitLabel: 'Create order', wide: true,
      body: `<div class="grid-2">
          ${field('customer', 'Customer name', '', { req: true, attrs: 'maxlength="60" placeholder="e.g. Amelia Brooks"' })}
          ${field('email', 'Email (optional)', '', { type: 'email', attrs: 'placeholder="customer@example.com"' })}
        </div>
        <div><span class="lbl" style="font-weight:600;font-size:13.5px">Items <i style="color:var(--danger);font-style:normal">*</i></span>
          <div class="item-rows" id="item-rows" style="margin-top:8px">${itemRow()}</div>
          <button type="button" class="btn sm" data-action="item-add" style="margin-top:10px">${icon('plus', 14)} Add another product</button></div>
        <div class="order-total"><span>Total</span><span id="order-total">${fmtMoney(0)}</span></div>
        <p class="hint">Creating the order reduces stock right away. Cancelling it later puts the stock back.</p>`,
      onOpen: (form) => {
        form.addEventListener('input', () => updateOrderPreview(form));
        form.addEventListener('change', () => updateOrderPreview(form));
      },
      onSubmit: (data, form) => {
        const items = $$('.item-row', form).map((r) => ({ productId: $('[name=productId]', r).value, qty: $('[name=qty]', r).value }));
        const before = statusSnapshot();
        const res = S.createOrder({ customer: data.customer, email: data.email, items });
        if (res.ok) { toast(`Order ${res.data.id} created. Stock updated.`); warnNewLow(before); afterChange(); }
        return res;
      },
    });
  }

  function showOrder(id) {
    const o = S.getOrder(id);
    if (!o) { toast('Order not found.', 'error'); return; }
    const next = TRANSITIONS[o.status].filter((s) => s !== 'Cancelled');
    const canCancel = TRANSITIONS[o.status].includes('Cancelled');
    openModal({
      title: `Order ${o.id}`, wide: true, hideFooter: true, attrs: `data-order="${esc(o.id)}"`,
      body: `<div class="kv">
          <div><span>Customer</span><strong>${esc(o.customer)}</strong></div>
          <div><span>Email</span><strong>${o.email ? esc(o.email) : '—'}</strong></div>
          <div><span>Status</span><strong>${orderBadge(o.status)}</strong></div>
          <div><span>Created</span><strong>${fmtDate(o.createdAt)}</strong></div>
        </div>
        <div class="table-wrap"><table class="tbl" style="min-width:0"><thead><tr><th>Product</th><th class="num">Price</th><th class="num">Qty</th><th class="num">Subtotal</th></tr></thead><tbody>
          ${o.items.map((i) => `<tr><td data-label="Product"><div class="cell-main"><strong>${esc(i.name)}</strong><small>${esc(i.sku)}</small></div></td><td data-label="Price" class="num">${fmtMoney(i.price)}</td><td data-label="Qty" class="num">${i.qty}</td><td data-label="Subtotal" class="num">${fmtMoney(i.price * i.qty)}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="order-total"><span>Total</span><span>${fmtMoney(o.total)}</span></div>
        <div><strong style="font-size:14px">Status history</strong>
          <ul class="hist" style="margin-top:8px">${o.history.map((h) => `<li>${orderBadge(h.status)} ${fmtDate(h.ts)}</li>`).join('')}</ul></div>
        ${next.length || canCancel ? `<div><strong style="font-size:14px">Update status</strong>
          <div class="steps" style="margin-top:8px">
            ${next.map((s) => `<button type="button" class="btn sm" data-action="order-status" data-id="${esc(o.id)}" data-status="${s}">Mark ${s}</button>`).join('')}
            ${canCancel ? `<button type="button" class="btn sm danger" data-action="order-status" data-id="${esc(o.id)}" data-status="Cancelled">${icon('x', 14)} Cancel order</button>` : ''}
          </div></div>` : `<p class="hint">${o.status === 'Cancelled' ? 'This order is cancelled and its stock was restored. It cannot be changed.' : 'This order is completed and final. It cannot be moved back.'}</p>`}`,
    });
  }

  async function changeStatus(id, status) {
    const o = S.getOrder(id);
    if (!o) return;
    if (status === 'Cancelled' || status === 'Completed') {
      const cancel = status === 'Cancelled';
      const yes = await confirmDialog({
        title: cancel ? 'Cancel this order?' : 'Mark order as completed?',
        message: cancel ? `Order ${id} will be cancelled and its stock will be put back. You cannot undo this.` : `Order ${id} will be completed. After that it cannot be moved back to Pending.`,
        confirmLabel: cancel ? 'Cancel order' : 'Mark completed', danger: cancel,
      });
      if (!yes) return;
    }
    const res = S.updateOrderStatus(id, status);
    if (!res.ok) { toast(res.error, 'error'); return; }
    toast(status === 'Cancelled' ? `Order ${id} cancelled. Stock restored.` : `Order ${id} is now ${status}.`);
    afterChange();
    if ($('.modal[data-order]')) showOrder(id);
  }

  /* ============ smart low-stock alerts ============ */
  const statusSnapshot = () => Object.fromEntries(S.products().map((p) => [p.id, S.productStatus(p)]));
  function warnNewLow(before) {
    S.products().forEach((p) => {
      const now = S.productStatus(p);
      if (now !== 'ok' && before[p.id] !== now && before[p.id] !== 'out') {
        toast(now === 'out' ? `${p.name} is now OUT of stock.` : `${p.name} is running low (${p.stock} left).`, 'warn');
      }
    });
  }

  function afterChange() {
    const err = S.persistError();
    if (err) toast('Could not save to this browser (storage full or blocked). Changes may be lost on reload.', 'error');
    refresh();
  }

  /* ============ data tools ============ */
  function dataMenu() {
    openModal({
      title: 'Data tools', hideFooter: true,
      body: `<div class="action-list">
        <button type="button" class="btn" data-action="demo" data-close>${icon('database', 16)} Load sample data</button>
        <button type="button" class="btn" data-action="product-import" data-close>${icon('upload', 16)} Import products from CSV</button>
        <button type="button" class="btn" data-action="export" data-kind="products">${icon('download', 16)} Export products (CSV)</button>
        <button type="button" class="btn" data-action="export" data-kind="orders">${icon('download', 16)} Export orders (CSV)</button>
        <button type="button" class="btn" data-action="export" data-kind="history">${icon('download', 16)} Export stock history (CSV)</button>
        <button type="button" class="btn danger" data-action="reset" data-close>${icon('trash', 16)} Reset all data</button>
      </div><p class="hint">Data is stored only in this browser (LocalStorage). No real customer data is used.</p>`,
    });
  }

  async function loadDemo() {
    if (S.products().length || S.orders().length) {
      const yes = await confirmDialog({ title: 'Replace current data?', message: 'Loading sample data replaces everything you have now (products, orders and logs).', confirmLabel: 'Load sample data', danger: true });
      if (!yes) return;
    }
    S.seedDemo();
    toast('Sample data loaded: 12 products and 10 orders.');
    afterChange();
    if (currentRoute() !== 'dashboard') location.hash = '#/dashboard';
  }

  async function resetAll() {
    const yes = await confirmDialog({ title: 'Reset all data?', message: 'All products, orders, stock history and activity will be deleted from this browser.', confirmLabel: 'Delete everything', danger: true });
    if (!yes) return;
    S.reset();
    toast('All data was reset.');
    afterChange();
  }

  function exportCSV(kind) {
    const map = { products: ['stockflow-products.csv', S.productsCSV], orders: ['stockflow-orders.csv', S.ordersCSV], history: ['stockflow-stock-history.csv', S.adjustmentsCSV] };
    const [name, fn] = map[kind] || [];
    if (!fn) return;
    download(name, fn());
    toast(`Downloaded ${name}.`);
  }

  function importModal() {
    const sample = 'name,sku,category,price,stock,threshold\nPixel Webcam,PIXEL-WC-01,Electronics,49.90,14,5\nSnap Phone Stand,SNAP-PS-02,Accessories,9.50,40,10';
    const form = openModal({
      title: 'Import products from CSV', hideFooter: true,
      body: `<p class="hint">Required columns: <code>name</code> <code>sku</code> <code>price</code> <code>stock</code>. Optional: <code>category</code> <code>threshold</code>. Rows with errors are skipped.</p>
        <label class="field"><span class="lbl">CSV file</span><input type="file" name="file" accept=".csv,text/csv"></label>
        <button type="button" class="btn sm" data-action="sample-csv">${icon('download', 14)} Download sample file</button>
        <div id="import-result"></div>`,
    });
    $('[name=file]', form).addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const out = $('#import-result');
      if (f.size > 1024 * 1024) { out.innerHTML = '<div class="form-error">File is too large (max 1 MB).</div>'; return; }
      const res = S.importProducts(await f.text());
      if (!res.ok) { out.innerHTML = `<div class="form-error">${esc(res.error)}</div>`; return; }
      const { imported, skipped } = res.data;
      out.innerHTML = `<div class="import-sum"><div class="info-box"><span>Imported</span><strong>${imported}</strong></div>
        ${skipped.length ? `<div class="info-box"><span>Skipped</span><strong>${skipped.length}</strong></div><ul>${skipped.slice(0, 30).map((s) => `<li>Row ${s.row}: ${esc(s.reason)}</li>`).join('')}</ul>` : ''}</div>`;
      toast(`Imported ${imported} product(s)${skipped.length ? `, skipped ${skipped.length}` : ''}.`, imported ? 'success' : 'warn');
      afterChange();
    });
    importModal.sample = sample;
  }

  /* ============ theme ============ */
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('stockflow:theme', t); } catch (e) { /* storage blocked: ignore */ }
    const dark = t === 'dark';
    $('#theme-btn').innerHTML = icon(dark ? 'sun' : 'moon', 18);
    $('#theme-btn').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    $('#theme-btn').title = dark ? 'Switch to light mode' : 'Switch to dark mode';
  }

  /* ============ events ============ */
  const actions = {
    goto: (el) => { location.hash = `#/${el.dataset.route}`; },
    theme: () => applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'),
    data: dataMenu,
    demo: loadDemo,
    reset: resetAll,
    reload: () => location.reload(),
    'product-add': () => productModal(),
    'product-edit': (el) => productModal(el.dataset.id),
    'product-delete': (el) => deleteProduct(el.dataset.id),
    'product-import': importModal,
    'sample-csv': () => download('stockflow-sample-import.csv', importModal.sample),
    export: (el) => exportCSV(el.dataset.kind),
    stock: (el) => { if (!el.disabled) stockModal(el.dataset.id, el.dataset.type); },
    threshold: (el) => thresholdModal(el.dataset.id),
    'inv-filter': (el) => { ui.inventory.status = el.dataset.status; $('#results').innerHTML = inventoryResults(); },
    'order-new': orderModal,
    'order-view': (el) => showOrder(el.dataset.id),
    'order-status': (el) => changeStatus(el.dataset.id, el.dataset.status),
    'item-add': (el) => { $('#item-rows', el.closest('form')).insertAdjacentHTML('beforeend', itemRow()); updateOrderPreview(el.closest('form')); },
    'item-remove': (el) => {
      const form = el.closest('form');
      if ($$('.item-row', form).length > 1) el.closest('.item-row').remove();
      else { $('[name=productId]', form).value = ''; $('[name=qty]', form).value = 1; }
      updateOrderPreview(form);
    },
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    // clicks on buttons inside a clickable table row must not also open the row
    if (el.matches('tr') && e.target.closest('button')) return;
    const fn = actions[el.dataset.action];
    if (!fn) return;
    e.preventDefault();
    if (el.hasAttribute('data-close') && el.closest('#modal-root')) closeModal();
    fn(el);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('#confirm-root').children.length && $('#modal-root').children.length) closeModal();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('a[data-action]')) { e.preventDefault(); actions[e.target.dataset.action](e.target); }
  });
  // The filter value is saved immediately; only the (re)drawing is debounced,
  // so a fast change in one control can never cancel a change made in another.
  const redraw = debounce(() => {
    const box = $('#results');
    const v = views[currentRoute()];
    if (box && v.results) box.innerHTML = v.results();
  }, 120);
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!el.matches('[data-filter]')) return;
    const [view, key] = el.dataset.filter.split('.');
    ui[view][key] = el.value;
    redraw();
  });

  window.addEventListener('hashchange', go);

  /* ============ start ============ */
  applyTheme(document.documentElement.getAttribute('data-theme') || 'light');
  $('#data-btn-mobile').innerHTML = icon('database', 18);
  $('.side-foot .btn').innerHTML = `${icon('database', 18)}<span>Data tools</span>`;
  if (!location.hash) history.replaceState(null, '', '#/dashboard');
  go();
})();
