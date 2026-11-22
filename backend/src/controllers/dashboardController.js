const User = require('../models/User');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const Stock = require('../models/Stock');
const StockTransaction = require('../models/StockTransaction');
const Order = require('../models/Order');
const SupplyRequest = require('../models/SupplyRequest');
const InventoryBatch = require('../models/InventoryBatch');
const ActivityLog = require('../models/ActivityLog');
const Notification = require('../models/Notification');
const { startOfUtcDay } = require('../services/batchService');
const { decorateStock } = require('../services/stockStatusService');

const salesStatuses = ['Processing', 'Completed'];

const getSixMonthsAgo = () => {
  const date = new Date();
  date.setMonth(date.getMonth() - 5, 1);
  date.setHours(0, 0, 0, 0);
  return date;
};

const getMonthlyMovement = async warehouseFilter => {
  const results = await StockTransaction.aggregate([
    { $match: { ...warehouseFilter, date: { $gte: getSixMonthsAgo() } } },
    { $group: {
      _id: { month: { $dateToString: { format: '%Y-%m', date: '$date' } }, type: '$transactionType' },
      quantity: { $sum: '$quantity' }
    } },
    { $sort: { '_id.month': 1 } }
  ]);
  const byMonth = new Map();
  for (const row of results) {
    if (!byMonth.has(row._id.month)) byMonth.set(row._id.month, { month: row._id.month, stockIn: 0, stockOut: 0 });
    byMonth.get(row._id.month)[row._id.type === 'stock-in' ? 'stockIn' : 'stockOut'] = row.quantity;
  }
  return [...byMonth.values()];
};

const getMonthlySales = async orderFilter => Order.aggregate([
  { $match: { ...orderFilter, createdAt: { $gte: getSixMonthsAgo() }, status: { $in: salesStatuses } } },
  { $unwind: '$products' },
  { $group: {
    _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
    sales: { $sum: '$products.totalAmount' },
    orders: { $addToSet: '$_id' }
  } },
  { $project: { month: '$_id', sales: 1, orders: { $size: '$orders' } } },
  { $sort: { month: 1 } }
]);

const getSuperAdminOverview = async () => {
  const [users, products, warehouses, suppliers, orders, recentOrders, transactions, stock, pendingOrders, activity, stockMovement, monthlySales] = await Promise.all([
    User.countDocuments(),
    Product.countDocuments(),
    Warehouse.countDocuments(),
    User.countDocuments({ role: 'supplier' }),
    Order.countDocuments(),
    Order.find().populate('createdBy', 'name').populate('products.product', 'name imageUrl image').sort({ createdAt: -1 }).limit(5),
    StockTransaction.find().populate('product', 'name sku imageUrl image').populate('warehouse', 'name').populate('performedBy', 'name').sort({ date: -1 }).limit(8),
    Stock.find().populate('product').populate('warehouse', 'name location'),
    Order.countDocuments({ status: 'Pending' }),
    ActivityLog.find().populate('user', 'name').sort({ createdAt: -1 }).limit(8),
    getMonthlyMovement({}),
    getMonthlySales({})
  ]);
  const inventory = stock.map(decorateStock);
  const lowStock = inventory.filter(item => item.stockStatus === 'Low Stock');
  const limitedStock = inventory.filter(item => item.stockStatus === 'Limited Stock');
  const outOfStock = inventory.filter(item => item.stockStatus === 'Out of Stock');
  const stockAlerts = inventory.filter(item => item.stockStatus !== 'In Stock');
  const stockValue = inventory.reduce((sum, item) => sum + (item.product ? item.quantity * item.product.price : 0), 0);
  const warehouseTotals = new Map();
  const categoryTotals = new Map();
  for (const item of inventory) {
    if (!item.product) continue;
    const warehouseName = item.warehouse?.name || 'Unknown';
    warehouseTotals.set(warehouseName, (warehouseTotals.get(warehouseName) || 0) + item.quantity);
    categoryTotals.set(item.product.category, (categoryTotals.get(item.product.category) || 0) + item.quantity);
  }
  return {
    role: 'superAdmin', users, products, warehouses, suppliers, orders, pendingOrders, stockValue,
    lowStockCount: lowStock.length, limitedStockCount: limitedStock.length, outOfStockCount: outOfStock.length,
    lowStock, limitedStock, stockAlerts, recentOrders, recentTransactions: transactions, recentActivity: activity,
    stockMovement, monthlySales,
    warehouseDistribution: [...warehouseTotals].map(([name, quantity]) => ({ name, quantity })),
    categoryDistribution: [...categoryTotals].map(([name, quantity]) => ({ name, quantity }))
  };
};

