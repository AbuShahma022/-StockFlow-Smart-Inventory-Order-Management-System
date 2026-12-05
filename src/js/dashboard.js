import { getProducts, getStockStatus } from '../products.js';
import { getOrders } from './orders.js';
import { getActivities } from '../logger.js';
import { escapeHtml, formatCurrency, formatDateTime } from './ui.js';

// ---------- Logic: everything is calculated from stored data ----------
export function getDashboardStats() {
  const products = getProducts();
  const orders = getOrders(); // newest first
  const counted = orders.filter((o) => o.status !== 'cancelled');

  const revenue = Math.round(counted.reduce((sum, o) => sum + o.total, 0) * 100) / 100;

  const lowStock = products
    .filter((p) => getStockStatus(p) !== 'ok')
    .sort((a, b) => a.stock - b.stock);

  const sales = new Map();
  counted.forEach((o) =>
    o.items.forEach((i) => {
      const entry = sales.get(i.productId) || { name: i.name, sku: i.sku, units: 0, revenue: 0 };
      entry.units += i.quantity;
      entry.revenue += i.price * i.quantity;
      sales.set(i.productId, entry);
    })
  );
  const topSelling = [...sales.values()]
    .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
    .slice(0, 5);

  return {
    totalProducts: products.length,
    totalOrders: orders.length,
    cancelledOrders: orders.length - counted.length,
    revenue,
    lowStock,
    recentOrders: orders.slice(0, 5),
    topSelling,
  };
}

// ---------- Rendering ----------
const ORDER_BADGES = {
  pending:    ['Pending',    'bg-amber-100 text-amber-700'],
  processing: ['Processing', 'bg-blue-100 text-blue-700'],
  completed:  ['Completed',  'bg-green-100 text-green-700'],
  cancelled:  ['Cancelled',  'bg-red-100 text-red-700'],
};

const statCard = (href, label, value, note, valueCls = '') => `
  <a href="${href}" class="block rounded-xl border bg-white p-4 transition hover:shadow-md">
    <p class="text-sm text-slate-500">${label}</p>
    <p class="mt-1 text-2xl font-bold ${valueCls}">${value}</p>
    <p class="mt-1 text-xs text-slate-400">${note}</p>
  </a>`;

const panel = (title, linkHref, linkText, body) => `
  <section class="rounded-xl border bg-white p-5">
    <div class="mb-3 flex items-center justify-between">
      <h2 class="font-semibold">${title}</h2>
      <a href="${linkHref}" class="text-sm text-indigo-600 hover:underline">${linkText}</a>
    </div>
    ${body}
  </section>`;

const emptyNote = (text) => `<p class="py-6 text-center text-sm text-slate-500">${text}</p>`;

export function renderDashboardPage(el) {
  el.innerHTML = `
    <div class="animate-pulse space-y-4">
      <div class="h-8 w-48 rounded bg-slate-200"></div>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        ${'<div class="h-24 rounded-xl bg-slate-200"></div>'.repeat(4)}
      </div>
      <div class="grid gap-4 lg:grid-cols-2">
        <div class="h-64 rounded-xl bg-slate-200"></div><div class="h-64 rounded-xl bg-slate-200"></div>
      </div>
    </div>`;
  setTimeout(() => draw(el), 300);
}

function draw(el) {
  const s = getDashboardStats();

  const lowStockBody = s.lowStock.length === 0
    ? emptyNote('All products are well stocked 🎉')
    : `<ul class="divide-y">
        ${s.lowStock.slice(0, 6).map((p) => `
          <li class="flex items-center justify-between gap-2 py-2 text-sm">
            <div class="min-w-0">
              <p class="truncate font-medium">${escapeHtml(p.name)}</p>
              <p class="text-xs text-slate-500">Threshold: ${p.lowStockThreshold}</p>
            </div>
            <span class="whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${
              p.stock === 0 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}">
              ${p.stock === 0 ? 'Out of stock' : `${p.stock} left`}
            </span>
          </li>`).join('')}
      </ul>
      ${s.lowStock.length > 6 ? `<p class="mt-2 text-xs text-slate-500">+ ${s.lowStock.length - 6} more</p>` : ''}`;

  const topBody = s.topSelling.length === 0
    ? emptyNote('No sales yet. Create an order to see top sellers.')
    : `<ol class="divide-y">
        ${s.topSelling.map((t, i) => `
          <li class="flex items-center gap-3 py-2 text-sm">
            <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">${i + 1}</span>
            <div class="min-w-0 flex-1">
              <p class="truncate font-medium">${escapeHtml(t.name)}</p>
              <p class="text-xs text-slate-500">${formatCurrency(t.revenue)} revenue</p>
            </div>
            <span class="whitespace-nowrap font-semibold">${t.units} sold</span>
          </li>`).join('')}
      </ol>`;

  const ordersBody = s.recentOrders.length === 0
    ? emptyNote('No orders yet.')
    : `<ul class="divide-y">
        ${s.recentOrders.map((o) => {
          const [label, cls] = ORDER_BADGES[o.status];
          return `
          <li class="flex items-center justify-between gap-2 py-2 text-sm">
            <div class="min-w-0">
              <p class="truncate font-medium">${escapeHtml(o.orderNumber)} · ${escapeHtml(o.customerName)}</p>
              <p class="text-xs text-slate-500">${formatDateTime(o.createdAt)}</p>
            </div>
            <div class="text-right">
              <p class="font-medium">${formatCurrency(o.total)}</p>
              <span class="rounded-full px-2 py-0.5 text-xs ${cls}">${label}</span>
            </div>
          </li>`;
        }).join('')}
      </ul>`;

  const activities = getActivities({ limit: 6 });
  const activityBody = activities.length === 0
    ? emptyNote('No activity yet.')
    : `<ul class="divide-y">
        ${activities.map((a) => `
          <li class="py-2 text-sm">
            <p>${escapeHtml(a.description)}</p>
            <p class="text-xs text-slate-500">${formatDateTime(a.timestamp)}</p>
          </li>`).join('')}
      </ul>`;

  el.innerHTML = `
    <div class="mb-6">
      <h1 class="text-2xl font-bold">Dashboard</h1>
      <p class="text-sm text-slate-500">Overview of your inventory and orders</p>
    </div>

    <div class="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      ${statCard('#/products', 'Total products', s.totalProducts, 'In your catalog')}
      ${statCard('#/orders', 'Total orders', s.totalOrders, `${s.cancelledOrders} cancelled`)}
      ${statCard('#/orders', 'Total revenue', formatCurrency(s.revenue), 'Excludes cancelled orders', 'text-green-600')}
      ${statCard('#/inventory', 'Low-stock products', s.lowStock.length, 'Low or out of stock',
          s.lowStock.length ? 'text-amber-600' : '')}
    </div>

    <div class="grid gap-4 lg:grid-cols-2">
      ${panel('Low-stock products', '#/inventory', 'Manage stock →', lowStockBody)}
      ${panel('Top-selling products', '#/orders', 'View orders →', topBody)}
      ${panel('Recent orders', '#/orders', 'View all →', ordersBody)}
      ${panel('Recent activity', '#/activity', 'View log →', activityBody)}
    </div>`;
}