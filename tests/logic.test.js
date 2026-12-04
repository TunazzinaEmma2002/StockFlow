/* Run with:  node tests/logic.test.js   (no install needed, Node 18+) */
const assert = require('node:assert/strict');
const { createStore } = require('../js/store.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.error('  ✗ ' + name + '\n    ' + e.message); process.exitCode = 1; }
}
function memory() {
  const m = {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } };
}
function fresh() {
  const s = createStore(memory());
  const a = s.addProduct({ name: 'Mouse', sku: 'MS-1', category: 'Accessories', price: 10, stock: 10, threshold: 3 }).data;
  const b = s.addProduct({ name: 'Keyboard', sku: 'KB-1', category: 'Accessories', price: 25.5, stock: 5, threshold: 2 }).data;
  return { s, a, b };
}

console.log('Product management');
test('adds a product with unique id and logs it', () => {
  const { s, a } = fresh();
  assert.match(a.id, /^P-\d{4}$/);
  assert.equal(s.activity()[s.activity().length - 1].type, 'product_created');
});
test('rejects duplicate SKU (case-insensitive), bad price, negative/decimal stock, empty name', () => {
  const { s } = fresh();
  assert.ok(s.addProduct({ name: 'X', sku: 'ms-1', category: 'c', price: 1, stock: 1, threshold: 1 }).fields.sku);
  assert.ok(s.addProduct({ name: 'X', sku: 'X-1', category: 'c', price: -5, stock: 1, threshold: 1 }).fields.price);
  assert.ok(s.addProduct({ name: 'X', sku: 'X-1', category: 'c', price: 0, stock: 1, threshold: 1 }).fields.price);
  assert.ok(s.addProduct({ name: 'X', sku: 'X-1', category: 'c', price: 1, stock: -1, threshold: 1 }).fields.stock);
  assert.ok(s.addProduct({ name: 'X', sku: 'X-1', category: 'c', price: 1, stock: 1.5, threshold: 1 }).fields.stock);
  assert.ok(s.addProduct({ name: '  ', sku: 'X-1', category: 'c', price: 1, stock: 1, threshold: 1 }).fields.name);
  assert.equal(s.products().length, 2);
});
test('edit keeps own SKU valid, blocks taking another SKU', () => {
  const { s, a, b } = fresh();
  assert.ok(s.updateProduct(a.id, { ...a, name: 'Mouse Pro' }).ok);
  assert.ok(s.updateProduct(a.id, { ...a, sku: b.sku }).fields.sku);
});
test('search, category filter and sorting', () => {
  const { s } = fresh();
  s.addProduct({ name: 'Lamp', sku: 'LP-1', category: 'Home', price: 5, stock: 1, threshold: 1 });
  assert.equal(s.listProducts({ q: 'kb-1' }).length, 1);
  assert.equal(s.listProducts({ category: 'Home' }).length, 1);
  assert.deepEqual(s.listProducts({ sort: 'price-asc' }).map((p) => p.sku), ['LP-1', 'MS-1', 'KB-1']);
  assert.deepEqual(s.listProducts({ sort: 'stock-desc' }).map((p) => p.sku), ['MS-1', 'KB-1', 'LP-1']);
});

console.log('Inventory');
test('increase and decrease stock, history is written', () => {
  const { s, a } = fresh();
  assert.ok(s.adjustStock(a.id, { type: 'increase', qty: 5, reason: 'Restock' }).ok);
  assert.equal(s.getProduct(a.id).stock, 15);
  assert.ok(s.adjustStock(a.id, { type: 'decrease', qty: 4, reason: 'Damaged' }).ok);
  assert.equal(s.getProduct(a.id).stock, 11);
  const h = s.adjustments()[0];
  assert.equal(h.delta, -4); assert.equal(h.before, 15); assert.equal(h.after, 11);
});
test('stock can never become negative', () => {
  const { s, a } = fresh();
  const r = s.adjustStock(a.id, { type: 'decrease', qty: 11 });
  assert.equal(r.ok, false);
  assert.equal(s.getProduct(a.id).stock, 10);
  assert.equal(s.adjustStock(a.id, { type: 'decrease', qty: -3 }).ok, false);
  assert.equal(s.adjustStock(a.id, { type: 'decrease', qty: 'abc' }).ok, false);
  assert.ok(s.adjustStock(a.id, { type: 'decrease', qty: 10 }).ok);
  assert.equal(s.getProduct(a.id).stock, 0);
});
test('low-stock and out-of-stock detection, threshold change', () => {
  const { s, a } = fresh();
  assert.equal(s.productStatus(a), 'ok');
  s.adjustStock(a.id, { type: 'decrease', qty: 7 });
  assert.equal(s.productStatus(a), 'low');
  s.adjustStock(a.id, { type: 'decrease', qty: 3 });
  assert.equal(s.productStatus(a), 'out');
  assert.ok(s.setThreshold(a.id, 20).ok);
  assert.equal(s.getProduct(a.id).threshold, 20);
  assert.equal(s.setThreshold(a.id, -1).ok, false);
});

