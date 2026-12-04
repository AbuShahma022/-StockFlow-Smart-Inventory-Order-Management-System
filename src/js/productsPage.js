import {
  queryProducts, getProducts, getCategories, getProductById,
  addProduct, updateProduct, deleteProduct, getStockStatus,
} from '../products.js';
import { escapeHtml, formatCurrency, toast, openModal, closeModal, confirmDialog } from './ui.js';

const state = { search: '', category: 'all', sort: 'name-asc' };
let container = null;

const BADGES = {
  ok:  ['In stock',     'bg-green-100 text-green-700'],
  low: ['Low stock',    'bg-amber-100 text-amber-700'],
  out: ['Out of stock', 'bg-red-100 text-red-700'],
};

export function renderProductsPage(el) {
  container = el;
  state.search = ''; state.category = 'all'; state.sort = 'name-asc';

  // Loading state (skeleton), then the real page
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
        <h1 class="text-2xl font-bold">Products</h1>
        <p class="text-sm text-slate-500">Manage your product catalog</p>
      </div>
      <button data-action="add" class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">+ Add product</button>
    </div>

    <div class="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <input id="p-search" type="search" placeholder="Search by name or SKU…"
        class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
      <select id="p-category" class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"></select>
      <select id="p-sort" class="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
        <option value="name-asc">Name (A–Z)</option>
        <option value="name-desc">Name (Z–A)</option>
        <option value="price-asc">Price (low → high)</option>
        <option value="price-desc">Price (high → low)</option>
        <option value="stock-asc">Stock (low → high)</option>
        <option value="stock-desc">Stock (high → low)</option>
      </select>
    </div>

    <div id="product-list"></div>`;

  // Assigning (not addEventListener) means no duplicate handlers when revisit the page
  container.onclick = handleClick;
  container.oninput = handleInput;
}

function handleInput(e) {
  if (e.target.id === 'p-search') state.search = e.target.value;
  else if (e.target.id === 'p-category') state.category = e.target.value;
  else if (e.target.id === 'p-sort') state.sort = e.target.value;
  else return;
  refreshList();
}

async function handleClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;

  if (action === 'add') openProductForm();
  if (action === 'edit') openProductForm(id);
  if (action === 'clear') {
    state.search = ''; state.category = 'all';
    container.querySelector('#p-search').value = '';
    refreshList();
  }
  if (action === 'delete') {
    const product = getProductById(id);
    if (!product) return;
    const ok = await confirmDialog({
      title: 'Delete product?',
      message: `"${product.name}" will be permanently removed. This cannot be undone.`,
      confirmText: 'Delete',
    });
    if (!ok) return;
    const result = deleteProduct(id);
    result.ok ? toast('Product deleted.') : toast(result.errors.general, 'error');
    refreshList();
  }
}

function refreshList() {
  // Keep the category dropdown in sync (a new category may have just been added)
  const select = container.querySelector('#p-category');
  const categories = getCategories();
  if (state.category !== 'all' && !categories.includes(state.category)) state.category = 'all';
  select.innerHTML =
    `<option value="all">All categories</option>` +
    categories.map((c) =>
      `<option value="${escapeHtml(c)}" ${c === state.category ? 'selected' : ''}>${escapeHtml(c)}</option>`
    ).join('');

  const [sortBy, sortDir] = state.sort.split('-');
  const products = queryProducts({ search: state.search, category: state.category, sortBy, sortDir });
  const list = container.querySelector('#product-list');

  if (getProducts().length === 0) {
    list.innerHTML = emptyState('No products yet', 'Add your first product to get started.',
      `<button data-action="add" class="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">+ Add product</button>`);
    return;
  }
  if (products.length === 0) {
    list.innerHTML = emptyState('No matching products', 'Try a different search or category.',
      `<button data-action="clear" class="mt-4 rounded-lg border px-4 py-2 text-sm hover:bg-slate-50">Clear filters</button>`);
    return;
  }
  list.innerHTML = `
    <div class="overflow-x-auto rounded-xl border bg-white">
      <table class="w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs uppercase text-slate-500">
          <tr>
            <th class="px-4 py-3">Product</th>
            <th class="hidden px-4 py-3 sm:table-cell">SKU</th>
            <th class="hidden px-4 py-3 md:table-cell">Category</th>
            <th class="px-4 py-3 text-right">Price</th>
            <th class="px-4 py-3 text-right">Stock</th>
            <th class="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>${products.map(row).join('')}</tbody>
      </table>
    </div>
    <p class="mt-2 text-xs text-slate-500">${products.length} product${products.length === 1 ? '' : 's'}</p>`;
}

function row(p) {
  const [label, cls] = BADGES[getStockStatus(p)];
  return `
    <tr class="border-t hover:bg-slate-50">
      <td class="px-4 py-3">
        <div class="font-medium">${escapeHtml(p.name)}</div>
        <div class="text-xs text-slate-500 sm:hidden">${escapeHtml(p.sku)}</div>
      </td>
      <td class="hidden px-4 py-3 text-slate-600 sm:table-cell">${escapeHtml(p.sku)}</td>
      <td class="hidden px-4 py-3 md:table-cell">${escapeHtml(p.category)}</td>
      <td class="px-4 py-3 text-right">${formatCurrency(p.price)}</td>
      <td class="px-4 py-3 text-right">
        <div>${p.stock}</div>
        <span class="rounded-full px-2 py-0.5 text-xs ${cls}">${label}</span>
      </td>
      <td class="whitespace-nowrap px-4 py-3 text-right">
        <button data-action="edit" data-id="${p.id}" class="text-indigo-600 hover:underline">Edit</button>
        <button data-action="delete" data-id="${p.id}" class="ml-3 text-red-600 hover:underline">Delete</button>
      </td>
    </tr>`;
}

function emptyState(title, text, actionHtml) {
  return `
    <div class="rounded-xl border border-dashed bg-white px-6 py-16 text-center">
      <div class="text-4xl">📭</div>
      <h2 class="mt-2 text-lg font-semibold">${title}</h2>
      <p class="text-sm text-slate-500">${text}</p>
      ${actionHtml}
    </div>`;
}

// ---------- Add / Edit form ----------
function field(name, label, type, value, extra = '') {
  return `
    <div>
      <label for="f-${name}" class="mb-1 block text-sm font-medium">${label}</label>
      <input id="f-${name}" name="${name}" type="${type}" value="${escapeHtml(value)}" ${extra}
        class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-500" />
      <p class="mt-1 hidden text-xs text-red-600" data-error="${name}"></p>
    </div>`;
}

function openProductForm(id = null) {
  const product = id ? getProductById(id) : null;
  const isEdit = Boolean(product);
  const v = product || { name: '', sku: '', category: '', price: '', stock: '', lowStockThreshold: 10 };

  const root = openModal(`
    <form id="product-form" novalidate class="space-y-4 p-6">
      <h2 class="text-lg font-semibold">${isEdit ? 'Edit product' : 'Add product'}</h2>
      ${field('name', 'Name', 'text', v.name)}
      ${field('sku', 'SKU', 'text', v.sku)}
      <div>
        ${field('category', 'Category', 'text', v.category, 'list="category-options"')}
        <datalist id="category-options">
          ${getCategories().map((c) => `<option value="${escapeHtml(c)}">`).join('')}
        </datalist>
      </div>
      <div class="grid grid-cols-2 gap-4">
        ${field('price', 'Price ($)', 'number', v.price, 'step="0.01" min="0"')}
        ${isEdit
          ? `<div>${field('stock', 'Stock', 'number', v.stock, 'disabled')}
             <p class="mt-1 text-xs text-slate-500">Change stock on the Inventory page.</p></div>`
          : field('stock', 'Initial stock', 'number', v.stock, 'step="1" min="0"')}
      </div>
      ${field('lowStockThreshold', 'Low-stock threshold', 'number', v.lowStockThreshold, 'step="1" min="0"')}
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" data-close class="rounded-lg border px-4 py-2 text-sm hover:bg-slate-50">Cancel</button>
        <button type="submit" class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
          ${isEdit ? 'Save changes' : 'Add product'}
        </button>
      </div>
    </form>`);

  const form = root.querySelector('#product-form');
  form.querySelector('#f-name').focus();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const result = isEdit ? updateProduct(product.id, data) : addProduct(data);
    if (!result.ok) return showErrors(form, result.errors);
    closeModal();
    toast(isEdit ? 'Product updated.' : 'Product added.');
    refreshList();
  });
  form.querySelector('[data-close]').addEventListener('click', closeModal);
  root.querySelector('[data-backdrop]').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
}

function showErrors(form, errors) {
  form.querySelectorAll('[data-error]').forEach((p) => { p.textContent = ''; p.classList.add('hidden'); });
  Object.entries(errors).forEach(([key, message]) => {
    const p = form.querySelector(`[data-error="${key}"]`);
    if (p) { p.textContent = message; p.classList.remove('hidden'); }
    else toast(message, 'error');
  });
}
