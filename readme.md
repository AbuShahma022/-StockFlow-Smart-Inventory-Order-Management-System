# 📦 Stockflow: Inventory & Order Management System

An internal admin platform for a fictional e-commerce business. Manage products, monitor stock, process customer orders, track every stock movement and view live business analytics, all in the browser with no backend.

Built with **HTML5, CSS3 and vanilla JavaScript (ES6+)**. Data is persisted in **LocalStorage**.

> **Live demo:** `https://stock-flow-smart-inventory-order-ma.vercel.app/#/dashboard`
> **Repository:** `https://github.com/AbuShahma022/-StockFlow-Smart-Inventory-Order-Management-System.git`

<!-- Add 2–3 screenshots here: Dashboard, Orders, Inventory (desktop + mobile) -->

---

## Features

### Dashboard
- Total products, total orders, total revenue and low-stock count
- Low-stock list, top-selling products, recent orders and recent activity
- Every figure is **calculated dynamically** from stored data, never hard-coded

### Product management
- Add, edit and delete products (delete asks for confirmation)
- Fields: unique ID, name, SKU, category, price, stock quantity, low-stock threshold
- Validation with inline error messages (required fields, unique SKU, price > 0, whole-number stock)
- Search by name or SKU, category filter, sorting by name, price and stock

### Inventory management
- View current stock with In stock / Low stock / Out of stock status
- Increase or decrease stock with a live "new stock will be…" preview
- Configure low-stock threshold per product
- Full **stock adjustment history** (before → after, reason, timestamp), filterable by product and type
- Stock can never become negative

### Order management
- Create orders with multiple line items and an estimated total
- View order details, including a status history timeline
- Search (order number, customer, email) and filter by status
- Update status and cancel orders (with confirmation)

### Activity log
- Records product changes, stock adjustments, order creation, status changes and cancellations
- Every entry has a readable description and a timestamp
- Search, filter by type, "Load more" pagination

### UI/UX
- Responsive: top navbar on desktop, slide-in sidebar on tablet and mobile
- Loading skeletons, empty states, success/error toasts
- Confirmation dialogs before destructive actions
- Graceful recovery screen when LocalStorage is unavailable or corrupted

---

## Business rules

All rules are enforced in the **logic layer** (`orders.js`, `inventory.js`), not only in the UI, so no button or console call can bypass them.

| # | Rule | Where it is enforced |
|---|------|----------------------|
| 1 | Creating an order automatically reduces stock | `createOrder()` calls `applyStockChange()` for every line |
| 2 | Orders cannot be created without sufficient stock | `createOrder()` checks **every** line before changing anything (all-or-nothing); `applyStockChange()` re-checks as a safety net |
| 3 | Cancelling an order restores its stock | `cancelOrder()` returns each line's quantity to inventory |
| 4 | Cancelling twice never restores stock twice | The order is saved as `cancelled` with `stockRestored: true` **before** stock is restored; a second cancel is rejected |
| 5 | A completed order cannot move back to Pending | `updateOrderStatus()` and the `TRANSITIONS` table |
| – | Stock never goes negative | `applyStockChange()` rejects any change that would result in `stock < 0` |

### Order status workflow

```
pending ──► processing ──► completed   (final)
   │            │
   └────────────┴──────► cancelled     (final)
```

---

## Tech stack

