import { load, save, generateId, nowISO, StorageError  } from '../storage.js';
import { getProducts, getProductById, getStockStatus } from '../products.js';
import { logActivity, ACTIVITY_TYPES } from '../logger.js';

const MAX_HISTORY = 1000;

export const ADJUSTMENT_TYPES = {
  INCREASE: 'increase',   // manual
  DECREASE: 'decrease',   // manual
  ORDER: 'order',         // order created (used in Step 6)
  CANCEL: 'cancel',       // order cancelled (used in Step 6)
};

// ---------- Reads ----------
export function getAdjustments({ productId = 'all', type = 'all' } = {}) {
  let list = load('adjustments'); // stored newest first
  if (productId !== 'all') list = list.filter((a) => a.productId === productId);
  if (type !== 'all') list = list.filter((a) => a.type === type);
  return list;
}

export function getStockSummary() {
  const summary = { total: 0, ok: 0, low: 0, out: 0 };
  getProducts().forEach((p) => {
    summary.total += 1;
    summary[getStockStatus(p)] += 1;
  });
  return summary;
}

// ---------- The ONLY function that changes stock ----------
// delta: positive to add stock, negative to remove it.
export function applyStockChange(productId, delta, { type, reason = '', orderId = null }) {
  if (!Number.isInteger(delta) || delta === 0) {
    return { ok: false, error: 'Stock change must be a non-zero whole number.' };
  }

  const products = getProducts();
  const index = products.findIndex((p) => p.id === productId);
  if (index === -1) return { ok: false, error: 'Product not found.' };

 const product = products[index];
  const newStock = product.stock + delta;

  if (newStock < 0) {
    return { ok: false, error: `Not enough stock for "${product.name}". Available: ${product.stock}.` };
  }

  const original = [...products];
  products[index] = { ...product, stock: newStock, updatedAt: nowISO() };

  try {
    save('products', products);

    const adjustments = load('adjustments');
    adjustments.unshift({
      id: generateId('adj'),
      productId,
      productName: product.name,
      sku: product.sku,
      type,
      quantity: Math.abs(delta),
      previousStock: product.stock,
      newStock,
      reason,
      orderId,
      timestamp: nowISO(),
    });
    save('adjustments', adjustments.slice(0, MAX_HISTORY));
  } catch (err) {
    if (!(err instanceof StorageError)) throw err;
    save('products', original); 
    return { ok: false, error: err.message };
  }

  return { ok: true, product: products[index], previousStock: product.stock };
}

// ---------- Manual adjustment (from the Inventory page) ----------
export function adjustStock(productId, { type, quantity, reason }) {
  const errors = {};
  const qty = Number(quantity);
  const product = getProductById(productId);
  const isIncrease = type === ADJUSTMENT_TYPES.INCREASE;

  if (!product) errors.general = 'Product not found.';
  if (!isIncrease && type !== ADJUSTMENT_TYPES.DECREASE) errors.type = 'Choose increase or decrease.';
  if (quantity === '' || !Number.isInteger(qty) || qty <= 0) {
    errors.quantity = 'Quantity must be a whole number greater than 0.';
  } else if (product && !isIncrease && qty > product.stock) {
    errors.quantity = `Cannot remove ${qty}. Only ${product.stock} in stock.`;
  }
  if (Object.keys(errors).length) return { ok: false, errors };

  const cleanReason = String(reason ?? '').trim() || 'Manual adjustment';
  const result = applyStockChange(productId, isIncrease ? qty : -qty, { type, reason: cleanReason });
  if (!result.ok) return { ok: false, errors: { general: result.error } };

  logActivity(
    ACTIVITY_TYPES.STOCK_ADJUSTED,
    `${isIncrease ? 'Increased' : 'Decreased'} stock of "${product.name}" by ${qty} ` +
    `(${result.previousStock} → ${result.product.stock}). Reason: ${cleanReason}`
  );
  return { ok: true, product: result.product };
}

// ---------- Threshold ----------
export function setThreshold(productId, value) {
  const n = Number(value);
  if (value === '' || value === null || !Number.isInteger(n) || n < 0) {
    return { ok: false, errors: { lowStockThreshold: 'Threshold must be a whole number, 0 or more.' } };
  }

  const products = getProducts();
  const index = products.findIndex((p) => p.id === productId);
  if (index === -1) return { ok: false, errors: { general: 'Product not found.' } };

  const old = products[index];
  products[index] = { ...old, lowStockThreshold: n, updatedAt: nowISO() };
  save('products', products);

  logActivity(
    ACTIVITY_TYPES.THRESHOLD_UPDATED,
    `Changed low-stock threshold of "${old.name}" from ${old.lowStockThreshold} to ${n}`
  );
  return { ok: true, product: products[index] };
}