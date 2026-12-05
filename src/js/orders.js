import { load, save, generateId, nowISO ,StorageError } from '../storage.js';
import { getProductById } from '../products.js';
import { applyStockChange, ADJUSTMENT_TYPES } from './inventory.js';
import { logActivity, ACTIVITY_TYPES } from '../logger.js';

function rollbackStock(lines, orderId, orderNumber) {
  lines.forEach((l) => {
    try {
      applyStockChange(l.productId, l.quantity, {
        type: ADJUSTMENT_TYPES.CANCEL,
        reason: `Rollback of failed order ${orderNumber}`,
        orderId,
      });
    } catch { /* best effort */ }
  });
}

export const ORDER_STATUSES = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

// Allowed next statuses for each current status
const TRANSITIONS = {
  pending: ['processing', 'completed', 'cancelled'],
  processing: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export const getAllowedTransitions = (status) => TRANSITIONS[status] || [];

const roundMoney = (n) => Math.round(n * 100) / 100;

// ---------- Reads ----------
export function getOrders() {
  return load('orders'); // stored newest first
}

export function getOrderById(id) {
  return getOrders().find((o) => o.id === id) || null;
}

export function queryOrders({ search = '', status = 'all' } = {}) {
  const q = search.trim().toLowerCase();
  let list = getOrders();
  if (q) {
    list = list.filter((o) =>
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      (o.customerEmail || '').toLowerCase().includes(q)
    );
  }
  if (status !== 'all') list = list.filter((o) => o.status === status);
  return list;
}

// ---------- Create (rules 1 and 2) ----------
export function createOrder({ customerName, customerEmail, items }) {
  const errors = {};
  const name = String(customerName ?? '').trim();
  const email = String(customerEmail ?? '').trim();

  if (!name) errors.customerName = 'Customer name is required.';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.customerEmail = 'Enter a valid email address.';
  }

  // Validate lines and merge duplicates of the same product
  const wanted = new Map();
  let itemError = '';
  if (!Array.isArray(items) || items.length === 0) {
    itemError = 'Add at least one item.';
  } else {
    for (const line of items) {
      const qty = Number(line.quantity);
      if (!line.productId) { itemError = 'Select a product for every line.'; break; }
      if (line.quantity === '' || !Number.isInteger(qty) || qty <= 0) {
        itemError = 'Quantities must be whole numbers greater than 0.';
        break;
      }
      wanted.set(line.productId, (wanted.get(line.productId) || 0) + qty);
    }
  }

  // Rule 2: check stock for EVERY line before changing anything (all-or-nothing)
  const lines = [];
  if (!itemError) {
    const problems = [];
    for (const [productId, quantity] of wanted) {
      const p = getProductById(productId);
      if (!p) { problems.push('A selected product no longer exists.'); continue; }
      if (p.stock < quantity) {
        problems.push(`Not enough stock for "${p.name}": requested ${quantity}, only ${p.stock} available.`);
      }
      // Snapshot name, SKU and price so later product edits never change old orders
      lines.push({ productId, name: p.name, sku: p.sku, price: p.price, quantity });
    }
    if (problems.length) itemError = problems.join(' ');
  }
  if (itemError) errors.items = itemError;
  if (Object.keys(errors).length) return { ok: false, errors };

  // Rule 1: reduce stock
  const id = generateId('ord');
  const orders = getOrders();
  const orderNumber = `ORD-${1000 + orders.length + 1}`;
  const applied = [];

  for (const line of lines) {
    const result = applyStockChange(line.productId, -line.quantity, {
      type: ADJUSTMENT_TYPES.ORDER,
      reason: `Order ${orderNumber}`,
      orderId: id,
    });
    if (!result.ok) {
      rollbackStock(applied, id, orderNumber);
      return { ok: false, errors: { items: result.error } };
    }
    applied.push(line);
  }

  const t = nowISO();
  const order = {
    id,
    orderNumber,
    customerName: name,
    customerEmail: email,
    items: lines,
    total: roundMoney(lines.reduce((sum, l) => sum + l.price * l.quantity, 0)),
    status: ORDER_STATUSES.PENDING,
    stockRestored: false,
    statusHistory: [{ status: ORDER_STATUSES.PENDING, timestamp: t }],
    createdAt: t,
    updatedAt: t,
  };

  try {
    orders.unshift(order);
    save('orders', orders);
  } catch (err) {
    if (!(err instanceof StorageError)) throw err;
    rollbackStock(applied, id, orderNumber);   // if order save fails, restore stock to avoid losing items
    return { ok: false, errors: { items: err.message } };
  }

  const units = lines.reduce((s, l) => s + l.quantity, 0);
  logActivity(
    ACTIVITY_TYPES.ORDER_CREATED,
    `Created order ${orderNumber} for ${name}: ${units} unit${units === 1 ? '' : 's'}, total $${order.total.toFixed(2)}`
  );
  return { ok: true, order };
}

