
const Product = require('../models/Product');
const Stock = require('../models/Stock');
const StockTransaction = require('../models/StockTransaction');
const Order = require('../models/Order');
const StockTransfer = require('../models/StockTransfer');
const User = require('../models/User');

const {
  getMinimumStock,
  getLimitedStockThreshold,
  getStockStatus
} = require('../services/stockStatusService');

const ALLOWED_ROLES = [
  'superAdmin',
  'warehouseManager',
  'salesRepresentative'
];

const dateFilter = query => {
  const filter = {};

  if (query.from || query.to) {
    const from = query.from
      ? new Date(
          query.from.length === 10
            ? `${query.from}T00:00:00.000Z`
            : query.from
        )
      : new Date(0);

    const to = query.to
      ? new Date(
          query.to.length === 10
            ? `${query.to}T23:59:59.999Z`
            : query.to
        )
      : new Date();

    filter.$gte = from;
    filter.$lte = to;
  }

  return filter;
};

exports.getReport = async (req, res, next) => {
  try {
    const { type } = req.params;

    // Role-based access validation
    if (!ALLOWED_ROLES.includes(req.user.role)) {
      return res.status(403).json({
        message: 'You are not authorized to access reports'
      });
    }

    // Sales representatives can only view sales reports
    if (
      req.user.role === 'salesRepresentative' &&
      type !== 'sales-orders'
    ) {
      return res.status(403).json({
        message: 'Sales representatives can only view their own sales reports'
      });
    }

    // Validate date filters
    for (const key of ['from', 'to']) {
      if (
        req.query[key] &&
        Number.isNaN(new Date(req.query[key]).getTime())
      ) {
        return res.status(400).json({
          message: `Invalid ${key} date filter`
        });
      }
    }

    if (
      req.query.from &&
      req.query.to &&
      new Date(req.query.from) > new Date(req.query.to)
    ) {
      return res.status(400).json({
        message: 'The start date must not be after the end date'
      });
    }

    const fromTo = dateFilter(req.query);

    // Secure warehouse manager access
    const warehouseIds = req.user.role === 'warehouseManager'
      ? (
          Array.isArray(req.user.assignedWarehouses)
            ? req.user.assignedWarehouses
            : []
        )
      : null;

    if (
      warehouseIds !== null &&
      req.query.warehouse &&
      !warehouseIds.some(
        id => id.toString() === req.query.warehouse
      )
    ) {
      return res.status(403).json({
        message: 'Access denied for this warehouse'
      });
    }

    const commonWarehouseFilter = warehouseIds !== null
      ? { warehouse: { $in: warehouseIds } }
      : {};

    const categoryFilter = req.query.category
      ? { category: req.query.category }
      : {};

    let rows = [];
    let columns = [];
    let title = '';

    // INVENTORY REPORT
    if (type === 'inventory') {
      title = 'Product inventory report';

      columns = [
        'Product',
        'SKU',
        'Category',
        'Warehouse',
        'Available quantity',
        'Minimum stock',
        'Limited stock threshold',
        'Stock status',
        'Unit price',
        'Stock value'
      ];

      const filter = { ...commonWarehouseFilter };

      if (req.query.warehouse) {
        filter.warehouse = req.query.warehouse;
      }

      const stocks = await Stock.find(filter)
        .populate({
          path: 'product',
          match: categoryFilter
        })
        .populate('warehouse', 'name location');

      rows = stocks
        .filter(item => item.product)
        .map(item => [
          item.product.name,
          item.product.sku,
          item.product.category,
          item.warehouse?.name || '',
          item.quantity,
          getMinimumStock(item.product),
          getLimitedStockThreshold(item.product),
          getStockStatus(item.quantity, item.product),
          item.product.price,
          item.quantity * item.product.price
        ]);

    // LOW STOCK REPORT
    } else if (type === 'low-stock') {
      title = 'Low stock report';

      columns = [
        'Product',
        'SKU',
        'Warehouse',
        'Available quantity',
        'Minimum stock',
        'Limited stock threshold',
        'Stock status'
      ];

      const filter = { ...commonWarehouseFilter };

      if (req.query.warehouse) {
        filter.warehouse = req.query.warehouse;
      }

      const stocks = await Stock.find(filter)
        .populate({
          path: 'product',
          match: categoryFilter
        })
        .populate('warehouse', 'name');

      rows = stocks
        .filter(
          item =>
            item.product &&
            getStockStatus(item.quantity, item.product) !== 'In Stock'
        )
        .map(item => [
          item.product.name,
          item.product.sku,
          item.warehouse?.name || '',
          item.quantity,
          getMinimumStock(item.product),
          getLimitedStockThreshold(item.product),
          getStockStatus(item.quantity, item.product)
        ]);

    // STOCK IN / STOCK OUT REPORT
    } else if (type === 'stock-in' || type === 'stock-out') {
      title = type === 'stock-in'
        ? 'Stock In report'
        : 'Stock Out report';

      columns = [
        'Date',
        'Product',
        'SKU',
        'Warehouse',
        'Quantity',
        'Performed by',
        'Note'
      ];

      const filter = {
        ...commonWarehouseFilter,
        transactionType: type
      };

      if (req.query.warehouse) {
        filter.warehouse = req.query.warehouse;
      }

      if (Object.keys(fromTo).length) {
        filter.date = fromTo;
      }

      const transactions = await StockTransaction.find(filter)
        .populate({
          path: 'product',
          match: categoryFilter
        })
        .populate('warehouse', 'name')
        .populate('performedBy', 'name')
        .sort({ date: -1 });

      rows = transactions
        .filter(item => item.product)
        .map(item => [
          item.date,
          item.product.name,
          item.product.sku,
          item.warehouse?.name || '',
          item.quantity,
          item.performedBy?.name || '',
          item.note || ''
        ]);

    // SALES ORDERS REPORT
    } else if (type === 'sales-orders') {
      title = 'Sales order report';

      columns = [
        'Order',
        'Date',
        'Customer',
        'Status',
        'Products',
        'Total'
      ];

      const filter = {};

      if (req.user.role === 'salesRepresentative') {
        filter.createdBy = req.user._id;
      }

      if (warehouseIds !== null) {
        filter['products.warehouse'] = {
          $in: warehouseIds
        };
      }

      if (Object.keys(fromTo).length) {
        filter.createdAt = fromTo;
      }

      if (req.query.warehouse) {
        filter['products.warehouse'] = req.query.warehouse;
      }

      const orders = await Order.find(filter)
        .populate('createdBy', 'name')
        .populate({
          path: 'products.product',
          match: categoryFilter
        });

      rows = orders
        .map(order => {
          const products = order.products.filter(line => {
            if (!line.product) return false;

            if (
              warehouseIds !== null &&
              !warehouseIds.some(
                id => line.warehouse &&
                  id.toString() === line.warehouse.toString()
              )
            ) {
              return false;
            }

            if (
              req.query.warehouse &&
              (!line.warehouse ||
                line.warehouse.toString() !== req.query.warehouse)
            ) {
              return false;
            }

            return true;
          });

          if (!products.length) return null;

          return [
            order.orderNumber,
            order.createdAt,
            order.customerName,
            order.status,
            products
              .map(
                line => `${line.product.name} × ${line.quantity}`
              )
              .join(', '),
            products.reduce(
              (sum, line) => sum + (Number(line.totalAmount) || 0),
              0
            )
          ];
        })
        .filter(Boolean);

    // TRANSFERS REPORT
    } else if (type === 'transfers') {
      title = 'Stock transfer report';

      columns = [
        'Reference',
        'Created',
        'Product',
        'Source',
        'Destination',
        'Quantity',
        'Status'
      ];

      const filter = warehouseIds !== null
        ? {
            $or: [
              { sourceWarehouse: { $in: warehouseIds } },
              { destinationWarehouse: { $in: warehouseIds } }
            ]
          }
        : {};

      if (req.query.warehouse) {
        filter.$and = [
          {
            $or: [
              { sourceWarehouse: req.query.warehouse },
              { destinationWarehouse: req.query.warehouse }
            ]
          }
        ];
      }

      if (Object.keys(fromTo).length) {
        filter.createdAt = fromTo;
      }

      const transfers = await StockTransfer.find(filter)
        .populate({
          path: 'product',
          match: categoryFilter
        })
        .populate('sourceWarehouse', 'name')
        .populate('destinationWarehouse', 'name');

      rows = transfers
        .filter(item => item.product)
        .map(item => [
          item.referenceNumber,
          item.createdAt,
          item.product.name,
          item.sourceWarehouse?.name || '',
          item.destinationWarehouse?.name || '',
          item.quantity,
          item.status
        ]);

    // SUPPLIERS REPORT - SUPER ADMIN ONLY
    } else if (
      type === 'suppliers' &&
      req.user.role === 'superAdmin'
    ) {
      title = 'Supplier report';

      columns = [
        'Name',
        'Email',
        'Phone',
        'Created'
      ];

      const filter = {
        role: 'supplier'
      };

      if (Object.keys(fromTo).length) {
        filter.createdAt = fromTo;
      }

      const suppliers = await User.find(filter)
        .select('name email phone createdAt')
        .sort({ name: 1 });

      rows = suppliers.map(item => [
        item.name,
        item.email,
        item.phone || '',
        item.createdAt
      ]);

    } else {
      return res.status(
        type === 'suppliers' ? 403 : 404
      ).json({
        message: type === 'suppliers'
          ? 'Access denied'
          : 'Report type not found'
      });
    }

    res.json({
      title,
      columns,
      rows,
      generatedAt: new Date(),
      total: rows.length
    });

  } catch (error) {
    next(error);
  }
};
