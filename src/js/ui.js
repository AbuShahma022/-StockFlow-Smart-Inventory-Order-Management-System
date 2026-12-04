export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

export const formatCurrency = (n) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);

export const formatDateTime = (iso) =>
  new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export function toast(message, type = 'success') {
  const colors = { success: 'bg-green-600', error: 'bg-red-600', info: 'bg-slate-800' };
  const el = document.createElement('div');
  el.setAttribute('role', 'status');
  el.className = `${colors[type] || colors.info} translate-y-2 rounded-lg px-4 py-3 text-sm text-white opacity-0 shadow-lg transition-all duration-300`;
  el.textContent = message;
  document.getElementById('toast-container').appendChild(el);
  requestAnimationFrame(() => el.classList.remove('opacity-0', 'translate-y-2'));
  setTimeout(() => {
    el.classList.add('opacity-0');
    setTimeout(() => el.remove(), 300);
  }, 3500);
}

export function openModal(innerHtml, widthClass = 'max-w-lg') {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div data-backdrop class="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" class="max-h-[90vh] w-full ${widthClass} overflow-y-auto rounded-xl bg-white shadow-xl">
        ${innerHtml}
      </div>
    </div>`;
  return root;
}

export function closeModal() {
  document.getElementById('modal-root').innerHTML = '';
}

// Resolves true/false. Use before any destructive action.
export function confirmDialog({ title, message, confirmText = 'Confirm', danger = true }) {
  return new Promise((resolve) => {
    const btn = danger ? 'bg-red-600 hover:bg-red-700' : 'bg-indigo-600 hover:bg-indigo-700';
    const root = openModal(`
      <div class="p-6">
        <h2 class="text-lg font-semibold">${escapeHtml(title)}</h2>
        <p class="mt-2 text-sm text-slate-600">${escapeHtml(message)}</p>
        <div class="mt-6 flex justify-end gap-2">
          <button data-no class="rounded-lg border px-4 py-2 text-sm hover:bg-slate-50">Cancel</button>
          <button data-yes class="rounded-lg px-4 py-2 text-sm font-medium text-white ${btn}">${escapeHtml(confirmText)}</button>
        </div>
      </div>`);

    const onKey = (e) => { if (e.key === 'Escape') finish(false); };
    const finish = (value) => {
      document.removeEventListener('keydown', onKey);
      closeModal();
      resolve(value);
    };
    document.addEventListener('keydown', onKey);
    root.querySelector('[data-yes]').addEventListener('click', () => finish(true));
    root.querySelector('[data-no]').addEventListener('click', () => finish(false));
    root.querySelector('[data-backdrop]').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) finish(false);
    });
  });
}

export function field(name, label, type, value, extra = '') {
  return `
    <div>
      <label for="f-${name}" class="mb-1 block text-sm font-medium">${label}</label>
      <input id="f-${name}" name="${name}" type="${type}" value="${escapeHtml(value)}" ${extra}
        class="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:text-slate-500" />
      <p class="mt-1 hidden text-xs text-red-600" data-error="${name}"></p>
    </div>`;
}

export function showErrors(form, errors) {
  form.querySelectorAll('[data-error]').forEach((p) => { p.textContent = ''; p.classList.add('hidden'); });
  Object.entries(errors).forEach(([key, message]) => {
    const p = form.querySelector(`[data-error="${key}"]`);
    if (p) { p.textContent = message; p.classList.remove('hidden'); }
    else toast(message, 'error');
  });
}