const getWarehouseManagerOverview = async user => {
  const warehouseIds = user.assignedWarehouses || [];
  const warehouseFilter = { warehouse: { $in: warehouseIds } };
  const today = startOfUtcDay();
  const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
  const within30 = new Date(today.getTime() + 31 * 24 * 60 * 60 * 1000);
  const within60 = new Date(today.getTime() + 61 * 24 * 60 * 60 * 1000);
  const within90 = new Date(today.getTime() + 91 * 24 * 60 * 60 * 1000);
  const [assignedWarehouses, stock, recentTransactions, todayMovement, pendingSupplyReceipts, expiredBatches, expiringWithin30, expiringWithin60, expiringWithin90, expiringBatches, stockMovement] = await Promise.all([
    Warehouse.find({ _id: { $in: warehouseIds } }).select('name location'),
    Stock.find(warehouseFilter).populate('product', 'name sku category lowStockLimit price imageUrl image imageURL').populate('warehouse', 'name location').sort({ quantity: -1 }),
    StockTransaction.find(warehouseFilter).populate('product', 'name sku imageUrl image').populate('warehouse', 'name location').sort({ date: -1 }).limit(8),
    StockTransaction.aggregate([
      { $match: { ...warehouseFilter, date: { $gte: today, $lt: tomorrow } } },
      { $group: { _id: '$transactionType', quantity: { $sum: '$quantity' } } }
    ]),
    SupplyRequest.find({ warehouse: { $in: warehouseIds }, status: 'In Transit' })
      .populate('supplier', 'name').populate('product', 'name sku imageUrl image').populate('warehouse', 'name location').sort({ createdAt: -1 }).limit(8),
    InventoryBatch.countDocuments({ ...warehouseFilter, quantity: { $gt: 0 }, expiryDate: { $lt: today } }),
    InventoryBatch.countDocuments({ ...warehouseFilter, quantity: { $gt: 0 }, expiryDate: { $gte: today, $lt: within30 } }),
    InventoryBatch.countDocuments({ ...warehouseFilter, quantity: { $gt: 0 }, expiryDate: { $gte: within30, $lt: within60 } }),
    InventoryBatch.countDocuments({ ...warehouseFilter, quantity: { $gt: 0 }, expiryDate: { $gte: within60, $lt: within90 } }),
    InventoryBatch.find({ ...warehouseFilter, quantity: { $gt: 0 }, expiryDate: { $gte: today, $lt: within30 } })
      .populate('product', 'name sku imageUrl image').populate('warehouse', 'name').sort({ expiryDate: 1 }).limit(8),
    getMonthlyMovement(warehouseFilter)
  ]);
  const inventory = stock.map(decorateStock);
  const lowStock = inventory.filter(item => item.stockStatus === 'Low Stock');
  const limitedStock = inventory.filter(item => item.stockStatus === 'Limited Stock');
  const outOfStock = inventory.filter(item => item.stockStatus === 'Out of Stock');
  const stockAlerts = inventory.filter(item => item.stockStatus !== 'In Stock');
  const productIds = new Set(inventory.filter(item => item.product).map(item => item.product._id.toString()));
  const dailyTotals = todayMovement.reduce((totals, item) => {
    totals[item._id === 'stock-in' ? 'stockIn' : 'stockOut'] = item.quantity;
    return totals;
  }, { stockIn: 0, stockOut: 0 });
  return {
    role: 'warehouseManager',
    assignedWarehouses,
    products: productIds.size,
    availableStock: inventory.reduce((total, item) => total + item.quantity, 0),
    lowStockCount: lowStock.length,
    limitedStockCount: limitedStock.length,
    outOfStockCount: outOfStock.length,
    todayStockIn: dailyTotals.stockIn,
    todayStockOut: dailyTotals.stockOut,
    stockMovement,
    warehouseInventory: inventory.slice(0, 8),
    lowStock,
    limitedStock,
    stockAlerts,
    recentTransactions,
    pendingSupplyReceipts,
    expiryAlerts: { expired: expiredBatches, within30: expiringWithin30, within60: expiringWithin60, within90: expiringWithin90, expiringBatches }
  };
};

