import { queryProducts, getProducts, getProductById, getStockStatus } from '../products.js';
import { adjustStock, setThreshold, getAdjustments, getStockSummary } from './inventory.js';
import { escapeHtml, formatDateTime, toast, openModal, closeModal, field, showErrors } from './ui.js';

const state = { view: 'levels', search: '', status: 'all', histProduct: 'all', histType: 'all' };
let container = null;

const STATUS_BADGES = {
  ok:  ['In stock',     'bg-green-100 text-green-700'],
  low: ['Low stock',    'bg-amber-100 text-amber-700'],
  out: ['Out of stock', 'bg-red-100 text-red-700'],
};
const TYPE_BADGES = {
  increase: ['Increase',        'bg-green-100 text-green-700',   '+'],
  decrease: ['Decrease',        'bg-amber-100 text-amber-700',   '-'],
  order:    ['Order',           'bg-blue-100 text-blue-700',     '-'],
  cancel:   ['Order cancelled', 'bg-purple-100 text-purple-700', '+'],
};
const INPUT_CLS = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

export function renderInventoryPage(el) {
  container = el;
  Object.assign(state, { view: 'levels', search: '', status: 'all', histProduct: 'all', histType: 'all' });

  container.innerHTML = `
    <div class="animate-pulse space-y-4">
      <div class="h-8 w-48 rounded bg-slate-200"></div>
      <div class="grid gap-3 sm:grid-cols-3"><div class="h-20 rounded-xl bg-slate-200"></div><div class="h-20 rounded-xl bg-slate-200"></div><div class="h-20 rounded-xl bg-slate-200"></div></div>
      <div class="h-64 rounded-xl bg-slate-200"></div>
    </div>`;
  setTimeout(() => { buildShell(); refreshAll(); }, 300);
}

function buildShell() {
  container.innerHTML = `
    <div class="mb-6">
      <h1 class="text-2xl font-bold">Inventory</h1>
      <p class="text-sm text-slate-500">Monitor stock levels and track every change</p>
    </div>
    <div id="inv-summary" class="mb-6 grid gap-3 sm:grid-cols-3"></div>
    <div class="mb-4 flex gap-1 border-b" role="tablist">
      <button id="tab-levels" role="tab" data-action="tab" data-view="levels">Stock levels</button>
      <button id="tab-history" role="tab" data-action="tab" data-view="history">Adjustment history</button>
    </div>
    <div id="inv-toolbar" class="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"></div>
    <div id="inv-content"></div>`;
  container.onclick = handleClick;
  container.oninput = handleInput;
}

// ---------- Rendering ----------
function refreshAll() {
  renderSummary();
  renderTabs();
  renderToolbar();
  renderContent();
}

function renderSummary() {
  const s = getStockSummary();
  const card = (label, value, cls) => `
    <div class="rounded-xl border bg-white p-4">
      <p class="text-sm text-slate-500">${label}</p>
      <p class="mt-1 text-2xl font-bold ${cls}">${value}</p>
    </div>`;
  container.querySelector('#inv-summary').innerHTML =
    card('In stock', s.ok, 'text-green-600') +
    card('Low stock', s.low, 'text-amber-600') +
    card('Out of stock', s.out, 'text-red-600');
}

function renderTabs() {
  ['levels', 'history'].forEach((v) => {
    const el = container.querySelector(`#tab-${v}`);
    const active = state.view === v;
    el.className = `-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
      active ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-700'}`;
    el.setAttribute('aria-selected', String(active));
  });
}

const opt = (value, label, current) =>
  `<option value="${escapeHtml(value)}" ${value === current ? 'selected' : ''}>${escapeHtml(label)}</option>`;

function renderToolbar() {
  const bar = container.querySelector('#inv-toolbar');

  if (state.view === 'levels') {
    bar.innerHTML = `
      <input id="inv-search" type="search" value="${escapeHtml(state.search)}" placeholder="Search by name or SKU…" class="${INPUT_CLS}" />
      <select id="inv-status" class="${INPUT_CLS}">
        ${opt('all', 'All statuses', state.status)}
        ${opt('ok', 'In stock', state.status)}
        ${opt('low', 'Low stock', state.status)}
        ${opt('out', 'Out of stock', state.status)}
      </select>`;
    return;
  }

  // History filters: products that appear in history (names come from the snapshots)
  const names = new Map();
  getAdjustments().forEach((a) => names.set(a.productId, a.productName));
  if (state.histProduct !== 'all' && !names.has(state.histProduct)) state.histProduct = 'all';

  bar.innerHTML = `
    <select id="inv-hprod" class="${INPUT_CLS}">
      ${opt('all', 'All products', state.histProduct)}
      ${[...names].map(([id, name]) => opt(id, name, state.histProduct)).join('')}
    </select>
    <select id="inv-htype" class="${INPUT_CLS}">
      ${opt('all', 'All change types', state.histType)}
      ${Object.entries(TYPE_BADGES).map(([k, [label]]) => opt(k, label, state.histType)).join('')}
    </select>`;
}

