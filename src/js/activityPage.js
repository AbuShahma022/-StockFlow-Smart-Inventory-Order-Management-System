import { getActivities, ACTIVITY_TYPES as T } from '../logger.js';
import { escapeHtml, formatDateTime } from './ui.js';

const PAGE_SIZE = 25;
const state = { type: 'all', search: '', shown: PAGE_SIZE };
let container = null;

const TYPE_META = {
  [T.PRODUCT_CREATED]:       ['Product created',   'bg-green-100 text-green-700',   '➕'],
  [T.PRODUCT_UPDATED]:       ['Product updated',   'bg-blue-100 text-blue-700',     '✏️'],
  [T.PRODUCT_DELETED]:       ['Product deleted',   'bg-red-100 text-red-700',       '🗑️'],
  [T.STOCK_ADJUSTED]:        ['Stock adjusted',    'bg-amber-100 text-amber-700',   '📦'],
  [T.THRESHOLD_UPDATED]:     ['Threshold updated', 'bg-slate-100 text-slate-700',   '⚙️'],
  [T.ORDER_CREATED]:         ['Order created',     'bg-indigo-100 text-indigo-700', '🧾'],
  [T.ORDER_STATUS_CHANGED]:  ['Status changed',    'bg-purple-100 text-purple-700', '🔄'],
  [T.ORDER_CANCELLED]:       ['Order cancelled',   'bg-red-100 text-red-700',       '✖️'],
};

const INPUT = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

export function renderActivityPage(el) {
  container = el;
  Object.assign(state, { type: 'all', search: '', shown: PAGE_SIZE });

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
    <div class="mb-6">
      <h1 class="text-2xl font-bold">Activity log</h1>
      <p class="text-sm text-slate-500">A record of important actions in the system</p>
    </div>
    <div class="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <input id="a-search" type="search" placeholder="Search activity…" class="${INPUT}" />
      <select id="a-type" class="${INPUT}">
        <option value="all">All activity</option>
        ${Object.entries(TYPE_META).map(([k, [label]]) => `<option value="${k}">${label}</option>`).join('')}
      </select>
    </div>
    <div id="activity-list"></div>`;

  container.oninput = (e) => {
    if (e.target.id === 'a-search') state.search = e.target.value;
    else if (e.target.id === 'a-type') state.type = e.target.value;
    else return;
    state.shown = PAGE_SIZE;
    refreshList();
  };
  container.onclick = (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'more') { state.shown += PAGE_SIZE; refreshList(); }
    if (btn.dataset.action === 'clear') {
      Object.assign(state, { type: 'all', search: '', shown: PAGE_SIZE });
      container.querySelector('#a-search').value = '';
      container.querySelector('#a-type').value = 'all';
      refreshList();
    }
  };
}

function emptyState(title, text, actionHtml = '') {
  return `
    <div class="rounded-xl border border-dashed bg-white px-6 py-16 text-center">
      <div class="text-4xl">📜</div>
      <h2 class="mt-2 text-lg font-semibold">${title}</h2>
      <p class="text-sm text-slate-500">${text}</p>
      ${actionHtml}
    </div>`;
}

function refreshList() {
  const list = container.querySelector('#activity-list');
  const q = state.search.trim().toLowerCase();

  if (getActivities().length === 0) {
    list.innerHTML = emptyState('No activity yet', 'Actions like adding products or creating orders will appear here.');
    return;
  }

  const all = getActivities({ type: state.type })
    .filter((a) => !q || a.description.toLowerCase().includes(q));

  if (all.length === 0) {
    list.innerHTML = emptyState('No matching activity', 'Try a different search or type.',
      `<button data-action="clear" class="mt-4 rounded-lg border px-4 py-2 text-sm hover:bg-slate-50">Clear filters</button>`);
    return;
  }

  const visible = all.slice(0, state.shown);
  list.innerHTML = `
    <ul class="divide-y rounded-xl border bg-white">
      ${visible.map((a) => {
        const [label, cls, icon] = TYPE_META[a.type] || [a.type, 'bg-slate-100 text-slate-700', '•'];
        return `
        <li class="flex items-start gap-3 px-4 py-3">
          <span class="mt-0.5 text-lg" aria-hidden="true">${icon}</span>
          <div class="min-w-0 flex-1">
            <p class="text-sm">${escapeHtml(a.description)}</p>
            <div class="mt-1 flex flex-wrap items-center gap-2">
              <span class="rounded-full px-2 py-0.5 text-xs ${cls}">${label}</span>
              <span class="text-xs text-slate-500">${formatDateTime(a.timestamp)}</span>
            </div>
          </div>
        </li>`;
      }).join('')}
    </ul>
    <div class="mt-3 flex items-center justify-between text-xs text-slate-500">
      <span>Showing ${visible.length} of ${all.length}</span>
      ${all.length > visible.length
        ? `<button data-action="more" class="rounded-lg border bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">Load more</button>`
        : ''}
    </div>`;
}