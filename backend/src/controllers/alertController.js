const StockAlert = require('../models/StockAlert');
const { reconcileStockAlerts } = require('../services/inventoryAlertService');
const {
  getMinimumStock,
  getLimitedStockThreshold,
  getStockStatus
} = require('../services/stockStatusService');

exports.list = async (req, res, next) => {
  try {
    await reconcileStockAlerts({ warehouseIds: req.user.role === 'warehouseManager' ? req.user.assignedWarehouses : undefined });
    const activeFilter = { status: 'active' };
    if (req.user.role === 'warehouseManager') activeFilter.warehouse = { $in: req.user.assignedWarehouses };
    const alerts = await StockAlert.find(activeFilter)
      .populate('product', 'name sku lowStockLimit minimumStock imageUrl image')
      .populate('warehouse', 'name location')
      .sort({ updatedAt: -1 });
    res.json(alerts.map(item => {
      const alert = item.toObject();
      const minimumStock = getMinimumStock(alert.product);
      return {
        ...alert,
        availableQuantity: alert.currentQuantity,
        minimumStock,
        limitedStockThreshold: getLimitedStockThreshold(alert.product),
        stockStatus: getStockStatus(alert.currentQuantity, alert.product)
      };
    }));
  } catch (error) { next(error); }
};
