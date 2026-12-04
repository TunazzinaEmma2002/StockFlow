# AI Usage – StockFlow

**AI assistant used:** Claude (Anthropic), in one chat session. The assignment allows and encourages AI, so I used it for most of the code.
**My rule:** I do not submit code I cannot explain. The AI wrote tests for its own code, ran them, and fixed the mistakes they found. I read the result and I am ready to explain it in the interview.

---

## 1. Prompts used

**Prompt 1 – build the whole project (written by me).**
I pasted the full assignment text (StockFlow, 48 hours, HTML/CSS/vanilla JS only, LocalStorage, the stock and order rules, evaluation marks) and asked for the project to be built, with a very eye-catching design because I only had one day.
*What I got:* a plan and a first version split into four parts: `js/store.js` (all rules, no DOM), `js/app.js` (screens), `css/style.css`, `tests/logic.test.js`.

**Prompt 2 – make the business rules provable (follow-up task in the same session).**
The task was: "Write automated tests for every rule in section 2 of the assignment (stock never negative, order reduces stock, not enough stock blocks the order, cancel restores stock, cancel twice restores once, completed cannot go back to Pending) and run them."
*What I got:* 24 Node tests in `tests/logic.test.js`. All passed on the first run.

**Prompt 3 – test the real screens (follow-up task).**
The task was: "Click through the real app in a headless browser and check search, filters, validation, delete confirmation, order creation, cancel, reload, CSV download, dark mode, and that HTML typed in a name does not run."
*What I got:* a Playwright script with 33 checks. It found a real bug (see section 5, item 1).

**Prompt 4 – check phone, tablet and desktop (follow-up task).**
The task was: "Take screenshots at 1440px, 820px and 390px and check there is no sideways scroll on the phone."
*What I got:* screenshots in `screenshots/`, and two layout bugs that were fixed (section 5, items 2 and 3).

**Prompt 5 – documentation (follow-up task).**
The task was: "Write README.md with setup, rules, assumptions and deploy steps, and write this AI_USAGE.md."
*What I got:* `README.md` and this file.

> Honest note: Prompt 1 is my own message. Prompts 2–5 are the follow-up tasks the AI worked through in the same session after my request, not separate messages I typed one by one.

## 2. Examples of AI-generated code I used

**a) All-or-nothing order creation** (`createOrder` in `js/store.js`). It checks every line against stock first and changes data only if everything is fine, so a failed order never leaves half-changed stock.

```js
wanted.forEach((qty, pid) => {
  const p = getProduct(pid);
  if (!p) problems.push('A selected product no longer exists.');
  else if (qty > p.stock) problems.push(`Insufficient stock for ${p.name}: requested ${qty}, available ${p.stock}.`);
});
if (Object.keys(fields).length || problems.length) return fail(...);   // nothing changed yet
// only now: deduct stock and create the order
```

**b) Cancel that cannot restore stock twice** (`updateOrderStatus`). A cancelled order is a final state, and a `stockRestored` flag is a second guard.

```js
if (o.status === 'Cancelled') return fail(`Order ${id} is already cancelled. Stock was restored only once.`);
...
if (o.stockRestored) return fail('Stock for this order was already restored.');
o.items.forEach((i) => { /* stock += qty, write history */ });
o.stockRestored = true;
```

**c) Completed cannot go back to Pending** (same function, using a transition table):

```js
const TRANSITIONS = {
  Pending: ['Processing', 'Shipped', 'Completed', 'Cancelled'],
  Processing: ['Shipped', 'Completed', 'Cancelled'],
  Shipped: ['Completed', 'Cancelled'],
  Completed: [], Cancelled: [],
};
```

**d) Stock history** (`recordAdj`): every movement (manual, order, cancel, edit, initial stock) is saved with before and after numbers.

**e) Small CSV parser** (`parseCSV`) that handles commas and line breaks inside quotes, used for the product import.

**f) UI helpers** in `js/app.js`: hash router, reusable modal and confirm dialog, toasts, and `esc()` which escapes every user text before it is put on the page.

## 3. Modifications made to the AI-generated code

After the first version, the code was changed in these places. Each change came from a test or a screenshot:

| What | Where | Why |
|---|---|---|
| Filter value is saved immediately, only the redraw is debounced | `js/app.js` (`redraw`) | Search box and dropdown were cancelling each other |
| `grid-template-columns: 1fr` changed to `minmax(0, 1fr)` and grids made shrinkable | `css/style.css` | Page was wider than the phone screen |
| Nav labels can shrink with ellipsis on phones | `css/style.css` | Bottom menu was too wide |
| Logo text wrapped in one `<span class="bt">` | `index.html`, `css/style.css` | "Stock" and "Flow" were on two lines |
| Stock number and "alert ≤ N" put in one `<span>` | `js/app.js` | Stock cell looked misaligned on mobile cards |
| Brand name shown again in the mobile top bar | `css/style.css` | It was hidden on small screens |

Design choices I made or accepted where the assignment was silent (also written in the README): revenue does not count cancelled orders; completed orders are final and cannot be cancelled; a product inside an open order cannot be deleted; low stock means `stock ≤ threshold`.

## 4. How I tested the generated code

1. **Automated rule tests:** `node tests/logic.test.js` runs 24 tests. They cover validation, duplicate SKU, stock never below 0, order reduces stock, not enough stock rejects the whole order, same product on two lines, cancel restores stock, cancelling many times restores once, completed cannot go back to Pending, delete blocked for products in open orders, dashboard numbers, activity log, reload from LocalStorage, corrupted storage, CSV import and export, and formula-injection protection.
2. **Browser test** (Playwright, headless Chromium): 33 checks through the real screens (list in section 1, Prompt 3). It also checks that there are no console errors.
3. **Responsive check:** screenshots at 1440px, 820px and 390px, and a check that the phone view has no sideways scroll.
4. **Manual check:** I clicked through the main flows myself (add product, create order, cancel order, reload, dark mode) before submitting.

## 5. An incorrect AI suggestion and how I handled it

The AI made real mistakes. I found them by testing, not by trusting the code.

**Main example – filters cancelling each other.**
The first version used one shared `debounce` for every search box and dropdown. If I typed in the search box and quickly changed the category, the second change cancelled the first, so the table showed 0 products.
*How I found it:* the browser test for the category filter failed with "0 !== 2".
*How I fixed it:* the filter value is now saved immediately on every input, and only the redraw is delayed:

```js
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el.matches('[data-filter]')) return;
  const [view, key] = el.dataset.filter.split('.');
  ui[view][key] = el.value;   // saved at once
  redraw();                   // only this is debounced
});
```

**Second example – phone layout too wide.**
Single-column grids were written as `1fr`. A long product name could not shrink, so on a phone the whole page became wider than the screen (417px instead of 390px) and the bottom menu was pushed out of reach.
*How I found it:* a click on the mobile menu timed out in the test, then I measured `window.innerWidth`.
*How I fixed it:* `minmax(0, 1fr)` and shrinkable grids in `css/style.css`.

**Third example – logo broke into two lines.** Found in the screenshot, fixed by wrapping the name in one element.

**What I learned:** AI code can look finished and still fail on small cases. Every rule needs a test, and every screen needs a check at phone size.
