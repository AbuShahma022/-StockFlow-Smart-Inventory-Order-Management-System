import {
  queryOrders, getOrders, getOrderById, createOrder,
  updateOrderStatus, cancelOrder, getAllowedTransitions,
} from './orders.js';
import { getProducts } from '../products.js';
import {
  escapeHtml, formatCurrency, formatDateTime, toast,
  openModal, closeModal, confirmDialog, field, showErrors,
} from './ui.js';

const state = { search: '', status: 'all' };
let container = null;

const INPUT = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';
const STATUS_BADGES = {
  pending:    ['Pending',    'bg-amber-100 text-amber-700'],
  processing: ['Processing', 'bg-blue-100 text-blue-700'],
  completed:  ['Completed',  'bg-green-100 text-green-700'],
  cancelled:  ['Cancelled',  'bg-red-100 text-red-700'],
};
const badge = (status) => {
  const [label, cls] = STATUS_BADGES[status] || [status, 'bg-slate-100 text-slate-700'];
  return `<span class="rounded-full px-2 py-0.5 text-xs ${cls}">${label}</span>`;
};

export function renderOrdersPage(el) {
  container = el;
  state.search = ''; state.status = 'all';

  container.innerHTML = `
    <div class="animate-pulse space-y-4">
      <div class="h-8 w-48 rounded bg-slate-200"></div>
      <div class="h-10 rounded bg-slate-200"></div>
      <div class="h-64 rounded-xl bg-slate-200"></div>
    </div>`;
  setTimeout(() => { buildShell(); refreshList(); }, 300);
}

function buildShell() {
  container.innerHTML = `
    <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold">Orders</h1>
        <p class="text-sm text-slate-500">Create and manage customer orders</p>
      </div>
      <button data-action="new" class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">+ New order</button>
    </div>
    <div class="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <input id="o-search" type="search" placeholder="Search order #, customer or email…" class="${INPUT}" />
      <select id="o-status" class="${INPUT}">
        <option value="all">All statuses</option>
        ${Object.entries(STATUS_BADGES).map(([k, [label]]) => `<option value="${k}">${label}</option>`).join('')}
      </select>
    </div>
    <div id="order-list"></div>`;
  container.onclick = handleClick;
  container.oninput = handleInput;
}

function handleInput(e) {
  if (e.target.id === 'o-search') state.search = e.target.value;
  else if (e.target.id === 'o-status') state.status = e.target.value;
  else return;
  refreshList();
}

function handleClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  if (action === 'new') openCreateForm();
  if (action === 'view') openDetails(id);
  if (action === 'clear') {
    state.search = ''; state.status = 'all';
    container.querySelector('#o-search').value = '';
    container.querySelector('#o-status').value = 'all';
    refreshList();
  }
}

function emptyState(title, text, actionHtml = '') {
  return `
    <div class="rounded-xl border border-dashed bg-white px-6 py-16 text-center">
      <div class="text-4xl">🧾</div>
      <h2 class="mt-2 text-lg font-semibold">${title}</h2>
      <p class="text-sm text-slate-500">${text}</p>
      ${actionHtml}
    </div>`;
}

function refreshList() {
  const list = container.querySelector('#order-list');
  const orders = queryOrders(state);

  if (getOrders().length === 0) {
    list.innerHTML = emptyState('No orders yet', 'Create your first order to see it here.',
      `<button data-action="new" class="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">+ New order</button>`);
    return;
  }
  if (orders.length === 0) {
    list.innerHTML = emptyState('No matching orders', 'Try a different search or status.',
      `<button data-action="clear" class="mt-4 rounded-lg border px-4 py-2 text-sm hover:bg-slate-50">Clear filters</button>`);
    return;
  }

  const rows = orders.map((o) => `
    <tr class="border-t hover:bg-slate-50">
      <td class="px-4 py-3 font-medium">${escapeHtml(o.orderNumber)}</td>
      <td class="px-4 py-3">
        <div>${escapeHtml(o.customerName)}</div>
        <div class="text-xs text-slate-500">${escapeHtml(o.customerEmail)}</div>
      </td>
      <td class="hidden whitespace-nowrap px-4 py-3 text-slate-600 sm:table-cell">${formatDateTime(o.createdAt)}</td>
      <td class="hidden px-4 py-3 text-slate-600 md:table-cell">${o.items.length} item${o.items.length === 1 ? '' : 's'}</td>
      <td class="px-4 py-3 text-right">${formatCurrency(o.total)}</td>
      <td class="px-4 py-3">${badge(o.status)}</td>
      <td class="px-4 py-3 text-right">
        <button data-action="view" data-id="${o.id}" class="text-indigo-600 hover:underline">View</button>
      </td>
    </tr>`).join('');

  list.innerHTML = `
    <div class="overflow-x-auto rounded-xl border bg-white">
      <table class="w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs uppercase text-slate-500">
          <tr>
            <th class="px-4 py-3">Order</th>
            <th class="px-4 py-3">Customer</th>
            <th class="hidden px-4 py-3 sm:table-cell">Date</th>
            <th class="hidden px-4 py-3 md:table-cell">Items</th>
            <th class="px-4 py-3 text-right">Total</th>
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="mt-2 text-xs text-slate-500">${orders.length} order${orders.length === 1 ? '' : 's'}</p>`;
}

