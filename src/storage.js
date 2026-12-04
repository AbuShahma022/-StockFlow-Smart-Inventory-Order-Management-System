const KEYS = {
  products: 'ioms_products',
  orders: 'ioms_orders',
  adjustments: 'ioms_adjustments',
  activities: 'ioms_activities',
};
const SEEDED_FLAG = 'ioms_seeded';

export function load(name) {
  try {
    const raw = localStorage.getItem(KEYS[name]);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.error(`Failed to load "${name}"`, err);
    return [];
  }
}

export function save(name, data) {
  try {
    localStorage.setItem(KEYS[name], JSON.stringify(data));
    return true;
  } catch (err) {
    console.error(`Failed to save "${name}"`, err);
    return false;
  }
}

export function generateId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function nowISO() {
  return new Date().toISOString();
}

export function seedIfEmpty() {
  // The flag stops products from reappearing after a user deletes them all
  if (localStorage.getItem(SEEDED_FLAG)) return;

  const t = nowISO();
  const p = (name, sku, category, price, stock, lowStockThreshold) => ({
    id: generateId('prod'), name, sku, category, price, stock, lowStockThreshold,
    createdAt: t, updatedAt: t,
  });

  save('products', [
    p('Wireless Mouse', 'ELEC-001', 'Electronics', 25.99, 40, 10),
    p('Mechanical Keyboard', 'ELEC-002', 'Electronics', 79.5, 8, 10),   // low stock
    p('USB-C Cable', 'ELEC-003', 'Electronics', 9.99, 0, 15),           // out of stock
    p('Running Shoes', 'FASH-001', 'Fashion', 59, 25, 5),
    p('Cotton T-Shirt', 'FASH-002', 'Fashion', 14.99, 4, 8),            // low stock
    p('Ceramic Mug', 'HOME-001', 'Home', 7.5, 60, 12),
    p('Desk Lamp', 'HOME-002', 'Home', 32, 15, 5),
    p('Notebook Pack', 'STAT-001', 'Stationery', 5.25, 100, 20),
  ]);

  localStorage.setItem(SEEDED_FLAG, '1');
}

// Dev helper: wipes everything and re-seeds
export function resetAll() {
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  localStorage.removeItem(SEEDED_FLAG);
  seedIfEmpty();
}