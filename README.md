# StockFlow – Smart Inventory & Order Management System

An internal admin platform for a fictional e-commerce business. Manage products, watch stock, process customer orders, and see live analytics. Built with **HTML5, CSS3, vanilla JavaScript (ES6+)** and **LocalStorage**. No frameworks.

- **Live demo:** https://stockflow-nine-gold.vercel.app/#/dashboard
- **Repository:** https://github.com/TunazzinaEmma2002/StockFlow

> On first launch the app is empty. Click **Load sample data** on the dashboard (or **Data tools** → *Load sample data*) to fill it with fictional products and orders. No real customer data is used.

## Screenshots

| Dashboard | Products |
|---|---|
| ![Dashboard](screenshots/01-dashboard-light.png) | ![Products](screenshots/02-products.png) |
| **Inventory** | **Orders** |
| ![Inventory](screenshots/03-inventory.png) | ![Orders](screenshots/04-orders.png) |
| **Order details** | **New order** |
| ![Order details](screenshots/06-order-details.png) | ![New order](screenshots/07-new-order-form.png) |
| **Dark mode** | **Mobile** |
| ![Dark](screenshots/08-dashboard-dark.png) | ![Mobile](screenshots/10-mobile-dashboard.png) |

More in [`screenshots/`](screenshots) (activity log, tablet view, mobile products and orders).

## Features

**Dashboard** – total products, total orders, total revenue, low-stock count, recent orders, top-selling products, revenue for the last 7 days, orders-by-status chart. Every number is calculated from the saved data.

**Products** – add, edit, delete (with confirmation), search, category filter, sort by name / price / stock, full validation. Fields: unique ID, name, SKU, category, price, stock, low-stock threshold.

**Inventory** – current stock with level bars, increase / decrease stock, edit thresholds, In stock / Low / Out-of-stock filters, full stock adjustment history (manual changes, orders, cancellations, edits).

**Orders** – create orders with several products, view details, search and filter, update status, cancel with confirmation.

**Activity log** – product changes, stock adjustments, order creation, status changes and cancellations. Each entry has a description and a timestamp. Searchable and filterable.

**UI/UX** – responsive (desktop sidebar, tablet icon sidebar, mobile bottom navigation, tables become cards), loading skeletons, empty states, success / error toasts, confirmation before destructive actions, keyboard-friendly dialogs, `prefers-reduced-motion` support.

**Bonus** – smart low-stock alerts (toast when an action pushes a product below its threshold, alert banner, red badge in the menu), CSV export (products, orders, stock history), CSV product import with a per-row error report, dark mode (remembers your choice).

## Business rules (all implemented in `js/store.js`)

| Rule | How it is handled |
|---|---|
| Creating an order reduces stock | Stock is deducted for every item and a stock-history entry is written |
| Not enough stock → no order | All items are checked first. If one fails, nothing changes (all or nothing) |
| Cancelling restores stock | Each item's quantity goes back and a "restore" entry is written |
| Cancel twice must not restore twice | A cancelled order is final, and a `stockRestored` flag is a second safety check |
| Completed cannot go back to Pending | Completed and Cancelled are final states. The UI hides the buttons and the logic also rejects the move |
| Stock never negative | Decreases larger than current stock are rejected |
| Same product on two lines | Lines are merged before checking stock |

Status flow: `Pending → Processing → Shipped → Completed`, and `Cancelled` is possible from any open status.

**Assumptions I made (the brief did not say):**
- *Total revenue* = all orders except cancelled. The "completed revenue" is shown under it.
- A product that is inside an open (Pending / Processing / Shipped) order cannot be deleted.
- A product is **low stock** when `stock ≤ threshold` and **out of stock** when `stock = 0`.
- Completed orders cannot be cancelled (returns and refunds are out of scope).

## Run locally

No install needed.

```bash
git clone <your-repo-url>
cd stockflow
# Option 1: just open index.html in a browser
# Option 2: serve it
python3 -m http.server 8000      # then open http://localhost:8000
```

Run the logic tests (Node 18+, no packages):

```bash
node tests/logic.test.js
```

## Deploy

It is a static site, so any static host works.

- **Vercel:** import the GitHub repo → Framework Preset *Other* → no build command, output directory `.` (root) → Deploy.
- **GitHub Pages:** Settings → Pages → Deploy from branch → `main` / root.

## Project structure

```
index.html            page shell
css/style.css         all styles (light + dark theme variables)
js/store.js           data layer + business rules (no DOM code, testable in Node)
js/app.js             UI: routing, views, forms, modals, toasts
tests/logic.test.js   24 automated tests for the business rules
screenshots/          app screenshots
AI_USAGE.md           how AI was used, tested and corrected
```

**Why two JS files?** `store.js` knows nothing about the page, so the rules (stock, orders, cancel) can be tested alone. `app.js` only draws the screen and calls the store.

## Data and security notes

- Data lives in the browser's LocalStorage (key `stockflow:v1`). Corrupted data is ignored safely instead of crashing the app.
- All user text is HTML-escaped before it is shown (no XSS from product names).
- CSV export prefixes cells that start with `=`, `+`, `-` or `@` to stop spreadsheet formula injection.
- Nothing is sent to any server.

## Tech

HTML5 · CSS3 (variables, grid, flexbox, `color-mix`) · JavaScript ES6+ · LocalStorage · Google Fonts (Inter, Space Grotesk; the app still works if they fail to load).
