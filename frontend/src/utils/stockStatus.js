export const STOCK_STATUSES = ['In Stock', 'Limited Stock', 'Low Stock', 'Out of Stock'];

export function getStockStatus(quantity, minimumStock, limitedStockThreshold) {
  const available = Number(quantity);
  const minimum = Number.isFinite(Number(minimumStock)) ? Number(minimumStock) : 5;
  const threshold = Math.max(
    Number.isFinite(Number(limitedStockThreshold)) ? Number(limitedStockThreshold) : minimum,
    minimum
  );
  if (available === 0) return 'Out of Stock';
  if (available <= minimum) return 'Low Stock';
  if (available <= threshold) return 'Limited Stock';
  return 'In Stock';
}

export function getStockStatusClass(status) {
  if (status === 'Out of Stock') return 'bg-red-100 text-red-700';
  if (status === 'Low Stock') return 'bg-amber-100 text-amber-800';
  if (status === 'Limited Stock') return 'bg-indigo-50 text-indigo-700';
  return 'bg-emerald-100 text-emerald-700';
}
