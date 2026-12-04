/*
 * StockFlow – data layer and business rules.
 * No DOM code in this file, so every rule can be tested in Node (see tests/logic.test.js).
 * All data is saved in LocalStorage under one key.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StockFlowStore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'stockflow:v1';
  const STATUSES = ['Pending', 'Processing', 'Shipped', 'Completed', 'Cancelled'];

  // Allowed order status moves. Completed and Cancelled are final.
  const TRANSITIONS = {
    Pending: ['Processing', 'Shipped', 'Completed', 'Cancelled'],
    Processing: ['Shipped', 'Completed', 'Cancelled'],
    Shipped: ['Completed', 'Cancelled'],
    Completed: [],
    Cancelled: [],
  };
  const OPEN_STATUSES = ['Pending', 'Processing', 'Shipped'];
  const MAX_LOG = 500;
  const MAX_QTY = 100000;

  const ok = (data) => ({ ok: true, data });
  const fail = (error, fields) => ({ ok: false, error, fields: fields || {} });
  const round2 = (n) => Math.round(n * 100) / 100;

  function toInt(v) {
    if (typeof v === 'string') {
      v = v.trim();
      if (v === '') return NaN;
    }
    if (v === null || v === undefined || typeof v === 'boolean') return NaN;
    const n = Number(v);
    return Number.isInteger(n) ? n : NaN;
  }

  function toMoney(v) {
    if (typeof v === 'string') {
      v = v.trim();
      if (v === '') return NaN;
    }
    if (v === null || v === undefined || typeof v === 'boolean') return NaN;
    const n = Number(v);
    return Number.isFinite(n) && round2(n) === n ? n : NaN;
  }

  function productStatus(p) {
    if (p.stock <= 0) return 'out';
    if (p.stock <= p.threshold) return 'low';
    return 'ok';
  }

  /* ---------- CSV helpers ---------- */
  function csvCell(v) {
    if (v === null || v === undefined) return '';
    let s = String(v);
    // Stop spreadsheet formula injection (=, +, -, @) in text cells
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  const toCSV = (header, rows) =>
    [header.join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n');

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;
    text = String(text).replace(/^﻿/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++; } else inQuotes = false;
        } else cell += c;
      } else if (c === '"') inQuotes = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ''));
  }

  /* ---------- storage ---------- */
  function memoryStorage() {
    const m = {};
    return {
      getItem: (k) => (k in m ? m[k] : null),
      setItem: (k, v) => { m[k] = String(v); },
      removeItem: (k) => { delete m[k]; },
    };
  }
  function browserStorage() {
    try {
      const s = window.localStorage;
      s.setItem('__sf', '1');
      s.removeItem('__sf');
      return s;
    } catch (e) {
      return memoryStorage();
    }
  }

  function createStore(storage) {
    storage = storage || browserStorage();
    let clock = () => new Date().toISOString();
    let persistError = null;
    let state = load();

    function blank() {
      return {
        products: [], orders: [], adjustments: [], activity: [],
        seq: { product: 0, order: 1000, adj: 0, act: 0 },
      };
    }

    function load() {
      try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return blank();
        const d = JSON.parse(raw);
        const b = blank();
        if (!d || typeof d !== 'object') return b;
        ['products', 'orders', 'adjustments', 'activity'].forEach((k) => {
          b[k] = Array.isArray(d[k]) ? d[k] : [];
        });
        b.seq = Object.assign(b.seq, d.seq || {});
        return b;
      } catch (e) {
        return blank(); // corrupted data: start clean instead of crashing
      }
    }

    function save() {
      try { storage.setItem(STORAGE_KEY, JSON.stringify(state)); persistError = null; }
      catch (e) { persistError = e; }
    }

    const next = (k) => ++state.seq[k];
    const getProduct = (id) => state.products.find((p) => p.id === id);
    const getOrder = (id) => state.orders.find((o) => o.id === id);

    function log(type, description) {
      state.activity.unshift({ id: 'A-' + next('act'), type, description, ts: clock() });
      if (state.activity.length > MAX_LOG) state.activity.length = MAX_LOG;
    }

    // Every stock movement is written here (manual, order, cancel, edit, initial)
    function recordAdj(p, type, delta, reason) {
      state.adjustments.unshift({
        id: 'S-' + next('adj'),
        productId: p.id, productName: p.name, sku: p.sku,
        type, delta, before: p.stock - delta, after: p.stock,
        reason: reason || '', ts: clock(),
      });
      if (state.adjustments.length > MAX_LOG) state.adjustments.length = MAX_LOG;
    }

    /* ---------- products ---------- */
    function validateProduct(input, excludeId) {
      const errors = {};
      const name = String(input.name == null ? '' : input.name).trim();
      const sku = String(input.sku == null ? '' : input.sku).trim().toUpperCase();
      const category = String(input.category == null ? '' : input.category).trim();
      const price = toMoney(input.price);
      const stock = toInt(input.stock);
      const threshold = toInt(input.threshold);

      if (!name) errors.name = 'Product name is required.';
      else if (name.length > 80) errors.name = 'Name must be 80 characters or less.';

      if (!sku) errors.sku = 'SKU is required.';
      else if (!/^[A-Z0-9][A-Z0-9\-_.]{1,39}$/.test(sku)) errors.sku = 'Use 2-40 letters, numbers, - _ or . (no spaces).';
      else if (state.products.some((p) => p.sku === sku && p.id !== excludeId)) errors.sku = 'This SKU already exists.';

      if (!category) errors.category = 'Category is required.';
      else if (category.length > 40) errors.category = 'Category must be 40 characters or less.';

      if (Number.isNaN(price)) errors.price = 'Enter a valid price (max 2 decimals).';
      else if (price <= 0) errors.price = 'Price must be greater than 0.';
      else if (price > 10000000) errors.price = 'Price is too large.';

      if (Number.isNaN(stock)) errors.stock = 'Stock must be a whole number.';
      else if (stock < 0) errors.stock = 'Stock cannot be negative.';
      else if (stock > MAX_QTY * 10) errors.stock = 'Stock is too large.';

      if (Number.isNaN(threshold)) errors.threshold = 'Threshold must be a whole number.';
      else if (threshold < 0) errors.threshold = 'Threshold cannot be negative.';

      return { errors, value: { name, sku, category, price, stock, threshold } };
    }

    function insertProduct(v) {
      const ts = clock();
      const p = {
        id: 'P-' + String(next('product')).padStart(4, '0'),
        name: v.name, sku: v.sku, category: v.category,
        price: v.price, stock: v.stock, threshold: v.threshold,
        createdAt: ts, updatedAt: ts,
      };
      state.products.unshift(p);
      if (p.stock > 0) recordAdj(p, 'initial', p.stock, 'Initial stock');
      return p;
    }

    function addProduct(input) {
      const { errors, value } = validateProduct(input);
      if (Object.keys(errors).length) return fail('Please fix the highlighted fields.', errors);
      const p = insertProduct(value);
      log('product_created', `Product created: ${p.name} (${p.sku}) with ${p.stock} units in stock`);
      save();
      return ok(p);
    }

    function updateProduct(id, input) {
      const p = getProduct(id);
      if (!p) return fail('Product not found.');
      const { errors, value } = validateProduct(input, id);
      if (Object.keys(errors).length) return fail('Please fix the highlighted fields.', errors);

      const changed = ['name', 'sku', 'category', 'price', 'stock', 'threshold'].filter((k) => p[k] !== value[k]);
      if (!changed.length) return ok(p);

      const delta = value.stock - p.stock;
      Object.assign(p, value, { updatedAt: clock() });
      if (delta !== 0) recordAdj(p, 'edit', delta, 'Edited in product form');
      log('product_updated', `Product updated: ${p.name} (${p.sku}) – changed ${changed.join(', ')}`);
      save();
      return ok(p);
    }

    function deleteProduct(id) {
      const p = getProduct(id);
      if (!p) return fail('Product not found.');
      const blocking = state.orders.filter(
        (o) => OPEN_STATUSES.includes(o.status) && o.items.some((i) => i.productId === id)
      );
      if (blocking.length) {
        return fail(`Cannot delete "${p.name}": it is in ${blocking.length} open order(s) (${blocking.map((o) => o.id).join(', ')}).`);
      }
      state.products = state.products.filter((x) => x.id !== id);
      log('product_deleted', `Product deleted: ${p.name} (${p.sku})`);
      save();
      return ok(p);
    }

    function listProducts(opts) {
      const { q = '', category = 'all', sort = 'newest' } = opts || {};
      const needle = q.trim().toLowerCase();
      let list = state.products.filter((p) => {
        if (category && category !== 'all' && p.category !== category) return false;
        if (!needle) return true;
        return [p.name, p.sku, p.category, p.id].some((f) => String(f).toLowerCase().includes(needle));
      });
      const sorters = {
        'name-asc': (a, b) => a.name.localeCompare(b.name),
        'price-asc': (a, b) => a.price - b.price,
        'price-desc': (a, b) => b.price - a.price,
        'stock-asc': (a, b) => a.stock - b.stock,
        'stock-desc': (a, b) => b.stock - a.stock,
      };
      list = list.slice();
      if (sorters[sort]) list.sort(sorters[sort]); // 'newest' keeps insertion order (newest first)
      return list;
    }

    const categories = () => [...new Set(state.products.map((p) => p.category))].sort((a, b) => a.localeCompare(b));

    /* ---------- inventory ---------- */
    function adjustStock(id, { type, qty, reason } = {}) {
      const p = getProduct(id);
      if (!p) return fail('Product not found.');
      if (type !== 'increase' && type !== 'decrease') return fail('Invalid adjustment type.');
      const n = toInt(qty);
      if (Number.isNaN(n) || n < 1) return fail('Please fix the highlighted fields.', { qty: 'Enter a whole number of 1 or more.' });
      if (n > MAX_QTY) return fail('Please fix the highlighted fields.', { qty: 'Quantity is too large.' });
      if (type === 'decrease' && n > p.stock) {
        return fail('Please fix the highlighted fields.', { qty: `Only ${p.stock} in stock. Stock cannot go below 0.` });
      }
      const delta = type === 'increase' ? n : -n;
      p.stock += delta;
      p.updatedAt = clock();
      const why = String(reason || '').trim().slice(0, 80) || 'Manual adjustment';
      recordAdj(p, type, delta, why);
      log('stock_adjusted', `Stock ${type === 'increase' ? 'increased' : 'decreased'} by ${n}: ${p.name} (${p.stock - delta} → ${p.stock}) – ${why}`);
      save();
      return ok(p);
    }

    function setThreshold(id, value) {
      const p = getProduct(id);
      if (!p) return fail('Product not found.');
      const n = toInt(value);
      if (Number.isNaN(n) || n < 0) return fail('Please fix the highlighted fields.', { threshold: 'Enter a whole number, 0 or more.' });
      if (n === p.threshold) return ok(p);
      const old = p.threshold;
      p.threshold = n;
      p.updatedAt = clock();
      log('threshold_updated', `Low-stock threshold for ${p.name} changed from ${old} to ${n}`);
      save();
      return ok(p);
    }

    /* ---------- orders ---------- */
    function createOrder(input) {
      const fields = {};
      const customer = String((input && input.customer) || '').trim();
      const email = String((input && input.email) || '').trim();
      if (!customer) fields.customer = 'Customer name is required.';
      else if (customer.length > 60) fields.customer = 'Name must be 60 characters or less.';
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = 'Enter a valid email or leave it empty.';

      // Merge duplicate products into one line
      const wanted = new Map();
      const problems = [];
      const raw = Array.isArray(input && input.items) ? input.items : [];
      raw.forEach((it, idx) => {
        if (!it || !it.productId) { problems.push(`Item ${idx + 1}: choose a product.`); return; }
        const qty = toInt(it.qty);
        if (Number.isNaN(qty) || qty < 1) { problems.push(`Item ${idx + 1}: quantity must be a whole number of 1 or more.`); return; }
        wanted.set(it.productId, (wanted.get(it.productId) || 0) + qty);
      });
      if (!raw.length) problems.push('Add at least one product.');

      wanted.forEach((qty, pid) => {
        const p = getProduct(pid);
        if (!p) problems.push('A selected product no longer exists.');
        else if (qty > p.stock) problems.push(`Insufficient stock for ${p.name}: requested ${qty}, available ${p.stock}.`);
      });

      if (Object.keys(fields).length || problems.length) {
        const msg = problems.length ? problems.join(' ') : 'Please fix the highlighted fields.';
        return fail(msg, fields);
      }

      // All checks passed → now change data (all or nothing)
      const id = 'ORD-' + next('order');
      const ts = clock();
      const items = [];
      wanted.forEach((qty, pid) => {
        const p = getProduct(pid);
        p.stock -= qty;
        p.updatedAt = ts;
        recordAdj(p, 'order', -qty, `Order ${id}`);
        items.push({ productId: p.id, name: p.name, sku: p.sku, price: p.price, qty });
      });
      const total = round2(items.reduce((s, i) => s + i.price * i.qty, 0));
      const order = {
        id, customer, email, items, total, status: 'Pending',
        createdAt: ts, updatedAt: ts, history: [{ status: 'Pending', ts }], stockRestored: false,
      };
      state.orders.unshift(order);
      log('order_created', `Order ${id} created for ${customer}: ${items.length} item(s), total ${total.toFixed(2)}`);
      save();
      return ok(order);
    }

    function updateOrderStatus(id, status) {
      const o = getOrder(id);
      if (!o) return fail('Order not found.');
      if (!STATUSES.includes(status)) return fail('Unknown status.');
      if (o.status === 'Cancelled') {
        return fail(status === 'Cancelled'
          ? `Order ${id} is already cancelled. Stock was restored only once.`
          : 'A cancelled order cannot be changed.');
      }
      if (o.status === status) return fail(`Order ${id} is already ${status}.`);
      if (o.status === 'Completed') {
        return fail(status === 'Pending'
          ? 'A completed order cannot be moved back to Pending.'
          : 'A completed order is final and cannot be changed.');
      }
      if (!TRANSITIONS[o.status].includes(status)) return fail(`Cannot move an order from ${o.status} to ${status}.`);

      const ts = clock();
      if (status === 'Cancelled') {
        if (o.stockRestored) return fail('Stock for this order was already restored.');
        o.items.forEach((i) => {
          const p = getProduct(i.productId);
          if (p) {
            p.stock += i.qty;
            p.updatedAt = ts;
            recordAdj(p, 'restore', i.qty, `Order ${id} cancelled`);
          }
        });
        o.stockRestored = true;
      }
      const from = o.status;
      o.status = status;
      o.updatedAt = ts;
      o.history.push({ status, ts });
      log(status === 'Cancelled' ? 'order_cancelled' : 'order_status',
        status === 'Cancelled'
          ? `Order ${id} cancelled – stock restored for ${o.items.reduce((s, i) => s + i.qty, 0)} unit(s)`
          : `Order ${id} status changed: ${from} → ${status}`);
      save();
      return ok(o);
    }

    function listOrders(opts) {
      const { q = '', status = 'all' } = opts || {};
      const needle = q.trim().toLowerCase();
      return state.orders.filter((o) => {
        if (status && status !== 'all' && o.status !== status) return false;
        if (!needle) return true;
        return o.id.toLowerCase().includes(needle) ||
          o.customer.toLowerCase().includes(needle) ||
          o.items.some((i) => i.name.toLowerCase().includes(needle) || i.sku.toLowerCase().includes(needle));
      });
    }

    /* ---------- analytics ---------- */
    const dayKey = (ts) => {
      const d = new Date(ts);
      return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    };

    function stats() {
      const active = state.orders.filter((o) => o.status !== 'Cancelled');
      const revenue = round2(active.reduce((s, o) => s + o.total, 0));
      const completedRevenue = round2(state.orders.filter((o) => o.status === 'Completed').reduce((s, o) => s + o.total, 0));
      const lowStock = state.products.filter((p) => productStatus(p) !== 'ok').sort((a, b) => a.stock - b.stock);

      const sold = new Map();
      active.forEach((o) => o.items.forEach((i) => {
        const r = sold.get(i.productId) || { productId: i.productId, name: i.name, sku: i.sku, qty: 0, revenue: 0 };
        r.qty += i.qty;
        r.revenue = round2(r.revenue + i.qty * i.price);
        sold.set(i.productId, r);
      }));
      const topSelling = [...sold.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, 5);

      const statusCounts = {};
      STATUSES.forEach((s) => { statusCounts[s] = 0; });
      state.orders.forEach((o) => { statusCounts[o.status] += 1; });

      const revenueByDay = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = dayKey(d);
        const value = round2(active.filter((o) => dayKey(o.createdAt) === key).reduce((s, o) => s + o.total, 0));
        revenueByDay.push({ key, label: d.toLocaleDateString('en-US', { weekday: 'short' }), value });
      }

      const todayKey = dayKey(new Date());
      return {
        totalProducts: state.products.length,
        totalOrders: state.orders.length,
        revenue, completedRevenue,
        pendingOrders: statusCounts.Pending,
        todayOrders: state.orders.filter((o) => dayKey(o.createdAt) === todayKey).length,
        lowStock,
        lowStockCount: lowStock.length,
        outOfStockCount: lowStock.filter((p) => p.stock <= 0).length,
        totalUnits: state.products.reduce((s, p) => s + p.stock, 0),
        inventoryValue: round2(state.products.reduce((s, p) => s + p.stock * p.price, 0)),
        recentOrders: state.orders.slice(0, 5),
        topSelling, statusCounts, revenueByDay,
      };
    }

    /* ---------- CSV export / import ---------- */
    const productsCSV = () => toCSV(
      ['id', 'name', 'sku', 'category', 'price', 'stock', 'threshold', 'status'],
      state.products.map((p) => [p.id, p.name, p.sku, p.category, p.price, p.stock, p.threshold, productStatus(p)])
    );
    const ordersCSV = () => toCSV(
      ['order_id', 'customer', 'email', 'items', 'total', 'status', 'created_at'],
      state.orders.map((o) => [o.id, o.customer, o.email, o.items.map((i) => `${i.name} x${i.qty}`).join('; '), o.total, o.status, o.createdAt])
    );
    const adjustmentsCSV = () => toCSV(
      ['time', 'product', 'sku', 'type', 'change', 'before', 'after', 'reason'],
      state.adjustments.map((a) => [a.ts, a.productName, a.sku, a.type, a.delta, a.before, a.after, a.reason])
    );

    function importProducts(text) {
      const rows = parseCSV(text);
      if (rows.length < 2) return fail('The file is empty or has no data rows.');
      if (rows.length > 2001) return fail('Too many rows (max 2000 per import).');
      const header = rows[0].map((h) => h.trim().toLowerCase());
      const missing = ['name', 'sku', 'price', 'stock'].filter((c) => !header.includes(c));
      if (missing.length) return fail(`Missing required column(s): ${missing.join(', ')}.`);

      let imported = 0;
      const skipped = [];
      rows.slice(1).forEach((cells, idx) => {
        const rec = {};
        header.forEach((h, i) => { rec[h] = (cells[i] || '').trim(); });
        if (!rec.category) rec.category = 'General';
        if (rec.threshold === undefined || rec.threshold === '') rec.threshold = 5;
        const { errors, value } = validateProduct(rec);
        const first = Object.values(errors)[0];
        if (first) skipped.push({ row: idx + 2, reason: first });
        else { insertProduct(value); imported++; }
      });
      if (imported) log('products_imported', `Imported ${imported} product(s) from CSV${skipped.length ? ` (${skipped.length} skipped)` : ''}`);
      save();
      return ok({ imported, skipped });
    }

    /* ---------- demo data / reset ---------- */
    function seedDemo() {
      state = blank();
      const now = Date.now();
      const DAY = 86400000;
      const realClock = clock;
      const at = (ms) => () => new Date(ms).toISOString();

      // [name, sku, category, price, final stock, threshold]
      const catalog = [
        ['Nova Wireless Mouse', 'NOVA-MS-01', 'Accessories', 24.99, 38, 10],
        ['Pulse Mechanical Keyboard', 'PULSE-KB-02', 'Accessories', 79.0, 16, 8],
        ['Orbit 27" 4K Monitor', 'ORBIT-MN-27', 'Electronics', 289.0, 8, 5],
        ['Aero USB-C Hub 7-in-1', 'AERO-HB-07', 'Accessories', 39.5, 5, 10],
        ['Echo Bluetooth Speaker', 'ECHO-SP-03', 'Audio', 59.99, 24, 8],
        ['Drift Noise-Cancelling Headphones', 'DRIFT-HP-05', 'Audio', 149.0, 3, 6],
        ['Lumen LED Desk Lamp', 'LUMEN-LP-01', 'Home Office', 34.0, 27, 10],
        ['Ergo Laptop Stand', 'ERGO-ST-02', 'Home Office', 45.0, 0, 5],
        ['Vault 1TB Portable SSD', 'VAULT-SD-1T', 'Electronics', 109.0, 12, 6],
        ['Spark 65W GaN Charger', 'SPARK-CH-65', 'Electronics', 42.0, 2, 8],
        ['Cinch Cable Organizer Kit', 'CINCH-CB-10', 'Home Office', 12.5, 58, 15],
        ['Zen Mousepad XL', 'ZEN-MP-XL', 'Accessories', 18.0, 48, 12],
      ];
      // [customer, email, items [sku, qty], final status]
      const orders = [
        ['Amelia Brooks', 'amelia@example.com', [['NOVA-MS-01', 2], ['PULSE-KB-02', 1]], 'Completed'],
        ['Daniel Reyes', 'daniel@example.com', [['ORBIT-MN-27', 1], ['ERGO-ST-02', 1]], 'Completed'],
        ['Priya Nair', 'priya@example.com', [['ECHO-SP-03', 2]], 'Completed'],
        ['Lucas Meyer', 'lucas@example.com', [['DRIFT-HP-05', 2], ['AERO-HB-07', 1]], 'Shipped'],
        ['Sofia Rossi', 'sofia@example.com', [['VAULT-SD-1T', 3], ['SPARK-CH-65', 2]], 'Completed'],
        ['Omar Haddad', 'omar@example.com', [['LUMEN-LP-01', 4], ['CINCH-CB-10', 6]], 'Processing'],
        ['Chloe Martin', 'chloe@example.com', [['PULSE-KB-02', 2], ['ZEN-MP-XL', 2]], 'Cancelled'],
        ['Ethan Walker', 'ethan@example.com', [['ORBIT-MN-27', 2], ['NOVA-MS-01', 3]], 'Pending'],
        ['Mei Tanaka', 'mei@example.com', [['ECHO-SP-03', 1], ['DRIFT-HP-05', 1], ['SPARK-CH-65', 1]], 'Pending'],
        ['Noah Fischer', 'noah@example.com', [['AERO-HB-07', 2], ['ERGO-ST-02', 2]], 'Pending'],
      ];

      // Starting stock = final stock + units that stay sold (cancelled orders give stock back)
      const keptQty = {};
      orders.forEach(([, , items, status]) => {
        if (status !== 'Cancelled') items.forEach(([sku, q]) => { keptQty[sku] = (keptQty[sku] || 0) + q; });
      });

      clock = at(now - 7 * DAY);
      catalog.forEach(([name, sku, category, price, finalStock, threshold]) => {
        addProduct({ name, sku, category, price, stock: finalStock + (keptQty[sku] || 0), threshold });
      });

      orders.forEach(([customer, email, items, status], i) => {
        const when = now - (orders.length - 1 - i) * 15 * 3600000 - 40 * 60000;
        clock = at(when);
        const res = createOrder({
          customer, email,
          items: items.map(([sku, qty]) => ({ productId: state.products.find((p) => p.sku === sku).id, qty })),
        });
        if (status !== 'Pending') {
          clock = at(when + 25 * 60000);
          updateOrderStatus(res.data.id, status);
        }
      });

      clock = realClock;
      log('system', `Loaded demo data: ${catalog.length} products and ${orders.length} orders`);
      save();
      return ok(true);
    }

    function reset() {
      state = blank();
      log('system', 'All data was reset');
      save();
      return ok(true);
    }

    return {
      STATUSES, TRANSITIONS,
      products: () => state.products,
      orders: () => state.orders,
      adjustments: () => state.adjustments,
      activity: () => state.activity,
      getProduct, getOrder, categories, productStatus,
      addProduct, updateProduct, deleteProduct, listProducts,
      adjustStock, setThreshold,
      createOrder, updateOrderStatus, listOrders,
      stats, productsCSV, ordersCSV, adjustmentsCSV, importProducts,
      seedDemo, reset,
      persistError: () => persistError,
      _setClock: (fn) => { clock = fn; },
    };
  }

  return { createStore, STATUSES, TRANSITIONS, productStatus, parseCSV };
});
