import './style.css'
import heroImg from './assets/hero.png'
import javascriptLogo from './assets/javascript.svg'
import viteLogo from './assets/vite.svg'
import { load, seedIfEmpty, resetAll,checkStorageHealth, StorageError } from './storage.js';
import { showStorageProblem } from './js/errorState.js';
import { closeModal , confirmDialog, toast } from './js/ui.js';
import { renderProductsPage } from './js/productsPage.js';
import { renderInventoryPage } from './js/inventoryPage.js';
import { renderOrdersPage } from './js/ordersPage.js';
import { renderDashboardPage } from './js/dashboard.js';
import { renderActivityPage } from './js/activityPage.js';



function placeholder(title) {
  return (el) => {
    el.innerHTML = `<h1 class="text-2xl font-bold">${title}</h1>
      <p class="mt-2 text-slate-500">Coming soon.</p>`;
  };
}
const routes = {
  dashboard: renderDashboardPage,
  products: renderProductsPage,
  inventory: renderInventoryPage,
  orders: renderOrdersPage,
  activity: renderActivityPage,
};

let blocked = false; // true while the storage error screen is showing



// ---------- Mobile sidebar ----------
const sidebar = document.getElementById('sidebar');
const overlay = document.getElementById('sidebar-overlay');
const setSidebar = (open) => {
  sidebar.classList.toggle('-translate-x-full', !open);
  overlay.classList.toggle('hidden', !open);
};
document.getElementById('menu-btn').addEventListener('click', () => setSidebar(true));
overlay.addEventListener('click', () => setSidebar(false));

// ---------- Errors ----------
function handleRuntimeError(err) {
  if (!err) return;

  if (err instanceof StorageError) {
    if (err.code === 'corrupt' || err.code === 'unavailable') {
      const health = checkStorageHealth();
      if (!health.ok) {
        if (!blocked) { blocked = true; showStorageProblem(health, boot); }
      } else {
        toast(err.message, 'error');
      }
      return;
    }
    toast(err.message, 'error'); // quota / write failures
    return;
  }

  console.error(err);
  toast('Something went wrong. Please try again.', 'error');
}

window.addEventListener('error', (e) => handleRuntimeError(e.error));
window.addEventListener('unhandledrejection', (e) => handleRuntimeError(e.reason));


// ---------- Router ----------
function router() {
  const route = location.hash.replace('#/', '') || 'dashboard';
  const name = routes[route] ? route : 'dashboard';

  closeModal();
  setSidebar(false);

  // Highlights the active link in BOTH the desktop navbar and the mobile sidebar
  document.querySelectorAll('[data-route]').forEach((a) => {
    const active = a.dataset.route === name;
    a.classList.toggle('bg-slate-800', active);
    a.classList.toggle('text-white', active);
    a.classList.toggle('font-semibold', active);
    a.classList.toggle('text-slate-300', !active);
  });

  try {
    routes[name](document.getElementById('view'));
  } catch (err) {
    handleRuntimeError(err);
  }
}

window.addEventListener('hashchange', () => { if (!blocked) router(); });

// ---------- Reset demo data (desktop navbar button + mobile sidebar button) ----------
async function handleReset() {
  const ok = await confirmDialog({
    title: 'Reset all data?',
    message: 'This deletes all products, orders, stock history and activity logs, then restores the sample data. This cannot be undone.',
    confirmText: 'Reset everything',
  });
  if (!ok) return;

  try {
    resetAll();
    router();
    toast('Demo data has been reset.');
  } catch (err) {
    handleRuntimeError(err);
  }
}

document.querySelectorAll('[data-reset]').forEach((btn) =>
  btn.addEventListener('click', () => { setSidebar(false); handleReset(); })
);

// ---------- Start ----------
function boot() {
  const health = checkStorageHealth();
  if (!health.ok) {
    blocked = true;
    showStorageProblem(health, boot);
    return;
  }
  blocked = false;
  seedIfEmpty();
  router();
}

boot();