// ---------- Status change (rule 5) ----------
export function updateOrderStatus(orderId, newStatus) {
  if (newStatus === ORDER_STATUSES.CANCELLED) return cancelOrder(orderId);

  const orders = getOrders();
  const index = orders.findIndex((o) => o.id === orderId);
  if (index === -1) return { ok: false, error: 'Order not found.' };
  const order = orders[index];

  if (!Object.values(ORDER_STATUSES).includes(newStatus)) return { ok: false, error: 'Invalid status.' };
  if (order.status === newStatus) return { ok: false, error: `Order is already ${newStatus}.` };

  // Rule 5
  if (order.status === ORDER_STATUSES.COMPLETED && newStatus === ORDER_STATUSES.PENDING) {
    return { ok: false, error: 'A completed order cannot be moved back to Pending.' };
  }
  if (!getAllowedTransitions(order.status).includes(newStatus)) {
    return { ok: false, error: `An order cannot change from ${order.status} to ${newStatus}.` };
  }

  const t = nowISO();
  const updated = {
    ...order,
    status: newStatus,
    statusHistory: [...order.statusHistory, { status: newStatus, timestamp: t }],
    updatedAt: t,
  };
  orders[index] = updated;
  save('orders', orders);

  logActivity(
    ACTIVITY_TYPES.ORDER_STATUS_CHANGED,
    `Order ${order.orderNumber} status changed from ${order.status} to ${newStatus}`
  );
  return { ok: true, order: updated };
}

// ---------- Cancel (rules 3 and 4) ----------
export function cancelOrder(orderId) {
  const orders = getOrders();
  const index = orders.findIndex((o) => o.id === orderId);
  if (index === -1) return { ok: false, error: 'Order not found.' };
  const order = orders[index];

  // Rule 4: a second cancel must never restore stock again
  if (order.status === ORDER_STATUSES.CANCELLED || order.stockRestored) {
    return { ok: false, error: `Order ${order.orderNumber} is already cancelled.` };
  }
  if (!getAllowedTransitions(order.status).includes(ORDER_STATUSES.CANCELLED)) {
    return { ok: false, error: `A ${order.status} order cannot be cancelled.` };
  }

  // Mark the order cancelled and SAVE IT FIRST, then restore stock.
  // If anything goes wrong afterwards, the flag already blocks a second restore.
  const t = nowISO();
  const cancelled = {
    ...order,
    status: ORDER_STATUSES.CANCELLED,
    stockRestored: true,
    statusHistory: [...order.statusHistory, { status: ORDER_STATUSES.CANCELLED, timestamp: t }],
    updatedAt: t,
  };
  orders[index] = cancelled;
  save('orders', orders);

  // Rule 3: restore stock (skip products that have since been deleted)
  const skipped = [];
  for (const item of order.items) {
    const result = applyStockChange(item.productId, item.quantity, {
      type: ADJUSTMENT_TYPES.CANCEL,
      reason: `Order ${order.orderNumber} cancelled`,
      orderId: order.id,
    });
    if (!result.ok) skipped.push(item.name);
  }

  logActivity(
    ACTIVITY_TYPES.ORDER_CANCELLED,
    `Cancelled order ${order.orderNumber} for ${order.customerName}; stock restored` +
    (skipped.length ? ` (skipped deleted products: ${skipped.join(', ')})` : '')
  );
  return { ok: true, order: cancelled, skipped };
}