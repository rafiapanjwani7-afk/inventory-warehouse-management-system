const Stock = require('../models/Stock');
const Order = require('../models/Order');

// Fewer than three units sold in the selected window is not enough evidence
// to make a reorder recommendation. Forecast values remain informational.
const MINIMUM_SALES_UNITS = 3;
const REORDER_PLANNING_DAYS = 30;

exports.list = async (req, res, next) => {
  try {
    if (!['superAdmin', 'warehouseManager'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Access denied' });
    }

    const days = Math.min(365, Math.max(30, Number(req.query.historyDays) || 90));
    const since = new Date(Date.now() - days * 86400000);
    const stockFilter = req.user.role === 'warehouseManager'
      ? { warehouse: { $in: req.user.assignedWarehouses } }
      : {};

    const [stockRows, orders] = await Promise.all([
      Stock.find(stockFilter)
        .populate('product', 'name sku category lowStockLimit')
        .populate('warehouse', 'name'),
      Order.find({ status: 'Completed', createdAt: { $gte: since } })
        .select('products createdAt')
    ]);

    const demand = new Map();
    for (const order of orders) {
      for (const line of order.products || []) {
        if (!line.product || !line.warehouse) continue;
        const quantity = Number(line.quantity || 0);
        if (!Number.isFinite(quantity) || quantity <= 0) continue;
        const key = `${line.product}:${line.warehouse}`;
        demand.set(key, (demand.get(key) || 0) + quantity);
      }
    }

    const rows = stockRows
      .filter(row => row.product && row.warehouse)
      .map(row => {
        const sold = demand.get(`${row.product._id}:${row.warehouse._id}`) || 0;
        const daily = sold / days;
        const current = Number(row.quantity || 0);
        const coverage = daily > 0 ? current / daily : null;
        const lowStockLimit = Number(row.product.lowStockLimit || 0);
        const hasEnoughHistory = sold >= MINIMUM_SALES_UNITS;

        let demandSignal = 'Stable';
        if (!hasEnoughHistory) demandSignal = 'Insufficient Data';
        else if (coverage !== null && coverage < 7) demandSignal = 'Urgent';
        else if (coverage !== null && coverage < 30) demandSignal = 'Watch';
        else if (coverage !== null && coverage > 180) demandSignal = 'Low Demand';

        // Do not recommend replenishment from zero/insufficient sales history.
        // Existing low-stock minimum remains part of the 30-day target calculation.
        const suggestedReorderQuantity = hasEnoughHistory
          ? Math.max(0, Math.ceil((daily * REORDER_PLANNING_DAYS) + lowStockLimit - current))
          : 0;

        return {
          product: {
            _id: row.product._id,
            name: row.product.name,
            sku: row.product.sku,
            category: row.product.category
          },
          warehouse: { _id: row.warehouse._id, name: row.warehouse.name },
          currentStock: current,
          soldInPeriod: sold,
          historyDays: days,
          minimumSalesThreshold: MINIMUM_SALES_UNITS,
          hasEnoughHistory,
          averageDailyDemand: Number(daily.toFixed(2)),
          forecast7Days: Number((daily * 7).toFixed(1)),
          forecast14Days: Number((daily * 14).toFixed(1)),
          forecast30Days: Number((daily * 30).toFixed(1)),
          estimatedDaysOfCover: coverage === null ? null : Number(coverage.toFixed(1)),
          suggestedReorderQuantity,
          demandSignal
        };
      })
      .sort((a, b) => (a.estimatedDaysOfCover ?? Infinity) - (b.estimatedDaysOfCover ?? Infinity));

    res.json({
      generatedAt: new Date(),
      historyDays: days,
      minimumSalesThreshold: MINIMUM_SALES_UNITS,
      reorderPlanningDays: REORDER_PLANNING_DAYS,
      source: 'Completed sales orders',
      note: 'Baseline moving-average estimate; products with fewer than three sold units are marked Insufficient Data and receive no reorder recommendation. Reorder estimates include the product minimum stock level and a 30-day demand target. Supplier lead-time data is not configured. This report is informational only and does not change stock or create purchase orders.',
      items: rows
    });
  } catch (error) {
    next(error);
  }
};
