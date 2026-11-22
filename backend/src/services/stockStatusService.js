const DEFAULT_LIMITED_STOCK_THRESHOLD = 20;
const configuredThreshold = Number(process.env.LIMITED_STOCK_THRESHOLD);
const limitedStockThreshold = Number.isSafeInteger(configuredThreshold) && configuredThreshold > 0
  ? configuredThreshold
  : DEFAULT_LIMITED_STOCK_THRESHOLD;

const getMinimumStock = product => {
  const minimumStock = Number(product?.minimumStock ?? product?.lowStockLimit ?? 5);
  return Number.isFinite(minimumStock) && minimumStock >= 0 ? minimumStock : 5;
};

const getLimitedStockThreshold = product => Math.max(limitedStockThreshold, getMinimumStock(product));

const getStockStatus = (quantity, product) => {
  const availableQuantity = Number(quantity);
  const minimumStock = getMinimumStock(product);
  if (availableQuantity === 0) return 'Out of Stock';
  if (availableQuantity <= minimumStock) return 'Low Stock';
  if (availableQuantity <= getLimitedStockThreshold(product)) return 'Limited Stock';
  return 'In Stock';
};

const decorateStock = stock => {
  const item = typeof stock.toObject === 'function' ? stock.toObject() : stock;
  const minimumStock = getMinimumStock(item.product);
  const threshold = getLimitedStockThreshold(item.product);
  return {
    ...item,
    availableQuantity: item.quantity,
    minimumStock,
    limitedStockThreshold: threshold,
    stockStatus: getStockStatus(item.quantity, item.product)
  };
};

module.exports = {
  STOCK_STATUSES: ['In Stock', 'Limited Stock', 'Low Stock', 'Out of Stock'],
  getMinimumStock,
  getLimitedStockThreshold,
  getStockStatus,
  decorateStock
};
