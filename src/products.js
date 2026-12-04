import { load, save, generateId, nowISO } from './storage.js';
import { logActivity, ACTIVITY_TYPES } from './logger.js';

// ---------- Reads ----------
export function getProducts() {
  return load('products');
}

export function getProductById(id) {
  return getProducts().find((p) => p.id === id) || null;
}

export function getCategories() {
  return [...new Set(getProducts().map((p) => p.category))].sort();
}

// ---------- Validation ----------
function validateProduct(data, { ignoreId = null } = {}) {
  const errors = {};
  const name = String(data.name ?? '').trim();
  const sku = String(data.sku ?? '').trim();
  const category = String(data.category ?? '').trim();
  const price = Number(data.price);
  const stock = Number(data.stock);
  const threshold = Number(data.lowStockThreshold);

  if (!name) errors.name = 'Name is required.';

  if (!sku) {
    errors.sku = 'SKU is required.';
  } else {
    const duplicate = getProducts().some(
      (p) => p.sku.toLowerCase() === sku.toLowerCase() && p.id !== ignoreId
    );
    if (duplicate) errors.sku = 'This SKU already exists.';
  }

  if (!category) errors.category = 'Category is required.';

  if (data.price === '' || Number.isNaN(price) || price <= 0) {
    errors.price = 'Price must be greater than 0.';
  }

  // Stock is only validated on create (edits never change stock, see below)
  if (ignoreId === null) {
    if (data.stock === '' || !Number.isInteger(stock) || stock < 0) {
      errors.stock = 'Stock must be a whole number, 0 or more.';
    }
  }

  if (data.lowStockThreshold === '' || !Number.isInteger(threshold) || threshold < 0) {
    errors.lowStockThreshold = 'Threshold must be a whole number, 0 or more.';
  }

  return {
    errors,
    clean: { name, sku, category, price, stock, lowStockThreshold: threshold },
  };
}

// ---------- Writes ----------
export function addProduct(data) {
  const { errors, clean } = validateProduct(data);
  if (Object.keys(errors).length) return { ok: false, errors };

  const t = nowISO();
  const product = { id: generateId('prod'), ...clean, createdAt: t, updatedAt: t };

  const products = getProducts();
  products.push(product);
  save('products', products);

  logActivity(
    ACTIVITY_TYPES.PRODUCT_CREATED,
    `Created product "${product.name}" (SKU: ${product.sku}) with ${product.stock} units in stock`
  );
  return { ok: true, product };
}

export function updateProduct(id, data) {
  const products = getProducts();
  const index = products.findIndex((p) => p.id === id);
  if (index === -1) return { ok: false, errors: { general: 'Product not found.' } };

  const { errors, clean } = validateProduct(data, { ignoreId: id });
  if (Object.keys(errors).length) return { ok: false, errors };

  const old = products[index];
  // Stock is deliberately NOT updated here: only inventory adjustments change stock,
  // so every stock change has a history record.
  const updated = {
    ...old,
    name: clean.name,
    sku: clean.sku,
    category: clean.category,
    price: clean.price,
    lowStockThreshold: clean.lowStockThreshold,
    updatedAt: nowISO(),
  };
  products[index] = updated;
  save('products', products);

  logActivity(ACTIVITY_TYPES.PRODUCT_UPDATED, `Updated product "${updated.name}" (SKU: ${updated.sku})`);
  return { ok: true, product: updated };
}

export function deleteProduct(id) {
  const products = getProducts();
  const product = products.find((p) => p.id === id);
  if (!product) return { ok: false, errors: { general: 'Product not found.' } };

  save('products', products.filter((p) => p.id !== id));
  logActivity(ACTIVITY_TYPES.PRODUCT_DELETED, `Deleted product "${product.name}" (SKU: ${product.sku})`);
  return { ok: true };
}

// ---------- Search / filter / sort ----------
export function queryProducts({ search = '', category = 'all', sortBy = 'name', sortDir = 'asc' } = {}) {
  const q = search.trim().toLowerCase();
  let list = getProducts();

  if (q) {
    list = list.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
  }
  if (category !== 'all') {
    list = list.filter((p) => p.category === category);
  }

  const dir = sortDir === 'desc' ? -1 : 1;
  list.sort((a, b) => {
    if (sortBy === 'price' || sortBy === 'stock') return (a[sortBy] - b[sortBy]) * dir;
    return a.name.localeCompare(b.name) * dir;
  });

  return list;
}

// ---------- Stock status (used by inventory + dashboard later) ----------
export function getStockStatus(product) {
  if (product.stock === 0) return 'out';
  if (product.stock <= product.lowStockThreshold) return 'low';
  return 'ok';
}