import { load, save, generateId, nowISO } from './storage.js';

const MAX_ENTRIES = 500; // keeps LocalStorage from growing forever

export const ACTIVITY_TYPES = {
  PRODUCT_CREATED: 'product_created',
  PRODUCT_UPDATED: 'product_updated',
  PRODUCT_DELETED: 'product_deleted',
  STOCK_ADJUSTED: 'stock_adjusted',
  THRESHOLD_UPDATED: 'threshold_updated',
  ORDER_CREATED: 'order_created',
  ORDER_STATUS_CHANGED: 'order_status_changed',
  ORDER_CANCELLED: 'order_cancelled',
};

export function logActivity(type, description) {
  try {
    const activities = load('activities');
    activities.unshift({ id: generateId('act'), type, description, timestamp: nowISO() });
    save('activities', activities.slice(0, MAX_ENTRIES));
  } catch (err) {
    console.warn('Activity could not be logged:', err);
  }
}

export function getActivities({ type = 'all', limit = null } = {}) {
  let list = load('activities');
  if (type !== 'all') list = list.filter((a) => a.type === type);
  return limit ? list.slice(0, limit) : list;
}