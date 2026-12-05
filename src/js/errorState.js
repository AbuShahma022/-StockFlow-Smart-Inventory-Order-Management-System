import { checkStorageHealth, getRawBackup, resetAll } from '../storage.js';
import { escapeHtml, toast, confirmDialog } from './ui.js';

const LABELS = {
  products: 'Products',
  orders: 'Orders',
  adjustments: 'Stock history',
  activities: 'Activity log',
};

export function hideStorageProblem() {
  document.getElementById('storage-error')?.remove();
}

function downloadBackup() {
  const blob = new Blob([JSON.stringify(getRawBackup(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `inventory-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// onRecovered() is called once storage is healthy again
export function showStorageProblem(health, onRecovered) {
  hideStorageProblem();

  const unavailable = health.unavailable;
  const list = health.problems
    .map((p) => `<li><strong>${LABELS[p.name] || escapeHtml(p.name)}</strong>: ${escapeHtml(p.reason)}</li>`)
    .join('');

  const el = document.createElement('div');
  el.id = 'storage-error';
  el.setAttribute('role', 'alert');
  // z-[35]: above the sidebar (z-30) but below modals (z-40) and toasts (z-50)
  el.className = 'fixed inset-0 z-[35] flex items-center justify-center overflow-y-auto bg-slate-100 p-4';

  el.innerHTML = `
    <div class="w-full max-w-lg rounded-xl border bg-white p-6 shadow-lg">
      <div class="text-4xl">${unavailable ? '🔒' : '⚠️'}</div>
      <h1 class="mt-2 text-xl font-bold">
        ${unavailable ? 'Browser storage is unavailable' : 'Some saved data is damaged'}
      </h1>
      ${unavailable ? `
        <p class="mt-2 text-sm text-slate-600">
          This app saves everything in your browser's LocalStorage, but it is blocked or disabled.
          This usually happens in private browsing or when site data is blocked in browser settings.
          Allow site data for this page, then try again.
        </p>` : `
        <p class="mt-2 text-sm text-slate-600">
          To avoid overwriting anything, the app has stopped. You can download a backup of the raw data first,
          then reset to restore the sample data.
        </p>
        <ul class="mt-3 list-disc space-y-1 rounded-lg bg-red-50 p-3 pl-7 text-sm text-red-800">${list}</ul>`}
      <div class="mt-6 flex flex-wrap gap-2">
        <button data-act="retry" class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">Try again</button>
        ${unavailable ? '' : `
          <button data-act="backup" class="rounded-lg border px-4 py-2 text-sm hover:bg-slate-50">Download backup</button>
          <button data-act="reset" class="ml-auto rounded-lg border border-red-300 px-4 py-2 text-sm text-red-600 hover:bg-red-50">Reset all data</button>`}
      </div>
    </div>`;

  el.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;

    if (act === 'retry') {
      const next = checkStorageHealth();
      if (next.ok) {
        hideStorageProblem();
        toast('Storage is working again.');
        onRecovered();
      } else {
        toast('The problem is still there.', 'error');
        showStorageProblem(next, onRecovered);
      }
    }

    if (act === 'backup') downloadBackup();

    if (act === 'reset') {
      const ok = await confirmDialog({
        title: 'Reset all data?',
        message: 'All products, orders, stock history and activity will be deleted and the sample data restored. Download a backup first if you might need it.',
        confirmText: 'Reset everything',
      });
      if (!ok) return;
      try {
        resetAll();
        hideStorageProblem();
        toast('Data has been reset.');
        onRecovered();
      } catch {
        toast('Could not reset data.', 'error');
      }
    }
  });

  document.body.appendChild(el);
}