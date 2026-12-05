const KEYS = {
  products: 'ioms_products',
  orders: 'ioms_orders',
  adjustments: 'ioms_adjustments',
  activities: 'ioms_activities',
};
const SEEDED_FLAG = 'ioms_seeded';

// ---------- Errors ----------
export class StorageError extends Error {
  constructor(message, code, collection = null) {
    super(message);
    this.name = 'StorageError';
    this.code = code; // 'corrupt' | 'unavailable' | 'quota' | 'write'
    this.collection = collection;
  }
}

const isQuotaError = (err) =>
  err && (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');

// ---------- Validation (detects damaged or hand-edited data) ----------
const REQUIRED = {
  products: ['id', 'name', 'sku', 'category', 'price', 'stock', 'lowStockThreshold'],
  orders: ['id', 'orderNumber', 'customerName', 'items', 'total', 'status'],
  adjustments: ['id', 'productId', 'type', 'quantity', 'previousStock', 'newStock', 'timestamp'],
  activities: ['id', 'type', 'description', 'timestamp'],
};

function validate(name, data) {
  if (!Array.isArray(data)) return 'expected a list of records';

  for (let i = 0; i < data.length; i++) {
    const item = data[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) return `record ${i + 1} is not an object`;
    const missing = REQUIRED[name].find((f) => item[f] === undefined || item[f] === null);
    if (missing) return `record ${i + 1} is missing "${missing}"`;
  }

  if (name === 'products') {
    const bad = data.findIndex((p) =>
      typeof p.price !== 'number' ||
      !Number.isInteger(p.stock) || p.stock < 0 ||            // stock must never be negative
      !Number.isInteger(p.lowStockThreshold) || p.lowStockThreshold < 0);
    if (bad !== -1) return `product ${bad + 1} has an invalid price, stock or threshold`;
  }
  if (name === 'orders') {
    const bad = data.findIndex((o) => !Array.isArray(o.items) || typeof o.total !== 'number');
    if (bad !== -1) return `order ${bad + 1} has invalid items or total`;
  }
  return null;
}


function parseCollection(name, raw) {
  let data;
  try { data = JSON.parse(raw); } catch { return { reason: 'not valid JSON' }; }
  const reason = validate(name, data);
  return reason ? { reason } : { data };
}

// ---------- Health check (run at startup) ----------
export function isStorageAvailable() {
  try {
    const k = '__ioms_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch (err) {
    return isQuotaError(err); // a full storage is still "available"
  }
}

export function checkStorageHealth() {
  if (!isStorageAvailable()) return { ok: false, unavailable: true, problems: [] };

  const problems = [];
  for (const [name, key] of Object.entries(KEYS)) {
    const raw = localStorage.getItem(key);
    if (raw === null) continue;
    const { reason } = parseCollection(name, raw);
    if (reason) problems.push({ name, reason });
  }
  return { ok: problems.length === 0, unavailable: false, problems };
}



// ---------- Read / write ----------
export function load(name) {
  let raw;
  try {
    raw = localStorage.getItem(KEYS[name]);
  } catch {
    throw new StorageError('Browser storage is unavailable.', 'unavailable', name);
  }
  if (raw === null) return [];

  const { data, reason } = parseCollection(name, raw);
  if (reason) throw new StorageError(`Saved ${name} data is damaged: ${reason}.`, 'corrupt', name);
  return data;
}

export function save(name, data) {
  try {
    localStorage.setItem(KEYS[name], JSON.stringify(data));
    return true;
  } catch (err) {
    if (isQuotaError(err)) {
      throw new StorageError('Browser storage is full. Free some space and try again.', 'quota', name);
    }
    throw new StorageError('Could not save your changes. Browser storage may be blocked.', 'write', name);
  }
}

export function generateId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function nowISO() {
  return new Date().toISOString();
}

// ---------- Backup (raw strings, even if they are not valid JSON) ----------
export function getRawBackup() {
  const backup = { exportedAt: nowISO(), data: {} };
  for (const [name, key] of Object.entries(KEYS)) {
    const raw = localStorage.getItem(key);
    if (raw !== null) backup.data[name] = raw;
  }
  return backup;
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