// ---------- Modal helpers ----------
const modalButtons = (submitText) => `
  <div class="flex justify-end gap-2 pt-2">
    <button type="button" data-close class="rounded-lg border px-4 py-2 text-sm hover:bg-slate-50">Cancel</button>
    <button type="submit" class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">${submitText}</button>
  </div>`;

function closeOnBackdrop(root) {
  root.querySelector('[data-backdrop]').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
}

// ---------- Create order ----------
function itemRow(products) {
  const options = products.map((p) => {
    const out = p.stock === 0;
    return `<option value="${p.id}" data-price="${p.price}" ${out ? 'disabled' : ''}>
      ${escapeHtml(p.name)} (${out ? 'out of stock' : `${p.stock} in stock`}) – ${formatCurrency(p.price)}
    </option>`;
  }).join('');

  return `
    <div data-item-row class="flex items-center gap-2">
      <select name="productId" aria-label="Product" class="${INPUT} min-w-0 flex-1">
        <option value="">Select product…</option>${options}
      </select>
      <input name="quantity" type="number" min="1" step="1" value="1" aria-label="Quantity" class="${INPUT} w-20" />
      <button type="button" data-remove-item aria-label="Remove item" class="px-2 text-lg text-slate-400 hover:text-red-600">✕</button>
    </div>`;
}

function openCreateForm() {
  const products = getProducts();
  if (products.length === 0) {
    toast('Add products before creating an order.', 'error');
    return;
  }

  const root = openModal(`
    <form id="order-form" novalidate class="space-y-4 p-6">
      <h2 class="text-lg font-semibold">New order</h2>
      ${field('customerName', 'Customer name', 'text', '')}
      ${field('customerEmail', 'Email (optional)', 'email', '')}
      <div>
        <div class="mb-1 flex items-center justify-between">
          <span class="text-sm font-medium">Items</span>
          <button type="button" data-add-item class="text-sm text-indigo-600 hover:underline">+ Add item</button>
        </div>
        <div id="item-rows" class="space-y-2">${itemRow(products)}</div>
        <p class="mt-1 hidden text-xs text-red-600" data-error="items"></p>
      </div>
      <div class="flex items-center justify-between border-t pt-3 text-sm">
        <span class="text-slate-500">Estimated total</span>
        <strong id="order-total">$0.00</strong>
      </div>
      ${modalButtons('Create order')}
    </form>`, 'max-w-xl');

  const form = root.querySelector('#order-form');
  const rows = form.querySelector('#item-rows');
  form.querySelector('#f-customerName').focus();

  const updateTotal = () => {
    let total = 0;
    rows.querySelectorAll('[data-item-row]').forEach((r) => {
      const price = Number(r.querySelector('select').selectedOptions[0]?.dataset.price || 0);
      const qty = Number(r.querySelector('input').value);
      if (Number.isInteger(qty) && qty > 0) total += price * qty;
    });
    form.querySelector('#order-total').textContent = formatCurrency(total);
  };
  form.addEventListener('input', updateTotal);
  form.addEventListener('change', updateTotal);

  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-add-item]')) {
      rows.insertAdjacentHTML('beforeend', itemRow(products));
    }
    const remove = e.target.closest('[data-remove-item]');
    if (remove && rows.children.length > 1) {
      remove.closest('[data-item-row]').remove();
      updateTotal();
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const items = [...rows.querySelectorAll('[data-item-row]')].map((r) => ({
      productId: r.querySelector('select').value,
      quantity: r.querySelector('input').value,
    }));
    const result = createOrder({
      customerName: form.elements.customerName.value,
      customerEmail: form.elements.customerEmail.value,
      items,
    });
    if (!result.ok) return showErrors(form, result.errors);
    closeModal();
    toast(`Order ${result.order.orderNumber} created. Stock updated.`);
    refreshList();
  });

  form.querySelector('[data-close]').addEventListener('click', closeModal);
  closeOnBackdrop(root);
}