function renderContent() {
  const box = container.querySelector('#inv-content');
  box.innerHTML = state.view === 'levels' ? levelsHtml() : historyHtml();
}

function emptyState(title, text, actionHtml = '') {
  return `
    <div class="rounded-xl border border-dashed bg-white px-6 py-16 text-center">
      <div class="text-4xl">📭</div>
      <h2 class="mt-2 text-lg font-semibold">${title}</h2>
      <p class="text-sm text-slate-500">${text}</p>
      ${actionHtml}
    </div>`;
}

function levelsHtml() {
  if (getProducts().length === 0) {
    return emptyState('No products yet', 'Add products first, then manage their stock here.',
      `<a href="#/products" class="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">Go to Products</a>`);
  }

  // Lowest stock first, so the most urgent items are at the top
  const products = queryProducts({ search: state.search, sortBy: 'stock', sortDir: 'asc' })
    .filter((p) => state.status === 'all' || getStockStatus(p) === state.status);

  if (products.length === 0) {
    return emptyState('No matching products', 'Try a different search or status.',
      `<button data-action="clear" class="mt-4 rounded-lg border px-4 py-2 text-sm hover:bg-slate-50">Clear filters</button>`);
  }

  const rows = products.map((p) => {
    const status = getStockStatus(p);
    const [label, cls] = STATUS_BADGES[status];
    const tint = status === 'out' ? 'bg-red-50/60' : status === 'low' ? 'bg-amber-50/60' : '';
    return `
      <tr class="border-t ${tint}">
        <td class="px-4 py-3">
          <div class="font-medium">${escapeHtml(p.name)}</div>
          <div class="text-xs text-slate-500">${escapeHtml(p.sku)}</div>
        </td>
        <td class="px-4 py-3 text-right font-semibold">${p.stock}</td>
        <td class="hidden px-4 py-3 text-right text-slate-600 sm:table-cell">${p.lowStockThreshold}</td>
        <td class="px-4 py-3"><span class="rounded-full px-2 py-0.5 text-xs ${cls}">${label}</span></td>
        <td class="whitespace-nowrap px-4 py-3 text-right">
          <button data-action="adjust" data-id="${p.id}" class="text-indigo-600 hover:underline">Adjust</button>
          <button data-action="threshold" data-id="${p.id}" class="ml-3 text-slate-600 hover:underline">Threshold</button>
        </td>
      </tr>`;
  }).join('');

  return `
    <div class="overflow-x-auto rounded-xl border bg-white">
      <table class="w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs uppercase text-slate-500">
          <tr>
            <th class="px-4 py-3">Product</th>
            <th class="px-4 py-3 text-right">Stock</th>
            <th class="hidden px-4 py-3 text-right sm:table-cell">Threshold</th>
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function historyHtml() {
  const all = getAdjustments({ productId: state.histProduct, type: state.histType });
  if (all.length === 0) {
    return emptyState('No stock changes yet', 'Adjustments and order stock movements will appear here.');
  }

  const SHOWN = 100;
  const rows = all.slice(0, SHOWN).map((a) => {
    const [label, cls, sign] = TYPE_BADGES[a.type] || [a.type, 'bg-slate-100 text-slate-700', ''];
    return `
      <tr class="border-t">
        <td class="whitespace-nowrap px-4 py-3 text-slate-600">${formatDateTime(a.timestamp)}</td>
        <td class="px-4 py-3">
          <div class="font-medium">${escapeHtml(a.productName)}</div>
          <div class="text-xs text-slate-500">${escapeHtml(a.sku)}</div>
        </td>
        <td class="px-4 py-3"><span class="rounded-full px-2 py-0.5 text-xs ${cls}">${label}</span></td>
        <td class="px-4 py-3 text-right font-semibold">${sign}${a.quantity}</td>
        <td class="whitespace-nowrap px-4 py-3 text-right text-slate-600">${a.previousStock} → ${a.newStock}</td>
        <td class="hidden px-4 py-3 text-slate-600 md:table-cell">${escapeHtml(a.reason)}</td>
      </tr>`;
  }).join('');

  return `
    <div class="overflow-x-auto rounded-xl border bg-white">
      <table class="w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs uppercase text-slate-500">
          <tr>
            <th class="px-4 py-3">Date</th>
            <th class="px-4 py-3">Product</th>
            <th class="px-4 py-3">Type</th>
            <th class="px-4 py-3 text-right">Change</th>
            <th class="px-4 py-3 text-right">Stock</th>
            <th class="hidden px-4 py-3 md:table-cell">Reason</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="mt-2 text-xs text-slate-500">Showing ${Math.min(all.length, SHOWN)} of ${all.length} records</p>`;
}

// ---------- Events ----------
function handleInput(e) {
  const map = { 'inv-search': 'search', 'inv-status': 'status', 'inv-hprod': 'histProduct', 'inv-htype': 'histType' };
  const key = map[e.target.id];
  if (!key) return;
  state[key] = e.target.value;
  renderContent(); // only the list, so the search box keeps focus
}

function handleClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, id, view } = btn.dataset;

  if (action === 'tab') { state.view = view; renderTabs(); renderToolbar(); renderContent(); }
  if (action === 'adjust') openAdjustForm(id);
  if (action === 'threshold') openThresholdForm(id);
  if (action === 'clear') { state.search = ''; state.status = 'all'; renderToolbar(); renderContent(); }
}

// ---------- Modals ----------
function wireModal(root, form) {
  form.querySelector('[data-close]').addEventListener('click', closeModal);
  root.querySelector('[data-backdrop]').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
}

const modalButtons = (submitText) => `
  <div class="flex justify-end gap-2 pt-2">
    <button type="button" data-close class="rounded-lg border px-4 py-2 text-sm hover:bg-slate-50">Cancel</button>
    <button type="submit" class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">${submitText}</button>
  </div>`;

function openAdjustForm(id) {
  const p = getProductById(id);
  if (!p) return;

  const radio = (value, label, checked) => `
    <label class="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm">
      <input type="radio" name="type" value="${value}" ${checked ? 'checked' : ''} /> ${label}
    </label>`;

  const root = openModal(`
    <form id="adjust-form" novalidate class="space-y-4 p-6">
      <div>
        <h2 class="text-lg font-semibold">Adjust stock</h2>
        <p class="text-sm text-slate-500">${escapeHtml(p.name)} · ${escapeHtml(p.sku)} · Current stock: <strong>${p.stock}</strong></p>
      </div>
      <div class="grid grid-cols-2 gap-2">
        ${radio('increase', 'Increase (+)', true)}
        ${radio('decrease', 'Decrease (−)', false)}
      </div>
      <p class="hidden text-xs text-red-600" data-error="type"></p>
      ${field('quantity', 'Quantity', 'number', '', 'step="1" min="1"')}
      ${field('reason', 'Reason (optional)', 'text', '', 'maxlength="120" placeholder="e.g. New shipment, damaged goods"')}
      <p id="adjust-preview" class="text-sm"></p>
      ${modalButtons('Apply')}
    </form>`);

  const form = root.querySelector('#adjust-form');
  const preview = form.querySelector('#adjust-preview');
  form.querySelector('#f-quantity').focus();

  const updatePreview = () => {
    const qty = Number(form.elements.quantity.value);
    if (!Number.isInteger(qty) || qty <= 0) { preview.textContent = ''; return; }
    const next = form.elements.type.value === 'increase' ? p.stock + qty : p.stock - qty;
    preview.textContent = next < 0 ? `Not possible: only ${p.stock} in stock.` : `New stock will be ${next}.`;
    preview.className = `text-sm ${next < 0 ? 'text-red-600' : 'text-slate-600'}`;
  };
  form.addEventListener('input', updatePreview);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const result = adjustStock(p.id, Object.fromEntries(new FormData(form)));
    if (!result.ok) return showErrors(form, result.errors);
    closeModal();
    toast(`Stock updated: ${p.name} is now ${result.product.stock}.`);
    refreshAll();
  });
  wireModal(root, form);
}

function openThresholdForm(id) {
  const p = getProductById(id);
  if (!p) return;

  const root = openModal(`
    <form id="threshold-form" novalidate class="space-y-4 p-6">
      <div>
        <h2 class="text-lg font-semibold">Low-stock threshold</h2>
        <p class="text-sm text-slate-500">${escapeHtml(p.name)} · Current stock: <strong>${p.stock}</strong></p>
      </div>
      ${field('lowStockThreshold', 'Mark as low stock when quantity is at or below', 'number', p.lowStockThreshold, 'step="1" min="0"')}
      ${modalButtons('Save')}
    </form>`);

  const form = root.querySelector('#threshold-form');
  form.querySelector('#f-lowStockThreshold').focus();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const result = setThreshold(p.id, new FormData(form).get('lowStockThreshold'));
    if (!result.ok) return showErrors(form, result.errors);
    closeModal();
    toast('Threshold updated.');
    refreshAll();
  });
  wireModal(root, form);
}