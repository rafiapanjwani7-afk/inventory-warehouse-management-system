const StockAlert = require('../models/StockAlert');
const { reconcileStockAlerts } = require('../services/inventoryAlertService');

exports.list = async (req, res, next) => {
  try {
    await reconcileStockAlerts({ warehouseIds: req.user.role === 'warehouseManager' ? req.user.assignedWarehouses : undefined });
    const activeFilter = { status: 'active' };
    if (req.user.role === 'warehouseManager') activeFilter.warehouse = { $in: req.user.assignedWarehouses };
    res.json(await StockAlert.find(activeFilter)
      .populate('product', 'name sku lowStockLimit imageUrl image')
      .populate('warehouse', 'name location')
      .sort({ updatedAt: -1 }));
  } catch (error) { next(error); }
};