| Area | Choice |
|------|--------|
| Markup / styling | HTML5, CSS3, [Tailwind CSS via CDN](https://tailwindcss.com/docs/installation/play-cdn) |
| Logic | Vanilla JavaScript (ES6+ modules), no frontend framework |
| Persistence | `localStorage` |
| Dev tooling | [Vite](https://vite.dev/) (vanilla template, used only as dev server and bundler) |
| Version control | Git and GitHub |

No React, Next.js, Vue or other frontend framework is used.

---

## Getting started

**Requirements:** Node.js 18 or newer.

```bash
git clone https://github.com/<repo-name>.git
cd <repo-name>
npm install
npm run dev        # start the dev server
```

Other commands:

```bash
npm run build      # production build into /dist
npm run preview    # preview the production build locally
```

On first load the app seeds 8 sample products (including low-stock and out-of-stock items) so every feature can be tried immediately. Use **↺ Reset demo data** in the navbar (or sidebar on mobile) to restore the sample data at any time.

---

## Project structure

```
├── index.html
├── README.md
├── AI_USAGE.md
├── package.json
└── src/
    ├── main.js          # entry point: router, navigation, global error handling
    ├── style.css
    ├── storage.js       # LocalStorage layer, validation, health check, backup
    ├── logger.js        # activity log
    ├── products.js      # product CRUD, validation, search / filter / sort
    ├── inventory.js     # stock adjustments, history; applyStockChange() is the ONLY function that changes stock
    ├── orders.js        # order creation, status rules, cancellation
    └── js/
        ├── ui.js            # toasts, modals, confirm dialog, shared form helpers
        ├── errorState.js    # storage error / recovery screen
        ├── dashboard.js
        ├── productsPage.js
        ├── inventoryPage.js
        ├── ordersPage.js
        └── activityPage.js
```

The code is split into a **logic layer** (`storage`, `logger`, `products`, `inventory`, `orders`, which has no DOM code) and a **UI layer** (`js/*Page.js`, `ui.js`). Each function in the logic layer returns `{ ok, errors }` instead of throwing for expected problems, so the UI can show per-field messages.

---

## Data model (LocalStorage)

| Key | Contents |
|-----|----------|
| `ioms_products` | `{ id, name, sku, category, price, stock, lowStockThreshold, createdAt, updatedAt }` |
| `ioms_orders` | `{ id, orderNumber, customerName, customerEmail, items[], total, status, stockRestored, statusHistory[], createdAt, updatedAt }` |
| `ioms_adjustments` | `{ id, productId, productName, sku, type, quantity, previousStock, newStock, reason, orderId, timestamp }` |
| `ioms_activities` | `{ id, type, description, timestamp }` |
| `ioms_seeded` | Flag so sample data is only created once |

---

## Key design decisions

- **One entry point for stock changes.** `applyStockChange()` is the only function that modifies `stock`. Manual adjustments, order creation and cancellation all go through it, so every change gets a history record and the "never negative" rule lives in one place.
- **Product edits never change stock.** Stock only changes via inventory adjustments or orders. Otherwise someone could edit stock and bypass the audit trail.
- **Orders store snapshots** of product name, SKU and price. Later price edits or product deletion never alter past orders or revenue.
- **`stockRestored` flag + save-before-restore** makes cancellation idempotent (rule 4).
- **All-or-nothing orders.** Stock for every line is validated first, and if a later step fails, earlier stock changes are rolled back.
- **Revenue** counts all orders except cancelled ones. **Top sellers** use the same set.
- **Completed orders are final** and cannot be cancelled (the goods were delivered). Changing this is one line in `TRANSITIONS`.
- **Storage errors are never silent.** If saved data is damaged (invalid JSON, wrong shape, negative stock) the app stops and shows a recovery screen (retry, download backup, reset) instead of overwriting it with empty data. Failed writes (storage full or blocked) surface as error toasts.
- **XSS-safe rendering.** All user-provided text is passed through `escapeHtml()` before being inserted as HTML.

---

## Testing

Testing is manual, using a checklist per module. Highlights:

| Area | Verified |
|------|----------|
| Products | Validation errors (empty fields, duplicate SKU, negative price, decimal stock); SKU can stay unchanged on edit; search, filter and all 6 sort options; delete confirmation |
| Inventory | Decrease beyond stock is rejected; decrease to exactly 0 → Out of stock; threshold change flips status; history rows have correct before → after |
| Orders | Stock reduced on create; over-stock order rejected with **no** partial deduction; duplicate product lines merged; cancel restores stock |
| Rules 4 & 5 | Cancelling twice from the DevTools console does not restore stock a second time; moving a completed order to Pending is rejected |
| Dashboard | Revenue, order counts, top sellers and low-stock list update after create/cancel; cancelled orders excluded from revenue |
| Storage errors | Corrupt JSON, wrong-shaped data, negative stock, unavailable storage and full storage each produce a clear message, with no blank page or data loss |
| Responsive | Desktop navbar, mobile sidebar, tables scroll horizontally on small screens, modals fit the viewport |

---




---

## Known limitations

- **LocalStorage has no transactions.** Order creation and stock adjustment roll back cleanly if a write fails. In the extremely unlikely case that a write fails *after* a cancellation is saved but *while* stock is being restored, stock may not be fully returned.
- Data lives in one browser on one device (about 5 MB limit). There is no login, multi-user support or sync.
- Stock-adjustment history is capped at 1,000 records and the activity log at 500, to keep storage small.
- Prices are shown in USD only.
- Tailwind is loaded from its CDN, so an internet connection is needed. For a production system, use the Tailwind build step instead.




---

## Author

**MD Abu Shahma**, Full-Stack Developer, Dhaka, Bangladesh