console.log('Order management');
test('creating an order reduces stock and records history', () => {
  const { s, a, b } = fresh();
  const r = s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: 3 }, { productId: b.id, qty: 2 }] });
  assert.ok(r.ok);
  assert.equal(s.getProduct(a.id).stock, 7);
  assert.equal(s.getProduct(b.id).stock, 3);
  assert.equal(r.data.total, 3 * 10 + 2 * 25.5);
  assert.equal(r.data.status, 'Pending');
  assert.equal(s.adjustments()[0].type, 'order');
});
test('order is rejected when stock is not enough, and nothing changes (all or nothing)', () => {
  const { s, a, b } = fresh();
  const r = s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: 2 }, { productId: b.id, qty: 6 }] });
  assert.equal(r.ok, false);
  assert.match(r.error, /Insufficient stock/);
  assert.equal(s.getProduct(a.id).stock, 10);
  assert.equal(s.getProduct(b.id).stock, 5);
  assert.equal(s.orders().length, 0);
});
test('same product on two lines is merged before the stock check', () => {
  const { s, a } = fresh();
  assert.equal(s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: 6 }, { productId: a.id, qty: 6 }] }).ok, false);
  const ok = s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: 4 }, { productId: a.id, qty: 4 }] });
  assert.ok(ok.ok);
  assert.equal(ok.data.items.length, 1);
  assert.equal(ok.data.items[0].qty, 8);
  assert.equal(s.getProduct(a.id).stock, 2);
});
test('order validation: customer, empty items, bad qty', () => {
  const { s, a } = fresh();
  assert.ok(s.createOrder({ customer: '', items: [{ productId: a.id, qty: 1 }] }).fields.customer);
  assert.equal(s.createOrder({ customer: 'Ali', items: [] }).ok, false);
  assert.equal(s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: 0 }] }).ok, false);
  assert.equal(s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: 1.5 }] }).ok, false);
  assert.equal(s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: -2 }] }).ok, false);
  assert.equal(s.getProduct(a.id).stock, 10);
});
test('cancelling an order restores stock', () => {
  const { s, a } = fresh();
  const o = s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: 4 }] }).data;
  assert.equal(s.getProduct(a.id).stock, 6);
  assert.ok(s.updateOrderStatus(o.id, 'Cancelled').ok);
  assert.equal(s.getProduct(a.id).stock, 10);
  assert.equal(s.getOrder(o.id).status, 'Cancelled');
});
test('cancelling the same order many times restores stock only once', () => {
  const { s, a } = fresh();
  const o = s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: 4 }] }).data;
  s.updateOrderStatus(o.id, 'Cancelled');
  for (let i = 0; i < 3; i++) assert.equal(s.updateOrderStatus(o.id, 'Cancelled').ok, false);
  assert.equal(s.getProduct(a.id).stock, 10);
  assert.equal(s.adjustments().filter((x) => x.type === 'restore').length, 1);
});
test('a completed order cannot go back to Pending (or anywhere else)', () => {
  const { s, a } = fresh();
  const o = s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: 1 }] }).data;
  assert.ok(s.updateOrderStatus(o.id, 'Processing').ok);
  assert.ok(s.updateOrderStatus(o.id, 'Completed').ok);
  const r = s.updateOrderStatus(o.id, 'Pending');
  assert.equal(r.ok, false);
  assert.match(r.error, /cannot be moved back to Pending/);
  assert.equal(s.updateOrderStatus(o.id, 'Cancelled').ok, false);
  assert.equal(s.getOrder(o.id).status, 'Completed');
  assert.equal(s.getProduct(a.id).stock, 9);
});
test('cancelled order cannot be re-opened', () => {
  const { s, a } = fresh();
  const o = s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: 1 }] }).data;
  s.updateOrderStatus(o.id, 'Cancelled');
  assert.equal(s.updateOrderStatus(o.id, 'Pending').ok, false);
  assert.equal(s.updateOrderStatus(o.id, 'Processing').ok, false);
  assert.equal(s.getProduct(a.id).stock, 10);
});
test('product in an open order cannot be deleted; can be deleted after cancel', () => {
  const { s, a } = fresh();
  const o = s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: 1 }] }).data;
  assert.equal(s.deleteProduct(a.id).ok, false);
  s.updateOrderStatus(o.id, 'Cancelled');
  assert.ok(s.deleteProduct(a.id).ok);
});
test('order search and status filter', () => {
  const { s, a, b } = fresh();
  const o1 = s.createOrder({ customer: 'Sara Khan', items: [{ productId: a.id, qty: 1 }] }).data;
  s.createOrder({ customer: 'Tom', items: [{ productId: b.id, qty: 1 }] });
  s.updateOrderStatus(o1.id, 'Shipped');
  assert.equal(s.listOrders({ q: 'sara' }).length, 1);
  assert.equal(s.listOrders({ q: 'keyboard' }).length, 1);
  assert.equal(s.listOrders({ status: 'Shipped' }).length, 1);
  assert.equal(s.listOrders({ q: o1.id.toLowerCase() }).length, 1);
});