const getSupplierOverview = async user => {
  const filter = { supplier: user._id };
  const [statusCounts, requests, monthlySupplyHistory, notifications, unreadNotifications] = await Promise.all([
    SupplyRequest.aggregate([
      { $match: filter },
      { $group: {
        _id: {
          $cond: [
            { $and: [
              { $eq: ['$status', 'Approved'] },
              { $ne: [{ $ifNull: ['$workflowVersion', 1] }, 2] }
            ] },
            'Completed',
            '$status'
          ]
        },
        count: { $sum: 1 }
      } }
    ]),
    SupplyRequest.find(filter)
      .populate('product', 'name sku imageUrl image')
      .populate('warehouse', 'name location')
      .populate('reviewedBy', 'name')
      .populate('receipt.receivedBy', 'name')
      .sort({ createdAt: -1 }).limit(12),
    SupplyRequest.aggregate([
      { $match: { ...filter, createdAt: { $gte: getSixMonthsAgo() } } },
      { $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
        requests: { $sum: 1 },
        requestedQuantity: { $sum: '$quantity' },
        receivedQuantity: { $sum: { $cond: [
          { $or: [
            { $in: ['$status', ['Completed', 'Received']] },
            { $and: [
              { $eq: ['$status', 'Approved'] },
              { $ne: [{ $ifNull: ['$workflowVersion', 1] }, 2] }
            ] }
          ] },
          { $ifNull: ['$receipt.quantity', '$quantity'] },
          0
        ] } }
      } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, month: '$_id', requests: 1, requestedQuantity: 1, receivedQuantity: 1 } }
    ]),
    Notification.find({ user: user._id }).sort({ createdAt: -1 }).limit(5),
    Notification.countDocuments({ user: user._id, readAt: null })
  ]);
  const counts = statusCounts.reduce((result, item) => ({ ...result, [item._id]: item.count }), {
    Pending: 0, Approved: 0, Rejected: 0, 'In Transit': 0, Received: 0, Completed: 0, Cancelled: 0
  });
  const visibleRequests = requests.map(request => {
    const result = request.toObject();
    if (result.status === 'Approved' && !result.workflowVersion) {
      result.status = 'Completed';
      result.legacyReceipt = true;
    }
    return result;
  });
  const totalRequests = Object.values(counts).reduce((total, count) => total + count, 0);
  return {
    role: 'supplier',
    totalRequests,
    pendingRequests: counts.Pending,
    approvedRequests: counts.Approved,
    rejectedRequests: counts.Rejected,
    inTransitDeliveries: counts['In Transit'],
    completedDeliveries: counts.Received + counts.Completed,
    requestStatus: counts,
    requestHistory: visibleRequests,
    recentRequests: visibleRequests.slice(0, 6),
    deliveryTracking: visibleRequests.filter(request => ['In Transit', 'Received', 'Completed'].includes(request.status)).slice(0, 8),
    monthlySupplyHistory,
    notifications,
    unreadNotifications
  };
};

const getSalesRepresentativeOverview = async user => {
  const orderFilter = { createdBy: user._id };
  const closedOrderFilter = { ...orderFilter, status: { $in: salesStatuses } };
  const [statusCounts, recentOrders, monthlySales, topSellingProducts, inventory] = await Promise.all([
    Order.aggregate([
      { $match: orderFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]),
    Order.find(orderFilter).sort({ createdAt: -1 }).limit(8),
    getMonthlySales(orderFilter),
    Order.aggregate([
      { $match: closedOrderFilter },
      { $unwind: '$products' },
      { $group: {
        _id: '$products.product',
        quantity: { $sum: '$products.quantity' },
        sales: { $sum: '$products.totalAmount' }
      } },
      { $sort: { quantity: -1 } },
      { $limit: 6 },
      { $lookup: { from: Product.collection.name, localField: '_id', foreignField: '_id', as: 'product' } },
      { $unwind: '$product' },
      { $project: {             product: { _id: '$product._id', name: '$product.name', sku: '$product.sku', imageUrl: '$product.imageUrl', image: '$product.image', imageURL: '$product.imageURL' }, quantity: 1, sales: 1 } }
    ]),
    Stock.aggregate([
      { $match: { quantity: { $gt: 0 } } },
      { $group: { _id: '$product', quantity: { $sum: '$quantity' }, warehouses: { $addToSet: '$warehouse' } } },
      { $sort: { quantity: -1 } },
      { $limit: 8 },
      { $lookup: { from: Product.collection.name, localField: '_id', foreignField: '_id', as: 'product' } },
      { $unwind: '$product' },
      { $project: {
        product: { _id: '$product._id', name: '$product.name', sku: '$product.sku', imageUrl: '$product.imageUrl', image: '$product.image', imageURL: '$product.imageURL' },
        quantity: 1,
        warehouseCount: { $size: '$warehouses' }
      } }
    ])
  ]);
  const counts = statusCounts.reduce((result, item) => ({ ...result, [item._id]: item.count }), { Pending: 0, Processing: 0, Completed: 0, Cancelled: 0 });
  const salesValue = await Order.aggregate([
    { $match: { ...orderFilter, status: { $ne: 'Cancelled' } } },
    { $unwind: '$products' },
    { $group: { _id: null, value: { $sum: '$products.totalAmount' } } }
  ]);
  const populatedOrders = await Order.populate(recentOrders, [
    { path: 'products.product', select: 'name sku imageUrl image' },
    { path: 'products.warehouse', select: 'name' }
  ]);
  return {
    role: 'salesRepresentative',
    totalOrders: Object.values(counts).reduce((total, count) => total + count, 0),
    orderStatus: counts,
    totalSalesValue: salesValue[0]?.value || 0,
    monthlySales,
    topSellingProducts,
    availableInventory: inventory,
    recentOrders: populatedOrders
  };
};

exports.overview = async (req, res, next) => {
  try {
    const dashboards = {
      superAdmin: getSuperAdminOverview,
      warehouseManager: getWarehouseManagerOverview,
      supplier: getSupplierOverview,
      salesRepresentative: getSalesRepresentativeOverview
    };
    const loadDashboard = dashboards[req.user.role];
    if (!loadDashboard) return res.status(403).json({ message: 'Dashboard is unavailable for this role' });
    res.json(await loadDashboard(req.user));
  } catch (error) { next(error); }
};