// ---------- Order details ----------
function openDetails(id) {
  const order = getOrderById(id);
  if (!order) return;

  const next = getAllowedTransitions(order.status);
  const statusOptions = next.filter((s) => s !== 'cancelled');
  const canCancel = next.includes('cancelled');

  const itemRows = order.items.map((i) => `
    <tr class="border-t">
      <td class="py-2 pr-2">
        <div class="font-medium">${escapeHtml(i.name)}</div>
        <div class="text-xs text-slate-500">${escapeHtml(i.sku)}</div>
      </td>
      <td class="py-2 text-right">${formatCurrency(i.price)}</td>
      <td class="py-2 text-right">${i.quantity}</td>
      <td class="py-2 text-right">${formatCurrency(i.price * i.quantity)}</td>
    </tr>`).join('');

  const history = order.statusHistory.map((h) => `
    <li class="flex items-center justify-between gap-2">
      ${badge(h.status)} <span class="text-xs text-slate-500">${formatDateTime(h.timestamp)}</span>
    </li>`).join('');

  const actions = (statusOptions.length || canCancel)
    ? `
      <div class="flex flex-wrap items-center gap-2 border-t pt-4">
        ${statusOptions.length ? `
          <select id="status-select" class="${INPUT}" aria-label="New status">
            ${statusOptions.map((s) => `<option value="${s}">${STATUS_BADGES[s][0]}</option>`).join('')}
          </select>
          <button data-update-status class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">Update status</button>` : ''}
        ${canCancel ? `<button data-cancel-order class="ml-auto rounded-lg border border-red-300 px-4 py-2 text-sm text-red-600 hover:bg-red-50">Cancel order</button>` : ''}
      </div>`
    : `<p class="border-t pt-4 text-sm text-slate-500">This order is ${order.status} and can no longer be changed.</p>`;

  const root = openModal(`
    <div class="space-y-5 p-6">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-lg font-semibold">Order ${escapeHtml(order.orderNumber)}</h2>
          <p class="text-sm text-slate-500">${formatDateTime(order.createdAt)}</p>
        </div>
        ${badge(order.status)}
      </div>

      <div class="text-sm">
        <p class="font-medium">${escapeHtml(order.customerName)}</p>
        <p class="text-slate-500">${escapeHtml(order.customerEmail) || 'No email provided'}</p>
      </div>

      <table class="w-full text-left text-sm">
        <thead class="text-xs uppercase text-slate-500">
          <tr><th class="pb-2">Product</th><th class="pb-2 text-right">Price</th><th class="pb-2 text-right">Qty</th><th class="pb-2 text-right">Subtotal</th></tr>
        </thead>
        <tbody>${itemRows}</tbody>
        <tfoot>
          <tr class="border-t"><td colspan="3" class="pt-3 text-right font-medium">Total</td><td class="pt-3 text-right font-bold">${formatCurrency(order.total)}</td></tr>
        </tfoot>
      </table>

      ${order.status === 'cancelled' ? '<p class="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">This order was cancelled and its stock was returned to inventory.</p>' : ''}

      <div>
        <h3 class="mb-2 text-sm font-medium">Status history</h3>
        <ul class="space-y-1">${history}</ul>
      </div>

      ${actions}

      <div class="text-right">
        <button data-close class="rounded-lg border px-4 py-2 text-sm hover:bg-slate-50">Close</button>
      </div>
    </div>`, 'max-w-xl');

  root.querySelector('[data-close]').addEventListener('click', closeModal);
  closeOnBackdrop(root);

  root.querySelector('[data-update-status]')?.addEventListener('click', () => {
    const result = updateOrderStatus(order.id, root.querySelector('#status-select').value);
    if (!result.ok) return toast(result.error, 'error');
    closeModal();
    toast(`Order ${order.orderNumber} is now ${result.order.status}.`);
    refreshList();
  });

  root.querySelector('[data-cancel-order]')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Cancel this order?',
      message: `Order ${order.orderNumber} will be cancelled and its stock returned to inventory. This cannot be undone.`,
      confirmText: 'Cancel order',
    });
    if (!ok) return openDetails(order.id);   // go back to the details view

    const result = cancelOrder(order.id);
    result.ok ? toast(`Order ${order.orderNumber} cancelled. Stock restored.`) : toast(result.error, 'error');
    refreshList();
  });
}