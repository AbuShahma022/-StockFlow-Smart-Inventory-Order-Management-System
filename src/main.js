import './style.css'
import heroImg from './assets/hero.png'
import javascriptLogo from './assets/javascript.svg'
import viteLogo from './assets/vite.svg'
import { setupCounter } from './counter.js'
import { load, seedIfEmpty, resetAll } from './storage.js';
import { logActivity, getActivities, ACTIVITY_TYPES } from './logger.js';
import * as products from './products.js'
import { closeModal , confirmDialog, toast } from './js/ui.js';
import { renderProductsPage } from './js/productsPage.js';
import { renderInventoryPage } from './js/inventoryPage.js';
import { renderOrdersPage } from './js/ordersPage.js';
import { renderDashboardPage } from './js/dashboard.js';
import { renderActivityPage } from './js/activityPage.js';


seedIfEmpty();
console.log('Products:', load('products'));
window.products = products;

window.resetAll = resetAll;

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

const sidebar = document.getElementById('sidebar');
const overlay = document.getElementById('sidebar-overlay');
const setSidebar = (open) => {
  sidebar.classList.toggle('-translate-x-full', !open);
  overlay.classList.toggle('hidden', !open);
};
document.getElementById('menu-btn').addEventListener('click', () => setSidebar(true));
overlay.addEventListener('click', () => setSidebar(false));

function router() {
  const route = location.hash.replace('#/', '') || 'dashboard';
  const name = routes[route] ? route : 'dashboard';

  closeModal();
  setSidebar(false);
  document.querySelectorAll('#nav a').forEach((a) => {
    a.classList.toggle('bg-slate-800', a.dataset.route === name);
    a.classList.toggle('font-semibold', a.dataset.route === name);
  });
  routes[name](document.getElementById('view'));
}

window.addEventListener('hashchange', router);

document.getElementById('reset-btn').addEventListener('click', async () => {
  const ok = await confirmDialog({
    title: 'Reset all data?',
    message: 'This deletes all products, orders, stock history and activity logs, then restores the sample data. This cannot be undone.',
    confirmText: 'Reset everything',
  });
  if (!ok) return;

  resetAll();
  router();                       // re-render the current page with fresh data
  toast('Demo data has been reset.');
});


router();

window.resetAll = resetAll; 