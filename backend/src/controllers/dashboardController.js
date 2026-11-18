const User = require('../models/User');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const Stock = require('../models/Stock');
const StockTransaction = require('../models/StockTransaction');
const Order = require('../models/Order');

exports.overview = async (req, res, next) => {
  try {
    const warehouseFilter = req.user.role === 'warehouseManager' ? { warehouse: { $in: req.user.assignedWarehouses } } : {};
    const orderFilter = req.user.role === 'salesRepresentative' ? { createdBy: req.user._id } : {};
    const [users, products, warehouses, suppliers, orders, recentOrders, transactions, stock] = await Promise.all([
      req.user.role === 'admin' ? User.countDocuments() : Promise.resolve(null),
      Product.countDocuments(),
      Warehouse.countDocuments(req.user.role === 'warehouseManager' ? { _id: { $in: req.user.assignedWarehouses } } : {}),
      req.user.role === 'admin' ? User.countDocuments({ role: 'supplier' }) : Promise.resolve(null),
      Order.countDocuments(orderFilter),
      Order.find(orderFilter).populate('createdBy', 'name').populate('products.product', 'name').sort({ createdAt: -1 }).limit(5),
      StockTransaction.find(warehouseFilter).populate('product', 'name sku').populate('warehouse', 'name').populate('performedBy', 'name').sort({ date: -1 }).limit(8),
      Stock.find(req.user.role === 'warehouseManager' ? warehouseFilter : {}).populate('product')
    ]);
    const lowStock = stock.filter(item => item.product && item.quantity <= item.product.lowStockLimit);
    res.json({ users, products, warehouses, suppliers, orders, lowStockCount: lowStock.length, lowStock, recentOrders, recentTransactions: transactions });
  } catch (error) { next(error); }
};