console.log('Activity log and dashboard');
test('every important action is logged with description and timestamp', () => {
  const { s, a } = fresh();
  s.updateProduct(a.id, { ...a, price: 12 });
  s.adjustStock(a.id, { type: 'increase', qty: 1 });
  const o = s.createOrder({ customer: 'Ali', items: [{ productId: a.id, qty: 1 }] }).data;
  s.updateOrderStatus(o.id, 'Processing');
  s.updateOrderStatus(o.id, 'Cancelled');
  const types = s.activity().map((x) => x.type);
  ['product_created', 'product_updated', 'stock_adjusted', 'order_created', 'order_status', 'order_cancelled'].forEach((t) => assert.ok(types.includes(t), t));
  s.activity().forEach((x) => { assert.ok(x.description.length > 5); assert.ok(!Number.isNaN(Date.parse(x.ts))); });
});
test('dashboard numbers are calculated from the data', () => {
  const { s, a, b } = fresh();
  const o1 = s.createOrder({ customer: 'A', items: [{ productId: a.id, qty: 3 }] }).data; // 30
  const o2 = s.createOrder({ customer: 'B', items: [{ productId: b.id, qty: 4 }] }).data; // 102
  const o3 = s.createOrder({ customer: 'C', items: [{ productId: a.id, qty: 1 }] }).data; // 10, will be cancelled
  s.updateOrderStatus(o3.id, 'Cancelled');
  s.updateOrderStatus(o1.id, 'Completed');
  const st = s.stats();
  assert.equal(st.totalProducts, 2);
  assert.equal(st.totalOrders, 3);
  assert.equal(st.revenue, 132);
  assert.equal(st.completedRevenue, 30);
  assert.equal(st.lowStockCount, 1); // keyboard: 1 left, threshold 2
  assert.equal(st.lowStock[0].sku, 'KB-1');
  assert.equal(st.topSelling[0].sku, 'KB-1');
  assert.equal(st.topSelling[0].qty, 4);
  assert.equal(st.recentOrders[0].id, o3.id);
  assert.equal(st.statusCounts.Cancelled, 1);
  assert.equal(st.revenueByDay[6].value, 132);
});

console.log('Persistence, CSV, demo data');
test('data survives a reload (LocalStorage)', () => {
  const storage = memory();
  const s1 = createStore(storage);
  const p = s1.addProduct({ name: 'Mouse', sku: 'MS-1', category: 'A', price: 9.99, stock: 4, threshold: 1 }).data;
  s1.createOrder({ customer: 'Ali', items: [{ productId: p.id, qty: 1 }] });
  const s2 = createStore(storage);
  assert.equal(s2.products().length, 1);
  assert.equal(s2.orders().length, 1);
  assert.equal(s2.getProduct(p.id).stock, 3);
  s2.addProduct({ name: 'Next', sku: 'NX-1', category: 'A', price: 1, stock: 1, threshold: 1 });
  assert.notEqual(s2.products()[0].id, p.id); // ids keep counting
});
test('corrupted storage does not crash the app', () => {
  const storage = memory();
  storage.setItem('stockflow:v1', '{not json');
  assert.equal(createStore(storage).products().length, 0);
});
test('CSV export and import round trip, bad rows are skipped with a reason', () => {
  const { s } = fresh();
  const csv = s.productsCSV();
  const s2 = createStore(memory());
  const r = s2.importProducts(csv);
  assert.ok(r.ok);
  assert.equal(r.data.imported, 2);
  const r2 = s2.importProducts('name,sku,price,stock\nGood,G-1,5,3\nBad,G-1,5,3\nNoPrice,N-1,abc,1\n"Quote, Inc",Q-1,2.50,0');
  assert.equal(r2.data.imported, 2);
  assert.equal(r2.data.skipped.length, 2);
  assert.equal(s2.listProducts({ q: 'Quote, Inc' }).length, 1);
  assert.equal(s2.importProducts('foo,bar\n1,2').ok, false);
});
test('CSV export protects against formula injection', () => {
  const s = createStore(memory());
  s.addProduct({ name: '=HYPERLINK("x")', sku: 'F-1', category: 'A', price: 1, stock: 1, threshold: 1 });
  assert.ok(s.productsCSV().includes(`"'=HYPERLINK(""x"")"`));
});
test('demo data is consistent: has low-stock and out-of-stock items, no negative stock', () => {
  const s = createStore(memory());
  assert.ok(s.seedDemo().ok);
  assert.equal(s.products().length, 12);
  assert.equal(s.orders().length, 10);
  assert.ok(s.products().every((p) => p.stock >= 0));
  const st = s.stats();
  assert.ok(st.lowStockCount >= 3 && st.outOfStockCount >= 1);
  assert.ok(st.revenue > 0);
  assert.equal(s.getProduct(s.products().find((p) => p.sku === 'NOVA-MS-01').id).stock, 38);
  s.reset();
  assert.equal(s.products().length, 0);
});

console.log(`\n${passed} tests passed${process.exitCode ? ' (some FAILED)' : ''}`);
