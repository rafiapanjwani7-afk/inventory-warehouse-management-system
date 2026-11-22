const StockAlert = require('../models/StockAlert');
const Stock = require('../models/Stock');
const Product = require('../models/Product');
const { notifyWarehouseStakeholders } = require('./notificationService');
const { getMinimumStock, getStockStatus } = require('./stockStatusService');

exports.syncStockAlert = async ({ productId, warehouseId, quantity, session }) => {
  const product = await Product.findById(productId).select('name sku lowStockLimit minimumStock').session(session || null);
  if (!product) return;

  const active = await StockAlert.findOne({ product: productId, warehouse: warehouseId, status: 'active' }).session(session || null);
  const stockStatus = getStockStatus(quantity, product);
  const minimumStock = getMinimumStock(product);
  if (stockStatus !== 'In Stock') {
    if (active) {
      active.currentQuantity = quantity;
      active.minimumQuantity = minimumStock;
      await active.save(session ? { session } : {});
      return active;
    }

    const [alert] = await StockAlert.create([{
      product: productId,
      warehouse: warehouseId,
      currentQuantity: quantity,
      minimumQuantity: minimumStock,
      status: 'active'
    }], session ? { session } : {});
    const limited = stockStatus === 'Limited Stock';
    await notifyWarehouseStakeholders(warehouseId, {
      type: limited ? 'limited-stock' : 'low-stock',
      title: `${stockStatus} alert`,
      message: `${product.name} (${product.sku}) has ${quantity} units available.`,
      relatedType: 'StockAlert',
      relatedId: alert._id,
      dedupeKey: `${limited ? 'limited-stock' : 'low-stock'}:${alert._id}`
    }, session);
    return alert;
  }

  if (active) {
    active.status = 'resolved';
    active.resolvedAt = new Date();
    await active.save(session ? { session } : {});
  }
};

exports.reconcileStockAlerts = async ({ warehouseIds } = {}) => {
  const filter = warehouseIds ? { warehouse: { $in: warehouseIds } } : {};
  const stocks = await Stock.find(filter)
    .populate('product', 'name sku lowStockLimit minimumStock')
    .populate('warehouse', 'name location');
  for (const stock of stocks) {
    if (stock.product && stock.warehouse) {
      await exports.syncStockAlert({
        productId: stock.product._id,
        warehouseId: stock.warehouse._id,
        quantity: stock.quantity
      });
    }
  }
};
